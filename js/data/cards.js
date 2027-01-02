// Tổng hợp toàn bộ 228 lá bài Hào Kiệt Sử Việt (18 ARCHETYPE_POOLS + 15 UNIVERSAL_STAPLES + 4 DIVINE_CARDS)

import { LAM_SON_CARDS } from './archetypes/lam_son.js';
import { DONG_A_CARDS } from './archetypes/dong_a.js';
import { CO_LOA_CARDS } from './archetypes/co_loa.js';
import { BACH_DANG_CARDS } from './archetypes/bach_dang.js';
import { TRAN_HUNG_DAO_FLEET_CARDS } from './archetypes/tran_hung_dao_fleet.js';
import { TAY_SON_CARDS } from './archetypes/tay_son.js';
import { THANG_LONG_CARDS } from './archetypes/thang_long.js';
import { THANG_LONG_VAN_HIEN_CARDS } from './archetypes/thang_long_van_hien.js';
import { SON_NAM_MYTH_CARDS } from './archetypes/son_nam_myth.js';
import { VAN_LANG_AU_LAC_CARDS } from './archetypes/van_lang_au_lac.js';
import { DAI_VIET_RECON_CARDS } from './archetypes/dai_viet_recon.js';
import { CAN_VUONG_NGHIA_SI_CARDS } from './archetypes/can_vuong_nghia_si.js';
import { THAN_PHU_CARDS } from './archetypes/than_phu.js';
import { LONG_CO_CARDS } from './archetypes/long_co.js';
import { HAO_HAN_CARDS } from './archetypes/hao_han.js';
import { AM_TY_CARDS } from './archetypes/am_ty.js';
import { NGU_HANH_THAN_TUONG_CARDS } from './archetypes/ngu_hanh_than_tuong.js';
import { EXODIA_PIECE_IDS, NGU_LINH_THAN_TO_CARDS } from './archetypes/ngu_linh_than_to.js';
import { UNIVERSAL_STAPLES, STAPLES_BY_ID } from './staples.js';
import { DIVINE_CARDS, DIVINE_BY_ID, DIVINE_TRINITY_IDS } from './divine.js';
import { ALL_ELEMENTS, ARCHETYPE_IDS, ARCHETYPE_LABELS, DIVINE_ELEMENT, ELEMENT_LABELS, FIVE_ELEMENTS, STAPLE_ROLES, TRIBES, TRIBE_LABELS } from './taxonomy.js';

export {
  UNIVERSAL_STAPLES, STAPLES_BY_ID,
  DIVINE_CARDS, DIVINE_BY_ID, DIVINE_TRINITY_IDS, EXODIA_PIECE_IDS,
  FIVE_ELEMENTS, DIVINE_ELEMENT, ALL_ELEMENTS, ELEMENT_LABELS,
  TRIBES, TRIBE_LABELS, ARCHETYPE_IDS, ARCHETYPE_LABELS, STAPLE_ROLES
};

export const ARCHETYPE_POOLS = Object.freeze({
  lam_son: LAM_SON_CARDS,
  dong_a: DONG_A_CARDS,
  co_loa: CO_LOA_CARDS,
  bach_dang: BACH_DANG_CARDS,
  tay_son: TAY_SON_CARDS,
  thang_long: THANG_LONG_CARDS,
  son_nam_myth: SON_NAM_MYTH_CARDS,
  dai_viet_recon: DAI_VIET_RECON_CARDS,
  van_lang_au_lac: VAN_LANG_AU_LAC_CARDS,
  tran_hung_dao_fleet: TRAN_HUNG_DAO_FLEET_CARDS,
  can_vuong_nghia_si: CAN_VUONG_NGHIA_SI_CARDS,
  thang_long_van_hien: THANG_LONG_VAN_HIEN_CARDS,
  than_phu: THAN_PHU_CARDS,
  long_co: LONG_CO_CARDS,
  hao_han: HAO_HAN_CARDS,
  am_ty: AM_TY_CARDS,
  ngu_hanh_than_tuong: NGU_HANH_THAN_TUONG_CARDS,
  ngu_linh_than_to: NGU_LINH_THAN_TO_CARDS
});

export const ARCHETYPE_RELATED_CARDS = Object.freeze({
  ngu_hanh_than_tuong: ['dung_hop_hao_khi'],
  hao_han: ['dung_hop_hao_khi']
});

// 23 lá mới đợt mở rộng (1 Đa Dụng + 22 Archetype): không tự thêm vào bộ bài mẫu (PRESET_DECKS)
export const EXPANSION_23_IDS = Object.freeze(new Set([
  'cuong_phong_quet_trai',
  'loi_hac_co', 'gian_luoc_co_quan', 'co_quan_tinh_lang', 'hoan_hon_doat_xa', 'vong_lua_diet_vong', 'hai_ma_co_quan',
  'thiet_thuan_ho_ve', 'thien_kiem_phong_tran', 'song_ong_phan_chu', 'linh_cau_bat_hoai', 'bi_kip_than_chu', 'hac_phu_ky_si',
  'quang_duc_than_tuong', 'cuong_phong_than_tuong', 'da_tam_than_tuong', 'dao_phong_than_tuong',
  'kim_loi_than_tuong', 'da_dao_than_tuong', 'loi_thach_cu_than', 'hoi_khi_dung_hop', 'ky_tich_dung_hop',
  'loi_dao'
]));

const ARCHETYPE_CARDS = Object.values(ARCHETYPE_POOLS).flat();

export const CARDS = Object.freeze([
  ...ARCHETYPE_CARDS,
  ...UNIVERSAL_STAPLES,
  ...DIVINE_CARDS
]);

export const CARDS_BY_ID = Object.freeze(
  Object.fromEntries(CARDS.map((card) => [card.id, card]))
);

export const KIND_LABELS = Object.freeze({
  monster: 'Quái vật',
  spell: 'Phép',
  trap: 'Bẫy'
});

export const SUB_LABELS = Object.freeze({
  normal: 'Thường',
  effect: 'Hiệu ứng',
  flip: 'Lật',
  fusion: 'Dung hợp',
  ritual: 'Nghi lễ',
  field: 'Môi Trường',
  equip: 'Trang Bị',
  continuous: 'Liên Tục',
  quick: 'Tức Thời',
  counter: 'Phản Công'
});

export const PHASE_LABELS = Object.freeze({
  DP: 'Rút bài',
  SP: 'Chuẩn bị',
  M1: 'Chính 1',
  BP: 'Chiến đấu',
  M2: 'Chính 2',
  EP: 'Kết thúc'
});

export const TOKEN_DEFS = Object.freeze({
  token_trau_co_lau: {
    id: 'token_trau_co_lau', name: 'Trâu Cờ Lau (Ảo Ảnh)', kind: 'monster', sub: ['normal'],
    element: 'tho', tribe: ['nghia_quan'], archetype: 'hao_han', isToken: true,
    level: 1, atk: 0, def: 0, art: 'assets/cards/dan_trau_co_lau.jpg',
    text: 'Quái vật Ảo Ảnh (Token) sinh ra từ Đàn Trâu Cờ Lau. Tự biến mất khi rời sân.'
  },
  token_non_la: {
    id: 'token_non_la', name: 'Nón Lá Ảo Ảnh (Token)', kind: 'monster', sub: ['normal'],
    element: 'moc', tribe: ['uu_si'], archetype: 'than_phu', isToken: true,
    level: 1, atk: 0, def: 0, art: 'assets/cards/non_la_an_than.jpg',
    text: 'Quái vật Ảo Ảnh (Token) sinh ra từ Nón Lá Ẩn Thân. Tự hủy cuối lượt.'
  }
});

export const FUSION_SPELL_ID = 'dung_hop_hao_khi';
export const LEGACY_CARD_ID_MAP = Object.freeze({
  hoi_nghi_dien_hong: 'dung_hop_hao_khi'
});

export function resolveCardId(cardId) {
  return LEGACY_CARD_ID_MAP[cardId] || cardId;
}

export function getCardDef(cardId) {
  const id = resolveCardId(cardId);
  return CARDS_BY_ID[id] || TOKEN_DEFS[id] || null;
}

export function isExtraDeckCard(cardId) {
  const def = getCardDef(cardId);
  return Boolean(def && def.kind === 'monster' && (def.sub || []).includes('fusion'));
}

export function isDivineCard(cardId) {
  const def = typeof cardId === 'string' ? getCardDef(cardId) : cardId;
  return Boolean(def && (def.divine || def.element === 'than' || def.archetype === 'divine_independent'));
}

export function isStapleCard(cardId) {
  const def = typeof cardId === 'string' ? getCardDef(cardId) : cardId;
  return Boolean(def && (def.staple || def.archetype === 'universal'));
}

export function getCardTypeLabel(card) {
  if (!card) return '';
  const kindLabel = KIND_LABELS[card.kind] || card.kind;
  const subText = (card.sub || []).map((s) => SUB_LABELS[s] || s).join(' / ');
  return subText ? `${kindLabel} · ${subText}` : kindLabel;
}
