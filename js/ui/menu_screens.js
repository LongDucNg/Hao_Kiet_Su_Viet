// Màn hình Kho Bài (Card List theo ảnh 4) & Cài Đặt kim cương (Options theo ảnh 6) — Hào Kiệt Sử Việt

import { ARCHETYPE_IDS, ARCHETYPE_LABELS, ARCHETYPE_RELATED_CARDS, CARDS, ELEMENT_LABELS, TRIBE_LABELS, getCardDef } from '../data/cards.js';
import { getCardDisplay, getCardName, getLang, isEn, tr } from '../i18n.js';
import { escapeHtml, getCardFrameClass, renderCardDetail, renderMiniCardHtml } from './cardview.js';

const CARD_TABS = [
  ['all', 'Tất cả', 'All'],
  ['normal', 'Thường', 'Normal'],
  ['effect', 'Hiệu ứng', 'Effect'],
  ['fusion', 'Dung hợp', 'Fusion'],
  ['ritual', 'Nghi lễ', 'Ritual'],
  ['divine', 'Thần Minh', 'Divine'],
  ['spell', 'Phép', 'Spell'],
  ['trap', 'Bẫy', 'Trap']
];

const listState = { query: '', tab: 'all', archetype: 'all', sort: 'name', selectedId: CARDS[0]?.id || null };
const searchHaystackCache = new Map();

function getCardSearchHaystack(card) {
  const lang = getLang();
  const ck = `${card.id}:${lang}`;
  let s = searchHaystackCache.get(ck);
  if (s !== undefined) return s;
  const d = getCardDisplay(card);
  const trLbl = (card.tribe || []).map((t) => `${TRIBE_LABELS[t]?.vi || ''} ${TRIBE_LABELS[t]?.en || ''}`).join(' ');
  const elLbl = card.element && ELEMENT_LABELS[card.element] ? `${ELEMENT_LABELS[card.element].vi} ${ELEMENT_LABELS[card.element].en}` : '';
  const archLbl = card.archetype && ARCHETYPE_LABELS[card.archetype] ? `${ARCHETYPE_LABELS[card.archetype].vi} ${ARCHETYPE_LABELS[card.archetype].en}` : '';
  s = `${d.name || ''} ${d.text || ''} ${card.name || ''} ${trLbl} ${elLbl} ${archLbl}`.toLowerCase();
  searchHaystackCache.set(ck, s);
  return s;
}

function matchesTab(card, tab) {
  if (tab === 'all') return true;
  if (tab === 'divine') return Boolean(card.divine || card.element === 'than');
  if (tab === 'spell' || tab === 'trap') return card.kind === tab;
  if (card.kind !== 'monster') return false;
  const subs = card.sub || [];
  if (tab === 'fusion') return subs.includes('fusion');
  if (tab === 'ritual') return subs.includes('ritual');
  if (tab === 'effect') return subs.includes('effect') || subs.includes('flip');
  return !subs.includes('fusion') && !subs.includes('ritual') && !subs.includes('effect') && !subs.includes('flip');
}

function getFilteredCards(ownedCounts) {
  const q = listState.query.trim().toLowerCase();
  const arch = listState.archetype || 'all';
  const rel = ARCHETYPE_RELATED_CARDS[arch] || [];
  const arr = CARDS.filter((c) => matchesTab(c, listState.tab) && (arch === 'all' || c.archetype === arch || rel.includes(c.id)) && (!q || getCardSearchHaystack(c).includes(q)));
  arr.sort((a, b) => {
    if (listState.sort === 'atk') return (b.atk || -1) - (a.atk || -1) || getCardName(a).localeCompare(getCardName(b));
    if (listState.sort === 'def') return (b.def || -1) - (a.def || -1) || getCardName(a).localeCompare(getCardName(b));
    if (listState.sort === 'level') return (b.level || 0) - (a.level || 0) || getCardName(a).localeCompare(getCardName(b));
    if (listState.sort === 'owned') return (ownedCounts[b.id] || 0) - (ownedCounts[a.id] || 0) || getCardName(a).localeCompare(getCardName(b));
    return getCardName(a).localeCompare(getCardName(b));
  });
  return arr;
}

function buildCardGridHtml(list, owned, selectedId) {
  if (list.length === 0) return `<p class="muted cl-empty">${tr('Không tìm thấy lá bài phù hợp.', 'No matching cards found.')}</p>`;
  return list.map((c) => {
    const cnt = owned[c.id] || 0;
    return `<button type="button" class="cl-card-tile ${getCardFrameClass(c)}${c.id === selectedId ? ' selected' : ''}${cnt === 0 ? ' locked' : ''}" data-cl-id="${c.id}">
      <span class="cl-own-badge${cnt === 0 ? ' zero' : ''}">×${cnt}</span>
      ${renderMiniCardHtml(c, { showStats: true, showMeta: true })}
    </button>`;
  }).join('');
}

export function renderCardListView(host, state, handlers) {
  const owned = state.ownedCounts || {};
  const pct = state.totalCards ? ((state.unlockedCount / state.totalCards) * 100).toFixed(1) : '0.0';
  const tabsHtml = CARD_TABS.map(([id, vi, en]) =>
    `<button type="button" class="cl-tab${listState.tab === id ? ' active' : ''}" data-cl-tab="${id}">${tr(vi, en)}</button>`
  ).join('');
  const langKey = isEn() ? 'en' : 'vi';
  const archOpts = [
    ['all', tr('Mọi bộ chủ đề', 'All Archetypes')],
    ...ARCHETYPE_IDS.map((id) => [id, ARCHETYPE_LABELS[id]?.[langKey] || id]),
    ['universal', tr('Đa Dụng Hoàng Triều', 'Universal Staples')],
    ['divine_independent', tr('Tứ Bất Tử (Hệ Thần)', 'Four Immortals')]
  ].map(([v, l]) => `<option value="${v}"${listState.archetype === v ? ' selected' : ''}>${escapeHtml(l)}</option>`).join('');
  const sortOpts = [
    ['name', tr('Sắp xếp: Tên', 'Sort: Name')],
    ['atk', tr('Sắp xếp: CÔNG ↓', 'Sort: ATK ↓')],
    ['def', tr('Sắp xếp: THỦ ↓', 'Sort: DEF ↓')],
    ['level', tr('Sắp xếp: Cấp ↓', 'Sort: Level ↓')],
    ['owned', tr('Sắp xếp: Đã mở', 'Sort: Owned')]
  ].map(([v, l]) => `<option value="${v}"${listState.sort === v ? ' selected' : ''}>${l}</option>`).join('');

  host.innerHTML = `
    <div class="cl-shell imperial-panel">
      <div class="cl-header">
        <h2 class="cl-title">◆ ${tr('KHO BÀI SỬ VIỆT', 'CARD LIST')} ◆</h2>
        <span class="cl-progress">${state.unlockedCount} / ${state.totalCards} · ${pct}%</span>
      </div>
      <div class="cl-toolbar">
        <input type="search" id="cl-search" class="cl-search" placeholder="${tr('🔍 Tìm kiếm lá bài...', '🔍 Search cards...')}" value="${escapeHtml(listState.query)}">
        <div class="cl-tabs">${tabsHtml}</div>
        <select id="cl-archetype" class="cl-sort" aria-label="${tr('Lọc bộ chủ đề', 'Filter Archetype')}">${archOpts}</select>
        <select id="cl-sort" class="cl-sort" aria-label="${tr('Sắp xếp', 'Sort')}">${sortOpts}</select>
      </div>
      <div class="cl-body">
        <div class="cl-grid" id="cl-grid"></div>
        <aside class="cl-inspector">
          <div id="cl-card-preview"></div>
          <div class="cl-det-pills" id="cl-det-pills"></div>
        </aside>
      </div>
      <div class="cl-footer">
        <span class="muted small" id="cl-count-label"></span>
        <button type="button" class="hub-back-btn" data-hub="home">${tr('QUAY LẠI', 'BACK')}</button>
      </div>
    </div>`;

  const gridEl = host.querySelector('#cl-grid');
  const previewEl = host.querySelector('#cl-card-preview');
  const pillsEl = host.querySelector('#cl-det-pills');
  const countEl = host.querySelector('#cl-count-label');
  let searchTimer = null;

  const updateInspector = (cardId) => {
    const selDef = getCardDef(cardId) || CARDS[0];
    if (!selDef) return;
    listState.selectedId = selDef.id;
    renderCardDetail(previewEl, selDef, {});
    const selOwned = owned[selDef.id] || 0;
    if (pillsEl) {
      pillsEl.innerHTML = `<span class="cl-pill owned${selOwned === 0 ? ' zero' : ''}">${tr(`Sở hữu ×${selOwned}`, `${selOwned} owned`)}</span>`;
    }
  };

  const refreshGrid = () => {
    const list = getFilteredCards(owned);
    if (!list.some((c) => c.id === listState.selectedId)) listState.selectedId = list[0]?.id || CARDS[0]?.id;
    if (gridEl) {
      gridEl.innerHTML = buildCardGridHtml(list, owned, listState.selectedId);
      gridEl.scrollTop = 0;
    }
    if (countEl) countEl.textContent = tr(`${list.length} / ${CARDS.length} lá hiển thị`, `${list.length} / ${CARDS.length} cards`);
    updateInspector(listState.selectedId);
  };

  refreshGrid();

  // Chọn lá bài chỉ cập nhật đúng 2 nút .selected + khung Soi bài (không render lại 166 lá hay nhảy cuộn)
  gridEl?.addEventListener('click', (e) => {
    const tile = e.target?.closest?.('[data-cl-id]');
    if (!tile) return;
    const nextId = tile.dataset.clId;
    if (nextId === listState.selectedId) return;
    gridEl.querySelector('.cl-card-tile.selected')?.classList.remove('selected');
    tile.classList.add('selected');
    updateInspector(nextId);
  });

  host.querySelector('#cl-search')?.addEventListener('input', (e) => {
    listState.query = e.target.value;
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { searchTimer = null; refreshGrid(); }, 110);
  });
  host.querySelector('#cl-archetype')?.addEventListener('change', (e) => { listState.archetype = e.target.value; refreshGrid(); });
  host.querySelector('#cl-sort')?.addEventListener('change', (e) => { listState.sort = e.target.value; refreshGrid(); });
  host.querySelector('.cl-tabs')?.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('[data-cl-tab]');
    if (!btn || btn.dataset.clTab === listState.tab) return;
    listState.tab = btn.dataset.clTab;
    host.querySelector('.cl-tab.active')?.classList.remove('active');
    btn.classList.add('active');
    refreshGrid();
  });
  host.querySelector('[data-hub="home"]')?.addEventListener('click', () => {
    if (searchTimer) clearTimeout(searchTimer);
    handlers.onNavigate('home');
  });
}

function renderDiamondMeter(key, pctValue) {
  const filled = Math.round(Math.max(0, Math.min(100, pctValue)) / 10);
  const pips = Array.from({ length: 10 }, (_, i) =>
    `<button type="button" class="opt-pip${i < filled ? ' on' : ''}" data-opt-pip="${key}:${(i + 1) * 10}" aria-label="${(i + 1) * 10}%">◆</button>`
  ).join('');
  return `<div class="opt-ctrl"><button type="button" class="opt-arrow" data-opt-step="${key}:-10" aria-label="-">‹</button><div class="opt-pips">${pips}</div><span class="opt-num">${filled * 10}</span><button type="button" class="opt-arrow" data-opt-step="${key}:10" aria-label="+">›</button></div>`;
}

function renderArrowToggle(key, valueText, isAccent = true) {
  return `<div class="opt-ctrl"><button type="button" class="opt-arrow" data-opt-toggle="${key}" aria-label="Previous">‹</button><span class="opt-val${isAccent ? ' gold' : ''}">${escapeHtml(valueText)}</span><button type="button" class="opt-arrow" data-opt-toggle="${key}" aria-label="Next">›</button></div>`;
}

export function renderOptionsView(host, state, handlers) {
  const aud = state.audio || { muted: false, bgmEnabled: true, sfxEnabled: true, volume: 0.65, musicVolume: 1, sfxVolume: 1 };
  const musicPct = aud.bgmEnabled === false ? 0 : Math.round((aud.musicVolume ?? 1) * 100);
  const sfxPct = aud.sfxEnabled === false ? 0 : Math.round((aud.sfxVolume ?? 1) * 100);
  const isFull = typeof document !== 'undefined' && Boolean(document.fullscreenElement);

  host.innerHTML = `
    <div class="hub-subpanel hub-subpanel-narrow">
      <h2 class="hub-sub-title">◆ ${tr('CÀI ĐẶT HỆ THỐNG', 'OPTIONS')} ◆</h2>
      <div class="opt-shell imperial-panel">
      <div class="opt-section-label">${tr('ÂM THANH', 'AUDIO')}</div>
      <div class="opt-row"><span class="opt-name">${tr('NHẠC NỀN', 'MUSIC')}</span>${renderDiamondMeter('music', musicPct)}</div>
      <div class="opt-row"><span class="opt-name">${tr('HIỆU ỨNG', 'EFFECTS')}</span>${renderDiamondMeter('sfx', sfxPct)}</div>
      <div class="opt-row"><span class="opt-name">${tr('TẮT TIẾNG', 'MUTE')}</span>${renderArrowToggle('mute', aud.muted ? tr('BẬT', 'ON') : tr('TẮT', 'OFF'), aud.muted)}</div>

      <div class="opt-section-label">${tr('MÀN HÌNH & ĐẤU TRƯỜNG', 'SCREEN & DUEL')}</div>
      <div class="opt-row"><span class="opt-name">${tr('CHẾ ĐỘ HIỂN THỊ', 'SCREEN')}</span>${renderArrowToggle('fullscreen', isFull ? tr('TOÀN MÀN HÌNH', 'FULLSCREEN') : tr('CỬA SỔ', 'WINDOW'), true)}</div>
      <div class="opt-row"><span class="opt-name">${tr('CHUYỂN ĐỘNG', 'ANIMATIONS')}</span>${renderArrowToggle('motion', state.reduceMotion ? tr('NHANH GỌN', 'FAST') : tr('MƯỢT ĐẦY ĐỦ', 'SMOOTH'), !state.reduceMotion)}</div>

      <div class="opt-row"><span class="opt-name">${tr('BỎ QUA THOẠI ĐỐI THỦ', 'SKIP DUELIST TALK')}</span>${renderArrowToggle('talk', state.skipDuelistTalk ? tr('BẬT', 'ON') : tr('TẮT', 'OFF'), state.skipDuelistTalk)}</div>
      <div class="opt-row"><span class="opt-name">${tr('PHẢN ĐÒN MẶC ĐỊNH', 'DEFAULT CHAIN')}</span>${renderArrowToggle('chain', state.chainToggle === 'OFF' ? 'OFF' : 'ON', state.chainToggle !== 'OFF')}</div>
      <div class="opt-row"><span class="opt-name">${tr('NGÔN NGỮ', 'LANGUAGE')}</span>${renderArrowToggle('lang', getLang() === 'en' ? 'ENGLISH' : 'TIẾNG VIỆT', true)}</div>

      <div class="opt-account-bar">
        <span class="opt-account-title">◆ ${state.authUser && !state.authUser.isAnonymous ? escapeHtml(state.authUser.displayName) : tr('HỒ SƠ KỲ THỦ', 'ACCOUNT')} ◆</span>
        <span class="opt-account-badge">${state.stats.wins}W · ${state.stats.losses}L · ${state.unlockedCount}/${state.totalCards}</span>
        <button type="button" class="btn btn-gold deck-mini-btn" data-opt-auth="1">${state.authUser && !state.authUser.isAnonymous ? tr('Quản lý tài khoản', 'Manage Account') : tr('Đăng nhập / Đăng ký', 'Sign In / Register')}</button>
      </div>
      </div>
      <div class="hub-sub-foot opt-sub-foot">
        <a class="opt-test-link" href="tests/test.html">${tr('Bộ kiểm thử Engine', 'Engine Test Suite')}</a>
        <button type="button" class="hub-back-btn" data-hub="home">${tr('QUAY LẠI', 'BACK')}</button>
      </div>
    </div>`;

  const applyVol = (kind, nextPct) => {
    const clamped = Math.max(0, Math.min(100, nextPct));
    if (kind === 'music') handlers.onAudioChange?.({ musicVolume: clamped / 100, bgmEnabled: clamped > 0 });
    else handlers.onAudioChange?.({ sfxVolume: clamped / 100, sfxEnabled: clamped > 0 });
  };

  host.querySelectorAll('[data-opt-pip]').forEach((b) => b.addEventListener('click', () => {
    const [k, v] = b.dataset.optPip.split(':');
    applyVol(k, Number(v));
  }));
  host.querySelectorAll('[data-opt-step]').forEach((b) => b.addEventListener('click', () => {
    const [k, d] = b.dataset.optStep.split(':');
    const cur = k === 'music' ? musicPct : sfxPct;
    applyVol(k, cur + Number(d));
  }));
  host.querySelectorAll('[data-opt-toggle]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.optToggle;
    if (k === 'mute') handlers.onAudioChange?.({ muted: !aud.muted });
    else if (k === 'fullscreen') handlers.onToggleFullscreen?.();
    else if (k === 'motion') handlers.onPrefChange?.({ reduceMotion: !state.reduceMotion });
    else if (k === 'talk') handlers.onPrefChange?.({ skipDuelistTalk: !state.skipDuelistTalk });
    else if (k === 'chain') handlers.onPrefChange?.({ chainToggle: state.chainToggle === 'OFF' ? 'ON' : 'OFF' });
    else if (k === 'lang') handlers.onToggleLang?.();
  }));
  host.querySelector('[data-opt-auth]')?.addEventListener('click', () => handlers.onOpenAuth?.());
  host.querySelector('[data-hub="home"]')?.addEventListener('click', () => handlers.onNavigate('home'));
}
