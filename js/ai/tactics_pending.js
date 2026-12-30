// Phân tích bàn đấu ẩn thông tin, phân loại schema 166 lá & chấm điểm Pending theo 4 tầng AI (easy | medium | hard | challenge)

import { getCardDef } from '../data/cards.js';
import { normalizeDifficulty } from '../data/opponents.js';
import { getEffectiveStats } from '../engine/effects.js';
import { getRequiredTributesForState } from '../engine/card_mechanics.js';
import { computeThreatScore, isWinconCard } from './memory.js';
import { scoreExpansionPending } from './tactics_expansion.js';

export function getCardOps(def) {
  const ops = [];
  for (const ef of def?.effects || []) {
    for (const d of ef.do || []) ops.push(d);
  }
  return ops;
}

export function isBuffSpellDef(def) {
  if (!def || def.kind !== 'spell') return false;
  if ((def.sub || []).includes('equip')) return true;
  return getCardOps(def).some((d) => (d.op === 'modifyStat' && ((d.atk || 0) > 0 || (d.def || 0) > 0)) || (d.op === 'diceStatAll' && (d.sign ?? 1) > 0));
}

export function isTempAtkBuffDef(def) {
  return getCardOps(def).some((d) => ((d.op === 'modifyStat' && (d.atk || 0) > 0) || (d.op === 'diceStatAll' && (d.sign ?? 1) > 0)) && d.duration === 'endOfTurn');
}

export function isDebuffCardDef(def) {
  return getCardOps(def).some((d) => (d.op === 'modifyStat' && (d.atk || 0) < 0) || (d.op === 'diceStatAll' && (d.sign ?? 1) < 0));
}

export function scoreDiceCardTiming(masked, aiIndex, def, difficulty, oppInfo) {
  const op = getCardOps(def).find((d) => d.op === 'diceStatAll');
  if (!op) return null;
  const isEasy = normalizeDifficulty(difficulty) === 'easy', isBuff = (op.sign ?? 1) > 0;
  const me = masked.players[aiIndex], opp = masked.players[1 - aiIndex];
  const ready = me.monsters.filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked);
  const myBest = Math.max(0, ...ready.map((m) => getEffectiveStats(masked, m).atk)), oppMin = Math.min(oppInfo.minAtk, oppInfo.minDef);
  if (masked.pending?.type === 'CHAIN_RESPONSE') {
    const ctx = masked.pending.context || {};
    if (ctx.event !== 'ATTACK') return isEasy ? 760 : -340;
    const oppAtk = ctx.attackerPlayer !== aiIndex, inc = ctx.attackerAtk || 1500;
    const tgt = me.monsters.find((m) => m && m.uid === ctx.targetUid);
    const mySt = tgt?.faceUp ? (tgt.position === 'ATK' ? getEffectiveStats(masked, tgt).atk : getEffectiveStats(masked, tgt).def) : 0;
    if (!isBuff) return oppAtk && ((ctx.direct && inc >= 1400) || inc >= mySt || inc >= me.lp) ? 1760 : (!oppAtk && oppMin < Infinity && myBest <= oppMin && myBest + 550 > oppMin ? 1620 : (isEasy ? 880 : -360));
    if (oppAtk) return (tgt?.faceUp && inc >= mySt && mySt + 550 > inc) ? 1680 : (isEasy ? 840 : -380);
    return (ctx.direct && (ctx.attackerAtk || myBest) + 500 >= opp.lp) || (ctx.targetAtk > 0 && (ctx.attackerAtk || myBest) <= ctx.targetAtk && (ctx.attackerAtk || myBest) + 550 > ctx.targetAtk) ? 1660 : (isEasy ? 820 : -380);
  }
  if (!isBuff) return (masked.phase === 'BP' && masked.turn > 1 && ready.length > 0 && oppMin < Infinity && myBest <= oppMin && myBest + 550 > oppMin) ? 1240 : (isEasy ? 460 : -680);
  if (masked.turn === 1 || masked.phase === 'M2' || ready.length === 0) return -920;
  const swings = (oppInfo.bestAtk > 0 && myBest <= oppInfo.bestAtk && myBest + 550 > oppInfo.bestAtk) || (oppMin < Infinity && myBest <= oppMin && myBest + 550 > oppMin) || (oppInfo.totalMons === 0 && (ready.length >= 2 || myBest + 500 >= opp.lp));
  return swings ? 1180 : (isEasy ? 520 : -540);
}

export function isHighThreatDef(def) {
  if (!def) return false;
  return getCardOps(def).some((d) => ['win', 'destroy', 'banish', 'specialSummon', 'draw', 'search'].includes(d.op));
}

export function findCardInMasked(masked, aiIndex, uid) {
  if (!uid) return null;
  for (const idx of [aiIndex, 1 - aiIndex]) {
    const pl = masked.players[idx];
    const hit = pl.hand.find((c) => !c.hidden && c.uid === uid)
      || pl.monsters.find((m) => m && !m.hidden && m.uid === uid)
      || pl.spells.find((s) => s && !s.hidden && s.uid === uid)
      || (pl.field && !pl.field.hidden && pl.field.uid === uid ? pl.field : null)
      || pl.grave.find((g) => g.uid === uid)
      || pl.extra.find((e) => !e.hidden && e.uid === uid);
    if (hit) return { card: hit, owner: idx };
  }
  return null;
}

export function hasSameSpellBuffOnMonster(masked, aiIndex, spellId, monster) {
  if (!spellId || !monster) return false;
  if ((monster.modifiers || []).some((m) => m.sourceKind === 'spell' && m.sourceCardId === spellId)) return true;
  const pl = masked.players[aiIndex];
  return (pl.spells || []).some((s) => s && s.faceUp && s.id === spellId && s.equipTargetUid === monster.uid);
}

export function getOppBoardSummary(masked, aiIndex) {
  const opp = masked.players[1 - aiIndex];
  let bestAtk = 0, bestDef = 0, minAtk = Infinity, minDef = Infinity, faceUpCount = 0, setCount = 0, faceUpBackrow = 0, setBackrow = 0;
  for (const m of opp.monsters || []) {
    if (!m) continue;
    if (m.hidden || !m.faceUp) { setCount += 1; continue; }
    faceUpCount += 1;
    const st = getEffectiveStats(masked, m);
    if (m.position === 'ATK') { bestAtk = Math.max(bestAtk, st.atk); minAtk = Math.min(minAtk, st.atk); }
    else { bestDef = Math.max(bestDef, st.def); minDef = Math.min(minDef, st.def); }
  }
  for (const s of opp.spells || []) {
    if (!s) continue;
    if (s.hidden || !s.faceUp) setBackrow += 1; else faceUpBackrow += 1;
  }
  if (opp.field?.faceUp) faceUpBackrow += 1;
  return { bestAtk, bestDef, minAtk, minDef, faceUpCount, setCount, totalMons: faceUpCount + setCount, faceUpBackrow, setBackrow };
}

export function scorePendingChoice(masked, aiIndex, action, difficulty = 'medium', memory = null) {
  const tier = normalizeDifficulty(difficulty);
  const isEasy = tier === 'easy';
  const isHigh = tier === 'hard' || tier === 'challenge';
  const me = masked.players[aiIndex], opp = masked.players[1 - aiIndex], p = masked.pending || {};
  const expPending = scoreExpansionPending(masked, aiIndex, action, tier, findCardInMasked);
  if (expPending !== null) return expPending;

  if (action.type === 'SELECT_TARGET') {
    const found = findCardInMasked(masked, aiIndex, action.targetUid);
    if (!found) return 100;
    const def = getCardDef(found.card.id);
    const actId = p.activation?.cardId || '';
    const actDef = getCardDef(actId);
    const isBuffAct = isBuffSpellDef(actDef) || isTempAtkBuffDef(actDef);
    const isDebuffAct = isDebuffCardDef(actDef);
    const inGrave = me.grave.some((g) => g.uid === action.targetUid) || opp.grave.some((g) => g.uid === action.targetUid);

    if (inGrave) {
      const val = Math.max(def?.atk || 0, def?.def || 0) + (isHigh && (def?.effects || []).length > 0 ? 280 : 0);
      if (actId === 'hoi_sinh_hao_kiet') return 820 + val * (isEasy ? 0.12 : 0.42) + (found.owner !== aiIndex ? 90 : 0);
      return found.owner === aiIndex ? (800 + val * (isEasy ? 0.1 : 0.36)) : (600 + val * 0.2);
    }
    if (found.owner === aiIndex) {
      const targetedByOpp = (masked.chain || []).some((l) => l.player !== aiIndex && (l.targets || []).includes(found.card.uid));
      if (actId === 'ke_nghi_binh') return targetedByOpp ? 1350 : (found.card.position === 'ATK' ? -700 : 120);
      if (isDebuffAct && found.card.position === 'ATK') return -700;
      if (!isEasy && isBuffAct && hasSameSpellBuffOnMonster(masked, aiIndex, actId, found.card)) return -920;
      const st = getEffectiveStats(masked, found.card);
      const wantsDef = actId === 'ao_giap_lac_viet';
      const posBonus = !isEasy ? (wantsDef ? (found.card.position === 'DEF' ? 180 : 60) : (found.card.position === 'ATK' ? 280 : -120)) : 0;
      const pierceBonus = isHigh && actId === 'thuan_thien_kiem' && !st.piercing ? 280 : 0;
      const swordBonus = actId === 'thuan_thien_kiem' && found.card.id === 'binh_ngo_kiem_thanh' ? 320 : 0;
      const winconBonus = tier === 'challenge' && isWinconCard(found.card) ? 140 : 0;
      const stat = wantsDef ? st.def : st.atk;
      return 620 + stat * (isEasy ? 0.1 : 0.35) + posBonus + pierceBonus + swordBonus + winconBonus;
    }
    if (def?.kind === 'monster') {
      const st = getEffectiveStats(masked, found.card);
      if (actId === 'ke_nghi_binh') {
        const swing = found.card.position === 'ATK' ? Math.max(0, st.atk - st.def) : -400;
        return 700 + swing * 0.6 + st.atk * 0.25;
      }
      if (isDebuffAct) return 780 + (found.card.position === 'ATK' ? st.atk * 0.45 : st.def * 0.15);
      if (isEasy) return 700 + Math.max(st.atk, st.def) * 0.1;
      const threat = isHigh ? computeThreatScore(masked, aiIndex, found.card, memory) * 7 : 0;
      const eqBonus = (found.card.equips?.length || 0) * 320;
      return 820 + Math.max(st.atk, st.def) * 0.35 + eqBonus + threat;
    }
    if (isEasy) return 550;
    const threat = isHigh ? computeThreatScore(masked, aiIndex, found.card, memory) * 5 : 0;
    const deathUrgent = def?.destinyLetter ? 1800 : 0;
    return (found.card.faceUp ? 920 : 500) + threat + deathUrgent;
  }

  if (action.type === 'SELECT_SEARCH') {
    const cand = (p.candidates || []).find((x) => x.uid === action.cardUid);
    const def = cand ? getCardDef(cand.id) : null;
    if (!def) return 400;
    // Tầng 1 (Dễ): không tối ưu chuỗi tìm bài combo (như lam_son)
    if (isEasy) return 480;
    const myFieldIds = new Set([...me.monsters.filter(Boolean).map((m) => m.id), ...me.spells.filter(Boolean).map((s) => s.id), me.field?.id].filter(Boolean));
    const myHandIds = new Set(me.hand.map((c) => c.id));
    if (def.exodiaPiece) return 1450;
    if (tier === 'challenge' && def.id === 'thuan_thien_kiem' && myFieldIds.has('le_loi') && !myFieldIds.has('thuan_thien_kiem')) return 1260;
    if (tier === 'challenge' && def.id === 'hoi_sinh_hao_kiet' && me.grave.some((g) => (getCardDef(g.id)?.atk || 0) >= 1800)) return 1100;
    if (tier === 'challenge' && def.id === 'dung_hop_hao_khi' && me.extra.length > 0) return 1180;
    if (tier === 'challenge' && def.archetype === 'ngu_hanh_than_tuong' && myHandIds.has('dung_hop_hao_khi') && !myHandIds.has(def.id)) return 1120;
    if ((def.sub || []).includes('field') && !me.field && !myHandIds.has(def.id)) return 940;
    if ((def.sub || []).includes('equip') && !myHandIds.has(def.id)) return 880;
    if (isHigh && def.id === 'tap_kich_dem' && getOppBoardSummary(masked, aiIndex).faceUpBackrow > 0) return 940;
    const dupPenalty = myHandIds.has(def.id) ? -220 : 0;
    return 620 + (def.atk || 1500) * 0.22 + dupPenalty;
  }

  if (action.type === 'SELECT_DISCARD' || action.type === 'SELECT_COST_DISCARD' || action.type === 'SELECT_EFFECT_DISCARD') {
    const c = me.hand.find((x) => x.uid === action.cardUid);
    const def = c ? getCardDef(c.id) : null;
    if (!def) return 300;
    if (isEasy) return 480;
    if (def.id === 'binh_ngo_dai_cao' || def.divine || def.destinyLetter || def.exodiaPiece) return -900;
    const isDupField = (def.sub || []).includes('field') && (me.field?.id === def.id || me.hand.filter((x) => x.id === def.id).length > 1);
    if (isDupField) return 920;
    if ((def.sub || []).includes('ritual') && def.kind === 'monster' && !me.hand.some((x) => x.id === def.ritualSpell)) return 780;
    // Quản lý gạch bài chuẩn pro: khi sân trống và tay kẹt nhiều quái Hiến tế Lv5+, bỏ gạch Lv7+/trùng thay vì bỏ quái Lv<=4 duy nhất!
    const myMonsCount = me.monsters.filter(Boolean).length;
    const lv4Playables = me.hand.filter((x) => { const d = getCardDef(x.id); return d?.kind === 'monster' && !d.specialSummonOnly && (d.level || 0) <= 4; });
    const reqTrib = def.kind === 'monster' ? getRequiredTributesForState(masked, aiIndex, def) : 0;
    if (tier === 'challenge' && def.kind === 'monster' && !def.specialSummonOnly) {
      if (reqTrib === 0 && myMonsCount === 0 && lv4Playables.length <= 1) return -620;
      if (reqTrib >= 2 && myMonsCount < 2) return 760;
      const tribCount = me.hand.filter((x) => { const d = getCardDef(x.id); return d?.kind === 'monster' && getRequiredTributesForState(masked, aiIndex, d) > 0; }).length;
      if (reqTrib >= 1 && myMonsCount === 0 && tribCount >= 2) return 680; // Tay kẹt ≥2 quái hiến tế
    }
    if (tier === 'challenge' && isWinconCard(def) && reqTrib <= myMonsCount) return -380;
    const keepVal = def.kind === 'monster' ? ((def.atk || 0) * 0.22 + ((def.effects || []).length ? 180 : 0)) : 320;
    return 600 - keepVal;
  }

  if (action.type === 'SELECT_OPP_TRIBUTE') {
    const found = findCardInMasked(masked, aiIndex, action.targetUid);
    if (!found) return 500;
    if (found.card.hidden || !found.card.faceUp) return 620;
    const st = getEffectiveStats(masked, found.card);
    return 700 + Math.max(st.atk, st.def) * 0.45 + computeThreatScore(masked, aiIndex, found.card, memory) * 6;
  }

  if (action.type === 'SELECT_TRIBUTE' || action.type === 'SELECT_COST_TRIBUTE' || action.type === 'SELECT_RITUAL_TRIBUTE') {
    const found = findCardInMasked(masked, aiIndex, action.targetUid || action.tributeUid);
    const def = found ? getCardDef(found.card.id) : null;
    if (!def) return 400;
    if (isEasy) return 500 - (def.atk || 0) * 0.08;
    const drawBonus = isHigh && def.id === 'luu_nhan_chu_lam_son' ? 460 : 0;
    const spentFlip = (def.sub || []).includes('flip') && found.card.faceUp ? 220 : 0;
    const winconKeep = tier === 'challenge' && isWinconCard(def) ? 420 : 0;
    const stat = found.card.faceUp ? Math.max(getEffectiveStats(masked, found.card).atk, getEffectiveStats(masked, found.card).def) : Math.max(def.atk || 0, def.def || 0);
    return 700 + drawBonus + spentFlip - stat * 0.28 - (def.divine ? 850 : 0) - winconKeep;
  }

  if (action.type === 'SELECT_FUSION_MONSTER' || action.type === 'SELECT_HAND_SUMMON') {
    const cand = (p.candidates || []).find((x) => x.uid === (action.cardUid || action.fusionUid));
    const def = cand ? getCardDef(cand.id) : null;
    return 650 + (def?.atk || 1500) * 0.3 + (!isEasy && (def?.effects || []).length > 0 ? 200 : 0);
  }
  if (action.type === 'SELECT_POSITION') {
    const def = getCardDef(p.cardId);
    const oppInfo = getOppBoardSummary(masked, aiIndex);
    if (p.mode === 'changePosition') {
      const found = findCardInMasked(masked, aiIndex, p.cardUid);
      const isOpp = found && found.owner !== aiIndex;
      const isFlip = (def?.sub || []).includes('flip');
      if (isOpp) return action.position === 'SET' ? (isFlip ? 420 : 880) : (isFlip ? 760 : 620);
      const targetedByOpp = (masked.chain || []).some((l) => l.player !== aiIndex && (l.targets || []).includes(p.cardUid));
      if (targetedByOpp) return action.position === 'SET' ? 1250 : -200;
      return action.position === 'DEF' ? 720 : 480;
    }
    const isFlip = (def?.sub || []).includes('flip');
    if (action.position === 'SET') return isFlip ? 920 : ((def?.def || 0) >= 1800 && (def?.atk || 0) <= 1300 ? 640 : 320);
    if (action.position === 'ATK') return (def?.atk || 0) >= (def?.def || 0) && (masked.turn > 1 || (def?.atk || 0) >= 1800) && (oppInfo.bestAtk <= (def?.atk || 0) || oppInfo.totalMons === 0) ? 900 : 540;
    return (def?.def || 0) > (def?.atk || 0) ? 840 : 520;
  }
  if (action.type === 'ORDER_TOP_DECK') {
    const top = p.topCards || [];
    const firstPiece = top[0] && getCardDef(top[0].id)?.exodiaPiece;
    const secondPiece = top[1] && getCardDef(top[1].id)?.exodiaPiece;
    if (secondPiece && !firstPiece) return action.order === 'swap' ? 920 : 200;
    return action.order === 'keep' ? 740 : 480;
  }
  return 420;
}

export function scoreBattleCitySpecial(masked, aiIndex, action, def, oppInfo) {
  const me = masked.players[aiIndex];
  const opp = masked.players[1 - aiIndex];
  if (action.type === 'CONTACT_FUSION') {
    const fc = me.extra.find((e) => e.uid === action.fusionUid);
    const fd = fc ? getCardDef(fc.id) : null;
    return 1420 + (fd?.atk || 2200) * 0.25;
  }
  if (action.type === 'SPECIAL_SUMMON_HAND') {
    const hc = me.hand.find((c) => c.uid === action.cardUid);
    const hd = hc ? getCardDef(hc.id) : null;
    if (hd?.id === 'cu_linh_hoa_nguc') {
      if (opp.lp <= 1000) return 9000;
      const hasAnswer = me.monsters.some((m) => m && m.faceUp && getEffectiveStats(masked, m).atk >= 3000)
        || me.spells.some((s) => s && !s.hidden && ['vong_kim_toa', 'banh_xe_luan_hoi', 'xich_am_hon', 'luu_day_ngoai_xam'].includes(s.id));
      return (oppInfo.bestAtk >= 2500 && hasAnswer) ? 1480 : -420;
    }
    return 1480 + (hd?.atk || 2400) * 0.2;
  }
  if (action.type === 'ACCEPT_TRIGGER') {
    const trigId = masked.pending?.trigger?.cardId;
    if (trigId === 'chu_dong_tu_dao_hanh') return me.lp >= 2400 ? 1850 : -450;
    if (trigId === 'thuong_luong_bat_tu') return me.lp >= 2500 ? 920 : -200;
    return 1050;
  }
  if (!def) return null;
  if (def.id === 'tan_vien_son_thanh') return (oppInfo.totalMons >= 2 || oppInfo.bestAtk >= 3000) ? 2400 : -200;
  if (def.id === 'so_sinh_tu_d') return 1420;
  if (def.id === 'ong_but_thoi_gian') return (oppInfo.totalMons >= 2 || oppInfo.bestAtk >= 2000 || me.monsters.some((m) => m?.faceUp && m.id === 'rong_con')) ? 980 : -350;
  if (def.id === 'coc_tia_cau_mua') { const inc = masked.pending?.context?.attackerAtk || 0; return (inc >= me.lp || inc >= 1500) ? 1680 : -120; }
  if (def.id === 'xich_am_hon' || def.id === 'non_la_an_than' || def.id === 'dan_trau_co_lau') return me.monsters.filter(Boolean).length <= 1 ? 1180 : 620;
  return null;
}

export function getTributeNetDelta(masked, me, def, isSet, aiIndex = masked?.active ?? 0) {
  const req = getRequiredTributesForState(masked, aiIndex, def);
  if (req <= 0) return 0;
  const fieldVals = me.monsters.filter((m) => m && !m.cannotTributeForSummon)
    .map((m) => { const st = getEffectiveStats(masked, m); return Math.max(st.atk, st.def) + (m.equips?.length || 0) * 450 + (m.id === 'luu_nhan_chu_lam_son' ? -300 : 0); })
    .sort((a, b) => a - b);
  if (fieldVals.length < req) return -2000;
  const sacrifice = fieldVals.slice(0, req).reduce((sum, v) => sum + v, 0);
  const effAtk = def.id === 'phu_dong_thien_vuong' ? Math.max(0, (me.hand.length - 1) * 1000)
    : def.id === 'chu_dong_tu_dao_hanh' ? Math.max(0, me.lp - 100) : (def.atk || 0);
  const gain = isSet ? (def.def || 0) : Math.max(effAtk, def.def || 0) + ((def.effects || []).length > 0 || def.trapLock ? 280 : 0);
  return gain - sacrifice * (def.divine ? 0.72 : 0.88);
}
