// Bộ tìm kiếm 2 giai đoạn: Stage 1 Beam + Transposition Cache -> Stage 2 PIMC 3 thế giới & Phản công đối thủ thật

import { maskStateForPlayer } from '../engine/state.js';
import { dispatch, getLegalActions } from '../engine/actions.js';
import { evaluateState } from './evaluate.js';
import { computeBeliefWeights } from './memory.js';
import { heuristicScoreAction, scoreAttackTactic } from './tactics.js';
import { buildBeliefSimState } from './belief.js';

const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

export function filterProductiveActions(legalActions) {
  const raw = (legalActions || []).filter((a) => a.type !== 'SURRENDER');
  return raw.length > 1 ? raw.filter((a) => a.type !== 'CANCEL_PENDING') : raw;
}

function stateKey(st, aiIndex, depth) {
  const me = st.players[aiIndex], op = st.players[1 - aiIndex];
  const sig = (arr) => arr.map((c) => (c ? `${c.id[0]}${c.id.slice(-2)}${c.faceUp ? (c.position?.[0] || 'U') : 'D'}${c.attacked ? 1 : 0}` : '.')).join('');
  return `${depth}|${st.turn}|${st.active}|${st.phase}|${st.pending?.type || ''}|${me.lp}|${op.lp}|${me.hand.length}|${me.normalSummonUsed ? 1 : 0}|${sig(me.monsters)}|${sig(me.spells)}|${sig(op.monsters)}|${sig(op.spells)}`;
}

function pickGreedyAction(simState, actor, tier, memory, allowTraps = true) {
  const acts = filterProductiveActions(getLegalActions(simState, actor));
  if (!acts.length) return null;
  if (!allowTraps && simState.pending?.type === 'CHAIN_RESPONSE') { const p = acts.find((a) => a.type === 'PASS_CHAIN'); if (p) return p; }
  const mask = maskStateForPlayer(simState, actor);
  let best = acts[0], bestH = -Infinity;
  for (const a of acts) { const h = heuristicScoreAction(mask, actor, a, tier, memory); if (h > bestH) { bestH = h; best = a; } }
  return best;
}

function settleOpponentPending(simState, aiIndex, oppReacts = false) {
  let cur = simState;
  for (let g = 0; g < 8 && cur.winner === null; g += 1) {
    const p = cur.pending;
    if (!p || p.player === aiIndex) break;
    if (!oppReacts && p.type === 'CHAIN_RESPONSE') { cur = dispatch(cur, { type: 'PASS_CHAIN', player: p.player }).nextState; continue; }
    if (!oppReacts && p.type === 'CONFIRM_TRIGGER') { cur = dispatch(cur, { type: 'DECLINE_TRIGGER', player: p.player }).nextState; continue; }
    const pick = pickGreedyAction(cur, p.player, oppReacts ? 'hard' : 'medium', null, oppReacts);
    if (!pick) break;
    try { cur = dispatch(cur, pick).nextState; } catch { break; }
  }
  return cur;
}

function settleAllPending(simState, aiIndex, tier, ctx, oppReacts = false) {
  let cur = simState;
  for (let g = 0; g < 10 && cur.winner === null && cur.pending; g += 1) {
    cur = settleOpponentPending(cur, aiIndex, oppReacts);
    if (!cur.pending || cur.winner !== null || cur.pending.player !== aiIndex) break;
    const act = cur.pending.type === 'CHAIN_RESPONSE' ? { type: 'PASS_CHAIN', player: aiIndex } : pickGreedyAction(cur, aiIndex, tier, ctx.memory, true);
    if (!act) break;
    try { cur = dispatch(cur, act).nextState; } catch { break; }
  }
  return cur;
}

function simulateBattleAndMp2(simState, aiIndex, tier, ctx, oppReacts = false) {
  let cur = simState;
  if (cur.winner !== null || cur.active !== aiIndex || cur.pending) return cur;
  if (cur.phase === 'M1' && cur.turn > 1) {
    const bp = getLegalActions(cur, aiIndex).find((a) => a.type === 'CHANGE_PHASE' && a.phase === 'BP');
    if (bp) { try { cur = dispatch(cur, bp).nextState; } catch { return cur; } }
  }
  if (cur.phase === 'BP') {
    for (let step = 0; step < 8 && cur.winner === null && cur.phase === 'BP' && cur.active === aiIndex; step += 1) {
      cur = settleOpponentPending(cur, aiIndex, oppReacts);
      if (cur.winner !== null || cur.active !== aiIndex) break;
      if (cur.pending) {
        if (cur.pending.player !== aiIndex) break;
        const pAct = pickGreedyAction(cur, aiIndex, tier, ctx.memory, true);
        if (!pAct) break;
        try { cur = dispatch(cur, pAct).nextState; } catch { break; }
        continue;
      }
      const mask = maskStateForPlayer(cur, aiIndex);
      const atks = getLegalActions(cur, aiIndex).filter((a) => a.type === 'DECLARE_ATTACK' || a.type === 'REPLAY_ATTACK');
      let bestAtk = null, bestS = 0;
      for (const a of atks) { const s = scoreAttackTactic(mask, aiIndex, a, tier, ctx.memory); if (s > bestS) { bestS = s; bestAtk = a; } }
      if (!bestAtk) break;
      try { cur = dispatch(cur, bestAtk).nextState; } catch { break; }
    }
    cur = settleOpponentPending(cur, aiIndex, oppReacts);
  }
  if (ctx.cfg.mp2Rollout && cur.winner === null && cur.active === aiIndex && !cur.pending && cur.phase === 'BP') {
    const m2 = getLegalActions(cur, aiIndex).find((a) => a.type === 'CHANGE_PHASE' && a.phase === 'M2');
    if (m2) {
      try { cur = dispatch(cur, m2).nextState; } catch { /* noop */ }
      for (let k = 0; k < 3 && cur.winner === null && cur.active === aiIndex && !cur.pending && cur.phase === 'M2'; k += 1) {
        const mask = maskStateForPlayer(cur, aiIndex);
        const allowM2Sum = !cur.players[aiIndex].normalSummonUsed && cur.players[aiIndex].monsters.filter(Boolean).length <= 1;
        const m2Acts = getLegalActions(cur, aiIndex).filter((a) => a.type === 'SET_SPELL_TRAP' || a.type === 'CHANGE_POSITION' || (allowM2Sum && (a.type === 'NORMAL_SUMMON' || a.type === 'NORMAL_SET')));
        let bestM2 = null, bestH = 120;
        for (const a of m2Acts) { const h = heuristicScoreAction(mask, aiIndex, a, tier, ctx.memory); if (h > bestH) { bestH = h; bestM2 = a; } }
        if (!bestM2) break;
        try { cur = dispatch(cur, bestM2).nextState; if (cur.pending) cur = settleAllPending(cur, aiIndex, tier, ctx, oppReacts); } catch { break; }
      }
    }
  }
  return cur;
}

function simulateOpponentCrackback(simState, aiIndex, tier, ctx) {
  const oppIdx = 1 - aiIndex;
  let cur = simState;
  if (cur.active === aiIndex && !cur.pending && cur.winner === null) {
    const ep = getLegalActions(cur, aiIndex).find((a) => a.type === 'CHANGE_PHASE' && a.phase === 'EP');
    if (ep) { try { cur = dispatch(cur, ep).nextState; } catch { /* noop */ } }
  }
  // Chỉ mô phỏng lực lượng THẬT ĐANG LỘ trên sân đối thủ (tránh Strategy Fusion / tự đánh lừa bởi bài tay ảo!)
  for (let step = 0; step < 10 && cur.winner === null; step += 1) {
    const actor = cur.pending?.player ?? cur.active;
    if (actor === aiIndex) {
      const aiAct = pickGreedyAction(cur, aiIndex, tier, ctx.memory, true);
      if (!aiAct) break;
      try { cur = dispatch(cur, aiAct).nextState; } catch { break; }
      continue;
    }
    if (cur.active !== oppIdx) break;
    const oppActs = filterProductiveActions(getLegalActions(cur, oppIdx)).filter((a) => {
      if (['NORMAL_SUMMON', 'NORMAL_SET', 'SET_SPELL_TRAP', 'SPECIAL_SUMMON_HAND', 'CONTACT_FUSION'].includes(a.type)) return false;
      if (a.type === 'ACTIVATE_EFFECT' && cur.pending?.type !== 'CHAIN_RESPONSE') {
        return cur.players[oppIdx].monsters.some((m) => m && m.faceUp && !m.uid.startsWith('bel_') && m.uid === a.cardUid);
      }
      if (a.type === 'DECLARE_ATTACK' || a.type === 'REPLAY_ATTACK') {
        const atkM = cur.players[oppIdx].monsters.find((m) => m && m.uid === a.attackerUid);
        return Boolean(atkM && atkM.faceUp && !atkM.uid.startsWith('bel_'));
      }
      return true;
    });
    if (!oppActs.length) break;
    const oppMask = maskStateForPlayer(cur, oppIdx);
    let pick = oppActs[0], bestH = -Infinity;
    for (const a of oppActs) { const h = heuristicScoreAction(oppMask, oppIdx, a, 'medium', null); if (h > bestH) { bestH = h; pick = a; } }
    if (pick.type === 'CHANGE_PHASE' && pick.phase === 'EP') break;
    if (bestH < 0 && pick.type !== 'PASS_CHAIN') break;
    try { cur = dispatch(cur, pick).nextState; } catch { break; }
  }
  return evaluateState(maskStateForPlayer(cur, aiIndex), aiIndex, {
    oppDrawComp: ctx.rootActive === aiIndex && cur.turn > ctx.rootTurn,
    afterOppReply: true, style: ctx.style, protectWincon: ctx.cfg.protectWincon, punishMistakes: ctx.cfg.punishMistakes
  });
}

function evalLeafFast(simState, aiIndex, tier, ctx, oppReacts = false) {
  let leaf = simState.pending ? settleAllPending(simState, aiIndex, tier, ctx, oppReacts) : simState;
  if (ctx.cfg.bpRollout && ctx.rootActive === aiIndex && leaf.active === aiIndex && !leaf.pending && (leaf.phase === 'M1' || leaf.phase === 'BP')) {
    leaf = simulateBattleAndMp2(leaf, aiIndex, tier, ctx, oppReacts);
  }
  if (leaf.winner === aiIndex) return 100000;
  if (leaf.winner === 1 - aiIndex) return -100000;
  return evaluateState(maskStateForPlayer(leaf, aiIndex), aiIndex, {
    oppDrawComp: ctx.rootActive === aiIndex && leaf.turn > ctx.rootTurn,
    style: ctx.style, protectWincon: ctx.cfg.protectWincon, punishMistakes: ctx.cfg.punishMistakes
  });
}

function searchFast(simState, aiIndex, depth, tier, ctx, tracker, memo) {
  const settled = settleOpponentPending(simState, aiIndex, false);
  if (depth <= 0 || settled.winner !== null || tracker.nodes >= ctx.cfg.budget || (nowMs() - tracker.startMs) >= ctx.timeLimitMs) {
    return { score: evalLeafFast(settled, aiIndex, tier, ctx, false), bestSeq: [] };
  }
  const actor = settled.pending?.player ?? settled.active;
  if (actor !== aiIndex) return { score: evalLeafFast(settled, aiIndex, tier, ctx, false), bestSeq: [] };

  const key = stateKey(settled, aiIndex, depth);
  if (memo.has(key)) return memo.get(key);
  const actions = filterProductiveActions(getLegalActions(settled, aiIndex));
  if (!actions.length) return { score: evalLeafFast(settled, aiIndex, tier, ctx, false), bestSeq: [] };

  const masked = maskStateForPlayer(settled, aiIndex);
  const ranked = actions.map((a) => ({ action: a, h: heuristicScoreAction(masked, aiIndex, a, tier, ctx.memory) }))
    .sort((x, y) => y.h - x.h).slice(0, ctx.cfg.innerBeam);

  let bestScore = -Infinity, bestSeq = [];
  const topH = ranked[0].h;
  for (const item of ranked) {
    if (tracker.nodes >= ctx.cfg.budget || (nowMs() - tracker.startMs) >= ctx.timeLimitMs) break;
    if (item.h <= -260 && topH >= 0) continue;
    tracker.nodes += 1;
    try {
      const res = dispatch(settled, item.action);
      const searchComp = settled.players[aiIndex].deck.length >= 4 && res.events.some((e) => e.type === 'SEARCH_EMPTY') ? 380 : 0;
      const next = settleOpponentPending(res.nextState, aiIndex, false);
      const nextDepth = (settled.pending || next.pending?.player === aiIndex) ? depth : (depth - 1);
      const sub = searchFast(next, aiIndex, nextDepth, tier, ctx, tracker, memo);
      if (sub.score + searchComp > bestScore) { bestScore = sub.score + searchComp; bestSeq = [item.action, ...sub.bestSeq]; }
    } catch { /* bỏ qua nhánh lỗi */ }
  }
  const out = bestScore === -Infinity ? { score: evalLeafFast(settled, aiIndex, tier, ctx, false), bestSeq: [] } : { score: bestScore, bestSeq };
  memo.set(key, out);
  return out;
}

function replayLineInWorld(worldState, firstAction, followSeq, aiIndex, tier, ctx) {
  let cur = worldState, searchComp = 0;
  try {
    const r0 = dispatch(cur, firstAction);
    if (cur.players[aiIndex].deck.length >= 4 && r0.events.some((e) => e.type === 'SEARCH_EMPTY')) searchComp += 380;
    cur = settleOpponentPending(r0.nextState, aiIndex, ctx.cfg.oppTraps);
  } catch { return evaluateState(maskStateForPlayer(worldState, aiIndex), aiIndex, { style: ctx.style }); }
  if (cur.winner === aiIndex) return 100000;
  if (cur.winner === 1 - aiIndex) return -100000;

  for (const act of followSeq) {
    if (cur.winner !== null) break;
    cur = settleOpponentPending(cur, aiIndex, ctx.cfg.oppTraps);
    if (cur.winner !== null || (cur.pending?.player ?? cur.active) !== aiIndex) break;
    const legal = filterProductiveActions(getLegalActions(cur, aiIndex));
    const stepAct = legal.find((l) => l.type === act.type && l.cardUid === act.cardUid && l.targetUid === act.targetUid && l.position === act.position && l.phase === act.phase && l.attackerUid === act.attackerUid && l.tributeUid === act.tributeUid && l.fusionUid === act.fusionUid && l.monsterUid === act.monsterUid && l.call === act.call && l.order === act.order)
      || pickGreedyAction(cur, aiIndex, tier, ctx.memory, true);
    if (!stepAct) break;
    try {
      const r = dispatch(cur, stepAct);
      if (cur.players[aiIndex].deck.length >= 4 && r.events.some((e) => e.type === 'SEARCH_EMPTY')) searchComp += 380;
      cur = settleOpponentPending(r.nextState, aiIndex, ctx.cfg.oppTraps);
    } catch { break; }
  }
  if (cur.pending) cur = settleAllPending(cur, aiIndex, tier, ctx, ctx.cfg.oppTraps);
  if (cur.winner === aiIndex) return 100000;
  if (cur.winner === 1 - aiIndex) return -100000;
  if (ctx.cfg.bpRollout && ctx.rootActive === aiIndex && cur.active === aiIndex && !cur.pending && (cur.phase === 'M1' || cur.phase === 'BP')) {
    cur = simulateBattleAndMp2(cur, aiIndex, tier, ctx, ctx.cfg.oppTraps);
  }
  if (cur.winner === aiIndex) return 100000;
  if (cur.winner === 1 - aiIndex) return -100000;
  const baseEval = evaluateState(maskStateForPlayer(cur, aiIndex), aiIndex, {
    oppDrawComp: ctx.rootActive === aiIndex && cur.turn > ctx.rootTurn,
    style: ctx.style, protectWincon: ctx.cfg.protectWincon, punishMistakes: ctx.cfg.punishMistakes
  });
  if (ctx.cfg.oppReply && ctx.rootActive === aiIndex && !cur.pending) {
    const oppHasVisibleThreat = (cur.players[1 - aiIndex].monsters || []).some((m) => m && !m.hidden && m.faceUp && !m.uid.startsWith('bel_'));
    if (oppHasVisibleThreat) {
      const cb = simulateOpponentCrackback(cur, aiIndex, tier, ctx);
      return searchComp + Math.round(baseEval * 0.45 + cb * 0.55);
    }
  }
  return searchComp + baseEval;
}

export function runBeliefBeamSearch(maskedState, scoredBeam, aiIndex, tier, cfg, ctx) {
  const isSimple = Boolean(maskedState.pending) || maskedState.phase === 'M2';
  const effDepth = isSimple ? Math.min(cfg.depth, 2) : cfg.depth;
  const world0 = buildBeliefSimState(maskedState, aiIndex, ctx.memory, 0);
  const tracker = { nodes: 0, startMs: nowMs() }, memo = new Map(), topH = scoredBeam[0].h;

  const stage1 = [];
  for (const item of scoredBeam) {
    if (item.h <= -280 && topH >= 0) continue;
    if (tracker.nodes > 0 && (tracker.nodes >= cfg.budget || (nowMs() - tracker.startMs) >= ctx.timeLimitMs * 0.65)) break;
    try {
      tracker.nodes += 1;
      const r0 = dispatch(world0, item.action);
      const searchComp = world0.players[aiIndex].deck.length >= 4 && r0.events.some((e) => e.type === 'SEARCH_EMPTY') ? 380 : 0;
      const next = settleOpponentPending(r0.nextState, aiIndex, false);
      if (next.winner === aiIndex) return item.action;
      const bDepth = next.pending?.player === aiIndex ? Math.max(effDepth - 1, 1) : (effDepth - 1);
      const res = searchFast(next, aiIndex, bDepth, tier, ctx, tracker, memo);
      stage1.push({ item, fastScore: res.score + searchComp + item.h * 0.12, seq: res.bestSeq });
    } catch {
      stage1.push({ item, fastScore: evaluateState(maskedState, aiIndex, { style: ctx.style }) + item.h * 0.12, seq: [] });
    }
  }
  if (!stage1.length) return scoredBeam[0].action;
  stage1.sort((a, b) => b.fastScore - a.fastScore);
  if (!cfg.oppReply && cfg.worlds <= 1) return stage1[0].item.action;

  const opp = maskedState.players[1 - aiIndex], hiddenBackrowCnt = (opp.spells || []).filter((s) => s?.hidden).length;
  const hasBackrowPop = maskedState.phase === 'M1' && scoredBeam.some((x) => x.action.type === 'ACTIVATE_EFFECT' && ['tap_kich_dem', 'hoa_cong_pha_trai', 'than_phu_cong_kich', 'co_quan_xz', 'co_quan_xyz', 'le_thanh_tong', 'cuong_phong_quet_trai'].includes(maskedState.players[aiIndex].hand.find((h) => h.uid === x.action.cardUid)?.id || maskedState.players[aiIndex].monsters.find((m) => m?.uid === x.action.cardUid)?.id));
  const myAtkCnt = (maskedState.players[aiIndex].monsters || []).filter((m) => m && m.faceUp && m.position === 'ATK').length;
  const overextRiskM1 = maskedState.phase === 'M1' && hiddenBackrowCnt >= 2 && myAtkCnt >= 2;
  const wCount = (!isSimple && cfg.worlds > 1 && hiddenBackrowCnt > 0 && (maskedState.phase === 'BP' || hasBackrowPop || overextRiskM1)) ? cfg.worlds : 1;
  const worlds = [world0];
  for (let w = 1; w < wCount; w += 1) worlds.push(buildBeliefSimState(maskedState, aiIndex, ctx.memory, w));
  const oppHasFaceUpMon = (opp.monsters || []).some((m) => m && !m.hidden && m.faceUp);
  const bestFast = stage1[0].fastScore, spread = overextRiskM1 ? 2600 : (cfg.oppReply && oppHasFaceUpMon ? 1150 : (cfg.oppReply ? 520 : 380));
  const finalists = stage1.slice(0, isSimple ? 2 : 5).filter((f, idx) => idx === 0 || (bestFast - f.fastScore) <= spread || (overextRiskM1 && f.item.action.type === 'CHANGE_PHASE' && f.item.action.phase === 'BP'));
  if (finalists.length <= 1 || (wCount <= 1 && !cfg.oppReply)) return stage1[0].item.action;
  let bestAction = finalists[0].item.action, bestTotal = -Infinity;
  const weights = computeBeliefWeights(maskedState, aiIndex, ctx.memory, wCount);
  for (const f of finalists) {
    if ((nowMs() - tracker.startMs) >= ctx.timeLimitMs) break;
    let agg = 0, usedW = 0;
    for (let w = 0; w < wCount; w += 1) {
      if (w > 0 && (nowMs() - tracker.startMs) >= ctx.timeLimitMs) break;
      agg += replayLineInWorld(worlds[w], f.item.action, f.seq, aiIndex, tier, ctx) * weights[w];
      usedW += weights[w];
    }
    const total = (usedW > 0 ? agg / usedW : f.fastScore) + f.item.h * 0.12;
    if (total > bestTotal) { bestTotal = total; bestAction = f.item.action; }
  }
  return bestAction;
}
