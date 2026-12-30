// Hệ thống đa ngôn ngữ Việt ↔ Anh (i18n) — không phụ thuộc DOM ở tầng dữ liệu

import { KIND_LABELS, PHASE_LABELS, SUB_LABELS, getCardDef } from './data/cards.js';
import { CARDS_EN } from './data/cards_en.js';

export const SUPPORTED_LANGS = Object.freeze(['vi', 'en']);

let currentLang = 'vi';

export function getLang() { return currentLang; }
export function isEn() { return currentLang === 'en'; }
export function getLocale() { return currentLang === 'en' ? 'en-US' : 'vi-VN'; }

export function setLang(lang) {
  currentLang = lang === 'en' ? 'en' : 'vi';
  return currentLang;
}

export function toggleLang() {
  return setLang(currentLang === 'vi' ? 'en' : 'vi');
}

export function tr(viText, enText) {
  return currentLang === 'en' ? enText : viText;
}

export function getLangToggleLabel() {
  return currentLang === 'en' ? '🌐 VI' : '🌐 EN';
}

const KIND_LABELS_EN = Object.freeze({ monster: 'Monster', spell: 'Spell', trap: 'Trap' });
const SUB_LABELS_EN = Object.freeze({
  normal: 'Normal', effect: 'Effect', flip: 'Flip', fusion: 'Fusion', ritual: 'Ritual',
  field: 'Field', equip: 'Equip', continuous: 'Continuous', quick: 'Quick-Play', counter: 'Counter'
});
const PHASE_LABELS_EN = Object.freeze({
  DP: 'Draw', SP: 'Standby', M1: 'Main 1', BP: 'Battle', M2: 'Main 2', EP: 'End'
});
const BATTLE_STEP_EN = Object.freeze({
  START: 'Start Step', BATTLE: 'Battle Step', DAMAGE: 'Damage Step', END: 'End Step'
});
const REASON_LABELS_EN = Object.freeze({
  SURRENDER: 'Surrender', TIMEOUT: 'Slow-play penalty / Time expired', TIME_LIMIT_LP: 'Match time limit (50 min) — LP tiebreak', LP_ZERO: 'LP reached 0', DOUBLE_LP_ZERO: 'Both players reached 0 LP',
  DECK_OUT: 'Deck out', FIRST_TURN: 'No draw on Turn 1', HAND_LIMIT: 'Hand limit discard',
  DRAW_PHASE: 'Draw Phase', BATTLE: 'Battle', TRIBUTE: 'Tribute', DIRECT_ATTACK: 'Direct Attack',
  BATTLE_DAMAGE: 'Battle damage', PIERCING_DAMAGE: 'Piercing damage', DEFENSE_REFLECT: 'Defense recoil',
  DESTROYED: 'Destroyed', TARGET_LEFT_FIELD: 'Equipped monster left the field',
  EFFECT_DAMAGE: 'Effect damage', EFFECT_HEAL: 'Effect heal', COST: 'Activation cost',
  REPLACED: 'Replaced', RESOLVED: 'Resolved', NEGATED: 'Negated', SPECIAL_WIN: 'Special Victory', DIVINE_VICTORY: 'Four Immortals Divine Victory', EXODIA_VICTORY: 'Five Divine Ancestors Assembled', EXODIA_RETURN: 'Returned by Five Ancestors',
  DESTINY_BOARD: 'Destiny Board Complete (D-E-A-T-H)', DESTINY_BROKEN: 'Destiny Board Broken', EFFECT_PAY_LP: 'LP Paid', CONTACT_FUSION: 'Contact Fusion', SUMMON_COST: 'Summon Cost',
  REPLAY_CANCEL: 'Replay cancelled', EFFECT: 'Card effect', SKIPPED: 'Skipped',
  ATTACKER_LEFT: 'Attacker left the field', FLIP_SUMMON: 'Flip Summon', FUSION_MATERIAL: 'Fusion Material'
});

export function getCardName(cardOrId) {
  const id = typeof cardOrId === 'string' ? cardOrId : cardOrId?.id;
  if (!id) return tr('Lá bài ẩn', 'Hidden Card');
  if (currentLang === 'en' && CARDS_EN[id]) return CARDS_EN[id].name;
  return (typeof cardOrId === 'object' && cardOrId?.name) || getCardDef(id)?.name || tr('Lá bài ẩn', 'Hidden Card');
}

export function getCardText(cardOrId) {
  const id = typeof cardOrId === 'string' ? cardOrId : cardOrId?.id;
  if (!id) return '';
  if (currentLang === 'en' && CARDS_EN[id]) return CARDS_EN[id].text;
  return (typeof cardOrId === 'object' && cardOrId?.text) || getCardDef(id)?.text || '';
}

export function getCardDisplay(cardDef) {
  if (!cardDef) return null;
  if (currentLang !== 'en') return cardDef;
  const en = CARDS_EN[cardDef.id];
  return en ? { ...cardDef, name: en.name, text: en.text } : cardDef;
}

export function getCardTypeLabelL(card) {
  if (!card) return '';
  const kMap = currentLang === 'en' ? KIND_LABELS_EN : KIND_LABELS;
  const sMap = currentLang === 'en' ? SUB_LABELS_EN : SUB_LABELS;
  const kindLabel = kMap[card.kind] || card.kind;
  const subText = (card.sub || []).map((s) => sMap[s] || s).join(' / ');
  return subText ? `${kindLabel} · ${subText}` : kindLabel;
}

export function getPhaseLabel(phase) {
  return (currentLang === 'en' ? PHASE_LABELS_EN[phase] : PHASE_LABELS[phase]) || phase;
}

export function getBattleStepLabel(step, viMap) {
  return (currentLang === 'en' ? BATTLE_STEP_EN[step] : viMap?.[step]) || step;
}

export function getReasonLabel(reason, viMap) {
  if (!reason) return '';
  return (currentLang === 'en' ? REASON_LABELS_EN[reason] : viMap?.[reason]) || reason;
}

export function getDeckName(deck) {
  if (!deck) return tr('Khởi Nghĩa Lam Sơn', 'Lam Sơn Uprising');
  return currentLang === 'en' ? (deck.nameEn || deck.name || 'Custom Deck') : (deck.name || 'Bộ bài tùy chỉnh');
}

export function getOpponentDisplay(opp) {
  if (!opp) return null;
  if (currentLang !== 'en') return opp;
  return {
    ...opp,
    name: opp.nameEn || opp.name,
    title: opp.titleEn || opp.title,
    difficultyLabel: opp.difficultyLabelEn || opp.difficultyLabel,
    emblem: opp.emblemEn || opp.emblem,
    bio: opp.bioEn || opp.bio
  };
}

export function applyStaticDomLang() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = currentLang;
  document.title = tr('Hào Kiệt Sử Việt — Đấu Trường Hoàng Triều', 'Vietnamese Historical Heroes — Imperial Arena');

  const setTxt = (id, vi, en) => {
    const el = document.getElementById(id);
    if (el) el.textContent = tr(vi, en);
  };
  const setAria = (id, vi, en) => {
    const el = document.getElementById(id);
    if (el) el.setAttribute('aria-label', tr(vi, en));
  };
  setTxt('brand-seal', 'Sử', 'VN');
  setTxt('brand-title', 'Hào Kiệt Sử Việt', 'Vietnamese Historical Heroes');
  setTxt('brand-subtitle', 'Đấu trường sử thi · Triệu hồi hào kiệt · Giữ vững sơn hà', 'Epic Historical TCG · Summon Heroes · Defend the Realm');
  setTxt('btn-back-menu', 'Về Menu', 'Main Menu');
  setTxt('link-test-suite', 'Bộ kiểm thử', 'Test Suite');
  setTxt('field-heading', 'Sân Chiến Đấu', 'Battlefield');
  setTxt('actions-heading', 'Điều khiển lượt', 'Turn Controls');
  setTxt('actions-sub', 'Hợp lệ theo luật', 'Rule-Legal Actions');
  setTxt('btn-new-game', 'Ván mới', 'New Game');
  setTxt('btn-replay-duel', 'Chơi lại', 'Rematch');
  setTxt('btn-test-discard', 'Thử bỏ bài (9 lá)', 'Test Discard (9)');
  setTxt('btn-view-grave', 'Xem Mộ', 'My Graveyard');
  setTxt('btn-view-opp-grave', 'Mộ địch', 'Opp. Graveyard');
  setTxt('btn-view-extra', 'Bộ bài Phụ', 'Extra Deck');
  setTxt('log-heading', 'Nhật ký sự kiện', 'Duel Log');
  setTxt('footer-text',
    'Hào Kiệt Sử Việt · Mỹ thuật Hoàng Triều Đông Sơn · Thuần tiếng Việt · Dữ liệu tách biệt khỏi lõi luật.',
    'Vietnamese Historical Heroes · Đông Sơn Imperial Art · Bilingual VI/EN · Pure Engine Architecture.');

  setAria('btn-lang-toggle', 'Chuyển sang Tiếng Anh', 'Switch to Vietnamese');
  setAria('btn-audio-mute', 'Bật hoặc tắt âm thanh', 'Toggle audio mute');
  setAria('audio-volume', 'Âm lượng', 'Volume');
  setAria('deck-select', 'Chọn bộ bài mẫu cho Người chơi 1', 'Choose preset deck for Player 1');

  const langBtn = document.getElementById('btn-lang-toggle');
  if (langBtn) {
    langBtn.textContent = getLangToggleLabel();
    langBtn.title = tr('Chuyển sang Tiếng Anh', 'Switch to Vietnamese');
  }
}
