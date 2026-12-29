// Hệ thống phân loại Ngũ Hành, Hệ Thần độc lập, 16 Tộc & 16 Archetype — Hào Kiệt Sử Việt

export const FIVE_ELEMENTS = Object.freeze(['kim', 'moc', 'thuy', 'hoa', 'tho']);
export const DIVINE_ELEMENT = 'than';
export const ALL_ELEMENTS = Object.freeze([...FIVE_ELEMENTS, DIVINE_ELEMENT]);

export const ELEMENT_LABELS = Object.freeze({
  kim: { vi: 'Kim', en: 'Metal' },
  moc: { vi: 'Mộc', en: 'Wood' },
  thuy: { vi: 'Thủy', en: 'Water' },
  hoa: { vi: 'Hỏa', en: 'Fire' },
  tho: { vi: 'Thổ', en: 'Earth' },
  than: { vi: 'Thần', en: 'Divine' }
});

export const TRIBES = Object.freeze([
  'nghia_quan', 'uu_si', 'danh_tuong', 'van_vo', 've_binh',
  'ky_si', 'thuy_quan', 'xung_kich', 'phao_binh', 'quan_che',
  'cam_quan', 'than_thoai', 'mat_tham', 'su_gia', 'vuong_trieu',
  'than_minh'
]);

export const TRIBE_LABELS = Object.freeze({
  nghia_quan: { vi: 'Nghĩa Quân', en: 'Rebel' },
  uu_si: { vi: 'Ưu Sĩ', en: 'Strategist' },
  danh_tuong: { vi: 'Danh Tướng', en: 'General' },
  van_vo: { vi: 'Văn Võ', en: 'Scholar-Warrior' },
  ve_binh: { vi: 'Vệ Binh', en: 'Guardian' },
  ky_si: { vi: 'Kỵ Sĩ', en: 'Cavalry' },
  thuy_quan: { vi: 'Thủy Quân', en: 'Mariner' },
  xung_kich: { vi: 'Xung Kích', en: 'Vanguard' },
  phao_binh: { vi: 'Pháo Binh', en: 'Artillery' },
  quan_che: { vi: 'Quân Chế', en: 'Artificer' },
  cam_quan: { vi: 'Cấm Quân', en: 'Royal Guard' },
  than_thoai: { vi: 'Thần Thoại', en: 'Mythic' },
  mat_tham: { vi: 'Mật Thám', en: 'Scout' },
  su_gia: { vi: 'Sứ Giả', en: 'Envoy' },
  vuong_trieu: { vi: 'Vương Triều', en: 'Dynasty' },
  than_minh: { vi: 'Thần Minh', en: 'Divine Spirit' }
});

export const ARCHETYPE_IDS = Object.freeze([
  'lam_son', 'dong_a', 'co_loa', 'bach_dang', 'tay_son', 'thang_long',
  'son_nam_myth', 'dai_viet_recon', 'van_lang_au_lac',
  'tran_hung_dao_fleet', 'can_vuong_nghia_si', 'thang_long_van_hien',
  'than_phu', 'long_co', 'hao_han', 'am_ty', 'ngu_hanh_than_tuong', 'ngu_linh_than_to'
]);

export const ARCHETYPE_LABELS = Object.freeze({
  lam_son: { vi: 'Khởi Nghĩa Lam Sơn', en: 'Lam Sơn Uprising' },
  dong_a: { vi: 'Hào Khí Đông A', en: 'Đông A Heroic Spirit' },
  co_loa: { vi: 'Thành Cổ Loa', en: 'Cổ Loa Citadel' },
  bach_dang: { vi: 'Chiến Thắng Bạch Đằng', en: 'Bạch Đằng Victory' },
  tay_son: { vi: 'Đại Quân Tây Sơn', en: 'Tây Sơn Lightning Host' },
  thang_long: { vi: 'Hoàng Thành Thăng Long', en: 'Thăng Long Citadel' },
  son_nam_myth: { vi: 'Huyền Thoại Sơn Nam', en: 'Sơn Nam Mythology' },
  dai_viet_recon: { vi: 'Mật Thám Đại Việt', en: 'Đại Việt Recon' },
  van_lang_au_lac: { vi: 'Văn Lang · Âu Lạc', en: 'Văn Lang & Âu Lạc' },
  tran_hung_dao_fleet: { vi: 'Thủy Sư Đông Bộ Đầu', en: 'Trần Hưng Đạo Fleet' },
  can_vuong_nghia_si: { vi: 'Cần Vương Nghĩa Sĩ', en: 'Cần Vương Loyalists' },
  thang_long_van_hien: { vi: 'Thăng Long Văn Hiến', en: 'Thăng Long Scholars' },
  than_phu: { vi: 'Thần Phù Đại Việt', en: 'Đại Việt Arcane Talismans' },
  long_co: { vi: 'Bạch Long Cơ Quan', en: 'White Dragon Automata' },
  hao_han: { vi: 'Hảo Hán Đỏ Đen', en: 'Crimson Gamble Heroes' },
  am_ty: { vi: 'Âm Ty Địa Phủ', en: 'Underworld Tribunal' },
  ngu_hanh_than_tuong: { vi: 'Ngũ Hành Thần Tướng', en: 'Five Elements Heroes' },
  ngu_linh_than_to: { vi: 'Ngũ Linh Thần Tổ', en: 'Five Divine Ancestors' },
  universal: { vi: 'Đa Dụng Hoàng Triều', en: 'Universal Staple' },
  divine_independent: { vi: 'Hệ Thần Tứ Bất Tử', en: 'Four Immortals (Divine)' }
});

export const STAPLE_ROLES = Object.freeze(['removal', 'draw', 'negate', 'recovery', 'defense']);

export const isValidElement = (el) => ALL_ELEMENTS.includes(el);
export const isValidTribe = (trb) => TRIBES.includes(trb);
export const isValidArchetype = (id) => ARCHETYPE_IDS.includes(id) || id === 'universal' || id === 'divine_independent';
