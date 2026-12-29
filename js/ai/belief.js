// Bộ lấy mẫu niềm tin (PIMC Belief Determinization) 100% CÔNG BẰNG: chỉ đọc maskedState + memory công khai, KHÔNG nhìn lén bài địch!

import { ARCHETYPE_POOLS, getCardDef } from '../data/cards.js';
import { cloneState, createCardInstance } from '../engine/state.js';
import { createRngState, nextInt } from '../engine/rng.js';

// Các nhóm lá bài phân tầng hợp lý trong meta (Stratified Belief) để mô phỏng thông tin ẩn:
// World 0 (~50%): Bẫy không cản tấn công / Counter Trap / Bluff -> khuyến khích đánh & tạo áp lực
// World 1 (~32%): Bẫy đơn mục tiêu (Lưu Đày / Chi Lăng / Kế Nghi Binh) -> thưởng mạnh cho thăm dò bằng quái yếu trước!
// World 2 (~18%): Bẫy diện rộng (Phản Kích Thần Tốc) -> phạt overextend & ưu tiên phá hàng sau trước khi xả bài!
const BELIEF_NON_BATTLE_BACKROW = Object.freeze([
  'chan_dung_tien_quan', 'coc_bach_dang', 'mang_luoi_mat_tham', 'chien_luy_nhu_nguyet'
]);
const BELIEF_SINGLE_TARGET_TRAPS = Object.freeze([
  'luu_day_ngoai_xam', 'phuc_kich_chi_lang', 'ke_nghi_binh', 'hao_sau_thanh_cao'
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

function pickFrom(list, rng) {
  const r = nextInt(rng, list.length);
  return { id: list[r.value], rng: r.rngState };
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

// Xây dựng 1 thế giới mô phỏng tất định (determinized world) hợp lệ từ CHỈ trạng thái đã che (maskedState)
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

  // 1. Điền bài ẩn trong Bộ bài (cả 2 bên) bằng bài trung tính để không lộ thứ tự bộ bài thật
  for (let p = 0; p < 2; p++) {
    sim.players[p].deck = sim.players[p].deck.map((c) => {
      if (!c.hidden) return c;
      const pk = pickFrom(p === oppIdx ? beaters : BELIEF_HAND_BEATERS, rng);
      rng = pk.rng;
      return mkCard(p, pk.id);
    });
  }

  const opp = sim.players[oppIdx];
  // 2. Lấy mẫu hàng Phép/Bẫy úp theo 3 tầng xác suất thực tế (không làm AI sợ đánh vô lý):
  //    worldIdx=0: thế giới không có bẫy cản công (Counter/Summon Trap)
  //    worldIdx=1: thế giới bẫy đơn mục tiêu (Lưu Đày / Chi Lăng / Kế Nghi Binh)
  //    worldIdx>=2: thế giới cảnh giác cao nhất (Phản Kích Thần Tốc / Mirror Force)
  const trapPool = worldIdx === 0 ? BELIEF_NON_BATTLE_BACKROW
    : (worldIdx === 1 ? BELIEF_SINGLE_TARGET_TRAPS : BELIEF_AOE_TRAPS);

  let aoePlaced = false;
  opp.spells = opp.spells.map((s) => {
    if (!s || !s.hidden) return s;
    if (worldIdx >= 2 && !aoePlaced) {
      aoePlaced = true;
      return mkCard(oppIdx, 'phan_kich_than_toc', s);
    }
    const pk = pickFrom(trapPool, rng);
    rng = pk.rng;
    return mkCard(oppIdx, pk.id, s);
  });
  if (opp.field?.hidden) opp.field = mkCard(oppIdx, 'rung_lam_son', opp.field);

  // 3. Lấy mẫu quái úp của đối thủ thực tế: World 0 là quái thủ 1400-1600 phổ thông (tránh ảo giác bất tử làm AI không dám đánh!), World 1-2 có Flip phá quái
  const monPool = worldIdx === 0
    ? ['trinh_sat_bien_ai', 'mat_tham_dai_viet', 'tho_ren_duc_kiem']
    : (worldIdx === 1 ? ['cam_tu_xuong_giang', 'trinh_sat_bien_ai', 'mat_tham_dai_viet'] : BELIEF_FACEDOWN_MONSTERS);
  opp.monsters = opp.monsters.map((m) => {
    if (!m || !m.hidden) return m;
    const pk = pickFrom(monPool, rng);
    rng = pk.rng;
    return mkCard(oppIdx, pk.id, m);
  });

  // 4. Lấy mẫu bài trên tay đối thủ thực tế: World 0-1 cầm quái Lv4 + phép/bẫy thường; chỉ World 2 (8%) có phép phá mạnh!
  const hasOppBoard = opp.monsters.some(Boolean);
  opp.hand = opp.hand.map((c, idx) => {
    if (!c.hidden) return c;
    let pool = beaters;
    if (idx === 1) pool = worldIdx >= 2 ? BELIEF_POWER_SPELLS : BELIEF_HAND_SPELLS;
    else if (idx === 2) pool = hasOppBoard ? bosses : BELIEF_NON_BATTLE_BACKROW;
    else if (idx >= 3) pool = idx % 2 === 0 ? beaters : BELIEF_NON_BATTLE_BACKROW;
    const pk = pickFrom(pool, rng);
    rng = pk.rng;
    return mkCard(oppIdx, pk.id);
  });

  // Extra ẩn của đối thủ giữ dạng rỗng an toàn (đối thủ chỉ gọi Extra nếu bốc được Dung Hợp)
  opp.extra = opp.extra.map((c) => (c.hidden ? mkCard(oppIdx, 'song_tuong_thuy_chien') : c));
  sim.rngState = rng;
  return sim;
}
