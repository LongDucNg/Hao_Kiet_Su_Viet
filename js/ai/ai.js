// Factory createDuelAI(difficulty) — 4 tầng AI (easy | medium | hard | challenge) với PIMC Belief Search & công bằng tuyệt đối

import { normalizeDifficulty } from '../data/opponents.js';
import { maskStateForPlayer } from '../engine/state.js';
import { getLegalActions, validateAction } from '../engine/actions.js';
import { buildAIDeckByDifficulty } from './deck_builder.js';
import { createAiMemory, detectArchetypeStyle, findLethalAction, observePublicState } from './memory.js';
import { heuristicScoreAction } from './tactics.js';
import { filterProductiveActions, runBeliefBeamSearch } from './search.js';

export { normalizeDifficulty, buildAIDeckByDifficulty };

export const SEARCH_CFG = Object.freeze({
  easy: {
    rootBeam: 1, innerBeam: 1, depth: 0, worlds: 1, budget: 0, timeLimitMs: 12,
    bpRollout: false, mp2Rollout: false, oppReply: false, oppTraps: false, fullOppCrackback: false,
    lethalCheck: false, multiLethal: false, protectWincon: false, punishMistakes: false
  },
  medium: {
    rootBeam: 1, innerBeam: 1, depth: 0, worlds: 1, budget: 0, timeLimitMs: 25,
    bpRollout: false, mp2Rollout: false, oppReply: false, oppTraps: false, fullOppCrackback: false,
    lethalCheck: false, multiLethal: false, protectWincon: false, punishMistakes: false
  },
  hard: {
    rootBeam: 2, innerBeam: 1, depth: 1, worlds: 1, budget: 4, timeLimitMs: 60,
    bpRollout: false, mp2Rollout: false, oppReply: false, oppTraps: false, fullOppCrackback: false,
    lethalCheck: true, multiLethal: false, protectWincon: false, punishMistakes: false
  },
  challenge: {
    rootBeam: 10, innerBeam: 4, depth: 4, worlds: 3, budget: 220, timeLimitMs: 1450,
    bpRollout: true, mp2Rollout: true, oppReply: false, oppTraps: true, fullOppCrackback: false,
    lethalCheck: true, multiLethal: true, protectWincon: true, punishMistakes: true
  }
});

function pickWeightedNoisyAction(scored, maskedState, aiIndex, { maxPool, band, minScore, decay }) {
  const top = scored[0];
  if (!top || top.h >= 50000 || scored.length === 1 || maskedState.pending?.type === 'CHAIN_RESPONSE') return top?.action || null;
  const pool = scored.slice(0, maxPool).filter((x) => x.h >= minScore && x.h >= top.h - band);
  if (pool.length <= 1) return top.action;
  const me = maskedState.players[aiIndex], opp = maskedState.players[1 - aiIndex];
  const h = (((maskedState.turn * 2654435761) ^ (me.lp * 31) ^ (opp.lp * 17) ^ (me.hand.length * 131) ^ (scored.length * 73) ^ (me.grave.length * 41)) >>> 0);
  const weights = pool.map((x, idx) => Math.max(12, Math.round(decay / (idx + 1) + Math.max(0, x.h - (top.h - band)) * 0.08)));
  let r = h % weights.reduce((s, w) => s + w, 0);
  for (let i = 0; i < pool.length; i += 1) { if (r < weights[i]) return pool[i].action; r -= weights[i]; }
  return top.action;
}

export function chooseAiActionFromMasked(maskedState, legalActions, aiIndex, difficulty = 'medium', memory = null, opts = {}) {
  const tier = normalizeDifficulty(difficulty);
  const candidates = filterProductiveActions(legalActions);
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  const baseCfg = SEARCH_CFG[tier] || SEARCH_CFG.medium;
  const cfg = opts.budget || opts.timeLimitMs || opts.worlds
    ? { ...baseCfg, ...(opts.budget ? { budget: opts.budget } : {}), ...(opts.timeLimitMs ? { timeLimitMs: opts.timeLimitMs } : {}), ...(opts.worlds ? { worlds: opts.worlds } : {}) }
    : baseCfg;

  if (cfg.lethalCheck) {
    const lethal = findLethalAction(maskedState, candidates, aiIndex, Boolean(cfg.multiLethal));
    if (lethal) return lethal;
  }

  const scored = candidates
    .map((action) => ({ action, h: heuristicScoreAction(maskedState, aiIndex, action, tier, memory) }))
    .sort((a, b) => b.h - a.h);

  if (tier === 'easy') return pickWeightedNoisyAction(scored, maskedState, aiIndex, { maxPool: 6, band: 1450, minScore: -420, decay: 40 });
  if (tier === 'medium') return pickWeightedNoisyAction(scored, maskedState, aiIndex, { maxPool: 4, band: 640, minScore: -80, decay: 72 });
  if (scored[0].h >= 50000 || cfg.depth <= 0) return scored[0].action;

  const ctx = {
    cfg, memory,
    timeLimitMs: cfg.timeLimitMs,
    style: (tier === 'hard' || tier === 'challenge') ? detectArchetypeStyle(maskedState, aiIndex) : 'aggro',
    rootTurn: maskedState.turn,
    rootActive: maskedState.active
  };
  return runBeliefBeamSearch(maskedState, scored.slice(0, cfg.rootBeam), aiIndex, tier, cfg, ctx);
}

export function chooseAiAction(state, aiIndex, difficulty = 'medium', memory = null, opts = {}) {
  const masked = maskStateForPlayer(state, aiIndex);
  const legal = getLegalActions(state, aiIndex);
  const chosen = chooseAiActionFromMasked(masked, legal, aiIndex, difficulty, memory, opts);
  if (chosen && validateAction(state, chosen).valid) return chosen;
  return filterProductiveActions(legal).find((a) => validateAction(state, a).valid) || null;
}

export function createDuelAI(difficulty = 'medium', opts = {}) {
  const tier = normalizeDifficulty(difficulty);
  const track = tier === 'hard' || tier === 'challenge';
  let memory = createAiMemory();
  return {
    difficulty: tier,
    observe(maskedState, aiIndex, publicEvents = []) {
      if (track) observePublicState(memory, maskedState, aiIndex, publicEvents);
      return memory;
    },
    chooseActionFromMasked(maskedState, legalActions, aiIndex) {
      if (track) observePublicState(memory, maskedState, aiIndex, []);
      return chooseAiActionFromMasked(maskedState, legalActions, aiIndex, tier, memory, opts);
    },
    chooseAction(state, aiIndex) {
      if (track) observePublicState(memory, maskStateForPlayer(state, aiIndex), aiIndex, []);
      return chooseAiAction(state, aiIndex, tier, memory, opts);
    },
    getMemory: () => memory,
    getOppSignals: () => ({ ...memory.oppSignals, inferredOppArchetype: memory.inferredOppArchetype }),
    resetMemory: () => { memory = createAiMemory(); }
  };
}
