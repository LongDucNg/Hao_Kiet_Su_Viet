// Kế hoạch Combo & Thứ tự ra bài (Pro Sequencing) cho toàn bộ 18 Archetype Hào Kiệt Sử Việt

import { getCardDef } from '../data/cards.js';
import { getEffectiveStats } from '../engine/effects.js';
import { computeThreatScore, detectPrimaryArchetype, getStaleOppTrapCount } from './memory.js';

const DRAW_SEARCH_FIRST_SPELLS = new Set([
  'chieu_hien_dai_si', 'hoi_the_lung_nhai', 'hieu_trieu_than_tuong', 'chieu_doi_do_thang_long'
]);
const BACKROW_POP_CARDS = new Set([
  'tap_kich_dem', 'hoa_cong_pha_trai', 'than_phu_cong_kich', 'co_quan_xy', 'co_quan_xz', 'co_quan_xyz',
  'le_thanh_tong', 'hoang_thanh_thiet_giap'
]);

export function hasPendingDrawOrSearchInHand(masked, aiIndex) {
  const me = masked.players[aiIndex];
  return (me.hand || []).some((c) => {
    const d = getCardDef(c.id);
    if (!d || d.kind !== 'spell' || !DRAW_SEARCH_FIRST_SPELLS.has(d.id)) return false;
    return !(masked.usedEffectsThisTurn || []).some((k) => k.startsWith(`${aiIndex}:${d.id}:`));
  });
}

export function getProSequencingBonus(masked, aiIndex, action, tier, memory, oppInfo) {
  if (tier === 'easy' || tier === 'medium') return 0;
  const isChal = tier === 'challenge';
  const me = masked.players[aiIndex], opp = masked.players[1 - aiIndex];
  const arch = detectPrimaryArchetype(masked, aiIndex);
  const hasDrawFirst = masked.phase === 'M1' && hasPendingDrawOrSearchInHand(masked, aiIndex);
  let bonus = 0;

  // Luật Pro #1: Rút bài / Tìm bài TRƯỚC khi Triệu hồi, Úp bài hay Bỏ bài!
  if (action.type === 'ACTIVATE_EFFECT') {
    const c = action.zone === 'hand' ? me.hand.find((x) => x.uid === action.cardUid)
      : (me.monsters.find((m) => m?.uid === action.cardUid) || me.spells.find((s) => s?.uid === action.cardUid));
    const def = c ? getCardDef(c.id) : null;
    if (def && DRAW_SEARCH_FIRST_SPELLS.has(def.id) && masked.phase === 'M1') bonus += isChal ? 480 : 380;
    // Luật Pro #2: Phá Phép/Bẫy địch TRƯỚC khi Triệu hồi chủ lực hoặc vào Battle Phase!
    if (def && BACKROW_POP_CARDS.has(def.id) && (oppInfo.setBackrow > 0 || oppInfo.faceUpBackrow > 0)) {
      const stale = isChal ? getStaleOppTrapCount(memory, masked.turn) : 0;
      bonus += (oppInfo.faceUpBackrow > 0 ? 340 : 180) + stale * 140;
    }
    // Tránh lãng phí Lôi Đình Đột Kích / Ngàn Mũi Phi Đao lên quái yếu mà sân mình đã đánh chết miễn phí!
    if (isChal && def && (def.id === 'loi_dinh_dot_kich' || def.id === 'ngan_mui_phi_dao')) {
      const myBest = Math.max(0, ...me.monsters.filter((m) => m && m.faceUp && m.position === 'ATK').map((m) => getEffectiveStats(masked, m).atk));
      const hardToBeat = opp.monsters.some((m) => m && m.faceUp && ((m.position === 'ATK' && getEffectiveStats(masked, m).atk >= myBest) || (m.position === 'DEF' && getEffectiveStats(masked, m).def >= myBest)));
      if (!hardToBeat && oppInfo.totalMons === 1 && opp.lp > myBest) bonus -= 480;
      else if (hardToBeat) bonus += 380;
    }
    // Hồi Sinh Hào Kiệt: bảo toàn tài nguyên comeback — chỉ dùng khi hồi sinh được quái mạnh (>=1700), mở lethal, hoặc đang thiếu lực lượng
    if (isChal && def?.id === 'hoi_sinh_hao_kiet') {
      const bestGrave = Math.max(0, ...[...me.grave, ...opp.grave].map((g) => getCardDef(g.id)?.atk || 0));
      const myAtkSum = me.monsters.filter((m) => m && m.faceUp && m.position === 'ATK').reduce((s, m) => s + getEffectiveStats(masked, m).atk, 0);
      const unlocksLethal = oppInfo.totalMons === 0 && myAtkSum + bestGrave >= opp.lp;
      if (unlocksLethal) bonus += 620;
      else if (bestGrave >= 2200) bonus += 380;
      else if (bestGrave <= 1500 && me.monsters.filter((m) => m && m.faceUp && m.position === 'ATK').length >= 1 && oppInfo.bestAtk < myAtkSum) bonus -= 1800;
    }
    // Kế Nghi Binh trong Chain: né Phản Kích Thần Tốc / Lôi Đình Đột Kích / Lưu Đày nhắm vào quái chủ lực mình!
    if (isChal && def?.id === 'ke_nghi_binh' && masked.pending?.type === 'CHAIN_RESPONSE') {
      const top = masked.chain?.[masked.chain.length - 1];
      if (top && top.player !== aiIndex && ['phan_kich_than_toc', 'loi_dinh_dot_kich', 'luu_day_ngoai_xam', 'vong_kim_toa', 'banh_xe_luan_hoi'].includes(top.cardId)) {
        bonus += 980;
      }
    }
  } else if (hasDrawFirst && (action.type === 'NORMAL_SUMMON' || action.type === 'NORMAL_SET' || action.type === 'SET_SPELL_TRAP')) {
    bonus -= isChal ? 380 : 300;
  }

  // Luật Pro #3: Giữ Bẫy & Phép Tức Thời thủ sang M2 (ẩn thông tin khi đánh BP, tránh lộ bài và giữ bài tay cho Phù Đổng / chi phí bỏ!)
  if (isChal && action.type === 'SET_SPELL_TRAP' && masked.phase === 'M1' && masked.turn > 1) {
    const readyAtks = me.monsters.filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked && !m.cannotAttackThisTurn);
    const hasSummonable = !me.normalSummonUsed && me.hand.some((c) => { const d = getCardDef(c.id); return d?.kind === 'monster' && !d.specialSummonOnly && d.level <= 4 && (d.atk || 0) >= 1500; });
    if (readyAtks.length > 0 || hasSummonable) bonus -= 310;
  }
  // Bù lại ở M2 hoặc Lượt 1 (không có BP/M2): đặt Bẫy / Phép tức thời bảo vệ lượt đối thủ!
  if (isChal && action.type === 'SET_SPELL_TRAP' && (masked.phase === 'M2' || masked.turn === 1)) {
    const c = me.hand.find((x) => x.uid === action.cardUid), d = c ? getCardDef(c.id) : null;
    if (d?.kind === 'trap' || (d?.sub || []).includes('quick')) bonus += 240;
  }

  // Luật Pro #4 (Chống overextend theo rủi ro AOE thực tế): Khi đã áp đảo sân trống địch có bẫy úp mà chưa đủ lethal & không có khóa/phản bẫy
  if (isChal && (action.type === 'NORMAL_SUMMON' || action.type === 'SPECIAL_SUMMON_HAND') && oppInfo.setBackrow >= 1 && !me.monsters.some((m) => m?.faceUp && getCardDef(m.id)?.trapLock)) {
    const hasCounterTrapSet = (me.spells || []).some((s) => s && !s.faceUp && (s.id === 'chan_dung_tien_quan' || s.id === 'thien_menh_chieu'));
    const aoeSpent = (memory?.seenOppCounts?.phan_kich_than_toc || 0) >= 3;
    const myAtkMons = me.monsters.filter((m) => m && m.faceUp && m.position === 'ATK');
    const myTotalAtk = myAtkMons.reduce((s, m) => s + getEffectiveStats(masked, m).atk, 0);
    const cDef = action.cardUid ? getCardDef(me.hand.find((h) => h.uid === action.cardUid)?.id) : null;
    const hasOnSummon = (cDef?.effects || []).some((e) => e.on === 'normalSummon' || e.on === 'specialSummon');
    const addAtk = cDef?.atk || 1800;
    const wouldLethal = oppInfo.totalMons === 0 && (myTotalAtk + addAtk) >= opp.lp;
    if (!hasCounterTrapSet && !aoeSpent && !wouldLethal && !hasOnSummon && !cDef?.trapLock && myAtkMons.length >= 2 && oppInfo.totalMons === 0) {
      bonus -= (oppInfo.setBackrow >= 2 && myTotalAtk >= 3600) ? 2100 : 320;
    }
  }

  // Luật Pro #5: Kế hoạch Combo riêng theo từng Archetype (18 Archetype — đầy đủ ở Challenge)
  if (isChal) bonus += getArchetypeComboBonus(masked, aiIndex, action, arch, true, oppInfo);
  return bonus;
}

function getDestroyBurn(attackerId, defCard) {
  if (attackerId === 'quang_trung') return 200;
  if (attackerId === 'hoa_than_tuong') return 300;
  if (attackerId === 'hoa_duc_than_tuong') return defCard?.atk || 0;
  return 0;
}

// Phase 4: Bộ giải ghép cặp & thứ tự tấn công tối ưu theo ngữ cảnh (battleDestroyImmuneOpt, burn, threat, scout vs threat-first!)
export function pickOptimalBattleBonus(masked, aiIndex, action, memory = null) {
  if (action.type !== 'DECLARE_ATTACK' && action.type !== 'REPLAY_ATTACK') return 0;
  const me = masked.players[aiIndex], opp = masked.players[1 - aiIndex];
  const ready = (me.monsters || []).filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked && !m.cannotAttackThisTurn && !m.cannotAttackForever)
    .map((m) => ({ m, st: getEffectiveStats(masked, m) }));
  const foes = (opp.monsters || []).filter((m) => m && !m.hidden && m.faceUp)
    .map((m) => {
      const st = getEffectiveStats(masked, m), def = getCardDef(m.id);
      return {
        m, st, def, val: m.position === 'ATK' ? st.atk : st.def,
        threat: computeThreatScore(masked, aiIndex, m, memory),
        hitsNeeded: (def?.battleDestroyImmuneOpt && !m.battleImmuneUsedThisTurn) ? 2 : 1
      };
    });
  if (ready.length < 2 || foes.length < 1) return 0;

  const hasSetBackrow = (opp.spells || []).some((s) => s && (s.hidden || !s.faceUp));
  const hasTrapLock = (me.monsters || []).some((m) => m?.faceUp && getCardDef(m.id)?.trapLock);
  const hasHiddenFoe = (opp.monsters || []).some((m) => m && (m.hidden || !m.faceUp));
  const remHits = foes.map((f) => f.hitsNeeded);
  const curPairs = [];
  let bestTotal = -1, bestPairs = null;

  function dfs(idx, score, cleared) {
    if (idx === ready.length) {
      let tot = score;
      if (cleared === foes.length && !hasHiddenFoe) {
        for (let i = 0; i < ready.length; i += 1) {
          if (!curPairs.some((p) => p.aIdx === i)) tot += ready[i].st.atk * 0.92;
        }
      }
      if (tot > bestTotal) { bestTotal = tot; bestPairs = curPairs.slice(); }
      return;
    }
    const r = ready[idx];
    for (let j = 0; j < foes.length; j += 1) {
      if (remHits[j] <= 0) continue;
      const f = foes[j];
      if (r.st.atk > f.val) {
        const killsNow = remHits[j] === 1;
        const battleDmg = f.m.position === 'ATK' ? (r.st.atk - f.st.atk) : (r.st.piercing ? (r.st.atk - f.st.def) : 0);
        const burn = killsNow ? getDestroyBurn(r.m.id, f.def) : 0;
        const killGain = killsNow ? (1600 + f.val * 0.72 + f.threat * 4.5 + burn * 1.1) : 420;
        remHits[j] -= 1;
        curPairs.push({ aIdx: idx, fIdx: j, killsNow });
        dfs(idx + 1, score + killGain + battleDmg * 0.8, cleared + (killsNow ? 1 : 0));
        curPairs.pop();
        remHits[j] += 1;
      }
    }
    dfs(idx + 1, score, cleared);
  }
  dfs(0, 0, 0);
  if (!bestPairs || !bestPairs.length) return 0;

  // Chọn bước ĐẦU TIÊN theo ngữ cảnh:
  // 1) Nếu có quái cần phá khiên battleImmune trước (killsNow=false), ưu tiên đánh đòn phá khiên trước!
  // 2) Nếu địch có bẫy úp & chưa khóa bẫy -> scout bằng attacker nhỏ nhất trước.
  // 3) Nếu địch trống backrow -> ưu tiên diệt mục tiêu threat cao nhất trước (không cứng nhắc yếu->mạnh).
  const shieldPop = bestPairs.find((p) => !p.killsNow);
  let chosen = shieldPop || null;
  if (!chosen) {
    bestPairs.sort((p1, p2) => (hasSetBackrow && !hasTrapLock)
      ? (ready[p1.aIdx].st.atk - ready[p2.aIdx].st.atk)
      : (foes[p2.fIdx].threat - foes[p1.fIdx].threat) || (ready[p1.aIdx].st.atk - ready[p2.aIdx].st.atk));
    chosen = bestPairs[0];
  }
  if (action.attackerUid === ready[chosen.aIdx].m.uid && action.targetUid === foes[chosen.fIdx].m.uid) return 520;
  return 0;
}

function getArchetypeComboBonus(masked, aiIndex, action, arch, isHigh, oppInfo) {
  const me = masked.players[aiIndex];
  const opp = masked.players[1 - aiIndex];
  const card = action.cardUid ? (me.hand.find((c) => c.uid === action.cardUid) || me.monsters.find((m) => m?.uid === action.cardUid) || me.spells.find((s) => s?.uid === action.cardUid)) : null;
  const def = card ? getCardDef(card.id) : null;
  const handIds = new Set(me.hand.map((c) => c.id));
  const fieldIds = new Set([...me.monsters.filter((m) => m?.faceUp).map((m) => m.id), ...me.spells.filter((s) => s?.faceUp).map((s) => s.id), me.field?.faceUp ? me.field.id : null].filter(Boolean));
  let b = 0;

  if (arch === 'lam_son' || def?.archetype === 'lam_son') {
    if (action.type === 'NORMAL_SUMMON' && def?.id === 'nguyen_trai') b += 340;
    if (action.type === 'NORMAL_SUMMON' && def?.id === 'le_loi' && !handIds.has('thuan_thien_kiem')) b += 360;
    if (action.type === 'ACTIVATE_EFFECT' && def?.id === 'thuan_thien_kiem' && fieldIds.has('binh_ngo_kiem_thanh')) b += 380;
    if (action.type === 'NORMAL_SUMMON' && def?.id === 'luu_nhan_chu_lam_son' && me.hand.some((c) => (getCardDef(c.id)?.level || 0) >= 5)) b += 180;
  }
  if (arch === 'ngu_hanh_than_tuong' || def?.archetype === 'ngu_hanh_than_tuong') {
    if (action.type === 'NORMAL_SUMMON' && def?.id === 'kim_than_tuong') b += 420;
    if (action.type === 'ACTIVATE_EFFECT' && def?.id === 'dung_hop_hao_khi') b += 420;
    if (action.type === 'NORMAL_SET' && def?.id === 'tho_than_tuong' && oppInfo.bestAtk >= 1600) b += 260;
    if (action.type === 'NORMAL_SUMMON' && def?.id === 'thuy_than_tuong' && me.hand.length >= 3) b += 220;
  }
  if (arch === 'long_co' || def?.archetype === 'long_co') {
    if (action.type === 'CONTACT_FUSION') {
      const fd = getCardDef(me.extra.find((e) => e.uid === action.fusionUid)?.id);
      b += fd?.id === 'co_quan_xyz' ? 560 : 340;
    }
    if (action.type === 'NORMAL_SUMMON' && def?.id === 'chua_te_long_toc' && handIds.has('sao_goi_rong') && handIds.has('bach_long_giang')) b += 620;
    if (action.type === 'ACTIVATE_EFFECT' && def?.id === 'sao_goi_rong') b += 580;
    if (action.type === 'ACTIVATE_EFFECT' && def?.id === 'bao_liet_long_tuc' && oppInfo.totalMons >= 2) b += 520;
    if (action.type === 'NORMAL_SUMMON' && ['xa_co_than_no', 'long_dau_co', 'thiet_giap_xa'].includes(def?.id) && me.monsters.some((m) => m?.faceUp && ['xa_co_than_no', 'long_dau_co', 'thiet_giap_xa'].includes(m.id) && m.id !== def.id)) b += 340;
  }
  if (arch === 'than_phu' || def?.archetype === 'than_phu') {
    if (action.type === 'SPECIAL_SUMMON_HAND' && def?.id === 'tu_thach_hop_the') b += 560;
    if (action.type === 'ACTIVATE_EFFECT' && def?.id === 'tu_thach_hop_the') {
      // Tách Valkyrion ở M1 để tấn công 3 đợt (1400+1500+1700=4600 > 3500) khi địch trống sân và ≤ 4600 LP!
      b += (masked.phase === 'M1' && oppInfo.totalMons === 0 && opp.lp <= 4600 && opp.lp > 3500) ? 1400 : -450;
    }
    if (action.type === 'ACTIVATE_EFFECT' && def?.id === 'than_phu_cong_kich' && (oppInfo.setBackrow + oppInfo.faceUpBackrow) >= 1) b += 480;
  }
  if (arch === 'ngu_linh_than_to' || def?.exodiaPiece) {
    // Bảo vệ mảnh Ngũ Linh: ưu tiên Thần Thủ tìm mảnh, Lân Tả úp rút bài, không tự sát mảnh trên sân!
    if (def?.exodiaPiece) {
      if (action.type === 'NORMAL_SUMMON' && def.id === 'ngu_linh_than_thu') b += 540;
      else if (action.type === 'NORMAL_SUMMON' && def.id === 'ngu_linh_phuong_ta') b += 260;
      else if (action.type === 'NORMAL_SET' && (def.id === 'ngu_linh_lan_ta' || def.id === 'ngu_linh_long_huu')) b += 320;
      else if (action.type === 'NORMAL_SUMMON' && def.id !== 'ngu_linh_than_thu') b -= 580;
    }
  }
  if (arch === 'am_ty' || def?.archetype === 'am_ty') {
    if (action.type === 'ACTIVATE_EFFECT' && def?.id === 'so_sinh_tu_d') b += 460;
    if (action.type === 'ACTIVATE_EFFECT' && def?.id === 'hang_quan_tai' && !fieldIds.has('hang_quan_tai')) b += 280;
    if (action.type === 'NORMAL_SUMMON' && def?.id === 'thuong_luong_bat_tu' && me.lp >= 3000) b += 160;
  }
  if (arch === 'son_nam_myth' || def?.archetype === 'son_nam_myth') {
    if (action.type === 'ACTIVATE_EFFECT' && (def?.sub || []).includes('ritual')) b += 480;
  }
  if (arch === 'tran_hung_dao_fleet' || def?.archetype === 'tran_hung_dao_fleet') {
    if (action.type === 'NORMAL_SUMMON' && def?.id === 'da_tuong') b += 340;
    if (action.type === 'NORMAL_SUMMON' && def?.id === 'yet_kieu' && oppInfo.bestAtk >= 1800) b += 280;
  }
  if (arch === 'dong_a' && action.type === 'ACTIVATE_EFFECT' && def?.id === 'binh_thu_yeu_luoc') b += 260;
  if (isHigh && def?.trapLock && action.type === 'NORMAL_SUMMON' && (oppInfo.setBackrow + oppInfo.faceUpBackrow) >= 1) b += 420;
  return b;
}
