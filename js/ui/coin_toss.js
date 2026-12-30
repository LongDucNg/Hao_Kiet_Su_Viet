// Hệ thống Tung Đồng Xu 3D tương tác (chọn Sấp/Ngửa) cho Ông Bụt Thời Gian — dùng chung 1vs1, 2vs2 & Online

import { getCardDef } from '../data/cards.js';
import { getCardName, tr } from '../i18n.js';
import { escapeHtml } from './cardview.js';
import { isDiceOverlayActive, stopActiveDiceUi, syncDicePendingOverlay } from './dice_roller.js';

export const COIN_FLIP_MS = 1200;
export const COIN_HOLD_MS = 1300;
export const COIN_AUTO_TIMEOUT_MS = 10000;

let coinAudioCtx = null;
function playCoinSound(kind, audioSettings) {
  if (typeof globalThis === 'undefined' || audioSettings?.muted || audioSettings?.sfxEnabled === false) return;
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctor) return;
  try {
    if (!coinAudioCtx) coinAudioCtx = new Ctor();
    if (coinAudioCtx.state === 'suspended') coinAudioCtx.resume().catch(() => {});
    const now = coinAudioCtx.currentTime;
    const vol = Math.max(0.02, Math.min(0.32, (audioSettings?.volume ?? 0.65) * (audioSettings?.sfxVolume ?? 1) * 0.25));
    const osc = coinAudioCtx.createOscillator(), gain = coinAudioCtx.createGain();
    osc.connect(gain); gain.connect(coinAudioCtx.destination);
    if (kind === 'spin') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(1760, now + 0.14);
      gain.gain.setValueAtTime(vol * 0.6, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now); osc.stop(now + 0.19);
    } else {
      const won = kind === 'win';
      osc.type = won ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(won ? 659.25 : 233.08, now);
      osc.frequency.exponentialRampToValueAtTime(won ? 1046.5 : 130.81, now + 0.26);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.start(now); osc.stop(now + 0.34);
    }
  } catch { /* bỏ qua nếu trình duyệt chặn audio */ }
}

function getCoinPortal(hostEl) {
  if (hostEl) return hostEl;
  if (typeof document === 'undefined' || !document.body) return null;
  let el = document.getElementById('hksv-coin-overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'hksv-coin-overlay';
    el.className = 'dice-screen-backdrop hidden';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    document.body.appendChild(el);
  }
  return el;
}

const sideText = (side) => (side === 'TAILS' ? tr('Sấp', 'Tails') : tr('Ngửa', 'Heads'));

function build3dCoinHtml() {
  return `<div class="coin-3d-scene">
    <div class="coin-3d-disc is-idle" id="coin-3d-disc">
      <div class="coin-3d-face coin-face-heads" aria-hidden="true">
        <span class="coin-face-ring"></span>
        <span class="coin-face-glyph">☀</span>
        <strong class="coin-face-label">${escapeHtml(tr('NGỬA', 'HEADS'))}</strong>
      </div>
      <div class="coin-3d-face coin-face-tails" aria-hidden="true">
        <span class="coin-face-ring"></span>
        <span class="coin-face-glyph">◈</span>
        <strong class="coin-face-label">${escapeHtml(tr('SẤP', 'TAILS'))}</strong>
      </div>
    </div>
    <div class="dice-3d-shadow" aria-hidden="true"></div>
  </div>`;
}

function buildCoinPanelShell({ cardId, rollerLabel, call, footerHtml }) {
  const def = cardId ? getCardDef(cardId) : null;
  const cardTitle = def ? getCardName(def) : tr('Ông Bụt Thời Gian', 'Time Sage');
  const pill = tr('TUNG ĐỒNG XU · SẤP / NGỬA', 'COIN TOSS · HEADS / TAILS');
  const whoLine = rollerLabel
    ? `<span class="dice-roller-who">${escapeHtml(rollerLabel)}${call ? ` · ${escapeHtml(tr(`Đoán ${sideText(call)}`, `Called ${sideText(call)}`))}` : ''}</span>`
    : '';
  return `<div class="dice-stage-panel imperial-panel coin-stage-panel">
    <div class="dice-stage-head"><span class="dice-kind-pill coin-pill">${escapeHtml(pill)}</span><h3 class="dice-card-title">${escapeHtml(cardTitle)}</h3>${whoLine}</div>
    ${build3dCoinHtml()}
    <div class="dice-result-slot" id="coin-result-slot" aria-live="polite"></div>
    <div class="dice-footer-slot" id="coin-footer-slot">${footerHtml || ''}</div>
  </div>`;
}

let activeRunToken = 0, activeAbortFn = null, pendingSig = '', pendingTimer = null, pendingPromptActive = false, flippingActive = false;
const clearPendingTimer = () => { if (pendingTimer !== null) { clearInterval(pendingTimer); pendingTimer = null; } };

export const isCoinOverlayActive = () => flippingActive || pendingPromptActive;
export const isChanceOverlayActive = () => isDiceOverlayActive() || isCoinOverlayActive();

export function stopActiveCoinUi() {
  activeRunToken += 1; clearPendingTimer(); pendingSig = ''; pendingPromptActive = false; flippingActive = false;
  if (activeAbortFn) { const fn = activeAbortFn; activeAbortFn = null; fn(); }
  if (typeof document !== 'undefined') {
    const portal = document.getElementById('hksv-coin-overlay');
    if (portal) { portal.classList.add('hidden'); portal.innerHTML = ''; }
  }
}

export function stopAllChanceUi() {
  stopActiveDiceUi();
  stopActiveCoinUi();
}

export function flipCoinOverlay({
  hostEl = null, cardId = 'ong_but_thoi_gian', rollerLabel = '', call = 'HEADS', result = 'HEADS', won = null,
  flipDurationMs = COIN_FLIP_MS, holdDurationMs = COIN_HOLD_MS, reducedMotion = false, audioSettings = null
} = {}) {
  const myToken = ++activeRunToken;
  clearPendingTimer(); pendingSig = ''; pendingPromptActive = false;
  if (activeAbortFn) { const prev = activeAbortFn; activeAbortFn = null; prev(); }

  const resSide = result === 'TAILS' ? 'TAILS' : 'HEADS';
  const callSide = call === 'TAILS' ? 'TAILS' : 'HEADS';
  const didWin = won === null ? (callSide === resSide) : Boolean(won);
  const portal = getCoinPortal(hostEl);
  if (!portal || typeof document === 'undefined') {
    return Promise.resolve({ call: callSide, result: resSide, won: didWin, cancelled: false });
  }

  flippingActive = true;
  const timers = new Set();
  const safeTimeout = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, Math.max(0, ms)); timers.add(id); return id; };
  const clearAll = () => { for (const id of timers) clearTimeout(id); timers.clear(); };
  const wait = (ms) => new Promise((res) => safeTimeout(res, ms));

  return new Promise((resolve) => {
    let settled = false;
    const finish = (payload) => {
      if (settled) return;
      settled = true; clearAll(); clearPendingTimer();
      if (myToken === activeRunToken) { flippingActive = false; activeAbortFn = null; portal.classList.add('hidden'); portal.innerHTML = ''; }
      resolve(payload);
    };
    activeAbortFn = () => finish({ call: callSide, result: resSide, won: didWin, cancelled: true });

    portal.innerHTML = buildCoinPanelShell({
      cardId, rollerLabel, call: callSide,
      footerHtml: `<span class="dice-rolling-note">${escapeHtml(tr('Đang tung đồng xu...', 'Flipping coin...'))}</span>`
    });
    portal.classList.remove('hidden');

    (async () => {
      const disc = portal.querySelector('#coin-3d-disc');
      const flipMs = reducedMotion ? Math.min(220, flipDurationMs) : Math.max(220, flipDurationMs);
      const holdMs = reducedMotion ? Math.min(260, holdDurationMs) : Math.max(260, holdDurationMs);
      const endRy = resSide === 'TAILS' ? '1620deg' : '1440deg';
      if (disc) {
        disc.classList.remove('is-idle', 'is-spinning', 'is-landed');
        disc.style.setProperty('--coin-flip-ms', `${flipMs}ms`);
        disc.style.setProperty('--coin-end-ry', endRy);
        disc.style.transform = `rotateY(${endRy})`;
        void disc.offsetWidth;
        disc.classList.add('is-spinning');
      }
      if (!reducedMotion) {
        playCoinSound('spin', audioSettings);
        safeTimeout(() => playCoinSound('spin', audioSettings), Math.round(flipMs * 0.42));
      }
      await wait(flipMs);
      if (settled || myToken !== activeRunToken) return;

      if (disc) { disc.classList.remove('is-spinning'); disc.classList.add('is-landed'); }
      playCoinSound(didWin ? 'win' : 'lose', audioSettings);

      const resSlot = portal.querySelector('#coin-result-slot');
      const outcomeText = didWin
        ? tr(`Ra ${sideText(resSide)} · Đoán Đúng! Phá hủy toàn bộ quái đối thủ!`, `${sideText(resSide)} · Correct! Destroy all enemy monsters!`)
        : tr(`Ra ${sideText(resSide)} · Đoán Sai! Quái phe mình bị hủy & nhận sát thương!`, `${sideText(resSide)} · Wrong! Your monsters are destroyed!`);
      if (resSlot) {
        resSlot.innerHTML = `<div class="dice-big-result ${didWin ? 'is-buff' : 'is-debuff'}"><strong class="dice-big-num coin-big-side">${escapeHtml(sideText(resSide).toUpperCase())}</strong><span class="dice-formula-line">${escapeHtml(outcomeText)}</span></div>`;
      }
      const footer = portal.querySelector('#coin-footer-slot');
      if (footer) footer.innerHTML = `<span class="dice-rolling-note landed">${escapeHtml(tr('Đang áp dụng kết quả lên sân...', 'Applying coin result...'))}</span>`;
      await wait(holdMs);
      finish({ call: callSide, result: resSide, won: didWin, cancelled: false });
    })();
  });
}

// Đồng bộ giao diện chọn Sấp/Ngửa (state.pending.type === 'CHOOSE_COIN') cho 1vs1, 2vs2 & Online
export function syncCoinPendingOverlay(viewState, viewer, { rollerLabel = '', canInteract = true, autoFlipMs = COIN_AUTO_TIMEOUT_MS, onChooseCoin = null } = {}) {
  const p = viewState?.pending;
  if (flippingActive) return;
  const portal = getCoinPortal(null);
  if (!portal || typeof document === 'undefined') return;
  if (!p || p.type !== 'CHOOSE_COIN' || viewState?.winner !== null) {
    if (pendingPromptActive) { clearPendingTimer(); pendingSig = ''; pendingPromptActive = false; portal.classList.add('hidden'); portal.innerHTML = ''; }
    return;
  }
  const isMyCall = !p.waiting && p.player === viewer && canInteract;
  const sig = `${p.player}:${p.cardUid || p.cardId}:${isMyCall ? 'act' : 'wait'}`;
  if (pendingPromptActive && pendingSig === sig) return;

  clearPendingTimer(); pendingSig = sig; pendingPromptActive = true;
  const secs = Math.ceil(autoFlipMs / 1000);
  const footerHtml = isMyCall
    ? `<div class="coin-btn-row">
         <button type="button" class="btn btn-gold coin-call-btn" data-coin-call="HEADS">${escapeHtml(tr('Đoán Ngửa', 'Call Heads'))}</button>
         <button type="button" class="btn btn-vermilion coin-call-btn" data-coin-call="TAILS">${escapeHtml(tr('Đoán Sấp', 'Call Tails'))}</button>
       </div>
       <div class="dice-auto-wrap"><div class="dice-auto-bar"><i class="dice-auto-fill" id="coin-auto-fill"></i></div><span class="dice-auto-text" id="coin-auto-text">${escapeHtml(tr(`Tự chọn sau ${secs}s`, `Auto-call in ${secs}s`))}</span></div>`
    : `<span class="dice-rolling-note">${escapeHtml(tr(`Đang chờ ${rollerLabel || 'đối thủ'} chọn Sấp hoặc Ngửa...`, `Waiting for ${rollerLabel || 'opponent'} to call Heads or Tails...`))}</span>
       <div class="dice-auto-wrap"><div class="dice-auto-bar"><i class="dice-auto-fill" id="coin-auto-fill"></i></div></div>`;

  portal.innerHTML = buildCoinPanelShell({ cardId: p.cardId, rollerLabel, call: null, footerHtml });
  portal.classList.remove('hidden');

  let sent = false;
  const fireCall = (call) => {
    if (sent || !pendingPromptActive || pendingSig !== sig) return;
    sent = true; clearPendingTimer();
    portal.querySelectorAll('.coin-call-btn').forEach((b) => { b.disabled = true; });
    onChooseCoin?.(call);
  };
  if (isMyCall) {
    portal.querySelectorAll('.coin-call-btn').forEach((btn) => {
      btn.addEventListener('click', () => fireCall(btn.dataset.coinCall === 'TAILS' ? 'TAILS' : 'HEADS'));
    });
  }

  const startTs = Date.now(), fillEl = portal.querySelector('#coin-auto-fill'), txtEl = portal.querySelector('#coin-auto-text');
  pendingTimer = setInterval(() => {
    if (!pendingPromptActive || pendingSig !== sig) { clearPendingTimer(); return; }
    const left = Math.max(0, autoFlipMs - (Date.now() - startTs));
    if (fillEl) fillEl.style.width = `${(left / autoFlipMs) * 100}%`;
    if (txtEl) txtEl.textContent = tr(`Tự chọn sau ${Math.ceil(left / 1000)}s`, `Auto-call in ${Math.ceil(left / 1000)}s`);
    if (left <= 0) { clearPendingTimer(); if (isMyCall) fireCall('HEADS'); }
  }, 120);
}

// Đồng bộ cả Xúc Xắc & Đồng Xu chỉ trong một lời gọi duy nhất cho 1vs1 / 2vs2
export function syncChancePendingOverlays(viewState, viewer, { rollerLabel = '', canInteract = true, onTriggerRoll = null, onChooseCoin = null } = {}) {
  syncDicePendingOverlay(viewState, viewer, { rollerLabel, canInteract, onTriggerRoll });
  syncCoinPendingOverlay(viewState, viewer, { rollerLabel, canInteract, onChooseCoin });
}
