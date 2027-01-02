// Màn hình Menu Hoàng Triều, Chọn đối thủ, Tung đồng xu, Banner đối thủ & Modal

import { getCardDef } from '../data/cards.js';
import { getOpponentLine } from '../data/lines.js';
import { getCardDisplay, getCardName, getCardTypeLabelL, getLangToggleLabel, getOpponentDisplay, tr } from '../i18n.js';
import { attachCardArt, createCardBackSvg, escapeHtml, getCardFrameClass, renderMiniCardHtml } from './cardview.js';
import { createStarOrbsHtml, formatCardTribeBracket } from './card_frame.js';
import { renderHubMenuScreen, updateHubAccountBtn } from './menu_hub.js';
export { updateHubAccountBtn };

export function createOpponentBadgeSvg(opponent, className = 'opp-badge') {
  const disp = getOpponentDisplay(opponent);
  const color = disp?.accent || '#8b1812';
  const glyph = escapeHtml(disp?.emblem || tr('TƯỚNG', 'LORD'));
  const rays = Array.from({ length: 12 }, (_, i) =>
    `<polygon points="32,4 34,13 30,13" fill="#f5d887" fill-opacity="0.72" transform="rotate(${i * 30} 32 32)" />`
  ).join('');
  return `<svg class="${className}" viewBox="0 0 64 64" role="img" aria-label="${tr('Huy hiệu', 'Emblem')} ${escapeHtml(disp?.name || tr('Đối thủ', 'Opponent'))}">
    <circle cx="32" cy="32" r="30" fill="${color}" stroke="#f5d887" stroke-width="2.4" /><g>${rays}</g>
    <circle cx="32" cy="32" r="19" fill="rgba(22,6,7,0.68)" stroke="#cfa144" stroke-width="1.6" />
    <text x="32" y="36" text-anchor="middle" fill="#f5d887" font-family="'Noto Serif', 'Palatino Linotype', Cambria, 'Times New Roman', serif" font-size="9.5" font-weight="700">${glyph}</text>
  </svg>`;
}

export function renderMenuScreen(container, state, handlers) {
  renderHubMenuScreen(container, state, handlers);
}

export function renderCoinScreen(container, coinState, handlers) {
  if (!container) return;
  const oppName = getOpponentDisplay(coinState.opponent)?.name || tr('Người chơi 2', 'Player 2');
  const animating = Boolean(coinState.animating);
  const flipped = coinState.result !== null && !animating;
  const isTail = coinState.result === 1;
  const playerWon = coinState.winner === 0;
  const spinCls = animating ? (isTail ? 'flipping-tail' : 'flipping-head') : (flipped && isTail ? 'landed-tail' : '');
  const discCls = ['coin-disc', spinCls].filter(Boolean).join(' ');
  const frontLabel = !flipped && !animating ? tr('ĐÔNG SƠN', 'DONG SON') : tr('MẶT LONG', 'DRAGON');
  const backLabel = tr('MẶT PHƯỢNG', 'PHOENIX');
  const resultLabel = isTail ? backLabel : tr('MẶT LONG', 'DRAGON');

  const statusText = animating
    ? tr('Đang tung đồng xu Hoàng Triều...', 'Flipping the Imperial Coin...')
    : !flipped
      ? tr(`Đối thủ: ${oppName}. Hãy nhấp đồng xu hoặc bấm nút để giành quyền chọn lượt đi!`, `Opponent: ${oppName}. Click the coin or button to decide who goes first!`)
      : playerWon
        ? tr(`Ra ${resultLabel} — Bạn thắng đồng xu! Hãy chọn đi trước hoặc đi sau.`, `${resultLabel} — You won the toss! Choose to go first or second.`)
        : tr(`Ra ${resultLabel} — ${oppName} thắng đồng xu và chọn đi ${coinState.oppStarts ? 'trước' : 'sau'}.`, `${resultLabel} — ${oppName} won the toss and chooses to go ${coinState.oppStarts ? 'first' : 'second'}.`);

  const actionsHtml = animating
    ? `<button type="button" class="btn btn-gold" disabled>${tr('Đang tung...', 'Flipping...')}</button>`
    : !flipped
      ? `<button type="button" class="btn btn-gold" data-coin="flip">${tr('Tung đồng xu', 'Flip Coin')}</button>`
      : playerWon
        ? `<button type="button" class="btn btn-gold" data-coin="first">${tr('Chọn đi trước', 'Go First')}</button><button type="button" class="btn btn-vermilion" data-coin="second">${tr('Chọn đi sau', 'Go Second')}</button>`
        : `<button type="button" class="btn btn-gold" data-coin="enter">${tr('Vào trận ngay', 'Enter Duel')}</button>`;

  const facesHtml = `<span class="coin-face front">${frontLabel}</span><span class="coin-face back">${backLabel}</span>`;
  const canFlipCoin = !flipped && !animating;
  const coinDiscHtml = canFlipCoin
    ? `<button type="button" class="${discCls} clickable" data-coin="flip" aria-label="${tr('Nhấp vào đồng xu để tung', 'Click the coin to flip')}" title="${tr('Nhấp vào đồng xu để tung', 'Click to flip coin')}">${facesHtml}</button>`
    : `<div class="${discCls}" aria-label="${tr('Đồng xu Hoàng Triều', 'Imperial Coin')}">${facesHtml}</div>`;

  container.innerHTML = `
    <div class="screen-shell coin-shell">
      <div class="screen-brand-bar"><button type="button" class="hub-brand-btn" data-coin="back" title="${tr('Về trang chủ', 'Return to Home')}"><span class="hub-title screen-brand-title">${tr('Hào Kiệt Sử Việt', 'Vietnamese Historical Heroes')}</span></button></div>
      <section class="coin-screen imperial-panel" aria-live="polite">
        <h2 class="hub-sub-title">◆ ${tr('TUNG ĐỒNG XU ĐỊNH LƯỢT', 'IMPERIAL COIN TOSS')} ◆</h2>
        <p class="muted">${escapeHtml(statusText)}</p>
        <div class="coin-stage">${coinDiscHtml}</div>
        <div class="coin-actions">${actionsHtml}<button type="button" class="btn btn-bronze" data-coin="back">${tr('Về Menu', 'Main Menu')}</button><button type="button" class="btn btn-gold lang-toggle-btn" data-coin="lang">${getLangToggleLabel()}</button></div>
      </section>
    </div>`;

  container.querySelectorAll('[data-coin="flip"]').forEach((btn) => btn.addEventListener('click', () => handlers.onFlip?.()));
  container.querySelector('[data-coin="first"]')?.addEventListener('click', () => handlers.onChooseStart?.(0));
  container.querySelector('[data-coin="second"]')?.addEventListener('click', () => handlers.onChooseStart?.(1));
  container.querySelector('[data-coin="enter"]')?.addEventListener('click', () => handlers.onEnterDuel?.());
  container.querySelectorAll('[data-coin="back"]').forEach((btn) => btn.addEventListener('click', () => handlers.onBackMenu?.()));
  container.querySelector('[data-coin="lang"]')?.addEventListener('click', () => handlers.onToggleLang?.());
}

export function renderOpponentBanner(container, opponent, lineText) {
  if (!container) return;
  if (!opponent) { container.classList.add('hidden'); container.innerHTML = ''; delete container.dataset.lastLine; return; }
  const disp = getOpponentDisplay(opponent);
  const text = lineText || getOpponentLine(opponent.id, 'intro');
  if (container.dataset.lastLine === text) return;
  container.dataset.lastLine = text;
  container.classList.remove('hidden');
  container.innerHTML = `${createOpponentBadgeSvg(opponent, 'opp-portrait')}
    <div class="opp-bubble"><span class="opp-bubble-name">${escapeHtml(disp.name)}:</span><span>"${escapeHtml(text)}"</span></div>`;
  clearTimeout(container._hideTimer);
  container._hideTimer = setTimeout(() => { container.classList.add('hidden'); }, 3800);
}

export function renderZoneModal(modalEl, title, cards, handlers = {}) {
  if (!modalEl) return;
  const tabs = Array.isArray(handlers.tabs) && handlers.tabs.length > 0 ? handlers.tabs : null;
  let activeTab = tabs ? (tabs.find((t) => t.id === handlers.activeTabId) || tabs[0]) : null;
  let currentUid = handlers.activeCardUid || null;

  const paint = () => {
    const list = Array.isArray(activeTab ? activeTab.cards : cards) ? (activeTab ? activeTab.cards : cards) : [];
    const curTitle = activeTab ? `${title} · ${activeTab.label}` : title;
    const visibleItems = list.map((c, idx) => ({ card: c, idx, def: !c?.hidden ? getCardDef(c.id) : null }));
    const hasOnlyHidden = list.length > 0 && visibleItems.every((x) => !x.def);
    const activeItem = (currentUid && visibleItems.find((x) => x.def && x.card?.uid === currentUid)) || visibleItems.find((x) => x.def) || null;
    const tabsHtml = tabs
      ? `<div class="zone-modal-tabs" role="tablist">${tabs.map((t) => `<button type="button" role="tab" aria-selected="${t.id === activeTab.id}" class="zone-tab-btn${t.id === activeTab.id ? ' active' : ''}${t.tone ? ` is-${escapeHtml(t.tone)}` : ''}" data-zone-tab="${escapeHtml(t.id)}"><span>${escapeHtml(t.label)}</span><span class="zone-tab-cnt">${t.count ?? t.cards?.length ?? 0}</span></button>`).join('')}</div>`
      : '';

    let bodyHtml = '';
    if (list.length === 0) {
      bodyHtml = `<p class="muted zone-empty-note">${tr('Hiện chưa có lá bài nào trong khu vực này.', 'There are no cards in this zone yet.')}</p>`;
    } else if (hasOnlyHidden) {
      const backs = list.map(() => `<div class="zone-card-hidden" aria-hidden="true">${createCardBackSvg('extra', 'zone-hidden-svg')}</div>`).join('');
      bodyHtml = `<p class="muted zone-secret-note">${tr('Bộ bài Phụ của đối thủ đang úp bí mật — chỉ hiển thị số lượng lá.', 'Opponent Extra Deck is face-down — only the card count is public.')}</p><div class="zone-card-grid">${backs}</div>`;
    } else {
      const tiles = visibleItems.map(({ card, def }) => {
        if (!def) return '';
        const badge = card._seatTag ? `<span class="zone-card-seat">${escapeHtml(card._seatTag)}</span>` : '';
        return `<button type="button" class="zone-card-tile ${getCardFrameClass(def)}" data-uid="${escapeHtml(card.uid)}" data-card-id="${escapeHtml(def.id)}">${badge}${renderMiniCardHtml(def, { showStats: true, showMeta: true })}</button>`;
      }).join('');
      bodyHtml = `<div class="zone-card-grid">${tiles}</div><div class="zone-preview-bar" id="zone-preview-bar"></div>`;
    }

    modalEl.classList.remove('hidden');
    modalEl.innerHTML = `
      <div class="modal-box imperial-panel zone-modal-box" role="dialog" aria-modal="true" aria-label="${escapeHtml(curTitle)}">
        <div class="modal-head"><h2>${escapeHtml(curTitle)} (${list.length})</h2><button type="button" class="btn btn-bronze" data-modal-close="1" aria-label="${tr('Đóng', 'Close')}">×</button></div>
        ${tabsHtml}${bodyHtml}
        <div class="modal-foot"><button type="button" class="btn btn-gold" data-modal-close="1">${tr('Đóng', 'Close')}</button></div>
      </div>`;

    const previewEl = modalEl.querySelector('#zone-preview-bar');
    const setPreview = (uid, def, seatTag = '') => {
      currentUid = uid;
      modalEl.querySelectorAll('.zone-card-tile.active').forEach((n) => n.classList.remove('active'));
      modalEl.querySelector(`.zone-card-tile[data-uid="${uid}"]`)?.classList.add('active');
      if (previewEl && def) {
        const v = getCardDisplay(def);
        const isMon = v.kind === 'monster';
        const stars = createStarOrbsHtml(v, { compact: true });
        const statLine = isMon ? `${formatCardTribeBracket(v)} · ATK/${v.atk} DEF/${v.def}` : formatCardTribeBracket(v);
        const ownerNote = seatTag ? `${seatTag} · ` : '';
        previewEl.innerHTML = `
          <div class="zone-prev-card ${getCardFrameClass(def)}">${renderMiniCardHtml(def, { showStats: true, showMeta: false })}</div>
          <div class="zone-prev-info">
            <div class="zone-prev-head"><strong>${escapeHtml(v.name)}</strong>${stars}</div>
            <span class="zone-prev-meta">${escapeHtml(ownerNote + statLine)}</span>
            <p class="zone-prev-text">${escapeHtml(v.text || tr('Chưa có mô tả hiệu ứng.', 'No effect description.'))}</p>
          </div>`;
        attachCardArt(previewEl.querySelector?.('.zone-prev-card .mini-card-art'), def);
      }
      if (uid) handlers.onInspect?.(uid);
    };

    modalEl.querySelectorAll('.zone-card-tile[data-card-id]').forEach((btn) => {
      const def = getCardDef(btn.dataset.cardId), item = visibleItems.find((x) => x.card?.uid === btn.dataset.uid);
      if (def) attachCardArt(btn.querySelector('.mini-card-art'), def);
      btn.addEventListener('mouseenter', () => setPreview(btn.dataset.uid, def, item?.card?._seatTag || ''));
      btn.addEventListener('click', () => setPreview(btn.dataset.uid, def, item?.card?._seatTag || ''));
    });
    if (activeItem) setPreview(activeItem.card.uid, activeItem.def, activeItem.card._seatTag || '');

    modalEl.querySelectorAll('[data-zone-tab]').forEach((tb) => tb.addEventListener('click', () => {
      const next = tabs?.find((t) => t.id === tb.dataset.zoneTab);
      if (!next || next.id === activeTab?.id) return;
      activeTab = next; currentUid = null; handlers.onTabChange?.(next.id); paint();
    }));

    const close = () => { modalEl.classList.add('hidden'); handlers.onClose?.(); };
    modalEl.onclick = (e) => { if (e.target === modalEl) close(); };
    modalEl.querySelectorAll('[data-modal-close]').forEach((b) => b.addEventListener('click', close));
  };
  paint();
}

export function renderInfoModal(modalEl, title, bodyHtml, onClose) {
  if (!modalEl) return;
  modalEl.classList.remove('hidden');
  modalEl.innerHTML = `
    <div class="modal-box imperial-panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="modal-head"><h2>${escapeHtml(title)}</h2><button type="button" class="btn btn-bronze" data-modal-close="1" aria-label="${tr('Đóng', 'Close')}">×</button></div>
      <div class="modal-body-text">${bodyHtml}</div>
      <div class="modal-foot"><button type="button" class="btn btn-gold" data-modal-close="1">${tr('Đã hiểu', 'Got it')}</button></div>
    </div>`;
  const close = () => { modalEl.classList.add('hidden'); onClose?.(); };
  modalEl.onclick = (e) => { if (e.target === modalEl) close(); };
  modalEl.querySelectorAll('[data-modal-close]').forEach((b) => b.addEventListener('click', close));
}
