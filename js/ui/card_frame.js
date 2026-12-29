// Khung thẻ bài chuẩn TCG cổ điển (Mỹ thuật Hoàng Triều Đông Sơn): Ngọc Hệ, Sao 3D, Tộc & ATK/DEF

import { ARCHETYPE_LABELS, CARDS, ELEMENT_LABELS, TRIBE_LABELS } from '../data/cards.js';
import { getCardDisplay, isEn, tr } from '../i18n.js';

let orbSeq = 0;

const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const ORB_META = Object.freeze({
  kim:   { c1: '#f8fafc', c2: '#94a3b8', c3: '#334155', rim: '#e2e8f0', vi: 'KIM',  en: 'MTL', icon: 'M18 6 L24 14 L18 22 L12 14 Z' },
  moc:   { c1: '#86efac', c2: '#16a34a', c3: '#052e16', rim: '#bbf7d0', vi: 'MỘC',  en: 'WOD', icon: 'M18 6 C23 10 23 17 18 21 C13 17 13 10 18 6 Z M18 9 V22' },
  thuy:  { c1: '#7dd3fc', c2: '#0284c7', c3: '#082f49', rim: '#bae6fd', vi: 'THỦY', en: 'WTR', icon: 'M18 6 C22 12 24 15 24 18 A6 6 0 1 1 12 18 C12 15 14 12 18 6 Z' },
  hoa:   { c1: '#fde047', c2: '#dc2626', c3: '#5c0a0a', rim: '#fecaca', vi: 'HỎA',  en: 'FIR', icon: 'M18 5 C21 10 24 13 23 18 A5.5 5.5 0 1 1 13 18 C12 14 15 11 16 9 C16 11 18 11 18 5 Z' },
  tho:   { c1: '#fde68a', c2: '#a16207', c3: '#422006', rim: '#fef08a', vi: 'THỔ',  en: 'ERT', icon: 'M8 21 L15 9 L19 15 L22 11 L28 21 Z' },
  than:  { c1: '#fef9c3', c2: '#d97706', c3: '#681207', rim: '#fff5b8', vi: 'THẦN', en: 'DIV', icon: 'M18 5 L20 11 L26 11 L21 15 L23 21 L18 17 L13 21 L15 15 L10 11 L16 11 Z' },
  spell: { c1: '#5eead4', c2: '#0f766e', c3: '#042f2e', rim: '#99f6e4', vi: 'PHÉP', en: 'SPL', icon: 'M12 8 H24 V20 H12 Z M15 12 H21 M15 16 H20' },
  trap:  { c1: '#f9a8d4', c2: '#be185d', c3: '#4c0519', rim: '#fbcfe8', vi: 'BẪY',  en: 'TRP', icon: 'M11 21 L14 8 L17 21 M19 21 L22 8 L25 21 M9 21 H27' }
});

const SUB_VI = {
  normal: 'Thường', effect: 'Hiệu Ứng', flip: 'Lật', fusion: 'Dung Hợp', ritual: 'Nghi Lễ',
  field: 'Môi Trường', equip: 'Trang Bị', continuous: 'Liên Tục', quick: 'Tức Thời', counter: 'Phản Công'
};
const SUB_EN = {
  normal: 'Normal', effect: 'Effect', flip: 'Flip', fusion: 'Fusion', ritual: 'Ritual',
  field: 'Field', equip: 'Equip', continuous: 'Continuous', quick: 'Quick-Play', counter: 'Counter'
};
const SUB_SYM = { field: '✦', equip: '✚', continuous: '∞', quick: '⚡', ritual: '❖', counter: '↩' };

const CARD_INDEX_MAP = new Map(CARDS.map((c, idx) => [c.id, idx + 1]));

export function getElementKey(cardDef) {
  if (!cardDef) return 'tho';
  if (cardDef.divine || cardDef.element === 'than') return 'than';
  if (cardDef.kind === 'spell') return 'spell';
  if (cardDef.kind === 'trap') return 'trap';
  return ORB_META[cardDef.element] ? cardDef.element : 'tho';
}

export function createElementOrbSvg(cardDef, size = 'md') {
  const key = getElementKey(cardDef);
  const m = ORB_META[key] || ORB_META.tho;
  const gid = `el-orb-${++orbSeq}`;
  const label = isEn() ? m.en : m.vi;
  const title = cardDef?.element && ELEMENT_LABELS[cardDef.element]
    ? `${tr('Hệ', 'Attribute')}: ${ELEMENT_LABELS[cardDef.element][isEn() ? 'en' : 'vi']}`
    : (cardDef?.kind === 'spell' ? tr('Phép thuật', 'Spell') : tr('Bẫy cơ quan', 'Trap'));
  return `<svg class="ygo-el-orb ygo-el-${size} el-${key}" viewBox="0 0 36 36" role="img" aria-label="${esc(title)}">
    <defs>
      <radialGradient id="${gid}" cx="34%" cy="28%" r="72%">
        <stop offset="0%" stop-color="${m.c1}" />
        <stop offset="48%" stop-color="${m.c2}" />
        <stop offset="100%" stop-color="${m.c3}" />
      </radialGradient>
    </defs>
    <circle cx="18" cy="18" r="16.6" fill="url(#${gid})" stroke="#1d120a" stroke-width="1.8" />
    <circle cx="18" cy="18" r="14.9" fill="none" stroke="${m.rim}" stroke-width="1.1" stroke-opacity="0.85" />
    <ellipse cx="14" cy="10" rx="7" ry="3.4" fill="#ffffff" fill-opacity="0.28" transform="rotate(-18 14 10)" />
    <path d="${m.icon}" fill="rgba(255,250,235,0.22)" stroke="#fffdf5" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
    <text x="18" y="30.6" text-anchor="middle" fill="#fffdf0" stroke="#1b0d06" stroke-width="1.5" paint-order="stroke" font-family="'Noto Serif', 'Palatino Linotype', Cambria, 'Times New Roman', serif" font-size="7.1" font-weight="900" letter-spacing="0.2">${esc(label)}</text>
  </svg>`;
}

const starHtmlCache = new Map();
const miniTribeCache = new Map();

export function createStarOrbsHtml(cardDef, { compact = false } = {}) {
  if (!cardDef) return '';
  if (cardDef.kind !== 'monster') {
    const subs = Array.isArray(cardDef.sub) ? cardDef.sub : [];
    const subKey = subs.find((s) => SUB_SYM[s]) || '';
    const langKey = isEn() ? 'en' : 'vi';
    const ck = `st:${cardDef.kind}:${subKey}:${compact ? 1 : 0}:${langKey}`;
    const hit = starHtmlCache.get(ck);
    if (hit) return hit;
    const subMap = isEn() ? SUB_EN : SUB_VI;
    const base = cardDef.kind === 'spell' ? tr('PHÉP THUẬT', 'SPELL CARD') : tr('BẪY CƠ QUAN', 'TRAP CARD');
    const subTxt = subKey ? ` · ${subMap[subKey] || subKey}` : '';
    const sym = subKey ? `<span class="ygo-sub-orb" aria-hidden="true">${SUB_SYM[subKey]}</span>` : '';
    const shortTag = compact
      ? `[${cardDef.kind === 'spell' ? tr('PHÉP', 'SPELL') : tr('BẪY', 'TRAP')}${subKey ? ` ${SUB_SYM[subKey]}` : ''}]`
      : `[${base}${subTxt}]`;
    const out = `<div class="ygo-stars-row is-st${compact ? ' is-compact' : ''}"><span class="ygo-st-tag">${esc(shortTag)}${compact ? '' : sym}</span></div>`;
    starHtmlCache.set(ck, out);
    return out;
  }
  const lv = Math.max(1, Math.min(12, Number(cardDef.level) || 1));
  const ck = `m:${lv}:${compact ? 1 : 0}:${isEn() ? 'en' : 'vi'}`;
  const hit = starHtmlCache.get(ck);
  if (hit) return hit;
  const sizeCls = lv >= 11 ? ' stars-ultra' : lv >= 9 ? ' stars-high' : '';
  const orbs = '<span class="ygo-star-orb" aria-hidden="true"></span>'.repeat(lv);
  const out = `<div class="ygo-stars-row${compact ? ' is-compact' : ''}${sizeCls}" aria-label="${tr('Cấp', 'Level')} ${lv}">${orbs}</div>`;
  starHtmlCache.set(ck, out);
  return out;
}

export function formatCardTribeBracket(cardDef) {
  if (!cardDef) return '';
  const lang = isEn() ? 'en' : 'vi';
  const subMap = isEn() ? SUB_EN : SUB_VI;
  const subs = Array.isArray(cardDef.sub) ? cardDef.sub : [];
  if (cardDef.kind === 'monster') {
    const tribes = (cardDef.tribe || []).map((t) => TRIBE_LABELS[t]?.[lang]).filter(Boolean);
    const tribeStr = tribes.length > 0 ? tribes.join(' · ') : tr('Chiến Binh', 'Warrior');
    const roles = [];
    if (subs.includes('fusion')) roles.push(subMap.fusion);
    if (subs.includes('ritual')) roles.push(subMap.ritual);
    if (subs.includes('flip')) roles.push(subMap.flip);
    if (subs.includes('effect')) roles.push(subMap.effect);
    else if (!subs.includes('fusion') && !subs.includes('ritual')) roles.push(subMap.normal);
    return `[${tribeStr} / ${roles.join(' / ')}]`;
  }
  const kindStr = cardDef.kind === 'spell' ? tr('Mưu Kế', 'Spell') : tr('Phục Kích', 'Trap');
  const subStr = subs.map((s) => subMap[s] || s).filter(Boolean).join(' · ') || tr('Thường', 'Normal');
  return `[${kindStr} / ${subStr}]`;
}

export function formatMiniTribeTag(cardDef) {
  if (!cardDef) return '';
  const lang = isEn() ? 'en' : 'vi';
  const ck = `${cardDef.id}:${lang}`;
  const hit = miniTribeCache.get(ck);
  if (hit) return hit;
  const el = cardDef.element && ELEMENT_LABELS[cardDef.element] ? ELEMENT_LABELS[cardDef.element][lang] : '';
  let out;
  if (cardDef.kind === 'monster') {
    const primaryTribe = (cardDef.tribe || []).map((t) => TRIBE_LABELS[t]?.[lang]).filter(Boolean)[0] || tr('Chiến Binh', 'Warrior');
    out = el ? `[${primaryTribe} · ${el}]` : `[${primaryTribe}]`;
  } else {
    const subMap = isEn() ? SUB_EN : SUB_VI;
    const subTxt = (cardDef.sub || []).map((s) => subMap[s] || s).filter(Boolean)[0] || tr('Thường', 'Normal');
    out = el ? `[${subTxt} · ${el}]` : `[${subTxt}]`;
  }
  miniTribeCache.set(ck, out);
  return out;
}

export function getCardSerialCode(cardDef) {
  const num = CARD_INDEX_MAP.get(cardDef?.id) || 0;
  return `HKSV-${String(num).padStart(3, '0')}`;
}

export function renderFullTcgCardHtml(cardDef, artSvg, frameCls, options = {}) {
  const view = getCardDisplay(cardDef);
  if (!view) {
    const note = options.emptyText || tr('Chạm vào một lá bài để soi chi tiết trên Khung Hoàng Triều.', 'Tap any card to inspect its details.');
    return `<div class="ygo-empty-shell"><div class="ygo-empty-kicker">${tr('SOI BÀI · HÀO KIỆT SỬ VIỆT', 'CARD INSPECTOR')}</div><p class="ygo-empty-note">${esc(note)}</p></div>`;
  }
  const lang = isEn() ? 'en' : 'vi';
  const isMon = view.kind === 'monster';
  const subs = Array.isArray(view.sub) ? view.sub : [];
  const isFlavor = isMon && !subs.includes('effect') && !subs.includes('flip') && !subs.includes('fusion') && !subs.includes('ritual');
  const elText = view.element && ELEMENT_LABELS[view.element] ? `${tr('Hệ', 'El.')} ${ELEMENT_LABELS[view.element][lang]}` : '';
  const archText = view.archetype && ARCHETYPE_LABELS[view.archetype] ? ARCHETYPE_LABELS[view.archetype][lang] : '';
  const metaLeft = [elText, archText].filter(Boolean).join(' · ');
  const serial = getCardSerialCode(view);
  const tribeBracket = formatCardTribeBracket(view);
  const bodyText = view.text || tr('Chiến sĩ tinh nhuệ của lịch sử Đại Việt.', 'Elite warrior of Dai Viet history.');
  const speedNum = view.kind === 'trap' ? (subs.includes('counter') ? 3 : 2) : (view.kind === 'spell' && subs.includes('quick') ? 2 : 1);
  const atkTxt = view.questionStats ? '?' : view.atk;
  const defTxt = view.questionStats ? '?' : view.def;
  const footerHtml = isMon
    ? `<div class="ygo-stat-footer"><span>ATK/${atkTxt}</span><span>DEF/${defTxt}</span></div>`
    : `<div class="ygo-stat-footer is-st"><span>${tr(`Tốc độ phép ${speedNum}`, `Spell Speed ${speedNum}`)}</span></div>`;

  const nameLen = String(view.name || '').length;
  const nameCls = nameLen >= 26 ? ' is-long' : nameLen >= 19 ? ' is-med' : '';
  return `
    <article class="ygo-card-full ${frameCls}">
      <div class="ygo-frame-inner">
        <header class="ygo-title-bar">
          <h2 class="ygo-name${nameCls}">${esc(view.name)}</h2>
          ${createElementOrbSvg(view, 'lg')}
        </header>
        ${createStarOrbsHtml(view)}
        <div class="ygo-art-frame scroll-art-frame">${artSvg}</div>
        <div class="ygo-meta-strip">
          <span class="ygo-meta-arch" title="${esc(metaLeft)}">${esc(metaLeft)}</span>
          <span class="ygo-serial">${esc(serial)}</span>
        </div>
        <section class="ygo-text-box">
          <div class="ygo-tribe-line">${esc(tribeBracket)}</div>
          <div class="ygo-effect-body${isFlavor ? ' is-flavor' : ''}">${esc(bodyText)}</div>
          ${footerHtml}
        </section>
        <footer class="ygo-card-foot">
          <span class="ygo-edition">${tr('Bản Hoàng Triều · Đông Sơn', 'Imperial Edition · Dong Son')}</span>
          <span class="ygo-foil-seal" aria-hidden="true">☀</span>
        </footer>
      </div>
    </article>`;
}

export function renderMiniTcgCardHtml(cardDef, artSvg, { showStats = true, showMeta = true, compact = false } = {}) {
  if (!cardDef) return '';
  const view = getCardDisplay(cardDef);
  const isMon = view.kind === 'monster';
  const starsHtml = compact ? '' : createStarOrbsHtml(view, { compact: true });
  const metaHtml = showMeta ? `<div class="ygo-mini-tribe">${esc(formatMiniTribeTag(view))}</div>` : '';
  const atkTxt = view.questionStats ? '?' : view.atk;
  const defTxt = view.questionStats ? '?' : view.def;
  const statsHtml = showStats
    ? (isMon
      ? `<div class="ygo-mini-stats"><span>ATK/${atkTxt}</span><span>DEF/${defTxt}</span></div>`
      : `<div class="ygo-mini-stats single"><span>${view.kind === 'spell' ? tr('PHÉP', 'SPELL') : tr('BẪY', 'TRAP')}</span></div>`)
    : '';
  return `
    <div class="ygo-mini-head">
      <span class="ygo-mini-name">${esc(view.name)}</span>
      ${createElementOrbSvg(view, 'sm')}
    </div>
    ${starsHtml}
    <div class="mini-card-art ygo-mini-art">${artSvg}</div>
    ${metaHtml}
    ${statsHtml}`;
}
