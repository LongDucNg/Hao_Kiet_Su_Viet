// Tư duy chiến thuật 4 tầng chuẩn Yu-Gi-Oh pro: threatScore, sequencing/combo 18 archetype, nhử/né Bẫy & bảo vệ wincon

import { getCardDef } from '../data/cards.js';
import { normalizeDifficulty } from '../data/opponents.js';
import { getEffectiveStats } from '../engine/effects.js';
import { getRequiredTributesForState } from '../engine/card_mechanics.js';
import { computeThreatScore, detectArchetypeStyle, getStaleOppTrapCount, isWinconCard } from './memory.js';
import { getProSequencingBonus, pickOptimalBattleBonus } from './combos.js';
import { scoreExpansionCard } from './tactics_expansion.js';
import {
  getCardOps, isBuffSpellDef, isTempAtkBuffDef, getTributeNetDelta,
  findCardInMasked, hasSameSpellBuffOnMonster, getOppBoardSummary, scorePendingChoice, scoreBattleCitySpecial, scoreDiceCardTiming
} from './tactics_pending.js';

export { findCardInMasked, hasSameSpellBuffOnMonster };

export function scoreAttackTactic(masked, aiIndex, action, difficulty = 'medium', memory = null) {
  const tier = normalizeDifficulty(difficulty);
  const isEasy = tier === 'easy', isHigh = tier === 'hard' || tier === 'challenge', isChal = tier === 'challenge';
  const me = masked.players[aiIndex], opp = masked.players[1 - aiIndex];
  const atkMon = me.monsters.find((m) => m && m.uid === action.attackerUid);
  if (!atkMon) return -1000;
  const atkStats = getEffectiveStats(masked, atkMon);
  const ready = me.monsters.filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked && !m.cannotAttackThisTurn && !m.cannotAttackForever);
  const oppInfo = getOppBoardSummary(masked, aiIndex);
  const staleTraps = isHigh ? getStaleOppTrapCount(memory, masked.turn) : 0;
  const hasTrapLock = me.monsters.some((m) => m?.faceUp && getCardDef(m.id)?.trapLock);
  const optBonus = isChal ? pickOptimalBattleBonus(masked, aiIndex, action) : 0;

  if (action.targetUid === null) {
    if (!isEasy && atkStats.atk >= opp.lp) return 9500 + atkStats.atk;
    if (isChal && !hasTrapLock && (oppInfo.setBackrow > 0 || staleTraps > 0) && ready.length > 1) {
      const minAtk = Math.min(...ready.map((m) => getEffectiveStats(masked, m).atk));
      return 2150 + (atkStats.atk === minAtk ? (560 + (staleTraps > 0 ? 180 : 0)) : -280) + atkStats.atk * 0.1;
    }
    return 2050 + (isEasy ? 160 : atkStats.atk);
  }

  const target = opp.monsters.find((m) => m && m.uid === action.targetUid);
  if (!target) return -500;
  if (target.hidden || !target.faceUp) {
    if (atkStats.atk < (isEasy ? 900 : (isHigh ? 1500 : 1200))) return -380;
    const hasScout = ready.some((m) => m.uid !== atkMon.uid && getEffectiveStats(masked, m).atk >= 1650 && getEffectiveStats(masked, m).atk < atkStats.atk);
    if (isChal && atkStats.atk >= 2400 && hasScout) return 240;
    return 720 + (atkStats.piercing ? 220 : 0) + Math.min(atkStats.atk, 2100) * 0.12;
  }

  const defStats = getEffectiveStats(masked, target);
  if (target.position === 'ATK') {
    if (atkStats.atk > defStats.atk) {
      const dmg = atkStats.atk - defStats.atk;
      if (!isEasy && dmg >= opp.lp) return 9600 + dmg;
      if (isEasy || tier === 'medium') return 1320 + defStats.atk * 0.22 + dmg * 0.25;
      const overKill = isChal && ready.some((m) => {
        if (m.uid === atkMon.uid) return false;
        const alt = getEffectiveStats(masked, m).atk;
        return alt > defStats.atk && alt < atkStats.atk;
      }) && (oppInfo.bestAtk > defStats.atk || oppInfo.totalMons === 1);
      const targetVal = defStats.atk * 0.58 + computeThreatScore(masked, aiIndex, target, memory) * 3.5;
      const baitAdj = (isChal && !hasTrapLock && oppInfo.setBackrow > 0 && ready.length > 1 && atkStats.atk === Math.min(...ready.map((m) => getEffectiveStats(masked, m).atk))) ? 220 : 0;
      return 1540 + targetVal + baitAdj + optBonus - (overKill ? 340 : 0);
    }
    if (atkStats.atk === defStats.atk) {
      if (isEasy || tier === 'medium') return 160;
      if (isChal && isWinconCard(atkMon) && !isWinconCard(target)) return -740;
      return (defStats.atk >= 2400 && oppInfo.bestAtk === defStats.atk) ? 280 : (atkStats.atk <= 1500 ? 50 : -520);
    }
    return -1900 - (defStats.atk - atkStats.atk);
  }

  if (atkStats.atk > defStats.def) {
    const pierceDmg = atkStats.piercing ? (atkStats.atk - defStats.def) : 0;
    if (!isEasy && pierceDmg >= opp.lp) return 9400 + pierceDmg;
    return 1180 + defStats.def * 0.32 + pierceDmg * 0.95 + optBonus;
  }
  if (atkStats.atk === defStats.def) return -260;
  return -1200 - (defStats.def - atkStats.atk);
}

function scoreSpellTrapActivation(masked, aiIndex, action, def, difficulty, memory) {
  const tier = normalizeDifficulty(difficulty);
  const isEasy = tier === 'easy', isHigh = tier === 'hard' || tier === 'challenge';
  const me = masked.players[aiIndex], opp = masked.players[1 - aiIndex];
  const subs = def.sub || [], ops = getCardOps(def), oppInfo = getOppBoardSummary(masked, aiIndex);
  const myFaceUpAtk = me.monsters.filter((m) => m && m.faceUp && m.position === 'ATK');
  const style = isHigh ? detectArchetypeStyle(masked, aiIndex) : 'aggro';

  if (ops.some((d) => d.op === 'win')) return 100000;
  const diceScore = scoreDiceCardTiming(masked, aiIndex, def, tier, oppInfo);
  if (diceScore !== null) return diceScore;
  const specialScore = scoreBattleCitySpecial(masked, aiIndex, action, def, oppInfo);
  if (specialScore !== null) return specialScore;
  const expScore = scoreExpansionCard(masked, aiIndex, action, def, tier, oppInfo, memory);
  if (expScore !== null) return expScore;
  if (subs.includes('field') && me.field?.faceUp && me.field.id === def.id) return -950;
  if (!isEasy && def.id === 'trong_tran' && me.spells.some((s) => s && s.faceUp && s.id === 'trong_tran')) return -450;
  if (!isEasy && isBuffSpellDef(def) && !subs.includes('field') && !subs.includes('continuous')) {
    if (!me.monsters.some((m) => m && m.faceUp && !hasSameSpellBuffOnMonster(masked, aiIndex, def.id, m))) return -960;
  }

  if (tier === 'challenge' && def.id === 'ke_nghi_binh' && masked.pending?.type !== 'CHAIN_RESPONSE') {
    if (masked.turn === 1 || masked.phase === 'M2') return -980;
    const myBest = Math.max(0, ...myFaceUpAtk.map((m) => getEffectiveStats(masked, m).atk));
    const flipHelpsKill = opp.monsters.some((m) => {
      if (!m || m.hidden || !m.faceUp) return false;
      const st = getEffectiveStats(masked, m);
      return (m.position === 'ATK' && st.atk >= myBest && st.def < myBest) || getCardDef(m.id)?.trapLock;
    });
    return flipHelpsKill ? 1040 : -640;
  }

  if (isHigh) {
    const eff = (def.effects || [])[action.effectIndex || 0];
    if (def.id === 'le_lai' && masked.pending?.type !== 'CHAIN_RESPONSE') return -980; // Không tự hiến tế Lê Lai vô ích ngoài chuỗi!
    if (eff?.cost?.lp && me.lp - eff.cost.lp <= 1200 && opp.lp > 2400) return -360;
    if (eff?.cost?.discard) {
      const onlyPosChange = (eff.do || []).every((d) => d.op === 'changePosition' || d.op === 'modifyStat');
      if (onlyPosChange && tier === 'challenge') {
        const myBest = Math.max(0, ...myFaceUpAtk.map((m) => getEffectiveStats(masked, m).atk));
        if (oppInfo.bestAtk < Math.max(2100, myBest) || me.hand.length <= 2) return -480;
      } else if (me.hand.length <= 2 && !subs.includes('counter') && oppInfo.bestAtk < 2200) return -260;
    }
    if ((def.id === 'hich_tuong_si' && (action.effectIndex || 0) === 1 || def.id === 'ly_thuong_kiet' || def.id === 'phan_dinh_phung') && (masked.turn === 1 || masked.phase === 'M2' || myFaceUpAtk.length === 0)) return -820;
  }

  if (isHigh && isTempAtkBuffDef(def) && masked.pending?.type !== 'CHAIN_RESPONSE') {
    if (masked.turn === 1 || masked.phase === 'M2' || myFaceUpAtk.length === 0) return -780;
    const eff = (def.effects || [])[action.effectIndex || 0];
    const gain = (eff?.do || []).find((d) => d.op === 'modifyStat' && (d.atk || 0) > 0)?.atk || 300;
    const myBest = Math.max(0, ...myFaceUpAtk.map((m) => getEffectiveStats(masked, m).atk));
    const oppMinStat = Math.min(oppInfo.minAtk, oppInfo.minDef);
    const helpsWin = (oppInfo.bestAtk > 0 && myBest <= oppInfo.bestAtk && myBest + gain > oppInfo.bestAtk)
      || (oppMinStat < Infinity && myBest <= oppMinStat && myBest + gain > oppMinStat)
      || (oppInfo.totalMons === 0 && myBest + gain >= opp.lp);
    return helpsWin ? 1120 : -460;
  }

  // Kỷ luật giữ Bẫy & Phản Công theo đúng 4 tầng độ khó
  if (masked.pending?.type === 'CHAIN_RESPONSE') {
    const ctx = masked.pending.context || {};
    if (isEasy) return (def.kind === 'trap' || subs.includes('quick')) ? 890 : 480;
    const top = masked.chain[masked.chain.length - 1];
    const topThreat = top ? computeThreatScore(masked, aiIndex, top, memory) : 32;

    if (subs.includes('counter')) {
      const thr = tier === 'challenge' ? 68 : tier === 'hard' ? 60 : 38;
      // Nếu Phép buff của địch giúp quái địch vượt qua quái mạnh nhất mình -> tăng điểm đe dọa để chặn kịp lúc!
      const topDef = top ? getCardDef(top.cardId) : null;
      const myBest = Math.max(0, ...myFaceUpAtk.map((m) => getEffectiveStats(masked, m).atk));
      const swingBoost = (topDef && isBuffSpellDef(topDef) && myBest > 0 && oppInfo.bestAtk > 0 && oppInfo.bestAtk <= myBest && oppInfo.bestAtk + 500 > myBest) ? 28 : 0;
      if (topThreat + swingBoost >= thr || me.lp <= 2800) return 1450 + (topThreat + swingBoost) * 3.2;
      return isHigh ? -360 : 420;
    }
    if (ctx.event === 'ATTACK' && ctx.attackerPlayer !== aiIndex) {
      const inc = ctx.attackerAtk || 1500;
      const lethal = ctx.direct && inc >= me.lp;
      const targetMon = me.monsters.find((m) => m && m.uid === ctx.targetUid);
      const losesMon = targetMon && targetMon.faceUp && inc >= (targetMon.position === 'ATK' ? getEffectiveStats(masked, targetMon).atk : getEffectiveStats(masked, targetMon).def);
      const savesWincon = tier === 'challenge' && targetMon && isWinconCard(targetMon) && losesMon;
      if (def.id === 'phan_kich_than_toc') {
        const oppAtkCount = opp.monsters.filter((m) => m && m.faceUp && m.position === 'ATK').length;
        if (lethal || savesWincon || oppAtkCount >= 2 || (losesMon && inc >= 1700) || (ctx.direct && inc >= 2000)) return 1900 + oppAtkCount * 260;
        return isHigh && me.lp > 3600 ? -360 : 1220;
      }
      if (lethal || savesWincon) return 1720;
      const atkThr = tier === 'challenge' ? 1700 : tier === 'hard' ? 1600 : 1450;
      if (inc >= atkThr || losesMon || (ctx.direct && inc >= 1500)) return 1360;
      return isHigh && me.lp > 4000 ? -340 : 660;
    }
    if (ctx.event === 'SUMMON' && ctx.summonPlayer !== aiIndex) {
      const sumAtk = ctx.summonedAtk || 0;
      const sumThr = tier === 'challenge' ? 1800 : tier === 'hard' ? 1650 : 1500;
      if (sumAtk >= sumThr) return 1420;
      return isHigh ? -340 : 580;
    }
    if (def.kind === 'trap' || subs.includes('quick')) return isHigh && topThreat < 50 ? -320 : 680;
  }

  const destroysBackrow = (def.effects || []).some((e) => {
    const list = Array.isArray(e.target) ? e.target : (e.target ? [e.target] : []);
    return list.some((t) => t?.zone === 'spellTrap' || t?.zone === 'spellTrapField');
  });
  if (!isEasy && destroysBackrow) {
    if ((opp.spells || []).some((s) => s?.faceUp && !s.hidden && getCardDef(s.id)?.destinyLetter)) return 2300;
    if (oppInfo.faceUpBackrow > 0) return 1040;
    if (isHigh && oppInfo.setBackrow === 0) return -450;
    return isHigh ? (getStaleOppTrapCount(memory, masked.turn) > 0 ? 840 : 280) : 560;
  }

  const comboBoost = style === 'combo' ? 150 : 0, ctrlBoost = style === 'control' ? 120 : 0, aggroBoost = style === 'aggro' ? 115 : 0;
  if (ops.some((d) => d.op === 'specialSummon')) return 1380 + comboBoost;
  if (ops.some((d) => d.op === 'draw' || d.op === 'search')) return 1240 + comboBoost + ctrlBoost;
  if (subs.includes('field')) return 1020 + ctrlBoost;
  if (subs.includes('equip')) return myFaceUpAtk.length > 0 ? (1080 + aggroBoost) : 400;
  if (def.kind === 'monster') return 980; // Quái Ignition / Quick trên sân (Cơ Quan XZ/XYZ, Lê Thánh Tông, Chử Đồng Tử...)
  return def.kind === 'spell' ? 760 : 620;
}

export function heuristicScoreAction(masked, aiIndex, action, difficulty = 'medium', memory = null) {
  const tier = normalizeDifficulty(difficulty);
  const isEasy = tier === 'easy', isHigh = tier === 'hard' || tier === 'challenge';
  const me = masked.players[aiIndex], opp = masked.players[1 - aiIndex];
  const oppInfo = getOppBoardSummary(masked, aiIndex);
  const style = isHigh ? detectArchetypeStyle(masked, aiIndex) : 'aggro';
  const seqBonus = getProSequencingBonus(masked, aiIndex, action, tier, memory, oppInfo);

  switch (action.type) {
    case 'CANCEL_PENDING': return -2500;
    case 'SKIP_PENDING': return -140;
    case 'ACCEPT_TRIGGER':
    case 'CONTACT_FUSION':
    case 'SPECIAL_SUMMON_HAND': return scoreBattleCitySpecial(masked, aiIndex, action, null, oppInfo) + seqBonus;
    case 'DECLINE_TRIGGER': return -300;
    case 'SPECIAL_SUMMON_DIVINE': return 100000;
    case 'ROLL_DICE': return 100000;
    case 'FLIP_COIN': return action.call === 'TAILS' ? 99990 : 100000;
    case 'DECLARE_ATTACK':
    case 'REPLAY_ATTACK': return scoreAttackTactic(masked, aiIndex, action, tier, memory);
    case 'CANCEL_ATTACK': return -120;
    case 'FLIP_SUMMON': {
      const m = me.monsters.find((x) => x && x.uid === action.cardUid), def = m ? getCardDef(m.id) : null;
      if ((def?.sub || []).includes('flip')) return (isEasy ? 600 : 1120) + seqBonus;
      const a = def?.atk || 0, d = def?.def || 0, oppMin = Math.min(oppInfo.minAtk, oppInfo.minDef);
      if (tier === 'challenge' && ((oppInfo.bestAtk >= a && a < d) || (oppInfo.bestAtk > a && oppMin >= a && oppInfo.totalMons > 0))) return -780;
      return ((tier === 'challenge' ? (a >= 1400 && (oppInfo.totalMons === 0 || a > oppMin)) : a >= 1200) ? 460 : -240) + seqBonus;
    }
    case 'NORMAL_SUMMON': {
      const c = me.hand.find((x) => x.uid === action.cardUid), def = c ? getCardDef(c.id) : null;
      if (!def) return 0;
      if ((def.sub || []).includes('flip')) return isHigh ? -440 : 460;
      const req = getRequiredTributesForState(masked, aiIndex, def);
      if (req > 0) {
        if (!isHigh) return 520 + (def.atk || 0) * 0.22;
        const delta = getTributeNetDelta(masked, me, def, false, aiIndex);
        const effAtk = def.id === 'phu_dong_thien_vuong' ? Math.max(0, (me.hand.length - 1) * 1000) : (def.atk || 0);
        const jinzoBonus = def.trapLock && (oppInfo.setBackrow + oppInfo.faceUpBackrow) > 0 ? 480 : 0;
        const wallBonus = oppInfo.bestAtk > 0 && effAtk > oppInfo.bestAtk ? 460 : 0;
        return ((delta + wallBonus + jinzoBonus) >= -200 ? (820 + delta * 0.48 + wallBonus + jinzoBonus) : (-340 + delta * 0.2)) + seqBonus;
      }
      const hasOnSummon = (def.effects || []).some((e) => e.on === 'normalSummon');
      const oppMin = Math.min(oppInfo.minAtk, oppInfo.minDef);
      const outclassed = oppInfo.bestAtk > (def.atk || 0) && (oppMin >= (def.atk || 0) || me.lp <= (oppInfo.bestAtk - (def.atk || 0)));
      if (isHigh && !hasOnSummon && outclassed) return ((def.def || 0) >= (def.atk || 0) ? -120 : 140) + seqBonus;
      const styleAdj = style === 'aggro' ? 85 : (style === 'combo' && hasOnSummon ? 170 : 0);
      const punish = tier === 'challenge' && opp.hand.length <= 1 ? 130 : 0;
      return 740 + (def.atk || 0) * (isEasy ? 0.18 : 0.46) + (hasOnSummon ? 260 : 0) + styleAdj + punish + seqBonus;
    }
    case 'NORMAL_SET': {
      const c = me.hand.find((x) => x.uid === action.cardUid), def = c ? getCardDef(c.id) : null;
      if (!def || getRequiredTributesForState(masked, aiIndex, def) > 0) return -540;
      if ((def.sub || []).includes('flip')) return (isHigh ? 940 : 470) + seqBonus;
      if (!isHigh) return (def.def || 0) >= 1900 && (def.atk || 0) <= 1300 ? 640 : 120;
      const oppMin = Math.min(oppInfo.minAtk, oppInfo.minDef);
      const needWall = oppInfo.bestAtk > (def.atk || 0) && (oppMin >= (def.atk || 0) || me.lp <= (oppInfo.bestAtk - (def.atk || 0)));
      return ((needWall || ((def.def || 0) >= 1800 && (def.atk || 0) <= 1450)) ? (880 + (style === 'control' ? 120 : 0)) : 110) + seqBonus;
    }
    case 'CHANGE_POSITION': {
      const m = me.monsters.find((x) => x && x.uid === action.cardUid);
      if (!m) return -320;
      const st = getEffectiveStats(masked, m), oppMin = Math.min(oppInfo.minAtk, oppInfo.minDef);
      if (m.position === 'DEF' && masked.phase === 'M1' && st.atk > st.def && (oppInfo.bestAtk < st.atk || oppInfo.totalMons === 0)) return 480;
      if (tier === 'challenge' && m.position === 'ATK' && masked.phase === 'M1' && oppInfo.faceUpCount > 0 && st.atk <= 1500 && st.atk <= oppMin && (st.def >= st.atk || oppInfo.setBackrow > 0)) return 520;
      if (isHigh && m.position === 'ATK' && masked.phase === 'M2' && (st.def >= st.atk + 250 || (oppInfo.bestAtk > st.atk && st.def >= oppInfo.bestAtk))) return 460;
      return -280;
    }
    case 'SET_SPELL_TRAP': {
      const c = me.hand.find((x) => x.uid === action.cardUid), def = c ? getCardDef(c.id) : null;
      const ctrlBonus = style === 'control' ? 75 : 0;
      if (def?.kind === 'trap') return (masked.phase === 'M2' ? 720 : 540) + ctrlBonus + seqBonus;
      if ((def?.sub || []).includes('quick')) return (masked.phase === 'M2' ? 560 : 390) + ctrlBonus + seqBonus;
      return -780;
    }
    case 'ACTIVATE_EFFECT': {
      const found = findCardInMasked(masked, aiIndex, action.cardUid);
      const def = found ? getCardDef(found.card.id) : null;
      return (def ? scoreSpellTrapActivation(masked, aiIndex, action, def, tier, memory) : 100) + seqBonus;
    }
    case 'PASS_CHAIN': return 45;
    case 'CHANGE_PHASE': {
      if (action.phase === 'BP') {
        const attackers = me.monsters.filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked && !m.cannotAttackThisTurn && !m.cannotAttackForever);
        if (attackers.length === 0) return -480;
        const oppMinStat = Math.min(oppInfo.minAtk, oppInfo.minDef);
        const canProfit = oppInfo.totalMons === 0
          || attackers.some((m) => { const a = getEffectiveStats(masked, m).atk; return (oppInfo.faceUpCount > 0 && a > oppMinStat) || (oppInfo.setCount > 0 && a >= 1500); });
        return canProfit ? 360 : -420;
      }
      if (action.phase === 'M2') {
        const hasM2Work = me.hand.some((c) => { const d = getCardDef(c.id); return d?.kind === 'trap' || (d?.sub || []).includes('quick'); })
          || me.monsters.some((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked && getEffectiveStats(masked, m).def >= getEffectiveStats(masked, m).atk + 250);
        return hasM2Work ? 140 : -260;
      }
      return action.phase === 'EP' ? 5 : -120;
    }
    default: return (action.type.startsWith('SELECT_') || action.type === 'ORDER_TOP_DECK') ? scorePendingChoice(masked, aiIndex, action, tier, memory) : 0;
  }
}
