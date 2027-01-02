// Tư duy chiến thuật AI riêng cho 23 lá mở rộng (Cuồng Phong Quét Trại + Mục E) và các pending mới

import { getCardDef } from '../data/cards.js';
import { getEffectiveStats } from '../engine/effects.js';
import { getRequiredTributesForState } from '../engine/card_mechanics.js';
import { computeThreatScore, estimateGuaranteedBoardLethal, isWinconCard } from './memory.js';

function countOppAllSpellTraps(masked, aiIndex) {
  const opp = masked.players[1 - aiIndex];
  const stCount = (opp.spells || []).filter(Boolean).length;
  return stCount + (opp.field ? 1 : 0);
}

function canClearBackrowForLethal(masked, aiIndex, oppInfo) {
  if (masked.turn <= 1 || masked.active !== aiIndex || masked.phase !== 'M1') return false;
  const me = masked.players[aiIndex], opp = masked.players[1 - aiIndex];
  if (estimateGuaranteedBoardLethal(masked, aiIndex).lethal) return true;
  if (oppInfo.totalMons > 0) return false;
  let totalAtk = 0;
  for (const m of me.monsters || []) {
    if (m && m.faceUp && m.position === 'ATK' && !m.attacked && !m.cannotAttackThisTurn && !m.cannotAttackForever) {
      totalAtk += getEffectiveStats(masked, m).atk;
    }
  }
  if (!me.normalSummonUsed) {
    let bestHandAtk = 0;
    for (const c of me.hand || []) {
      const d = getCardDef(c.id);
      if (d?.kind === 'monster' && !d.specialSummonOnly && getRequiredTributesForState(masked, aiIndex, d) === 0) {
        bestHandAtk = Math.max(bestHandAtk, d.atk || 0);
      }
    }
    totalAtk += bestHandAtk;
  }
  return totalAtk >= opp.lp;
}

export function scoreExpansionCard(masked, aiIndex, action, def, tier, oppInfo, memory) {
  if (!def) return null;
  const me = masked.players[aiIndex], opp = masked.players[1 - aiIndex];
  const isEasy = tier === 'easy', isHigh = tier === 'hard' || tier === 'challenge';

  // D. Cuồng Phong Quét Trại: CHỈ kích hoạt khi địch có >= 2 Phép/Bẫy hoặc dọn hàng sau giúp kết liễu trong lượt
  if (def.id === 'cuong_phong_quet_trai') {
    const oppBackrow = countOppAllSpellTraps(masked, aiIndex);
    if (oppBackrow <= 0) return -950;
    if (oppBackrow >= 2) return 1480 + oppBackrow * 220;
    if (canClearBackrowForLethal(masked, aiIndex, oppInfo)) return 2200;
    return -780;
  }

  // E. Hắc Phù Kỵ Sĩ: chỉ vô hiệu hóa Phép của ĐỐI THỦ, tuyệt đối không tự phản pháo Phép của mình
  if (def.id === 'hac_phu_ky_si' && masked.pending?.type === 'CHAIN_RESPONSE') {
    const top = masked.chain?.[masked.chain.length - 1];
    if (!top || top.player === aiIndex || getCardDef(top.cardId)?.kind !== 'spell') return -980;
    const thr = computeThreatScore(masked, aiIndex, top, memory);
    if (me.hand.length <= 1 && thr < 55) return -420;
    return 1420 + thr * 4;
  }

  // E. Giản Lược Cơ Quan (Cost Down): chỉ bỏ 1 bài khi đang cầm ít nhất 1 quái Cấp 5+ để triệu hồi
  if (def.id === 'gian_luoc_co_quan') {
    const hasHighMon = me.hand.some((c) => {
      if (c.uid === action.cardUid) return false;
      const d = getCardDef(c.id);
      return d?.kind === 'monster' && !d.specialSummonOnly && (d.level || 0) >= 5;
    });
    return hasHighMon && me.hand.length >= 3 && !me.normalSummonUsed ? 1140 : -720;
  }

  // E. Hoán Hồn Đoạt Xá (Soul Exchange): chỉ dùng M1 khi có quái Hiến tế trên tay và địch có quái đáng hiến
  if (def.id === 'hoan_hon_doat_xa') {
    if (masked.phase !== 'M1' || me.normalSummonUsed || oppInfo.totalMons === 0) return -860;
    if (estimateGuaranteedBoardLethal(masked, aiIndex).lethal) return -880;
    const hasTrib = me.hand.some((c) => {
      const d = getCardDef(c.id);
      return d?.kind === 'monster' && !d.specialSummonOnly && getRequiredTributesForState(masked, aiIndex, d) >= 1;
    });
    return hasTrib && (oppInfo.bestAtk >= 1600 || oppInfo.totalMons >= 1) ? 1260 : -720;
  }

  // E. Vòng Lửa Diệt Vong (Ring of Destruction): cẩn thận sát thương phản bản thân
  if (def.id === 'vong_lua_diet_vong') {
    const oppFaceUp = (opp.monsters || []).filter((m) => m && !m.hidden && m.faceUp);
    const valid = oppFaceUp.filter((m) => (getCardDef(m.id)?.atk || 0) <= me.lp);
    if (!valid.length) return -920;
    const maxOrig = Math.max(...valid.map((m) => getCardDef(m.id)?.atk || 0));
    if (maxOrig < me.lp && maxOrig >= opp.lp) return 3200;
    if (maxOrig >= me.lp) return -850;
    if (maxOrig >= 1900 || (masked.pending?.context?.event === 'ATTACK' && masked.pending.context.attackerPlayer !== aiIndex)) return 1520;
    return isEasy ? 740 : -360;
  }

  // E. Thiên Kiếm Phong Trận (Swords of Revealing Light): khóa công khi địch có quái đe dọa hoặc bài úp
  if (def.id === 'thien_kiem_phong_tran') {
    const myBest = Math.max(0, ...me.monsters.filter((m) => m && m.faceUp).map((m) => getEffectiveStats(masked, m).atk));
    if (oppInfo.totalMons === 0 && myBest >= 1800) return -480;
    return (oppInfo.bestAtk > myBest || oppInfo.setCount > 0 || me.lp <= 3200) ? 1360 : (isEasy ? 680 : 420);
  }

  // E. Song Ống Phản Chú (Magic Cylinder): phản sát thương tấn công
  if (def.id === 'song_ong_phan_chu') {
    const inc = masked.pending?.context?.attackerAtk || 0;
    if (inc >= opp.lp) return 9600;
    if (inc >= me.lp || inc >= 1600) return 1720;
    return isHigh && me.lp > 3600 ? -340 : 880;
  }

  // E. Cuồng Phong Thần Tướng: chỉ gửi 1 lá thừa trên sân khi cần bảo vệ chủ lực
  if (def.id === 'cuong_phong_than_tuong') {
    const spareSpell = me.spells.some((s) => s && s.faceUp && s.uid !== action.cardUid && s.id !== 'thien_kiem_phong_tran');
    const needProtect = me.monsters.some((m) => m && m.faceUp && (m.uid === action.cardUid || isWinconCard(m))) && oppInfo.bestAtk >= 2400;
    return spareSpell && needProtect ? 920 : -520;
  }

  if (def.id === 'loi_hac_co') {
    if (masked.turn === 1 || masked.phase === 'M2' || oppInfo.faceUpCount === 0) return -540;
    return 1120;
  }
  if (def.id === 'co_quan_tinh_lang') return (oppInfo.totalMons > 0 || me.monsters.some(Boolean)) ? 1240 : -340;
  if (def.id === 'kim_loi_than_tuong' || def.id === 'loi_thach_cu_than') return oppInfo.faceUpCount > 0 ? 1380 : -420;
  if (def.id === 'hoi_khi_dung_hop') return 1320;
  if (def.id === 'ky_tich_dung_hop') return 1560;
  if (def.id === 'bi_kip_than_chu' || def.id === 'loi_dao' || def.id === 'long_trao') {
    const hasOwnTarget = me.monsters.some((m) => m && m.faceUp);
    return hasOwnTarget ? 1160 : -620;
  }

  // === Nhánh Hắc Long Dạ Trạch (20 lá mới hao_han) ===
  if (def.id === 'trung_rong_da_trach') return action.zone === 'grave' ? 1340 : 1520;
  if (def.id === 'hac_long_linh_thi') return 1560;
  if (def.id === 'hong_ngoc_phu') return 1490;
  if (def.id === 'mot_doi_mot') return me.hand.length >= 2 ? 1440 : -300;
  if (def.id === 'long_vuong_hoi_trieu') return 1460;
  if (def.id === 'hac_thiet_long') {
    const hasHL = me.monsters.some((m) => m && m.faceUp && m.uid !== action.cardUid && getCardDef(m.id)?.series === 'hac_long');
    return hasHL ? (action.zone === 'hand' ? 1240 : 1080) : -600;
  }
  if (def.id === 'thiet_si_hac_long') {
    const hasHacThiet = me.spells.some((s) => s && s.faceUp && s.equipTargetUid === action.cardUid && s.id === 'hac_thiet_long');
    const bonus = hasHacThiet ? 360 : 0;
    return action.effectIndex === 0 ? (1380 + bonus) : (oppInfo.faceUpBackrow + oppInfo.setBackrow > 0 ? 1160 + bonus : -320);
  }
  if (def.id === 'long_hon_troi_day' || def.id === 'hac_long_tro_lai') {
    if (masked.pending?.type === 'CHAIN_RESPONSE') {
      const ctx = masked.pending.context || {};
      if (ctx.event === 'ATTACK' && ctx.attackerPlayer !== aiIndex) return 1540;
      return isEasy ? 920 : 1120;
    }
    return 1340;
  }
  if (def.id === 'xich_long_toa') {
    if (masked.pending?.type === 'CHAIN_RESPONSE') return isEasy ? 880 : (oppInfo.totalMons >= 2 ? 1420 : -260);
    return (masked.turn > 1 && (masked.phase === 'M1' || masked.phase === 'BP') && oppInfo.totalMons >= 2) ? 1260 : -420;
  }
  if (def.id === 'phong_an_than_luc') {
    const oppEffMons = (opp.monsters || []).filter((m) => m && !m.hidden && m.faceUp && !m.effectsNegatedUntilEndOfTurn && (getCardDef(m.id)?.sub || []).includes('effect'));
    if (oppEffMons.length === 0) return -780;
    const highEff = oppEffMons.some((m) => { const d = getCardDef(m.id); return d?.trapLock || d?.sealOppDuringBattle || (d?.atk || 0) >= 2000 || (d?.effects || []).some((e) => e.on === 'ignition' || e.on === 'quick' || e.on === 'chainRespond'); });
    if (masked.pending?.type === 'CHAIN_RESPONSE') {
      const top = masked.chain?.[masked.chain.length - 1];
      if (top && top.player !== aiIndex && top.zone === 'monsters') return 1880;
      return highEff ? 1420 : (isEasy ? 840 : -380);
    }
    return highEff ? 1360 : (isEasy ? 720 : -460);
  }
  if (def.id === 'hac_long_kiem_khach' && masked.pending?.type === 'CHAIN_RESPONSE') {
    const top = masked.chain?.[masked.chain.length - 1];
    if (!top || top.player === aiIndex) return -980;
    const hasHacThiet = me.spells.some((s) => s && s.faceUp && s.equipTargetUid && s.id === 'hac_thiet_long');
    return 1720 + (hasHacThiet ? 340 : 0);
  }
  return null;
}

export function scoreExpansionPending(masked, aiIndex, action, tier, findCardInMasked) {
  const me = masked.players[aiIndex];
  const p = masked.pending || {};

  if (action.type === 'SELECT_SEARCH' && p.searchMode && p.searchMode !== 'hand') {
    const cand = (p.candidates || []).find((x) => x.uid === action.cardUid);
    const def = cand ? getCardDef(cand.id) : null;
    if (!def) return 450;
    const fromDeckBonus = cand.zone === 'deck' ? 280 : -140;
    if (p.searchMode === 'sendToGrave') {
      const origAtk = def.atk || 0;
      const normalBonus = (def.sub || []).includes('normal') ? 220 : 0;
      return 620 + fromDeckBonus + origAtk * 0.35 + normalBonus;
    }
    if (p.searchMode === 'deckSummon' || p.searchMode === 'handOrDeckSummon') {
      const starterBonus = (def.id === 'trung_rong_da_trach' || def.id === 'hac_thiet_long') ? 320 : 0;
      const beatBonus = (def.atk || 0) * 0.38;
      return 640 + fromDeckBonus + Math.max(starterBonus, beatBonus);
    }
  }

  if (action.type === 'SELECT_TARGET' && p.activation?.cardId === 'phong_an_than_luc') {
    const found = findCardInMasked(masked, aiIndex, action.targetUid);
    const def = found ? getCardDef(found.card.id) : null;
    if (!def) return 200;
    if (found.card.effectsNegatedUntilEndOfTurn) return -750;
    const isEff = (def.sub || []).includes('effect') || def.trapLock || def.sealOppDuringBattle;
    return isEff ? (1100 + (def.atk || 0) * 0.35 + (def.trapLock ? 450 : 0)) : 120;
  }

  if (action.type === 'SELECT_TARGET' && p.activation?.cardId === 'hac_thiet_long') {
    const found = findCardInMasked(masked, aiIndex, action.targetUid);
    const def = found ? getCardDef(found.card.id) : null;
    const knightBonus = def?.id === 'thiet_si_hac_long' ? 420 : 0;
    return 700 + (def?.atk || 1500) * 0.3 + knightBonus;
  }

  if (action.type === 'SELECT_RITUAL_MONSTER') {
    const cand = (p.candidates || []).find((x) => x.uid === action.monsterUid);
    if (!cand) return 600;
    if (cand.id === 'than_kim_quy_tran_quoc') return me.lp <= 2800 ? 920 : 1060;
    if (cand.id === 'au_co_tien_rong') return me.lp <= 2800 ? 1080 : 960;
    return 700 + (getCardDef(cand.id)?.atk || 2000) * 0.2;
  }

  if (action.type === 'SELECT_COST_FIELD_GRAVE') {
    const found = findCardInMasked(masked, aiIndex, action.targetUid);
    if (!found) return 300;
    const def = getCardDef(found.card.id);
    if (def?.id === 'hac_thiet_long') return 1480;
    if (def?.kind !== 'monster') return def?.id === 'thien_kiem_phong_tran' ? -200 : 920;
    if (isWinconCard(def) || found.card.uid === p.activation?.cardUid) return -640;
    const st = found.card.faceUp ? getEffectiveStats(masked, found.card).atk : (def?.atk || 1000);
    return 520 - st * 0.25;
  }

  if (action.type === 'SELECT_FUSION_MATERIAL') {
    const cand = (p.candidates || []).find((x) => x.uid === action.materialUid);
    if (!cand) return 500;
    if (cand.zone === 'grave') return 980;
    if (cand.zone === 'hand') return 760;
    const found = findCardInMasked(masked, aiIndex, cand.uid);
    const st = found?.card?.faceUp ? getEffectiveStats(masked, found.card).atk : (getCardDef(cand.id)?.atk || 1200);
    return 620 - (tier === 'easy' ? 0 : st * 0.14);
  }

  return null;
}
