// Phase 11: Hàm lượng giá sân chung 6 ô, phát hiện kết liễu theo ghế & bộ lọc phản ứng đội cho 2vs2 Tag AI (100% công bằng)

import { getCardDef } from '../data/cards.js';
import { getTagEffectiveStats } from '../engine/tag_effects.js';
import { partnerOf, teamOf, teamSeats } from '../engine/tag_state.js';
import { isWinconCard } from './memory.js';

export function getTagBoardSummary(masked, seat) {
  const myT = teamOf(seat), oppT = 1 - myT;
  const myB = masked.teams[myT], oppB = masked.teams[oppT];
  let oppBestAtk = 0, oppMinAtk = Infinity, oppMinDef = Infinity, oppFaceUp = 0, oppSet = 0, oppSetST = 0, oppFaceUpST = 0;
  for (const m of oppB.monsters || []) {
    if (!m) continue;
    if (m.hidden || !m.faceUp) { oppSet += 1; continue; }
    oppFaceUp += 1;
    const st = getTagEffectiveStats(masked, m);
    if (m.position === 'ATK') { oppBestAtk = Math.max(oppBestAtk, st.atk); oppMinAtk = Math.min(oppMinAtk, st.atk); }
    else oppMinDef = Math.min(oppMinDef, st.def);
  }
  for (const s of oppB.spells || []) {
    if (!s) continue;
    if (s.hidden || !s.faceUp) oppSetST += 1; else oppFaceUpST += 1;
  }
  if (oppB.field?.faceUp) oppFaceUpST += 1;
  const myMons = (myB.monsters || []).filter(Boolean);
  const myBestAtk = Math.max(0, ...myMons.filter((m) => m.faceUp && m.position === 'ATK').map((m) => getTagEffectiveStats(masked, m).atk));
  return {
    myT, oppT, myB, oppB, myBestAtk, myMonCount: myMons.length,
    oppBestAtk, oppMinAtk, oppMinDef, oppFaceUp, oppSet, oppTotalMons: oppFaceUp + oppSet,
    oppSetST, oppFaceUpST
  };
}

export function evaluateTagState(masked, seat) {
  const myT = teamOf(seat), oppT = 1 - myT;
  if (masked.winner === myT) return 100000;
  if (masked.winner === oppT) return -100000;
  if (masked.winner === 'DRAW') return 0;

  const mySeats = teamSeats(myT), oppSeats = teamSeats(oppT);
  const myB = masked.teams[myT], oppB = masked.teams[oppT];
  const info = getTagBoardSummary(masked, seat);
  let score = 0;

  // 1. Tổng LP đội + Thưởng lớn cho việc giữ sống cả 2 thành viên (tránh bị loại mất lượt!)
  for (const s of mySeats) {
    const pl = masked.players[s];
    if (!pl) continue;
    if (pl.eliminated) score -= 2400;
    else {
      score += pl.lp * 0.48;
      if (pl.lp <= 2200) score -= (2200 - pl.lp) * 0.42;
      score += Math.min(pl.hand.length, 7) * (s === seat ? 340 : 280);
    }
  }
  for (const s of oppSeats) {
    const pl = masked.players[s];
    if (!pl) continue;
    if (pl.eliminated) score += 2600;
    else {
      score -= pl.lp * 0.5;
      if (pl.lp <= 2200) score += (2200 - pl.lp) * 0.46;
      score -= Math.min(pl.hand.length, 7) * 300;
    }
  }

  // 2. Sân quái chung 6 ô hai đội
  const scoreMon = (m, isOwn) => {
    if (!m) return 0;
    if (m.hidden || !m.faceUp) return isOwn ? (360 + (getCardDef(m.id)?.def || 1000) * 0.48 + ((getCardDef(m.id)?.sub || []).includes('flip') ? 450 : 0)) : -820;
    const st = getTagEffectiveStats(masked, m), d = getCardDef(m.id);
    const main = m.position === 'ATK' ? st.atk : st.def;
    const sub = m.position === 'ATK' ? st.def : st.atk;
    let val = 280 + main * 0.72 + sub * 0.14 + (st.piercing ? 180 : 0) + (d?.divine ? 650 : (d?.trapLock ? 460 : 0)) + (isOwn && isWinconCard(d) ? 180 : 0);
    if (isOwn && m.position === 'ATK' && info.oppBestAtk > st.atk) val -= Math.min(820, (info.oppBestAtk - st.atk) * 0.45 + 180);
    return isOwn ? val : -val;
  };
  let myAtkCount = 0, myTrapLock = false;
  for (const m of myB.monsters || []) {
    if (!m) continue;
    score += scoreMon(m, true);
    if (m.faceUp) {
      if (getCardDef(m.id)?.trapLock) myTrapLock = true;
      if (m.position === 'ATK') myAtkCount += 1;
    }
  }
  for (const m of oppB.monsters || []) if (m) score += scoreMon(m, false);

  // 3. Hàng Phép/Bẫy chung 6 ô & chống overextend
  for (const s of myB.spells || []) if (s) score += s.faceUp ? 360 : 390;
  for (const s of oppB.spells || []) if (s) score -= s.faceUp ? 380 : 280;
  if (myB.field) score += myB.field.faceUp ? 480 : 120;
  if (oppB.field) score -= oppB.field.faceUp ? 480 : 120;
  if (info.oppSetST >= 2 && !myTrapLock && myAtkCount >= 4) score -= (myAtkCount - 3) * 420;
  if (info.myBestAtk > info.oppBestAtk && info.myBestAtk > 0) score += 340;
  else if (info.oppBestAtk > info.myBestAtk && info.oppBestAtk > 0) score -= 320;
  return Math.round(score);
}

// Tìm hành động kết liễu hoặc loại ngay 1 đối thủ trong 2vs2 (ưu tiên đối thủ LP thấp nhất)
export function findTagLethalOrElimAction(masked, legalActions, seat) {
  if (!masked || masked.winner !== null || masked.pending) return null;
  const myT = teamOf(seat), oppT = 1 - myT;
  const myB = masked.teams[myT], oppB = masked.teams[oppT];
  const winAct = legalActions.find((a) => a.type === 'SPECIAL_SUMMON_DIVINE'
    || (a.type === 'ACTIVATE_EFFECT' && getCardDef(masked.players[seat]?.hand?.find((h) => h.uid === a.cardUid)?.id)?.id === 'binh_ngo_dai_cao'));
  if (winAct) return winAct;

  if (masked.active !== seat || masked.turn <= 3 || masked.phase !== 'BP') return null;
  const oppMons = (oppB.monsters || []).filter(Boolean);
  if (oppMons.length > 0) return null;

  const aliveOpps = teamSeats(oppT).map((s) => masked.players[s]).filter((p) => p && !p.eliminated).sort((a, b) => a.lp - b.lp);
  if (!aliveOpps.length) return null;
  const targetPl = aliveOpps[0];
  const directs = legalActions.filter((a) => (a.type === 'DECLARE_ATTACK' || a.type === 'REPLAY_ATTACK') && a.targetUid === null && a.targetPlayer === targetPl.seat);
  if (!directs.length) return null;

  const withAtk = directs.map((a) => {
    const m = myB.monsters.find((x) => x?.uid === (a.attackerUid || masked.pending?.attackerUid));
    return { a, atk: m ? getTagEffectiveStats(masked, m).atk : 0 };
  }).sort((x, y) => x.atk - y.atk);
  const totalAtk = withAtk.reduce((s, x) => s + x.atk, 0);
  if (totalAtk < targetPl.lp) return null;

  const hasSetST = (oppB.spells || []).some((s) => s && (s.hidden || !s.faceUp));
  const hasTrapLock = (myB.monsters || []).some((m) => m?.faceUp && getCardDef(m.id)?.trapLock);
  const exactOneShot = withAtk.find((x) => x.atk >= targetPl.lp);
  return (hasSetST && !hasTrapLock) ? withAtk[0].a : (exactOneShot ? exactOneShot.a : withAtk[0].a);
}

// Chấm điểm bài phản ứng trong chuỗi 2vs2 (tôn trọng đồng đội, chặn lethal cho cả 2 ghế phe mình, không xả bẫy rác!)
export function scoreTagChainReaction(masked, seat, action, def, tier, info) {
  if (masked.pending?.type !== 'CHAIN_RESPONSE') return null;
  const isEasy = tier === 'easy', isHigh = tier === 'hard' || tier === 'challenge';
  const myT = info.myT, subs = def.sub || [], ctx = masked.pending.context || {};
  const top = masked.chain?.[masked.chain.length - 1] || null;
  const mateSeat = partnerOf(seat);
  const me = masked.players[seat], mate = masked.players[mateSeat];

  if (subs.includes('counter')) {
    if (!top || teamOf(top.player) === myT) return -1600; // Tuyệt đối không Counter bài phe mình / đồng đội!
    if (isEasy) return 860;
    const td = getCardDef(top.cardId);
    const ops = (td?.effects || []).flatMap((e) => e.do || []);
    const critical = ops.some((d) => d.op === 'win' || d.op === 'specialSummon' || d.op === 'stealGraveMonster' || d.op === 'destroy' || d.op === 'banish' || d.op === 'fusionSummon' || d.op === 'ritualSummon');
    if (critical || me.lp <= 2500 || (mate && !mate.eliminated && mate.lp <= 2500)) return 1950;
    return isHigh ? -380 : 540;
  }

  if (ctx.event === 'ATTACK' && teamOf(ctx.attackerPlayer) !== myT) {
    if (isEasy) return 860;
    const inc = ctx.attackerAtk || 1500;
    const defSeat = typeof ctx.targetPlayer === 'number' ? ctx.targetPlayer : seat;
    const defPl = masked.players[defSeat] || me;
    const tgtMon = info.myB.monsters.find((m) => m?.uid === ctx.targetUid);
    const mySt = tgtMon?.faceUp ? (tgtMon.position === 'ATK' ? getTagEffectiveStats(masked, tgtMon).atk : getTagEffectiveStats(masked, tgtMon).def) : 0;
    const lethal = (ctx.direct && inc >= defPl.lp) || (tgtMon?.faceUp && tgtMon.position === 'ATK' && (inc - mySt) >= defPl.lp);
    const losesMon = Boolean(tgtMon?.faceUp && inc >= mySt);
    const savesWincon = isHigh && tgtMon && isWinconCard(tgtMon) && losesMon;
    if (lethal) return 2600;

    const oppAtkMons = (info.oppB.monsters || []).filter((m) => m && !m.hidden && m.faceUp && m.position === 'ATK');
    if (def.id === 'phan_kich_than_toc') {
      if (savesWincon || oppAtkMons.length >= 2 || (losesMon && inc >= 1700) || (ctx.direct && inc >= 2000)) return 1980 + oppAtkMons.length * 260;
      return isHigh && defPl.lp > 3600 ? -420 : 1120;
    }
    if (def.id === 'dan_trau_co_lau') return (ctx.direct && (inc >= 1400 || defPl.lp <= 3600)) ? 1850 : -340;
    const otherBigger = oppAtkMons.some((m) => m.uid !== ctx.attackerUid && !m.attacked && getTagEffectiveStats(masked, m).atk >= inc + 350);
    if (isHigh && otherBigger && !savesWincon && inc < 1750 && defPl.lp > inc + 1800) return -380;
    if (savesWincon || inc >= (tier === 'challenge' ? 1700 : 1550) || (losesMon && mySt >= 1600) || (ctx.direct && inc >= 1500)) return 1480;
    return isHigh && defPl.lp > 4000 ? -360 : 640;
  }

  if (ctx.event === 'SUMMON' && teamOf(ctx.summonPlayer) !== myT) {
    if (isEasy) return 820;
    return (ctx.summonedAtk || 0) >= (tier === 'challenge' ? 1800 : 1600) ? 1480 : (isHigh ? -360 : 540);
  }
  if (top && teamOf(top.player) === myT) return -680;
  return isEasy ? 680 : (isHigh ? -280 : 480);
}
