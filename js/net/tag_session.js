// Phiên đồng bộ thời gian thực 2vs2 qua Firebase RTDB (Host xác thực hành động & điều phối AI Co-op, Guest chỉ đọc view đã che, hỗ trợ giữ phòng & Sẵn sàng tái đấu)

import { formatFirebaseError } from './room.js';
import {
  TAG_ROOM_TTL_MS, leaveTagRoom, normalizeTagRoomCode, processHostTagAction, startTagRoomMatch, stepHostTagAi
} from './tag_sync.js';

export async function setTagSeatReady(db, roomId, seat, { ready, deck } = {}) {
  const code = normalizeTagRoomCode(roomId);
  const cur = await db.get(`tagRooms/${code}/seats/${seat}`);
  if (!cur) throw new Error('Không tìm thấy ghế của bạn trong phòng 2vs2.');
  const next = {
    ...cur,
    connected: true,
    ...(typeof ready === 'boolean' ? { ready } : {}),
    ...(deck ? { deckJson: JSON.stringify(deck) } : {})
  };
  await db.set(`tagRooms/${code}/seats/${seat}`, next);
  return next;
}

export async function reopenTagRoomLobby(db, roomId, opts = {}) {
  const code = normalizeTagRoomCode(roomId);
  const patch = {
    status: 'waiting',
    winner: null,
    expiresAt: Date.now() + TAG_ROOM_TTL_MS,
    ...(opts.aiDifficulty ? { aiDifficulty: opts.aiDifficulty } : {}),
    ...(typeof opts.startingPlayer === 'number' ? { startingPlayer: opts.startingPlayer } : {})
  };
  await db.update(`tagRooms/${code}/meta`, patch);
  return patch;
}

export function createTagOnlineSession({
  transport, roomId, seat, role, aiDifficulty = 'medium',
  onMetaChange = () => {}, onSeatsChange = () => {}, onViewUpdate = () => {},
  onClockUpdate = () => {}, onChatUpdate = () => {}, onError = () => {}
}) {
  const code = normalizeTagRoomCode(roomId);
  const uid = transport.getUid();
  let destroyed = false;
  let unsubs = [];
  let seatsMap = {};
  let fullState = null;
  let activeDiff = aiDifficulty;
  let matchRound = 0;
  let seq = 0;
  let lastSeenSeq = 0;
  let lastSeenRound = 0;
  const processedActionIds = new Set();
  let hostBusy = Promise.resolve();
  let diceAutoTimer = null;
  let actCounter = 0;
  let chatCounter = 0;

  const clearDiceAutoTimer = () => { if (diceAutoTimer !== null) { clearTimeout(diceAutoTimer); diceAutoTimer = null; } };
  const scheduleHostDiceTimeout = () => {
    clearDiceAutoTimer();
    const pType = fullState?.pending?.type;
    if (role !== 'host' || destroyed || !fullState || fullState.winner !== null || (pType !== 'ROLL_DICE' && pType !== 'CHOOSE_COIN')) return;
    const roller = fullState.pending.player, uidRef = fullState.pending.cardUid, roundRef = matchRound;
    const isHuman = fullState.players[roller]?.seatType === 'human';
    diceAutoTimer = setTimeout(() => {
      diceAutoTimer = null;
      hostBusy = hostBusy.then(async () => {
        if (destroyed || !fullState || fullState.winner !== null || roundRef !== matchRound) return;
        if (fullState.pending?.type !== pType || fullState.pending.player !== roller || fullState.pending.cardUid !== uidRef) return;
        const act = pType === 'CHOOSE_COIN' ? { type: 'FLIP_COIN', player: roller, call: 'HEADS' } : { type: 'ROLL_DICE', player: roller };
        const res = await processHostTagAction(transport, code, fullState, act, seatsMap, seq + 1, matchRound);
        if (res.ok) { fullState = res.state; seq = res.seq; scheduleHostDiceTimeout(); }
      }).catch(() => {});
    }, isHuman ? 10500 : 2400);
  };

  const parseViewPayload = (v, prevSeq) => {
    if (!v || !v.stateJson) return null;
    try {
      const parsedSeq = Number(v.seq || 0), parsedRound = Number(v.matchRound || 1);
      let orderedEvents = v.eventsJson ? JSON.parse(v.eventsJson) : [];
      if (v.batchesJson) {
        const batches = JSON.parse(v.batchesJson);
        if (Array.isArray(batches)) {
          const unseen = batches.filter((b) => Number(b.seq) > prevSeq && Number(b.seq) <= parsedSeq).sort((a, b) => a.seq - b.seq);
          if (unseen.length > 0) orderedEvents = unseen.flatMap((b) => (Array.isArray(b.events) ? b.events : []));
        }
      }
      return {
        seat: Number(v.seat ?? seat),
        seq: parsedSeq,
        matchRound: parsedRound,
        state: JSON.parse(v.stateJson),
        recentEvents: orderedEvents,
        legalActions: v.legalJson ? JSON.parse(v.legalJson) : []
      };
    } catch { return null; }
  };

  unsubs.push(transport.subscribe(`tagRooms/${code}/meta`, (m) => {
    if (!destroyed && m) onMetaChange(m);
  }, (e) => { if (!destroyed) onError(formatFirebaseError(e)); }));

  unsubs.push(transport.subscribe(`tagRooms/${code}/seats`, (s) => {
    if (destroyed) return;
    seatsMap = s || {};
    onSeatsChange(seatsMap);
  }, (e) => { if (!destroyed) onError(formatFirebaseError(e)); }));

  unsubs.push(transport.subscribe(`tagRooms/${code}/views/${uid}`, (v) => {
    if (destroyed || !v) return;
    const incomingRound = Number(v.matchRound || 1);
    if (incomingRound < lastSeenRound) return;
    const prevSeq = incomingRound > lastSeenRound ? 0 : lastSeenSeq;
    const parsed = parseViewPayload(v, prevSeq);
    if (!parsed || parsed.seq <= prevSeq) return;
    lastSeenRound = parsed.matchRound;
    lastSeenSeq = parsed.seq;
    onViewUpdate(parsed);
  }, (e) => { if (!destroyed) onError(formatFirebaseError(e)); }));

  unsubs.push(transport.subscribe(`tagRooms/${code}/clock`, (clk) => {
    if (!destroyed && clk?.players) onClockUpdate(clk);
  }, () => {}));

  unsubs.push(transport.subscribe(`tagRooms/${code}/chat`, (map) => {
    if (destroyed) return;
    const list = map && typeof map === 'object'
      ? Object.values(map).filter((m) => m && typeof m.text === 'string').sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
        .slice(-40).map((m) => ({ sender: m.senderName || 'Kỳ thủ', text: m.text, isSelf: m.senderUid === uid, createdAt: m.createdAt || 0 }))
      : [];
    onChatUpdate(list);
  }, () => {}));

  if (role === 'host') {
    unsubs.push(transport.subscribe(`tagRooms/${code}/actions`, (map) => {
      if (destroyed || !map || typeof map !== 'object') return;
      const entries = Object.entries(map)
        .filter(([id, item]) => item && !processedActionIds.has(id))
        .sort((a, b) => (a[1].createdAt || 0) - (b[1].createdAt || 0));
      for (const [id, item] of entries) {
        processedActionIds.add(id);
        hostBusy = hostBusy.then(async () => {
          if (destroyed || !fullState || fullState.winner !== null) return;
          if (item.matchRound && Number(item.matchRound) !== matchRound) return;
          let act;
          try { act = JSON.parse(item.actionJson); } catch { return; }
          const senderSeat = Object.values(seatsMap).find((s) => s && s.uid === item.senderUid)?.seat;
          if (senderSeat === undefined || act.player !== senderSeat) return;
          const res = await processHostTagAction(transport, code, fullState, act, seatsMap, seq + 1, matchRound);
          if (res.ok) { fullState = res.state; seq = res.seq; scheduleHostDiceTimeout(); }
        }).catch((e) => { if (!destroyed) onError(formatFirebaseError(e)); });
      }
    }, (e) => { if (!destroyed) onError(formatFirebaseError(e)); }));
  }

  return {
    roomId: code, seat, role, uid,
    getSeats: () => seatsMap,
    getFullState: () => fullState,
    getMatchRound: () => matchRound || lastSeenRound || 1,
    async startMatch(opts = {}) {
      if (role !== 'host' || destroyed) return null;
      if (opts.aiDifficulty) activeDiff = opts.aiDifficulty;
      clearDiceAutoTimer();
      const res = await startTagRoomMatch(transport, code, opts);
      fullState = res.state; seatsMap = res.seats; seq = res.seq; matchRound = res.matchRound;
      return res;
    },
    async reopenLobby(opts = {}) {
      if (role !== 'host' || destroyed) return null;
      if (opts.aiDifficulty) activeDiff = opts.aiDifficulty;
      clearDiceAutoTimer();
      return reopenTagRoomLobby(transport, code, opts);
    },
    async setMyReady(ready, deck = null) {
      if (destroyed) return null;
      return setTagSeatReady(transport, code, seat, { ready: Boolean(ready), deck });
    },
    async updateMyDeck(deck) {
      if (destroyed || !deck) return null;
      return setTagSeatReady(transport, code, seat, { deck });
    },
    async leaveRoom() {
      return leaveTagRoom(transport, code, seat, role === 'host');
    },
    async restoreHostState() {
      if (role !== 'host' || destroyed) return null;
      const snap = await transport.get(`tagRooms/${code}/hostState`);
      if (snap?.stateJson) { fullState = JSON.parse(snap.stateJson); seq = Number(snap.seq || 1); matchRound = Number(snap.matchRound || 1); }
      return fullState;
    },
    async sendAction(action) {
      if (destroyed) return;
      if (role === 'host' && fullState) {
        hostBusy = hostBusy.then(async () => {
          if (destroyed || !fullState) return;
          const res = await processHostTagAction(transport, code, fullState, action, seatsMap, seq + 1, matchRound || 1);
          if (res.ok) { fullState = res.state; seq = res.seq; scheduleHostDiceTimeout(); }
        }).catch((e) => { if (!destroyed) onError(formatFirebaseError(e)); });
        return hostBusy;
      }
      const id = `a_${Date.now().toString(36)}_${++actCounter}`;
      await transport.set(`tagRooms/${code}/actions/${id}`, {
        senderUid: uid,
        matchRound: lastSeenRound || 1,
        actionJson: JSON.stringify(action),
        createdAt: Date.now()
      });
    },
    async stepAiIfReady() {
      if (role !== 'host' || destroyed || !fullState || fullState.winner !== null) return null;
      hostBusy = hostBusy.then(async () => {
        if (destroyed || !fullState || fullState.winner !== null) return null;
        const res = await stepHostTagAi(transport, code, fullState, activeDiff, null, seatsMap, seq + 1, matchRound || 1);
        if (res?.ok) { fullState = res.state; seq = res.seq; scheduleHostDiceTimeout(); }
        return res;
      }).catch((e) => { if (!destroyed) onError(formatFirebaseError(e)); return null; });
      return hostBusy;
    },
    async syncHostClock(clock) {
      if (role !== 'host' || destroyed || !clock) return;
      try { await transport.set(`tagRooms/${code}/clock`, { ...clock, updatedAt: Date.now() }); } catch { /* bỏ qua lỗi mạng đồng hồ */ }
    },
    async sendChat(text, senderName = 'Kỳ thủ') {
      const clean = String(text || '').trim().slice(0, 160);
      if (destroyed || !clean) return;
      const id = `c_${Date.now().toString(36)}_${++chatCounter}`;
      try { await transport.set(`tagRooms/${code}/chat/${id}`, { senderUid: uid, senderName, text: clean, createdAt: Date.now() }); }
      catch (e) { if (!destroyed) onError(formatFirebaseError(e)); }
    },
    destroy() {
      destroyed = true;
      clearDiceAutoTimer();
      for (const u of unsubs) u?.();
      unsubs = [];
    }
  };
}
