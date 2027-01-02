// Trợ giúp lọc, sắp xếp và chỉnh sửa Bộ bài (tích hợp engine/deck_tools.js + song ngữ VI/EN)

import { ARCHETYPE_RELATED_CARDS, CARDS, getCardDef, isDivineCard, isExtraDeckCard, resolveCardId } from './cards.js';
import { ARCHETYPE_LABELS, ELEMENT_LABELS, TRIBE_LABELS } from './taxonomy.js';
import { DECK_LIMITS, validateDeck } from './decks.js';
import {
  buildDeck, cloneDeck, countCopiesInDeck, getMaxCopiesForCard,
  ownsDeckCopies, removeCardFromDeck, swapWithSideDeck as swapWithSideDeckPure
} from '../engine/deck_tools.js';
import { getCardName, getCardText, getLocale, tr } from '../i18n.js';

export { buildDeck, cloneDeck, countCopiesInDeck, getMaxCopiesForCard, ownsDeckCopies, removeCardFromDeck };

export function addCardToDeck(deck, cardId, targetZone = null, ownedCounts = null) {
  const def = getCardDef(cardId);
  if (!def) return { ok: false, error: tr('Không tìm thấy lá bài.', 'Card not found.'), deck };

  const zone = targetZone || (isExtraDeckCard(cardId) ? 'extra' : 'main');
  if (zone === 'main' && isExtraDeckCard(cardId)) {
    return { ok: false, error: tr('Quái Dung hợp phải đặt vào Bộ bài Phụ hoặc Dự bị.', 'Fusion monsters belong in the Extra or Side Deck.'), deck };
  }
  if (zone === 'extra' && !isExtraDeckCard(cardId)) {
    return { ok: false, error: tr('Chỉ quái Dung hợp mới được đặt vào Bộ bài Phụ.', 'Only Fusion monsters can go in the Extra Deck.'), deck };
  }

  const next = cloneDeck(deck);
  const currentTotal = countCopiesInDeck(next, cardId);
  const copyCap = getMaxCopiesForCard(cardId);
  const ownedLimit = ownedCounts ? (ownedCounts[cardId] || 0) : copyCap;
  const maxAllowed = Math.min(copyCap, ownedLimit);
  if (currentTotal >= maxAllowed) {
    const msg = isDivineCard(cardId) && ownedLimit >= 1
      ? tr(`Lá Thần Minh "${getCardName(def)}" tối đa 1 bản trong bộ bài.`, `Divine card "${getCardName(def)}" is limited to 1 copy per deck.`)
      : tr(`Đã đạt tối đa ${maxAllowed} bản của "${getCardName(def)}".`, `Maximum ${maxAllowed} copies of "${getCardName(def)}" reached.`);
    return { ok: false, error: msg, deck };
  }
  if (zone === 'main' && next.main.length >= DECK_LIMITS.mainMax) {
    return { ok: false, error: tr(`Bộ bài Chính tối đa ${DECK_LIMITS.mainMax} lá.`, `Main Deck max is ${DECK_LIMITS.mainMax} cards.`), deck };
  }
  if (zone === 'extra' && next.extra.length >= DECK_LIMITS.extraMax) {
    return { ok: false, error: tr(`Bộ bài Phụ tối đa ${DECK_LIMITS.extraMax} lá.`, `Extra Deck max is ${DECK_LIMITS.extraMax} cards.`), deck };
  }
  if (zone === 'side' && next.side.length >= DECK_LIMITS.sideMax) {
    return { ok: false, error: tr(`Bộ bài Dự bị tối đa ${DECK_LIMITS.sideMax} lá.`, `Side Deck max is ${DECK_LIMITS.sideMax} cards.`), deck };
  }

  next[zone].push(cardId);
  return { ok: true, error: null, deck: next };
}

export function swapWithSideDeck(deck, fromZone, cardId) {
  const res = swapWithSideDeckPure(deck, fromZone, cardId);
  if (res.ok) return { ok: true, error: null, deck: res.deck };
  if (res.code === 'MAX_COPIES') {
    const cap = getMaxCopiesForCard(cardId);
    return { ok: false, error: tr(`Vượt quá giới hạn ${cap} bản.`, `Exceeds the ${cap}-copy limit.`), deck };
  }
  if (res.code === 'ZONE_FULL') {
    return { ok: false, error: tr('Khu vực đích đã đầy sức chứa.', 'Target deck zone is full.'), deck };
  }
  return { ok: false, error: tr('Không thể đổi lá bài này.', 'Cannot swap this card.'), deck };
}

export function filterAndSortCards({
  query = '',
  kind = 'all',
  sub = 'all',
  archetype = 'all',
  element = 'all',
  sortBy = 'name',
  ownedCounts = null
} = {}) {
  const q = query.trim().toLowerCase();
  const list = CARDS.filter((card) => {
    if (ownedCounts && (ownedCounts[card.id] || 0) <= 0) return false;
    if (kind !== 'all' && card.kind !== kind) return false;
    if (sub !== 'all' && !(card.sub || []).includes(sub)) return false;
    if (archetype === 'series:hac_long') {
      if (card.series !== 'hac_long') return false;
    } else if (archetype !== 'all' && card.archetype !== archetype && !(ARCHETYPE_RELATED_CARDS[archetype] || []).includes(card.id)) return false;
    if (element !== 'all' && card.element !== element) return false;
    if (q) {
      const archLbl = ARCHETYPE_LABELS[card.archetype] ? `${ARCHETYPE_LABELS[card.archetype].vi} ${ARCHETYPE_LABELS[card.archetype].en}` : '';
      const elLbl = ELEMENT_LABELS[card.element] ? `${ELEMENT_LABELS[card.element].vi} ${ELEMENT_LABELS[card.element].en}` : '';
      const trLbl = (card.tribe || []).map((t) => `${TRIBE_LABELS[t]?.vi || ''} ${TRIBE_LABELS[t]?.en || ''}`).join(' ');
      const serLbl = card.series === 'hac_long' ? 'nhóm hắc long [hl] black dragon hac_long' : '';
      const hay = `${card.name} ${card.text || ''} ${getCardName(card)} ${getCardText(card)} ${archLbl} ${elLbl} ${trLbl} ${serLbl}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const loc = getLocale();
  const sorted = list.slice();
  sorted.sort((a, b) => {
    const na = getCardName(a), nb = getCardName(b);
    if (sortBy === 'atk') return (b.atk || -1) - (a.atk || -1) || na.localeCompare(nb, loc);
    if (sortBy === 'def') return (b.def || -1) - (a.def || -1) || na.localeCompare(nb, loc);
    if (sortBy === 'level') return (b.level || 0) - (a.level || 0) || (b.atk || 0) - (a.atk || 0);
    return na.localeCompare(nb, loc);
  });
  return sorted;
}

export function migrateDeckLegacyCards(deck) {
  const src = cloneDeck(deck);
  const next = { ...src, main: [], extra: [], side: [] };
  const counts = {};
  let replacedCount = 0;
  let droppedExcess = 0;
  for (const zone of ['main', 'extra', 'side']) {
    for (const rawId of src[zone] || []) {
      const id = resolveCardId(rawId);
      if (id !== rawId) replacedCount += 1;
      if (!getCardDef(id)) { droppedExcess += 1; continue; }
      const cap = getMaxCopiesForCard(id);
      if ((counts[id] || 0) >= cap) { droppedExcess += 1; continue; }
      counts[id] = (counts[id] || 0) + 1;
      next[zone].push(id);
    }
  }
  const shortCards = Math.max(0, DECK_LIMITS.mainMin - next.main.length);
  const notice = (replacedCount > 0 || droppedExcess > 0) && shortCards > 0
    ? tr(`Bộ bài đã cập nhật sang "Dung Hợp Hào Khí" (tối đa 3 bản) và hiện thiếu ${shortCards} lá để đủ 40 lá.`, `Deck migrated to "Heroic Spirit Fusion" (max 3 copies) and needs ${shortCards} more card(s) to reach 40.`)
    : null;
  return { deck: next, replacedCount, droppedExcess, shortCards, notice };
}

export function summarizeDeck(deck) {
  const check = validateDeck(deck);
  const groupZone = (arr) => {
    const map = new Map();
    for (const id of arr || []) map.set(id, (map.get(id) || 0) + 1);
    return [...map.entries()].map(([id, count]) => ({ id, count, def: getCardDef(id) }));
  };
  return {
    valid: check.valid,
    errors: check.errors,
    mainGroups: groupZone(deck?.main),
    extraGroups: groupZone(deck?.extra),
    sideGroups: groupZone(deck?.side)
  };
}
