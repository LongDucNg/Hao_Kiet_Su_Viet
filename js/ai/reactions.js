// Phase 3: Thời điểm kích hoạt bài phản ứng (Counter Trap, Battle Trap, Summon Trap, Scapegoat/Quick-Play) chuẩn GOAT

import { getCardDef } from '../data/cards.js';
import { normalizeDifficulty } from '../data/opponents.js';
import { getEffectiveStats } from '../engine/effects.js';
import { computeThreatScore, isWinconCard } from './memory.js';
import { getCardOps, isBuffSpellDef } from './tactics_pending.js';

function isCriticalChainThreat(masked, aiIndex, top) {
  if (!top || top.player === aiIndex) return false;
  const me = masked.players[aiIndex], opp = masked.players[1 - aiIndex];
  const def = getCardDef(top.cardId);
  if (!def) return false;
  const ops = getCardOps(def);
  if (ops.some((d) => d.op === 'win')) return true;
  if (ops.some((d) => d.op === 'damage' && d.side !== 'self' && (d.amount || 0) >= me.lp)) return true;
  // Địch hồi sinh / gọi quái có sức công >= LP hiện tại hoặc dọn sạch hàng thủ trước lethal
  const myMons = (me.monsters || []).filter(Boolean).length;
  if (ops.some((d) => (d.op === 'specialSummon' && d.from === 'grave') || d.op === 'stealGraveMonster')) {
    const tgtUid = top.targets?.[0];
    const gCard = [...(me.grave || []), ...(opp.grave || [])].find((g) => g.uid === tgtUid);
    const gAtk = gCard ? (getCardDef(gCard.id)?.atk || 0) : 0;
    if (myMons === 0 && gAtk >= me.lp) return true;
    if (gAtk >= 2300 && me.lp <= 3200) return true;
  }
  const oppBoardAtk = (opp.monsters || []).filter((m) => m && !m.hidden && m.faceUp && m.position === 'ATK' && !m.attacked)
    .reduce((s, m) => s + getEffectiveStats(masked, m).atk, 0);
  if (ops.some((d) => d.op === 'destroy' || d.op === 'banish') && myMons <= 1 && oppBoardAtk >= me.lp) return true;
  return false;
}

export function scoreScapegoatAndTokenTrap(masked, aiIndex, action, def, tier, oppInfo) {
  if (!def) return null;
  const me = masked.players[aiIndex];
  const inChain = masked.pending?.type === 'CHAIN_RESPONSE';
  const ctx = masked.pending?.context || {};

  if (def.id === 'dan_trau_co_lau') {
    const isEasy = tier === 'easy';
    if (!inChain) {
      // Tuyệt đối không tự khóa Triệu hồi bằng Đàn Trâu Cờ Lau trên lượt của mình!
      if (masked.active === aiIndex) return isEasy ? -120 : -960;
      return masked.phase === 'EP' ? 1180 : -360;
    }
    const top = masked.chain?.[masked.chain.length - 1];
    // Nếu địch định phá chính lá Đàn Trâu Cờ Lau đang úp -> nối chuỗi ăn lời 4 Token miễn phí!
    if (top && top.player !== aiIndex && (top.targets || []).includes(action.cardUid)) return 1580;
    if (ctx.event === 'ATTACK' && ctx.attackerPlayer !== aiIndex) {
      const inc = ctx.attackerAtk || 1500;
      const lethal = ctx.direct && inc >= me.lp;
      if (lethal) return 2450;
      if (ctx.direct && (inc >= 1400 || me.lp <= 3600)) return 1840;
      return isEasy ? 920 : -340;
    }
    if (masked.active !== aiIndex && masked.phase === 'EP') return 1260;
    return isEasy ? 680 : -420;
  }

  if (def.id === 'non_la_an_than' || def.id === 'xich_am_hon') {
    if (!inChain && masked.active === aiIndex) {
      return me.monsters.filter(Boolean).length === 0 && oppInfo.bestAtk >= 1800 ? 820 : -420;
    }
    if (inChain && ctx.event === 'ATTACK' && ctx.attackerPlayer !== aiIndex) {
      const inc = ctx.attackerAtk || 1500;
      return (ctx.direct && (inc >= me.lp || inc >= 1400)) || me.monsters.filter(Boolean).length === 0 ? 1760 : -240;
    }
    return me.monsters.filter(Boolean).length <= 1 ? 920 : -180;
  }
  return null;
}

export function scoreChainReaction(masked, aiIndex, action, def, difficulty, memory, oppInfo) {
  if (masked.pending?.type !== 'CHAIN_RESPONSE') return null;
  const tier = normalizeDifficulty(difficulty);
  const isEasy = tier === 'easy', isHigh = tier === 'hard' || tier === 'challenge';
  const me = masked.players[aiIndex], opp = masked.players[1 - aiIndex];
  const subs = def.sub || [], ctx = masked.pending.context || {};
  const top = masked.chain?.[masked.chain.length - 1] || null;
  const myFaceUpAtk = me.monsters.filter((m) => m && m.faceUp && m.position === 'ATK');
  const eff = (def.effects || [])[action.effectIndex || 0];

  const tokenRes = scoreScapegoatAndTokenTrap(masked, aiIndex, action, def, tier, oppInfo);
  if (tokenRes !== null) return tokenRes;

  // Tuyệt đối không tự Counter chính lá bài của mình
  if (subs.includes('counter')) {
    if (!top || top.player === aiIndex) return -1400;
    if (isEasy) return 890;
    const critical = isCriticalChainThreat(masked, aiIndex, top);
    if (critical) return 2600;
    const topThreat = computeThreatScore(masked, aiIndex, top, memory);
    const topDef = getCardDef(top.cardId);
    const myBest = Math.max(0, ...myFaceUpAtk.map((m) => getEffectiveStats(masked, m).atk));
    const swingBoost = (topDef && isBuffSpellDef(topDef) && myBest > 0 && oppInfo.bestAtk > 0 && oppInfo.bestAtk <= myBest && oppInfo.bestAtk + 500 > myBest) ? 28 : 0;
    const lpRisk = (eff?.cost?.lp && me.lp - eff.cost.lp <= 1200 && opp.lp > 2400) ? 14 : 0;
    const thr = (tier === 'challenge' ? 66 : tier === 'hard' ? 58 : 38) + lpRisk;
    if (topThreat + swingBoost >= thr || (me.lp <= 2400 && topThreat >= 48)) return 1500 + (topThreat + swingBoost) * 3.4;
    return isHigh ? -380 : 420;
  }

  // Bảo toàn giá trị khi địch sắp phá chính Phép/Bẫy Tức Thời đang úp của mình (chainable value)
  if (top && top.player !== aiIndex && (top.targets || []).includes(action.cardUid) && (def.kind === 'trap' || subs.includes('quick'))) {
    const ops = getCardOps(def);
    if (ops.some((d) => d.op === 'draw' || d.op === 'search' || d.op === 'destroy' || d.op === 'heal' || d.op === 'specialSummon')) return 1480;
  }

  if (ctx.event === 'ATTACK' && ctx.attackerPlayer !== aiIndex) {
    if (isEasy) return 890;
    const inc = ctx.attackerAtk || 1500;
    const targetMon = me.monsters.find((m) => m && m.uid === ctx.targetUid);
    const targetDef = targetMon ? getCardDef(targetMon.id) : null;
    const myStat = targetMon?.faceUp ? (targetMon.position === 'ATK' ? getEffectiveStats(masked, targetMon).atk : getEffectiveStats(masked, targetMon).def) : 0;
    const overflowDmg = targetMon?.faceUp && targetMon.position === 'ATK' ? Math.max(0, inc - myStat) : 0;
    const lethal = (ctx.direct && inc >= me.lp) || (overflowDmg >= me.lp);
    const losesMon = Boolean(targetMon && targetMon.faceUp && inc >= myStat && !(targetDef?.battleDestroyImmuneOpt && !targetMon.battleImmuneUsedThisTurn));
    const savesWincon = isHigh && targetMon && isWinconCard(targetMon) && losesMon;

    if (lethal) return 2550 + inc * 0.1;

    const oppAtkMons = (opp.monsters || []).filter((m) => m && !m.hidden && m.faceUp && m.position === 'ATK');
    const oppAtkCount = oppAtkMons.length;
    if (def.id === 'phan_kich_than_toc') {
      if (savesWincon || oppAtkCount >= 2 || (losesMon && inc >= 1700) || (ctx.direct && inc >= 2000)) return 1960 + oppAtkCount * 280;
      if (oppAtkCount === 1 && inc >= 1800 && me.lp <= 4200) return 1560;
      return isHigh && me.lp > 3600 ? -420 : 1180;
    }

    // Chi phí cơ hội cho Bẫy đơn mục tiêu: giữ lại nếu địch còn quái mạnh hơn chưa tấn công!
    const otherBigger = oppAtkMons.some((m) => m.uid !== ctx.attackerUid && !m.attacked && getEffectiveStats(masked, m).atk >= inc + 350);
    if (isHigh && otherBigger && !savesWincon && inc < 1750 && me.lp > inc + 1800) return -390;

    if (savesWincon) return 1820;
    const lpTight = eff?.cost?.lp && me.lp - eff.cost.lp <= 1000 && opp.lp > 2400 && me.lp > inc + 1200;
    const atkThr = (tier === 'challenge' ? 1700 : tier === 'hard' ? 1600 : 1450) + (lpTight ? 350 : 0);
    if (inc >= atkThr || (losesMon && myStat >= 1600) || (ctx.direct && inc >= 1500)) return 1420 + (losesMon ? 140 : 0);
    return isHigh && me.lp > 4000 ? -360 : 660;
  }

  if (ctx.event === 'SUMMON' && ctx.summonPlayer !== aiIndex) {
    if (isEasy) return 890;
    const sumAtk = ctx.summonedAtk || 0;
    const sumThr = tier === 'challenge' ? 1800 : tier === 'hard' ? 1650 : 1500;
    if (sumAtk >= sumThr || (me.monsters.filter(Boolean).length === 0 && sumAtk >= me.lp)) return 1480 + (sumAtk >= 2300 ? 220 : 0);
    return isHigh ? -360 : 580;
  }

  if (isEasy) return (def.kind === 'trap' || subs.includes('quick')) ? 890 : 480;
  if (top && top.player === aiIndex) return -620;
  const topThreat = top ? computeThreatScore(masked, aiIndex, top, memory) : 32;
  if (def.kind === 'trap' || subs.includes('quick')) return isHigh && topThreat < 52 ? -340 : 680;
  return null;
}
