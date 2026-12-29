// Quản lý Đấu 3 ván (Match BO3): điểm số, chọn người đi trước & đổi Side Deck thích ứng theo bài địch đã lộ (BO3 Memory)

import { getCardDef } from '../data/cards.js';
import { ARCHETYPE_CORE_CARDS } from '../data/archetype_cores.js';
import { normalizeDifficulty } from '../data/opponents.js';
import { cloneDeck, swapWithSideDeck, validateDeckRules } from '../engine/deck_tools.js';
import { buildAIDeckByDifficulty } from './deck_builder.js';

export const MATCH_WINS_NEEDED = 2;

const SIDE_TECH_ROLES = Object.freeze({
  backrow: ['doat_luong_thao', 'hoa_cong_pha_trai', 'tap_kich_dem', 'vuon_khong_nha_trong'],
  summon: ['phan_kich_than_toc', 'coc_bach_dang', 'thuy_tran_coc_ngam', 'luu_day_ngoai_xam', 'chan_dung_tien_quan'],
  negate: ['thien_menh_chieu', 'pha_tran_than_phao', 'chan_dung_tien_quan'],
  tempo: ['ke_phan_gian', 'ke_nghi_binh', 'cam_tu_xuong_giang']
});

const BACKROW_HEAVY_ARCHS = new Set(['am_ty', 'co_loa', 'thang_long', 'dai_viet_recon', 'can_vuong_nghia_si']);
const SPECIAL_HEAVY_ARCHS = new Set(['long_co', 'ngu_hanh_than_tuong', 'son_nam_myth', 'than_phu', 'dong_a', 'lam_son']);

export function createMatchState({ opponentId, difficulty = null, playerDeck, aiDeck = null, isBestOfThree = true, seed = Date.now(), matchId = null }) {
  const resolvedAiDeck = aiDeck ? cloneDeck(aiDeck) : buildAIDeckByDifficulty(difficulty || 'medium', seed);
  const resolvedSeed = resolvedAiDeck.seed ?? seed;
  return {
    matchId: matchId || `bo3_${opponentId || 'ai'}_${resolvedSeed}_${Date.now()}`,
    opponentId,
    difficulty: difficulty ? normalizeDifficulty(difficulty) : (resolvedAiDeck.difficulty || null),
    seed: resolvedSeed,
    lockedArchetypeId: resolvedAiDeck.archetypeId || null,
    lockedSupportArchetypeId: resolvedAiDeck.supportArchetypeId || null,
    isBestOfThree,
    gameNumber: 1,
    scores: [0, 0],
    draws: 0,
    matchWinner: null,
    nextStarterChooser: null,
    playerDeck: cloneDeck(playerDeck),
    aiDeck: resolvedAiDeck
  };
}

export function recordGameOutcome(match, winner) {
  const next = { ...match, scores: match.scores.slice(), playerDeck: cloneDeck(match.playerDeck), aiDeck: cloneDeck(match.aiDeck) };
  if (winner === 0) { next.scores[0] += 1; next.nextStarterChooser = 1; }
  else if (winner === 1) { next.scores[1] += 1; next.nextStarterChooser = 0; }
  else { next.draws += 1; next.nextStarterChooser = null; }
  const needed = next.isBestOfThree ? MATCH_WINS_NEEDED : 1;
  if (next.scores[0] >= needed) next.matchWinner = 0;
  else if (next.scores[1] >= needed) next.matchWinner = 1;
  else next.gameNumber += 1;
  return next;
}

function rankSideInCandidates(sideIds, signals) {
  const sig = signals || {};
  const arch = sig.inferredOppArchetype || null;
  const backrowNeed = (sig.backrowPlays || 0) + (sig.fieldPlays || 0) * 2 + (BACKROW_HEAVY_ARCHS.has(arch) ? 3 : 0);
  const summonNeed = (sig.specialSummons || 0) * 2 + (sig.highAtkSummons || 0) + (SPECIAL_HEAVY_ARCHS.has(arch) ? 3 : 0);
  const trapNeed = (sig.trapTriggers || 0) * 2 + (BACKROW_HEAVY_ARCHS.has(arch) ? 2 : 0);
  return [...new Set(sideIds)].map((id) => {
    let score = 20;
    if (SIDE_TECH_ROLES.backrow.includes(id)) score += 16 + backrowNeed * 13;
    if (SIDE_TECH_ROLES.summon.includes(id)) score += 18 + summonNeed * 13;
    if (SIDE_TECH_ROLES.negate.includes(id)) score += 16 + trapNeed * 13;
    if (SIDE_TECH_ROLES.tempo.includes(id)) score += 12 + (sig.flipPlays || 0) * 8;
    return { id, score };
  }).sort((a, b) => b.score - a.score);
}

function pickFlexOutCard(mainIds, avoidIds, coreSet = null) {
  const candidates = mainIds.filter((id) => !avoidIds.has(id)).map((id, idx) => {
    const def = getCardDef(id);
    if (!def || def.divine || def.destinyLetter || def.exodiaPiece) return { id, score: -999, idx };
    if (coreSet?.has(id) && mainIds.filter((x) => x === id).length <= 1) return { id, score: -900, idx };
    const subs = def.sub || [];
    if (id === 'dung_hop_hao_khi' || subs.includes('ritual') || subs.includes('field')) return { id, score: -500, idx };
    let score = 10;
    if (def.kind === 'trap' && !subs.includes('counter')) score += 28;
    else if (subs.includes('quick') && id === 'ke_nghi_binh') score += 26;
    else if (def.kind === 'monster' && (def.level || 0) <= 4 && (def.effects || []).length === 0) score += 22;
    else if (def.kind === 'monster' && (def.atk || 0) <= 1700) score += 16;
    else if (def.kind === 'spell' && !subs.includes('equip')) score += 12;
    return { id, score, idx };
  }).sort((a, b) => (b.score - a.score) || (b.idx - a.idx));
  return candidates[0]?.score > 0 ? candidates[0].id : mainIds[mainIds.length - 1];
}

export function applyAiSideSwap(aiDeck, difficulty = 'medium', oppSignals = null) {
  if (!aiDeck?.side?.length || !aiDeck?.main?.length) return cloneDeck(aiDeck);
  const tier = normalizeDifficulty(difficulty);
  let cur = cloneDeck(aiDeck);
  const maxSwaps = tier === 'challenge' ? 3 : tier === 'hard' ? 2 : 1;
  const rankedIn = rankSideInCandidates(cur.side, oppSignals);
  const swappedIn = new Set();

  const coreSet = new Set(ARCHETYPE_CORE_CARDS[cur.archetypeId] || []);
  for (let i = 0; i < Math.min(maxSwaps, rankedIn.length); i += 1) {
    const sideCard = rankedIn[i].id;
    if (!cur.side.includes(sideCard)) continue;
    const outCard = pickFlexOutCard(cur.main, new Set([...swappedIn, sideCard]), coreSet);
    if (!outCard || outCard === sideCard) continue;
    const s1 = swapWithSideDeck(cur, 'main', outCard);
    if (!s1.ok) continue;
    const s2 = swapWithSideDeck(s1.deck, 'side', sideCard);
    if (s2.ok && validateDeckRules(s2.deck).valid) { cur = s2.deck; swappedIn.add(sideCard); }
  }
  return cur;
}
