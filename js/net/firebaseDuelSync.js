// Đồng bộ Firebase RTDB đầy đủ: Link mời ?mode=multi&room, #resume token, Oẳn tù tì 30s, Đồng hồ 90s+180s & Chat

import { createRandomSeed, createRngState, nextInt } from '../engine/rng.js';
import { DEFAULT_RESERVE_SEC, DEFAULT_TURN_SEC, createTurnClock, resetTurnTimer, tickTurnClock } from '../engine/clock.js';
import { tr } from '../i18n.js';
import { isValidRoomCode, normalizeRoomCode } from './room.js';

export const RPS_CHOICES = Object.freeze(['rock', 'paper', 'scissors']);
export const RPS_TIMEOUT_SEC = 30;
const RESUME_STORAGE_KEY = 'hksv_resume_v1';

export function hashDeck(deck) {
  const raw = JSON.stringify({ m: deck?.main || [], e: deck?.extra || [], s: deck?.side || [] });
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) { h ^= raw.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `dk_${(h >>> 0).toString(36)}`;
}

export function generateResumeToken(seed = null) {
  const alpha = 'abcdefghjkmnpqrstuvwxyz23456789';
  let rng = createRngState((seed == null ? createRandomSeed() : (Number(seed) || 1)) ^ 0x9e3779b9);
  let out = '';
  for (let i = 0; i < 16; i++) {
    const r = nextInt(rng, alpha.length);
    rng = r.rngState;
    out += alpha[r.value];
  }
  return out;
}

export function buildInviteUrl(roomCode, baseHref = null) {
  const code = normalizeRoomCode(roomCode);
  const href = baseHref || (typeof window !== 'undefined' ? window.location.href : 'https://imperialartcard.web.app/');
  try {
    const u = new URL(href);
    u.search = `?mode=multi&room=${encodeURIComponent(code)}`;
    u.hash = '';
    return u.toString();
  } catch {
    return `?mode=multi&room=${code}`;
  }
}

export function parseRoomUrlParams(href = null) {
  const raw = href || (typeof window !== 'undefined' ? window.location.href : '');
  try {
    const u = new URL(raw, 'https://imperialartcard.web.app/');
    const mode = u.searchParams.get('mode') || '';
    const room = normalizeRoomCode(u.searchParams.get('room') || '');
    const hashMatch = String(u.hash || '').match(/resume=([a-z0-9_-]+)/i);
    return {
      mode,
      roomCode: isValidRoomCode(room) ? room : '',
      resumeToken: hashMatch ? hashMatch[1] : ''
    };
  } catch {
    return { mode: '', roomCode: '', resumeToken: '' };
  }
}

export function saveResumeSession(record) {
  if (!record?.roomCode || !record?.token) return;
  try { localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify({ ...record, savedAt: Date.now() })); } catch { /* noop */ }
  try {
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      const u = new URL(window.location.href);
      u.searchParams.set('mode', 'multi');
      u.searchParams.set('room', normalizeRoomCode(record.roomCode));
      u.hash = `resume=${record.token}`;
      window.history.replaceState(null, '', u.toString());
    }
  } catch { /* noop */ }
}

export function loadResumeSession() {
  try {
    const raw = JSON.parse(localStorage.getItem(RESUME_STORAGE_KEY) || 'null');
    if (raw?.roomCode && raw?.token && Date.now() - (raw.savedAt || 0) < 24 * 60 * 60 * 1000) return raw;
  } catch { /* noop */ }
  return null;
}

export function clearResumeSession() {
  try { localStorage.removeItem(RESUME_STORAGE_KEY); } catch { /* noop */ }
  try {
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      const u = new URL(window.location.href);
      if (u.searchParams.get('mode') !== 'tag' && (u.searchParams.has('room') || u.hash.includes('resume='))) {
        u.search = '';
        u.hash = '';
        window.history.replaceState(null, '', u.toString());
      }
    }
  } catch { /* noop */ }
}

export function resolveRpsRound(p1Choice, p2Choice) {
  if (!RPS_CHOICES.includes(p1Choice) || !RPS_CHOICES.includes(p2Choice)) return null;
  if (p1Choice === p2Choice) return 'DRAW';
  const p1Wins = (p1Choice === 'rock' && p2Choice === 'scissors')
    || (p1Choice === 'paper' && p2Choice === 'rock')
    || (p1Choice === 'scissors' && p2Choice === 'paper');
  return p1Wins ? 0 : 1;
}

export function pickRandomRps(seed = null) {
  return RPS_CHOICES[nextInt(createRngState(seed == null ? createRandomSeed() : (seed || 1)), 3).value];
}

// Gắn tầng mở rộng (players, RPS 30s, đồng hồ 90s+180s, Chat) lên cùng nhánh rooms/{code}
export function attachRoomExtras({
  transport,
  code,
  role,
  playerName,
  deck,
  nowFn = () => Date.now(),
  onRpsChange = () => {},
  onClockChange = () => {},
  onChatMessages = () => {}
}) {
  const uid = transport.getUid();
  const basePath = `rooms/${normalizeRoomCode(code)}`;
  const slotKey = role === 'host' ? 'p1' : 'p2';
  const saved = loadResumeSession();
  const resumeToken = (saved?.roomCode === normalizeRoomCode(code) && saved?.token) ? saved.token : generateResumeToken(nowFn());

  saveResumeSession({ roomCode: code, token: resumeToken, role });

  let destroyed = false;
  let unsubs = [];
  let rpsState = null;
  let rpsP1 = null;
  let rpsP2 = null;
  let clockState = createTurnClock({ turnSec: DEFAULT_TURN_SEC, reserveSec: DEFAULT_RESERVE_SEC });
  let clockUpdatedAt = nowFn();
  let chatCounter = 0;

  // Đăng ký thông tin kỳ thủ công khai (giữ resumeToken bí mật ở máy cục bộ, không ghi lên nhánh đọc chung)
  transport.set(`${basePath}/players/${slotKey}`, {
    uid,
    name: playerName || (role === 'host' ? tr('Chủ phòng', 'Host') : tr('Khách', 'Guest')),
    deckHash: hashDeck(deck),
    ready: true,
    connected: true,
    updatedAt: nowFn()
  }).catch(() => {});

  async function tryEvaluateRps() {
    if (role !== 'host' || destroyed || !rpsState || rpsState.winner != null) return;
    if (!rpsP1 || !rpsP2 || rpsP1.round !== rpsState.round || rpsP2.round !== rpsState.round) return;
    if (rpsState.epoch && (rpsP1.epoch !== rpsState.epoch || rpsP2.epoch !== rpsState.epoch)) return;
    const outcome = resolveRpsRound(rpsP1.choice, rpsP2.choice);
    if (!outcome && outcome !== 0) return;
    if (outcome === 'DRAW') {
      const next = {
        epoch: rpsState.epoch || nowFn(),
        round: rpsState.round + 1,
        lastTieChoice: rpsP1.choice,
        deadlineAt: nowFn() + RPS_TIMEOUT_SEC * 1000,
        winner: null,
        starter: null
      };
      rpsState = next;
      await transport.set(`${basePath}/rps`, next);
    } else {
      const next = { ...rpsState, p1Choice: rpsP1.choice, p2Choice: rpsP2.choice, winner: outcome };
      rpsState = next;
      await transport.set(`${basePath}/rps`, next);
    }
  }

  unsubs.push(transport.subscribe(`${basePath}/rps`, (val) => {
    if (!val || destroyed) return;
    rpsState = val;
    onRpsChange(val);
  }));

  if (role === 'host') {
    unsubs.push(transport.subscribe(`${basePath}/rpsChoices/p1`, (val) => {
      rpsP1 = val;
      tryEvaluateRps().catch(() => {});
    }));
    unsubs.push(transport.subscribe(`${basePath}/rpsChoices/p2`, (val) => {
      rpsP2 = val;
      tryEvaluateRps().catch(() => {});
    }));
  }

  unsubs.push(transport.subscribe(`${basePath}/clock`, (val) => {
    if (!val || destroyed) return;
    clockState = val;
    clockUpdatedAt = val.updatedAt || nowFn();
    onClockChange(val);
  }));

  unsubs.push(transport.subscribe(`${basePath}/chat`, (map) => {
    if (destroyed) return;
    if (!map || typeof map !== 'object') { onChatMessages([]); return; }
    const list = Object.values(map)
      .filter((m) => m && m.text)
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      .map((m) => ({
        id: m.id,
        sender: m.senderName || (m.senderUid === uid ? tr('Bạn', 'You') : tr('Đối thủ', 'Opponent')),
        text: m.text,
        isSelf: m.senderUid === uid,
        createdAt: m.createdAt || 0
      }));
    onChatMessages(list);
  }));

  return {
    resumeToken,
    inviteUrl: buildInviteUrl(code),
    getRpsState: () => rpsState,
    async initRps() {
      if (role !== 'host' || destroyed) return;
      if (rpsState && rpsState.round >= 1 && rpsState.winner == null) return;
      const existing = await transport.get(`${basePath}/rps`).catch(() => null);
      if (existing && existing.round >= 1 && existing.winner == null) { rpsState = existing; onRpsChange(existing); return; }
      const initial = { epoch: nowFn(), round: 1, deadlineAt: nowFn() + RPS_TIMEOUT_SEC * 1000, winner: null, starter: null };
      rpsState = initial;
      await transport.set(`${basePath}/rps`, initial);
    },
    async submitRpsChoice(choice, round = null) {
      if (destroyed || !RPS_CHOICES.includes(choice)) return;
      const activeRound = round || rpsState?.round || 1;
      await transport.set(`${basePath}/rpsChoices/${slotKey}`, { uid, choice, round: activeRound, epoch: rpsState?.epoch || 0, updatedAt: nowFn() });
    },
    async forceTimeoutRps() {
      if (role !== 'host' || destroyed || !rpsState || rpsState.winner != null) return;
      const r = rpsState.round, ep = rpsState.epoch || 0;
      if (!rpsP1 || rpsP1.round !== r || (ep && rpsP1.epoch !== ep)) {
        rpsP1 = { uid, choice: pickRandomRps(), round: r, epoch: ep };
        await transport.set(`${basePath}/rpsChoices/p1`, rpsP1);
      }
      if (!rpsP2 || rpsP2.round !== r || (ep && rpsP2.epoch !== ep)) rpsP2 = { choice: pickRandomRps(), round: r, epoch: ep };
      await tryEvaluateRps();
    },
    async syncClock(activePlayer, resetTurn = false) {
      if (role !== 'host' || destroyed) return clockState;
      const now = nowFn();
      const elapsed = Math.max(0, (now - clockUpdatedAt) / 1000);
      const ticked = tickTurnClock(clockState, clockState.activePlayer ?? activePlayer, elapsed);
      clockState = resetTurn ? resetTurnTimer(ticked.clock, activePlayer) : ticked.clock;
      clockState.activePlayer = activePlayer;
      clockState.updatedAt = now;
      clockUpdatedAt = now;
      await transport.set(`${basePath}/clock`, clockState);
      return { clock: clockState, timedOut: ticked.timedOut };
    },
    async sendChat(text) {
      const clean = String(text || '').trim().slice(0, 160);
      if (!clean || destroyed) return;
      const id = `msg_${++chatCounter}_${nowFn().toString(36)}`;
      await transport.set(`${basePath}/chat/${id}`, {
        id,
        senderUid: uid,
        senderName: playerName || (role === 'host' ? tr('Chủ phòng', 'Host') : tr('Khách', 'Guest')),
        text: clean,
        createdAt: nowFn()
      });
    },
    destroy() {
      destroyed = true;
      for (const u of unsubs) u?.();
      unsubs = [];
    }
  };
}
