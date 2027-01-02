// Đồng bộ Firebase Realtime Database cho phòng 2vs2 Tag Duel (PvP 4 Người không tự điền AI & Co-op 2 Người vs 2 AI): mã chuẩn 8 ký tự TAGxxxxx

import { createRandomSeed } from '../engine/rng.js';
import { createTagGame, maskTagEventsForPlayer, maskTagStateForPlayer, teamOf } from '../engine/tag_state.js';
import { dispatchTag, getTagLegalActions, validateTagAction } from '../engine/tag_actions.js';
import { buildAIDeckByDifficulty } from '../ai/deck_builder.js';
import { chooseTagAiAction, shouldAiYieldToHumanTeammate } from '../ai/tag_ai.js';
import { ROOM_ALPHABET, formatFirebaseError } from './room.js';

export const TAG_ROOM_PREFIX = 'TAG';
export const TAG_ROOM_CODE_LENGTH = 8;
export const TAG_ROOM_TTL_MS = 24 * 60 * 60 * 1000;
const TAG_RESUME_KEY = 'hksv_tag_resume_v2';

export function normalizeTagRoomCode(raw) {
  const txt = String(raw || '').trim();
  const urlMatch = txt.match(/[?&](?:room|r)=([a-zA-Z0-9]+)/i);
  const src = urlMatch ? urlMatch[1] : txt;
  const clean = src.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length === 5 && [...clean].every((c) => ROOM_ALPHABET.includes(c))) return `${TAG_ROOM_PREFIX}${clean}`;
  return clean;
}

export function isValidTagRoomCode(raw) {
  const code = normalizeTagRoomCode(raw);
  if (code.length !== TAG_ROOM_CODE_LENGTH || !code.startsWith(TAG_ROOM_PREFIX)) return false;
  return [...code.slice(TAG_ROOM_PREFIX.length)].every((c) => ROOM_ALPHABET.includes(c));
}

export function generateTagRoomId() {
  let out = TAG_ROOM_PREFIX;
  for (let i = 0; i < TAG_ROOM_CODE_LENGTH - TAG_ROOM_PREFIX.length; i++) out += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  return out;
}

export const generateResumeToken = () => `tr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;

export function buildTagInviteUrl(roomId, baseHref = null) {
  const code = normalizeTagRoomCode(roomId);
  const href = baseHref || (typeof window !== 'undefined' ? window.location.href : 'https://imperialartcard.web.app/');
  try { const u = new URL(href); u.search = `?mode=tag&room=${encodeURIComponent(code)}`; u.hash = ''; return u.toString(); }
  catch { return `?mode=tag&room=${encodeURIComponent(code)}`; }
}

export function parseTagUrlParams(href = null) {
  const src = href || (typeof window !== 'undefined' ? window.location.href : '');
  try {
    const u = new URL(src, 'https://imperialartcard.web.app/');
    if (String(u.searchParams.get('mode') || '').toLowerCase() !== 'tag') return null;
    const room = normalizeTagRoomCode(u.searchParams.get('room') || u.searchParams.get('r') || '');
    const hm = String(u.hash || '').match(/resume=([a-zA-Z0-9_-]+)/);
    return room ? { roomId: room, valid: isValidTagRoomCode(room), resumeToken: hm ? hm[1] : null } : null;
  } catch { return null; }
}

const getStore = (s) => s || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
export function saveTagResumeSession(info, store = null) { try { getStore(store)?.setItem?.(TAG_RESUME_KEY, JSON.stringify({ ...info, savedAt: Date.now() })); } catch { /* ignore */ } }
export function loadTagResumeSession(store = null) {
  try { const p = JSON.parse(getStore(store)?.getItem?.(TAG_RESUME_KEY) || 'null'); return p && (Date.now() - (p.savedAt || 0) < TAG_ROOM_TTL_MS) ? p : null; } catch { return null; }
}
export function clearTagResumeSession(store = null) { try { getStore(store)?.removeItem?.(TAG_RESUME_KEY); } catch { /* ignore */ } }

// Adapter bộ nhớ chỉ dùng cho Unit Test — mô phỏng sát luật phân quyền tagRooms trong database.rules.json
export function createMemoryTagDb({ enforceRules = true } = {}) {
  const root = { tagRooms: {} }, listeners = new Map();
  const clone = (v) => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));
  const getAt = (path) => path.split('/').filter(Boolean).reduce((c, k) => (c && typeof c === 'object' && k in c ? c[k] : null), root);
  const setAt = (path, val) => {
    const parts = path.split('/').filter(Boolean);
    let cur = root;
    for (let i = 0; i < parts.length - 1; i++) { if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {}; cur = cur[parts[i]]; }
    if (val === null || val === undefined) delete cur[parts[parts.length - 1]]; else cur[parts[parts.length - 1]] = clone(val);
    for (const [lPath, set] of listeners.entries()) {
      if (path === lPath || path.startsWith(`${lPath}/`) || lPath.startsWith(`${path}/`)) set.forEach((e) => { if (e.canRead()) e.cb(clone(getAt(lPath))); });
    }
  };
  const checkPerm = (uid, path, mode, val = null) => {
    if (!enforceRules) return;
    if (!uid) throw new Error('PERMISSION_DENIED: Chưa xác thực tài khoản.');
    const m = path.match(/^tagRooms\/([^/]+)\/(.+)$/);
    if (!m) throw new Error('PERMISSION_DENIED');
    const [, roomId, sub] = m, room = root.tagRooms?.[roomId] || null, meta = room?.meta || null;
    const isHost = Boolean(meta && meta.hostUid === uid);
    if (mode === 'read') {
      if ((sub === 'hostState' || sub === 'actions' || sub.startsWith('actions/')) && !isHost) throw new Error('PERMISSION_DENIED');
      if (sub === 'clock' || sub === 'chat' || sub.startsWith('chat/')) {
        if (!Object.values(room?.seats || {}).some((s) => s && s.uid === uid)) throw new Error('PERMISSION_DENIED');
      }
      const vm = sub.match(/^views\/([^/]+)/);
      if (sub === 'views' || (vm && vm[1] !== uid)) throw new Error('PERMISSION_DENIED: Không được đọc view của người chơi khác.');
      return;
    }
    if (sub === 'meta') {
      if (meta && !isHost) throw new Error('PERMISSION_DENIED: Chỉ chủ phòng sửa meta.');
      if (!meta && val?.hostUid !== uid) throw new Error('PERMISSION_DENIED: hostUid không khớp.');
    } else if (sub === 'hostState' || sub === 'clock' || sub.startsWith('views/')) {
      if (!isHost) throw new Error('PERMISSION_DENIED');
    } else if (sub.startsWith('seats/')) {
      const seatKey = sub.split('/')[1], existing = room?.seats?.[seatKey] || null;
      if (!isHost) {
        if (existing && existing.uid !== uid) throw new Error('PERMISSION_DENIED: Ghế đã có người khác.');
        if (!existing && (seatKey === '0' || meta?.status !== 'waiting')) throw new Error('PERMISSION_DENIED: Không thể chiếm ghế này.');
        if (val && (val.uid !== uid || val.seatType !== 'human')) throw new Error('PERMISSION_DENIED');
      }
    } else if (sub.startsWith('actions/') || sub.startsWith('chat/')) {
      const isMember = Object.values(room?.seats || {}).some((s) => s && s.uid === uid);
      if (!isMember || val?.senderUid !== uid) throw new Error('PERMISSION_DENIED');
    }
  };
  const makeClient = (uid) => ({
    getUid: () => uid,
    async get(path) { checkPerm(uid, path, 'read'); return clone(getAt(path)); },
    async set(path, val) { checkPerm(uid, path, 'write', val); setAt(path, val); },
    async update(path, patch) { checkPerm(uid, path, 'write', patch); setAt(path, { ...(getAt(path) || {}), ...patch }); },
    subscribe(path, cb) {
      checkPerm(uid, path, 'read');
      const entry = { cb, canRead: () => { try { checkPerm(uid, path, 'read'); return true; } catch { return false; } } };
      if (!listeners.has(path)) listeners.set(path, new Set());
      listeners.get(path).add(entry);
      const snap = getAt(path);
      if (snap !== null) cb(clone(snap));
      return () => listeners.get(path)?.delete(entry);
    }
  });
  return { ...makeClient('host'), forUser: makeClient, _rawRooms: root.tagRooms };
}

export async function createTagRoom(db, {
  subMode = 'tag_pvp', hostUid = null, hostName = 'Chủ phòng', hostDeck,
  aiDifficulty = 'medium', startingPlayer = 0, roomId = generateTagRoomId()
}) {
  const uid = hostUid || db.getUid?.() || 'host';
  const code = normalizeTagRoomCode(roomId);
  if (!isValidTagRoomCode(code)) throw new Error('Mã phòng 2vs2 không hợp lệ (định dạng 8 ký tự TAGxxxxx).');
  const token = generateResumeToken(), now = Date.now(), isCoop = subMode === 'tag_coop';
  const meta = {
    roomId: code, hostUid: uid, mode: '2v2', subMode: isCoop ? 'tag_coop' : 'tag_pvp', status: 'waiting',
    createdAt: now, expiresAt: now + TAG_ROOM_TTL_MS, seed: createRandomSeed(),
    aiDifficulty: isCoop ? aiDifficulty : 'none', startingPlayer: Number(startingPlayer) || 0, turnSec: 90, reserveSec: 180
  };
  try {
    await db.set(`tagRooms/${code}/meta`, meta);
    await db.set(`tagRooms/${code}/seats/0`, { seat: 0, team: 0, uid, name: hostName, seatType: 'human', ready: true, connected: true, resumeToken: token, deckJson: JSON.stringify(hostDeck) });
    // Chỉ Co-op mới điền 2 ghế AI địch (2A, 2B); PvP 4 người giữ trống 3 ghế chờ người thật!
    if (isCoop) {
      await db.set(`tagRooms/${code}/seats/1`, { seat: 1, team: 1, uid: 'ai_1', name: 'AI Địch 2A', seatType: 'ai', ready: true, connected: true });
      await db.set(`tagRooms/${code}/seats/3`, { seat: 3, team: 1, uid: 'ai_3', name: 'AI Địch 2B', seatType: 'ai', ready: true, connected: true });
    }
    const verify = await db.get(`tagRooms/${code}/meta`);
    if (!verify || verify.roomId !== code) throw new Error('Không xác nhận được phòng sau khi lưu lên Firebase.');
  } catch (err) {
    throw new Error(formatFirebaseError(err));
  }
  return { roomId: code, seat: 0, uid, resumeToken: token, inviteUrl: buildTagInviteUrl(code), meta };
}

export async function leaveTagRoom(db, roomId, seat, isHost = false) {
  const code = normalizeTagRoomCode(roomId);
  if (!isValidTagRoomCode(code)) return;
  try {
    if (isHost) await db.update(`tagRooms/${code}/meta`, { status: 'closed' });
    else if (seat === 1 || seat === 2 || seat === 3) await db.set(`tagRooms/${code}/seats/${seat}`, null);
  } catch { /* bỏ qua lỗi mạng khi rời phòng */ }
}

export async function joinTagRoom(db, { roomId, uid = null, playerName = 'Khách', playerDeck, resumeToken = null }) {
  const myUid = uid || db.getUid?.() || 'guest';
  const code = normalizeTagRoomCode(roomId);
  if (!isValidTagRoomCode(code)) throw new Error(`Mã phòng 2vs2 phải gồm ${TAG_ROOM_CODE_LENGTH} ký tự dạng ${TAG_ROOM_PREFIX}xxxxx (nhận "${String(roomId || '').trim()}").`);

  let meta;
  try { meta = await db.get(`tagRooms/${code}/meta`); }
  catch (err) { throw new Error(formatFirebaseError(err)); }

  if (!meta) throw new Error(`Không tìm thấy phòng 2vs2 với mã ${code}.`);
  if (meta.status === 'closed') throw new Error(`Phòng 2vs2 ${code} đã bị chủ phòng hủy.`);
  if (typeof meta.expiresAt === 'number' && Date.now() >= meta.expiresAt) throw new Error(`Phòng 2vs2 ${code} đã hết hạn sau 24 giờ.`);

  let seats;
  try { seats = (await db.get(`tagRooms/${code}/seats`)) || {}; }
  catch (err) { throw new Error(formatFirebaseError(err)); }

  for (let s = 0; s < 4; s++) {
    const info = seats[s];
    if (!info) continue;
    if ((resumeToken && info.resumeToken === resumeToken) || (info.seatType === 'human' && info.uid === myUid)) {
      const updated = { ...info, uid: myUid, connected: true };
      try { await db.set(`tagRooms/${code}/seats/${s}`, updated); } catch (err) { throw new Error(formatFirebaseError(err)); }
      return { roomId: code, seat: s, role: meta.hostUid === myUid ? 'host' : 'guest', resumeToken: info.resumeToken || resumeToken, reconnected: true, meta };
    }
  }
  if (meta.status !== 'waiting') throw new Error(`Phòng 2vs2 ${code} đã bắt đầu trận đấu.`);

  const order = meta.subMode === 'tag_coop' ? [2] : [2, 1, 3];
  const freeSeat = order.find((s) => !seats[s]);
  if (freeSeat === undefined) throw new Error(`Phòng 2vs2 ${code} đã đủ người chơi.`);

  const token = generateResumeToken();
  try {
    await db.set(`tagRooms/${code}/seats/${freeSeat}`, {
      seat: freeSeat, team: teamOf(freeSeat), uid: myUid, name: playerName,
      seatType: 'human', ready: true, connected: true, resumeToken: token,
      deckJson: JSON.stringify(playerDeck)
    });
  } catch (err) {
    throw new Error(formatFirebaseError(err));
  }
  return { roomId: code, seat: freeSeat, role: 'guest', resumeToken: token, reconnected: false, meta };
}

const roomEventBatches = new Map();

export async function publishTagViews(db, roomId, fullState, recentEvents = [], seatsMap = null, seq = 1, matchRound = 1) {
  const code = normalizeTagRoomCode(roomId), bKey = `${code}:${matchRound}`;
  const seats = seatsMap || (await db.get(`tagRooms/${code}/seats`)) || {};
  const prev = seq <= 1 ? [] : (roomEventBatches.get(bKey) || []).filter((b) => b.seq < seq);
  const batches = [...prev, { seq, events: recentEvents || [] }].slice(-8);
  roomEventBatches.set(bKey, batches);
  const views = {};
  for (let s = 0; s < 4; s++) {
    const info = seats[s], targetKey = info?.seatType === 'human' && info.uid ? info.uid : null;
    const maskedBatches = batches.map((b) => ({ seq: b.seq, events: maskTagEventsForPlayer(b.events, s) }));
    const payload = {
      seat: s, seq, matchRound,
      stateJson: JSON.stringify(maskTagStateForPlayer(fullState, s)),
      eventsJson: JSON.stringify(maskedBatches[maskedBatches.length - 1]?.events || []),
      batchesJson: JSON.stringify(maskedBatches),
      legalJson: JSON.stringify(getTagLegalActions(fullState, s)),
      updatedAt: Date.now()
    };
    views[s] = payload;
    if (targetKey) await db.set(`tagRooms/${code}/views/${targetKey}`, payload);
  }
  return views;
}

export async function startTagRoomMatch(db, roomId, opts = {}) {
  const code = normalizeTagRoomCode(roomId);
  const meta = await db.get(`tagRooms/${code}/meta`);
  if (!meta) throw new Error(`Phòng 2vs2 ${code} không tồn tại.`);
  const seats = (await db.get(`tagRooms/${code}/seats`)) || {};
  const matchRound = (Number(meta.matchRound) || 0) + 1;
  const isPvp = meta.subMode === 'tag_pvp';
  const diff = opts.aiDifficulty || meta.aiDifficulty || 'medium';
  const starter = typeof opts.startingPlayer === 'number' ? opts.startingPlayer : (meta.startingPlayer || 0);
  const seed = matchRound > 1 ? createRandomSeed() : (meta.seed || createRandomSeed());
  const decks = [], seatTypes = [], names = [], labels = ['1A', '2A', '1B', '2B'];
  for (let s = 0; s < 4; s++) {
    const info = seats[s];
    if (!info) throw new Error(`Chưa đủ người chơi ở ghế ${labels[s]}.`);
    if (isPvp && info.seatType !== 'human') throw new Error(`Phòng PvP 4 người yêu cầu đủ 4 người thật (ghế ${labels[s]} không hợp lệ).`);
    if (info.seatType === 'human' && info.ready === false) throw new Error(`Kỳ thủ ${labels[s]} (${info.name || ''}) chưa bấm Sẵn sàng.`);
    seatTypes.push(info.seatType); names.push(info.name || `Seat ${s}`);
    decks.push(info.seatType === 'human' && info.deckJson ? JSON.parse(info.deckJson) : buildAIDeckByDifficulty(diff, seed + s * 37, { fullCardPool: true }));
  }
  const { state, events } = createTagGame({ seed, decks, startingPlayer: starter, seatTypes, names, subMode: meta.subMode });
  await db.set(`tagRooms/${code}/hostState`, { seq: 1, matchRound, stateJson: JSON.stringify(state), updatedAt: Date.now() });
  await publishTagViews(db, code, state, events, seats, 1, matchRound);
  await db.update(`tagRooms/${code}/meta`, { status: 'playing', matchRound, seed, aiDifficulty: isPvp ? 'none' : diff, startingPlayer: starter, winner: null, startedAt: Date.now() });
  return { state, events, seats, seq: 1, matchRound };
}

export async function processHostTagAction(db, roomId, fullState, action, seatsMap = null, seq = 2, matchRound = 1) {
  const chk = validateTagAction(fullState, action);
  if (!chk.valid) return { ok: false, error: chk.reason, state: fullState, events: [], seq };
  const { nextState, events } = dispatchTag(fullState, action);
  const code = normalizeTagRoomCode(roomId);
  await db.set(`tagRooms/${code}/hostState`, { seq, matchRound, stateJson: JSON.stringify(nextState), updatedAt: Date.now() });
  await publishTagViews(db, code, nextState, events, seatsMap, seq, matchRound);
  if (nextState.winner !== null) {
    const seats = seatsMap || (await db.get(`tagRooms/${code}/seats`)) || {};
    for (let s = 0; s < 4; s++) if (seats[s]?.seatType === 'human') await db.set(`tagRooms/${code}/seats/${s}`, { ...seats[s], ready: false });
    await db.update(`tagRooms/${code}/meta`, { status: 'finished', winner: nextState.winner });
  }
  return { ok: true, state: nextState, events, seq };
}

export async function stepHostTagAi(db, roomId, fullState, aiDifficulty = 'medium', forcedSeat = null, seatsMap = null, seq = 2, matchRound = 1) {
  if (!fullState || fullState.winner !== null) return null;
  let seat = forcedSeat;
  if (seat === null) {
    if (fullState.pending?.type === 'CHAIN_RESPONSE') {
      const t = fullState.pending.respondingTeam;
      const aiCand = [t, t + 2].find((s) => fullState.players[s] && !fullState.players[s].eliminated && fullState.players[s].seatType === 'ai' && !shouldAiYieldToHumanTeammate(fullState, s));
      if (aiCand === undefined) return null;
      seat = aiCand;
    } else {
      const actor = fullState.pending?.player ?? fullState.active;
      if (fullState.players[actor]?.seatType !== 'ai') return null;
      seat = actor;
    }
  }
  const act = chooseTagAiAction(fullState, seat, aiDifficulty);
  if (!act) return null;
  return processHostTagAction(db, roomId, fullState, act, seatsMap, seq, matchRound);
}
