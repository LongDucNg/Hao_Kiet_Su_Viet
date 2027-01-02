// Bộ bài khởi đầu người chơi (Lam Sơn) & các bộ mẫu Deck Builder (không còn deck AI cố định) + kiểm tra hợp lệ

import { ARCHETYPE_IDS, EXPANSION_23_IDS, getCardDef, isDivineCard, isExtraDeckCard } from './cards.js';
import { DECK_LIMITS, buildDeck, getMaxCopiesForCard } from '../engine/deck_tools.js';
import { getCardName, tr } from '../i18n.js';

export { DECK_LIMITS, buildDeck, getMaxCopiesForCard };

function expand(pairs) {
  const list = [];
  for (const [id, count] of pairs) for (let i = 0; i < count; i++) list.push(id);
  return list;
}

// Bộ bài khởi đầu người chơi: Khởi Nghĩa Lam Sơn (40 Chính, 2 Phụ, 6 Dự bị)
export const STARTER_DECK = Object.freeze({
  id: 'lam_son',
  archetypeId: 'lam_son',
  name: 'Khởi Nghĩa Lam Sơn',
  nameEn: 'Lam Sơn Uprising',
  main: expand([
    ['tran_hung_dao', 1], ['le_thanh_tong', 1],
    ['le_loi', 2], ['hai_ba_trung', 1], ['nguyen_xi', 1],
    ['le_lai', 2], ['nguyen_trai', 2], ['nguyen_chich', 2],
    ['trieu_thi_trinh', 2], ['pham_ngu_lao', 2], ['tran_quoc_toan', 2],
    ['nghia_quan_lam_son', 3], ['hao_kiet_hoa_lu', 1], ['cam_quan_thang_long', 1],
    ['nu_tuong_me_linh', 1], ['su_gia_binh_ngo', 1], ['mat_tham_dai_viet', 1],
    ['rung_lam_son', 2], ['thuan_thien_kiem', 2], ['dung_hop_hao_khi', 2],
    ['tap_kich_dem', 2], ['hanh_quan_than_toc', 1], ['chieu_hien_dai_si', 1],
    ['hoi_sinh_hao_kiet', 1], ['binh_ngo_dai_cao', 1],
    ['phuc_kich_chi_lang', 1], ['thien_menh_chieu', 1]
  ]),
  extra: expand([['hao_khi_dong_a', 1], ['nhi_trung_xuat_tran', 1]]),
  side: expand([
    ['hoa_cong_pha_trai', 2], ['doat_luong_thao', 2],
    ['cam_tu_xuong_giang', 1], ['pha_tran_than_phao', 1]
  ])
});

// Bộ bài mẫu Hảo Hán Đỏ Đen · Nhánh Hắc Long Dạ Trạch (40 Chính, 7 Phụ hợp lệ, 6 Dự bị)
export const HAO_HAN_PRESET_DECK = Object.freeze({
  id: 'hao_han',
  archetypeId: 'hao_han',
  name: 'Hảo Hán Đỏ Đen',
  nameEn: 'Crimson Gamble Heroes',
  main: expand([
    // Quái vật (21 lá)
    ['hac_long_da_trach', 3], ['trung_rong_da_trach', 3], ['hac_thiet_long', 2],
    ['thiet_si_hac_long', 2], ['au_long_lua', 2], ['rong_con', 2],
    ['xich_diem_long', 2], ['hac_long_dien_anh', 1], ['hac_viem_long', 1],
    ['quy_loi_vuong', 1], ['thach_nhan_pha_tran', 1], ['ong_but_thoi_gian', 1],
    // Phép (13 lá)
    ['dung_hop_hao_khi', 3], ['hac_long_linh_thi', 2], ['long_vuong_hoi_trieu', 2],
    ['hong_ngoc_phu', 2], ['mot_doi_mot', 1], ['long_trao', 1], ['xuc_xac_may_man', 2],
    // Bẫy (6 lá)
    ['long_hon_troi_day', 2], ['hac_long_tro_lai', 1], ['xich_long_toa', 1],
    ['phong_an_than_luc', 1], ['xuc_xac_doat_menh', 1]
  ]),
  extra: expand([
    ['hac_long_sao_bang', 2], ['hac_long_kiem_khach', 2],
    ['quy_long_hac_cot', 2], ['thien_nien_long', 1]
  ]),
  side: expand([
    ['dan_trau_co_lau', 1], ['cuop_trai', 1], ['phong_an_than_luc', 1],
    ['long_trao', 1], ['tap_kich_dem', 1], ['pha_tran_than_phao', 1]
  ])
});

// Các bộ bài mẫu cho Deck Builder & đấu 2 người cùng máy (tự sinh từ 18 Archetype, không tự thêm 23 lá mới)
const builtPresets = { lam_son: STARTER_DECK, hao_han: HAO_HAN_PRESET_DECK };
for (const archId of ARCHETYPE_IDS) {
  if (archId === 'lam_son' || archId === 'hao_han') continue;
  const d = buildDeck({ archetypeId: archId, useStaples: true, stapleCount: 8, extraCount: archId === 'ngu_hanh_than_tuong' ? 5 : 4, includeDivine: false, excludeCardIds: EXPANSION_23_IDS });
  d.id = archId;
  builtPresets[archId] = Object.freeze(d);
}
export const PRESET_DECKS = Object.freeze(builtPresets);

export function validateDeck(deck) {
  const errors = [];
  const main = Array.isArray(deck?.main) ? deck.main : [];
  const extra = Array.isArray(deck?.extra) ? deck.extra : [];
  const side = Array.isArray(deck?.side) ? deck.side : [];

  if (main.length < DECK_LIMITS.mainMin || main.length > DECK_LIMITS.mainMax) {
    errors.push(tr(
      `Bộ bài Chính phải từ ${DECK_LIMITS.mainMin} đến ${DECK_LIMITS.mainMax} lá (hiện có ${main.length}).`,
      `Main Deck must be ${DECK_LIMITS.mainMin}–${DECK_LIMITS.mainMax} cards (currently ${main.length}).`
    ));
  }
  if (extra.length > DECK_LIMITS.extraMax) {
    errors.push(tr(
      `Bộ bài Phụ tối đa ${DECK_LIMITS.extraMax} lá (hiện có ${extra.length}).`,
      `Extra Deck can have at most ${DECK_LIMITS.extraMax} cards (currently ${extra.length}).`
    ));
  }
  if (side.length > DECK_LIMITS.sideMax) {
    errors.push(tr(
      `Bộ bài Dự bị tối đa ${DECK_LIMITS.sideMax} lá (hiện có ${side.length}).`,
      `Side Deck can have at most ${DECK_LIMITS.sideMax} cards (currently ${side.length}).`
    ));
  }

  const counts = {};
  const checkZone = (ids, zoneKey) => {
    for (const id of ids) {
      const def = getCardDef(id);
      if (!def) {
        errors.push(tr(`Không tồn tại mã lá bài "${id}".`, `Unknown card ID "${id}".`));
        continue;
      }
      const isExtra = isExtraDeckCard(id);
      if (zoneKey === 'main' && isExtra) {
        errors.push(tr(`Quái Dung hợp "${getCardName(def)}" không được đặt trong Bộ bài Chính.`, `Fusion monster "${getCardName(def)}" cannot be in the Main Deck.`));
      }
      if (zoneKey === 'extra' && !isExtra) {
        errors.push(tr(`"${getCardName(def)}" không phải quái Dung hợp nên không thể đặt vào Bộ bài Phụ.`, `"${getCardName(def)}" is not a Fusion monster and cannot be in the Extra Deck.`));
      }
      counts[id] = (counts[id] || 0) + 1;
      const limit = getMaxCopiesForCard(id);
      if (counts[id] === limit + 1) {
        errors.push(isDivineCard(id)
          ? tr(`Lá Thần Minh "${getCardName(def)}" chỉ được mang tối đa ${limit} bản trong bộ bài.`, `Divine card "${getCardName(def)}" is limited to ${limit} copy per deck.`)
          : tr(`Lá bài "${getCardName(def)}" vượt quá giới hạn ${limit} bản (tính cả Chính, Phụ và Dự bị).`, `"${getCardName(def)}" exceeds the ${limit}-copy limit across Main, Extra, and Side Decks.`));
      }
    }
  };

  checkZone(main, 'main');
  checkZone(extra, 'extra');
  checkZone(side, 'side');

  return { valid: errors.length === 0, errors };
}
