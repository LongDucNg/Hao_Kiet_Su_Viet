// Module chung Hiệu ứng xuất hiện riêng cho 4 lá Thần Minh (dùng cho cả trận đấu lẫn mục Thử hiệu ứng)

import { getCardDef } from '../data/cards.js';
import { getCardName, tr } from '../i18n.js';
import { escapeHtml } from './cardview.js';
import { playDivineAudio } from './divine_audio.js';

export const DIVINE_FX_IDS = Object.freeze([
  'tan_vien_son_thanh',
  'phu_dong_thien_vuong',
  'chu_dong_tu_dao_hanh',
  'lieu_hanh_thanh_mau'
]);

const BASE_DURATION_MS = Object.freeze({
  tan_vien_son_thanh: 2500,
  phu_dong_thien_vuong: 2500,
  chu_dong_tu_dao_hanh: 2500,
  lieu_hanh_thanh_mau: 4000
});

export function isDivineFxCard(cardId) {
  return DIVINE_FX_IDS.includes(cardId);
}

let activeRun = null;

function isReducedMotionNow(explicitFlag) {
  if (explicitFlag === true) return true;
  if (explicitFlag === false) return false;
  if (typeof document !== 'undefined' && document.body?.classList.contains('reduce-motion')) return true;
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function buildSceneSvg(cardId) {
  if (cardId === 'tan_vien_son_thanh') {
    return `
      <div class="dfx-layer dfx-tv-sky"></div>
      <svg class="dfx-svg dfx-tv-mountain" viewBox="0 0 800 500" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <defs>
          <linearGradient id="dfx-mtn-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#8b6240"/><stop offset="55%" stop-color="#4e3422"/><stop offset="100%" stop-color="#1f140d"/></linearGradient>
          <radialGradient id="dfx-jade-halo" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#d1fae5" stop-opacity="0.95"/><stop offset="55%" stop-color="#10b981" stop-opacity="0.55"/><stop offset="100%" stop-color="#065f46" stop-opacity="0"/></radialGradient>
        </defs>
        <circle class="dfx-tv-halo" cx="400" cy="140" r="140" fill="url(#dfx-jade-halo)"/>
        <polygon points="80,500 265,245 340,285 400,120 465,275 545,235 720,500" fill="url(#dfx-mtn-g)" stroke="#a7f3d0" stroke-width="2.5" stroke-opacity="0.65"/>
        <polygon points="340,285 400,120 432,295 400,500" fill="#2e1d12" fill-opacity="0.45"/>
        <g class="dfx-tv-spirit">
          <circle cx="400" cy="106" r="24" fill="none" stroke="#fde68a" stroke-width="2.5" stroke-dasharray="5 3"/>
          <path d="M384 148 L400 88 L416 148 Q400 138 384 148 Z" fill="#ecfdf5" stroke="#34d399" stroke-width="2"/>
          <circle cx="400" cy="100" r="7" fill="#fef3c7"/>
        </g>
      </svg>
      <svg class="dfx-svg dfx-tv-flood" viewBox="0 0 800 320" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 70 Q100 10 200 70 T400 70 T600 70 T800 70 V320 H0 Z" fill="#0d9488" fill-opacity="0.82"/>
        <path d="M0 115 Q120 55 240 115 T480 115 T720 115 T800 115 V320 H0 Z" fill="#14b8a6" fill-opacity="0.65"/>
        <path d="M0 160 Q90 120 180 160 T360 160 T540 160 T720 160 T800 160 V320 H0 Z" fill="#99f6e4" fill-opacity="0.32"/>
      </svg>`;
  }
  if (cardId === 'phu_dong_thien_vuong') {
    return `
      <div class="dfx-layer dfx-pd-ember-bg"></div>
      <svg class="dfx-svg dfx-pd-bamboo" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g stroke="#fbbf24" stroke-width="5" stroke-linecap="round" opacity="0.72">
          <line x1="80" y1="500" x2="260" y2="40"/><line x1="150" y1="500" x2="360" y2="20"/>
          <line x1="250" y1="500" x2="490" y2="50"/><line x1="380" y1="500" x2="640" y2="30"/>
        </g>
        <g fill="#4ade80" fill-opacity="0.75">
          <ellipse cx="220" cy="180" rx="28" ry="6" transform="rotate(-35 220 180)"/>
          <ellipse cx="340" cy="140" rx="32" ry="7" transform="rotate(-28 340 140)"/>
          <ellipse cx="480" cy="210" rx="30" ry="6" transform="rotate(-40 480 210)"/>
          <ellipse cx="590" cy="130" rx="26" ry="6" transform="rotate(-30 590 130)"/>
        </g>
      </svg>
      <svg class="dfx-svg dfx-pd-horse" viewBox="0 0 420 220" aria-hidden="true">
        <defs><linearGradient id="dfx-fire" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#f97316" stop-opacity="0"/><stop offset="55%" stop-color="#ef4444"/><stop offset="100%" stop-color="#fef08a"/></linearGradient></defs>
        <path d="M10 130 Q120 75 280 95 L395 110 L270 155 Q120 175 10 130 Z" fill="url(#dfx-fire)" opacity="0.82"/>
        <path d="M125 145 L155 95 L235 88 L272 52 L298 64 L276 92 L292 142 L265 182 L250 144 L195 146 L168 184 L152 146 Z" fill="#1c1917" stroke="#fbbf24" stroke-width="3" stroke-linejoin="round"/>
        <path d="M294 66 L392 42 L354 78 L412 72 L352 98 Z" fill="#fde047" opacity="0.92"/>
      </svg>
      <div class="dfx-pd-ascend"><div class="dfx-pd-pillar"></div></div>`;
  }
  if (cardId === 'chu_dong_tu_dao_hanh') {
    return `
      <div class="dfx-layer dfx-cd-gold-bg"></div>
      <div class="dfx-cd-sunburst"></div>
      <svg class="dfx-svg dfx-cd-relics" viewBox="0 0 400 280" aria-hidden="true">
        <polygon points="200,32 96,122 304,122" fill="#f59e0b" fill-opacity="0.88" stroke="#fef9c3" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M128 118 Q200 94 272 118" fill="none" stroke="#fef9c3" stroke-width="2" stroke-opacity="0.8"/>
        <line x1="200" y1="122" x2="200" y2="258" stroke="#fef08a" stroke-width="6" stroke-linecap="round"/>
        <circle cx="200" cy="146" r="14" fill="none" stroke="#fffbeb" stroke-width="2.5"/>
      </svg>
      <svg class="dfx-svg dfx-cd-citadel" viewBox="0 0 800 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path d="M0 320 V220 H75 V195 H115 V220 H175 V160 L235 120 L295 160 V220 H340 V125 L400 72 L460 125 V220 H505 V160 L565 120 L625 160 V220 H685 V195 H725 V220 H800 V320 Z" fill="#78350f" fill-opacity="0.9" stroke="#fde68a" stroke-width="2.5"/>
        <path d="M325 126 Q400 84 475 126 M345 166 Q400 132 455 166" fill="none" stroke="#fef08a" stroke-width="3"/>
      </svg>`;
  }
  // lieu_hanh_thanh_mau
  return `
    <div class="dfx-layer dfx-lh-bg"></div>
    <div class="dfx-lh-orb orb-1" aria-hidden="true">⛰</div>
    <div class="dfx-lh-orb orb-2" aria-hidden="true">🔥</div>
    <div class="dfx-lh-orb orb-3" aria-hidden="true">☀</div>
    <svg class="dfx-svg dfx-lh-lotus" viewBox="0 0 500 500" aria-hidden="true">
      <defs>
        <radialGradient id="dfx-lotus-g" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffffff"/><stop offset="55%" stop-color="#fbcfe8"/><stop offset="100%" stop-color="#ec4899" stop-opacity="0.72"/></radialGradient>
      </defs>
      ${Array.from({ length: 12 }, (_, i) => `<ellipse cx="250" cy="128" rx="46" ry="118" fill="url(#dfx-lotus-g)" stroke="#fde68a" stroke-width="2" transform="rotate(${i * 30} 250 250)" opacity="0.88"/>`).join('')}
      <circle cx="250" cy="250" r="62" fill="#fffbeb" stroke="#f59e0b" stroke-width="3.5"/>
    </svg>
    <div class="dfx-lh-silk silk-1" aria-hidden="true"></div>
    <div class="dfx-lh-silk silk-2" aria-hidden="true"></div>
    <svg class="dfx-svg dfx-lh-mother" viewBox="0 0 320 340" aria-hidden="true">
      <circle cx="160" cy="120" r="76" fill="none" stroke="#fef08a" stroke-width="3" stroke-dasharray="7 5"/>
      <path d="M160 54 C180 78 192 108 192 146 L224 276 Q160 302 96 276 L128 146 C128 108 140 78 160 54 Z" fill="#fff5f7" fill-opacity="0.92" stroke="#f472b6" stroke-width="3"/>
      <circle cx="160" cy="108" r="22" fill="#fffbeb" stroke="#f59e0b" stroke-width="2.5"/>
      <path d="M124 88 Q160 58 196 88" fill="none" stroke="#f59e0b" stroke-width="3.2"/>
    </svg>`;
}

export function stopActiveDivineFx() {
  if (!activeRun) return;
  const run = activeRun;
  activeRun = null;
  run.cancel();
}

export function playDivineSummonFx(cardId, options = {}) {
  if (!isDivineFxCard(cardId)) return Promise.resolve({ skipped: true });
  if (typeof document === 'undefined' || !document.body) {
    return Promise.resolve({ skipped: true, headless: true });
  }
  stopActiveDivineFx();

  const def = getCardDef(cardId);
  const title = def ? getCardName(def) : cardId;
  const subtitle = cardId === 'lieu_hanh_thanh_mau'
    ? tr('THẦN MINH TỐI THƯỢNG GIÁNG THẾ', 'SUPREME DIVINE DESCENT')
    : tr('THẦN MINH ĐẠI VIỆT GIÁNG LÂM', 'DIVINE SPIRIT SUMMONED');
  const speed = Math.max(0.25, Math.min(2, Number(options.speed) || 1));
  const reduced = isReducedMotionNow(options.reducedMotion);
  const baseMs = reduced ? 480 : (BASE_DURATION_MS[cardId] || 2500);
  const totalMs = Math.round(baseMs / speed);
  const allowSkip = options.allowSkip !== false;
  const host = options.container || document.body;

  return new Promise((resolve) => {
    let finished = false;
    let timer = null;
    let winTimer = null;
    const audioHandle = playDivineAudio(cardId, { ...(options.audioSettings || {}), speed, reducedMotion: reduced });

    const overlay = document.createElement('div');
    overlay.className = `divine-fx-overlay dfx-${cardId}${reduced ? ' dfx-reduced' : ''}`;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', title);
    overlay.style.setProperty('--dfx-scale', String(1 / speed));
    overlay.style.setProperty('--dfx-dur', `${totalMs}ms`);
    overlay.innerHTML = `
      <div class="dfx-stage">
        ${reduced ? '<div class="dfx-reduced-glow"></div>' : buildSceneSvg(cardId)}
        <div class="dfx-caption">
          <div class="dfx-kicker">${escapeHtml(subtitle)}</div>
          <div class="dfx-title">${escapeHtml(title)}</div>
          ${allowSkip ? `<div class="dfx-skip-hint">${escapeHtml(tr('Chạm màn hình để bỏ qua', 'Tap screen to skip'))}</div>` : ''}
        </div>
      </div>`;

    const cleanup = (result) => {
      if (finished) return;
      finished = true;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      if (winTimer !== null) { clearTimeout(winTimer); winTimer = null; }
      if (typeof document !== 'undefined') document.removeEventListener('keydown', onKey);
      audioHandle.stop();
      overlay.remove();
      if (activeRun === runObj) activeRun = null;
      options.onComplete?.(result);
      resolve(result);
    };

    const showPreviewVictory = () => {
      const stage = overlay.querySelector('.dfx-stage');
      if (!stage) { cleanup({ skipped: false, cardId }); return; }
      stage.innerHTML = `
        <div class="dfx-victory-screen">
          <div class="dfx-victory-crest">✦ ${escapeHtml(tr('THẦN THÁNH TỐI THƯỢNG', 'SUPREME DIVINE VICTORY'))} ✦</div>
          <h2 class="dfx-victory-title">${escapeHtml(tr('CHIẾN THẮNG TUYỆT ĐỐI!', 'ABSOLUTE VICTORY!'))}</h2>
          <p class="dfx-victory-sub">${escapeHtml(tr('Liễu Hạnh Thánh Mẫu giáng thế — Không thể vô hiệu hóa!', 'Holy Mother Liễu Hạnh descends — Unnegatable Victory!'))}</p>
          <div class="dfx-skip-hint">${escapeHtml(tr('Chạm màn hình để đóng', 'Tap anywhere to close'))}</div>
        </div>`;
      winTimer = setTimeout(() => cleanup({ skipped: false, cardId, showedVictory: true }), Math.round(2200 / speed));
    };

    const onKey = (e) => {
      if (!allowSkip) return;
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        cleanup({ skipped: true, cardId });
      }
    };

    if (allowSkip) {
      overlay.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        cleanup({ skipped: true, cardId });
      });
      document.addEventListener('keydown', onKey);
    }

    const runObj = { cancel: () => cleanup({ cancelled: true, cardId }) };
    activeRun = runObj;
    host.appendChild(overlay);

    timer = setTimeout(() => {
      timer = null;
      if (cardId === 'lieu_hanh_thanh_mau' && options.showVictoryAfter) showPreviewVictory();
      else cleanup({ skipped: false, cardId });
    }, totalMs);
  });
}
