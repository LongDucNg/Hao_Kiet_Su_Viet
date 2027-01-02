// Mỹ thuật lá bài Hào Kiệt Sử Việt: tranh minh họa Đông Sơn theo Ngũ Hành/Tộc, khung TCG & lưng bài

import { DEFAULT_SLEEVE_ID, getArenaById, getSleeveById, isValidSleeveId } from '../data/cosmetics.js';
import { getLang, tr } from '../i18n.js';
import { getElementKey, renderFullTcgCardHtml, renderMiniTcgCardHtml } from './card_frame.js';

let svgGradientSeq = 0;
let activeSleeveTheme = 'trong_dong';
// Danh sách mã lá đã có ảnh JPG thật trong assets/cards/ (tránh spam lỗi 404 khi đang dùng minh họa SVG Đông Sơn)
const CUSTOM_CARD_ART_IDS = new Set();
const missingArtPaths = new Set();

export function setActiveSleeveTheme(id) {
  activeSleeveTheme = isValidSleeveId(id) ? id : DEFAULT_SLEEVE_ID;
}

export function applyArenaThemeToEl(el, arenaId) {
  if (!el) return;
  const arena = getArenaById(arenaId);
  if (el.dataset) {
    el.dataset.arena = arena.id;
    el.dataset.arenaImg = arena.img ? '1' : '0';
  }
  if (!el.style?.setProperty) return;
  if (arena.img) {
    let url = arena.img;
    try { if (typeof document !== 'undefined' && document.baseURI) url = new URL(arena.img, document.baseURI).href; } catch { /* fallback */ }
    el.style.setProperty('--arena-img', `url("${url}")`);
    el.style.setProperty('--arena-border', arena.border || '#cfa144');
  } else {
    el.style.removeProperty('--arena-img');
    el.style.removeProperty('--arena-border');
  }
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function getCardFrameClass(cardDef) {
  if (!cardDef) return 'kind-normal';
  if (cardDef.divine || cardDef.element === 'than') return 'kind-divine';
  if (cardDef.kind === 'spell') return 'kind-spell';
  if (cardDef.kind === 'trap') return 'kind-trap';
  const subs = Array.isArray(cardDef.sub) ? cardDef.sub : [];
  if (subs.includes('fusion')) return 'kind-fusion';
  if (subs.includes('ritual')) return 'kind-ritual';
  if (subs.includes('effect') || subs.includes('flip')) return 'kind-effect';
  return 'kind-normal';
}

const ART_PALETTES = Object.freeze({
  hoa:   { bg1: '#dc5b28', bg2: '#3f0c09', ray: '#ffd080', accent: '#ff944d', mist: '#6e190e' },
  thuy:  { bg1: '#1c7ea8', bg2: '#082238', ray: '#9be7ff', accent: '#48cae4', mist: '#0d3d5c' },
  moc:   { bg1: '#2e7d4f', bg2: '#0b2b1a', ray: '#b8f5c4', accent: '#52b788', mist: '#16452a' },
  kim:   { bg1: '#8e99a8', bg2: '#232933', ray: '#f5e1a4', accent: '#d6dce5', mist: '#394252' },
  tho:   { bg1: '#b58435', bg2: '#3b240c', ray: '#fae29f', accent: '#e0a94d', mist: '#5c3a14' },
  than:  { bg1: '#e6aa2e', bg2: '#4c1108', ray: '#fff6b8', accent: '#ffd54f', mist: '#7c240c' },
  spell: { bg1: '#23826b', bg2: '#0b2d24', ray: '#9cf0d4', accent: '#4fd1a5', mist: '#134a3c' },
  trap:  { bg1: '#9c2d5c', bg2: '#360a1d', ray: '#f8b4d0', accent: '#e06090', mist: '#571230' }
});

function hashCardSeed(id) {
  let h = 2166136261;
  const s = String(id || 'hksv');
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function getElementBackdrop(elKey, pal) {
  switch (elKey) {
    case 'hoa':
      return `<path d="M0 150 L28 106 L58 124 L98 94 L142 122 L176 100 L200 150 Z" fill="${pal.mist}" fill-opacity="0.72"/><path d="M22 146 Q42 110 34 86 Q56 112 68 146 M140 146 Q156 102 170 84 Q174 114 186 146" fill="${pal.accent}" fill-opacity="0.28"/>`;
    case 'thuy':
      return `<path d="M0 116 Q32 102 64 116 T128 116 T200 116 V150 H0 Z" fill="${pal.mist}" fill-opacity="0.78"/><path d="M0 130 Q35 118 70 130 T140 130 T200 130 V150 H0 Z" fill="${pal.accent}" fill-opacity="0.25"/><circle cx="162" cy="30" r="14" fill="#fff5d4" fill-opacity="0.22"/>`;
    case 'moc':
      return `<path d="M0 150 L44 98 L88 126 L136 90 L200 150 Z" fill="${pal.mist}" fill-opacity="0.72"/><path d="M24 150 V52 M36 150 V68 M168 150 V48 M180 150 V72" stroke="${pal.ray}" stroke-width="2.4" stroke-opacity="0.24"/><path d="M24 78 L38 70 M24 98 L12 90 M168 74 L184 66 M168 96 L154 88" stroke="${pal.ray}" stroke-width="1.8" stroke-opacity="0.28"/>`;
    case 'kim':
      return `<path d="M0 150 V110 H24 V120 H44 V104 H70 V120 H130 V104 H156 V120 H176 V110 H200 V150 Z" fill="${pal.mist}" fill-opacity="0.78"/><path d="M16 14 L184 136 M184 14 L16 136" stroke="${pal.ray}" stroke-width="0.9" stroke-opacity="0.22"/>`;
    case 'than':
      return `<path d="M12 132 Q42 114 74 128 Q100 112 126 128 Q158 114 188 132 V150 H12 Z" fill="${pal.mist}" fill-opacity="0.7"/><circle cx="100" cy="74" r="56" fill="none" stroke="#fff6b8" stroke-width="1.2" stroke-dasharray="4 4" stroke-opacity="0.58"/>`;
    case 'spell':
      return `<polygon points="100,14 154,74 100,134 46,74" fill="none" stroke="${pal.ray}" stroke-width="1.4" stroke-opacity="0.38"/><circle cx="100" cy="74" r="54" fill="none" stroke="${pal.ray}" stroke-width="1.2" stroke-dasharray="6 4" stroke-opacity="0.45"/>`;
    case 'trap':
      return `<path d="M12 150 L36 96 L58 150 M142 150 L164 96 L188 150" fill="${pal.mist}" fill-opacity="0.7"/><path d="M0 24 L200 126 M200 24 L0 126" stroke="${pal.ray}" stroke-width="1" stroke-opacity="0.24"/>`;
    default:
      return `<path d="M0 150 L36 108 L78 124 L122 102 L166 122 L200 106 V150 Z" fill="${pal.mist}" fill-opacity="0.75"/><ellipse cx="100" cy="134" rx="84" ry="12" fill="none" stroke="${pal.ray}" stroke-width="1.2" stroke-opacity="0.3"/>`;
  }
}

function getHeroMotifMarkup(cardDef, ray) {
  const subs = Array.isArray(cardDef?.sub) ? cardDef.sub : [];
  const tribes = Array.isArray(cardDef?.tribe) ? cardDef.tribe : [];
  if (cardDef?.kind === 'spell') {
    if (subs.includes('field')) return '<path d="M56 100 L82 64 L98 80 L118 52 L144 100 Z" fill="rgba(255,246,222,0.22)" stroke="#fff6de" stroke-width="2.4"/><path d="M76 92 L100 72 L124 92 M84 92 V106 H116 V92 M68 106 H132" fill="none" stroke="#f5d887" stroke-width="2.5" stroke-linecap="round"/>';
    if (subs.includes('equip')) return '<path d="M100 32 L107 46 V86 H93 V46 Z M80 86 H120 M96 86 V108 H104 V86" fill="#fae29f" stroke="#fff6de" stroke-width="2.2" stroke-linejoin="round"/><circle cx="100" cy="112" r="5" fill="#fff6de"/>';
    if (subs.includes('continuous')) return `<circle cx="100" cy="74" r="24" fill="none" stroke="${ray}" stroke-width="2.4" stroke-dasharray="7 3"/><circle cx="100" cy="74" r="14" fill="rgba(245,216,135,0.25)" stroke="#fff6de" stroke-width="2.2"/><polygon points="100,58 104,70 116,74 104,78 100,90 96,78 84,74 96,70" fill="#fff6de"/>`;
    if (subs.includes('quick')) return '<path d="M68 98 L132 48 M132 48 L114 50 M132 48 L126 66 M78 74 L98 58 M98 102 L124 80" fill="none" stroke="#fff6de" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>';
    if (subs.includes('ritual')) return '<path d="M80 82 H120 L114 102 H86 Z M84 82 C84 62 116 62 116 82 M92 56 C88 46 98 44 95 34 M108 56 C104 46 114 44 111 34 M78 108 H122" fill="none" stroke="#fff6de" stroke-width="2.5" stroke-linecap="round"/>';
    return '<rect x="78" y="48" width="44" height="54" rx="4" fill="rgba(255,246,222,0.18)" stroke="#fff6de" stroke-width="2.4"/><path d="M72 48 H128 M72 102 H128 M88 64 H112 M88 76 H112 M88 88 H106" stroke="#f5d887" stroke-width="2.5" stroke-linecap="round"/>';
  }
  if (cardDef?.kind === 'trap') {
    if (subs.includes('counter')) return '<polygon points="100,38 124,48 134,74 124,100 100,110 76,100 66,74 76,48" fill="rgba(255,246,222,0.14)" stroke="#fff6de" stroke-width="2.5"/><path d="M84 82 C84 64 104 58 118 66 M118 66 L108 58 M118 66 L109 75" fill="none" stroke="#f5d887" stroke-width="2.8" stroke-linecap="round"/>';
    if (subs.includes('continuous')) return '<path d="M68 102 V66 H80 V76 H90 V66 H110 V76 H120 V66 H132 V102 Z M92 102 V84 H108 V102" fill="rgba(255,246,222,0.18)" stroke="#fff6de" stroke-width="2.4" stroke-linejoin="round"/>';
    return '<path d="M70 104 L78 52 L86 104 M92 104 L100 42 L108 104 M114 104 L122 52 L130 104 M62 104 H138" fill="none" stroke="#fff6de" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
  }
  if (cardDef?.series === 'hac_long' && cardDef?.kind === 'monster') {
    const isFus = subs.includes('fusion');
    return `<path d="M58 98 C66 64 82 44 100 34 C118 44 134 64 142 98 C126 84 114 82 100 94 C86 82 74 84 58 98 Z" fill="rgba(22,4,8,0.68)" stroke="${isFus ? '#ffd54f' : '#ff6b4a'}" stroke-width="2.4"/><path d="M76 62 L92 74 L78 86 M124 62 L108 74 L122 86" fill="none" stroke="#ff944d" stroke-width="2.4" stroke-linecap="round"/><circle cx="92" cy="64" r="3.4" fill="#ff3b30"/><circle cx="108" cy="64" r="3.4" fill="#ff3b30"/><path d="M88 94 Q100 112 112 94" fill="none" stroke="#ffd080" stroke-width="2.2"/>`;
  }
  if (cardDef?.divine || tribes.includes('than_minh')) {
    return '<path d="M70 98 C78 72 90 66 100 40 C110 66 122 72 130 98 Q100 84 70 98 Z" fill="rgba(255,245,190,0.34)" stroke="#fff8c8" stroke-width="2.5"/><path d="M60 76 Q80 54 100 64 Q120 54 140 76" fill="none" stroke="#f5d887" stroke-width="2.4"/><circle cx="100" cy="68" r="9" fill="#fff8c8" stroke="#8a2c00" stroke-width="1.8"/>';
  }
  if (subs.includes('fusion')) return `<circle cx="84" cy="74" r="24" fill="none" stroke="${ray}" stroke-width="2.4"/><circle cx="116" cy="74" r="24" fill="none" stroke="#f5d887" stroke-width="2.4"/><path d="M78 50 L122 98 M122 50 L78 98" stroke="#fff6de" stroke-width="3.2" stroke-linecap="round"/>`;
  if (tribes.includes('thuy_quan')) return '<path d="M68 96 Q100 112 132 96 L124 88 H76 Z M100 40 V88 M100 44 C122 54 126 70 102 82 M100 50 C82 58 78 70 98 80" fill="rgba(255,248,225,0.22)" stroke="#fff6de" stroke-width="2.4" stroke-linejoin="round"/>';
  if (tribes.includes('uu_si') || tribes.includes('van_vo')) return '<rect x="76" y="48" width="48" height="52" rx="3" fill="rgba(255,246,222,0.18)" stroke="#f5d887" stroke-width="2.2"/><path d="M84 62 H116 M84 74 H116 M84 86 H104 M118 42 L94 94" stroke="#fff6de" stroke-width="2.4" stroke-linecap="round"/>';
  if (tribes.includes('mat_tham') || subs.includes('flip')) return '<path d="M66 74 C82 52 118 52 134 74 C118 96 82 96 66 74 Z" fill="rgba(255,246,222,0.16)" stroke="#fff6de" stroke-width="2.5"/><circle cx="100" cy="74" r="9" fill="#fae29f" stroke="#fff6de" stroke-width="1.8"/><path d="M76 48 A32 32 0 0 0 124 48" fill="none" stroke="#f5d887" stroke-width="2.2"/>';
  if (tribes.includes('ky_si') || tribes.includes('xung_kich') || tribes.includes('phao_binh')) return '<path d="M68 104 L126 42 M126 42 L110 44 M126 42 L122 58 M76 74 A26 26 0 0 1 118 98" fill="none" stroke="#fff6de" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="96" cy="84" r="8" fill="rgba(250,226,159,0.3)" stroke="#f5d887" stroke-width="2"/>';
  if ((Number(cardDef?.level) || 0) >= 6 || tribes.includes('danh_tuong') || tribes.includes('vuong_trieu') || subs.includes('ritual')) {
    return '<path d="M72 56 C82 40 90 50 100 34 C110 50 118 40 128 56 L120 66 H80 Z" fill="rgba(245,216,135,0.34)" stroke="#f5d887" stroke-width="2.3"/><path d="M100 58 L107 78 L100 112 L93 78 Z M78 78 H122" fill="#fae29f" stroke="#fff6de" stroke-width="2.5" stroke-linejoin="round"/>';
  }
  return '<path d="M62 102 L86 72 L100 88 L118 66 L138 102" fill="none" stroke="#f5d887" stroke-width="2.2" stroke-linejoin="round"/><path d="M100 38 L107 62 L100 104 L93 62 Z M80 68 H120" fill="#fae29f" stroke="#fff6de" stroke-width="2.5" stroke-linecap="round"/>';
}

const emblemTplCache = new Map();

export function createDongSonEmblemSvg(cardDef) {
  const gradId = `ds-grad-${++svgGradientSeq}`;
  const label = tr('Minh họa Đông Sơn', 'Dong Son Artwork');
  const ck = `${cardDef?.id || 'default'}:${label}`;
  let tpl = emblemTplCache.get(ck);
  if (!tpl) {
    const elKey = getElementKey(cardDef);
    const pal = ART_PALETTES[elKey] || ART_PALETTES.tho;
    const seed = hashCardSeed(cardDef?.id);
    const rays = Array.from({ length: 12 }, (_, i) =>
      `<polygon points="100,12 104,44 96,44" fill="${pal.ray}" fill-opacity="0.56" transform="rotate(${i * 30 + (seed % 15)} 100 74)" />`
    ).join('');
    const sparks = Array.from({ length: 5 }, (_, i) => {
      const x = 22 + ((seed >> (i * 4)) % 156);
      const y = 16 + ((seed >> (i * 5 + 2)) % 88);
      return `<circle cx="${x}" cy="${y}" r="${1.3 + (i % 3) * 0.7}" fill="#fff8d6" fill-opacity="0.72" />`;
    }).join('');
    tpl = `<svg class="hk-emblem" viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${label}"><defs><radialGradient id="__G__" cx="50%" cy="44%" r="68%"><stop offset="0%" stop-color="${pal.bg1}"/><stop offset="100%" stop-color="${pal.bg2}"/></radialGradient></defs><rect width="200" height="150" fill="url(#__G__)"/>${getElementBackdrop(elKey, pal)}<g>${rays}</g><circle cx="100" cy="74" r="44" fill="none" stroke="${pal.ray}" stroke-width="1.8" stroke-opacity="0.58"/><circle cx="100" cy="74" r="34" fill="rgba(20,5,6,0.46)" stroke="#f5d887" stroke-width="2.2"/>${getHeroMotifMarkup(cardDef, pal.ray)}<g>${sparks}</g></svg>`;
    emblemTplCache.set(ck, tpl);
  }
  return tpl.replaceAll('__G__', gradId);
}

export function attachCardArt(artBox, cardDef) {
  if (typeof document === 'undefined' || !artBox || !cardDef?.art || !CUSTOM_CARD_ART_IDS.has(cardDef.id) || missingArtPaths.has(cardDef.art)) return;
  const img = document.createElement('img');
  img.src = cardDef.art;
  img.alt = cardDef.name || '';
  img.loading = 'lazy';
  img.addEventListener('error', () => {
    missingArtPaths.add(cardDef.art);
    img.remove();
  }, { once: true });
  artBox.appendChild(img);
}

export function renderCardDetail(container, cardDef, options = {}) {
  if (!container) return;
  const key = `${cardDef?.id || ''}:${getLang()}`;
  if (container.dataset && container.dataset.lastCardKey === key && container.innerHTML && options.force !== true) return;
  const artSvg = cardDef ? createDongSonEmblemSvg(cardDef) : '';
  container.innerHTML = renderFullTcgCardHtml(cardDef, artSvg, getCardFrameClass(cardDef), options);
  if (cardDef && CUSTOM_CARD_ART_IDS.size > 0) attachCardArt(container.querySelector('.scroll-art-frame'), cardDef);
  if (container.dataset) container.dataset.lastCardKey = key;
}

export function createCardBackSvg(theme = 'self', cls = 'stack-back-svg', sleeveOverride = null) {
  const isExtra = theme === 'extra';
  const isOpp = theme === 'opp';
  const sleeve = isExtra ? 'tu_kim' : isOpp ? 'opp_default' : (sleeveOverride || activeSleeveTheme);
  const gid = `cb-bg-${++svgGradientSeq}`;
  const sleeveDef = getSleeveById(sleeve);
  if (sleeveDef?.img) {
    const cid = `cb-img-${++svgGradientSeq}`;
    const bdr = sleeveDef.border || '#f5d887';
    return `<svg class="${cls} imperial-back-${theme}" viewBox="0 0 100 140" preserveAspectRatio="none" role="img" aria-hidden="true">
      <defs><clipPath id="${cid}"><rect x="3" y="3" width="94" height="134" rx="3.5" /></clipPath></defs>
      <rect width="100" height="140" rx="5" fill="#1d0709" />
      <g clip-path="url(#${cid})"><image href="${sleeveDef.img}" x="2.5" y="2.5" width="95" height="135" preserveAspectRatio="xMidYMid slice" /></g>
      <rect x="2.2" y="2.2" width="95.6" height="135.6" rx="4.5" fill="none" stroke="${bdr}" stroke-width="2.2" />
      <rect x="5.2" y="5.2" width="89.6" height="129.6" rx="2.8" fill="none" stroke="#ffe8a8" stroke-width="0.85" stroke-opacity="0.65" />
    </svg>`;
  }
  const palMap = {
    tu_kim:      { c1: '#592372', c2: '#2d0e40', c3: '#180624', outer: '#d9a8ff', inner: '#f3dcff', rim: '#7b399c' },
    ngoc_bich:   { c1: '#1c6d56', c2: '#0f3b30', c3: '#071d18', outer: '#7ef0cc', inner: '#d4fff0', rim: '#2ea07e' },
    opp_default: { c1: '#6e1116', c2: '#38070a', c3: '#1c0305', outer: '#d69748', inner: '#f5cb8c', rim: '#8f2424' },
    trong_dong:  { c1: '#8e1712', c2: '#4d0a09', c3: '#260405', outer: '#f5d887', inner: '#ffebb0', rim: '#b83224' }
  };
  const pal = palMap[sleeve] || palMap.trong_dong;
  return `<svg class="${cls} imperial-back-${theme}" viewBox="0 0 100 140" preserveAspectRatio="none" role="img" aria-hidden="true">
    <defs><radialGradient id="${gid}" cx="50%" cy="50%" r="65%"><stop offset="0%" stop-color="${pal.c1}" /><stop offset="62%" stop-color="${pal.c2}" /><stop offset="100%" stop-color="${pal.c3}" /></radialGradient></defs>
    <rect width="100" height="140" rx="5" fill="${pal.c3}" />
    <rect x="3" y="3" width="94" height="134" rx="4" fill="url(#${gid})" stroke="${pal.outer}" stroke-width="2.2" />
    <rect x="6.5" y="6.5" width="87" height="127" rx="2.6" fill="none" stroke="${pal.inner}" stroke-width="0.9" stroke-opacity="0.72" />
    <path d="M10 18 V10 H18 M90 18 V10 H82 M10 122 V130 H18 M90 122 V130 H82" fill="none" stroke="${pal.inner}" stroke-width="1.35" stroke-linecap="round" />
    <line x1="16" y1="21" x2="84" y2="21" stroke="${pal.outer}" stroke-width="0.8" stroke-opacity="0.55" />
    <line x1="16" y1="119" x2="84" y2="119" stroke="${pal.outer}" stroke-width="0.8" stroke-opacity="0.55" />
    <polygon points="50,13 54,17 50,21 46,17" fill="${pal.inner}" fill-opacity="0.82" />
    <polygon points="50,119 54,123 50,127 46,123" fill="${pal.inner}" fill-opacity="0.82" />
    <circle cx="50" cy="70" r="41" fill="${pal.c3}" fill-opacity="0.34" stroke="${pal.rim}" stroke-width="1.1" stroke-opacity="0.6" />
    <image href="./assets/trong_dong_emblem.png" x="8" y="28" width="84" height="84" preserveAspectRatio="xMidYMid meet" />
  </svg>`;
}

export function renderMiniCardHtml(cardDef, options = {}) {
  if (!cardDef) return '';
  return renderMiniTcgCardHtml(cardDef, createDongSonEmblemSvg(cardDef), options);
}

export function renderPhysicalPile(el, { count = 0, label, kind = 'selfDeck', topCardDef = null, glow = false, tooltip = '', onClick = null }) {
  if (!el) return;
  const isGrave = kind === 'selfGrave' || kind === 'oppGrave';
  const isExtra = kind === 'selfExtra' || kind === 'oppExtra';
  el.classList?.toggle?.('is-inspectable', Boolean(onClick && (isGrave || isExtra)));
  const isOpp = kind.startsWith('opp');
  const tag = onClick ? 'button' : 'div';
  const typeAttr = onClick ? ' type="button"' : '';
  const aria = `${escapeHtml(label)}: ${count}`;
  const sideCls = isOpp ? 'opp-side' : 'self-side';
  const titleAttr = onClick ? ` title="${escapeHtml(tooltip || tr(`Nhấp để xem ${label} (${count})`, `Click to inspect ${label} (${count})`))}"` : '';

  if (count <= 0) {
    el.innerHTML = `<${tag}${typeAttr} class="pile-zone-empty ${sideCls}${glow ? ' grave-glow' : ''}" aria-label="${aria}"${titleAttr}><span class="pile-empty-title">${escapeHtml(label)}</span></${tag}>`;
    if (onClick) el.firstElementChild?.addEventListener('click', onClick);
    return;
  }

  const layers = isExtra ? Math.min(5, Math.max(1, Math.ceil(count / 3))) : Math.min(8, Math.max(1, Math.ceil(count / 5)));
  const depthStep = layers <= 2 ? 'depth-sm' : layers <= 5 ? 'depth-md' : 'depth-lg';
  const topFaceHtml = isGrave && topCardDef
    ? `<div class="stack-grave-card ${getCardFrameClass(topCardDef)}">${renderMiniCardHtml(topCardDef, { showStats: true, showMeta: false, compact: false })}</div>`
    : createCardBackSvg(isExtra ? 'extra' : (isOpp ? 'opp' : 'self'), 'stack-back-svg');

  el.innerHTML = `<${tag}${typeAttr} class="card-stack-pile ${sideCls} ${depthStep}${isGrave ? ' is-grave' : ''}${isExtra ? ' is-extra' : ''}${glow ? ' grave-glow' : ''}" style="--stack-layers:${layers}" aria-label="${aria}"${titleAttr}><span class="card-stack-body" aria-hidden="true">${topFaceHtml}</span><span class="stack-count-badge">${count}</span></${tag}>`;
  if (isGrave && topCardDef) attachCardArt(el.querySelector('.mini-card-art'), topCardDef);
  if (onClick) el.firstElementChild?.addEventListener('click', onClick);
}
