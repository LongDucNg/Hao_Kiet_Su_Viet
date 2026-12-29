// Bộ nhớ công khai BO3, phân tích mối đe dọa (threatScore), nhận diện archetype đối thủ & tính toán Lethal nhiều đòn

import { DIVINE_TRINITY_IDS, getCardDef } from '../data/cards.js';
import { getEffectiveStats } from '../engine/effects.js';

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
        if (d?.kind === 'trap') memory.oppSignals.trapTriggers += 1;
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
  }
  return memory;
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

function getBattleDestroyBurn(attackerId, defenderDef) {
  if (attackerId === 'quang_trung') return 200;
  if (attackerId === 'hoa_than_tuong') return 300;
  if (attackerId === 'hoa_duc_than_tuong') return defenderDef?.atk || 0;
  return 0;
}

// Tính toán sát thương kết liễu đa đòn (Multi-attacker optimal lethal matching + burn + piercing!)
export function estimateGuaranteedBoardLethal(maskedState, aiIndex) {
  const me = maskedState.players[aiIndex], opp = maskedState.players[1 - aiIndex];
  const ready = (me.monsters || []).filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked && !m.cannotAttackThisTurn && !m.cannotAttackForever)
    .map((m) => ({ m, st: getEffectiveStats(maskedState, m), def: getCardDef(m.id) }))
    .sort((a, b) => a.st.atk - b.st.atk);
  if (!ready.length) return { lethal: false, firstAttack: null, damage: 0 };
  const oppMons = (opp.monsters || []).filter(Boolean);
  if (oppMons.some((m) => m.hidden || !m.faceUp)) return { lethal: false, firstAttack: null, damage: 0 };

  const blockers = oppMons.map((m) => ({ m, st: getEffectiveStats(maskedState, m), def: getCardDef(m.id) }))
    .sort((a, b) => (b.m.position === 'ATK' ? b.st.atk : b.st.def) - (a.m.position === 'ATK' ? a.st.atk : a.st.def));

  const usedIdx = new Set();
  let totalDmg = 0;
  let firstMove = null;
  // Gán quái yếu nhất đủ giết từng quái địch mạnh nhất trước
  for (const b of blockers) {
    if (b.def?.battleDestroyImmuneOpt && !b.m.battleImmuneUsedThisTurn) return { lethal: false, firstAttack: null, damage: 0 };
    const req = b.m.position === 'ATK' ? b.st.atk : b.st.def;
    const pickIdx = ready.findIndex((r, i) => !usedIdx.has(i) && r.st.atk > req);
    if (pickIdx === -1) return { lethal: false, firstAttack: null, damage: 0 };
    usedIdx.add(pickIdx);
    const r = ready[pickIdx];
    const battleDmg = b.m.position === 'ATK' ? (r.st.atk - b.st.atk) : (r.st.piercing ? (r.st.atk - b.st.def) : 0);
    totalDmg += battleDmg + getBattleDestroyBurn(r.m.id, b.def);
    if (!firstMove) firstMove = { attackerUid: r.m.uid, targetUid: b.m.uid };
  }
  // Các quái còn lại đánh trực tiếp (nếu tất cả blocker đã bị dọn)
  for (let i = 0; i < ready.length; i++) {
    if (usedIdx.has(i)) continue;
    totalDmg += ready[i].st.atk;
    if (!firstMove) firstMove = { attackerUid: ready[i].m.uid, targetUid: null };
  }
  return { lethal: totalDmg >= opp.lp, firstAttack: firstMove, damage: totalDmg };
}

export function findLethalAction(maskedState, legalActions, aiIndex, multiAttacker = true) {
  if (!maskedState || maskedState.winner !== null || maskedState.pending) return null;
  const me = maskedState.players[aiIndex], opp = maskedState.players[1 - aiIndex];
  const winAct = legalActions.find((a) => a.type === 'SPECIAL_SUMMON_DIVINE'
    || (a.type === 'ACTIVATE_EFFECT' && getCardDef(me.hand.find((c) => c.uid === a.cardUid)?.id)?.effects?.some((e) => (e.do || []).some((d) => d.op === 'win'))));
  if (winAct) return winAct;

  // Đòn sát thương đốt LP trực tiếp kết liễu ngay lập tức (Tản Viên 4000, Hỏa Công Phá Trại 100...)
  if (multiAttacker) {
    const burnKill = legalActions.find((a) => {
      if (a.type !== 'ACTIVATE_EFFECT') return false;
      const c = me.hand.find((h) => h.uid === a.cardUid) || me.monsters.find((m) => m?.uid === a.cardUid) || me.spells.find((s) => s?.uid === a.cardUid);
      const eff = (getCardDef(c?.id)?.effects || [])[a.effectIndex ?? 0];
      return eff?.do?.some((op) => op.op === 'damage' && op.side !== 'self' && op.amount >= opp.lp);
    });
    if (burnKill) return burnKill;
  }

  if (maskedState.active !== aiIndex || maskedState.turn <= 1) return null;
  const oppHasSetBackrow = (opp.spells || []).some((s) => s && (s.hidden || !s.faceUp));
  if (!multiAttacker) {
    if (maskedState.phase !== 'BP') return null;
    const ready = me.monsters.filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked && !m.cannotAttackThisTurn);
    for (const a of legalActions) {
      if (a.type !== 'DECLARE_ATTACK' && a.type !== 'REPLAY_ATTACK') continue;
      const atkM = ready.find((m) => m.uid === a.attackerUid); if (!atkM) continue;
      const aSt = getEffectiveStats(maskedState, atkM);
      if (a.targetUid === null && aSt.atk >= opp.lp) return a;
    }
    return null;
  }
  const check = estimateGuaranteedBoardLethal(maskedState, aiIndex);
  if (!check.lethal) return null;

  if (maskedState.phase === 'BP' && check.firstAttack) {
    // Nếu có 1 đòn kết liễu ngay lập tức, ưu tiên đánh ngay đòn đó
    const ready = me.monsters.filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked && !m.cannotAttackThisTurn);
    for (const a of legalActions) {
      if (a.type !== 'DECLARE_ATTACK' && a.type !== 'REPLAY_ATTACK') continue;
      const atkM = ready.find((m) => m.uid === a.attackerUid); if (!atkM) continue;
      const aSt = getEffectiveStats(maskedState, atkM);
      if (a.targetUid === null && aSt.atk >= opp.lp) return a;
      const defM = opp.monsters.find((m) => m && m.uid === a.targetUid && !m.hidden && m.faceUp);
      if (!defM) continue;
      const dSt = getEffectiveStats(maskedState, defM);
      const dmg = (defM.position === 'ATK' ? Math.max(0, aSt.atk - dSt.atk) : (aSt.piercing ? Math.max(0, aSt.atk - dSt.def) : 0))
        + (aSt.atk > (defM.position === 'ATK' ? dSt.atk : dSt.def) ? getBattleDestroyBurn(atkM.id, getCardDef(defM.id)) : 0);
      if (dmg >= opp.lp) return a;
    }
    const exact = legalActions.find((a) => (a.type === 'DECLARE_ATTACK' || a.type === 'REPLAY_ATTACK') && a.attackerUid === check.firstAttack.attackerUid && a.targetUid === check.firstAttack.targetUid);
    if (exact) return exact;
  }
  if (maskedState.phase === 'M1' && !oppHasSetBackrow) {
    const bp = legalActions.find((a) => a.type === 'CHANGE_PHASE' && a.phase === 'BP');
    if (bp) return bp;
  }
  return null;
}
