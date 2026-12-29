// Màn hình mở đầu & các nhánh menu chính kiểu Power of Chaos (Single · Online · Card List · Store · Options)

import { OPPONENTS } from '../data/opponents.js';
import { getOpponentLine } from '../data/lines.js';
import { getLangToggleLabel, getOpponentDisplay, tr } from '../i18n.js';
import { createCardBackSvg, escapeHtml } from './cardview.js';
import { renderCardListView, renderOptionsView } from './menu_screens.js';
import { SHOW_FX_PREVIEW, cleanupDivinePreview, renderDivinePreviewView } from './divine_preview.js';

export const ARENA_ITEMS = [
  { id: 'crimson', vi: 'Gấm Đỏ Đông Sơn', en: 'Đông Sơn Crimson', descVi: 'Thảm gấm đỏ son viền vàng kim cổ điển Hoàng Triều.', descEn: 'Classic imperial vermilion brocade with gold trim.', sw: 'linear-gradient(135deg,#7a1414,#2d0507)' },
  { id: 'bach_dang', vi: 'Bạch Đằng Giang', en: 'Bạch Đằng River', descVi: 'Sắc xanh ngọc sóng nước Bạch Đằng viền đồng cổ.', descEn: 'Deep jade naval waters framed in antique bronze.', sw: 'linear-gradient(135deg,#124a46,#071c1e)' },
  { id: 'thang_long', vi: 'Hoàng Thành Thăng Long', en: 'Thăng Long Citadel', descVi: 'Đá hắc diện cung đình ánh vàng rồng chầu.', descEn: 'Royal obsidian palace stone gilded in imperial gold.', sw: 'linear-gradient(135deg,#3a2c14,#140f08)' },
  { id: 'lam_son', vi: 'Lửa Trại Lam Sơn', en: 'Lam Sơn War Forge', descVi: 'Ánh lửa rừng núi Lam Sơn rực cháy khí thế khởi nghĩa.', descEn: 'Blazing crimson-amber war embers of Lam Sơn.', sw: 'linear-gradient(135deg,#7c240c,#260805)' }
];

export const SLEEVE_ITEMS = [
  { id: 'trong_dong', vi: 'Trống Đồng Đông Sơn', en: 'Đông Sơn Bronze Drum', descVi: 'Họa tiết mặt Trống Đồng Ngọc Lũ ánh vàng 24K trên nền đỏ son.', descEn: '24K gold Đông Sơn Sun Drum over crimson lacquer.' },
  { id: 'long_phung', vi: 'Long Phụng Hoàng Triều', en: 'Imperial Dragon & Phoenix', descVi: 'Gấm thêu Song Long – Phụng Hoàng & Hạc Tiên cung đình.', descEn: 'Royal crimson silk embroidered with Dragon, Phoenix & Cranes.' },
  { id: 'ngoc_bich', vi: 'Ngọc Bích Thủy Quân', en: 'Jade Naval Crest', descVi: 'Lụa ngọc bích thủy sư Bạch Đằng khắc Trống Đồng ánh ngọc.', descEn: 'Emerald naval silk embossed with the Đông Sơn Drum.' },
  { id: 'tu_kim', vi: 'Tử Kim Hoàng Gia', en: 'Royal Amethyst Gold', descVi: 'Sắc tím hoàng gia quý phái kết hợp Trống Đồng ánh kim.', descEn: 'Regal amethyst silk crowned with gilded bronze drum.' }
];

let currentHubView = 'home';
let soundPopupOpen = false;

export function resetHubView(view = 'home') { cleanupDivinePreview(); currentHubView = view; soundPopupOpen = false; }
export function getHubView() { return currentHubView; }

function createSpeakerSvg(audio) {
  const muted = Boolean(audio?.muted);
  const vol = Number.isFinite(Number(audio?.volume)) ? Number(audio.volume) : 0.65;
  const effVol = muted ? 0 : vol;
  const waves = effVol <= 0
    ? '<path d="M16 9 L21.5 15 M21.5 9 L16 15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />'
    : effVol <= 0.5
      ? '<path d="M16.2 8.8 C18.1 10.6 18.1 13.4 16.2 15.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />'
      : '<path d="M16.2 8.8 C18.1 10.6 18.1 13.4 16.2 15.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /><path d="M19.3 6.2 C22.4 9.3 22.4 14.7 19.3 17.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />';
  return `<svg class="hub-speaker-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9.2 H7.2 L12.5 4.8 V19.2 L7.2 14.8 H3.5 Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" />${waves}</svg>`;
}

function createOppBadge(opp, cls = 'opp-badge') {
  const disp = getOpponentDisplay(opp) || opp;
  const label = disp.emblem || 'TƯỚNG';
  return `<svg class="${cls}" viewBox="0 0 64 64" role="img" aria-label="${escapeHtml(disp.name)}"><circle cx="32" cy="32" r="30" fill="${opp.accent}" stroke="#f5d887" stroke-width="2.5" /><circle cx="32" cy="32" r="22" fill="none" stroke="#f5d887" stroke-width="1.2" stroke-dasharray="4 3" /><text x="32" y="37" text-anchor="middle" fill="#fff7e2" font-family="'Noto Serif', 'Palatino Linotype', Cambria, 'Times New Roman', serif" font-size="13" font-weight="800">${escapeHtml(label)}</text></svg>`;
}

function renderVerticalList(host, items, noAnim = false) {
  const html = items.map((it) => {
    const cls = ['hub-item', it.primary ? 'primary' : '', it.back ? 'back' : '', it.disabled ? 'disabled' : ''].filter(Boolean).join(' ');
    const badge = it.badge ? `<span class="hub-ready-pill">${escapeHtml(it.badge)}</span>` : '';
    const inner = it.primary
      ? `<span class="hub-dia">◆</span><span>${escapeHtml(it.label)}</span><span class="hub-dia">◆</span>${badge}`
      : `<span>${escapeHtml(it.label)}</span>${badge}`;
    return `<button type="button" class="${cls}" data-hub-act="${it.act}"${it.disabled ? ' disabled' : ''}>${inner}</button>`;
  }).join('');
  host.innerHTML = `<nav class="hub-menu-stack${noAnim ? ' no-anim' : ''}" aria-label="${tr('Danh mục chính', 'Main Navigation')}">${html}</nav>`;
}

function renderCpuSelector(host, state, handlers) {
  const byOpp = state.stats?.byOpponent || {};
  const cards = OPPONENTS.map((opp) => {
    const disp = getOpponentDisplay(opp);
    const rec = byOpp[opp.id] || { wins: 0, losses: 0 };
    return `<article class="opp-card imperial-panel ${opp.difficulty}">
      <div class="opp-card-head">${createOppBadge(opp)}<div class="opp-meta"><h3>${escapeHtml(disp.name)}</h3><span class="opp-diff ${opp.difficulty}">${escapeHtml(disp.difficultyLabel)}</span></div></div>
      <p class="opp-bio">${escapeHtml(disp.bio)}</p>
      <div class="muted small"><strong>${tr('Thành tích', 'Record')}:</strong> ${rec.wins} ${tr('Thắng', 'W')} · ${rec.losses} ${tr('Thua', 'L')}</div>
      <blockquote class="opp-quote">"${escapeHtml(getOpponentLine(opp.id, 'intro'))}"</blockquote>
      <button type="button" class="btn btn-vermilion" data-challenge="${opp.id}">${tr('Thách đấu (BO3)', 'Challenge (BO3)')}</button>
    </article>`;
  }).join('');
  host.innerHTML = `<div class="hub-subpanel"><h2 class="hub-sub-title">◆ ${tr('CHỌN ĐỐI THỦ MÁY (BO3)', 'SELECT CPU DUELIST (BO3)')} ◆</h2><div class="opponent-cards">${cards}</div><div class="hub-sub-foot"><button type="button" class="hub-back-btn" data-hub-act="nav:single">${tr('QUAY LẠI', 'BACK')}</button></div></div>`;
  host.querySelectorAll('[data-challenge]').forEach((b) => b.addEventListener('click', () => handlers.onChallenge?.(b.dataset.challenge)));
}

function renderHistoryView(host, state) {
  const byOpp = state.stats?.byOpponent || {};
  const rows = OPPONENTS.map((opp) => {
    const disp = getOpponentDisplay(opp);
    const r = byOpp[opp.id] || { wins: 0, losses: 0 };
    return `<div class="opt-row"><span class="opt-name">${escapeHtml(disp.name)} (${escapeHtml(disp.difficultyLabel)})</span><span class="opt-val gold">${r.wins}W · ${r.losses}L</span></div>`;
  }).join('');
  host.innerHTML = `
    <div class="hub-subpanel hub-subpanel-narrow">
      <h2 class="hub-sub-title">◆ ${tr('LỊCH SỬ & THÀNH TÍCH', 'DUEL HISTORY & RECORD')} ◆</h2>
      <div class="opt-shell imperial-panel">
        <div class="opt-row"><span class="opt-name">${tr('TỔNG TRẬN THẮNG / THUA', 'TOTAL WINS / LOSSES')}</span><span class="opt-val gold">${state.stats.wins}W · ${state.stats.losses}L</span></div>
        <div class="opt-row"><span class="opt-name">${tr('BỘ SƯU TẬP ĐÃ MỞ', 'CARDS UNLOCKED')}</span><span class="opt-val gold">${state.unlockedCount} / ${state.totalCards}</span></div>
        <div class="opt-section-label">${tr('ĐỐI ĐẦU DANH TƯỚNG', 'AGAINST GENERALS')}</div>
        ${rows}
      </div>
      <div class="hub-sub-foot"><button type="button" class="hub-back-btn" data-hub-act="nav:online">${tr('QUAY LẠI', 'BACK')}</button></div>
    </div>`;
}

function renderStoreShowcase(host, kind, state, handlers) {
  const isArena = kind === 'arenas';
  const items = isArena ? ARENA_ITEMS : SLEEVE_ITEMS;
  const activeId = isArena ? (state.arenaTheme || 'crimson') : (state.sleeveTheme || 'trong_dong');
  const tiles = items.map((it) => {
    const equipped = it.id === activeId;
    const preview = isArena
      ? `<div class="store-arena-prev" style="background:${it.sw}"><span class="store-arena-grid"></span></div>`
      : `<div class="store-sleeve-prev">${createCardBackSvg('self', 'store-sleeve-svg', it.id)}</div>`;
    return `<article class="store-tile imperial-panel${equipped ? ' equipped' : ''}">
      ${preview}
      <h3>${escapeHtml(tr(it.vi, it.en))}</h3>
      <p class="muted small">${escapeHtml(tr(it.descVi, it.descEn))}</p>
      <button type="button" class="btn ${equipped ? 'btn-gold' : 'btn-bronze'}" data-equip="${it.id}"${equipped ? ' disabled' : ''}>${equipped ? tr('✓ Đang trang bị', '✓ Equipped') : tr('Trang bị ngay', 'Equip')}</button>
    </article>`;
  }).join('');

  host.innerHTML = `
    <div class="hub-subpanel">
      <h2 class="hub-sub-title">◆ ${isArena ? tr('CỬA HÀNG · SÂN ĐẤU', 'STORE · ARENAS') : tr('CỬA HÀNG · LƯNG BÀI', 'STORE · SLEEVES')} ◆</h2>
      <div class="store-grid">${tiles}</div>
      <div class="hub-sub-foot"><button type="button" class="hub-back-btn" data-hub-act="nav:store">${tr('QUAY LẠI', 'BACK')}</button></div>
    </div>`;
  host.querySelectorAll('[data-equip]').forEach((b) => b.addEventListener('click', () => {
    handlers.onPrefChange?.(isArena ? { arenaTheme: b.dataset.equip } : { sleeveTheme: b.dataset.equip });
  }));
}

function createAccountBtnHtml(authUser) {
  const signedIn = Boolean(authUser && !authUser.isAnonymous);
  const label = signedIn ? (authUser.displayName || tr('Tài khoản', 'Account')).slice(0, 12) : tr('Đăng nhập', 'Sign In');
  const icon = signedIn && authUser.photoURL
    ? `<img class="hub-acc-avatar" src="${escapeHtml(authUser.photoURL)}" alt="" referrerpolicy="no-referrer">`
    : `<svg class="hub-acc-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6" fill="none" stroke="currentColor" stroke-width="2" /><path d="M5 19.5 C5.6 15.8 8.3 14 12 14 C15.7 14 18.4 15.8 19 19.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>`;
  const dot = signedIn ? '<span class="hub-acc-dot" aria-hidden="true"></span>' : '';
  return `<button type="button" class="hub-top-btn${signedIn ? ' active' : ''}" data-top="account" title="${signedIn ? escapeHtml(authUser.email || authUser.displayName) : tr('Đăng nhập / Đăng ký tài khoản', 'Sign In / Register')}">${dot}${icon}<small>${escapeHtml(label)}</small></button>`;
}

export function updateHubAccountBtn(container, authUser, onOpenAuth) {
  if (!container || currentHubView === 'options') return false;
  const slot = container.querySelector?.('#hub-acc-slot');
  if (!slot) return false;
  slot.innerHTML = createAccountBtnHtml(authUser);
  slot.querySelector?.('[data-top="account"]')?.addEventListener('click', () => { soundPopupOpen = false; onOpenAuth?.(); });
  return true;
}

export function renderHubMenuScreen(container, state, handlers) {
  if (!container) return;
  const aud = state.audio || { muted: false, volume: 0.65, musicVolume: 1, sfxVolume: 1 };
  const volPct = Math.round((aud.volume ?? 0.65) * 100);
  const musPct = Math.round((aud.bgmEnabled === false ? 0 : (aud.musicVolume ?? 1)) * 100);
  const sfxPct = Math.round((aud.sfxEnabled === false ? 0 : (aud.sfxVolume ?? 1)) * 100);
  const fullView = currentHubView === 'cardlist' || currentHubView === 'options' || currentHubView === 'cpu' || currentHubView === 'history' || currentHubView === 'divine-preview' || currentHubView.startsWith('store-');
  const sameView = container.dataset?.hubMounted === '1' && container.dataset?.hubView === currentHubView;

  const soundPopHtml = soundPopupOpen ? `
    <div class="hub-sound-popover" id="hub-sound-popover" role="dialog" aria-label="${tr('Điều chỉnh âm thanh', 'Sound controls')}">
      <div class="sound-pop-row"><span>${tr('Âm lượng', 'Volume')}</span><input type="range" id="pop-vol" class="sound-slider" min="0" max="100" value="${volPct}"><strong id="pop-vol-num">${volPct}%</strong></div>
      <div class="sound-pop-row"><span>${tr('Nhạc nền', 'Music')}</span><input type="range" id="pop-mus" class="sound-slider" min="0" max="100" value="${musPct}"><strong id="pop-mus-num">${musPct}%</strong></div>
      <div class="sound-pop-row"><span>${tr('Hiệu ứng', 'Effects')}</span><input type="range" id="pop-sfx" class="sound-slider" min="0" max="100" value="${sfxPct}"><strong id="pop-sfx-num">${sfxPct}%</strong></div>
      <button type="button" class="sound-mute-btn${aud.muted ? ' muted' : ''}" id="pop-mute-btn">${aud.muted ? tr('Bật tiếng', 'Unmute') : tr('Tắt tiếng', 'Mute')}</button>
    </div>` : '';

  if (container.dataset?.hubMounted !== '1') {
    container.innerHTML = `<div class="hub-stage"><div class="hub-bg-layer" aria-hidden="true"></div><header class="hub-topbar" id="hub-topbar"></header><main class="hub-center-area" id="hub-center-area"></main></div>`;
    if (container.dataset) container.dataset.hubMounted = '1';
  }
  if (container.dataset) container.dataset.hubView = currentHubView;

  const stage = container.querySelector('.hub-stage');
  const topbar = container.querySelector('#hub-topbar');
  const body = container.querySelector('#hub-center-area');
  if (!topbar || !body) return;
  stage?.classList?.toggle?.('dimmed', fullView);
  topbar.innerHTML = `
    <div class="hub-brand"><button type="button" class="hub-brand-btn" data-top="home" title="${tr('Về trang chủ', 'Return to Home')}"><h1 class="hub-title">${tr('Hào Kiệt Sử Việt', 'Vietnamese Historical Heroes')}</h1></button></div>
    <div class="hub-top-icons">
      <button type="button" class="hub-top-btn" data-top="guide" title="${tr('Hướng dẫn 6 bài', '6-Lesson Tutorial')}"><img class="hub-icon-img" src="./assets/icon_book.png" alt=""><small>${tr('Hướng dẫn', 'Guide')}</small></button>
      <button type="button" class="hub-top-btn" data-top="lang" title="${tr('Đổi ngôn ngữ', 'Toggle Language')}"><img class="hub-icon-img" src="./assets/icon_globe.png" alt=""><small>${getLangToggleLabel().replace(/^🌐\s*/, '')}</small></button>
      <div class="hub-sound-wrap">
        <button type="button" class="hub-top-btn${soundPopupOpen ? ' active' : ''}" id="hub-sound-btn" data-top="sound" title="${tr('Điều chỉnh âm thanh', 'Sound Settings')}"><span id="hub-speaker-slot">${createSpeakerSvg(aud)}</span><small>${tr('Âm thanh', 'Sound')}</small></button>
        ${soundPopHtml}
      </div>
      <span class="hub-acc-slot" id="hub-acc-slot">${createAccountBtnHtml(state.authUser)}</span>
    </div>`;

  const nav = (v) => { if (currentHubView === 'divine-preview' && v !== 'divine-preview') cleanupDivinePreview(); currentHubView = v; renderHubMenuScreen(container, state, handlers); };
  const extHandlers = { ...handlers, onNavigate: nav };

  if (currentHubView === 'home') {
    renderVerticalList(body, [
      { act: 'nav:single', label: tr('CHƠI ĐƠN', 'SINGLE PLAYER'), primary: true },
      { act: 'nav:online', label: tr('ĐẤU ONLINE', 'DUEL ONLINE'), primary: true },
      { act: 'nav:cardlist', label: tr('KHO BÀI', 'CARD LIST') },
      { act: 'nav:store', label: tr('CỬA HÀNG', 'STORE') },
      ...(SHOW_FX_PREVIEW ? [{ act: 'nav:divine-preview', label: tr('THỬ HIỆU ỨNG THẦN', 'DIVINE EFFECTS PREVIEW') }] : []),
      { act: 'nav:options', label: tr('CÀI ĐẶT', 'OPTIONS') }
    ], sameView);
  } else if (currentHubView === 'divine-preview') {
    renderDivinePreviewView(body, state, extHandlers);
  } else if (currentHubView === 'single') {
    renderVerticalList(body, [
      { act: 'nav:cpu', label: tr('ĐẤU VỚI MÁY', 'DUEL'), primary: true },
      { act: 'tag-offline', label: tr('ĐẤU 2VS2 (TAG DUEL)', '2v2 TAG DUEL') },
      { act: 'pvp', label: tr('ĐẤU 2 NGƯỜI CÙNG MÁY', 'LOCAL 2P DUEL') },
      { act: 'deck', label: tr('XẾP BỘ BÀI', 'DECK CONSTRUCTION') },
      ...(state.hasSavedDuel ? [{ act: 'continue', label: tr('TIẾP TỤC VÁN DỞ', 'RESUME DUEL'), badge: tr('ĐANG DỞ', 'SAVED') }] : []),
      { act: 'guide', label: tr('HƯỚNG DẪN (6 BÀI)', 'TUTORIAL (6 LESSONS)') },
      { act: 'nav:home', label: tr('QUAY LẠI', 'BACK'), back: true }
    ], sameView);
  } else if (currentHubView === 'cpu') {
    renderCpuSelector(body, state, extHandlers);
  } else if (currentHubView === 'online') {
    renderVerticalList(body, [
      { act: 'online', label: tr('ĐẤU NHANH · TẠO PHÒNG', 'QUICK MATCH'), primary: true },
      { act: 'tag-online', label: tr('2VS2 CO-OP & PVP 4 NGƯỜI', '2v2 CO-OP & 4P PVP') },
      { act: 'online-deck', label: tr('XẾP BỘ BÀI ONLINE', 'DECK CONSTRUCTION'), badge: tr('SẴN SÀNG', 'READY') },
      { act: 'online', label: tr('CHƠI CÙNG BẠN BÈ', 'PLAY A FRIEND') },
      { act: 'nav:history', label: tr('LỊCH SỬ & THÀNH TÍCH', 'HISTORY') },
      { act: 'nav:home', label: tr('QUAY LẠI', 'BACK'), back: true }
    ], sameView);
  } else if (currentHubView === 'history') {
    renderHistoryView(body, state);
  } else if (currentHubView === 'store') {
    renderVerticalList(body, [
      { act: 'nav:store-arenas', label: tr('SÂN ĐẤU', 'ARENAS'), primary: true },
      { act: 'nav:store-sleeves', label: tr('LƯNG BÀI', 'SLEEVES') },
      { act: 'nav:home', label: tr('QUAY LẠI', 'BACK'), back: true }
    ], sameView);
  } else if (currentHubView === 'store-arenas') {
    renderStoreShowcase(body, 'arenas', state, extHandlers);
  } else if (currentHubView === 'store-sleeves') {
    renderStoreShowcase(body, 'sleeves', state, extHandlers);
  } else if (currentHubView === 'cardlist') {
    renderCardListView(body, state, extHandlers);
  } else if (currentHubView === 'options') {
    renderOptionsView(body, state, extHandlers);
  }

  container.querySelector('[data-top="home"]')?.addEventListener('click', () => { soundPopupOpen = false; if (currentHubView !== 'home') nav('home'); });
  container.querySelector('[data-top="guide"]')?.addEventListener('click', () => { soundPopupOpen = false; handlers.onOpenGuide?.(); });
  container.querySelector('[data-top="lang"]')?.addEventListener('click', () => handlers.onToggleLang?.());
  container.querySelector('[data-top="account"]')?.addEventListener('click', () => { soundPopupOpen = false; handlers.onOpenAuth?.(); });
  container.querySelector('[data-top="sound"]')?.addEventListener('click', (e) => { e.stopPropagation(); soundPopupOpen = !soundPopupOpen; renderHubMenuScreen(container, state, handlers); });

  if (stage?._soundOutsideFn) {
    stage.removeEventListener?.('click', stage._soundOutsideFn);
    stage._soundOutsideFn = null;
  }
  const pop = topbar.querySelector('#hub-sound-popover');
  if (pop) {
    pop.addEventListener('click', (e) => e.stopPropagation());
    const liveAud = { ...aud };
    const syncSpeaker = () => {
      const slot = topbar.querySelector('#hub-speaker-slot');
      if (slot) slot.innerHTML = createSpeakerSvg(liveAud);
    };
    pop.querySelector('#pop-vol')?.addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      liveAud.volume = pct / 100;
      const lbl = pop.querySelector('#pop-vol-num'); if (lbl) lbl.textContent = `${pct}%`;
      syncSpeaker(); handlers.onAudioChange?.({ volume: liveAud.volume }, true);
    });
    pop.querySelector('#pop-mus')?.addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      liveAud.musicVolume = pct / 100; liveAud.bgmEnabled = pct > 0;
      const lbl = pop.querySelector('#pop-mus-num'); if (lbl) lbl.textContent = `${pct}%`;
      handlers.onAudioChange?.({ musicVolume: liveAud.musicVolume, bgmEnabled: liveAud.bgmEnabled }, true);
    });
    pop.querySelector('#pop-sfx')?.addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      liveAud.sfxVolume = pct / 100; liveAud.sfxEnabled = pct > 0;
      const lbl = pop.querySelector('#pop-sfx-num'); if (lbl) lbl.textContent = `${pct}%`;
      handlers.onAudioChange?.({ sfxVolume: liveAud.sfxVolume, sfxEnabled: liveAud.sfxEnabled }, true);
    });
    pop.querySelector('#pop-mute-btn')?.addEventListener('click', () => handlers.onAudioChange?.({ muted: !aud.muted }));
    if (stage) {
      stage._soundOutsideFn = () => { if (soundPopupOpen) { soundPopupOpen = false; renderHubMenuScreen(container, state, handlers); } };
      stage.addEventListener?.('click', stage._soundOutsideFn, { once: true });
    }
  }

  container.querySelectorAll('[data-hub-act]').forEach((b) => b.addEventListener('click', () => {
    const act = b.dataset.hubAct;
    if (act.startsWith('nav:')) nav(act.slice(4));
    else if (act === 'pvp') handlers.onLocalPvp?.();
    else if (act === 'deck') handlers.onOpenDeckBuilder?.(true);
    else if (act === 'online-deck') handlers.onOpenDeckBuilder?.(true);
    else if (act === 'continue') handlers.onContinue?.();
    else if (act === 'guide') handlers.onOpenGuide?.();
    else if (act === 'online') handlers.onOpenOnline?.();
    else if (act === 'tag-offline') handlers.onOpenTagDuel?.('offline');
    else if (act === 'tag-online') handlers.onOpenTagDuel?.('coop');
  }));
}
