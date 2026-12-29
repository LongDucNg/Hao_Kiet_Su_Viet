// Hai hoạt ảnh điện ảnh ~5 giây (nhấp màn hình để bỏ qua) cho "Ngũ Linh Thần Tổ": Xuất Hiện & Chiến Thắng

import { tr } from '../i18n.js';
import { escapeHtml } from './cardview.js';
import { playDivineAudio } from './divine_audio.js';

export const EXODIA_FX_TYPES = Object.freeze(['ngu_linh_summon', 'ngu_linh_victory']);

let activeAbort = null;

export function stopActiveExodiaFx() {
  if (activeAbort) {
    const fn = activeAbort;
    activeAbort = null;
    fn('cancelled');
  }
}

function buildSealGlyphsHtml() {
  const seals = [
    { id: 'thu', label: tr('Thần Thủ', 'Crown'), glyph: '★', pos: 's-top' },
    { id: 'long', label: tr('Long Hữu', 'Dragon'), glyph: '龍', pos: 's-tr' },
    { id: 'lan', label: tr('Lân Tả', 'Qilin'), glyph: '麟', pos: 's-tl' },
    { id: 'quy', label: tr('Quy Hữu', 'Tortoise'), glyph: '龜', pos: 's-br' },
    { id: 'phuong', label: tr('Phượng Tả', 'Phoenix'), glyph: '鳳', pos: 's-bl' }
  ];
  return seals.map((s, idx) => `
    <div class="exfx-seal ${s.pos}" style="--seal-delay:${idx * 0.48}s">
      <span class="exfx-seal-ring"></span>
      <strong class="exfx-seal-glyph">${s.glyph}</strong>
      <small class="exfx-seal-name">${escapeHtml(s.label)}</small>
    </div>`).join('');
}

function buildSummonHtml(allowSkip = true) {
  const hint = allowSkip ? `<span class="exfx-skip-hint">${escapeHtml(tr('Nhấp vào màn hình để bỏ qua', 'Click anywhere to skip'))}</span>` : '';
  return `
    <div class="exfx-stage exfx-summon">
      <div class="exfx-backdrop"></div>
      <div class="exfx-circle-arena">
        <span class="exfx-outer-drum"></span>
        ${buildSealGlyphsHtml()}
        <div class="exfx-core-manifest">
          <span class="exfx-core-halo"></span>
          <svg class="exfx-totem-svg" viewBox="0 0 180 180" aria-hidden="true">
            <circle cx="90" cy="90" r="76" fill="rgba(54,12,8,0.84)" stroke="#ffe89c" stroke-width="3.5" stroke-dasharray="10 5"/>
            <polygon points="90,18 112,72 166,72 122,106 138,160 90,126 42,160 58,106 14,72 68,72" fill="rgba(245,204,96,0.34)" stroke="#fff4c4" stroke-width="2.6"/>
            <circle cx="90" cy="90" r="30" fill="#7c1a12" stroke="#ffe89c" stroke-width="3"/>
            <text x="90" y="99" text-anchor="middle" fill="#fff6d2" font-size="24" font-weight="900">五靈</text>
          </svg>
        </div>
      </div>
      <div class="exfx-title-plate">
        <span class="exfx-kicker">${escapeHtml(tr('NGŨ ẤN HỘI TỤ · THÁI CỔ GIÁNG LÂM', 'FIVE SEALS CONVERGE · ANCIENT AWAKENING'))}</span>
        <h2 class="exfx-main-title">${escapeHtml(tr('Ngũ Linh Thần Tổ', 'Five Divine Ancestors'))}</h2>
        ${hint}
      </div>
    </div>`;
}

function buildVictoryHtml(allowSkip = true) {
  const beasts = ['龍', '麟', '龜', '鳳', '★'].map((g, i) =>
    `<span class="exfx-orbit-beast" style="--b-ang:${i * 72}deg">${g}</span>`
  ).join('');
  const hint = allowSkip ? `<span class="exfx-skip-hint">${escapeHtml(tr('Nhấp vào màn hình để bỏ qua', 'Click anywhere to skip'))}</span>` : '';
  return `
    <div class="exfx-stage exfx-victory">
      <div class="exfx-backdrop"></div>
      <div class="exfx-vortex">${beasts}<span class="exfx-vortex-core"></span></div>
      <div class="exfx-beam-flash"></div>
      <div class="exfx-victory-banner">
        <span class="exfx-kicker">${escapeHtml(tr('NGŨ LINH HỘI TỤ · ĐÒN QUYẾT ĐỊNH TỐI THƯỢNG', 'ULTIMATE DIVINE CONVERGENCE'))}</span>
        <h2 class="exfx-main-title">${escapeHtml(tr('Ngũ Linh Thần Tổ – Thái Cổ Chí Tôn', 'Five Divine Ancestors – Primordial Sovereign'))}</h2>
        <div class="exfx-win-stamp">${escapeHtml(tr('CHIẾN THẮNG', 'VICTORY'))}</div>
        ${hint}
      </div>
    </div>`;
}

function runExodiaOverlay(kind, { audioSettings = {}, reducedMotion = false, speed = 1, allowSkip = true } = {}) {
  if (typeof document === 'undefined' || !document.body) {
    return Promise.resolve({ skipped: true, headless: true, kind });
  }
  stopActiveExodiaFx();
  const baseMs = reducedMotion ? 900 : 5000;
  const durMs = Math.max(450, Math.round(baseMs / (speed || 1)));
  playDivineAudio('lieu_hanh_thanh_mau', audioSettings);

  return new Promise((resolve) => {
    const root = document.createElement('div');
    root.className = 'exfx-overlay-root';
    root.setAttribute('role', 'dialog');
    root.innerHTML = kind === 'ngu_linh_victory' ? buildVictoryHtml(allowSkip) : buildSummonHtml(allowSkip);
    document.body.appendChild(root);

    let done = false;
    let timer = null;
    const onKey = (e) => { if (allowSkip && (e.key === 'Escape' || e.key === ' ')) finish('skipped'); };
    const finish = (reason = 'completed') => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener?.('keydown', onKey);
      if (activeAbort === finish) activeAbort = null;
      root.remove();
      resolve({ kind, skipped: reason === 'skipped', cancelled: reason === 'cancelled', durationMs: durMs });
    };
    activeAbort = finish;

    if (allowSkip) {
      root.addEventListener('click', () => finish('skipped'));
      document.addEventListener?.('keydown', onKey);
    }
    timer = setTimeout(() => finish('completed'), durMs);
  });
}

export function playExodiaSummonFx(opts = {}) {
  return runExodiaOverlay('ngu_linh_summon', opts);
}

export function playExodiaVictoryFx(opts = {}) {
  return runExodiaOverlay('ngu_linh_victory', opts);
}

export async function playExodiaFullSequence(opts = {}) {
  const r1 = await playExodiaSummonFx(opts);
  if (r1?.cancelled) return [r1];
  const r2 = await playExodiaVictoryFx(opts);
  return [r1, r2];
}
