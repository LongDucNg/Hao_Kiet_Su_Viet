// Cột HUD trái (Avatar/LP/Đồng hồ 90s+R), Thanh Phase dọc đổi màu theo lượt & Cột tiện ích phải

import { ARCHETYPE_LABELS } from '../data/cards.js';
import { PHASES, START_LP } from '../engine/state.js';
import { formatClockSeconds, getDisplayClockSeconds } from '../engine/clock.js';
import { getLangToggleLabel, getLocale, getOpponentDisplay, getPhaseLabel, isEn, tr } from '../i18n.js';
import { escapeHtml } from './cardview.js';
import { createOpponentBadgeSvg, renderOpponentBanner } from './menu.js';
import { playerName } from './log.js';

function createSelfAvatarSvg() {
  return `<svg class="hud-avatar" viewBox="0 0 64 64" role="img" aria-label="${tr('Huy hiệu của bạn', 'Your Crest')}">
    <circle cx="32" cy="32" r="30" fill="#7a1410" stroke="#f5d887" stroke-width="2.4" />
    <circle cx="32" cy="32" r="20" fill="#3a0808" stroke="#cfa144" stroke-width="1.6" />
    <text x="32" y="37" text-anchor="middle" fill="#f5d887" font-family="'Noto Serif', 'Palatino Linotype', Cambria, 'Times New Roman', serif" font-size="14" font-weight="800">${tr('SỬ', 'VN')}</text>
  </svg>`;
}

function renderHudCard(el, { seat, role, name, subtitle = '', avatarHtml, lp, isActive, isWinner, clockSlot, isClockRunning }) {
  if (!el) return;
  const pct = Math.max(0, Math.min(100, (lp / START_LP) * 100));
  const loc = getLocale();
  const tag = isWinner ? `<span class="turn-tag winner">${tr('Chiến thắng', 'Victory')}</span>`
    : isActive ? `<span class="turn-tag">${tr('Đang đi lượt', 'Active')}</span>`
    : `<span class="turn-tag waiting">${tr('Đang chờ', 'Waiting')}</span>`;
  const subHtml = subtitle ? `<div class="hud-arch-pill" title="${escapeHtml(subtitle)}">${escapeHtml(subtitle)}</div>` : '';
  const remSec = getDisplayClockSeconds(clockSlot);
  const turnText = formatClockSeconds(remSec);
  const warns = clockSlot?.slowPlayWarnings || 0;
  const lowClock = remSec <= 20 && isClockRunning;
  const warnTag = warns > 0 ? ` · ⚠${warns}` : '';
  const clkTitle = tr('Thời gian lượt (~3:00, combo tự nới tối đa 5:00 · Hết giờ lần 1: cảnh cáo & tự kết lượt, lần 2: xử thua · Trận 50:00 xét LP)', 'Turn Clock (~3:00, extends up to 5:00 on combos · 1st timeout: warning + auto-end, 2nd: game loss · 50:00 match LP tiebreak)');

  el.className = `player-card hud-player-card imperial-panel${isActive ? ' active' : ''}`;
  el.dataset.seat = String(seat);
  el.dataset.role = role;
  el.innerHTML = `
    <div class="hud-player-top">
      ${avatarHtml}
      <div class="hud-player-meta">
        <div class="player-head"><span class="player-name">${escapeHtml(name)}</span>${tag}</div>
        ${subHtml}
        <div class="hud-clock-row${lowClock ? ' low' : ''}" aria-label="${tr('Đồng hồ thi đấu', 'Duel clock')}">
          <span class="clock-pill main${isClockRunning ? ' running' : ''}${warns > 0 ? ' warned' : ''}" title="${escapeHtml(clkTitle)}">⏱ ${turnText}${warnTag}</span>
        </div>
      </div>
    </div>
    <div class="lp-row"><span class="lp-label">LP</span><span class="lp-value">${lp.toLocaleString(loc)}</span></div>
    <div class="lp-bar" role="progressbar" aria-valuenow="${lp}" aria-valuemin="0" aria-valuemax="${START_LP}">
      <div class="${pct <= 30 ? 'lp-fill low' : 'lp-fill'}" style="width:${pct}%"></div>
    </div>`;
}

export function renderLeftHud(ui, viewState, viewer, ctx = {}) {
  const oppIdx = 1 - viewer;
  const oppDisp = ctx.opponent ? getOpponentDisplay(ctx.opponent) : null;
  const oppName = oppDisp ? oppDisp.name : (ctx.oppName || playerName(oppIdx));
  const selfName = ctx.selfName || (ctx.opponent ? tr('Bạn', 'You') : playerName(viewer));
  const clockActor = viewState.pending?.player ?? viewState.active;

  const oppArchLbl = ctx.oppArchetypeId && ARCHETYPE_LABELS[ctx.oppArchetypeId]
    ? ARCHETYPE_LABELS[ctx.oppArchetypeId][isEn() ? 'en' : 'vi']
    : '';
  renderHudCard(ui.playerCards[oppIdx], {
    seat: oppIdx, role: 'opp',
    name: oppName,
    subtitle: oppArchLbl,
    avatarHtml: oppDisp ? createOpponentBadgeSvg(oppDisp, 'hud-avatar') : createOpponentBadgeSvg({ accent: '#5a1e24', emblem: 'ĐỊCH', name: oppName }, 'hud-avatar'),
    lp: viewState.players[oppIdx].lp,
    isActive: oppIdx === viewState.active && viewState.winner === null,
    isWinner: viewState.winner === oppIdx,
    clockSlot: ctx.clock?.players?.[oppIdx] || null,
    isClockRunning: viewState.winner === null && clockActor === oppIdx && Boolean(ctx.clockActive)
  });

  renderHudCard(ui.playerCards[viewer], {
    seat: viewer, role: 'self',
    name: selfName,
    avatarHtml: createSelfAvatarSvg(),
    lp: viewState.players[viewer].lp,
    isActive: viewer === viewState.active && viewState.winner === null,
    isWinner: viewState.winner === viewer,
    clockSlot: ctx.clock?.players?.[viewer] || null,
    isClockRunning: viewState.winner === null && clockActor === viewer && Boolean(ctx.clockActive)
  });
}

export function renderVerticalPhaseLadder(ui, viewState, legalActions, viewer, handlers = {}, opts = {}) {
  if (!ui.phaseTrack) return;
  const isMyTurn = typeof opts.isAllyTurn === 'boolean' ? opts.isAllyTurn : viewState.active === viewer;
  const ladder = ui.phaseTrack.closest('.phase-ladder');
  if (ladder) { ladder.classList.toggle('turn-self', isMyTurn); ladder.classList.toggle('turn-opp', !isMyTurn); }
  if (ui.turnInfo) {
    ui.turnInfo.textContent = opts.turnChipText || `${tr('Lượt', 'T')}${viewState.turn}`;
    ui.turnInfo.title = opts.turnChipTitle || `${tr('Lượt', 'Turn')} ${viewState.turn} · ${playerName(viewState.active)}`;
  }

  const phaseActionMap = new Map(
    (legalActions || []).filter((a) => a.type === 'CHANGE_PHASE').map((a) => [a.phase, a])
  );
  const endTurnAct = (legalActions || []).find((a) => a.type === 'END_TURN') || null;

  ui.phaseTrack.innerHTML = '';
  for (const phase of PHASES) {
    const li = document.createElement('li');
    const isCurrent = phase === viewState.phase;
    const act = phaseActionMap.get(phase) || (phase === 'EP' && isCurrent ? endTurnAct : null);
    li.className = `phase-step${isCurrent ? ' active' : ''}${act ? ' clickable' : ''}`;
    li.dataset.phase = phase;

    if (act) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'phase-step-btn';
      btn.innerHTML = `<span class="code">${phase}</span><span class="phase-name">${escapeHtml(getPhaseLabel(phase))}</span>`;
      btn.addEventListener('click', () => handlers.onAction?.(act));
      li.appendChild(btn);
    } else {
      li.innerHTML = `<span class="code">${phase}</span><span class="phase-name">${escapeHtml(getPhaseLabel(phase))}</span>`;
    }
    ui.phaseTrack.appendChild(li);
  }
}

export function collectDuelUiRefs() {
  const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
  return {
    cardCountPill: $('card-count-pill'), turnInfo: $('turn-info'), phaseTrack: $('phase-track'),
    playerCards: [$('player-0-card'), $('player-1-card')], statusBanner: $('status-banner'), promptPanel: $('prompt-panel'), promptStripDock: $('prompt-strip-dock'),
    oppHandRow: $('opp-hand-row'), oppDeckPile: $('opp-deck-pile'), oppExtraPile: $('opp-extra-pile'), oppGravePile: $('opp-grave-pile'),
    selfDeckPile: $('self-deck-pile'), selfExtraPile: $('self-extra-pile'), selfGravePile: $('self-grave-pile'),
    oppField: $('opp-field'), oppSpells: $('opp-spells'), oppMonsters: $('opp-monsters'), battleDivider: $('battle-divider'),
    selfMonsters: $('self-monsters'), selfField: $('self-field'), selfSpells: $('self-spells'),
    handHeading: $('hand-heading'), handSubtitle: $('hand-subtitle'), handCountBadge: $('hand-count-badge'), handGrid: $('hand-grid'),
    actionButtons: $('action-buttons'), eventLog: $('event-log'), logCount: $('log-count'), cardDetailScroll: $('card-detail-scroll'),
    deckSelect: $('deck-select'), btnNewGame: $('btn-new-game'), btnReplayDuel: $('btn-replay-duel'), btnTestDiscard: $('btn-test-discard'),
    btnBackMenu: $('btn-back-menu'), btnViewGrave: $('btn-view-grave'), btnViewOppGrave: $('btn-view-opp-grave'), btnViewExtra: $('btn-view-extra'),
    opponentBanner: $('opponent-banner'), zoneModal: $('zone-modal'), btnLangToggle: $('btn-lang-toggle'),
    btnAudioMute: $('btn-audio-mute'), audioVolume: $('audio-volume'),
    btnChainToggle: $('btn-chain-toggle'), btnChatToggle: $('btn-chat-toggle'), btnLogToggle: $('btn-log-toggle'),
    btnAnimSpeed: $('btn-anim-speed'), btnAnimSkip: $('btn-anim-skip'),
    btnSettings: $('btn-settings'), btnSurrender: $('btn-surrender'), btnCloseLog: $('btn-close-log'),
    btnMobileChat: $('btn-mobile-chat'), btnMobileSettings: $('btn-mobile-settings'), btnMobileBack: $('btn-mobile-back'),
    btnMobileRotateClose: $('btn-mobile-rotate-close'), mobileRotateText: $('mobile-rotate-text'),
    cardActionMenu: $('card-action-menu'), chatDrawer: $('chat-drawer'), logDrawer: $('log-drawer'), soloHistoryDock: $('solo-history-dock'),
    phaseBannerOverlay: $('phase-banner-overlay'), drawGlideOverlay: $('draw-glide-overlay'),
    cutinOverlay: $('cutin-overlay'), resultOverlay: $('result-overlay')
  };
}

export function updateClockDisplay(ui, clock, activeActor, running = true) {
  if (!ui?.playerCards || !clock?.players) return;
  const count = Math.min(ui.playerCards.length, clock.players.length);
  for (let i = 0; i < count; i++) {
    const card = ui.playerCards[i], slot = clock.players[i];
    if (!card || !slot) continue;
    const isRun = running && activeActor === i;
    const remSec = getDisplayClockSeconds(slot), warns = slot.slowPlayWarnings || 0;
    const row = card.querySelector('.hud-clock-row'), mainEl = card.querySelector('.clock-pill.main');
    if (mainEl) {
      mainEl.textContent = `⏱ ${formatClockSeconds(remSec)}${warns > 0 ? ` · ⚠${warns}` : ''}`;
      mainEl.classList.toggle('running', isRun);
      mainEl.classList.toggle('warned', warns > 0);
    }
    if (row) row.classList.toggle('low', isRun && remSec <= 20);
  }
}

export function renderRightUtilityRail(ui, { chainOn, unreadChat, chatOpen, logOpen, animSpeed = 1, animBusy = false }) {
  if (ui.btnAnimSpeed) {
    const spd = [1, 2, 4].includes(Number(animSpeed)) ? Number(animSpeed) : 1;
    ui.btnAnimSpeed.className = `rail-pill-btn${spd > 1 ? ' active' : ''}`;
    ui.btnAnimSpeed.textContent = `×${spd}`;
    ui.btnAnimSpeed.title = tr('Chuyển tốc độ hoạt ảnh (×1 / ×2 / ×4)', 'Cycle Animation Speed (×1 / ×2 / ×4)');
  }
  if (ui.btnAnimSkip) {
    ui.btnAnimSkip.className = `rail-pill-btn skip-btn${animBusy ? '' : ' hidden'}`;
    ui.btnAnimSkip.textContent = tr('Bỏ qua', 'Skip');
  }
  if (ui.btnChainToggle) {
    ui.btnChainToggle.className = `chain-orb-btn ${chainOn ? 'on' : 'off'}`;
    ui.btnChainToggle.setAttribute('aria-pressed', String(chainOn));
    ui.btnChainToggle.innerHTML = `<span class="chain-orb-title">${tr('PHẢN ĐÒN', 'CHAIN')}</span><strong class="chain-orb-state">${chainOn ? 'ON' : 'OFF'}</strong>`;
    ui.btnChainToggle.title = chainOn
      ? tr('Chain đang BẬT — sẽ hỏi khi có Phép/Bẫy phản đòn', 'Chain ON — prompts on response windows')
      : tr('Chain đang TẮT — tự bỏ qua hỏi phản đòn, vẫn giữ hiệu ứng tùy chọn của bạn', 'Chain OFF — auto-passes responses, keeps your optional triggers');
  }
  if (ui.btnChatToggle) {
    ui.btnChatToggle.classList.toggle('active', Boolean(chatOpen));
    ui.btnChatToggle.innerHTML = `<span aria-hidden="true">💬</span>${unreadChat > 0 ? `<span class="util-dot">${unreadChat}</span>` : ''}`;
    ui.btnChatToggle.title = tr('Trò chuyện trong trận', 'In-Match Chat');
    ui.btnChatToggle.setAttribute('aria-label', tr('Trò chuyện', 'Chat'));
  }
  if (ui.btnLogToggle) {
    ui.btnLogToggle.classList.toggle('active', Boolean(logOpen));
    ui.btnLogToggle.innerHTML = `<span aria-hidden="true">📜</span>`;
    ui.btnLogToggle.title = tr('Nhật ký sự kiện', 'Duel Event Log');
    ui.btnLogToggle.setAttribute('aria-label', tr('Nhật ký', 'Log'));
  }
  if (ui.btnSettings) {
    ui.btnSettings.innerHTML = `<span aria-hidden="true">⚙</span>`;
    ui.btnSettings.title = tr('Menu · Âm thanh · Ngôn ngữ · Đầu hàng', 'Menu · Audio · Language · Surrender');
    ui.btnSettings.setAttribute('aria-label', tr('Menu & Cài đặt', 'Menu & Settings'));
  }
  if (ui.btnLangToggle) ui.btnLangToggle.textContent = getLangToggleLabel();
  if (ui.btnMobileChat) {
    ui.btnMobileChat.classList.toggle('active', Boolean(chatOpen));
    ui.btnMobileChat.innerHTML = `<span aria-hidden="true">💬</span>${unreadChat > 0 ? `<span class="util-dot">${unreadChat}</span>` : ''}`;
  }
  if (ui.mobileRotateText) ui.mobileRotateText.textContent = tr('Xoay ngang để bàn đấu lớn hơn', 'Rotate for a bigger board');
}

export function renderDuelTopStatus(ui, { isOnline, isAi, skipTalk, onlineSession, onlineView, opponent, lineText, matchScoreText, totalCards }) {
  let label = tr(`${totalCards} lá`, `${totalCards} Cards`);
  if (isOnline) {
    renderOpponentBanner(ui.opponentBanner, null, '');
    const roomCode = onlineSession?.code || '';
    const isHost = (onlineSession?.role || (onlineView?.seat === 0 ? 'host' : 'guest')) === 'host';
    label = tr(`Online · ${roomCode} (${isHost ? 'Chủ' : 'Khách'})`, `Online · ${roomCode} (${isHost ? 'Host' : 'Guest'})`);
  } else if (isAi && opponent) {
    renderOpponentBanner(ui.opponentBanner, skipTalk ? null : opponent, lineText);
    label = matchScoreText || label;
  } else {
    renderOpponentBanner(ui.opponentBanner, null, '');
  }
  if (ui.cardCountPill) ui.cardCountPill.textContent = label;
  return label;
}

export function bindDuelGlobalEvents(ui, h) {
  ui.btnLangToggle?.addEventListener('click', h.onToggleLang);
  ui.btnBackMenu?.addEventListener('click', h.onBackMenu);
  ui.btnNewGame?.addEventListener('click', h.onNewGame);
  ui.btnReplayDuel?.addEventListener('click', h.onReplayDuel);
  ui.btnTestDiscard?.addEventListener('click', h.onTestDiscard);
  ui.btnViewGrave?.addEventListener('click', () => h.onOpenZone('grave'));
  ui.btnViewOppGrave?.addEventListener('click', () => h.onOpenZone('oppGrave'));
  ui.btnViewExtra?.addEventListener('click', () => h.onOpenZone('extra'));
  ui.btnChainToggle?.addEventListener('click', h.onToggleChain);
  ui.btnAnimSpeed?.addEventListener('click', h.onToggleAnimSpeed);
  ui.btnAnimSkip?.addEventListener('click', h.onSkipAnim);
  ui.btnChatToggle?.addEventListener('click', h.onToggleChat);
  ui.btnLogToggle?.addEventListener('click', h.onToggleLog);
  ui.btnCloseLog?.addEventListener('click', h.onCloseLog);
  ui.btnSettings?.addEventListener('click', h.onOpenSettings);
  ui.btnSurrender?.addEventListener('click', h.onOpenSurrender);
  ui.btnMobileChat?.addEventListener('click', h.onToggleChat);
  ui.btnMobileSettings?.addEventListener('click', h.onOpenSettings);
  ui.btnMobileBack?.addEventListener('click', h.onOpenSettings);
  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') h.onEscape?.();
    });
    document.addEventListener('click', (e) => {
      if (ui.cardActionMenu && !ui.cardActionMenu.contains(e.target) && !e.target.closest?.('.hk-card, .field-card')) {
        h.onOutsideClick?.();
      }
    });
  }
}

export function bindMobileArenaScaling(screenEl, ui, { stageW = 1260, stageH = 690 } = {}) {
  if (!screenEl || typeof window === 'undefined') return () => {};
  const sync = () => {
    const vw = window.innerWidth || 1280, vh = window.innerHeight || 720;
    const isMobile = vw <= 1024 || vh <= 560;
    screenEl.classList.toggle('is-mobile-stage', isMobile);
    if (!isMobile) {
      screenEl.classList.remove('is-portrait', 'is-landscape');
      screenEl.style?.removeProperty?.('--arena-scale');
      return;
    }
    const isPortrait = vh > vw;
    screenEl.classList.toggle('is-portrait', isPortrait);
    screenEl.classList.toggle('is-landscape', !isPortrait);
    const availH = isPortrait ? Math.max(220, vh - 126) : Math.max(220, vh - 8);
    const availW = isPortrait ? vw : Math.max(320, vw - 16);
    const scale = Math.min(availW / stageW, availH / stageH);
    screenEl.style?.setProperty?.('--arena-scale', scale.toFixed(4));
  };
  let rafId = 0;
  const scheduleSync = () => {
    if (rafId) return;
    const req = typeof window.requestAnimationFrame === 'function' ? window.requestAnimationFrame : (fn) => setTimeout(fn, 16);
    rafId = req(() => { rafId = 0; sync(); });
  };
  ui.btnMobileRotateClose?.addEventListener('click', () => screenEl.classList.add('rotate-dismissed'));
  window.addEventListener('resize', scheduleSync, { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(scheduleSync, 120), { passive: true });
  sync();
  return sync;
}
