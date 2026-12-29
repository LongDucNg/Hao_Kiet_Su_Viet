// Hệ thống VFX chiến trường 60fps tối ưu GPU: Triệu hồi, Úp bài, Kích hoạt, Mũi tên đánh, Chém, Hủy bài Ghost mượt & Kết trận

import { getCardName, getLocale, getReasonLabel, tr } from '../i18n.js';
import { createDongSonEmblemSvg, escapeHtml, getCardFrameClass } from './cardview.js';
import { REASON_LABELS } from './log.js';

export function pulseClass(el, cls, ms) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), ms);
}

export function buildRibbonHtml(mainText, subText, themeCls) {
  const sub = subText ? `<span class="ribbon-sub-text">${escapeHtml(subText)}</span>` : '';
  return `<div class="phase-ribbon-bar ${themeCls}"><span class="ribbon-main-text">${escapeHtml(mainText)}</span>${sub}</div>`;
}

export function buildBossCutinHtml(def, method = '') {
  const isFus = method === 'FUSION' || (def?.sub || []).includes('fusion');
  const isRit = method === 'RITUAL' || (def?.sub || []).includes('ritual');
  const kicker = isFus ? tr('Triệu Hồi Dung Hợp!', 'Fusion Summon!')
    : isRit ? tr('Triệu Hồi Nghi Lễ!', 'Ritual Summon!')
    : tr('Hào Kiệt Xuất Trận!', 'Legendary Hero Arrives!');
  return `<div class="boss-cutin-banner">${createDongSonEmblemSvg(def)}<div class="boss-cutin-text"><span class="cutin-kicker">${kicker}</span><strong>${escapeHtml(getCardName(def))}</strong><span>${tr('CÔNG', 'ATK')} ${def.atk} · ${tr('THỦ', 'DEF')} ${def.def}</span></div></div>`;
}

const lpRafHandles = new WeakMap();

export function setCardLpInstant(cardEl, lpValue) {
  if (!cardEl || !Number.isFinite(lpValue)) return;
  const val = Math.max(0, Math.round(lpValue));
  const lpEl = cardEl.querySelector?.('.lp-value');
  if (lpEl) {
    const prevId = lpRafHandles.get(lpEl);
    if (prevId) { window.cancelAnimationFrame?.(prevId); lpRafHandles.delete(lpEl); }
    lpEl.textContent = val.toLocaleString(getLocale());
  }
  const barEl = cardEl.querySelector?.('.lp-fill');
  if (barEl) {
    const pct = Math.max(0, Math.min(100, (val / 8000) * 100));
    barEl.style.width = `${pct}%`;
    barEl.classList?.toggle?.('low', pct <= 30);
  }
}

export function animateLpCounter(cardEl, fromLp, toLp, delta, fast, durationMs = 780) {
  if (!cardEl) return;
  const lpEl = cardEl.querySelector?.('.lp-value'), barEl = cardEl.querySelector?.('.lp-fill');
  const loc = getLocale();
  const applyVal = (v) => {
    const clamped = Math.max(0, Math.round(v));
    if (lpEl) lpEl.textContent = clamped.toLocaleString(loc);
    if (barEl) { const pct = Math.max(0, Math.min(100, (clamped / 8000) * 100)); barEl.style.width = `${pct}%`; barEl.classList?.toggle?.('low', pct <= 30); }
  };
  if (lpEl && !fast && typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    const prevId = lpRafHandles.get(lpEl);
    if (prevId) window.cancelAnimationFrame?.(prevId);
    const start = performance.now(), dur = Math.max(160, durationMs);
    const step = (now) => {
      if (!lpEl.isConnected) { lpRafHandles.delete(lpEl); return; }
      const t = Math.min(1, (now - start) / dur);
      applyVal(fromLp + (toLp - fromLp) * (1 - Math.pow(1 - t, 3)));
      if (t < 1) lpRafHandles.set(lpEl, window.requestAnimationFrame(step));
      else { applyVal(toLp); lpRafHandles.delete(lpEl); }
    };
    applyVal(fromLp);
    lpRafHandles.set(lpEl, window.requestAnimationFrame(step));
  } else applyVal(toLp);
  if (typeof document !== 'undefined') {
    const pop = document.createElement('span');
    pop.className = `lp-float-popup ${delta > 0 ? 'heal' : 'dmg'}`;
    pop.textContent = `${delta > 0 ? '+' : '-'}${Math.abs(Math.round(delta)).toLocaleString(loc)}`;
    cardEl.appendChild(pop);
    setTimeout(() => pop.remove(), fast ? 360 : Math.max(420, durationMs + 420));
  }
}

function getRelBox(fieldEl, targetEl) {
  if (!fieldEl || !targetEl || typeof fieldEl.getBoundingClientRect !== 'function') return null;
  const fr = fieldEl.getBoundingClientRect(), trRect = targetEl.getBoundingClientRect();
  if (!fr.width || !fr.height || !trRect.width || !trRect.height) return null;
  const sx = fieldEl.clientWidth ? (fr.width / fieldEl.clientWidth) : 1, sy = fieldEl.clientHeight ? (fr.height / fieldEl.clientHeight) : 1;
  return { left: (trRect.left - fr.left) / (sx || 1), top: (trRect.top - fr.top) / (sy || 1), x: (trRect.left - fr.left + trRect.width / 2) / (sx || 1), y: (trRect.top - fr.top + trRect.height / 2) / (sy || 1), w: trRect.width / (sx || 1), h: trRect.height / (sy || 1) };
}

function createSparksMarkup(count = 6) {
  return Array.from({ length: count }, (_, i) =>
    `<i class="vfx-spark" style="--ang:${Math.round((360 / count) * i)}deg"></i>`
  ).join('');
}

export function clearFieldVfx(fieldEl) {
  if (!fieldEl || typeof fieldEl.querySelectorAll !== 'function') return;
  fieldEl.querySelectorAll('.slot-vfx, .attack-arrow-layer, .vfx-destroy-ghost, .center-lp-burst').forEach((n) => n.remove());
}

function getLpBurstKicker(delta, isSelf, after, reason, targetLabel = '') {
  const suffix = targetLabel ? ` · ${targetLabel}` : '';
  if (delta > 0) return `${isSelf ? tr('Hồi Phục Sinh Lực', 'LP Restored') : tr('Đối Thủ Hồi Sinh Lực', 'Opponent Healed')}${suffix}`;
  if (isSelf) {
    if (reason === 'COST') return `${tr('Trả Giá Kích Hoạt', 'Activation Cost')}${suffix}`;
    if (reason === 'DEFENSE_REFLECT') return `${tr('Phản Chấn Phòng Thủ', 'Defense Recoil')}${suffix}`;
    return `${tr('Nhận Sát Thương', 'Damage Taken')}${suffix}`;
  }
  if (after <= 0) return `${tr('Đòn Kết Liễu', 'Finishing Blow')}${suffix || ` · ${tr('Đối Thủ', 'Opponent')}`}`;
  if (reason === 'DIRECT_ATTACK') return `${tr('Tấn Công Trực Tiếp', 'Direct Attack')}${suffix}`;
  if (reason === 'PIERCING_DAMAGE') return `${tr('Đòn Xuyên Giáp', 'Piercing Strike')}${suffix}`;
  if (reason === 'EFFECT_DAMAGE') return `${tr('Sát Thương Hiệu Ứng', 'Effect Damage')}${suffix}`;
  return `${Math.abs(delta) >= 2000 ? tr('Đòn Chí Mạng', 'Critical Strike') : tr('Sát Thương', 'Damage')}${suffix || ` · ${tr('Đối Thủ', 'Opponent')}`}`;
}

export function spawnCenterLpBurst(fieldEl, { delta, before, after, isSelf = false, targetLabel = '', reason = null, fast = false, durationMs = null } = {}) {
  if (!fieldEl || !Number.isFinite(delta) || delta === 0 || typeof document === 'undefined') return null;
  fieldEl.querySelectorAll?.('.center-lp-burst').forEach((n) => n.remove());

  const loc = getLocale(), absVal = Math.abs(Math.round(delta)), isHeal = delta > 0;
  const isCritical = !isHeal && (absVal >= 2000 || after <= 0), theme = isHeal ? 'lp-burst-heal' : (isSelf ? 'lp-burst-self' : 'lp-burst-opp');
  const numText = `${isHeal ? '+' : '-'}${absVal.toLocaleString(loc)}`, beforeTxt = Math.max(0, Math.round(before ?? 0)).toLocaleString(loc), afterTxt = Math.max(0, Math.round(after ?? 0)).toLocaleString(loc);
  const koTag = !isHeal && after <= 0 ? ` · ${tr('HẠ GỤC!', 'K.O.!')}` : '';

  const node = document.createElement('div');
  node.className = `center-lp-burst ${theme}${isCritical ? ' is-critical' : ''}${fast ? ' is-fast' : ''}`;
  node.setAttribute?.('aria-hidden', 'true');
  node.innerHTML = `
    <span class="lp-burst-aura"></span>
    <span class="lp-burst-ring"></span>
    <span class="lp-burst-slash"></span>
    <span class="lp-burst-sparks">${createSparksMarkup(isCritical ? 10 : 8)}</span>
    <div class="lp-burst-plate">
      <span class="lp-burst-kicker">◆ ${escapeHtml(getLpBurstKicker(delta, isSelf, after, reason, targetLabel))} ◆</span>
      <div class="lp-burst-value-row"><strong class="lp-burst-num">${escapeHtml(numText)}</strong><span class="lp-burst-unit">LP</span></div>
      <span class="lp-burst-summary">LP ${escapeHtml(beforeTxt)} → ${escapeHtml(afterTxt)}${escapeHtml(koTag)}</span>
    </div>`;

  fieldEl.appendChild(node);
  setTimeout(() => node.remove(), durationMs ?? (fast ? 260 : 1220));
  return node;
}

export function spawnSlotVfx(fieldEl, targetEl, kind, label = '', duration = 680) {
  if (!fieldEl || typeof document === 'undefined') return;
  const box = getRelBox(fieldEl, targetEl) || {
    x: (fieldEl.clientWidth || 400) / 2,
    y: (fieldEl.clientHeight || 300) / 2
  };
  const node = document.createElement('div');
  node.className = `slot-vfx vfx-${kind}`;
  node.style.left = `${box.x}px`;
  node.style.top = `${box.y}px`;
  const tagHtml = label ? `<span class="vfx-callout">${escapeHtml(label)}</span>` : '';

  if (kind === 'summon') {
    node.innerHTML = `<span class="vfx-pillar"></span><span class="vfx-ring"></span><span class="vfx-sparks">${createSparksMarkup(6)}</span>${tagHtml}`;
  } else if (kind === 'set') {
    node.innerHTML = `<span class="vfx-set-seal"></span><span class="vfx-ring"></span>${tagHtml}`;
  } else if (kind === 'activate-spell' || kind === 'activate-trap') {
    node.innerHTML = `<span class="vfx-sigil"></span><span class="vfx-ring"></span><span class="vfx-sparks">${createSparksMarkup(6)}</span>${tagHtml}`;
  } else if (kind === 'slash') {
    node.innerHTML = `<span class="vfx-slash-a"></span><span class="vfx-slash-b"></span><span class="vfx-impact-flash"></span><span class="vfx-sparks">${createSparksMarkup(6)}</span>${tagHtml}`;
  } else {
    node.innerHTML = `<span class="vfx-shatter-core"></span><span class="vfx-sparks">${createSparksMarkup(6)}</span>${tagHtml}`;
  }

  fieldEl.appendChild(node);
  setTimeout(() => node.remove(), duration);
}

export function createDestroyStandIn(fieldEl, slotEl, cardDef = null) {
  if (!fieldEl || !slotEl || typeof document === 'undefined') return null;
  if (slotEl.querySelector?.('.field-card')) return null;
  const box = getRelBox(fieldEl, slotEl);
  if (!box) return null;

  const ghost = document.createElement('div');
  ghost.className = `vfx-destroy-ghost ${getCardFrameClass(cardDef)}`;
  ghost.style.left = `${box.left}px`;
  ghost.style.top = `${box.top}px`;
  ghost.style.width = `${box.w}px`;
  ghost.style.height = `${box.h}px`;

  const name = cardDef ? getCardName(cardDef) : '';
  const art = cardDef ? `<span class="ghost-art">${createDongSonEmblemSvg(cardDef)}</span>` : '';
  const nm = name ? `<span class="ghost-name">${escapeHtml(name)}</span>` : '';
  ghost.innerHTML = `<span class="ghost-card-body">${nm}${art}<span class="ghost-crack" aria-hidden="true"></span></span><span class="ghost-embers">${createSparksMarkup(6)}</span>`;
  fieldEl.appendChild(ghost);
  return ghost;
}

export function triggerDestroyGhost(fieldEl, slotEl, cardDef = null, existingGhost = null, duration = 540) {
  if (!fieldEl || typeof document === 'undefined') return;
  const ghost = existingGhost || createDestroyStandIn(fieldEl, slotEl, cardDef);
  if (!ghost) { spawnSlotVfx(fieldEl, slotEl, 'shatter', '', duration); return; }
  void ghost.offsetWidth;
  ghost.classList.add('is-dissolving');
  setTimeout(() => ghost.remove(), duration);
}

export function spawnAttackArrowVfx(fieldEl, attackerEl, targetEl, { isDirect = false, attackerIsSelf = true } = {}, duration = 580) {
  if (!fieldEl || !attackerEl || typeof document === 'undefined') return;
  const fr = fieldEl.getBoundingClientRect?.();
  if (!fr || !fr.width || !fr.height) return;
  const from = getRelBox(fieldEl, attackerEl);
  if (!from) return;
  const to = targetEl
    ? getRelBox(fieldEl, targetEl)
    : { x: fr.width / 2, y: attackerIsSelf ? 24 : fr.height - 24 };
  if (!to) return;

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.max(20, Math.hypot(dx, dy));
  const angle = Math.atan2(dy, dx) * (180 / Math.PI);
  const strokeMain = attackerIsSelf ? '#ffe27a' : '#ff7b62';
  const strokeGlow = attackerIsSelf ? '#ff9c38' : '#e02820';

  const wrap = document.createElement('div');
  wrap.className = 'attack-arrow-layer';
  wrap.innerHTML = `
    <svg class="attack-arrow-svg" viewBox="0 0 ${fr.width} ${fr.height}" preserveAspectRatio="none">
      <line class="arrow-glow-line" x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" stroke="${strokeGlow}" stroke-width="10" stroke-opacity="0.32" stroke-linecap="round" stroke-dasharray="${len}" stroke-dashoffset="${len}" />
      <line class="arrow-core-line" x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" stroke="${strokeMain}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${len}" stroke-dashoffset="${len}" />
      <g transform="translate(${to.x} ${to.y}) rotate(${angle})">
        <polygon class="arrow-head" points="8,0 -15,-10 -9,0 -15,10" fill="${strokeMain}" stroke="#2b0d06" stroke-width="1.6" />
      </g>
      <circle class="arrow-reticle" cx="${to.x}" cy="${to.y}" r="${isDirect ? 24 : 20}" fill="none" stroke="${strokeMain}" stroke-width="2.2" stroke-dasharray="7 5" />
    </svg>`;
  fieldEl.appendChild(wrap);
  setTimeout(() => wrap.remove(), duration);
}

function buildEndEmblemSvg(mode) {
  if (mode === 'win' || mode === 'opp-surrender') {
    const rays = Array.from({ length: 12 }, (_, i) => `<polygon points="60,6 64,24 56,24" fill="#ffe694" opacity="0.85" transform="rotate(${i * 30} 60 60)" />`).join('');
    return `<svg class="end-emblem-svg" viewBox="0 0 120 120" aria-hidden="true">${rays}<circle cx="60" cy="60" r="34" fill="#5e3a0a" stroke="#fff0a8" stroke-width="3" /><path d="M38 66 L44 44 L54 54 L60 36 L66 54 L76 44 L82 66 Z M40 72 H80" fill="#fae29f" stroke="#fff8de" stroke-width="2" stroke-linejoin="round" /></svg>`;
  }
  if (mode === 'self-surrender') {
    return `<svg class="end-emblem-svg" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="38" fill="#3a0a0c" stroke="#ff9c8a" stroke-width="2.8" /><path d="M44 30 V90" stroke="#f5d887" stroke-width="4" stroke-linecap="round" /><path d="M46 34 C60 30 68 42 82 36 V60 C68 66 60 54 46 58 Z" fill="#efe2cc" stroke="#cfa144" stroke-width="2" /><line x1="34" y1="86" x2="86" y2="34" stroke="#ff624f" stroke-width="3.5" stroke-linecap="round" opacity="0.85" /></svg>`;
  }
  if (mode === 'lose') {
    return `<svg class="end-emblem-svg" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="38" fill="#3a080a" stroke="#ff8270" stroke-width="2.8" /><path d="M38 36 H82 V60 C82 78 60 90 60 90 C60 90 38 78 38 60 Z" fill="#631214" stroke="#f5c0a8" stroke-width="2.4" /><path d="M62 36 L54 56 L66 64 L56 88" fill="none" stroke="#180405" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" /></svg>`;
  }
  return `<svg class="end-emblem-svg" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="38" fill="#362818" stroke="#e8d4ad" stroke-width="2.8" /><path d="M42 42 L78 78 M78 42 L42 78" stroke="#fae29f" stroke-width="4.5" stroke-linecap="round" /></svg>`;
}

function buildParticlesHtml(mode) {
  const isWin = mode === 'win' || mode === 'opp-surrender';
  const count = isWin ? 10 : 8;
  const cls = isWin ? 'end-spark-rise' : 'end-ash-fall';
  return Array.from({ length: count }, (_, i) => {
    const left = Math.round(((i + 0.5) / count) * 92 + 4);
    const delay = ((i * 150) % 750) / 1000;
    const size = 5 + ((i * 5) % 5);
    return `<span class="${cls}" style="left:${left}%;animation-delay:${delay}s;width:${size}px;height:${size}px"></span>`;
  }).join('');
}

export function buildEndDuelOverlayHtml({ winner, isWin, reason }) {
  const isDraw = winner === 'DRAW';
  const isSurrender = reason === 'SURRENDER';
  const mode = isDraw ? 'draw'
    : isSurrender ? (isWin ? 'opp-surrender' : 'self-surrender')
    : (isWin ? 'win' : 'lose');

  const theme = (mode === 'win' || mode === 'opp-surrender') ? 'ribbon-win'
    : mode === 'draw' ? 'ribbon-draw' : 'ribbon-lose';

  const title = mode === 'draw' ? tr('HÒA TRẬN', 'DRAW')
    : mode === 'opp-surrender' ? tr('ĐỐI THỦ ĐẦU HÀNG!', 'OPPONENT SURRENDERED!')
    : mode === 'self-surrender' ? tr('BẠN ĐÃ ĐẦU HÀNG', 'YOU SURRENDERED')
    : mode === 'win' ? tr('CHIẾN THẮNG!', 'VICTORY!')
    : tr('THẤT BẠI', 'DEFEAT');

  const kicker = mode === 'opp-surrender' ? tr('CHIẾN THẮNG THUỘC VỀ BẠN', 'VICTORY IS YOURS')
    : mode === 'self-surrender' ? tr('ĐỐI THỦ GIÀNH CHIẾN THẮNG', 'OPPONENT WINS THE DUEL')
    : mode === 'win' ? tr('HÀO KIỆT KHẢI HOÀN', 'GLORIOUS TRIUMPH')
    : mode === 'lose' ? tr('ĐỐI THỦ ĐÃ GIÀNH CHIẾN THẮNG', 'OPPONENT CLAIMED VICTORY')
    : tr('BẤT PHÂN THẮNG BẠI', 'MATCH TIED');

  return `
    <div class="end-vfx-stage mode-${mode}">
      <div class="end-vfx-particles" aria-hidden="true">${buildParticlesHtml(mode)}</div>
      <div class="end-vfx-crest">${buildEndEmblemSvg(mode)}</div>
      <div class="phase-ribbon-bar ${theme} ribbon-result">
        <span class="ribbon-kicker">${escapeHtml(kicker)}</span>
        <span class="ribbon-main-text">${escapeHtml(title)}</span>
        <span class="ribbon-sub-text">${escapeHtml(getReasonLabel(reason, REASON_LABELS))}</span>
      </div>
    </div>`;
}
