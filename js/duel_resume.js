// Lưu & tự động khôi phục ván đấu dở khi tải lại trang (F5) cho cả 1vs1 AI/PvP và 2vs2 Offline AI

export const ACTIVE_DUEL_KEY = 'hksv_active_duel_v2';
export const ACTIVE_TAG_DUEL_KEY = 'hksv_active_tag_duel_v1';

const memStore = new Map();
const fallbackStore = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => { memStore.set(k, String(v)); },
  removeItem: (k) => { memStore.delete(k); }
};

function getStore(store) {
  if (store) return store;
  try { if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage; } catch { /* bị chặn */ }
  return fallbackStore;
}

export function saveActiveDuel(payload, store = null) {
  const s = getStore(store);
  if (!payload?.gameState || payload.gameState.winner !== null) { clearActiveDuel(s); return false; }
  try {
    s.setItem(ACTIVE_DUEL_KEY, JSON.stringify({
      version: 2, savedAt: Date.now(), resumeOnBoot: payload.resumeOnBoot !== false,
      duelMode: payload.duelMode || 'ai', opponentId: payload.opponentId || null,
      matchState: payload.matchState || null, gameState: payload.gameState,
      eventHistory: Array.isArray(payload.eventHistory) ? payload.eventHistory.slice(-120) : [],
      seedCounter: Number(payload.seedCounter) || 2026, currentLineKey: payload.currentLineKey || 'intro',
      aiSideSwappedForGame: Number(payload.aiSideSwappedForGame) || 0,
      turnClock: payload.turnClock || null
    }));
    return true;
  } catch { return false; }
}

export function loadActiveDuel(store = null) {
  const s = getStore(store);
  try {
    const raw = s.getItem(ACTIVE_DUEL_KEY); if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data?.gameState || !Array.isArray(data.gameState.players) || data.gameState.players.length !== 2) return null;
    return data.gameState.winner === null ? data : null;
  } catch { return null; }
}

export function setActiveDuelAutoResume(enabled, store = null) {
  const s = getStore(store), cur = loadActiveDuel(s);
  if (!cur) return false;
  try { s.setItem(ACTIVE_DUEL_KEY, JSON.stringify({ ...cur, resumeOnBoot: Boolean(enabled) })); return true; } catch { return false; }
}

export function clearActiveDuel(store = null) {
  try { getStore(store).removeItem(ACTIVE_DUEL_KEY); } catch { /* bỏ qua */ }
}

export function saveActiveTagDuel(payload, store = null) {
  const s = getStore(store);
  if (!payload?.tagState || payload.tagState.winner !== null) { clearActiveTagDuel(s); return false; }
  try {
    s.setItem(ACTIVE_TAG_DUEL_KEY, JSON.stringify({
      version: 1, savedAt: Date.now(), resumeOnBoot: payload.resumeOnBoot !== false,
      tagState: payload.tagState, viewerSeat: Number(payload.viewerSeat) || 0,
      aiDifficulty: payload.aiDifficulty || 'medium', lastOfflineOpts: payload.lastOfflineOpts || { difficulty: 'medium', startingPlayer: 0 },
      tagClock: payload.tagClock || null, lastClockTurn: Number(payload.lastClockTurn) || 1,
      liveActionText: payload.liveActionText || '',
      tagHistory: Array.isArray(payload.tagHistory) ? payload.tagHistory.slice(-70) : []
    }));
    return true;
  } catch { return false; }
}

export function loadActiveTagDuel(store = null) {
  const s = getStore(store);
  try {
    const raw = s.getItem(ACTIVE_TAG_DUEL_KEY); if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data?.tagState || !Array.isArray(data.tagState.players) || data.tagState.players.length !== 4) return null;
    return data.tagState.winner === null ? data : null;
  } catch { return null; }
}

export function setActiveTagDuelAutoResume(enabled, store = null) {
  const s = getStore(store), cur = loadActiveTagDuel(s);
  if (!cur) return false;
  try { s.setItem(ACTIVE_TAG_DUEL_KEY, JSON.stringify({ ...cur, resumeOnBoot: Boolean(enabled) })); return true; } catch { return false; }
}

export function clearActiveTagDuel(store = null) {
  try { getStore(store).removeItem(ACTIVE_TAG_DUEL_KEY); } catch { /* bỏ qua */ }
}
