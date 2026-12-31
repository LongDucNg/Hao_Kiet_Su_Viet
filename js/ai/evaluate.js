// Hàm đánh giá thế trận chuẩn pro Yu-Gi-Oh: Card Advantage, Tempo, đe dọa phản công, tài nguyên & điều kiện thắng

import { DIVINE_TRINITY_IDS, getCardDef } from '../data/cards.js';
import { getEffectiveStats } from '../engine/effects.js';
import { isWinconCard } from './memory.js';

const WIN_SCORE = 100000;
const UNKNOWN_FACEDOWN_MONSTER_THREAT = 900;
const UNKNOWN_BACKROW_THREAT = 290;

// Các lá bài tạo đột biến / dọn bàn / hồi sinh giữ giá trị cao trên tay (KHÔNG đưa lá rút/tìm bài 1-đổi-1 vào đây kẻo AI giữ lại không chịu rút!)
const PREMIUM_HAND_SPELLS = new Set([
  'binh_ngo_dai_cao', 'hoi_sinh_hao_kiet', 'dung_hop_hao_khi', 'loi_dinh_dot_kich', 'cuong_phong_quet_trai', 'ky_tich_dung_hop',
  'thuan_thien_kiem', 'binh_thu_yeu_luoc', 'thanh_giong_hien_linh',
  'than_phu_cong_kich', 'ngan_mui_phi_dao', 'sao_goi_rong', 'bao_liet_long_tuc', 'cuop_trai', 'so_sinh_tu_d'
]);

function scoreHandCard(card, me, protectWincon) {
  const def = getCardDef(card.id);
  if (!def) return 280;
  if (def.id === 'binh_ngo_dai_cao' || def.divine || def.exodiaPiece) return protectWincon ? 620 : 520;
  const subs = def.sub || [];
  if (subs.includes('field')) {
    const dup = me.field?.id === def.id || me.hand.filter((x) => x.id === def.id).length > 1;
    return dup ? 120 : 390;
  }
  if (subs.includes('ritual') && def.kind === 'monster') return me.hand.some((x) => x.id === def.ritualSpell) ? 480 : 150;
  if (PREMIUM_HAND_SPELLS.has(def.id)) return protectWincon ? 470 : 420;
  if (def.kind === 'monster') {
    const stat = Math.max(def.atk || 0, def.def || 0);
    const eff = (def.effects || []).length > 0 ? 60 : 0;
    const lv4Bonus = (def.level || 0) <= 4 && !def.specialSummonOnly ? 45 : 0;
    return Math.min(480, 235 + stat * 0.068 + eff + lv4Bonus);
  }
  if (def.kind === 'trap') return 360;
  return subs.includes('quick') ? 375 : 320;
}

function scoreMonster(state, m, isOwn, oppBestAtk, skipExposure, protectWincon, oppPiercingAtk = 0) {
  if (!m) return 0;
  if (m.hidden || !m.faceUp) {
    if (!isOwn) return -UNKNOWN_FACEDOWN_MONSTER_THREAT;
    const def = getCardDef(m.id);
    const dStat = def?.def || 0;
    const flipBonus = (def?.sub || []).includes('flip') ? 560 : 0;
    const wallBonus = oppBestAtk > 0 && dStat >= oppBestAtk ? 220 : 0;
    const piercePen = !skipExposure && oppPiercingAtk > dStat ? Math.min(480, (oppPiercingAtk - dStat) * 0.38) : 0;
    return 350 + dStat * 0.50 + flipBonus + wallBonus - piercePen;
  }
  const stats = getEffectiveStats(state, m);
  const def = getCardDef(m.id);
  const isAtk = m.position === 'ATK';
  const mainStat = isAtk ? stats.atk : stats.def;
  const subStat = isAtk ? stats.def : stats.atk;
  const tierBonus = isAtk && stats.atk >= 2100 ? (stats.atk - 1950) * 0.78 : 0;
  const piercingBonus = stats.piercing ? 210 : 0;
  const immuneBonus = def?.immuneToOppEffectDestroy ? 340 : 0;
  const surviveBonus = def?.battleDestroyImmuneOpt ? 220 : 0;
  const bossBonus = def?.divine ? 680 : (def?.trapLock ? 460 : (def?.level || 0) >= 7 ? 310 : (def?.level || 0) >= 5 ? 150 : 0);
  const lavaBurnAdj = def?.id === 'cu_linh_hoa_nguc' ? -560 : 0;
  const winconBonus = isOwn && protectWincon && isWinconCard(def) ? 260 : 0;
  const effBonus = (def?.effects || []).some((e) => e.on === 'ignition' || e.on === 'quick' || e.on === 'continuous') ? 165 : 0;

  let exposurePenalty = 0;
  if (isOwn && isAtk) {
    if (!skipExposure && oppBestAtk > stats.atk) {
      exposurePenalty += Math.min(980, (oppBestAtk - stats.atk) * 0.58 + 230 + (winconBonus > 0 ? 220 : 0));
    }
    if (stats.atk <= 1250 && (def?.sub || []).includes('flip')) exposurePenalty += 540;
    else if (stats.atk <= 1150 && !skipExposure) exposurePenalty += 250;
  }
  const value = 290 + mainStat * 0.74 + subStat * 0.14 + tierBonus + piercingBonus + immuneBonus + surviveBonus + bossBonus + lavaBurnAdj + winconBonus + effBonus - exposurePenalty;
  return isOwn ? value : -value;
}

function scoreBackrow(player, isOwn, controlWeight) {
  let score = 0;
  const sign = isOwn ? 1 : -1;
  const seenSpellIds = new Set();
  for (const s of player.spells || []) {
    if (!s) continue;
    if (s.hidden || !s.faceUp) {
      if (!isOwn) score += sign * UNKNOWN_BACKROW_THREAT;
      else {
        const def = getCardDef(s.id);
        const premium = def?.id === 'phan_kich_than_toc' || def?.id === 'chan_dung_tien_quan' || def?.id === 'luu_day_ngoai_xam' ? 95 : 0;
        const base = def?.kind === 'trap' ? (400 + premium) : (def?.sub || []).includes('quick') ? 385 : 100;
        score += Math.round(base * controlWeight);
      }
      continue;
    }
    const def = getCardDef(s.id);
    const isDup = def?.kind === 'spell' && seenSpellIds.has(s.id);
    if (def?.kind === 'spell') seenSpellIds.add(s.id);
    score += sign * (isDup ? 40 : ((def?.sub || []).includes('equip') ? 375 : 415));
  }
  if (player.field) score += sign * (player.field.faceUp ? 490 : 120);
  return score;
}

export function evaluateState(maskedState, aiIndex, opts = {}) {
  if (!maskedState) return 0;
  if (maskedState.winner === aiIndex) return WIN_SCORE;
  if (maskedState.winner === 1 - aiIndex) return -WIN_SCORE;
  if (maskedState.winner === 'DRAW') return 0;

  const me = maskedState.players[aiIndex], opp = maskedState.players[1 - aiIndex];
  const skipExposure = Boolean(opts.afterOppReply);
  const protectWincon = Boolean(opts.protectWincon);
  const punishMistakes = Boolean(opts.punishMistakes);
  const style = opts.style || 'aggro';
  const lpWeight = style === 'aggro' ? 0.62 : 0.54;
  const ctrlWeight = style === 'control' ? 1.15 : 1.04;
  let score = 0;

  // 1. LP & áp lực kết liễu / vùng nguy hiểm
  score += (me.lp - opp.lp) * lpWeight;
  if (me.lp <= 2800) score -= (2800 - me.lp) * 0.52;
  if (me.lp <= 1200) score -= (1200 - me.lp) * 0.65;
  if (opp.lp <= 2800) score += (2800 - opp.lp) * (punishMistakes ? 0.58 : 0.44);

  // 2. Đánh giá sân quái & tương quan lực lượng (gồm cả quái thủ mặt ngửa của địch có thể xoay Công lượt sau!)
  let myBestAtk = 0, myTotalReadyAtk = 0, myAtkCount = 0, myMonCount = 0;
  let oppBestAtk = 0, oppPiercingAtk = 0, oppNextTurnThreatAtk = 0, oppVisibleTotalAtk = 0, oppMonsterCount = 0, oppSetBackrow = 0;
  for (const m of opp.monsters || []) {
    if (!m) continue;
    oppMonsterCount += 1;
    if (!m.hidden && m.faceUp) {
      const st = getEffectiveStats(maskedState, m);
      oppNextTurnThreatAtk = Math.max(oppNextTurnThreatAtk, st.atk);
      oppVisibleTotalAtk += st.atk;
      if (m.position === 'ATK') {
        oppBestAtk = Math.max(oppBestAtk, st.atk);
        if (st.piercing) oppPiercingAtk = Math.max(oppPiercingAtk, st.atk);
      }
    }
  }
  const oppThreat = oppBestAtk;
  for (const s of opp.spells || []) if (s && (s.hidden || !s.faceUp)) oppSetBackrow += 1;
  const myHasBattleTrap = (me.spells || []).some((s) => s && !s.faceUp && ['phan_kich_than_toc', 'luu_day_ngoai_xam', 'phuc_kich_chi_lang', 'ke_nghi_binh', 'vuon_khong_nha_trong', 'hao_sau_thanh_cao', 'non_la_an_than'].includes(s.id));

  const myFaceUpIds = new Set();
  let hasTrapLock = false, minExposedGap = Infinity, vulnerableAtkCount = 0;
  for (const m of me.monsters || []) {
    if (!m) continue;
    myMonCount += 1;
    score += scoreMonster(maskedState, m, true, oppThreat, skipExposure, protectWincon, oppPiercingAtk);
    if (m.faceUp) {
      myFaceUpIds.add(m.id);
      const mDef = getCardDef(m.id);
      if (mDef?.trapLock) hasTrapLock = true;
      if (m.position === 'ATK') {
        myAtkCount += 1;
        if (!mDef?.immuneToOppEffectDestroy && !mDef?.divine) vulnerableAtkCount += 1;
        const atk = getEffectiveStats(maskedState, m).atk;
        myBestAtk = Math.max(myBestAtk, atk);
        if (oppThreat > atk) minExposedGap = Math.min(minExposedGap, oppThreat - atk);
        if (!m.attacked && !m.cannotAttackThisTurn) myTotalReadyAtk += atk;
      }
    }
  }
  for (const m of opp.monsters || []) if (m) score += scoreMonster(maskedState, m, false, 0, true, false);

  // Cảnh báo sinh tử lượt sau: nếu đang trống sân hoặc để lộ quái Công bị địch kết liễu ngay mà không có Bẫy thủ -> phạt nặng để AI ưu tiên Úp thủ/phá quái!
  if (punishMistakes && !myHasBattleTrap && oppVisibleTotalAtk > 0) {
    if (myMonCount === 0 && oppVisibleTotalAtk >= me.lp) score -= 5200;
    else if (myMonCount === 1 && myAtkCount === 1 && minExposedGap < Infinity && minExposedGap >= me.lp) score -= 4600;
  }

  // 3. Kiểm soát sân, đe dọa kết liễu & phạt dàn quá nhiều quái ATK vào Bẫy úp (Anti-Mirror Force)
  if (oppMonsterCount === 0 && myBestAtk > 0) {
    score += Math.min(1200, myBestAtk * (style === 'aggro' ? 0.45 : 0.38));
    if (myTotalReadyAtk >= opp.lp && maskedState.active === aiIndex && maskedState.turn > 1) score += 2800;
  }
  if (myBestAtk > oppBestAtk && myBestAtk > 0) score += (myBestAtk >= 2300 ? 560 : 340);
  else if (oppBestAtk > myBestAtk && oppBestAtk > 0) score -= (oppBestAtk >= 2300 ? 520 : 290);
  if (oppSetBackrow > 0 && !hasTrapLock && vulnerableAtkCount >= 3 && myTotalReadyAtk < opp.lp) {
    const hasCounterProtect = (me.spells || []).some((s) => s && !s.faceUp && (s.id === 'chan_dung_tien_quan' || s.id === 'thien_menh_chieu'));
    const emptyOppMult = oppMonsterCount === 0 && oppSetBackrow >= 2 ? 2.6 : 1;
    const aoeProb = Math.min(0.9, (opts.aoeRiskScale ?? 1) * (oppSetBackrow >= 2 ? 0.68 : 0.28) * (hasCounterProtect ? 0.35 : 1));
    score -= Math.round((vulnerableAtkCount - 2) * 850 * aoeProb * emptyOppMult);
  }
  // Phạt nhẹ khi tay bị kẹt nhiều quái Hiến tế Lv5+ trên bàn trống
  if (myMonCount === 0) {
    const deadTribs = (me.hand || []).filter((c) => { const d = getCardDef(c.id); return d?.kind === 'monster' && !d.specialSummonOnly && (d.level || 0) >= 5; }).length;
    if (deadTribs >= 2) score -= (deadTribs - 1) * 170;
  }

  // 4. Trừng phạt đối thủ cạn tài nguyên & giữ bài dự phòng follow-up (bài Bẫy/Phép Tức Thời đã úp vẫn là tài nguyên phòng thủ sống!)
  const liveBackrowRes = (me.spells || []).filter((s) => s && !s.faceUp && (getCardDef(s.id)?.kind === 'trap' || (getCardDef(s.id)?.sub || []).includes('quick'))).length;
  if (punishMistakes && opp.hand.length <= 1) score += (2 - opp.hand.length) * 230;
  if (me.hand.length + liveBackrowRes === 0 && opp.lp > 2400 && myMonCount <= 1) score -= 220;

  // 5. Tiến độ Wincon & Synergy Archetype
  const trinityOnField = DIVINE_TRINITY_IDS.filter((id) => myFaceUpIds.has(id)).length;
  if (trinityOnField >= 2) score += trinityOnField * 420;
  if (myFaceUpIds.has('le_loi') && myFaceUpIds.has('nguyen_trai') && me.spells.some((s) => s?.faceUp && s.id === 'thuan_thien_kiem')) score += 1600;
  const myExodiaCnt = new Set((me.hand || []).filter((c) => getCardDef(c.id)?.exodiaPiece).map((c) => c.id)).size;
  if (myExodiaCnt >= 2) score += myExodiaCnt * 540 + (myExodiaCnt >= 4 ? 2200 : 0);
  const myDeathCnt = (me.spells || []).filter((s) => s?.faceUp && getCardDef(s.id)?.destinyLetter).length;
  const oppDeathCnt = (opp.spells || []).filter((s) => s?.faceUp && !s.hidden && getCardDef(s.id)?.destinyLetter).length;
  if (myDeathCnt > 0) score += myDeathCnt * 560 + (myDeathCnt >= 3 ? myDeathCnt * 520 : 0);
  if (oppDeathCnt > 0) score -= oppDeathCnt * 780 + (oppDeathCnt >= 3 ? oppDeathCnt * 750 : 0);

  // 6. Phép/Bẫy, chất lượng bài trên tay & tiềm năng Mộ
  score += scoreBackrow(me, true, ctrlWeight) + scoreBackrow(opp, false, 1);
  const myHandVals = (me.hand || []).map((c) => scoreHandCard(c, me, protectWincon)).sort((a, b) => b - a).slice(0, 7);
  score += myHandVals.reduce((sum, v) => sum + v, 0);
  score -= Math.min(opp.hand.length, 7) * 320;
  if (opts.oppDrawComp) score += 320;
  const hasRevive = (me.hand || []).some((c) => c.id === 'hoi_sinh_hao_kiet' || c.id === 'cuop_trai') || (me.spells || []).some((s) => s?.id === 'hon_thieng_song_nui');
  if (hasRevive) {
    const topG = Math.max(0, ...[...(me.grave || []), ...(opp.grave || [])].map((g) => getCardDef(g.id)?.atk || 0));
    score += Math.min(240, topG * 0.08);
  }
  return Math.round(score);
}
