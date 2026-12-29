// Sinh bộ bài AI ngẫu nhiên theo 4 tầng độ khó trên 166 lá (16 Archetype, coreCards, archetype phụ đồng pool, 15% Thần ở challenge)

import { ARCHETYPE_IDS, DIVINE_TRINITY_IDS, UNIVERSAL_STAPLES, getCardDef, isDivineCard, isExtraDeckCard } from '../data/cards.js';
import { normalizeDifficulty } from '../data/opponents.js';
import { DECK_LIMITS, buildDeck, countCopiesInDeck, getMaxCopiesForCard, validateDeckRules } from '../engine/deck_tools.js';
import { createRngState, nextFloat, nextInt } from '../engine/rng.js';

export const CHALLENGE_DIVINE_CHANCE = 0.15;

const CHALLENGE_PRIORITY_ARCHETYPES = new Set([
  'tay_son', 'lam_son', 'dong_a', 'than_phu', 'long_co', 'am_ty', 'ngu_hanh_than_tuong'
]);

const CHALLENGE_WEIGHTED_POOL = Object.freeze(
  ARCHETYPE_IDS.flatMap((id) => (CHALLENGE_PRIORITY_ARCHETYPES.has(id) ? [id, id] : [id]))
);

export const AI_DECK_TIERS = Object.freeze({
  easy: {
    archetypes: Object.freeze(['co_loa', 'dai_viet_recon', 'van_lang_au_lac', 'thang_long_van_hien']),
    stapleRange: [2, 3],
    stapleRoles: ['defense', 'recovery'],
    maxNegates: 0,
    extraRange: [1, 2],
    sideCount: 4,
    sideRoles: ['defense', 'recovery', 'removal'],
    allowDivine: false
  },
  medium: {
    archetypes: Object.freeze(['bach_dang', 'dong_a', 'thang_long', 'can_vuong_nghia_si', 'tran_hung_dao_fleet', 'hao_han', 'ngu_hanh_than_tuong']),
    stapleRange: [4, 6],
    stapleRoles: ['removal', 'defense', 'draw', 'recovery'],
    maxNegates: 1,
    extraRange: [2, 3],
    sideCount: 6,
    sideRoles: ['removal', 'defense', 'draw', 'recovery'],
    allowDivine: false
  },
  hard: {
    archetypes: Object.freeze(['tay_son', 'lam_son', 'son_nam_myth', 'tran_hung_dao_fleet', 'than_phu', 'long_co', 'am_ty', 'ngu_hanh_than_tuong']),
    stapleRange: [7, 8],
    stapleRoles: ['removal', 'negate', 'draw', 'defense', 'recovery'],
    maxNegates: 1,
    extraRange: [3, 4],
    sideCount: 8,
    sideRoles: ['removal', 'negate', 'defense', 'draw', 'recovery'],
    allowDivine: false
  },
  challenge: {
    archetypes: ARCHETYPE_IDS,
    weightedPool: CHALLENGE_WEIGHTED_POOL,
    stapleRange: [8, 10],
    stapleRoles: ['removal', 'draw', 'negate', 'defense', 'recovery'],
    maxNegates: 3,
    extraRange: [4, 4],
    sideCount: 10,
    sideRoles: ['removal', 'negate', 'defense', 'draw', 'recovery'],
    allowDivine: true
  }
});

const EXTRA_SIDE_TECH = Object.freeze(['coc_bach_dang', 'vuon_khong_nha_trong', 'thuy_tran_coc_ngam', 'ke_phan_gian', 'cam_tu_xuong_giang']);

function pickRange(rng, [minVal, maxVal]) {
  if (maxVal <= minVal) return { value: minVal, rngState: rng };
  const roll = nextInt(rng, maxVal - minVal + 1);
  return { value: minVal + roll.value, rngState: roll.rngState };
}

function populateAiSideDeck(deck, cfg, tier) {
  const target = Math.min(cfg.sideCount || 0, DECK_LIMITS.sideMax);
  if (target <= 0) return deck;
  const side = [];
  const canAddSide = (id) => {
    const def = getCardDef(id);
    if (!def || isExtraDeckCard(id) || isDivineCard(id)) return false;
    const curTotal = countCopiesInDeck(deck, id) + side.filter((x) => x === id).length;
    return curTotal < getMaxCopiesForCard(id);
  };

  for (let pass = 0; pass < 3 && side.length < target; pass += 1) {
    for (const role of cfg.sideRoles || []) {
      if (side.length >= target) break;
      if (role === 'negate' && cfg.maxNegates === 0) continue;
      const cands = UNIVERSAL_STAPLES.filter((s) => s.stapleRole === role);
      const pick = cands[(pass + 1) % cands.length];
      if (pick && canAddSide(pick.id)) side.push(pick.id);
    }
  }
  if (tier === 'hard' || tier === 'challenge') {
    for (const techId of EXTRA_SIDE_TECH) {
      if (side.length >= target) break;
      if (canAddSide(techId)) side.push(techId);
    }
  }
  return { ...deck, side };
}

export function buildAIDeckByDifficulty(difficulty = 'medium', seed = Date.now(), { fullCardPool = false } = {}) {
  const tier = normalizeDifficulty(difficulty);
  const cfg = AI_DECK_TIERS[tier] || AI_DECK_TIERS.medium;
  const safeSeed = (seed === undefined || seed === null) ? Date.now() : seed;
  let rng = createRngState(safeSeed);

  const pool = fullCardPool ? ARCHETYPE_IDS : (cfg.weightedPool || cfg.archetypes);
  const supportPoolIds = fullCardPool ? ARCHETYPE_IDS : cfg.archetypes;
  const archRoll = nextInt(rng, pool.length);
  rng = archRoll.rngState;
  const archetypeId = pool[archRoll.value];

  const staplePick = pickRange(rng, cfg.stapleRange);
  rng = staplePick.rngState;
  const stapleCount = staplePick.value;

  const extraPick = pickRange(rng, cfg.extraRange);
  rng = extraPick.rngState;
  const extraCount = extraPick.value;

  let includeDivine = false;
  let divineCardId = null;
  if (cfg.allowDivine || (fullCardPool && tier !== 'easy')) {
    const divFloat = nextFloat(rng);
    rng = divFloat.rngState;
    if (divFloat.value < CHALLENGE_DIVINE_CHANCE) {
      includeDivine = true;
      const pickGod = nextInt(rng, DIVINE_TRINITY_IDS.length);
      rng = pickGod.rngState;
      divineCardId = DIVINE_TRINITY_IDS[pickGod.value];
    }
  }

  let deck = buildDeck({
    archetypeId,
    supportPoolIds,
    useStaples: true,
    stapleCount,
    extraCount,
    includeDivine,
    divineCardId,
    stapleRoles: cfg.stapleRoles,
    maxNegates: cfg.maxNegates,
    optimizeCurve: tier === 'hard' || tier === 'challenge',
    maxHighMonsters: tier === 'challenge' ? 5 : tier === 'hard' ? 6 : 99
  });

  // Bộ bài có lá Thần phải đủ quái cấp 1–4 để hiến tế (ít nhất 12 lá)
  if (includeDivine) {
    const lowMons = deck.main.filter((id) => { const d = getCardDef(id); return d?.kind === 'monster' && !d.specialSummonOnly && d.level <= 4; }).length;
    if (lowMons < 12) {
      includeDivine = false;
      divineCardId = null;
      deck = buildDeck({
        archetypeId, supportPoolIds, useStaples: true, stapleCount, extraCount,
        includeDivine: false, stapleRoles: cfg.stapleRoles, maxNegates: cfg.maxNegates,
        optimizeCurve: tier === 'hard' || tier === 'challenge',
        maxHighMonsters: tier === 'challenge' ? 5 : tier === 'hard' ? 6 : 99
      });
    }
  }

  deck = populateAiSideDeck(deck, cfg, tier);
  deck.id = `ai_${tier}_${archetypeId}`;
  deck.archetypeId = archetypeId;
  deck.supportArchetypeId = deck.supportArchetypeId || null;
  deck.difficulty = tier;
  deck.includeDivine = includeDivine;
  deck.divineCardId = divineCardId;
  deck.stapleCount = stapleCount;
  deck.extraCount = extraCount;
  deck.seed = safeSeed;

  if (!validateDeckRules(deck).valid) {
    deck = buildDeck({ archetypeId, supportPoolIds, useStaples: true, stapleCount: Math.min(stapleCount, 6), extraCount, includeDivine: false });
    deck.archetypeId = archetypeId;
    deck.supportArchetypeId = deck.supportArchetypeId || null;
    deck.difficulty = tier;
    deck.includeDivine = false;
    deck.divineCardId = null;
    deck.seed = safeSeed;
  }
  return deck;
}
