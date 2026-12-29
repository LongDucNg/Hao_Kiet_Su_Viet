// Lưu trữ localStorage: tự động lưu ván đấu, thưởng BO3 (3/5/7/9 lá theo độ khó), chống trao trùng & thống kê 4 tầng

import { CARDS, getCardDef, resolveCardId } from './data/cards.js';
import { DECK_LIMITS, STARTER_DECK } from './data/decks.js';
import { cloneDeck, migrateDeckLegacyCards } from './data/deck_tools.js';
import { DIFFICULTIES, OPPONENTS_BY_ID, normalizeDifficulty } from './data/opponents.js';
import { createRngState, nextInt } from './engine/rng.js';
export {
  ACTIVE_DUEL_KEY, ACTIVE_TAG_DUEL_KEY, clearActiveDuel, clearActiveTagDuel,
  loadActiveDuel, loadActiveTagDuel, saveActiveDuel, saveActiveTagDuel,
  setActiveDuelAutoResume, setActiveTagDuelAutoResume
} from './duel_resume.js';

export const PROFILE_KEY = 'hksv_profile_v2';
const LEGACY_KEY = 'hksv_save_v1';
export const BO3_WIN_REWARD = Object.freeze({ easy: 3, medium: 5, hard: 7, challenge: 9 });

export function getBo3WinRewardCount(difficulty) {
  return BO3_WIN_REWARD[normalizeDifficulty(difficulty)] ?? BO3_WIN_REWARD.medium;
}

function createEmptyByDifficulty() {
  return Object.fromEntries(DIFFICULTIES.map((d) => [d, { wins: 0, losses: 0 }]));
}

const memoryBacking = new Map();
const fallbackStorage = {
  getItem: (k) => (memoryBacking.has(k) ? memoryBacking.get(k) : null),
  setItem: (k, v) => { memoryBacking.set(k, String(v)); },
  removeItem: (k) => { memoryBacking.delete(k); }
};

function resolveStore(store) {
  if (store) return store;
  try { if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage; } catch { /* bị chặn */ }
  return fallbackStorage;
}

export function createMemoryStorage() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, String(v)); }, removeItem: (k) => { map.delete(k); } };
}

export function createInitialOwnedCounts() {
  const counts = {};
  for (const zone of ['main', 'extra', 'side']) {
    for (const id of STARTER_DECK[zone] || []) counts[id] = Math.min(DECK_LIMITS.maxCopies, (counts[id] || 0) + 1);
  }
  return counts;
}

export function createDefaultProfile() {
  return {
    version: 2,
    stats: { wins: 0, losses: 0, byOpponent: {}, byDifficulty: createEmptyByDifficulty() },
    ownedCounts: createInitialOwnedCounts(),
    deck: cloneDeck(STARTER_DECK),
    onlineDeck: cloneDeck(STARTER_DECK),
    audio: { muted: false, bgmEnabled: true, sfxEnabled: true, volume: 0.65, musicVolume: 1, sfxVolume: 1 },
    lang: 'vi',
    reduceMotion: false,
    chainToggle: 'ON',
    skipDuelistTalk: false,
    arenaTheme: 'crimson',
    sleeveTheme: 'trong_dong',
    tutorialCompleted: false,
    grantedMatchIds: []
  };
}

function normalizeProfile(raw) {
  const def = createDefaultProfile();
  if (!raw || typeof raw !== 'object') return def;

  const owned = { ...def.ownedCounts };
  if (raw.ownedCounts && typeof raw.ownedCounts === 'object') {
    for (const [rawId, count] of Object.entries(raw.ownedCounts)) {
      const id = resolveCardId(rawId);
      if (!getCardDef(id)) continue;
      const n = Math.max(0, Math.min(DECK_LIMITS.maxCopies, Number(count) || 0));
      if (n > 0) owned[id] = Math.min(DECK_LIMITS.maxCopies, Math.max(owned[id] || 0, n));
    }
  }

  const byOpponent = {};
  if (raw.stats?.byOpponent && typeof raw.stats.byOpponent === 'object') {
    for (const [oppId, rec] of Object.entries(raw.stats.byOpponent)) {
      byOpponent[oppId] = { wins: Math.max(0, Number(rec?.wins) || 0), losses: Math.max(0, Number(rec?.losses) || 0) };
    }
  }
  const byDifficulty = createEmptyByDifficulty();
  if (raw.stats?.byDifficulty && typeof raw.stats.byDifficulty === 'object') {
    for (const [k, rec] of Object.entries(raw.stats.byDifficulty)) {
      const dk = normalizeDifficulty(k);
      byDifficulty[dk].wins = Math.max(byDifficulty[dk].wins, Math.max(0, Number(rec?.wins) || 0));
      byDifficulty[dk].losses = Math.max(byDifficulty[dk].losses, Math.max(0, Number(rec?.losses) || 0));
    }
  } else {
    for (const [oppId, rec] of Object.entries(byOpponent)) {
      const opp = OPPONENTS_BY_ID[oppId];
      if (!opp) continue;
      const dk = normalizeDifficulty(opp.difficulty);
      byDifficulty[dk].wins += rec.wins; byDifficulty[dk].losses += rec.losses;
    }
  }

  const migMain = raw.deck?.main ? migrateDeckLegacyCards(raw.deck) : { deck: def.deck, notice: null };
  const migOnline = raw.onlineDeck?.main ? migrateDeckLegacyCards(raw.onlineDeck) : { deck: cloneDeck(migMain.deck), notice: null };
  const deck = migMain.deck;
  const onlineDeck = migOnline.deck;
  const migrationNotice = migMain.notice || migOnline.notice || null;

  const vol = Number(raw.audio?.volume);
  const mVol = Number(raw.audio?.musicVolume);
  const sVol = Number(raw.audio?.sfxVolume);
  return {
    version: 2,
    stats: {
      wins: Math.max(0, Number(raw.stats?.wins) || 0),
      losses: Math.max(0, Number(raw.stats?.losses) || 0),
      byOpponent,
      byDifficulty
    },
    ownedCounts: owned,
    deck,
    onlineDeck,
    audio: {
      muted: Boolean(raw.audio?.muted),
      bgmEnabled: raw.audio?.bgmEnabled !== false,
      sfxEnabled: raw.audio?.sfxEnabled !== false,
      volume: Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : def.audio.volume,
      musicVolume: Number.isFinite(mVol) ? Math.max(0, Math.min(1, mVol)) : 1,
      sfxVolume: Number.isFinite(sVol) ? Math.max(0, Math.min(1, sVol)) : 1
    },
    lang: raw.lang === 'en' ? 'en' : 'vi',
    reduceMotion: Boolean(raw.reduceMotion),
    animSpeed: Number(raw.animSpeed) === 2 ? 2 : 1,
    chainToggle: raw.chainToggle === 'OFF' ? 'OFF' : 'ON',
    skipDuelistTalk: Boolean(raw.skipDuelistTalk),
    arenaTheme: ['crimson', 'bach_dang', 'thang_long', 'lam_son'].includes(raw.arenaTheme) ? raw.arenaTheme : 'crimson',
    sleeveTheme: ['trong_dong', 'long_phung', 'ngoc_bich', 'tu_kim'].includes(raw.sleeveTheme) ? raw.sleeveTheme : 'trong_dong',
    tutorialCompleted: Boolean(raw.tutorialCompleted),
    grantedMatchIds: Array.isArray(raw.grantedMatchIds) ? raw.grantedMatchIds.filter((x) => typeof x === 'string').slice(-30) : [],
    ...(migrationNotice ? { migrationNotice } : {})
  };
}

export function loadProfile(store = null) {
  const s = resolveStore(store);
  try { const raw = s.getItem(PROFILE_KEY) || s.getItem(LEGACY_KEY); return normalizeProfile(raw ? JSON.parse(raw) : null); }
  catch { return createDefaultProfile(); }
}

export function saveProfile(profile, store = null) {
  const s = resolveStore(store);
  try { s.setItem(PROFILE_KEY, JSON.stringify(normalizeProfile(profile))); return true; }
  catch { return false; }
}

export function getUnlockedSummary(profile) {
  const owned = profile?.ownedCounts || {};
  let uniqueUnlocked = 0;
  let totalCopies = 0;
  for (const card of CARDS) {
    const c = Math.min(DECK_LIMITS.maxCopies, owned[card.id] || 0);
    if (c > 0) uniqueUnlocked += 1;
    totalCopies += c;
  }
  return { uniqueUnlocked, totalCards: CARDS.length, totalCopies, maxCopies: CARDS.length * DECK_LIMITS.maxCopies };
}

export function unlockRewardCards(profile, count = BO3_WIN_REWARD.medium, seed = Date.now()) {
  const next = normalizeProfile(profile);
  const owned = { ...next.ownedCounts };
  const unlocked = [];
  let rng = createRngState(seed || 1);

  for (let i = 0; i < count; i++) {
    const unownedPool = CARDS.filter((c) => (owned[c.id] || 0) === 0);
    const partialPool = CARDS.filter((c) => (owned[c.id] || 0) < DECK_LIMITS.maxCopies);
    const pool = unownedPool.length > 0 ? unownedPool : partialPool;
    if (pool.length === 0) break;

    const pick = nextInt(rng, pool.length);
    rng = pick.rngState;
    const chosen = pool[pick.value];
    const prev = owned[chosen.id] || 0;
    const nextCount = Math.min(DECK_LIMITS.maxCopies, prev + 1);
    owned[chosen.id] = nextCount;
    unlocked.push({ cardId: chosen.id, isNew: prev === 0, newCount: nextCount });
  }

  next.ownedCounts = owned;
  return { profile: next, unlocked };
}

export function recordMatchOutcome(profile, { opponentId = null, difficulty = null, won = false, rewardSeed = Date.now(), matchId = null } = {}, store = null) {
  let next = normalizeProfile(profile);
  if (matchId && next.grantedMatchIds.includes(matchId)) {
    return { profile: next, rewards: [], duplicate: true };
  }
  if (won) next.stats.wins += 1;
  else next.stats.losses += 1;

  if (opponentId) {
    const rec = next.stats.byOpponent[opponentId] || { wins: 0, losses: 0 };
    next.stats.byOpponent[opponentId] = { wins: rec.wins + (won ? 1 : 0), losses: rec.losses + (won ? 0 : 1) };
  }
  const rawDiff = difficulty || (opponentId ? OPPONENTS_BY_ID[opponentId]?.difficulty : null);
  const dk = rawDiff ? normalizeDifficulty(rawDiff) : 'medium';
  if (rawDiff) {
    const curD = next.stats.byDifficulty[dk] || { wins: 0, losses: 0 };
    next.stats.byDifficulty[dk] = { wins: curD.wins + (won ? 1 : 0), losses: curD.losses + (won ? 0 : 1) };
  }

  let rewards = [];
  if (won) {
    const granted = unlockRewardCards(next, getBo3WinRewardCount(dk), rewardSeed);
    next = granted.profile;
    rewards = granted.unlocked;
  }
  if (matchId) next.grantedMatchIds = [...next.grantedMatchIds, matchId].slice(-30);

  saveProfile(next, store);
  return { profile: next, rewards, duplicate: false };
}

export function saveAudioSettings(profile, patch, store = null) {
  const next = normalizeProfile(profile);
  next.audio = normalizeProfile({ ...next, audio: { ...next.audio, ...patch } }).audio;
  saveProfile(next, store);
  return next;
}

export function saveLanguageSetting(profile, lang, store = null) {
  const next = normalizeProfile(profile);
  next.lang = lang === 'en' ? 'en' : 'vi';
  saveProfile(next, store);
  return next;
}

export function saveUiPreferences(profile, patch = {}, store = null) {
  const next = normalizeProfile(profile);
  if ('reduceMotion' in patch) next.reduceMotion = Boolean(patch.reduceMotion);
  if ('animSpeed' in patch) next.animSpeed = Number(patch.animSpeed) === 2 ? 2 : 1;
  if ('chainToggle' in patch) next.chainToggle = patch.chainToggle === 'OFF' ? 'OFF' : 'ON';
  if ('skipDuelistTalk' in patch) next.skipDuelistTalk = Boolean(patch.skipDuelistTalk);
  if ('arenaTheme' in patch && ['crimson', 'bach_dang', 'thang_long', 'lam_son'].includes(patch.arenaTheme)) next.arenaTheme = patch.arenaTheme;
  if ('sleeveTheme' in patch && ['trong_dong', 'long_phung', 'ngoc_bich', 'tu_kim'].includes(patch.sleeveTheme)) next.sleeveTheme = patch.sleeveTheme;
  saveProfile(next, store);
  return next;
}
