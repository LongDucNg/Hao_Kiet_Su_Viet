// Phase 11: AI 2vs2 Tag Duel phân tầng 4 độ khó (easy/medium/hard/challenge) + Lookahead công bằng trên trạng thái đã che

import { getCardDef } from '../data/cards.js';
import { normalizeDifficulty } from '../data/opponents.js';
import { getRequiredTributesForState } from '../engine/card_mechanics.js';
import { getTagEffectiveStats } from '../engine/tag_effects.js';
import { dispatchTag, getTagLegalActions, validateTagAction } from '../engine/tag_actions.js';
import { maskTagStateForPlayer, partnerOf, teamOf, teamSeats } from '../engine/tag_state.js';
import { cloneState, createCardInstance } from '../engine/state.js';
import { isWinconCard } from './memory.js';
import { evaluateTagState, findTagLethalOrElimAction, getTagBoardSummary, scoreTagChainReaction } from './tag_eval.js';

const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
const DRAW_FIRST = new Set(['chieu_hien_dai_si', 'hoi_the_lung_nhai', 'hieu_trieu_than_tuong', 'chieu_doi_do_thang_long', 'hac_long_linh_thi', 'hong_ngoc_phu']);
const TAG_SEARCH_CFG = Object.freeze({
  easy: { beam: 1, depth: 0, budget: 0, timeMs: 10 },
  medium: { beam: 1, depth: 0, budget: 0, timeMs: 20 },
  hard: { beam: 4, depth: 1, budget: 10, timeMs: 65 },
  challenge: { beam: 6, depth: 2, budget: 26, timeMs: 170 }
});

export function shouldAiYieldToHumanTeammate(state, aiSeat) {
  if (!state?.pending || state.pending.type !== 'CHAIN_RESPONSE') return false;
  if (state.pending.respondingTeam !== teamOf(aiSeat)) return false;
  const mate = state.players[partnerOf(aiSeat)];
  return Boolean(mate && !mate.eliminated && mate.seatType === 'human');
}

function findCardForAction(masked, seat, action) {
  const me = masked.players[seat], myB = masked.teams[teamOf(seat)];
  if (action.zone === 'hand') return me.hand.find((h) => h.uid === action.cardUid) || null;
  if (action.zone === 'grave') return me.grave.find((g) => g.uid === action.cardUid) || null;
  if (action.zone === 'monsters') return myB.monsters.find((m) => m?.uid === action.cardUid) || null;
  if (action.zone === 'field') return myB.field?.uid === action.cardUid ? myB.field : null;
  return myB.spells.find((s) => s?.uid === action.cardUid) || null;
}

function scoreTagAction(masked, seat, action, tier) {
  const isEasy = tier === 'easy', isHigh = tier === 'hard' || tier === 'challenge';
  const me = masked.players[seat], info = getTagBoardSummary(masked, seat);
  const { myT, oppT, myB, oppB, oppBestAtk } = info;
  const hasDrawFirst = isHigh && masked.phase === 'M1' && (me.hand || []).some((c) => DRAW_FIRST.has(c.id) && !(masked.usedEffectsThisTurn || []).some((k) => k.startsWith(`${seat}:${c.id}:`)));

  switch (action.type) {
    case 'SURRENDER': return -99999;
    case 'CANCEL_PENDING': return -2400;
    case 'SKIP_PENDING': return -120;
    case 'SPECIAL_SUMMON_DIVINE': return 100000;
    case 'ROLL_DICE': return 100000;
    case 'FLIP_COIN': return action.call === 'TAILS' ? 99990 : 100000;
    case 'CONTACT_FUSION': {
      const ex = me.extra.find((e) => e.uid === action.fusionUid), d = ex ? getCardDef(ex.id) : null;
      return 1320 + (d?.atk || 2200) * 0.25;
    }
    case 'SPECIAL_SUMMON_HAND': {
      const c = me.hand.find((h) => h.uid === action.cardUid), d = c ? getCardDef(c.id) : null;
      if (d?.id === 'hac_long_dien_anh') return myB.monsters.some((m) => m && getCardDef(m.id)?.series === 'hac_long' && getTagEffectiveStats(masked, m).atk < 2400) ? 1360 : -460;
      return d?.id === 'cu_linh_hoa_nguc' ? (oppBestAtk >= 2500 ? 1320 : -360) : 1280 + (d?.atk || 2500) * 0.2;
    }
    case 'NORMAL_SUMMON': {
      const c = me.hand.find((h) => h.uid === action.cardUid), def = c ? getCardDef(c.id) : null;
      if (!def) return 0;
      if (def.exodiaPiece && def.id !== 'ngu_linh_than_thu' && def.id !== 'ngu_linh_phuong_ta') return -380;
      if ((def.sub || []).includes('flip')) return isHigh ? -420 : 420;
      const req = getRequiredTributesForState(masked, seat, def);
      const drawPen = hasDrawFirst ? -320 : 0;
      if (isHigh && req === 0 && oppBestAtk > (def.atk || 0) && (def.def || 0) >= (def.atk || 0) && !(def.effects || []).some((e) => e.on === 'normalSummon')) return -80 + drawPen;
      return 660 + (def.atk || 1200) * 0.42 + ((def.effects || []).length > 0 ? 190 : 0) + (def.trapLock && info.oppSetST > 0 ? 420 : 0) + drawPen;
    }
    case 'NORMAL_SET': {
      const c = me.hand.find((h) => h.uid === action.cardUid), def = c ? getCardDef(c.id) : null;
      if (!def || getRequiredTributesForState(masked, seat, def) > 0) return -480;
      if (def.exodiaPiece && def.id !== 'ngu_linh_lan_ta' && def.id !== 'ngu_linh_long_huu') return 100;
      const isFlip = (def.sub || []).includes('flip'), needWall = oppBestAtk > (def.atk || 0) && (def.def || 0) >= 1500;
      return (isFlip ? 920 : needWall ? 820 : 280) + (def.def || 1000) * 0.16 - (hasDrawFirst ? 280 : 0);
    }
    case 'FLIP_SUMMON': {
      const m = myB.monsters.find((x) => x?.uid === action.cardUid), d = m ? getCardDef(m.id) : null;
      if ((d?.sub || []).includes('flip')) return 1080;
      return (d?.atk || 0) >= 1400 && (info.oppTotalMons === 0 || (d?.atk || 0) > Math.min(info.oppMinAtk, info.oppMinDef)) ? 540 : -240;
    }
    case 'SET_SPELL_TRAP': {
      const c = me.hand.find((h) => h.uid === action.cardUid), def = c ? getCardDef(c.id) : null;
      if (def?.id === 'dan_trau_co_lau') return 680;
      return def?.kind === 'trap' ? (masked.phase === 'M2' ? 720 : 540) : (def?.sub || []).includes('quick') ? 460 : -620;
    }
    case 'ACTIVATE_EFFECT': {
      const c = findCardForAction(masked, seat, action), def = c ? getCardDef(c.id) : null;
      if (!def) return 100;
      if (def.id === 'binh_ngo_dai_cao') return 100000;
      if (def.id === 'dan_trau_co_lau' && masked.pending?.type !== 'CHAIN_RESPONSE') return masked.active === seat ? -960 : 920;
      const chainRes = scoreTagChainReaction(masked, seat, action, def, tier, info);
      if (chainRes !== null) return chainRes;
      if (DRAW_FIRST.has(def.id) && masked.phase === 'M1') return 1480;
      if ((def.sub || []).includes('field') && myB.field?.faceUp && myB.field.id === def.id) return -920;
      if (def.id === 'trong_tran' && myB.spells.some((s) => s?.faceUp && s.id === 'trong_tran')) return -450;
      if (def.id === 'cuong_phong_quet_trai') {
        const oppStCnt = oppB.spells.filter(Boolean).length + (oppB.field ? 1 : 0);
        return oppStCnt >= 2 ? 1520 + oppStCnt * 200 : -720;
      }
      if (def.id === 'loi_dinh_dot_kich' && isHigh) {
        const hardFoe = oppB.monsters.some((m) => m?.faceUp && ((m.position === 'ATK' && getTagEffectiveStats(masked, m).atk >= info.myBestAtk) || (m.position === 'DEF' && getTagEffectiveStats(masked, m).def >= info.myBestAtk)));
        if (!hardFoe && info.oppTotalMons === 1 && info.myBestAtk >= 1600) return -480;
      }
      if (def.id === 'hoi_sinh_hao_kiet' && isHigh) {
        const bestG = Math.max(0, ...masked.players.flatMap((pl) => pl.grave || []).map((g) => getCardDef(g.id)?.atk || 0));
        if (bestG <= 1500 && info.myMonCount >= 1 && info.oppBestAtk < info.myBestAtk) return -620;
      }
      if (def.id === 'trung_rong_da_trach' || def.id === 'mot_doi_mot' || def.id === 'long_vuong_hoi_trieu' || def.id === 'long_hon_troi_day' || def.id === 'hac_long_tro_lai') return 1420;
      if (def.id === 'phong_an_than_luc') return oppB.monsters.some((m) => m?.faceUp && !m.effectsNegatedUntilEndOfTurn && (getCardDef(m.id)?.sub || []).includes('effect')) ? 1340 : -620;
      if (def.id === 'ky_tich_dung_hop' || def.id === 'hoi_khi_dung_hop' || def.id === 'dung_hop_hao_khi' || (def.sub || []).includes('ritual')) return 1320;
      if (def.id === 'thien_kiem_phong_tran') return info.oppTotalMons > 0 ? 1280 : -360;
      if (def.id === 'xuc_xac_may_man') return (masked.turn <= 3 || masked.phase === 'M2' || info.myBestAtk === 0) ? -760 : 1080;
      if (def.id === 'xuc_xac_doat_menh') return (masked.phase === 'BP' && masked.turn > 3 && oppBestAtk > 0) ? 1120 : -580;
      if (action.zone === 'monsters') return 940;
      return def.kind === 'spell' ? 820 : 580;
    }
    case 'ACCEPT_TRIGGER': return masked.pending?.trigger?.cardId === 'chu_dong_tu_dao_hanh' ? (me.lp >= 3600 ? 1100 : -200) : 960;
    case 'DECLINE_TRIGGER': return 180;
    case 'DECLARE_ATTACK':
    case 'REPLAY_ATTACK': {
      const atkUid = action.attackerUid || masked.pending?.attackerUid;
      const atkM = myB.monsters.find((m) => m?.uid === atkUid);
      const aAtk = atkM ? getTagEffectiveStats(masked, atkM).atk : 1500;
      if (action.targetUid === null) {
        const tgtPl = masked.players[action.targetPlayer];
        const finishBonus = tgtPl && aAtk >= tgtPl.lp ? 4500 : 0;
        const lowLpBonus = tgtPl ? Math.max(0, (8000 - tgtPl.lp) * 0.25) : 0;
        const scoutAdj = isHigh && info.oppSetST > 0 && myB.monsters.filter((m) => m?.faceUp && m.position === 'ATK' && !m.attacked).length > 1 ? -aAtk * 0.15 : aAtk * 0.3;
        return 1450 + scoutAdj + finishBonus + lowLpBonus;
      }
      const defM = oppB.monsters.find((m) => m?.uid === action.targetUid);
      if (!defM || defM.hidden || !defM.faceUp) return aAtk >= 1500 ? 780 : -240;
      const dSt = getTagEffectiveStats(masked, defM);
      if (defM.position === 'ATK') return aAtk > dSt.atk ? 1220 + dSt.atk * 0.45 + (aAtk - dSt.atk) * 0.3 : (aAtk === dSt.atk ? (isWinconCard(atkM) ? -680 : 120) : -1400);
      return aAtk > dSt.def ? 1020 + dSt.def * 0.35 : -900;
    }
    case 'CHANGE_PHASE': {
      if (action.phase === 'BP') {
        const ready = myB.monsters.filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked && !m.cannotAttackThisTurn);
        if (!ready.length) return -420;
        const minFoe = Math.min(info.oppMinAtk, info.oppMinDef);
        return (info.oppTotalMons === 0 || ready.some((m) => getTagEffectiveStats(masked, m).atk > minFoe || (info.oppSet > 0 && getTagEffectiveStats(masked, m).atk >= 1500))) ? 380 : -360;
      }
      return action.phase === 'M2' ? 140 : 40;
    }
    case 'PASS_CHAIN': return 180;
    case 'SELECT_OPPONENT': return 1200 - (masked.players[action.targetPlayer]?.lp || 8000) * 0.12;
    case 'SELECT_POSITION': return action.position === 'ATK' ? 840 : 620;
    case 'SELECT_TARGET': {
      const oppHit = oppB.monsters.find((m) => m?.uid === action.targetUid) || oppB.spells.find((s) => s?.uid === action.targetUid) || (oppB.field?.uid === action.targetUid ? oppB.field : null);
      if (oppHit) return 980 + (oppHit.faceUp ? getTagEffectiveStats(masked, oppHit).atk * 0.35 + (isWinconCard(oppHit) ? 280 : 0) : 220);
      const myHit = myB.monsters.find((m) => m?.uid === action.targetUid);
      return myHit ? (760 + getTagEffectiveStats(masked, myHit).atk * 0.28) : 680;
    }
    case 'SELECT_TRIBUTE':
    case 'SELECT_COST_TRIBUTE':
    case 'SELECT_RITUAL_TRIBUTE': {
      const m = myB.monsters.find((x) => x?.uid === (action.targetUid || action.tributeUid));
      const mateBossPen = m && m.controller === partnerOf(seat) && isWinconCard(m) ? 550 : 0;
      return 740 - (m ? getTagEffectiveStats(masked, m).atk * 0.25 : 0) - mateBossPen;
    }
    case 'SELECT_COST_DISCARD':
    case 'SELECT_EFFECT_DISCARD':
    case 'DISCARD_HAND_LIMIT': {
      const c = me.hand.find((h) => h.uid === action.cardUid), d = c ? getCardDef(c.id) : null;
      return d?.exodiaPiece || d?.divine ? -900 : 620 - (d?.atk || 1000) * 0.18;
    }
    case 'SELECT_SEARCH': {
      const cand = (masked.pending?.candidates || []).find((c) => c.uid === action.cardUid), d = cand ? getCardDef(cand.id) : null;
      if (!d) return 500;
      return 620 + (cand.zone === 'deck' ? 240 : -100) + (d.atk || 1400) * 0.3;
    }
    default: return 500;
  }
}

// Dựng bản sao mô phỏng 100% công bằng từ maskedTagState (chỉ thay lá ẩn bằng filler trung tính để chạy dispatchTag)
function buildFairTagSim(masked) {
  const sim = cloneState(masked);
  let seq = 1;
  const fill = (c, owner) => (c?.hidden ? Object.assign(createCardInstance('pham_ngu_lao', owner, c.uid || `tb_${seq++}`), { controller: owner, faceUp: false, position: c.position || 'DEF', setTurn: c.setTurn ?? 0 }) : c);
  for (let s = 0; s < 4; s++) {
    const pl = sim.players[s];
    if (!pl) continue;
    pl.deck = pl.deck.map((c) => fill(c, s));
    pl.hand = pl.hand.map((c) => fill(c, s));
    pl.extra = pl.extra.map((c) => fill(c, s));
  }
  for (let t = 0; t < 2; t++) {
    sim.teams[t].monsters = sim.teams[t].monsters.map((m) => fill(m, t));
    sim.teams[t].spells = sim.teams[t].spells.map((s) => fill(s, t));
    if (sim.teams[t].field?.hidden) sim.teams[t].field = fill(sim.teams[t].field, t);
  }
  return sim;
}

function searchTagLookahead(simState, seat, depth, tier, tracker, cfg) {
  let cur = simState;
  for (let g = 0; g < 6 && cur.winner === null && cur.pending; g += 1) {
    if (cur.pending.type === 'CHAIN_RESPONSE') {
      const rt = cur.pending.respondingTeam;
      const alive = teamSeats(rt).filter((s) => cur.players[s] && !cur.players[s].eliminated);
      if (!alive.length) break;
      try { cur = dispatchTag(cur, { type: 'PASS_CHAIN', player: alive[0] }).nextState; } catch { break; }
    } else if (cur.pending.player !== seat) {
      const legal = getTagLegalActions(cur, cur.pending.player).filter((a) => a.type !== 'SURRENDER');
      if (!legal.length) break;
      try { cur = dispatchTag(cur, legal[0]).nextState; } catch { break; }
    } else break;
  }
  if (depth <= 0 || cur.winner !== null || (cur.pending?.player ?? cur.active) !== seat || tracker.nodes >= cfg.budget || (nowMs() - tracker.start) >= cfg.timeMs) {
    return evaluateTagState(maskTagStateForPlayer(cur, seat), seat);
  }
  const legal = getTagLegalActions(cur, seat).filter((a) => a.type !== 'SURRENDER' && a.type !== 'CANCEL_PENDING');
  if (!legal.length) return evaluateTagState(maskTagStateForPlayer(cur, seat), seat);
  const m = maskTagStateForPlayer(cur, seat);
  const ranked = legal.map((a) => ({ a, h: scoreTagAction(m, seat, a, tier) })).sort((x, y) => y.h - x.h).slice(0, 3);
  let best = -Infinity;
  for (const item of ranked) {
    if (tracker.nodes >= cfg.budget || (nowMs() - tracker.start) >= cfg.timeMs) break;
    tracker.nodes += 1;
    try {
      const nxt = dispatchTag(cur, item.a).nextState;
      const val = searchTagLookahead(nxt, seat, cur.pending ? depth : depth - 1, tier, tracker, cfg);
      if (val > best) best = val;
    } catch { /* skip */ }
  }
  return best === -Infinity ? evaluateTagState(m, seat) : best;
}

export function chooseTagAiAction(fullOrMaskedState, aiSeat, difficulty = 'medium') {
  const masked = maskTagStateForPlayer(fullOrMaskedState, aiSeat);
  const rawLegal = getTagLegalActions(fullOrMaskedState, aiSeat);
  const legal = rawLegal.filter((a) => a.type !== 'SURRENDER');
  const pool = legal.length > 1 ? legal.filter((a) => a.type !== 'CANCEL_PENDING') : legal;
  if (!pool.length) return rawLegal[0] || null;
  if (pool.length === 1) return pool[0];

  const tier = normalizeDifficulty(difficulty);
  if (tier === 'hard' || tier === 'challenge') {
    const lethal = findTagLethalOrElimAction(masked, pool, aiSeat);
    if (lethal && validateTagAction(fullOrMaskedState, lethal).valid) return lethal;
  }

  const scored = pool.map((a) => ({ a, h: scoreTagAction(masked, aiSeat, a, tier) })).sort((x, y) => y.h - x.h);
  if (tier === 'easy' && scored.length > 1 && masked.pending?.type !== 'CHAIN_RESPONSE' && scored[0].h < 50000) {
    const topPool = scored.slice(0, 4).filter((x) => x.h >= scored[0].h - 900);
    if (topPool.length > 1) return topPool[(masked.turn + aiSeat + pool.length) % topPool.length].a;
  }
  const cfg = TAG_SEARCH_CFG[tier] || TAG_SEARCH_CFG.medium;
  if (cfg.depth <= 0 || scored[0].h >= 50000 || masked.pending?.type === 'CHAIN_RESPONSE') return scored[0].a;

  const simBase = buildFairTagSim(masked);
  const tracker = { nodes: 0, start: nowMs() };
  let bestAct = scored[0].a, bestVal = -Infinity;
  for (const item of scored.slice(0, cfg.beam)) {
    if (item.h <= -280 && scored[0].h >= 0) continue;
    if (tracker.nodes >= cfg.budget || (nowMs() - tracker.start) >= cfg.timeMs) break;
    tracker.nodes += 1;
    try {
      const nxt = dispatchTag(simBase, item.a).nextState;
      const val = searchTagLookahead(nxt, aiSeat, cfg.depth - 1, tier, tracker, cfg) + item.h * 0.14;
      if (val > bestVal) { bestVal = val; bestAct = item.a; }
    } catch { /* skip */ }
  }
  return validateTagAction(fullOrMaskedState, bestAct).valid ? bestAct : scored[0].a;
}
