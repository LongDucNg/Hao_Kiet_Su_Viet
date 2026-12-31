// Bộ nhớ công khai BO3, phân tích mối đe dọa (threatScore), nhận diện archetype đối thủ & tính toán Lethal nhiều đòn

import { DIVINE_TRINITY_IDS, getCardDef } from '../data/cards.js';
import { getMaxCopiesForCard } from '../engine/deck_tools.js';
import { getEffectiveStats } from '../engine/effects.js';
export { estimateGuaranteedBoardLethal, findLethalAction } from './lethal.js';

const ARCHETYPE_STYLES = Object.freeze({
  tay_son: 'aggro', dong_a: 'aggro', tran_hung_dao_fleet: 'aggro', can_vuong_nghia_si: 'aggro', long_co: 'aggro', hao_han: 'aggro',
  co_loa: 'control', thang_long: 'control', dai_viet_recon: 'control', thang_long_van_hien: 'control', am_ty: 'control', ngu_linh_than_to: 'control',
  lam_son: 'combo', bach_dang: 'combo', son_nam_myth: 'combo', van_lang_au_lac: 'combo', than_phu: 'combo', ngu_hanh_than_tuong: 'combo'
});

const WINCON_CARD_IDS = new Set([
  'binh_ngo_dai_cao', 'le_loi', 'nguyen_trai', 'thuan_thien_kiem', 'binh_ngo_kiem_thanh',
  'dung_hop_hao_khi', 'thanh_giong', 'thanh_giong_hien_linh', 'hao_khi_dong_a',
  'song_tuong_thuy_chien', 'long_ho_bach_dang', 'than_toc_tay_son', 'hoang_thanh_thiet_giap',
  'tran_hung_dao', 'quang_trung', 'ngo_quyen', ...DIVINE_TRINITY_IDS, 'lieu_hanh_thanh_mau',
  'phap_su_nguyen_minh_khong', 'tu_thach_hop_the', 'bach_long_giang', 'tam_dau_bach_long',
  'co_quan_xyz', 'co_quan_xz', 'co_quan_xy', 'thach_nhan_pha_tran', 'so_sinh_tu_d',
  'cu_linh_hoa_nguc', 'phan_quan_giu_so', 'loi_kiem_than_tuong', 'hoa_duc_than_tuong',
  'ngu_hanh_chi_ton', 'dung_nham_than_tuong', 'sam_lam_than_tuong', 'ngu_linh_than_thu'
]);

const KNOWN_BATTLE_TRAPS = new Set([
  'phan_kich_than_toc', 'luu_day_ngoai_xam', 'phuc_kich_chi_lang', 'vuon_khong_nha_trong',
  'hao_sau_thanh_cao', 'non_la_an_than', 'ho_tuong', 'vong_kim_toa', 'banh_xe_luan_hoi'
]);

export function createAiMemory() {
  return {
    lastObservedTurn: 0,
    negatedIds: [],
    seenOppIds: [],
    seenOppCounts: {},
    inferredOppArchetype: null,
    seenBattleTrapCount: 0,
    seenCounterTrapCount: 0,
    oppPassedBattleTraps: 0,
    oppEarlyTrapTriggers: 0,
    oppHeldTrapTriggers: 0,
    oppSetSinceTurn: {},
    optUsedTurn: {},
    oppSignals: { backrowPlays: 0, specialSummons: 0, fieldPlays: 0, graveRevives: 0, highAtkSummons: 0, trapTriggers: 0, flipPlays: 0 }
  };
}

function recordSeenOppCard(memory, id, uid) {
  if (!id) return;
  if (!memory.seenOppIds.includes(id)) memory.seenOppIds.push(id);
  const key = uid || id;
  if (!memory._seenUids) memory._seenUids = {};
  if (memory._seenUids[key]) return;
  memory._seenUids[key] = true;
  memory.seenOppCounts[id] = (memory.seenOppCounts[id] || 0) + 1;
  const def = getCardDef(id);
  if (!def) return;
  if (KNOWN_BATTLE_TRAPS.has(id)) memory.seenBattleTrapCount += 1;
  if (def.kind === 'trap' && (def.sub || []).includes('counter')) memory.seenCounterTrapCount += 1;
  if ((def.sub || []).includes('flip')) memory.oppSignals.flipPlays += 1;
  // Suy đoán archetype chính của đối thủ chỉ từ các lá đã lộ công khai
  const archVotes = {};
  for (const [cid, cnt] of Object.entries(memory.seenOppCounts)) {
    const a = getCardDef(cid)?.archetype;
    if (a && a !== 'universal' && a !== 'divine_independent') archVotes[a] = (archVotes[a] || 0) + cnt;
  }
  let bestArch = null, bestN = 0;
  for (const [a, n] of Object.entries(archVotes)) if (n > bestN) { bestN = n; bestArch = a; }
  if (bestArch) memory.inferredOppArchetype = bestArch;
}

export function observePublicState(memory, maskedState, aiIndex, publicEvents = []) {
  if (!memory || !maskedState) return memory;
  const oppIdx = 1 - aiIndex, opp = maskedState.players?.[oppIdx], turn = maskedState.turn || 1;
  if (memory.lastObservedTurn !== turn) { memory.optUsedTurn = {}; memory.lastObservedTurn = turn; }

  const nextSetTurns = {};
  (opp?.spells || []).forEach((s, slot) => {
    if (!s) return;
    if (s.hidden || !s.faceUp) nextSetTurns[slot] = memory.oppSetSinceTurn[slot] ?? (s.setTurn ?? turn);
    else recordSeenOppCard(memory, s.id, s.uid);
  });
  memory.oppSetSinceTurn = nextSetTurns;

  for (const m of opp?.monsters || []) if (m && !m.hidden && m.faceUp) recordSeenOppCard(memory, m.id, m.uid);
  if (opp?.field && !opp.field.hidden && opp.field.faceUp) recordSeenOppCard(memory, opp.field.id, opp.field.uid);
  for (const g of opp?.grave || []) if (g && !g.hidden) recordSeenOppCard(memory, g.id, g.uid);
  for (const b of opp?.banished || []) if (b && !b.hidden) recordSeenOppCard(memory, b.id, b.uid);

  for (const ev of publicEvents || []) {
    if (!ev) continue;
    // Khớp ĐÚNG tên sự kiện thật của Engine (CHAIN_LINK_NEGATED, CARD_ACTIVATED)
    if ((ev.type === 'CHAIN_LINK_NEGATED' || ev.type === 'CHAIN_NEGATED') && ev.cardId) {
      if (!memory.negatedIds.includes(ev.cardId)) memory.negatedIds.push(ev.cardId);
    }
    if ((ev.type === 'CARD_ACTIVATED' || ev.type === 'CHAIN_LINK_ADDED') && ev.cardUid) {
      memory.optUsedTurn[ev.cardUid] = turn;
    }
    if (ev.player === oppIdx) {
      if (ev.type === 'CARD_SET' && ev.zone === 'spells') memory.oppSignals.backrowPlays += 1;
      if (ev.type === 'CARD_ACTIVATED' && ev.cardId) {
        recordSeenOppCard(memory, ev.cardId, ev.cardUid);
        const d = getCardDef(ev.cardId);
        if (d?.kind === 'trap') {
          memory.oppSignals.trapTriggers += 1;
          const setAge = ev.slot !== undefined && memory.oppSetSinceTurn[ev.slot] !== undefined ? (turn - Number(memory.oppSetSinceTurn[ev.slot])) : 1;
          if (setAge <= 1) memory.oppEarlyTrapTriggers = (memory.oppEarlyTrapTriggers || 0) + 1;
          else memory.oppHeldTrapTriggers = (memory.oppHeldTrapTriggers || 0) + 1;
        }
        if ((d?.sub || []).includes('field')) memory.oppSignals.fieldPlays += 1;
        if ((d?.effects || []).some((e) => (e.do || []).some((op) => (op.op === 'specialSummon' && op.from === 'grave') || op.op === 'stealGraveMonster'))) {
          memory.oppSignals.graveRevives += 1;
        }
      }
      if (ev.type === 'MONSTER_SUMMONED' && ev.cardId) {
        recordSeenOppCard(memory, ev.cardId, ev.cardUid);
        const d = getCardDef(ev.cardId);
        if (['SPECIAL', 'FUSION', 'RITUAL'].includes(ev.method)) memory.oppSignals.specialSummons += 1;
        if ((d?.atk || 0) >= 2200) memory.oppSignals.highAtkSummons += 1;
      }
    }
    // Bằng chứng Bayes công khai: địch có Bẫy úp từ lượt trước nhưng để lọt đòn đánh lớn (không lật Bẫy chiến đấu)
    if (ev.type === 'BATTLE_RESOLVED' && ev.player === aiIndex && (ev.direct || (ev.damage || 0) >= 1500)) {
      const hasReadySet = Object.values(memory.oppSetSinceTurn || {}).some((st) => turn - Number(st || turn) >= 1);
      if (hasReadySet) memory.oppPassedBattleTraps = (memory.oppPassedBattleTraps || 0) + 1;
    }
  }
  return memory;
}

const BACKROW_HEAVY_ARCHETYPES = new Set(['co_loa', 'thang_long', 'am_ty', 'dai_viet_recon', 'can_vuong_nghia_si', 'thang_long_van_hien']);

export function getPublicOppSeenCount(maskedState, aiIndex, memory, cardId) {
  const opp = maskedState?.players?.[1 - aiIndex];
  let live = 0;
  if (opp) {
    for (const c of [...(opp.grave || []), ...(opp.banished || []), ...(opp.monsters || []), ...(opp.spells || []), opp.field]) {
      if (c && !c.hidden && c.id === cardId) live += 1;
    }
  }
  return Math.max(live, memory?.seenOppCounts?.[cardId] || 0);
}

export function computeBeliefWeights(maskedState, aiIndex, memory, worldCount = 3) {
  if (worldCount <= 1) return [1];
  const opp = maskedState?.players?.[1 - aiIndex];
  const setCount = (opp?.spells || []).filter((s) => s && (s.hidden || !s.faceUp)).length;
  if (setCount === 0) return worldCount === 2 ? [1, 0] : [1, 0, 0];

  const mfSeen = getPublicOppSeenCount(maskedState, aiIndex, memory, 'phan_kich_than_toc');
  const mfLeft = Math.max(0, getMaxCopiesForCard('phan_kich_than_toc') - mfSeen);
  const archBoost = BACKROW_HEAVY_ARCHETYPES.has(memory?.inferredOppArchetype) ? 1.25 : 1;
  const passDecay = Math.pow(0.55, Math.min(3, memory?.oppPassedBattleTraps || 0));
  const trapStyleBoost = (memory?.oppSignals?.trapTriggers || 0) >= 2 ? 1.18 : 1;

  const baseAoe = (setCount >= 2 ? 0.24 : 0.11) * (mfLeft / 3) * archBoost * passDecay * trapStyleBoost;
  const baseSingle = (setCount >= 2 ? 0.30 : 0.18) * archBoost * passDecay * trapStyleBoost;
  const wAoe = worldCount >= 3 ? Math.min(0.42, Math.max(0, baseAoe)) : 0;
  const wSingle = Math.min(0.45, Math.max(0.04, baseSingle));
  const wSafe = Math.max(0.22, 1 - wAoe - wSingle);
  const sum = wSafe + wSingle + wAoe;
  return worldCount === 2 ? [wSafe / (wSafe + wSingle), wSingle / (wSafe + wSingle)] : [wSafe / sum, wSingle / sum, wAoe / sum];
}

export function getStaleOppTrapCount(memory, currentTurn) {
  if (!memory?.oppSetSinceTurn) return 0;
  let count = 0;
  for (const setT of Object.values(memory.oppSetSinceTurn)) if (currentTurn - Number(setT || currentTurn) >= 1) count += 1;
  return count;
}

export function isWinconCard(cardOrId) {
  const id = typeof cardOrId === 'string' ? cardOrId : cardOrId?.id;
  if (!id) return false;
  if (WINCON_CARD_IDS.has(id)) return true;
  const def = getCardDef(id);
  return Boolean(def?.divine || (def?.sub || []).includes('fusion') || (def?.sub || []).includes('ritual') || (def?.atk || 0) >= 2500);
}

export function detectArchetypeStyle(maskedState, aiIndex) {
  const me = maskedState?.players?.[aiIndex];
  if (!me) return 'aggro';
  const counts = { aggro: 0, control: 0, combo: 0 };
  const sample = [...(me.hand || []), ...(me.monsters || []).filter(Boolean), ...(me.spells || []).filter(Boolean), ...(me.grave || []), ...(me.extra || [])];
  for (const c of sample) {
    if (!c || c.hidden) continue;
    const st = ARCHETYPE_STYLES[getCardDef(c.id)?.archetype];
    if (st) counts[st] += 1;
  }
  if (counts.combo >= counts.aggro && counts.combo >= counts.control && counts.combo > 0) return 'combo';
  if (counts.control > counts.aggro) return 'control';
  return 'aggro';
}

export function detectPrimaryArchetype(maskedState, aiIndex) {
  const me = maskedState?.players?.[aiIndex];
  if (!me) return null;
  const votes = {};
  const sample = [...(me.hand || []), ...(me.monsters || []).filter(Boolean), ...(me.spells || []).filter(Boolean), ...(me.grave || []), ...(me.extra || [])];
  for (const c of sample) {
    if (!c || c.hidden) continue;
    const a = getCardDef(c.id)?.archetype;
    if (a && a !== 'universal' && a !== 'divine_independent') votes[a] = (votes[a] || 0) + 1;
  }
  let best = null, bestN = 0;
  for (const [a, n] of Object.entries(votes)) if (n > bestN) { bestN = n; best = a; }
  return best;
}

export function computeThreatScore(maskedState, aiIndex, target, memory = null) {
  if (!target) return 20;
  const def = getCardDef(target.cardId || target.id);
  if (!def) return 25;
  const subs = def.sub || [], ops = (def.effects || []).flatMap((e) => e.do || []);
  let score = 20;

  if (ops.some((d) => d.op === 'win')) return 100;
  if (def.destinyLetter) return 98;
  if (def.trapLock) return 92;
  if (ops.some((d) => d.op === 'fusionSummon' || d.op === 'ritualSummon')) return 92;
  if (ops.some((d) => d.op === 'stealGraveMonster' || d.op === 'takeControl')) return 88;
  if (def.protectTribeTarget || def.coffinBurn || ops.some((d) => d.op === 'bindTarget' || d.op === 'crushCardVirus')) score += 58;
  if (def.divine || subs.includes('fusion') || subs.includes('ritual')) score += 62;
  if (ops.some((d) => d.op === 'specialSummon')) score += 62;
  if (ops.some((d) => d.op === 'destroy' || d.op === 'banish')) score += 60;
  if (ops.some((d) => d.op === 'draw' || d.op === 'search')) score += 54;
  if (subs.includes('field')) score += 46;
  if (subs.includes('equip')) score += 42;
  if (ops.some((d) => d.op === 'negate')) score += 60;
  if (ops.some((d) => d.op === 'damage' && (d.amount || 0) >= (maskedState.players?.[aiIndex]?.lp || 8000))) return 100;

  if (def.kind === 'monster') {
    const st = target.uid && target.faceUp ? getEffectiveStats(maskedState, target) : { atk: def.atk || 0, def: def.def || 0 };
    const topStat = Math.max(st.atk, st.def);
    if (topStat >= 2600) score = Math.max(score, 88);
    else if (topStat >= 2200) score = Math.max(score, 76);
    else if (topStat >= 1800) score = Math.max(score, 58);
    else score = Math.max(score, 30);
    if ((target.equips?.length || 0) > 0) score += target.equips.length * 14;
  }
  if (memory?.negatedIds?.includes(def.id)) score += 6;
  return Math.min(100, Math.round(score));
}
