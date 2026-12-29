// Mô phỏng bắt buộc AI vs AI (Mục 6.4): >= 200 ván/cặp kề nhau (easy<medium<hard<challenge > 55%), đổi lượt đi trước, 0 treo/lỗi

import { createGame, getLegalActions, isActionLegal, applyAction } from '../js/engine/actions.js';
import { maskStateForPlayer } from '../js/engine/state.js';
import { buildAIDeckByDifficulty, createDuelAI } from '../js/ai/ai.js';
import { getCardDef } from '../js/data/cards.js';

const GAMES_PER_PAIR = Number(process.argv[2]) || 200;
const MAX_TURNS = 80;
const MAX_STEPS = 1200;
const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

function runSingleDuel(lowTier, highTier, seed, startingPlayer) {
  const d0 = buildAIDeckByDifficulty(lowTier, seed * 2 + 1);
  const d1 = buildAIDeckByDifficulty(highTier, seed * 2 + 2);
  const ai0 = createDuelAI(lowTier);
  const ai1 = createDuelAI(highTier);

  let { state } = createGame({ seed, decks: [d0, d1], startingPlayer });
  let steps = 0;
  let maxDecisionMs = 0;
  let fusions = 0, rituals = 0, divines = 0;

  while (state.winner === null && state.turn <= MAX_TURNS && steps < MAX_STEPS) {
    const actor = state.pending?.player ?? state.active;
    const bot = actor === 0 ? ai0 : ai1;
    const t0 = nowMs();
    const act = bot.chooseAction(state, actor);
    const dt = nowMs() - t0;
    if (dt > maxDecisionMs) maxDecisionMs = dt;

    if (!act || !isActionLegal(state, act)) {
      return { error: `Illegal/null action at turn ${state.turn}, step ${steps}, actor=${actor}`, seed };
    }
    const res = applyAction(state, act);
    for (const ev of res.events) {
      if (ev.type === 'MONSTER_SUMMONED') {
        if (ev.method === 'FUSION') fusions += 1;
        else if (ev.method === 'RITUAL') rituals += 1;
        if (getCardDef(ev.cardId)?.divine) divines += 1;
      }
    }
    ai0.observe(maskStateForPlayer(res.state, 0), 0, res.events);
    ai1.observe(maskStateForPlayer(res.state, 1), 1, res.events);
    state = res.state;
    steps += 1;
  }

  let winner = state.winner;
  let timedOut = false;
  if (winner === null) {
    timedOut = true;
    // Nếu đạt giới hạn lượt, báo cáo rõ (không coi là thắng của bên yếu/mạnh nếu treo bước)
    if (steps >= MAX_STEPS) return { error: `Loop/stall reached MAX_STEPS=${MAX_STEPS} at turn ${state.turn}`, seed };
    winner = state.players[1].lp > state.players[0].lp ? 1 : state.players[0].lp > state.players[1].lp ? 0 : 'DRAW';
  }
  return { winner, turns: state.turn, steps, maxDecisionMs, timedOut, reason: state.winReason || 'TURN_LIMIT', fusions, rituals, divines, seed };
}

const PAIRS = [
  ['easy', 'medium'],
  ['medium', 'hard'],
  ['hard', 'challenge']
];

let anyFail = false;
const tStart = nowMs();

for (const [low, high] of PAIRS) {
  let lowWins = 0, highWins = 0, draws = 0, errors = 0, turnCaps = 0;
  let totalTurns = 0, maxMs = 0, fusions = 0, rituals = 0, divines = 0;
  const errSeeds = [];

  for (let g = 0; g < GAMES_PER_PAIR; g++) {
    const seed = 50000 + PAIRS.findIndex(([a]) => a === low) * 10000 + g * 17 + 3;
    const starter = g % 2;
    const r = runSingleDuel(low, high, seed, starter);
    if (r.error) {
      errors += 1;
      errSeeds.push(`${r.seed}: ${r.error}`);
      continue;
    }
    if (r.winner === 1) highWins += 1;
    else if (r.winner === 0) lowWins += 1;
    else draws += 1;
    if (r.timedOut) turnCaps += 1;
    totalTurns += r.turns;
    if (r.maxDecisionMs > maxMs) maxMs = r.maxDecisionMs;
    fusions += r.fusions; rituals += r.rituals; divines += r.divines;
  }

  const decided = lowWins + highWins;
  const highRate = decided > 0 ? (highWins / decided) * 100 : 0;
  const ok = errors === 0 && highRate > 55 && maxMs < 1000;
  if (!ok) anyFail = true;
  console.log(
    `[${ok ? 'PASS' : 'FAIL'}] ${high.toUpperCase()} vs ${low.toUpperCase()} (${GAMES_PER_PAIR} ván): `
    + `${high}=${highWins} (${highRate.toFixed(1)}%) · ${low}=${lowWins} · hòa=${draws} · `
    + `lỗi=${errors} · turnCap=${turnCaps} · avgTurns=${(totalTurns / GAMES_PER_PAIR).toFixed(1)} · `
    + `maxMs=${maxMs.toFixed(1)}ms · Fusion=${fusions} · Ritual=${rituals} · Divine=${divines}`
  );
  if (errSeeds.length > 0) console.error('  Error seeds:', errSeeds.slice(0, 5));
}

console.log(`Tổng thời gian mô phỏng (${GAMES_PER_PAIR * PAIRS.length} ván): ${((nowMs() - tStart) / 1000).toFixed(1)}s`);
if (anyFail) process.exit(1);
