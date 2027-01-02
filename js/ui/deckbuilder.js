// Giao diện Xếp Bộ Bài (Deck Builder) & Đổi Bài Dự Bị BO3 hiển thị thẻ bài đầy đủ — Hào Kiệt Sử Việt

import {
  ALL_ELEMENTS, ARCHETYPE_IDS, ARCHETYPE_LABELS, ARCHETYPE_POOLS,
  CARDS, DIVINE_CARDS, ELEMENT_LABELS, UNIVERSAL_STAPLES, getCardDef, isExtraDeckCard
} from '../data/cards.js';
import { DECK_LIMITS } from '../data/decks.js';
import { countCopiesInDeck, filterAndSortCards, summarizeDeck } from '../data/deck_tools.js';
import { getCardName, getLangToggleLabel, isEn, tr } from '../i18n.js';
import { escapeHtml, getCardFrameClass, renderCardDetail, renderMiniCardHtml } from './cardview.js';

const getKindOptions = () => [
  ['all', tr('Tất cả loại', 'All types')], ['monster', tr('Quái vật', 'Monster')],
  ['spell', tr('Phép', 'Spell')], ['trap', tr('Bẫy', 'Trap')]
];
const getSubOptions = () => [
  ['all', tr('Mọi phân loại', 'All subtypes')], ['normal', tr('Thường', 'Normal')],
  ['effect', tr('Hiệu ứng', 'Effect')], ['flip', tr('Lật', 'Flip')],
  ['fusion', tr('Dung hợp', 'Fusion')], ['ritual', tr('Nghi lễ', 'Ritual')],
  ['field', tr('Môi Trường', 'Field')], ['equip', tr('Trang Bị', 'Equip')],
  ['continuous', tr('Liên Tục', 'Continuous')], ['quick', tr('Tức Thời', 'Quick-Play')],
  ['counter', tr('Phản Công', 'Counter')]
];
const getElementOptions = () => {
  const lang = isEn() ? 'en' : 'vi';
  return [
    ['all', tr('Mọi Hệ (Ngũ Hành + Thần)', 'All Elements')],
    ...ALL_ELEMENTS.map((el) => [el, `${tr('Hệ', 'El.')} ${ELEMENT_LABELS[el]?.[lang] || el}`])
  ];
};
const getSortOptions = () => [
  ['name', tr('Sắp xếp: Tên A–Z', 'Sort: Name A–Z')], ['level', tr('Sắp xếp: Cấp cao', 'Sort: High Level')],
  ['atk', tr('Sắp xếp: CÔNG cao', 'Sort: High ATK')], ['def', tr('Sắp xếp: THỦ cao', 'Sort: High DEF')]
];

function buildPoolOptionsHtml(selectedPool) {
  const lang = isEn() ? 'en' : 'vi';
  const allOpt = `<option value="all"${selectedPool === 'all' ? ' selected' : ''}>${escapeHtml(tr(`Tất cả ${CARDS.length} lá (${ARCHETYPE_IDS.length} Archetype + Staples + Divine)`, `All ${CARDS.length} Cards (${ARCHETYPE_IDS.length} Archetypes + Staples + Divine)`))}</option>`;
  const archOpts = ARCHETYPE_IDS.map((id) => {
    const label = ARCHETYPE_LABELS[id]?.[lang] || id;
    const count = ARCHETYPE_POOLS[id]?.length || 0;
    return `<option value="${escapeHtml(id)}"${selectedPool === id ? ' selected' : ''}>${escapeHtml(`${label} (${count})`)}</option>`;
  }).join('');
  const hlCount = CARDS.filter((c) => c.series === 'hac_long').length;
  const specialOpts = [
    ['series:hac_long', `${tr('Nhóm Hắc Long [HL]', 'Black Dragon Series [HL]')} (${hlCount})`],
    ['universal', `UNIVERSAL_STAPLES · ${tr('Đa Dụng Hoàng Triều', 'Universal Staples')} (${UNIVERSAL_STAPLES.length})`],
    ['divine_independent', `DIVINE_CARDS · ${tr('Tứ Bất Tử (Hệ Thần)', 'Four Immortals (Divine)')} (${DIVINE_CARDS.length})`]
  ].map(([val, text]) => `<option value="${val}"${selectedPool === val ? ' selected' : ''}>${escapeHtml(text)}</option>`).join('');
  return `${allOpt}<optgroup label="${escapeHtml(tr(`${ARCHETYPE_IDS.length} Bộ Chủ Đề (Archetypes)`, `${ARCHETYPE_IDS.length} Archetypes`))}">${archOpts}</optgroup><optgroup label="${escapeHtml(tr('Kho Độc Lập (Staples & Divine)', 'Independent Pools'))}">${specialOpts}</optgroup>`;
}

const buildOptionsHtml = (pairs, current) => pairs.map(([v, l]) =>
  `<option value="${escapeHtml(v)}"${v === current ? ' selected' : ''}>${escapeHtml(l)}</option>`
).join('');

function renderVisualCardItem(def, { badge = '', badgeCls = '', selectedId = '', buttonsHtml = '' }) {
  if (!def) return '';
  const sel = def.id === selectedId ? ' selected' : '';
  const badgeHtml = badge ? `<span class="db-card-badge${badgeCls ? ` ${badgeCls}` : ''}">${escapeHtml(badge)}</span>` : '';
  return `
    <article class="db-visual-item">
      <button type="button" class="db-visual-card ${getCardFrameClass(def)}${sel}" data-inspect="${escapeHtml(def.id)}" data-art-id="${escapeHtml(def.id)}">
        ${badgeHtml}${renderMiniCardHtml(def, { showStats: true, showMeta: true })}
      </button>
      <div class="catalog-card-btns">${buttonsHtml}</div>
    </article>`;
}

function renderVisualZoneBlock(zoneKey, title, countText, groups, { isSideMode, selectedId, compact = false }) {
  const cardsHtml = groups.length === 0
    ? `<p class="muted small">${tr('Chưa có lá bài nào.', 'No cards in this zone yet.')}</p>`
    : `<div class="db-visual-grid${compact ? ' compact' : ''}">${groups.map(({ id, count, def }) => {
      if (!def) return '';
      const swapLabel = zoneKey === 'side' ? (isExtraDeckCard(id) ? tr('→ Phụ', '→ Extra') : tr('→ Chính', '→ Main')) : tr('→ Dự bị', '→ Side');
      const swapBtn = `<button type="button" class="btn ${zoneKey === 'side' ? 'btn-gold' : 'btn-bronze'} deck-mini-btn" data-swap="${zoneKey}" data-id="${escapeHtml(id)}">${swapLabel}</button>`;
      const removeBtn = !isSideMode ? `<button type="button" class="btn btn-danger deck-mini-btn" data-remove="${zoneKey}" data-id="${escapeHtml(id)}" aria-label="${tr('Bỏ', 'Remove')} ${escapeHtml(getCardName(def))}">−</button>` : '';
      return renderVisualCardItem(def, { badge: `×${count}`, selectedId, buttonsHtml: `${swapBtn}${removeBtn}` });
    }).join('')}</div>`;

  return `<div class="deck-zone-block"><div class="deck-zone-head"><span>${escapeHtml(title)}</span><span>${escapeHtml(countText)}</span></div>${cardsHtml}</div>`;
}

function renderCatalogHtml(filtered, ownedCounts, allCardsMode, selectedId) {
  if (filtered.length === 0) return `<p class="muted small">${tr('Không tìm thấy lá bài phù hợp bộ lọc.', 'No cards match your current filters.')}</p>`;
  return `<div class="db-visual-grid">${filtered.map((card) => {
    const extra = isExtraDeckCard(card.id);
    const addPrimary = extra
      ? `<button type="button" class="btn btn-gold deck-mini-btn" data-add="extra" data-id="${escapeHtml(card.id)}">${tr('+ Phụ', '+ Extra')}</button>`
      : `<button type="button" class="btn btn-gold deck-mini-btn" data-add="main" data-id="${escapeHtml(card.id)}">${tr('+ Chính', '+ Main')}</button>`;
    const addSide = `<button type="button" class="btn btn-bronze deck-mini-btn" data-add="side" data-id="${escapeHtml(card.id)}">${tr('+ Dự bị', '+ Side')}</button>`;
    const badge = !allCardsMode && ownedCounts ? `×${ownedCounts[card.id] || 0}` : '';
    return renderVisualCardItem(card, { badge, badgeCls: 'owned', selectedId, buttonsHtml: `${addPrimary}${addSide}` });
  }).join('')}</div>`;
}

export function renderDeckBuilder(container, ctx, handlers) {
  if (!container) return;
  const isSideMode = ctx.mode === 'side';
  const deck = ctx.deck;
  const allCardsMode = Boolean(ctx.allCardsMode);
  const ownedCounts = ctx.ownedCounts || null;
  const filters = ctx.filters || { query: '', kind: 'all', sub: 'all', archetype: 'all', element: 'all', sortBy: 'name' };
  const selectedPool = ctx.selectedPool || filters.archetype || 'all';
  const summary = summarizeDeck(deck);
  const extraErrors = [...summary.errors];
  if (isSideMode && ctx.baseCounts) {
    const bc = ctx.baseCounts;
    if (deck.main.length !== bc.main || deck.extra.length !== bc.extra || deck.side.length !== bc.side) {
      extraErrors.push(tr(
        `Đổi bài Dự bị phải giữ đúng sĩ số ban đầu: Chính ${bc.main} · Phụ ${bc.extra} · Dự bị ${bc.side}.`,
        `Side Deck swaps must keep original counts: Main ${bc.main} · Extra ${bc.extra} · Side ${bc.side}.`
      ));
    }
  }
  if (!isSideMode && !allCardsMode && ownedCounts) {
    const checked = new Set();
    for (const z of ['main', 'extra', 'side']) {
      for (const id of deck[z] || []) {
        if (checked.has(id)) continue;
        checked.add(id);
        if (countCopiesInDeck(deck, id) > (ownedCounts[id] || 0)) {
          const cardName = getCardName(getCardDef(id) || id);
          extraErrors.push(tr(`Bộ bài chứa lá "${cardName}" vượt quá số bản đã mở khóa.`, `Deck contains more copies of "${cardName}" than you own.`));
        }
      }
    }
  }
  const canSave = extraErrors.length === 0;
  const filtered = isSideMode ? [] : filterAndSortCards({ ...filters, ownedCounts: allCardsMode ? null : ownedCounts });
  const selectedDef = getCardDef(ctx.selectedCardId) || filtered[0] || getCardDef(deck.side[0] || deck.main[0]);
  const selectedId = selectedDef?.id || '';

  const presetOptions = buildPoolOptionsHtml(selectedPool);

  const statusHtml = canSave
    ? `<div class="deck-errors ok" role="status">${tr(`Bộ bài hợp lệ! Chính ${deck.main.length}/${DECK_LIMITS.mainMin}–${DECK_LIMITS.mainMax} · Phụ ${deck.extra.length}/${DECK_LIMITS.extraMax} · Dự bị ${deck.side.length}/${DECK_LIMITS.sideMax}.`, `Deck is legal! Main ${deck.main.length}/${DECK_LIMITS.mainMin}–${DECK_LIMITS.mainMax} · Extra ${deck.extra.length}/${DECK_LIMITS.extraMax} · Side ${deck.side.length}/${DECK_LIMITS.sideMax}.`)}</div>`
    : `<div class="deck-errors" role="alert"><strong>${tr('Bộ bài chưa hợp lệ:', 'Deck is invalid:')}</strong><ul>${extraErrors.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul></div>`;

  const actionErrorHtml = ctx.error ? `<div class="deck-errors" role="alert">${escapeHtml(ctx.error)}</div>` : '';
  const modeToggleBtn = !isSideMode && ownedCounts
    ? `<button type="button" class="btn ${allCardsMode ? 'btn-gold' : 'btn-bronze'}" data-db="toggle-mode">${allCardsMode ? tr(`Mở full ${CARDS.length} lá (1vs1 · 2vs2 · Online)`, `All ${CARDS.length} Cards (1v1 · 2v2 · Online)`) : tr('Kho đã sưu tầm', 'Collected Pool')}</button>`
    : '';
  const presetBar = isSideMode ? '' : `
    <div class="deck-toolbar-group">
      ${modeToggleBtn}
      <select id="db-preset-select" class="deck-select" aria-label="${tr(`Chọn ${ARCHETYPE_IDS.length} Archetype, UNIVERSAL_STAPLES hoặc DIVINE_CARDS`, `Select ${ARCHETYPE_IDS.length} Archetypes, UNIVERSAL_STAPLES, or DIVINE_CARDS`)}">${presetOptions}</select>
      <button type="button" class="btn btn-bronze" data-db="load-preset">${tr('Nạp bộ mẫu', 'Load Preset')}</button>
    </div>`;
  const filtersHtml = isSideMode ? '' : `
    <div class="deck-filters">
      <input type="search" id="db-search" class="deck-input full" placeholder="${tr('Tìm theo tên, hệ, tộc hoặc hiệu ứng...', 'Search by name, element, tribe, or effect...')}" value="${escapeHtml(filters.query)}" aria-label="${tr('Tìm kiếm lá bài', 'Search cards')}">
      <select id="db-kind" class="deck-input" aria-label="${tr('Lọc loại bài', 'Filter card type')}">${buildOptionsHtml(getKindOptions(), filters.kind)}</select>
      <select id="db-sub" class="deck-input" aria-label="${tr('Lọc phân loại', 'Filter subtype')}">${buildOptionsHtml(getSubOptions(), filters.sub)}</select>
      <select id="db-element" class="deck-input" aria-label="${tr('Lọc theo Hệ', 'Filter element')}">${buildOptionsHtml(getElementOptions(), filters.element || 'all')}</select>
      <select id="db-sort" class="deck-input" aria-label="${tr('Sắp xếp', 'Sort cards')}">${buildOptionsHtml(getSortOptions(), filters.sortBy)}</select>
    </div>`;

  const title = isSideMode ? tr('Đổi Bài Dự Bị (Giữa Ván BO3)', 'Side Deck Swap (Between BO3 Games)') : tr('Xếp Bộ Bài (Deck Builder)', 'Deck Builder');
  const matchInfoText = typeof ctx.matchInfo === 'function' ? ctx.matchInfo() : ctx.matchInfo;
  const subtitle = isSideMode
    ? (matchInfoText || tr('Đổi 1-đổi-1 giữa Bộ bài Chính/Phụ và Dự bị (giữ nguyên sĩ số từng vùng).', 'Swap 1-for-1 between Main/Extra Deck and Side Deck (keep each zone count unchanged).'))
    : (allCardsMode ? tr(`Đang chỉnh Bộ bài Online (dùng đủ ${CARDS.length} lá công bằng).`, `Editing Online Deck (all ${CARDS.length} cards unlocked fairly).`) : tr('Đang chỉnh Bộ bài Offline (dùng các lá đã mở khóa · tối đa 3 bản/lá · Thần Minh 1 bản).', 'Editing Offline Deck (unlocked cards only · max 3/card · 1/Divine).'));

  const middlePanelHtml = isSideMode
    ? `<section class="deck-panel imperial-panel" aria-label="${tr('Bộ bài Chính và Phụ', 'Main and Extra Deck')}">
        ${renderVisualZoneBlock('main', tr('Bộ bài Chính', 'Main Deck'), `${deck.main.length}/${ctx.baseCounts?.main ?? DECK_LIMITS.mainMin}`, summary.mainGroups, { isSideMode, selectedId })}
        <hr class="divider">
        ${renderVisualZoneBlock('extra', tr('Bộ bài Phụ', 'Extra Deck'), `${deck.extra.length}/${ctx.baseCounts?.extra ?? DECK_LIMITS.extraMax}`, summary.extraGroups, { isSideMode, selectedId, compact: true })}
      </section>`
    : `<section class="deck-panel imperial-panel" aria-label="${tr('Kho bài', 'Card pool')}">
        <div class="panel-head"><h2>${tr(`Kho bài (${filtered.length} lá)`, `Card Pool (${filtered.length})`)}</h2></div>
        ${filtersHtml}
        ${renderCatalogHtml(filtered, ownedCounts, allCardsMode, selectedId)}
      </section>`;

  const rightPanelHtml = isSideMode
    ? `<section class="deck-panel imperial-panel" aria-label="${tr('Bộ bài Dự bị', 'Side Deck')}">
        ${renderVisualZoneBlock('side', tr('Bộ bài Dự bị (Side Deck)', 'Side Deck'), `${deck.side.length}/${ctx.baseCounts?.side ?? DECK_LIMITS.sideMax}`, summary.sideGroups, { isSideMode, selectedId })}
        <p class="muted small">${tr('Bấm vào thẻ bài để xem chi tiết trên Cuộn Sắc bên trái; bấm "→ Dự bị" / "→ Chính" để hoán đổi 1-đổi-1.', 'Click any card to inspect on the Imperial Scroll; use "→ Side" / "→ Main" to swap 1-for-1.')}</p>
      </section>`
    : `<section class="deck-panel imperial-panel" aria-label="${tr('Cấu trúc bộ bài', 'Deck structure')}">
        ${renderVisualZoneBlock('main', tr('Bộ bài Chính', 'Main Deck'), `${deck.main.length}/${DECK_LIMITS.mainMin}–${DECK_LIMITS.mainMax}`, summary.mainGroups, { isSideMode, selectedId, compact: true })}
        <hr class="divider">
        ${renderVisualZoneBlock('extra', tr('Bộ bài Phụ', 'Extra Deck'), `${deck.extra.length}/${DECK_LIMITS.extraMax}`, summary.extraGroups, { isSideMode, selectedId, compact: true })}
        <hr class="divider">
        ${renderVisualZoneBlock('side', tr('Bộ bài Dự bị', 'Side Deck'), `${deck.side.length}/${DECK_LIMITS.sideMax}`, summary.sideGroups, { isSideMode, selectedId, compact: true })}
      </section>`;

  const prevScrolls = Array.from(container.querySelectorAll?.('.db-visual-grid') || []).map((g) => g.scrollTop || 0);
  container.innerHTML = `
    <div class="screen-shell deck-screen">
      <header class="deck-toolbar imperial-panel">
        <div class="deck-brand-head"><button type="button" class="hub-brand-btn" data-db="cancel" title="${tr('Về trang chủ', 'Return to Home')}"><span class="hub-title screen-brand-title">${tr('Hào Kiệt Sử Việt', 'Vietnamese Historical Heroes')}</span></button><div><h2>${escapeHtml(title)}</h2><p class="muted small">${escapeHtml(subtitle)}</p></div></div>
        ${presetBar}
        <div class="deck-toolbar-group">
          <button type="button" class="btn btn-gold" data-db="save"${canSave ? '' : ' disabled'}>${tr('Lưu & Quay lại', 'Save & Back')}</button>
          <button type="button" class="btn btn-bronze" data-db="cancel">${tr('Hủy', 'Cancel')}</button>
          <button type="button" class="btn btn-gold lang-toggle-btn" data-db="lang">${getLangToggleLabel()}</button>
        </div>
      </header>
      ${statusHtml}
      ${actionErrorHtml}
      <div class="deck-layout${isSideMode ? ' db-side-layout' : ''}">
        <aside class="detail-column" aria-label="${tr('Cuộn Sắc chi tiết lá bài', 'Card detail scroll')}">
          <div id="db-card-detail" class="scroll-viewer"></div>
        </aside>
        ${middlePanelHtml}
        ${rightPanelHtml}
      </div>
    </div>`;

  const scrollEl = container.querySelector('#db-card-detail');
  renderCardDetail(scrollEl, selectedDef, {});
  const nextGrids = Array.from(container.querySelectorAll?.('.db-visual-grid') || []);
  nextGrids.forEach((g, i) => { if (prevScrolls[i]) g.scrollTop = prevScrolls[i]; });

  let hoverRaf = 0, pendingHoverId = null, searchTimer = null;
  const screenRoot = container.querySelector('.deck-screen');
  screenRoot?.addEventListener('mouseover', (e) => {
    const btn = e.target?.closest?.('[data-inspect]');
    if (!btn) return;
    const id = btn.dataset.inspect;
    if (id === pendingHoverId) return;
    pendingHoverId = id;
    if (hoverRaf) return;
    const schedule = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
    hoverRaf = schedule(() => {
      hoverRaf = 0;
      const d = getCardDef(pendingHoverId);
      if (d) renderCardDetail(scrollEl, d, {});
    });
  });

  screenRoot?.addEventListener('click', (e) => {
    const dbBtn = e.target?.closest?.('[data-db]');
    if (dbBtn) {
      const act = dbBtn.dataset.db;
      if (act === 'save') handlers.onSave?.();
      else if (act === 'cancel') handlers.onCancel?.();
      else if (act === 'lang') handlers.onToggleLang?.();
      else if (act === 'toggle-mode') handlers.onToggleAllCards?.();
      else if (act === 'load-preset') { const s = container.querySelector('#db-preset-select'); if (s) handlers.onLoadPreset?.(s.value); }
      return;
    }
    const addBtn = e.target?.closest?.('[data-add]');
    if (addBtn) { handlers.onAdd?.(addBtn.dataset.id, addBtn.dataset.add); return; }
    const remBtn = e.target?.closest?.('[data-remove]');
    if (remBtn) { handlers.onRemove?.(remBtn.dataset.remove, remBtn.dataset.id); return; }
    const swBtn = e.target?.closest?.('[data-swap]');
    if (swBtn) { handlers.onSwap?.(swBtn.dataset.swap, swBtn.dataset.id); return; }
    const insBtn = e.target?.closest?.('[data-inspect]');
    if (insBtn) {
      const id = insBtn.dataset.inspect;
      container.querySelectorAll('.db-visual-card.selected').forEach((el) => el.classList.remove('selected'));
      insBtn.classList.add('selected');
      const d = getCardDef(id);
      if (d) renderCardDetail(scrollEl, d, {});
      handlers.onInspect?.(id);
    }
  });

  container.querySelector('#db-preset-select')?.addEventListener('change', (e) => handlers.onSelectPool?.(e.target.value));
  container.querySelector('#db-search')?.addEventListener('input', (e) => {
    const val = e.target.value;
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { searchTimer = null; handlers.onFilterChange?.({ query: val }); }, 110);
  });
  container.querySelector('#db-kind')?.addEventListener('change', (e) => handlers.onFilterChange?.({ kind: e.target.value }));
  container.querySelector('#db-sub')?.addEventListener('change', (e) => handlers.onFilterChange?.({ sub: e.target.value }));
  container.querySelector('#db-element')?.addEventListener('change', (e) => handlers.onFilterChange?.({ element: e.target.value }));
  container.querySelector('#db-sort')?.addEventListener('change', (e) => handlers.onFilterChange?.({ sortBy: e.target.value }));
}
