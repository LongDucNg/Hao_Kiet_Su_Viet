// Hệ thống Xúc Xắc 3D tương tác dùng chung: hàm rollDice() bất đồng bộ cho mọi lá bài xúc xắc (1vs1, 2vs2, Online, AI & Xem thử)

import { getCardDef } from '../data/cards.js';
import { getCardName, tr } from '../i18n.js';
import { escapeHtml } from './cardview.js';

export const DICE_ROLL_MS = 1500;
export const DICE_HOLD_MS = 1500;
export const DICE_AUTO_TIMEOUT_MS = 10000;

export const DICE_FACE_ANGLES = Object.freeze({
  1: { rx: '720deg', ry: '720deg' }, 2: { rx: '720deg', ry: '630deg' },
  3: { rx: '630deg', ry: '720deg' }, 4: { rx: '810deg', ry: '720deg' },
  5: { rx: '720deg', ry: '810deg' }, 6: { rx: '720deg', ry: '540deg' }
});

export const DICE_FACE_TRANSFORMS = Object.freeze(
  Object.fromEntries(Object.entries(DICE_FACE_ANGLES).map(([k, v]) => [k, `rotateX(${v.rx}) rotateY(${v.ry})`]))
);

const PIP_LAYOUTS = Object.freeze({
  1: ['mc'], 2: ['tl', 'br'], 3: ['tl', 'mc', 'br'],
  4: ['tl', 'tr', 'bl', 'br'], 5: ['tl', 'tr', 'mc', 'bl', 'br'], 6: ['tl', 'tr', 'ml', 'mr', 'bl', 'br']
});

export function formatDiceFormula(roll, perPip = 100, sign = 1) {
  const r = Math.max(1, Math.min(6, Math.round(Number(roll) || 1)));
  const mult = Number(perPip) || 100, s = Number(sign) < 0 ? -1 : 1, delta = r * mult * s;
  const signed = delta >= 0 ? `+${delta}` : `-${Math.abs(delta)}`;
  return { roll: r, perPip: mult, sign: s, delta, text: `${r} × ${mult} = ${signed} ATK/DEF` };
}

export function build3dDiceCubeHtml() {
  const faces = [1, 2, 3, 4, 5, 6].map((n) => {
    const isAccent = n === 1 || n === 6;
    const pips = PIP_LAYOUTS[n].map((pos) => `<span class="die-pip pos-${pos}${isAccent ? ' accent' : ''}"></span>`).join('');
    return `<div class="dice-3d-face face-${n}" data-face="${n}" aria-hidden="true">${pips}</div>`;
  }).join('');
  return `<div class="dice-3d-scene"><div class="dice-3d-cube is-idle" id="dice-3d-cube">${faces}</div><div class="dice-3d-shadow" aria-hidden="true"></div></div>`;
}

let diceAudioCtx = null;
function playDiceSound(kind, audioSettings) {
  if (typeof globalThis === 'undefined' || audioSettings?.muted || audioSettings?.sfxEnabled === false) return;
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctor) return;
  try {
    if (!diceAudioCtx) diceAudioCtx = new Ctor();
    if (diceAudioCtx.state === 'suspended') diceAudioCtx.resume().catch(() => {});
    const now = diceAudioCtx.currentTime;
    const vol = Math.max(0.02, Math.min(0.35, (audioSettings?.volume ?? 0.65) * (audioSettings?.sfxVolume ?? 1) * 0.28));
    const osc = diceAudioCtx.createOscillator(), gain = diceAudioCtx.createGain();
    osc.connect(gain); gain.connect(diceAudioCtx.destination);
    if (kind === 'tick') {
      osc.type = 'triangle'; osc.frequency.setValueAtTime(520 + Math.random() * 240, now);
      osc.frequency.exponentialRampToValueAtTime(170, now + 0.055);
      gain.gain.setValueAtTime(vol * 0.7, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now); osc.stop(now + 0.065);
    } else {
      const isBuff = kind === 'land-buff';
      osc.type = isBuff ? 'sine' : 'sawtooth';
      osc.frequency.setValueAtTime(isBuff ? 587.33 : 246.94, now);
      osc.frequency.exponentialRampToValueAtTime(isBuff ? 880 : 146.83, now + 0.24);
      gain.gain.setValueAtTime(vol, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.start(now); osc.stop(now + 0.34);
    }
  } catch { /* bỏ qua nếu trình duyệt chặn audio */ }
}

function getDicePortal(hostEl) {
  if (hostEl) return hostEl;
  if (typeof document === 'undefined' || !document.body) return null;
  let el = document.getElementById('hksv-dice-overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'hksv-dice-overlay'; el.className = 'dice-screen-backdrop hidden';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    document.body.appendChild(el);
  }
  return el;
}

let activeRunToken = 0, activeAbortFn = null, pendingSig = '', pendingCountdownTimer = null, pendingPromptActive = false, rollingActive = false;
const clearPendingTimers = () => { if (pendingCountdownTimer !== null) { clearInterval(pendingCountdownTimer); pendingCountdownTimer = null; } };
export const isDiceOverlayActive = () => rollingActive || pendingPromptActive;

export function stopActiveDiceUi() {
  activeRunToken += 1; clearPendingTimers(); pendingSig = ''; pendingPromptActive = false; rollingActive = false;
  if (activeAbortFn) { const fn = activeAbortFn; activeAbortFn = null; fn(); }
  if (typeof document !== 'undefined') {
    const portal = document.getElementById('hksv-dice-overlay');
    if (portal) { portal.classList.add('hidden'); portal.innerHTML = ''; }
  }
}

function buildPanelShell({ cardId, rollerLabel, sign, footerHtml }) {
  const def = cardId ? getCardDef(cardId) : null;
  const isTrap = def?.kind === 'trap' || sign < 0;
  const cardTitle = def ? getCardName(def) : tr('Tung Xúc Xắc', 'Dice Roll');
  const pill = isTrap ? tr('BẪY · XÚC XẮC', 'TRAP · DICE') : tr('PHÉP · XÚC XẮC', 'SPELL · DICE');
  const whoHtml = rollerLabel ? `<span class="dice-roller-who">${escapeHtml(rollerLabel)}</span>` : '';
  return `<div class="dice-stage-panel imperial-panel ${isTrap ? 'theme-debuff' : 'theme-buff'}">
    <div class="dice-stage-head"><span class="dice-kind-pill">${escapeHtml(pill)}</span><h3 class="dice-card-title">${escapeHtml(cardTitle)}</h3>${whoHtml}</div>
    ${build3dDiceCubeHtml()}
    <div class="dice-result-slot" id="dice-result-slot" aria-live="polite"></div>
    <div class="dice-footer-slot" id="dice-footer-slot">${footerHtml || ''}</div>
  </div>`;
}

// Hàm dùng chung bất đồng bộ cho mọi lá bài xúc xắc (1vs1, 2vs2, Online, AI, Xem thử hiệu ứng)
export function rollDice({
  hostEl = null, cardId = null, rollerLabel = '', interactive = true,
  autoRollMs = DICE_AUTO_TIMEOUT_MS, rollDurationMs = DICE_ROLL_MS, holdDurationMs = DICE_HOLD_MS,
  perPip = 100, sign = 1, result = null, requestResult = null, reducedMotion = false, audioSettings = null
} = {}) {
  const myToken = ++activeRunToken;
  clearPendingTimers(); pendingSig = ''; pendingPromptActive = false;
  if (activeAbortFn) { const prev = activeAbortFn; activeAbortFn = null; prev(); }

  const portal = getDicePortal(hostEl);
  if (!portal || typeof document === 'undefined') {
    return Promise.resolve().then(() => (typeof requestResult === 'function' ? requestResult() : result)).then((raw) => {
      const r = typeof raw === 'object' && raw !== null ? raw.roll : raw;
      const f = formatDiceFormula(r ?? (1 + Math.floor(Math.random() * 6)), perPip, sign);
      return { roll: f.roll, delta: f.delta, formula: f.text, autoTriggered: false, cancelled: false };
    });
  }

  rollingActive = true;
  const timers = new Set();
  const safeTimeout = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, Math.max(0, ms)); timers.add(id); return id; };
  const clearAllTimers = () => { for (const id of timers) clearTimeout(id); timers.clear(); };
  const wait = (ms) => new Promise((res) => safeTimeout(res, ms));

  return new Promise((resolve) => {
    let settled = false;
    const finish = (payload) => {
      if (settled) return;
      settled = true; clearAllTimers(); clearPendingTimers();
      if (myToken === activeRunToken) { rollingActive = false; activeAbortFn = null; portal.classList.add('hidden'); portal.innerHTML = ''; }
      resolve(payload);
    };
    activeAbortFn = () => finish({ roll: Number(result) || 1, delta: 0, formula: '', autoTriggered: false, cancelled: true });

    const secs = Math.ceil(autoRollMs / 1000);
    const waitFooter = interactive
      ? `<button type="button" class="btn btn-gold dice-roll-btn" id="dice-roll-btn">${escapeHtml(tr('Tung', 'Roll'))}</button>
         <div class="dice-auto-wrap"><div class="dice-auto-bar"><i class="dice-auto-fill" id="dice-auto-fill"></i></div><span class="dice-auto-text" id="dice-auto-text">${escapeHtml(tr(`Tự tung sau ${secs}s`, `Auto-roll in ${secs}s`))}</span></div>`
      : `<span class="dice-rolling-note">${escapeHtml(tr('Đang tung xúc xắc...', 'Rolling the die...'))}</span>`;

    portal.innerHTML = buildPanelShell({ cardId, rollerLabel, sign, footerHtml: waitFooter });
    portal.classList.remove('hidden');

    const startRollSequence = async (autoTriggered = false) => {
      if (settled || myToken !== activeRunToken) return;
      clearPendingTimers();
      const footer = portal.querySelector('#dice-footer-slot');
      if (footer) footer.innerHTML = `<span class="dice-rolling-note">${escapeHtml(tr('Đang lăn xúc xắc...', 'Tumbling...'))}</span>`;
      let finalVal = result;
      if (typeof requestResult === 'function') {
        try { const got = await requestResult(autoTriggered); finalVal = typeof got === 'object' && got !== null ? got.roll : got; } catch { /* fallback */ }
      }
      if (settled || myToken !== activeRunToken) return;
      if (!Number.isFinite(Number(finalVal))) finalVal = 1 + Math.floor(Math.random() * 6);
      const f = formatDiceFormula(finalVal, perPip, sign);

      const cube = portal.querySelector('#dice-3d-cube');
      const rollMs = reducedMotion ? Math.min(240, rollDurationMs) : Math.max(180, rollDurationMs);
      const holdMs = reducedMotion ? Math.min(280, holdDurationMs) : Math.max(220, holdDurationMs);
      if (cube) {
        const ang = DICE_FACE_ANGLES[f.roll] || DICE_FACE_ANGLES[1];
        cube.classList.remove('is-idle', 'is-tumbling', 'is-landed');
        cube.style.setProperty('--dice-roll-ms', `${rollMs}ms`);
        cube.style.setProperty('--end-rx', ang.rx);
        cube.style.setProperty('--end-ry', ang.ry);
        cube.style.transform = DICE_FACE_TRANSFORMS[f.roll];
        void cube.offsetWidth;
        cube.classList.add('is-tumbling');
      }
      if (!reducedMotion) [60, 260, 520, 840, 1180].forEach((t) => { if (t < rollMs) safeTimeout(() => playDiceSound('tick', audioSettings), t); });
      await wait(rollMs);
      if (settled || myToken !== activeRunToken) return;

      if (cube) { cube.classList.remove('is-tumbling'); cube.classList.add('is-landed'); }
      playDiceSound(f.delta >= 0 ? 'land-buff' : 'land-debuff', audioSettings);
      const resSlot = portal.querySelector('#dice-result-slot');
      if (resSlot) resSlot.innerHTML = `<div class="dice-big-result ${f.delta >= 0 ? 'is-buff' : 'is-debuff'}"><strong class="dice-big-num">${f.roll}</strong><span class="dice-formula-line">${escapeHtml(f.text)}</span></div>`;
      if (footer) footer.innerHTML = `<span class="dice-rolling-note landed">${escapeHtml(tr('Đang áp dụng hiệu ứng lên sân...', 'Applying effect to the field...'))}</span>`;
      await wait(holdMs);
      finish({ roll: f.roll, delta: f.delta, formula: f.text, autoTriggered, cancelled: false });
    };

    if (!interactive) { startRollSequence(false); return; }
    let triggered = false;
    const triggerOnce = (auto) => { if (triggered) return; triggered = true; startRollSequence(auto); };
    portal.querySelector('#dice-roll-btn')?.addEventListener('click', () => triggerOnce(false));
    const startTs = Date.now(), fillEl = portal.querySelector('#dice-auto-fill'), txtEl = portal.querySelector('#dice-auto-text');
    pendingCountdownTimer = setInterval(() => {
      if (settled || myToken !== activeRunToken) { clearPendingTimers(); return; }
      const left = Math.max(0, autoRollMs - (Date.now() - startTs));
      if (fillEl) fillEl.style.width = `${(left / autoRollMs) * 100}%`;
      if (txtEl) txtEl.textContent = tr(`Tự tung sau ${Math.ceil(left / 1000)}s`, `Auto-roll in ${Math.ceil(left / 1000)}s`);
      if (left <= 0) { clearPendingTimers(); triggerOnce(true); }
    }, 100);
  });
}

// Đồng bộ trạng thái chờ tung xúc xắc (state.pending.type === 'ROLL_DICE') cho 1vs1, 2vs2 & Online
export function syncDicePendingOverlay(viewState, viewer, { rollerLabel = '', canInteract = true, autoRollMs = DICE_AUTO_TIMEOUT_MS, onTriggerRoll = null } = {}) {
  const p = viewState?.pending;
  if (rollingActive) return;
  const portal = getDicePortal(null);
  if (!portal || typeof document === 'undefined') return;
  if (!p || p.type !== 'ROLL_DICE' || viewState?.winner !== null) {
    if (pendingPromptActive) { clearPendingTimers(); pendingSig = ''; pendingPromptActive = false; portal.classList.add('hidden'); portal.innerHTML = ''; }
    return;
  }
  const isMyRoll = !p.waiting && p.player === viewer && canInteract;
  const sig = `${p.player}:${p.cardUid || p.cardId}:${isMyRoll ? 'act' : 'wait'}`;
  if (pendingPromptActive && pendingSig === sig) return;

  clearPendingTimers(); pendingSig = sig; pendingPromptActive = true;
  const secs = Math.ceil(autoRollMs / 1000);
  const footerHtml = isMyRoll
    ? `<button type="button" class="btn btn-gold dice-roll-btn" id="dice-roll-btn">${escapeHtml(tr('Tung', 'Roll'))}</button>
       <div class="dice-auto-wrap"><div class="dice-auto-bar"><i class="dice-auto-fill" id="dice-auto-fill"></i></div><span class="dice-auto-text" id="dice-auto-text">${escapeHtml(tr(`Tự tung sau ${secs}s`, `Auto-roll in ${secs}s`))}</span></div>`
    : `<span class="dice-rolling-note">${escapeHtml(tr(`Đang chờ ${rollerLabel || 'đối thủ'} tung xúc xắc...`, `Waiting for ${rollerLabel || 'opponent'} to roll...`))}</span>
       <div class="dice-auto-wrap"><div class="dice-auto-bar"><i class="dice-auto-fill" id="dice-auto-fill"></i></div></div>`;

  portal.innerHTML = buildPanelShell({ cardId: p.cardId, rollerLabel, sign: p.sign ?? 1, footerHtml });
  portal.classList.remove('hidden');

  let sent = false;
  const fireRoll = () => {
    if (sent || !pendingPromptActive || pendingSig !== sig) return;
    sent = true; clearPendingTimers();
    const btn = portal.querySelector('#dice-roll-btn');
    if (btn) { btn.disabled = true; btn.textContent = tr('Đang tung...', 'Rolling...'); }
    onTriggerRoll?.();
  };
  if (isMyRoll) portal.querySelector('#dice-roll-btn')?.addEventListener('click', fireRoll);

  const startTs = Date.now(), fillEl = portal.querySelector('#dice-auto-fill'), txtEl = portal.querySelector('#dice-auto-text');
  pendingCountdownTimer = setInterval(() => {
    if (!pendingPromptActive || pendingSig !== sig) { clearPendingTimers(); return; }
    const left = Math.max(0, autoRollMs - (Date.now() - startTs));
    if (fillEl) fillEl.style.width = `${(left / autoRollMs) * 100}%`;
    if (txtEl) txtEl.textContent = tr(`Tự tung sau ${Math.ceil(left / 1000)}s`, `Auto-roll in ${Math.ceil(left / 1000)}s`);
    if (left <= 0) { clearPendingTimers(); if (isMyRoll) fireRoll(); }
  }, 120);
}
