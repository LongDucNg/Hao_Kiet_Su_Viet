// Đồng bộ đấu Online (Host chạy Duel Engine, chỉ ghi masked view cho từng UID; Guest không chạy Engine)

import { STARTER_DECK, validateDeck } from '../data/decks.js';
import { cloneDeck } from '../data/deck_tools.js';
import { tr } from '../i18n.js';
import { createRandomSeed } from '../engine/rng.js';
import { maskEventsForPlayer, maskStateForPlayer } from '../engine/state.js';
import { createGame, dispatch, getLegalActions, validateAction } from '../engine/actions.js';
import {
  createRoomMeta, generateRoomCode, isValidRoomCode,
  normalizeRoomCode, validateJoinRoom
} from './room.js';

const MAX_RECENT_EVENTS = 160;
const packJson = (obj) => JSON.stringify(obj);
const unpackJson = (raw) => (typeof raw?.json === 'string' ? JSON.parse(raw.json) : raw);

function safeDeck(deck) {
  const cloned = cloneDeck(deck || STARTER_DECK);
  return validateDeck(cloned).valid ? cloned : cloneDeck(STARTER_DECK);
}

function makeActionId(uid, seq) {
  return `act_${seq}_${String(uid).slice(0, 6)}_${Date.now().toString(36)}`;
}

// Host: tạo hoặc kết nối lại phòng, chạy Engine xác thực hành động và tách view bảo mật cho Host/Guest
export async function createOnlineHostSession({
  transport,
  code = null,
  hostDeck = STARTER_DECK,
  startingPlayer = 0,
  deferStart = false,
  resetForNewGame = false,
  seed = null,
  nowFn = () => Date.now(),
  onViewUpdate = () => {},
  onStatusChange = () => {},
  onGuestJoined = null
}) {
  const hostUid = transport.getUid();
  const gameSeed = seed == null ? createRandomSeed() : (Number(seed) || createRandomSeed());
  const roomCode = code ? normalizeRoomCode(code) : generateRoomCode(gameSeed);
  if (!isValidRoomCode(roomCode)) throw new Error(tr('Mã phòng không hợp lệ (cần đúng 6 ký tự).', 'Invalid room code (must be 6 characters).'));

  const basePath = `rooms/${roomCode}`;
  // Nếu tạo phòng ngẫu nhiên mới (code == null), bỏ qua lượt đọc get() thừa để tăng tốc tạo phòng gấp đôi
  let meta = code ? await transport.get(`${basePath}/meta`) : null;
  let privateHostDeck = safeDeck(hostDeck);
  let privateStartingPlayer = startingPlayer === 1 ? 1 : 0;
  let engineState = null;
  let fullEventHistory = [];
  let processedActionIds = new Set();
  let viewSeq = 0;
  let started = false;
  let actionCounter = 0;
  let unsubMeta = null, unsubActions = null, diceAutoTimer = null, actionQueue = Promise.resolve(), destroyed = false;
  const clearDiceAutoTimer = () => { if (diceAutoTimer !== null) { clearTimeout(diceAutoTimer); diceAutoTimer = null; } };
  const scheduleHostDiceTimeout = () => {
    clearDiceAutoTimer();
    const pType = engineState?.pending?.type;
    if (destroyed || !engineState || engineState.winner !== null || (pType !== 'ROLL_DICE' && pType !== 'CHOOSE_COIN')) return;
    const roller = engineState.pending.player, uidRef = engineState.pending.cardUid;
    diceAutoTimer = setTimeout(() => {
      diceAutoTimer = null;
      actionQueue = actionQueue.then(async () => {
        if (destroyed || !engineState || engineState.winner !== null || engineState.pending?.type !== pType || engineState.pending.player !== roller || engineState.pending.cardUid !== uidRef) return;
        const act = pType === 'CHOOSE_COIN' ? { type: 'FLIP_COIN', player: roller, call: 'HEADS' } : { type: 'ROLL_DICE', player: roller };
        if (!validateAction(engineState, act).valid) return;
        const { nextState, events } = dispatch(engineState, act);
        engineState = nextState; fullEventHistory = fullEventHistory.concat(events).slice(-MAX_RECENT_EVENTS);
        await publishViews(events);
        if (engineState.winner !== null) await transport.update(`${basePath}/meta`, { status: 'finished', updatedAt: nowFn() });
      }).catch(() => {});
    }, 10500);
  };

  if (meta) {
    const check = validateJoinRoom(meta, hostUid, nowFn());
    if (!check.ok || check.role !== 'host') throw new Error(check.error || tr('Không có quyền Chủ phòng.', 'Not authorized as Host.'));
    const savedHost = unpackJson(await transport.get(`${basePath}/hostState`));
    if (savedHost?.hostDeck && !resetForNewGame) privateHostDeck = safeDeck(savedHost.hostDeck);
    if (savedHost?.startingPlayer === 0 || savedHost?.startingPlayer === 1) privateStartingPlayer = savedHost.startingPlayer;
    processedActionIds = new Set(savedHost?.processedActionIds || []);
    viewSeq = Number(savedHost?.viewSeq) || 0;
    const shouldReset = resetForNewGame || meta.status === 'finished' || savedHost?.state?.winner != null;
    if (shouldReset) {
      const prevGuest = meta.guestUid;
      meta = { ...createRoomMeta({ code: roomCode, hostUid, startingPlayer: privateStartingPlayer, now: nowFn() }), matchEpoch: nowFn() };
      const resetWrites = [
        transport.set(`${basePath}/meta`, meta),
        transport.set(`${basePath}/hostState`, { viewSeq, json: packJson({ hostDeck: privateHostDeck, startingPlayer: privateStartingPlayer, state: null, eventHistory: [], processedActionIds: [...processedActionIds], viewSeq }) }),
        transport.set(`${basePath}/rps`, null).catch(() => {}),
        transport.set(`${basePath}/clock`, null).catch(() => {}),
        transport.set(`${basePath}/views/${hostUid}`, null).catch(() => {})
      ];
      if (prevGuest) resetWrites.push(transport.set(`${basePath}/views/${prevGuest}`, null).catch(() => {}));
      await Promise.all(resetWrites);
    } else if (savedHost?.state) {
      engineState = savedHost.state;
      fullEventHistory = Array.isArray(savedHost.eventHistory) ? savedHost.eventHistory : [];
      started = true;
    }
  } else {
    meta = createRoomMeta({
      code: roomCode,
      hostUid,
      startingPlayer: privateStartingPlayer,
      now: nowFn()
    });
    await transport.set(`${basePath}/meta`, meta);
    await transport.set(`${basePath}/hostState`, {
      viewSeq: 0,
      json: packJson({ hostDeck: privateHostDeck, startingPlayer: privateStartingPlayer, state: null, eventHistory: [], processedActionIds: [], viewSeq: 0 })
    });
  }

  async function publishViews(recentEvents = []) {
    if (!engineState || destroyed) return;
    viewSeq += 1;
    const hostView = {
      seat: 0, seq: viewSeq,
      state: maskStateForPlayer(engineState, 0), legalActions: getLegalActions(engineState, 0),
      recentEvents: maskEventsForPlayer(recentEvents, 0), eventHistory: maskEventsForPlayer(fullEventHistory, 0), updatedAt: nowFn()
    };
    const writes = [
      transport.set(`${basePath}/hostState`, {
        viewSeq,
        json: packJson({
          hostDeck: privateHostDeck, startingPlayer: privateStartingPlayer, state: engineState,
          eventHistory: fullEventHistory.slice(-MAX_RECENT_EVENTS), processedActionIds: [...processedActionIds], viewSeq
        })
      }),
      transport.set(`${basePath}/views/${hostUid}`, { seat: 0, seq: viewSeq, updatedAt: hostView.updatedAt, json: packJson(hostView) })
    ];

    if (meta?.guestUid) {
      const guestView = {
        seat: 1, seq: viewSeq,
        state: maskStateForPlayer(engineState, 1), legalActions: getLegalActions(engineState, 1),
        recentEvents: maskEventsForPlayer(recentEvents, 1), eventHistory: maskEventsForPlayer(fullEventHistory, 1), updatedAt: nowFn()
      };
      writes.push(transport.set(`${basePath}/views/${meta.guestUid}`, { seat: 1, seq: viewSeq, updatedAt: guestView.updatedAt, json: packJson(guestView) }));
    }

    await Promise.all(writes);
    onViewUpdate(hostView);
    scheduleHostDiceTimeout();
  }

  async function tryStartGame(nextMeta) {
    if (started || !nextMeta?.guestUid || !nextMeta?.guestDeck || destroyed) return;
    started = true;
    const created = createGame({
      seed: gameSeed,
      decks: [privateHostDeck, safeDeck(nextMeta.guestDeck)],
      startingPlayer: privateStartingPlayer
    });
    engineState = created.state;
    fullEventHistory = created.events.slice(-MAX_RECENT_EVENTS);
    await transport.update(`${basePath}/meta`, { status: 'playing', updatedAt: nowFn() });
    onStatusChange({ status: 'playing', code: roomCode, role: 'host', message: tr('Đối thủ đã vào phòng — Trận đấu bắt đầu!', 'Opponent joined — Duel starting!') });
    await publishViews(created.events);
  }

  async function processActionRecord(actionId, record) {
    if (!engineState || !record || processedActionIds.has(actionId) || destroyed) return;
    processedActionIds.add(actionId);

    const expectedSeat = record.senderUid === hostUid ? 0 : (record.senderUid === meta?.guestUid ? 1 : -1);
    const parsedAction = typeof record.actionJson === 'string' ? JSON.parse(record.actionJson) : record.action;
    if (expectedSeat === -1 || !parsedAction || typeof parsedAction !== 'object') return;

    // Ép trường player đúng với UID đã xác thực — riêng TIMEOUT_LOSS chỉ Chủ phòng được kích hoạt cho bên đang hết giờ
    if (parsedAction.type === 'TIMEOUT_LOSS' && expectedSeat !== 0) return;
    const sanitizedAction = parsedAction.type === 'TIMEOUT_LOSS'
      ? { type: 'TIMEOUT_LOSS', player: parsedAction.player }
      : { ...parsedAction, player: expectedSeat };
    if (!validateAction(engineState, sanitizedAction).valid) return;

    const { nextState, events } = dispatch(engineState, sanitizedAction);
    engineState = nextState;
    fullEventHistory = fullEventHistory.concat(events).slice(-MAX_RECENT_EVENTS);
    await publishViews(events);

    if (engineState.winner !== null) {
      await transport.update(`${basePath}/meta`, { status: 'finished', updatedAt: nowFn() });
    }
  }

  let guestNotified = false;
  unsubMeta = transport.subscribe(`${basePath}/meta`, (nextMeta) => {
    if (!nextMeta || destroyed) return;
    meta = nextMeta;
    if (!started && meta.guestUid && meta.guestDeck) {
      if (deferStart) {
        if (!guestNotified) { guestNotified = true; onGuestJoined?.(meta); }
      } else {
        actionQueue = actionQueue.then(() => tryStartGame(meta))
          .catch((err) => onStatusChange({ status: 'error', code: roomCode, message: err.message }));
      }
    }
  }, (err) => onStatusChange({ status: 'error', code: roomCode, message: err.message }));

  unsubActions = transport.subscribe(`${basePath}/actions`, (actionsMap) => {
    if (!actionsMap || typeof actionsMap !== 'object' || destroyed) return;
    const entries = Object.entries(actionsMap).sort((a, b) => (a[1]?.createdAt || 0) - (b[1]?.createdAt || 0));
    actionQueue = actionQueue.then(async () => {
      for (const [id, rec] of entries) await processActionRecord(id, rec);
    }).catch((err) => onStatusChange({ status: 'error', code: roomCode, message: err.message }));
  }, (err) => onStatusChange({ status: 'error', code: roomCode, message: err.message }));

  if (started && engineState) {
    onStatusChange({ status: 'playing', code: roomCode, role: 'host', message: tr('Đã kết nối lại phòng với tư cách Chủ phòng.', 'Reconnected to room as Host.') });
    actionQueue = actionQueue.then(() => publishViews([]));
    await actionQueue;
  } else {
    onStatusChange({ status: 'waiting', code: roomCode, role: 'host', message: tr(`Đã tạo phòng ${roomCode}. Đang chờ đối thủ nhập mã...`, `Room ${roomCode} created. Waiting for opponent...`) });
  }

  return {
    role: 'host',
    seat: 0,
    code: roomCode,
    async startGameWithStarter(starter) {
      if (started || destroyed) return;
      privateStartingPlayer = starter === 1 ? 1 : 0;
      actionQueue = actionQueue.then(() => tryStartGame(meta))
        .catch((err) => onStatusChange({ status: 'error', code: roomCode, message: err.message }));
      await actionQueue;
    },
    async claimTimeout(timedOutPlayer) {
      if (destroyed) return;
      const id = makeActionId(hostUid, ++actionCounter);
      await transport.set(`${basePath}/actions/${id}`, { actionId: id, senderUid: hostUid, actionJson: packJson({ type: 'TIMEOUT_LOSS', player: timedOutPlayer === 1 ? 1 : 0 }), createdAt: nowFn() });
    },
    async sendAction(action) {
      if (destroyed) return;
      const id = makeActionId(hostUid, ++actionCounter);
      await transport.set(`${basePath}/actions/${id}`, { actionId: id, senderUid: hostUid, actionJson: packJson({ ...action, player: 0 }), createdAt: nowFn() });
    },
    destroy() { destroyed = true; clearDiceAutoTimer(); unsubMeta?.(); unsubActions?.(); }
  };
}

// Guest: vào hoặc kết nối lại phòng, CHỈ đọc rooms/{code}/views/{guestUid} và gửi hành động lên actions
export async function createOnlineGuestSession({ transport, code, guestDeck = STARTER_DECK, deferStart = false, onGuestJoined = null, allowSelfReconnect = true, resetForNewGame = false, nowFn = () => Date.now(), onViewUpdate = () => {}, onStatusChange = () => {} }) {
  const guestUid = transport.getUid();
  const roomCode = normalizeRoomCode(code);
  if (!isValidRoomCode(roomCode)) throw new Error(tr('Mã phòng không hợp lệ (cần đúng 6 ký tự).', 'Invalid room code (must be 6 characters).'));

  const basePath = `rooms/${roomCode}`;
  const meta = await transport.get(`${basePath}/meta`);
  const check = validateJoinRoom(meta, guestUid, nowFn());
  if (!check.ok) throw new Error(check.error);
  if (check.role === 'host') {
    if (!allowSelfReconnect && meta.status === 'waiting' && !meta.guestUid) {
      throw new Error(tr(
        'Bạn đang mở cùng trình duyệt với Chủ phòng (trùng tài khoản ẩn danh). Hãy mở link mời trong cửa sổ Ẩn danh (Incognito/InPrivate) hoặc thiết bị khác để vào vai Đối thủ!',
        'Same browser profile as Host (shared Anonymous Auth UID). Open the invite link in an Incognito/InPrivate window or another device to join as Guest!'
      ));
    }
    return createOnlineHostSession({ transport, code: roomCode, hostDeck: guestDeck, deferStart, resetForNewGame, onGuestJoined, nowFn, onViewUpdate, onStatusChange });
  }
  if (meta.status === 'finished') {
    throw new Error(tr(
      `Ván cũ tại phòng ${roomCode} đã kết thúc. Hãy chờ Chủ phòng mở lại phòng chờ ván mới rồi vào lại!`,
      `The previous match in room ${roomCode} has ended. Wait for the Host to reopen the room for a new duel!`
    ));
  }

  let actionCounter = 0, destroyed = false;
  if (!check.reconnect) await transport.update(`${basePath}/meta`, { guestUid, guestDeck: safeDeck(guestDeck), updatedAt: nowFn() });

  const unsubView = transport.subscribe(`${basePath}/views/${guestUid}`, (rawView) => {
    const view = unpackJson(rawView);
    if (!view || destroyed) return;
    onStatusChange({ status: 'playing', code: roomCode, role: 'guest', message: tr('Đã đồng bộ ván đấu từ Chủ phòng.', 'Synced duel state from Host.') });
    onViewUpdate(view);
  }, (err) => onStatusChange({ status: 'error', code: roomCode, message: err.message }));

  onStatusChange({
    status: check.reconnect ? 'playing' : 'joining', code: roomCode, role: 'guest',
    message: check.reconnect ? tr(`Đã kết nối lại phòng ${roomCode}!`, `Reconnected to room ${roomCode}!`) : tr(`Đã vào phòng ${roomCode}, đang chờ Chủ phòng phát bài...`, `Joined room ${roomCode}, waiting for Host to deal...`)
  });

  return {
    role: 'guest', seat: 1, code: roomCode,
    async sendAction(action) {
      if (destroyed) return;
      const id = makeActionId(guestUid, ++actionCounter);
      await transport.set(`${basePath}/actions/${id}`, { actionId: id, senderUid: guestUid, actionJson: packJson({ ...action, player: 1 }), createdAt: nowFn() });
    },
    destroy() { destroyed = true; unsubView?.(); }
  };
}
