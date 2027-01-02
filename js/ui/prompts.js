// Hiển thị banner trạng thái, Pop-up giữa sân hỏi kích hoạt Phép/Bẫy/Kỹ năng & hộp chọn bài

import { getCardDef } from '../data/cards.js';
import { tr, getCardDisplay, getCardTypeLabelL, getPhaseLabel, getReasonLabel } from '../i18n.js';
import { attachCardArt, escapeHtml, getCardFrameClass, renderMiniCardHtml } from './cardview.js';
import { BATTLE_STEP_LABELS, PHASE_LABELS, REASON_LABELS, playerName, renderLog, safeCardName } from './log.js';
import { renderChainEffectPopup, renderChainStatusStrip, renderTriggerEffectPopup } from './effect_popup.js';
import { BOARD_PICKER_PENDING_TYPES, renderActionPickerPopup } from './action_picker.js';
import { dedupeByCardId } from './duel_ux.js';
import { collectGraveTargetGroups, renderGraveTargetPicker } from './grave_picker.js';

export { BATTLE_STEP_LABELS, PHASE_LABELS, REASON_LABELS, playerName, renderLog };

const makeBtn = (label, cls, onClick) => {
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = cls; btn.textContent = label;
  btn.addEventListener('click', onClick);
  return btn;
};

const addTitle = (parent, text) => {
  const h = document.createElement('h3'); h.className = 'prompt-title'; h.textContent = text;
  parent.appendChild(h);
};

function findCardId(viewState, viewer, uid, searchCardMap) {
  if (searchCardMap?.has(uid)) return searchCardMap.get(uid);
  const scan = (list) => (list || []).find((c) => c && !c.hidden && c.uid === uid)?.id;
  for (const idx of [viewer, 1 - viewer]) {
    const p = viewState.players[idx];
    const id = scan(p.hand) || scan(p.monsters) || scan(p.spells) || (p.field && !p.field.hidden && p.field.uid === uid ? p.field.id : null) || scan(p.grave);
    if (id) return id;
  }
  return null;
}

function actionLabel(action, viewState, viewer) {
  if (action.type === 'CHANGE_PHASE') {
    const label = getPhaseLabel(action.phase);
    return action.phase === 'EP' ? tr(`Kết thúc lượt (${label})`, `End Turn (${label})`) : tr(`Chuyển sang ${label} (${action.phase})`, `Go to ${label} (${action.phase})`);
  }
  if (action.type === 'CONTACT_FUSION') {
    const ex = viewState?.players?.[viewer]?.extra?.find((c) => c.uid === action.fusionUid);
    const nm = ex ? safeCardName(ex.id) : tr('Extra', 'Extra');
    return `${tr('Hợp thể Liên kết', 'Contact Fusion')}: ${nm}`;
  }
  if (action.type === 'ACTIVATE_EFFECT' && action.zone === 'grave') {
    const gc = viewState?.players?.[viewer]?.grave?.find((c) => c.uid === action.cardUid);
    return `${tr('Mộ', 'GY')}: ${gc ? safeCardName(gc.id) : tr('Kích hoạt', 'Activate')}`;
  }
  return action.type === 'CANCEL_PENDING' ? tr('Hủy lựa chọn', 'Cancel Selection') : action.type === 'END_TURN' ? tr('Kết thúc lượt', 'End Turn') : action.type === 'SURRENDER' ? tr('Đầu hàng', 'Surrender') : action.type;
}

function bannerTextForPending(p) {
  return p?.waiting ? tr(`Đang chờ ${playerName(p.player)} thao tác...`, `Waiting for ${playerName(p.player)}...`) : '';
}

export function renderBanner(ui, viewState, selectedAttackerUid) {
  if (!ui.statusBanner) return;
  if (viewState.winner !== null) {
    const result = viewState.winner === 'DRAW' ? tr('Ván đấu kết thúc với tỉ số hòa.', 'The duel ended in a draw.') : tr(`${playerName(viewState.winner)} giành chiến thắng!`, `${playerName(viewState.winner)} wins!`);
    ui.statusBanner.className = 'banner win';
    ui.statusBanner.textContent = `${result} ${tr('Lý do', 'Reason')}: ${getReasonLabel(viewState.winReason, REASON_LABELS)}.`;
    return;
  }
  const msg = viewState.pending ? bannerTextForPending(viewState.pending) : (viewState.phase === 'BP' && selectedAttackerUid ? tr('Đang chọn quái tấn công — bấm vào quái đối thủ để đánh.', 'Attacker selected — click an enemy monster to attack.') : '');
  ui.statusBanner.className = msg ? 'banner warn' : 'banner hidden';
  ui.statusBanner.textContent = msg;
}

function renderPickerItem(cardId, btnLabel, btnCls, uid, onSelect, onAction, tagText = '', onPreview = null) {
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
  const inspect = () => { onSelect?.(uid); onPreview?.(def, tagText); };
  cardBtn.addEventListener('mouseenter', inspect);
  cardBtn.addEventListener('click', inspect);
  wrap.appendChild(cardBtn);
  wrap.appendChild(makeBtn(btnLabel, btnCls, onAction));
  return wrap;
}

function createPickerPreviewBar() {
  const bar = document.createElement('div');
  bar.className = 'picker-preview-bar hidden';
  return {
    el: bar,
    update(def, tagText = '') {
      if (!def) return;
      const v = getCardDisplay(def);
      const stat = v.kind === 'monster' ? `${tr('Cấp', 'Lv')} ${v.level} · ${v.atk}/${v.def}` : getCardTypeLabelL(v);
      bar.classList.remove('hidden');
      bar.innerHTML = `<div class="zone-prev-head"><strong>${escapeHtml(v.name)}${tagText ? ` · ${escapeHtml(tagText)}` : ''}</strong><span>${escapeHtml(stat)}</span></div><p class="zone-prev-text">${escapeHtml(v.text || '')}</p>`;
    }
  };
}

function createPopupFrame(panel, ariaLabel) {
  const frame = document.createElement('div');
  frame.className = 'effect-popup-frame'; frame.setAttribute('role', 'dialog'); frame.setAttribute('aria-label', ariaLabel);
  const inner = document.createElement('div'); inner.className = 'effect-popup-inner';
  frame.appendChild(inner); panel.appendChild(frame);
  return inner;
}

export function renderInteractivePanel(ui, viewState, legalActions, viewer, handlers) {
  const panel = ui.promptPanel;
  const dock = ui.promptStripDock;
  if (!panel) return;
  panel.innerHTML = '';
  if (dock) { dock.innerHTML = ''; dock.classList.add('hidden'); }

  const p = viewState.pending;
  const links = viewState.chain?.length > 0 ? viewState.chain : (viewState.resolvingChain || []);
  const graveInfo = collectGraveTargetGroups(viewState, legalActions, viewer, { is2v2: false });
  const hasGraveTargets = graveInfo.totalTargets > 0;

  const showChainAsk = p?.type === 'CHAIN_RESPONSE' && !p.waiting;
  const showTrigger = p?.type === 'CONFIRM_TRIGGER' && !p.waiting;
  const showSearch = p?.type === 'SELECT_SEARCH' && !p.waiting;
  const showPosSelect = p?.type === 'SELECT_POSITION' && !p.waiting;
  const showOrderTop = p?.type === 'ORDER_TOP_DECK' && !p.waiting;
  const showFusionMon = p?.type === 'SELECT_FUSION_MONSTER' && !p.waiting;
  const showFusionMat = p?.type === 'SELECT_FUSION_MATERIAL' && !p.waiting;
  const showRitualMon = p?.type === 'SELECT_RITUAL_MONSTER' && !p.waiting;
  const showRitualTrib = p?.type === 'SELECT_RITUAL_TRIBUTE' && !p.waiting;
  const showActionPicker = Boolean(p && !p.waiting && BOARD_PICKER_PENDING_TYPES.has(p.type) && !(p.type === 'SELECT_TARGET' && hasGraveTargets));
  const hasCenterModal = showChainAsk || showTrigger || showSearch || showPosSelect || showOrderTop || showFusionMon || showFusionMat || showRitualMon || showRitualTrib || hasGraveTargets || showActionPicker;
  const hasStrip = !hasCenterModal && links.length > 0;

  if (!hasCenterModal && !hasStrip) {
    panel.className = 'prompt-panel hidden';
    return;
  }

  panel.className = `prompt-panel ${hasCenterModal ? 'prompt-mode-center' : 'prompt-mode-strip'}`;

  if (showChainAsk) {
    const activateActs = legalActions.filter((a) => a.type === 'ACTIVATE_EFFECT');
    const passAct = legalActions.find((a) => a.type === 'PASS_CHAIN') || null;
    renderChainEffectPopup(panel, viewState, activateActs, passAct, viewer, findCardId, handlers);
    return;
  }
  if (showTrigger) {
    const acc = legalActions.find((a) => a.type === 'ACCEPT_TRIGGER') || null;
    const dec = legalActions.find((a) => a.type === 'DECLINE_TRIGGER') || null;
    renderTriggerEffectPopup(panel, p.trigger, acc, dec, handlers);
    return;
  }
  if (showActionPicker) {
    if (!renderActionPickerPopup(panel, { viewState, legalActions, viewer, is2v2: false, handlers })) {
      panel.className = 'prompt-panel hidden';
    }
    return;
  }
  if (hasStrip) {
    renderChainStatusStrip(panel, links);
    return;
  }

  const host = createPopupFrame(panel, tr('Lựa chọn hiệu ứng lá bài', 'Card Effect Selection'));
  const preview = createPickerPreviewBar();
  const updatePreview = preview.update;
  let firstDef = null, firstTag = '';

  if (showSearch) {
    const sm = p.searchMode || 'hand';
    const sTitle = sm === 'deckSummon' ? tr('Triệu hồi Đặc biệt từ Bộ bài — chọn quái', 'Special Summon from Deck — choose a monster')
      : sm === 'handOrDeckSummon' ? tr('Triệu hồi Đặc biệt từ tay/Bộ bài — chọn quái', 'Special Summon from Hand/Deck — choose a monster')
      : sm === 'sendToGrave' ? tr('Chọn lá từ tay/Bộ bài để gửi vào Mộ', 'Choose a card from Hand/Deck to send to GY')
      : tr('Tìm bài trong Bộ bài — chọn lá bài cần lấy', 'Search Deck — choose a card');
    const sBtn = sm === 'sendToGrave' ? tr('Gửi vào Mộ', 'Send to GY')
      : (sm === 'deckSummon' || sm === 'handOrDeckSummon') ? tr('Triệu hồi Đ.Biệt', 'Special Summon')
      : tr('Lấy lên tay', 'Add to Hand');
    addTitle(host, sTitle);
    const grid = document.createElement('div'); grid.className = 'picker-grid';
    const searchActs = legalActions.filter((a) => a.type === 'SELECT_SEARCH');
    const candByUid = new Map((p?.candidates || []).map((c) => [c.uid, c]));
    for (const { item: act, count } of dedupeByCardId(searchActs, (a) => {
      const c = candByUid.get(a.cardUid);
      return `${handlers.searchCardMap?.get(a.cardUid) || c?.id || a.cardUid}:${c?.zone || 'deck'}`;
    })) {
      const c = candByUid.get(act.cardUid), cid = handlers.searchCardMap?.get(act.cardUid) || c?.id || act.cardUid;
      const zTag = c?.zone === 'hand' ? tr('Trên tay', 'Hand') : (sm === 'sendToGrave' || sm === 'handOrDeckSummon' ? tr('Bộ bài', 'Deck') : '');
      const tag = [zTag, count > 1 ? `×${count}` : ''].filter(Boolean).join(' · ');
      if (!firstDef) { firstDef = getCardDef(cid); firstTag = tag; }
      grid.appendChild(renderPickerItem(cid, sBtn, 'btn btn-gold prompt-btn-sm', act.cardUid, handlers.onSelectCard, () => handlers.onAction(act), tag, updatePreview));
    }
    host.appendChild(grid);
  }
  if (hasGraveTargets) {
    renderGraveTargetPicker(host, { viewState, legalActions, viewer, is2v2: false, inline: true, onSelectCard: (uid) => handlers.onSelectCard?.(uid), onAction: handlers.onAction });
    return;
  }
  if (showPosSelect) {
    addTitle(host, p.mode === 'changePosition' ? tr(`Chọn thế cho "${safeCardName(p.cardId)}"`, `Choose position for "${safeCardName(p.cardId)}"`) : tr(`Chọn thế triệu hồi "${safeCardName(p.cardId)}"`, `Choose summon position for "${safeCardName(p.cardId)}"`));
    const row = document.createElement('div'); row.className = 'prompt-actions';
    const posMeta = { ATK: [tr('Thế Công (ngửa)', 'Attack (Face-up)'), 'btn btn-vermilion prompt-btn'], DEF: [tr('Thế Thủ (ngửa)', 'Defense (Face-up)'), 'btn btn-gold prompt-btn'], SET: [tr('Thế Thủ (úp)', 'Face-down Defense'), 'btn btn-bronze prompt-btn'] };
    for (const act of legalActions.filter((a) => a.type === 'SELECT_POSITION')) {
      const [lbl, cls] = posMeta[act.position] || [act.position, 'btn btn-gold prompt-btn'];
      row.appendChild(makeBtn(lbl, cls, () => handlers.onAction(act)));
    }
    host.appendChild(row); firstDef = getCardDef(p.cardId);
  }
  if (showOrderTop) {
    addTitle(host, tr('Xếp thứ tự 2 lá trên cùng Bộ bài (lá #1 rút trước)', 'Reorder Top 2 Cards of Deck (Card #1 drawn first)'));
    const grid = document.createElement('div'); grid.className = 'picker-grid';
    (p.topCards || []).forEach((tc, idx) => {
      if (!firstDef) firstDef = getCardDef(tc.id);
      const tag = idx === 0 ? tr('Đỉnh #1', 'Top #1') : tr('Kế tiếp #2', 'Next #2');
      grid.appendChild(renderPickerItem(tc.id, tag, 'btn btn-bronze prompt-btn-sm', tc.uid, handlers.onSelectCard, () => {}, tag, updatePreview));
    });
    host.appendChild(grid);
    const row = document.createElement('div'); row.className = 'prompt-actions';
    const keep = legalActions.find((a) => a.type === 'ORDER_TOP_DECK' && a.order === 'keep');
    const swap = legalActions.find((a) => a.type === 'ORDER_TOP_DECK' && a.order === 'swap');
    if (keep) row.appendChild(makeBtn(tr('Giữ nguyên thứ tự', 'Keep Order'), 'btn btn-gold prompt-btn', () => handlers.onAction(keep)));
    if (swap) row.appendChild(makeBtn(tr('Đổi chỗ 2 lá', 'Swap Top 2'), 'btn btn-vermilion prompt-btn', () => handlers.onAction(swap)));
    host.appendChild(row);
  }
  const renderCandPicker = (title, cands, actionType, uidKey, btnLabel, tagFn) => {
    addTitle(host, title);
    const grid = document.createElement('div'); grid.className = 'picker-grid';
    const actMap = new Map(legalActions.filter((a) => a.type === actionType).map((a) => [a[uidKey], a]));
    for (const c of cands || []) {
      const act = actMap.get(c.uid); if (!act) continue;
      const t = tagFn ? tagFn(c) : ''; if (!firstDef) { firstDef = getCardDef(c.id); firstTag = t; }
      grid.appendChild(renderPickerItem(c.id, btnLabel, 'btn btn-gold prompt-btn-sm', c.uid, handlers.onSelectCard, () => handlers.onAction(act), t, updatePreview));
    }
    host.appendChild(grid);
  };
  const zoneTag = (z) => (z === 'hand' ? tr('Trên tay', 'Hand') : z === 'grave' ? tr('Trong Mộ', 'GY') : tr('Trên sân', 'Field'));
  if (showFusionMon) renderCandPicker(tr('Chọn quái Dung hợp từ Bộ bài Phụ', 'Choose Fusion Monster from Extra Deck'), p.candidates, 'SELECT_FUSION_MONSTER', 'fusionUid', tr('Triệu hồi Dung hợp', 'Fusion Summon'));
  if (showFusionMat) renderCandPicker(tr(`Chọn nguyên liệu Dung hợp: ${safeCardName(p.fusionId)}`, `Select Fusion Material: ${safeCardName(p.fusionId)}`), p.candidates, 'SELECT_FUSION_MATERIAL', 'materialUid', tr('Chọn nguyên liệu', 'Select Material'), (c) => zoneTag(c.zone));
  if (showRitualMon) renderCandPicker(tr('Chọn quái Nghi lễ trên tay để Triệu hồi', 'Choose a Ritual Monster in Hand'), p.candidates, 'SELECT_RITUAL_MONSTER', 'monsterUid', tr('Chọn Nghi lễ', 'Select Ritual'), (c) => `${tr('Cấp', 'Lv')} ${getCardDef(c.id)?.level || 0}`);
  if (showRitualTrib) renderCandPicker(tr(`Hiến tế Nghi lễ cho ${safeCardName(p.monsterId)} (${p.currentLevel || 0}/${p.requiredLevel || 0})`, `Ritual Tribute for ${safeCardName(p.monsterId)} (${p.currentLevel || 0}/${p.requiredLevel || 0})`), p.candidates, 'SELECT_RITUAL_TRIBUTE', 'tributeUid', tr('Hiến tế', 'Tribute'), (c) => `${tr('Cấp', 'Lv')} ${c.level || 0} · ${zoneTag(c.zone)}`);
  if (preview) { host.appendChild(preview.el); if (firstDef) preview.update(firstDef, firstTag); }
}

export function renderActions(ui, legalActions, handlers, viewState = null, viewer = 0) {
  if (!ui.actionButtons) return;
  ui.actionButtons.innerHTML = '';
  const p = viewState?.pending;
  const centerHandlesCancel = Boolean(p && !p.waiting && BOARD_PICKER_PENDING_TYPES.has(p.type));
  const buttons = legalActions.filter((a) => (a.type === 'CANCEL_PENDING' && !centerHandlesCancel) || a.type === 'END_TURN' || a.type === 'CONTACT_FUSION' || (a.type === 'ACTIVATE_EFFECT' && a.zone === 'grave'));
  ui.actionButtons.classList.toggle('hidden', buttons.length === 0);
  for (const action of buttons) {
    const cls = action.type === 'CANCEL_PENDING' ? 'btn btn-vermilion quick-act-btn' : 'btn btn-gold quick-act-btn';
    ui.actionButtons.appendChild(makeBtn(actionLabel(action, viewState, viewer), cls, () => handlers.onAction(action)));
  }
}
