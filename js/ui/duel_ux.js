// Trải nghiệm đấu trường mượt mà dùng chung 1vs1 & 2vs2: chuyển sân FLIP chậm rãi, Pop-up kích hoạt giữa màn hình & Cảnh báo trùng Trang bị

import { getCardDef } from '../data/cards.js';
import { getCardDisplay, getCardName, getCardTypeLabelL, tr } from '../i18n.js';
import { TAG_SEAT_LABELS, teamOf } from '../engine/tag_state.js';
import { attachCardArt, createDongSonEmblemSvg, escapeHtml, getCardFrameClass, renderMiniCardHtml } from './cardview.js';
import { BOARD_PICKER_PENDING_TYPES, renderActionPickerPopup } from './action_picker.js';
import { renderChainEffectPopup, renderTriggerEffectPopup } from './effect_popup.js';
import { collectGraveTargetGroups } from './grave_picker.js';
import { safeCardName } from './log.js';

const ARENA_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const prefersReducedMotion = () =>
  (typeof document !== 'undefined' && Boolean(document.body?.classList.contains('reduce-motion')))
  || (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

function readBox(el) {
  if (!el || typeof el.getBoundingClientRect !== 'function') return null;
  const r = el.getBoundingClientRect();
  return r && r.width > 40 && r.height > 20 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
}

export function captureArenaRects(rootEl) {
  if (!rootEl) return null;
  const mat = readBox(rootEl.querySelector('.brocade-mat'));
  const hand = readBox(rootEl.querySelector('.self-hand-dock'));
  return mat || hand ? { mat, hand } : null;
}

function runFlipAnim(el, keyframes, duration) {
  if (!el) return;
  try { el._arenaFlipAnim?.cancel?.(); } catch { /* bỏ qua */ }
  if (typeof el.animate !== 'function') return;
  el.style.willChange = 'transform, opacity';
  const anim = el.animate(keyframes, { duration, easing: ARENA_EASE, fill: 'none' });
  el._arenaFlipAnim = anim;
  const clear = () => { if (el._arenaFlipAnim === anim) { el._arenaFlipAnim = null; el.style.willChange = ''; } };
  anim.onfinish = clear; anim.oncancel = clear;
}

export function animateArenaResize(rootEl, prevRects, { durationMs = 780, speed = 1, handSwitched = false, turnSwitched = false } = {}) {
  if (!rootEl || !prevRects || prefersReducedMotion()) return false;
  const spd = Math.max(1, Number(speed) || 1);
  const dur = Math.max(260, Math.round(durationMs / (spd >= 4 ? 1.75 : spd >= 2 ? 1.28 : 1)));
  let animated = false;

  const matEl = rootEl.querySelector('.brocade-mat'), nextMat = readBox(matEl);
  if (matEl && prevRects.mat && nextMat) {
    const dx = (prevRects.mat.left + prevRects.mat.width / 2) - (nextMat.left + nextMat.width / 2);
    const dy = (prevRects.mat.top + prevRects.mat.height / 2) - (nextMat.top + nextMat.height / 2);
    if (Math.abs(dx) >= 2 || Math.abs(dy) >= 2 || Math.abs(nextMat.width - prevRects.mat.width) >= 4 || Math.abs(nextMat.height - prevRects.mat.height) >= 4) {
      const sx = clamp(prevRects.mat.width / nextMat.width, 0.65, 1.55);
      const sy = clamp(prevRects.mat.height / nextMat.height, 0.65, 1.55);
      matEl.style.transformOrigin = '50% 50%';
      runFlipAnim(matEl, [{ transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})` }, { transform: 'translate3d(0, 0, 0) scale(1, 1)' }], dur);
      animated = true;
    } else if (turnSwitched) {
      matEl.style.transformOrigin = '50% 50%';
      runFlipAnim(matEl, [{ transform: 'scale(0.992)', opacity: 0.94 }, { transform: 'scale(1)', opacity: 1 }], Math.round(dur * 0.82));
      animated = true;
    }
  }
  const handEl = rootEl.querySelector('.self-hand-dock'), nextHand = readBox(handEl);
  if (handEl && prevRects.hand && nextHand) {
    const dh = nextHand.height - prevRects.hand.height, dy = prevRects.hand.top - nextHand.top;
    if (handSwitched || Math.abs(dh) >= 8 || Math.abs(dy) >= 8) {
      const slideY = clamp(Math.abs(dy) >= 8 ? dy : (dh > 0 ? 22 : -14), -32, 36);
      runFlipAnim(handEl, [{ transform: `translate3d(0, ${slideY.toFixed(1)}px, 0) scale(0.985)`, opacity: handSwitched ? 0.35 : 0.72 }, { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 }], Math.round(dur * 0.96));
      animated = true;
    }
  }
  return animated;
}

export function dedupeByCardId(items, getId) {
  const byKey = new Map(), order = [];
  for (const item of items || []) {
    const id = getId(item);
    const key = id || `__u:${order.length}`;
    const existing = byKey.get(key);
    if (existing) existing.count += 1;
    else { const entry = { item, id, count: 1 }; byKey.set(key, entry); order.push(entry); }
  }
  return order;
}

export const TAG_CENTER_POPUP_TYPES = Object.freeze(new Set([
  'CONFIRM_TRIGGER', 'CHAIN_RESPONSE', 'SELECT_SEARCH', 'SELECT_FUSION_MONSTER',
  'SELECT_FUSION_MATERIAL', 'SELECT_RITUAL_MONSTER', 'SELECT_RITUAL_TRIBUTE',
  'ORDER_TOP_DECK', 'SELECT_OPPONENT', ...BOARD_PICKER_PENDING_TYPES
]));

export function findTagCardIdForPopup(viewState, viewerSeat, uid) {
  if (!viewState || !uid) return null;
  const myT = teamOf(viewerSeat);
  const scan = (list) => (list || []).find((c) => c && !c.hidden && c.uid === uid)?.id;
  for (const t of [myT, 1 - myT]) {
    const b = viewState.teams?.[t];
    if (!b) continue;
    const hit = scan(b.monsters) || scan(b.spells) || (b.field && !b.field.hidden && b.field.uid === uid ? b.field.id : null);
    if (hit) return hit;
  }
  for (const pl of viewState.players || []) {
    const hit = scan(pl?.hand) || scan(pl?.grave) || scan(pl?.extra);
    if (hit) return hit;
  }
  return null;
}

function makePopupBtn(label, cls, onClick) {
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = cls; btn.textContent = label;
  btn.addEventListener('click', onClick);
  return btn;
}

function createVisualPickerCard(cardId, btnLabel, tagText, onInspect, onPick) {
  const def = getCardDef(cardId);
  const wrap = document.createElement('div');
  wrap.className = 'picker-item';
  const cardBtn = document.createElement('button');
  cardBtn.type = 'button';
  cardBtn.className = `picker-card-visual ${getCardFrameClass(def)}`;
  const tagHtml = tagText ? `<span class="picker-card-tag">${escapeHtml(tagText)}</span>` : '';
  cardBtn.innerHTML = def
    ? `${tagHtml}${renderMiniCardHtml(def, { showStats: true, showMeta: true })}`
    : `${tagHtml}<span class="mini-card-head">${escapeHtml(safeCardName(cardId))}</span>`;
  if (def) attachCardArt(cardBtn.querySelector('.mini-card-art'), def);
  const preview = () => onInspect?.(def, tagText);
  cardBtn.addEventListener('mouseenter', preview);
  cardBtn.addEventListener('click', preview);
  wrap.appendChild(cardBtn);
  wrap.appendChild(makePopupBtn(btnLabel, 'btn btn-gold prompt-btn-sm', onPick));
  return wrap;
}

export function renderTagCenterPopup(overlayEl, viewState, legalActions, viewerSeat, handlers = {}, { animBusy = false } = {}) {
  if (!overlayEl) return false;
  overlayEl.innerHTML = '';
  const p = viewState?.pending;
  if (!p || p.waiting || !TAG_CENTER_POPUP_TYPES.has(p.type)) {
    overlayEl.className = 'prompt-panel hidden';
    return false;
  }

  const acts = Array.isArray(legalActions) ? legalActions : [];
  const waitCls = animBusy ? ' is-waiting-anim' : '';
  const showOverlay = () => { overlayEl.className = `prompt-panel prompt-mode-center${waitCls}`; };

  if (p.type === 'CONFIRM_TRIGGER') {
    const acc = acts.find((a) => a.type === 'ACCEPT_TRIGGER') || null, dec = acts.find((a) => a.type === 'DECLINE_TRIGGER') || null;
    if (!acc && !dec) { overlayEl.className = 'prompt-panel hidden'; return false; }
    showOverlay(); renderTriggerEffectPopup(overlayEl, p.trigger, acc, dec, handlers); return true;
  }
  if (p.type === 'CHAIN_RESPONSE') {
    const chainActs = acts.filter((a) => a.type === 'ACTIVATE_EFFECT'), passAct = acts.find((a) => a.type === 'PASS_CHAIN') || null;
    if (!passAct && chainActs.length === 0) { overlayEl.className = 'prompt-panel hidden'; return false; }
    showOverlay(); renderChainEffectPopup(overlayEl, viewState, chainActs, passAct, viewerSeat, findTagCardIdForPopup, handlers, { is2v2: true }); return true;
  }
  if (BOARD_PICKER_PENDING_TYPES.has(p.type)) {
    if (p.type === 'SELECT_TARGET' && collectGraveTargetGroups(viewState, acts, viewerSeat, { is2v2: true }).totalTargets > 0) {
      overlayEl.className = 'prompt-panel hidden'; return false;
    }
    if (renderActionPickerPopup(overlayEl, { viewState, legalActions: acts, viewer: viewerSeat, is2v2: true, handlers })) {
      showOverlay(); return true;
    }
    overlayEl.className = 'prompt-panel hidden'; return false;
  }

  showOverlay();
  const frame = document.createElement('div');
  frame.className = 'effect-popup-frame'; frame.setAttribute('role', 'dialog'); frame.setAttribute('aria-label', tr('Lựa chọn hiệu ứng lá bài', 'Card Effect Selection'));
  const inner = document.createElement('div'); inner.className = 'effect-popup-inner';
  frame.appendChild(inner); overlayEl.appendChild(frame);
  const title = document.createElement('h3'); title.className = 'prompt-title'; inner.appendChild(title);
  const previewBar = document.createElement('div'); previewBar.className = 'picker-preview-bar hidden';
  const showPrev = (def, tag = '') => {
    if (!def) return;
    const v = getCardDisplay(def);
    const stat = v.kind === 'monster' ? `${tr('Cấp', 'Lv')} ${v.level} · ${v.atk}/${v.def}` : getCardTypeLabelL(v);
    previewBar.classList.remove('hidden');
    previewBar.innerHTML = `<div class="zone-prev-head"><strong>${escapeHtml(v.name)}${tag ? ` · ${escapeHtml(tag)}` : ''}</strong><span>${escapeHtml(stat)}</span></div><p class="zone-prev-text">${escapeHtml(v.text || '')}</p>`;
    handlers.onInspectDef?.(def);
  };

  if (p.type === 'SELECT_OPPONENT') {
    title.textContent = tr('Chọn đối thủ chịu tác động hiệu ứng', 'Choose Target Opponent');
    const row = document.createElement('div'); row.className = 'pop-yesno-row';
    for (const act of acts.filter((a) => a.type === 'SELECT_OPPONENT')) {
      const opp = viewState.players?.[act.targetPlayer];
      row.appendChild(makePopupBtn(`${TAG_SEAT_LABELS[act.targetPlayer]} · ${opp?.name || ''} (${opp?.lp ?? 0} LP)`, 'pop-brush-btn pop-yes', () => handlers.onAction?.(act)));
    }
    inner.appendChild(row); return true;
  }
  if (p.type === 'ORDER_TOP_DECK') {
    title.textContent = tr('Xếp thứ tự 2 lá đỉnh Bộ bài (lá #1 rút trước)', 'Reorder Top 2 Cards of Deck (#1 drawn first)');
    const grid = document.createElement('div'); grid.className = 'picker-grid';
    (p.topCards || []).forEach((tc, i) => {
      const tag = i === 0 ? tr('Đỉnh #1', 'Top #1') : tr('Kế tiếp #2', 'Next #2');
      grid.appendChild(createVisualPickerCard(tc.id, tag, tag, showPrev, () => showPrev(getCardDef(tc.id), tag)));
    });
    inner.appendChild(grid);
    const row = document.createElement('div'); row.className = 'pop-yesno-row';
    const keep = acts.find((a) => a.type === 'ORDER_TOP_DECK' && a.order === 'keep'), swap = acts.find((a) => a.type === 'ORDER_TOP_DECK' && a.order === 'swap');
    if (keep) row.appendChild(makePopupBtn(tr('Giữ nguyên', 'Keep Order'), 'pop-brush-btn pop-yes', () => handlers.onAction?.(keep)));
    if (swap) row.appendChild(makePopupBtn(tr('Đổi chỗ 2 lá', 'Swap Top 2'), 'pop-brush-btn pop-no', () => handlers.onAction?.(swap)));
    inner.appendChild(row); inner.appendChild(previewBar);
    if (p.topCards?.[0]) showPrev(getCardDef(p.topCards[0].id), tr('Đỉnh #1', 'Top #1'));
    return true;
  }

  const sm = p.searchMode || 'hand';
  const searchHead = sm === 'deckSummon' ? tr('Triệu hồi Đặc biệt từ Bộ bài — chọn quái', 'Special Summon from Deck — choose a monster')
    : sm === 'handOrDeckSummon' ? tr('Triệu hồi Đặc biệt từ tay/Bộ bài — chọn quái', 'Special Summon from Hand/Deck — choose a monster')
    : sm === 'sendToGrave' ? tr('Chọn lá từ tay/Bộ bài để gửi vào Mộ', 'Choose a card from Hand/Deck to send to GY')
    : tr('Tìm bài trong Bộ bài — chọn lá cần lấy', 'Search Deck — choose a card');
  const searchBtn = sm === 'sendToGrave' ? tr('Gửi vào Mộ', 'Send to GY') : (sm === 'deckSummon' || sm === 'handOrDeckSummon') ? tr('Triệu hồi Đ.Biệt', 'Special Summon') : tr('Lấy lên tay', 'Add to Hand');
  const cfg = {
    SELECT_SEARCH: [searchHead, 'SELECT_SEARCH', 'cardUid', searchBtn, (c) => (c.zone === 'hand' ? tr('Trên tay', 'Hand') : (sm === 'sendToGrave' || sm === 'handOrDeckSummon' ? tr('Bộ bài', 'Deck') : ''))],
    SELECT_FUSION_MONSTER: [tr('Chọn quái Dung hợp từ Bộ bài Phụ', 'Choose Fusion Monster from Extra Deck'), 'SELECT_FUSION_MONSTER', 'fusionUid', tr('Triệu hồi Dung hợp', 'Fusion Summon'), null],
    SELECT_FUSION_MATERIAL: [tr(`Chọn nguyên liệu Dung hợp: ${safeCardName(p.fusionId)}`, `Select Fusion Material: ${safeCardName(p.fusionId)}`), 'SELECT_FUSION_MATERIAL', 'materialUid', tr('Chọn nguyên liệu', 'Select Material'), (c) => (c.zone === 'hand' ? tr('Trên tay', 'Hand') : c.zone === 'grave' ? tr('Trong Mộ', 'GY') : tr('Trên sân', 'Field'))],
    SELECT_RITUAL_MONSTER: [tr('Chọn quái Nghi lễ trên tay để Triệu hồi', 'Choose a Ritual Monster in Hand'), 'SELECT_RITUAL_MONSTER', 'monsterUid', tr('Chọn Nghi lễ', 'Select Ritual'), (c) => `${tr('Cấp', 'Lv')} ${getCardDef(c.id)?.level || 0}`],
    SELECT_RITUAL_TRIBUTE: [tr(`Hiến tế Nghi lễ cho ${safeCardName(p.monsterId)} (${p.currentLevel || 0}/${p.requiredLevel || 0})`, `Ritual Tribute for ${safeCardName(p.monsterId)} (${p.currentLevel || 0}/${p.requiredLevel || 0})`), 'SELECT_RITUAL_TRIBUTE', 'tributeUid', tr('Hiến tế', 'Tribute'), (c) => `${tr('Cấp', 'Lv')} ${c.level || 0}`]
  }[p.type];

  if (cfg) {
    const [headTxt, actType, uidKey, btnLbl, tagFn] = cfg;
    title.textContent = headTxt;
    const grid = document.createElement('div'); grid.className = 'picker-grid';
    const actMap = new Map(acts.filter((a) => a.type === actType).map((a) => [a[uidKey], a]));
    const rawCands = (p.candidates || []).filter((c) => actMap.has(c.uid));
    const entries = p.type === 'SELECT_SEARCH'
      ? dedupeByCardId(rawCands, (c) => `${c.id}:${c.zone || 'deck'}`)
      : rawCands.map((item) => ({ item, id: item.id, count: 1 }));
    let firstDef = null, firstTag = '';
    for (const { item: c, count } of entries) {
      const act = actMap.get(c.uid);
      const baseTag = tagFn ? tagFn(c) : '';
      const tag = p.type === 'SELECT_SEARCH' ? [baseTag, count > 1 ? `×${count}` : ''].filter(Boolean).join(' · ') : baseTag;
      if (!firstDef) { firstDef = getCardDef(c.id); firstTag = tag; }
      grid.appendChild(createVisualPickerCard(c.id, btnLbl, tag, showPrev, () => handlers.onAction?.(act)));
    }
    inner.appendChild(grid);
    inner.appendChild(previewBar);
    if (firstDef) showPrev(firstDef, firstTag);
    return true;
  }
  overlayEl.className = 'prompt-panel hidden';
  return false;
}

export function openDuplicateEquipPopup(modalEl, { equipId, monsterId, allEquipped = false } = {}) {
  if (!modalEl || !equipId) return false;
  const eqDef = getCardDef(equipId), monDef = getCardDef(monsterId);
  const eqName = escapeHtml(eqDef ? getCardName(eqDef) : safeCardName(equipId));
  const monName = escapeHtml(monDef ? getCardName(monDef) : tr('quái vật này', 'this monster'));
  const close = () => { modalEl.classList.add('hidden'); modalEl.innerHTML = ''; };

  const bodyHtml = allEquipped
    ? tr(
      `Các quái vật hợp lệ trên sân (như <span class="pop-hi">${monName}</span>) đều đã được trang bị <span class="pop-hi">${eqName}</span> rồi.<br>Không thể trang bị trùng lá cùng tên — hãy chọn hoặc triệu hồi quái vật khác!`,
      `All eligible monsters on the field (such as <span class="pop-hi">${monName}</span>) are already equipped with <span class="pop-hi">${eqName}</span>.<br>Same-name Equip Spells cannot stack — summon or choose another monster!`
    )
    : tr(
      `Quái <span class="pop-hi">${monName}</span> đã được trang bị <span class="pop-hi">${eqName}</span> rồi (không cộng dồn trang bị cùng tên).<br>Không thể chọn lá bài này — vui lòng chọn một quái vật khác trên sân!`,
      `<span class="pop-hi">${monName}</span> is already equipped with <span class="pop-hi">${eqName}</span> (same-name Equip Spells do not stack).<br>You cannot select this monster — please pick a different monster!`
    );

  modalEl.innerHTML = '';
  const box = document.createElement('div');
  box.className = 'effect-popup-frame dup-equip-modal';
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', tr('Không thể chọn lá đã trang bị trùng', 'Duplicate Equip Blocked'));
  box.innerHTML = `<div class="effect-popup-inner">
    <span class="dup-equip-kicker">${tr('QUY TẮC TRANG BỊ', 'EQUIP RULE')}</span>
    <h3 class="prompt-title dup-equip-title">${tr('Không thể chọn lá bài này!', 'Cannot Select This Card!')}</h3>
    <div class="pop-preview-row">
      <div class="pop-card-chip ${getCardFrameClass(eqDef)}">
        <span class="pop-card-thumb">${eqDef ? createDongSonEmblemSvg(eqDef) : ''}</span>
        <span class="pop-card-info"><strong>${eqName}</strong><small>${tr('Không cộng dồn trùng tên trên 1 quái', 'No duplicate copy on 1 monster')}</small></span>
      </div>
    </div>
    <p class="pop-headline dup-equip-msg">${bodyHtml}</p>
    <div class="pop-back-row"><button type="button" class="pop-brush-btn pop-yes dup-equip-ok">${allEquipped ? tr('Đã hiểu', 'Got It') : tr('Chọn lá khác', 'Choose Another Card')}</button></div>
  </div>`;
  if (eqDef) attachCardArt(box.querySelector('.pop-card-thumb'), eqDef);
  box.querySelector('.dup-equip-ok')?.addEventListener('click', close);
  modalEl.onclick = (e) => { if (e.target === modalEl) close(); };
  modalEl.appendChild(box);
  modalEl.classList.remove('hidden');
  return true;
}
