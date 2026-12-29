// Hiệu ứng điện ảnh dùng chung 1vs1 & 2vs2: Rút bài bay từ Bộ về Tay, Triệu hồi phóng to hào quang vàng, Kích hoạt PHÉP/BẪY/QUÁI, Kiếm tấn công, Vỡ về Mộ & Xúc xắc

import { getCardDef } from '../data/cards.js';
import { getCardName, tr } from '../i18n.js';
import { createCardBackSvg, createDongSonEmblemSvg, escapeHtml, getCardFrameClass } from './cardview.js';

function getRelCenter(fieldEl, targetEl) {
  if (!fieldEl || !targetEl || typeof fieldEl.getBoundingClientRect !== 'function') return null;
  const fr = fieldEl.getBoundingClientRect(), trRect = targetEl.getBoundingClientRect();
  if (!fr.width || !fr.height || !trRect.width || !trRect.height) return null;
  const sx = fieldEl.clientWidth ? (fr.width / fieldEl.clientWidth) : 1;
  const sy = fieldEl.clientHeight ? (fr.height / fieldEl.clientHeight) : 1;
  return {
    x: (trRect.left - fr.left + trRect.width / 2) / (sx || 1),
    y: (trRect.top - fr.top + trRect.height / 2) / (sy || 1),
    w: trRect.width / (sx || 1), h: trRect.height / (sy || 1),
    fw: fieldEl.clientWidth || fr.width, fh: fieldEl.clientHeight || fr.height
  };
}

function buildAncientSwordSvg(isAlly) {
  const blade = isAlly ? '#fff4b8' : '#ffd0c4', edge = isAlly ? '#f5b832' : '#ff5638', guard = isAlly ? '#cfa144' : '#c84032';
  return `<svg class="vn-sword-svg" viewBox="0 0 140 44" aria-hidden="true">
    <defs><linearGradient id="swG_${isAlly ? 's' : 'o'}" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${edge}"/><stop offset="55%" stop-color="${blade}"/><stop offset="100%" stop-color="#ffffff"/></linearGradient></defs>
    <polygon points="34,22 46,13 116,16 138,22 116,28 46,31" fill="url(#swG_${isAlly ? 's' : 'o'})" stroke="#42120a" stroke-width="1.6"/>
    <line x1="46" y1="22" x2="128" y2="22" stroke="#ffffff" stroke-width="1.4" opacity="0.75"/>
    <path d="M36,7 Q43,22 36,37 L29,34 Q35,22 29,10 Z" fill="${guard}" stroke="#fff1ba" stroke-width="1.2"/>
    <rect x="10" y="18" width="22" height="8" rx="3" fill="#5d1812" stroke="${guard}" stroke-width="1.4"/>
    <circle cx="8" cy="22" r="5" fill="${guard}" stroke="#fff1ba" stroke-width="1.2"/>
  </svg>`;
}

function buildDongSonRingSvg() {
  const rays = Array.from({ length: 12 }, (_, i) => `<polygon points="60,8 63,21 57,21" fill="#ffe694" opacity="0.88" transform="rotate(${i * 30} 60 60)"/>`).join('');
  return `<svg class="ds-ring-svg" viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="54" fill="none" stroke="#f5d887" stroke-width="2.6" stroke-dasharray="9 5"/>
    <circle cx="60" cy="60" r="40" fill="none" stroke="#cfa144" stroke-width="2"/>
    <circle cx="60" cy="60" r="22" fill="rgba(245,216,135,0.16)" stroke="#ffe89c" stroke-width="2"/>${rays}
  </svg>`;
}

function buildDieFaceSvg(value) {
  const pips = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[28, 28], [50, 50], [72, 72]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]] }[value] || [[50, 50]];
  const dots = pips.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8.5" fill="${value === 1 || value === 6 ? '#c8241b' : '#2a0d0a'}" stroke="#cfa144" stroke-width="1.4"/>`).join('');
  return `<svg class="cinema-die-svg" viewBox="0 0 100 100" aria-hidden="true"><rect x="6" y="6" width="88" height="88" rx="16" fill="#f7ead0" stroke="#cfa144" stroke-width="5"/><rect x="13" y="13" width="74" height="74" rx="11" fill="none" stroke="rgba(162,114,32,0.45)" stroke-width="1.6"/>${dots}</svg>`;
}

export function buildDrawCinemaHtml(cardId, isViewer, seatLabel = '') {
  const def = isViewer && cardId ? getCardDef(cardId) : null;
  const back = createCardBackSvg(isViewer ? 'self' : 'opp', 'draw-cinema-back-svg');
  const face = def
    ? `<div class="draw-cinema-front ${getCardFrameClass(def)}"><span class="draw-front-name">${escapeHtml(getCardName(def))}</span><span class="draw-front-art">${createDongSonEmblemSvg(def)}</span></div>`
    : `<div class="draw-cinema-front face-down">${back}</div>`;
  const tag = seatLabel ? `${seatLabel} · ` : '';
  return `<div class="draw-cinema-card ${isViewer ? 'to-self' : 'to-opp'}">
    <div class="draw-cinema-inner"><div class="draw-cinema-face draw-cinema-back">${back}</div><div class="draw-cinema-face draw-cinema-reveal">${face}</div></div>
    <span class="draw-cinema-label">${escapeHtml(def ? `${tag}${getCardName(def)}` : `${tag}${tr('Rút bài', 'Draw')}`)}</span>
  </div>`;
}

export function spawnDrawGlideVfx(fieldEl, deckEl, handEl, { cardId = null, isViewer = true, isAlly = true, seatLabel = '' } = {}, duration = 800) {
  if (!fieldEl || typeof document === 'undefined') return null;
  const hostEl = fieldEl.closest?.('.arena-column') || fieldEl;
  const fw = hostEl.clientWidth || 500, fh = hostEl.clientHeight || 420;
  const from = getRelCenter(hostEl, deckEl) || { x: isAlly ? fw - 56 : 56, y: isAlly ? fh - 120 : 88 };
  const to = getRelCenter(hostEl, handEl) || { x: fw / 2, y: isAlly ? fh - 48 : 26 };
  const node = document.createElement('div');
  node.className = `cinema-draw-glide ${isViewer ? 'reveal-self' : 'hidden-back'}`;
  node.style.left = `${from.x}px`;
  node.style.top = `${from.y}px`;
  node.style.setProperty('--dg-dx', `${(to.x - from.x).toFixed(1)}px`);
  node.style.setProperty('--dg-dy', `${(to.y - from.y).toFixed(1)}px`);
  node.style.setProperty('--dg-dur', `${duration}ms`);
  node.innerHTML = buildDrawCinemaHtml(cardId, isViewer, seatLabel);
  hostEl.appendChild(node);
  setTimeout(() => node.remove(), duration + 50);
  return node;
}

export function spawnSummonZoomVfx(fieldEl, targetEl, cardDef, { seatLabel = '', isSet = false } = {}, duration = 740) {
  if (!fieldEl || typeof document === 'undefined') return null;
  const box = getRelCenter(fieldEl, targetEl) || { x: (fieldEl.clientWidth || 400) / 2, y: (fieldEl.clientHeight || 300) / 2 };
  const node = document.createElement('div');
  node.className = `cinema-summon-drop${isSet ? ' is-set' : ''}`;
  node.style.left = `${box.x}px`;
  node.style.top = `${box.y}px`;
  node.style.setProperty('--sm-dur', `${duration}ms`);
  const cardInner = (!isSet && cardDef)
    ? `<div class="cinema-summon-card ${getCardFrameClass(cardDef)}"><span class="draw-front-name">${escapeHtml(getCardName(cardDef))}</span><span class="draw-front-art">${createDongSonEmblemSvg(cardDef)}</span></div>`
    : `<div class="cinema-summon-card face-down">${createCardBackSvg('self', 'draw-cinema-back-svg')}</div>`;
  const lbl = seatLabel && !isSet ? `<span class="cinema-summon-tag">${escapeHtml(seatLabel)}</span>` : '';
  node.innerHTML = `<span class="cinema-summon-aura"></span>${isSet ? '' : buildDongSonRingSvg()}${cardInner}${lbl}`;
  fieldEl.appendChild(node);
  setTimeout(() => node.remove(), duration + 40);
  return node;
}

export function buildActivateCinemaHtml(cardDef, explicitKind = null, seatLabel = '') {
  if (!cardDef) return '';
  const kind = explicitKind || cardDef.kind || 'spell';
  const theme = kind === 'trap' ? 'act-trap' : kind === 'monster' ? 'act-monster' : 'act-spell';
  const baseBadge = kind === 'trap' ? tr('BẪY', 'TRAP') : kind === 'monster' ? tr('QUÁI', 'MONSTER') : tr('PHÉP', 'SPELL');
  const badge = seatLabel ? `${seatLabel} · ${baseBadge}` : baseBadge;
  return `<div class="cinema-activate-stage ${theme}">
    <span class="cinema-act-aura"></span><span class="cinema-act-ring"></span>
    <div class="cinema-act-card ${getCardFrameClass(cardDef)}">
      <span class="cinema-act-badge">${escapeHtml(badge)}</span>
      <span class="cinema-act-name">${escapeHtml(getCardName(cardDef))}</span>
      <span class="cinema-act-art">${createDongSonEmblemSvg(cardDef)}</span>
    </div>
  </div>`;
}

export function spawnDongSonSummonRing(fieldEl, targetEl, duration = 740) {
  if (!fieldEl || typeof document === 'undefined') return null;
  const box = getRelCenter(fieldEl, targetEl) || { x: (fieldEl.clientWidth || 400) / 2, y: (fieldEl.clientHeight || 300) / 2 };
  const node = document.createElement('div');
  node.className = 'cinema-ds-summon';
  node.style.left = `${box.x}px`; node.style.top = `${box.y}px`;
  node.innerHTML = buildDongSonRingSvg();
  fieldEl.appendChild(node);
  setTimeout(() => node.remove(), duration);
  return node;
}

export function spawnAncientSwordVfx(fieldEl, attackerEl, targetEl, { isDirect = false, attackerIsSelf = true } = {}, duration = 640) {
  if (!fieldEl || !attackerEl || typeof document === 'undefined') return null;
  const from = getRelCenter(fieldEl, attackerEl);
  if (!from) return null;
  const to = targetEl ? getRelCenter(fieldEl, targetEl) : { x: from.fw / 2, y: attackerIsSelf ? 24 : from.fh - 24 };
  if (!to) return null;
  const dx = to.x - from.x, dy = to.y - from.y, len = Math.max(24, Math.hypot(dx, dy));
  const angle = Math.atan2(dy, dx) * (180 / Math.PI);
  const node = document.createElement('div');
  node.className = `cinema-sword-fx ${attackerIsSelf ? 'from-self' : 'from-opp'}${isDirect ? ' is-direct' : ''}`;
  node.style.left = `${from.x}px`; node.style.top = `${from.y}px`;
  node.style.setProperty('--sw-ang', `${angle.toFixed(1)}deg`);
  node.style.setProperty('--sw-dx', `${dx.toFixed(1)}px`);
  node.style.setProperty('--sw-dy', `${dy.toFixed(1)}px`);
  node.style.setProperty('--sw-len', `${len.toFixed(1)}px`);
  node.style.setProperty('--sw-dur', `${duration}ms`);
  node.innerHTML = `<span class="cinema-sword-beam"></span>${buildAncientSwordSvg(attackerIsSelf)}`;
  fieldEl.appendChild(node);
  setTimeout(() => node.remove(), duration + 40);
  return node;
}

export function spawnShatterToGraveVfx(fieldEl, slotEl, graveEl, duration = 600, isBanish = false) {
  if (!fieldEl || !slotEl || typeof document === 'undefined') return null;
  const from = getRelCenter(fieldEl, slotEl);
  if (!from) return null;
  const to = graveEl ? getRelCenter(fieldEl, graveEl) : { x: from.fw - 48, y: from.fh - 48 };
  const dx = (to?.x ?? from.x) - from.x, dy = (to?.y ?? from.y) - from.y;
  const shards = Array.from({ length: 6 }, (_, i) => `<i class="cinema-shard" style="--sh-ang:${i * 60 + 18}deg;--sh-d:${36 + (i % 3) * 14}px"></i>`).join('');
  const node = document.createElement('div');
  node.className = `cinema-shatter-gy${isBanish ? ' is-banish' : ''}`;
  node.style.left = `${from.x}px`; node.style.top = `${from.y}px`;
  node.style.setProperty('--gy-dx', `${dx.toFixed(1)}px`);
  node.style.setProperty('--gy-dy', `${dy.toFixed(1)}px`);
  node.innerHTML = `${shards}<span class="cinema-gy-orb"></span>`;
  fieldEl.appendChild(node);
  setTimeout(() => node.remove(), duration + 40);
  return node;
}

export function playDiceRollOverlay(overlayEl, finalRoll, durationMs = 1250, waitFn = (ms) => new Promise((r) => setTimeout(r, ms))) {
  if (!overlayEl || typeof document === 'undefined') return Promise.resolve();
  const safeVal = Math.max(1, Math.min(6, Number(finalRoll) || 1));
  overlayEl.innerHTML = `<div class="cinema-dice-box"><span class="cinema-dice-kicker">${escapeHtml(tr('Tung Xúc Xắc', 'Dice Roll'))}</span><div class="cinema-dice-cube is-rolling" id="cinema-dice-cube">${buildDieFaceSvg(((safeVal + 2) % 6) + 1)}</div><strong class="cinema-dice-result" id="cinema-dice-result">...</strong></div>`;
  overlayEl.classList.remove('hidden');
  const cube = overlayEl.querySelector('#cinema-dice-cube'), resEl = overlayEl.querySelector('#cinema-dice-result');
  let tick = 0;
  const interval = setInterval(() => { tick += 1; if (cube) cube.innerHTML = buildDieFaceSvg(((tick * 2 + safeVal) % 6) + 1); }, 95);
  const rollPhase = Math.round(durationMs * 0.65), settlePhase = Math.max(120, durationMs - rollPhase);
  return waitFn(rollPhase).then(() => {
    clearInterval(interval);
    if (cube) { cube.classList.remove('is-rolling'); cube.classList.add('is-landed'); cube.innerHTML = buildDieFaceSvg(safeVal); }
    if (resEl) resEl.textContent = tr(`Kết quả: ${safeVal}`, `Result: ${safeVal}`);
    return waitFn(settlePhase);
  }).finally(() => { clearInterval(interval); overlayEl.classList.add('hidden'); overlayEl.innerHTML = ''; });
}

export function spawnSetCardGlideVfx(fieldEl, targetEl, { isMonster = false, isAlly = true } = {}, duration = 520) {
  if (!fieldEl || typeof document === 'undefined') return null;
  const box = getRelCenter(fieldEl, targetEl) || { x: (fieldEl.clientWidth || 400) / 2, y: (fieldEl.clientHeight || 300) / 2, w: 68, h: 96 };
  const node = document.createElement('div');
  node.className = `cinema-set-ripple${isMonster ? ' is-monster' : ''}${isAlly ? ' is-ally' : ' is-opp'}`;
  node.style.left = `${box.x}px`; node.style.top = `${box.y}px`;
  node.style.setProperty('--set-dur', `${duration}ms`);
  node.innerHTML = '<span class="set-ripple-frame"></span><span class="set-ripple-sheen"></span>';
  fieldEl.appendChild(node);
  setTimeout(() => node.remove(), duration + 40);
  return node;
}

export function spawnDeckSwitchVfx(fieldEl, { seatLabel = '', isAlly = true, isViewer = false } = {}, duration = 740) {
  if (!fieldEl || typeof document === 'undefined') return null;
  fieldEl.querySelectorAll?.('.cinema-deck-switch').forEach((n) => n.remove());
  const title = isViewer ? tr(`Chuyển sang bộ bài của bạn · ${seatLabel}`, `Switching to your deck · ${seatLabel}`)
    : isAlly ? tr(`Chuyển sang tay bài đồng đội · ${seatLabel}`, `Switching to ally hand · ${seatLabel}`)
    : tr(`Chuyển lượt đối phương · ${seatLabel}`, `Switching to opponent · ${seatLabel}`);
  const node = document.createElement('div');
  node.className = `cinema-deck-switch ${isAlly ? 'is-ally' : 'is-opp'}`;
  node.style.setProperty('--swd-dur', `${duration}ms`);
  node.innerHTML = `<span class="deck-sw-cards" aria-hidden="true"><i class="dsw-c a"></i><i class="dsw-c b"></i><i class="dsw-c c"></i></span><span class="deck-sw-label">${escapeHtml(title)}</span>`;
  fieldEl.appendChild(node);
  setTimeout(() => node.remove(), duration + 50);
  return node;
}

export function clearCinemaVfx(fieldEl) {
  const sel = '.cinema-ds-summon, .cinema-sword-fx, .cinema-shatter-gy, .cinema-draw-glide, .cinema-summon-drop, .cinema-set-ripple, .cinema-deck-switch';
  fieldEl?.querySelectorAll?.(sel).forEach((n) => n.remove());
  fieldEl?.closest?.('.arena-column')?.querySelectorAll?.('.cinema-draw-glide').forEach((n) => n.remove());
}
