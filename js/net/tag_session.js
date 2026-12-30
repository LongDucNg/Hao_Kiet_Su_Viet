// Phiên đồng bộ thời gian thực 2vs2 qua Firebase RTDB (Host xác thực hành động & điều phối AI Co-op, Guest chỉ đọc view đã che)

import { formatFirebaseError } from './room.js';
import {
  normalizeTagRoomCode, processHostTagAction, startTagRoomMatch, stepHostTagAi
} from './tag_sync.js';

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
  let seq = 0;
  let lastSeenSeq = 0;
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
    const roller = fullState.pending.player, uidRef = fullState.pending.cardUid;
    const isHuman = fullState.players[roller]?.seatType === 'human';
    diceAutoTimer = setTimeout(() => {
      diceAutoTimer = null;
      hostBusy = hostBusy.then(async () => {
        if (destroyed || !fullState || fullState.winner !== null) return;
        if (fullState.pending?.type !== pType || fullState.pending.player !== roller || fullState.pending.cardUid !== uidRef) return;
        const act = pType === 'CHOOSE_COIN' ? { type: 'FLIP_COIN', player: roller, call: 'HEADS' } : { type: 'ROLL_DICE', player: roller };
        const res = await processHostTagAction(transport, code, fullState, act, seatsMap, seq + 1);
        if (res.ok) { fullState = res.state; seq = res.seq; scheduleHostDiceTimeout(); }
      }).catch(() => {});
    }, isHuman ? 10500 : 2400);
  };

  const parseViewPayload = (v) => {
    if (!v || !v.stateJson) return null;
    try {
      const parsedSeq = Number(v.seq || 0);
      let orderedEvents = v.eventsJson ? JSON.parse(v.eventsJson) : [];
      if (v.batchesJson) {
        const batches = JSON.parse(v.batchesJson);
        if (Array.isArray(batches)) {
          const unseen = batches.filter((b) => Number(b.seq) > lastSeenSeq && Number(b.seq) <= parsedSeq).sort((a, b) => a.seq - b.seq);
          if (unseen.length > 0) orderedEvents = unseen.flatMap((b) => (Array.isArray(b.events) ? b.events : []));
        }
      }
      return {
        seat: Number(v.seat ?? seat),
        seq: parsedSeq,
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
    const parsed = parseViewPayload(v);
    if (!parsed || parsed.seq <= lastSeenSeq) return;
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
          let act;
          try { act = JSON.parse(item.actionJson); } catch { return; }
          const senderSeat = Object.values(seatsMap).find((s) => s && s.uid === item.senderUid)?.seat;
          if (senderSeat === undefined || act.player !== senderSeat) return;
          const res = await processHostTagAction(transport, code, fullState, act, seatsMap, seq + 1);
          if (res.ok) { fullState = res.state; seq = res.seq; scheduleHostDiceTimeout(); }
        }).catch((e) => { if (!destroyed) onError(formatFirebaseError(e)); });
      }
    }, (e) => { if (!destroyed) onError(formatFirebaseError(e)); }));
  }

  return {
    roomId: code, seat, role, uid,
    getSeats: () => seatsMap,
    getFullState: () => fullState,
    async startMatch() {
      if (role !== 'host' || destroyed) return null;
      const res = await startTagRoomMatch(transport, code);
      fullState = res.state; seatsMap = res.seats; seq = res.seq;
      return res;
    },
    async restoreHostState() {
      if (role !== 'host' || destroyed) return null;
      const snap = await transport.get(`tagRooms/${code}/hostState`);
      if (snap?.stateJson) { fullState = JSON.parse(snap.stateJson); seq = Number(snap.seq || 1); }
      return fullState;
    },
    async sendAction(action) {
      if (destroyed) return;
      if (role === 'host' && fullState) {
        hostBusy = hostBusy.then(async () => {
          if (destroyed || !fullState) return;
          const res = await processHostTagAction(transport, code, fullState, action, seatsMap, seq + 1);
          if (res.ok) { fullState = res.state; seq = res.seq; scheduleHostDiceTimeout(); }
        }).catch((e) => { if (!destroyed) onError(formatFirebaseError(e)); });
        return hostBusy;
      }
      const id = `a_${Date.now().toString(36)}_${++actCounter}`;
      await transport.set(`tagRooms/${code}/actions/${id}`, {
        senderUid: uid,
        actionJson: JSON.stringify(action),
        createdAt: Date.now()
      });
    },
    async stepAiIfReady() {
      if (role !== 'host' || destroyed || !fullState || fullState.winner !== null) return null;
      hostBusy = hostBusy.then(async () => {
        if (destroyed || !fullState || fullState.winner !== null) return null;
        const res = await stepHostTagAi(transport, code, fullState, aiDifficulty, null, seatsMap, seq + 1);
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
