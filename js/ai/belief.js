// Phase 9: Bộ lấy mẫu niềm tin (PIMC Belief Determinization) 100% CÔNG BẰNG, tôn trọng giới hạn bản sao & phục hồi pool bài của chính AI!

import { ARCHETYPE_POOLS, ARCHETYPE_RELATED_CARDS, getCardDef, isExtraDeckCard } from '../data/cards.js';
import { getMaxCopiesForCard } from '../engine/deck_tools.js';
import { cloneState, createCardInstance } from '../engine/state.js';
import { createRngState, nextInt } from '../engine/rng.js';
import { detectPrimaryArchetype, getPublicOppSeenCount } from './memory.js';

const BELIEF_NON_BATTLE_BACKROW = Object.freeze([
  'chan_dung_tien_quan', 'coc_bach_dang', 'mang_luoi_mat_tham', 'chien_luy_nhu_nguyet', 'thien_menh_chieu'
]);
const BELIEF_SINGLE_TARGET_TRAPS = Object.freeze([
  'luu_day_ngoai_xam', 'phuc_kich_chi_lang', 'ke_nghi_binh', 'hao_sau_thanh_cao', 'ho_tuong', 'song_ong_phan_chu'
]);
const BELIEF_AOE_TRAPS = Object.freeze([
  'phan_kich_than_toc', 'luu_day_ngoai_xam', 'phuc_kich_chi_lang'
]);
const BELIEF_FACEDOWN_MONSTERS = Object.freeze([
  'cam_tu_xuong_giang', 'mat_tham_dai_viet', 'thuan_binh_dai_co_viet', 'trinh_sat_bien_ai', 'tho_ren_duc_kiem', 'tho_than_tuong'
]);
const BELIEF_HAND_BEATERS = Object.freeze([
  'nghia_quan_lam_son', 'hao_kiet_hoa_lu', 'tuong_binh_tay_son', 'thuy_binh_dong_bo_dau', 'pham_ngu_lao', 'xa_co_than_no'
]);
const BELIEF_HAND_SPELLS = Object.freeze([
  'hanh_quan_than_toc', 'tap_kich_dem', 'chieu_hien_dai_si', 'ke_nghi_binh'
]);
const BELIEF_POWER_SPELLS = Object.freeze([
  'loi_dinh_dot_kich', 'hoi_sinh_hao_kiet', 'ngan_mui_phi_dao'
]);

function pickLegalCopy(list, rng, usedCounts) {
  const elig = list.filter((id) => (usedCounts[id] || 0) < getMaxCopiesForCard(id));
  const pool = elig.length > 0 ? elig : BELIEF_HAND_BEATERS;
  const r = nextInt(rng, pool.length);
  const id = pool[r.value];
  usedCounts[id] = (usedCounts[id] || 0) + 1;
  return { id, rng: r.rngState };
}

function getArchetypeBeaters(archId) {
  const pool = ARCHETYPE_POOLS[archId];
  if (!pool) return BELIEF_HAND_BEATERS;
  const lv4 = pool.filter((c) => c.kind === 'monster' && !c.specialSummonOnly && c.level <= 4 && (c.atk || 0) >= 1500).map((c) => c.id);
  return lv4.length > 0 ? lv4 : BELIEF_HAND_BEATERS;
}

function getArchetypeBosses(archId) {
  const pool = ARCHETYPE_POOLS[archId];
  if (!pool) return ['le_loi', 'tran_quang_khai'];
  const hi = pool.filter((c) => c.kind === 'monster' && !c.specialSummonOnly && !(c.sub || []).includes('fusion') && !(c.sub || []).includes('ritual') && c.level >= 5 && c.level <= 6).map((c) => c.id);
  return hi.length > 0 ? hi : ['le_loi', 'tran_quang_khai'];
}

// Dựng bộ mẫu bài hợp lệ cho CHÍNH Bộ bài của AI (chỉ đọc maskedState công khai của AI — KHÔNG nhìn lén thứ tự deck thật!)
// Giúp các lá Tìm bài (Hiệu Triệu Thần Tướng, Kim Thần Tướng, Nguyễn Trãi, Lê Lợi, Ngũ Linh Thần Thủ...) giải quyết đúng mục tiêu khi Search!
function buildOwnDeckSamplePool(maskedState, aiIndex) {
  const myArch = detectPrimaryArchetype(maskedState, aiIndex);
  const me = maskedState.players[aiIndex];
  const mySeen = {};
  for (const c of [...(me.hand || []), ...(me.monsters || []), ...(me.spells || []), me.field, ...(me.grave || []), ...(me.banished || [])]) {
    if (c && !c.hidden && c.id) mySeen[c.id] = (mySeen[c.id] || 0) + 1;
  }
  const ids = [];
  const pushUnique = (id) => {
    if (!id || isExtraDeckCard(id) || ids.includes(id)) return;
    const d = getCardDef(id);
    if (!d || d.divine) return;
    if ((mySeen[id] || 0) < getMaxCopiesForCard(id)) ids.push(id);
  };
  for (const c of ARCHETYPE_POOLS[myArch] || []) pushUnique(c.id);
  for (const rid of ARCHETYPE_RELATED_CARDS[myArch] || []) pushUnique(rid);
  // Đảm bảo có đại diện Phép Nhanh / Môi trường / Trang bị cơ bản nếu AI đang cầm searcher chung
  if (me.hand.some((c) => c.id === 'nguyen_trai') || me.monsters.some((m) => m?.id === 'nguyen_trai')) pushUnique('ke_nghi_binh');
  if (me.hand.some((c) => c.id === 'tho_ren_duc_kiem') || me.monsters.some((m) => m?.id === 'tho_ren_duc_kiem')) pushUnique('thuan_thien_kiem');
  return { pool: ids.length > 0 ? ids : [...BELIEF_HAND_BEATERS], used: mySeen };
}

function initOppKnownCounts(maskedState, aiIndex, memory) {
  const counts = {};
  for (const [id, n] of Object.entries(memory?.seenOppCounts || {})) counts[id] = n;
  const opp = maskedState.players[1 - aiIndex];
  for (const id of [...BELIEF_AOE_TRAPS, ...BELIEF_SINGLE_TARGET_TRAPS, ...BELIEF_NON_BATTLE_BACKROW, ...BELIEF_POWER_SPELLS]) {
    counts[id] = getPublicOppSeenCount(maskedState, aiIndex, memory, id);
  }
  for (const c of [...(opp.grave || []), ...(opp.banished || []), ...(opp.monsters || []), ...(opp.spells || []), opp.field]) {
    if (c && !c.hidden && c.id) counts[c.id] = Math.max(counts[c.id] || 0, 1);
  }
  return counts;
}

// Xây dựng 1 thế giới mô phỏng tất định (determinized world) hợp lệ CHỈ từ maskedState + public memory
export function buildBeliefSimState(maskedState, aiIndex, memory = null, worldIdx = 0) {
  const sim = cloneState(maskedState);
  const oppIdx = 1 - aiIndex;
  const seedBase = ((maskedState.turn || 1) * 7919) ^ ((maskedState.players[aiIndex].lp || 8000) * 13) ^ ((worldIdx + 1) * 2654435761);
  let rng = createRngState(seedBase >>> 0);
  sim.seed = seedBase >>> 0;
  sim.rngState = rng;

  const oppArch = memory?.inferredOppArchetype || null;
  const beaters = getArchetypeBeaters(oppArch);
  const bosses = getArchetypeBosses(oppArch);
  const oppUsed = initOppKnownCounts(maskedState, aiIndex, memory);
  let seq = 1;

  const mkCard = (owner, cardId, template = null) => {
    const c = createCardInstance(cardId, owner, template?.uid || `bel_${worldIdx}_${seq++}`);
    if (template) {
      c.faceUp = Boolean(template.faceUp);
      c.position = template.position || 'DEF';
      c.setTurn = template.setTurn ?? 0;
    }
    return c;
  };

  // 1. Điền Bộ bài ẩn của CHÍNH AI bằng pool archetype thực tế của AI (để mô phỏng Search/Combo chính xác mà vẫn 100% không nhìn lén!)
  const ownDeckInfo = buildOwnDeckSamplePool(maskedState, aiIndex);
  let ownIdx = 0;
  sim.players[aiIndex].deck = sim.players[aiIndex].deck.map((c) => {
    if (!c.hidden) return c;
    if (ownIdx < ownDeckInfo.pool.length) {
      const id = ownDeckInfo.pool[ownIdx++];
      ownDeckInfo.used[id] = (ownDeckInfo.used[id] || 0) + 1;
      return mkCard(aiIndex, id);
    }
    const pk = pickLegalCopy(ownDeckInfo.pool, rng, ownDeckInfo.used);
    rng = pk.rng;
    return mkCard(aiIndex, pk.id);
  });

  // 2. Lấy mẫu hàng Phép/Bẫy úp của đối thủ (tôn trọng giới hạn bản sao maxCopies — không sinh lá đã hết bản trong Mộ!)
  const opp = sim.players[oppIdx];
  const trapPool = worldIdx === 0 ? BELIEF_NON_BATTLE_BACKROW
    : (worldIdx === 1 ? BELIEF_SINGLE_TARGET_TRAPS : BELIEF_AOE_TRAPS);
  const mfCanSpawn = (oppUsed.phan_kich_than_toc || 0) < getMaxCopiesForCard('phan_kich_than_toc');
  let aoePlaced = false;
  opp.spells = opp.spells.map((s) => {
    if (!s || !s.hidden) return s;
    if (worldIdx >= 2 && !aoePlaced && mfCanSpawn) {
      aoePlaced = true;
      oppUsed.phan_kich_than_toc = (oppUsed.phan_kich_than_toc || 0) + 1;
      return mkCard(oppIdx, 'phan_kich_than_toc', s);
    }
    const pk = pickLegalCopy(trapPool, rng, oppUsed);
    rng = pk.rng;
    return mkCard(oppIdx, pk.id, s);
  });
  if (opp.field?.hidden) opp.field = mkCard(oppIdx, 'rung_lam_son', opp.field);

  // 3. Lấy mẫu quái úp của đối thủ
  const monPool = worldIdx === 0
    ? ['trinh_sat_bien_ai', 'mat_tham_dai_viet', 'tho_ren_duc_kiem']
    : (worldIdx === 1 ? ['cam_tu_xuong_giang', 'trinh_sat_bien_ai', 'mat_tham_dai_viet'] : BELIEF_FACEDOWN_MONSTERS);
  opp.monsters = opp.monsters.map((m) => {
    if (!m || !m.hidden) return m;
    const pk = pickLegalCopy(monPool, rng, oppUsed);
    rng = pk.rng;
    return mkCard(oppIdx, pk.id, m);
  });

  // 4. Lấy mẫu tay bài & bộ bài đối thủ theo giới hạn bản sao
  const hasOppBoard = opp.monsters.some(Boolean);
  opp.hand = opp.hand.map((c, idx) => {
    if (!c.hidden) return c;
    let pool = beaters;
    if (idx === 1) pool = worldIdx >= 2 ? BELIEF_POWER_SPELLS : BELIEF_HAND_SPELLS;
    else if (idx === 2) pool = hasOppBoard ? bosses : BELIEF_NON_BATTLE_BACKROW;
    else if (idx >= 3) pool = idx % 2 === 0 ? beaters : BELIEF_NON_BATTLE_BACKROW;
    const pk = pickLegalCopy(pool, rng, oppUsed);
    rng = pk.rng;
    return mkCard(oppIdx, pk.id);
  });
  opp.deck = opp.deck.map((c) => {
    if (!c.hidden) return c;
    const pk = pickLegalCopy(beaters, rng, oppUsed);
    rng = pk.rng;
    return mkCard(oppIdx, pk.id);
  });
  opp.extra = opp.extra.map((c) => (c.hidden ? mkCard(oppIdx, 'song_tuong_thuy_chien') : c));
  sim.rngState = rng;
  return sim;
}
