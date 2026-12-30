// Pop-up trực quan giữa màn hình cho mọi bước chọn bài khi kích hoạt Phép / Bẫy / Kỹ năng (dùng chung 1vs1 & 2vs2)

import { getCardDef } from '../data/cards.js';
import { getCardDisplay, getCardTypeLabelL, tr } from '../i18n.js';
import { getEffectiveStats } from '../engine/effects.js';
import { getTagEffectiveStats } from '../engine/tag_effects.js';
import { hasSameEquipAttached, isEquipSpellDef } from '../engine/card_mechanics.js';
import { TAG_SEAT_LABELS, teamOf } from '../engine/tag_state.js';
import { attachCardArt, createCardBackSvg, escapeHtml, getCardFrameClass, renderMiniCardHtml } from './cardview.js';
import { safeCardName } from './log.js';

export const BOARD_PICKER_PENDING_TYPES = Object.freeze(new Set([
  'SELECT_COST_TRIBUTE', 'SELECT_COST_DISCARD', 'SELECT_COST_FIELD_GRAVE',
  'SELECT_EFFECT_DISCARD', 'DISCARD_HAND_LIMIT',
  'SELECT_TARGET', 'SELECT_HAND_SUMMON',
  'SELECT_TRIBUTE', 'SELECT_OPP_TRIBUTE', 'BATTLE_REPLAY'
]));

function locateCardInfo(viewState, uid, viewer, is2v2) {
  if (!viewState || !uid) return null;
  const myT = is2v2 ? teamOf(viewer) : viewer;
  const checkBoard = (board, isAlly, teamOrSeat) => {
    const mons = board?.monsters || [];
    for (let i = 0; i < mons.length; i++) {
      const m = mons[i];
      if (m && m.uid === uid) {
        const hid = Boolean(m.hidden), def = hid ? null : getCardDef(m.id);
        const st = !hid && def ? (is2v2 ? getTagEffectiveStats(viewState, m) : getEffectiveStats(viewState, m)) : null;
        const who = is2v2 ? (TAG_SEAT_LABELS[m.controller ?? m.owner] || '') : (isAlly ? tr('Sân mình', 'Yours') : tr('Địch', 'Opp'));
        const pos = !m.faceUp ? tr('Úp', 'Set') : (m.position === 'DEF' ? tr('Thủ', 'DEF') : tr('Công', 'ATK'));
        return { card: m, def, hidden: hid, isAlly, tag: `${who} · ${tr('Ô', 'S')}${i + 1} (${pos})`, statText: st ? `${st.atk}/${st.def}` : '' };
      }
    }
    const spells = board?.spells || [];
    for (let i = 0; i < spells.length; i++) {
      const s = spells[i];
      if (s && s.uid === uid) {
        const hid = Boolean(s.hidden), def = hid ? null : getCardDef(s.id);
        const who = is2v2 ? (TAG_SEAT_LABELS[s.controller ?? s.owner] || '') : (isAlly ? tr('Sân mình', 'Yours') : tr('Địch', 'Opp'));
        return { card: s, def, hidden: hid, isAlly, tag: `${who} · ${tr('P/B', 'S/T')}${i + 1}${!s.faceUp ? ` (${tr('Úp', 'Set')})` : ''}`, statText: '' };
      }
    }
    if (board?.field && board.field.uid === uid) {
      const f = board.field, hid = Boolean(f.hidden), def = hid ? null : getCardDef(f.id);
      const who = is2v2 ? (TAG_SEAT_LABELS[f.controller ?? f.owner] || '') : (isAlly ? tr('Sân mình', 'Yours') : tr('Địch', 'Opp'));
      return { card: f, def, hidden: hid, isAlly, tag: `${who} · ${tr('M.Trường', 'Field')}${!f.faceUp ? ` (${tr('Úp', 'Set')})` : ''}`, statText: '' };
    }
    return null;
  };
  if (is2v2) {
    for (const t of [myT, 1 - myT]) { const hit = checkBoard(viewState.teams?.[t], t === myT, t); if (hit) return hit; }
  } else {
    for (const pIdx of [viewer, 1 - viewer]) { const hit = checkBoard(viewState.players?.[pIdx], pIdx === viewer, pIdx); if (hit) return hit; }
  }
  for (let s = 0; s < (viewState.players?.length || 0); s++) {
    const h = (viewState.players[s]?.hand || []).find((c) => c && c.uid === uid);
    if (h) {
      const hid = Boolean(h.hidden), def = hid ? null : getCardDef(h.id);
      return { card: h, def, hidden: hid, isAlly: is2v2 ? teamOf(s) === myT : s === viewer, tag: tr('Trên tay', 'Hand'), statText: '' };
    }
    const g = (viewState.players[s]?.grave || []).find((c) => c && c.uid === uid);
    if (g) {
      const hid = Boolean(g.hidden), def = hid ? null : getCardDef(g.id);
      return { card: g, def, hidden: hid, isAlly: is2v2 ? teamOf(s) === myT : s === viewer, tag: tr('Trong Mộ', 'GY'), statText: '' };
    }
  }
  return null;
}

function getSourceCardName(viewState, pending, viewer, is2v2) {
  const cid = pending?.activation?.cardId || pending?.cardId
    || (pending?.cardUid ? locateCardInfo(viewState, pending.cardUid, viewer, is2v2)?.def?.id : null);
  return cid ? safeCardName(cid) : '';
}

function collectDuplicateEquipBlocked(viewState, pending, viewer, is2v2) {
  if (pending?.type !== 'SELECT_TARGET') return [];
  const equipId = pending.activation?.cardId;
  if (!isEquipSpellDef(getCardDef(equipId))) return [];
  const validSet = new Set(pending.validTargetUids || []);
  const spec = pending.specs?.[pending.specIdx || 0] || {};
  const myT = is2v2 ? teamOf(viewer) : viewer;
  const boards = spec.side === 'opp'
    ? [is2v2 ? viewState.teams?.[1 - myT] : viewState.players?.[1 - viewer]]
    : spec.side === 'self'
      ? [is2v2 ? viewState.teams?.[myT] : viewState.players?.[viewer]]
      : (is2v2 ? (viewState.teams || []) : (viewState.players || []));
  const blocked = [];
  for (const b of boards) {
    for (const m of b?.monsters || []) {
      if (m && m.faceUp && !m.hidden && !validSet.has(m.uid) && hasSameEquipAttached(viewState, m, equipId, is2v2)) {
        blocked.push({ uid: m.uid, equipId, monsterId: m.id, allEquipped: false });
      }
    }
  }
  return blocked;
}

function makeBtn(label, cls, onClick) {
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = cls; btn.textContent = label;
  btn.addEventListener('click', onClick);
  return btn;
}

function buildVisualCardTile(info, btnLabel, btnCls, onInspect, onPick, extraCls = '') {
  const wrap = document.createElement('div');
  wrap.className = `picker-item${extraCls ? ` ${extraCls}` : ''}`;
  const cardBtn = document.createElement('button');
  cardBtn.type = 'button';
  const def = info?.def || null;
  const tagHtml = info?.tag ? `<span class="picker-card-tag">${escapeHtml(info.tag)}</span>` : '';

  if (info?.hidden || !def) {
    cardBtn.className = 'picker-card-visual picker-card-back';
    cardBtn.innerHTML = `${tagHtml}${createCardBackSvg('opp', 'picker-back-svg')}<span class="picker-back-label">${escapeHtml(tr('Lá úp đối thủ', 'Face-down'))}</span>`;
  } else {
    cardBtn.className = `picker-card-visual ${getCardFrameClass(def)}`;
    cardBtn.innerHTML = `${tagHtml}${renderMiniCardHtml(def, { showStats: true, showMeta: true })}`;
    attachCardArt(cardBtn.querySelector('.mini-card-art'), def);
  }
  const inspect = () => onInspect?.(def, info?.tag || '', info?.card?.uid || null);
  cardBtn.addEventListener('mouseenter', inspect);
  cardBtn.addEventListener('click', inspect);
  wrap.appendChild(cardBtn);
  wrap.appendChild(makeBtn(btnLabel, btnCls, onPick));
  return wrap;
}

export function renderActionPickerPopup(overlayEl, { viewState, legalActions, viewer, is2v2 = false, handlers = {} }) {
  const p = viewState?.pending;
  if (!overlayEl || !p || p.waiting || !BOARD_PICKER_PENDING_TYPES.has(p.type)) return false;
  const acts = Array.isArray(legalActions) ? legalActions : [];
  const srcName = getSourceCardName(viewState, p, viewer, is2v2);
  const chosen = p.currentSpecSelected ? p.currentSpecSelected.length : (p.selectedUids?.length || 0);
  const need = p.required || p.count || 1;

  const tgtSpec = p.type === 'SELECT_TARGET' ? (p.specs?.[p.specIdx || 0] || {}) : null;
  const tgtTitle = tgtSpec?.side === 'opp'
    ? tr(`Chọn mục tiêu bên ĐỐI THỦ (${chosen}/${need})`, `Select OPPONENT Target (${chosen}/${need})`)
    : tgtSpec?.side === 'self'
      ? tr(`Chọn mục tiêu bên PHE MÌNH (${chosen}/${need})`, `Select ALLY Target (${chosen}/${need})`)
      : tr(`Chọn mục tiêu hợp lệ trên sân (${chosen}/${need})`, `Select Valid Field Target (${chosen}/${need})`);
  const specMap = {
    SELECT_COST_TRIBUTE: [srcName || tr('Chi phí kích hoạt', 'Activation Cost'), tr(`Chọn Quái trên sân để Hiến tế (${chosen}/${need})`, `Select Monster(s) to Tribute (${chosen}/${need})`), 'SELECT_COST_TRIBUTE', 'targetUid', tr('Hiến tế', 'Tribute'), 'btn btn-vermilion prompt-btn-sm'],
    SELECT_COST_DISCARD: [srcName || tr('Chi phí kích hoạt', 'Activation Cost'), tr(`Chọn lá trên tay để bỏ trả chi phí (${chosen}/${need})`, `Discard Card(s) from Hand for Cost (${chosen}/${need})`), 'SELECT_COST_DISCARD', 'cardUid', tr('Bỏ lá này', 'Discard'), 'btn btn-danger prompt-btn-sm'],
    SELECT_COST_FIELD_GRAVE: [srcName || tr('Chi phí kích hoạt', 'Activation Cost'), tr(`Chọn lá khác trên sân gửi xuống Mộ (${chosen}/${need})`, `Send Other Field Card(s) to GY (${chosen}/${need})`), 'SELECT_COST_FIELD_GRAVE', 'targetUid', tr('Gửi xuống Mộ', 'Send to GY'), 'btn btn-vermilion prompt-btn-sm'],
    SELECT_EFFECT_DISCARD: [srcName || tr('Hiệu ứng bỏ bài', 'Effect Discard'), tr(`Chọn ${need} lá trên tay để bỏ xuống Mộ`, `Select ${need} Card(s) in Hand to Discard`), 'SELECT_EFFECT_DISCARD', 'cardUid', tr('Bỏ lá này', 'Discard'), 'btn btn-danger prompt-btn-sm'],
    DISCARD_HAND_LIMIT: [tr('Giới hạn 7 lá trên tay', 'Hand Limit (7 Cards)'), tr(`Cần bỏ ${need} lá thừa xuống Mộ trước khi kết thúc lượt`, `Discard ${need} Excess Card(s) to End Turn`), is2v2 ? 'DISCARD_HAND_LIMIT' : 'SELECT_DISCARD', 'cardUid', tr('Bỏ lá này', 'Discard'), 'btn btn-danger prompt-btn-sm'],
    SELECT_TARGET: [srcName || tr('Chọn mục tiêu', 'Select Target'), tgtTitle, 'SELECT_TARGET', 'targetUid', tr('Chọn mục tiêu', 'Select Target'), 'btn btn-gold prompt-btn-sm'],
    SELECT_HAND_SUMMON: [srcName || tr('Triệu hồi Đặc biệt', 'Special Summon'), tr('Chọn quái trên tay để Triệu hồi Đặc biệt', 'Choose a Monster in Hand to Special Summon'), 'SELECT_HAND_SUMMON', 'cardUid', tr('Triệu hồi Đ.Biệt', 'Special Summon'), 'btn btn-gold prompt-btn-sm'],
    SELECT_TRIBUTE: [srcName || tr('Triệu hồi Hiến tế', 'Tribute Summon'), tr(`Chọn Quái trên sân để Hiến tế (${chosen}/${need})`, `Select Tribute Monster(s) (${chosen}/${need})`), 'SELECT_TRIBUTE', 'targetUid', tr('Chọn hiến tế', 'Tribute'), 'btn btn-vermilion prompt-btn-sm'],
    SELECT_OPP_TRIBUTE: [srcName || tr('Hiến tế Quái đối thủ', 'Tribute Opponent Monster'), tr(`Chọn Quái ĐỐI THỦ để Hiến tế (${chosen}/${need})`, `Select OPPONENT Monster(s) to Tribute (${chosen}/${need})`), 'SELECT_OPP_TRIBUTE', 'targetUid', tr('Hiến tế địch', 'Tribute Opp'), 'btn btn-vermilion prompt-btn-sm'],
    BATTLE_REPLAY: [tr('Đánh lại (Battle Replay)', 'Battle Replay'), tr('Số lượng quái địch thay đổi — chọn mục tiêu mới hoặc Hủy', 'Enemy monsters changed — select a new target or Cancel'), 'REPLAY_ATTACK', 'targetUid', tr('Tấn công', 'Attack'), 'btn btn-vermilion prompt-btn-sm']
  };
  const cfg = specMap[p.type];
  if (!cfg) return false;
  const [kickerTxt, titleTxt, actType, uidKey, btnLbl, btnCls] = cfg;

  const pickActs = acts.filter((a) => a.type === actType && a[uidKey] !== null && a[uidKey] !== undefined);
  const directReplays = p.type === 'BATTLE_REPLAY' ? acts.filter((a) => a.type === 'REPLAY_ATTACK' && a.targetUid === null) : [];
  const cancelAct = acts.find((a) => a.type === 'CANCEL_PENDING' || a.type === 'CANCEL_ATTACK') || null;
  const skipAct = acts.find((a) => a.type === 'SKIP_PENDING') || null;
  if (pickActs.length === 0 && directReplays.length === 0 && !cancelAct && !skipAct) return false;

  const frame = document.createElement('div');
  frame.className = 'effect-popup-frame action-picker-frame';
  frame.setAttribute('role', 'dialog');
  frame.setAttribute('aria-label', titleTxt);

  const inner = document.createElement('div');
  inner.className = 'effect-popup-inner';
  frame.appendChild(inner);

  const topRow = document.createElement('div');
  topRow.className = 'picker-top-bar';
  topRow.innerHTML = `<span class="dup-equip-kicker">${escapeHtml(kickerTxt)}</span>`;
  const peekBtn = makeBtn(tr('Xem sân', 'Peek Field'), 'btn btn-bronze picker-peek-btn', () => {
    overlayEl.classList.add('is-picker-minimized');
  });
  topRow.appendChild(peekBtn);
  inner.appendChild(topRow);

  const h = document.createElement('h3');
  h.className = 'prompt-title';
  h.textContent = titleTxt;
  inner.appendChild(h);

  const previewBar = document.createElement('div');
  previewBar.className = 'picker-preview-bar hidden';
  const showPrev = (def, tag = '', uid = null) => {
    if (uid) handlers.onSelectCard?.(uid);
    if (!def) { previewBar.classList.add('hidden'); return; }
    handlers.onInspectDef?.(def);
    const v = getCardDisplay(def);
    const stat = v.kind === 'monster' ? `${tr('Cấp', 'Lv')} ${v.level} · ${v.atk}/${v.def}` : getCardTypeLabelL(v);
    previewBar.classList.remove('hidden');
    previewBar.innerHTML = `<div class="zone-prev-head"><strong>${escapeHtml(v.name)}${tag ? ` · ${escapeHtml(tag)}` : ''}</strong><span>${escapeHtml(stat)}</span></div><p class="zone-prev-text">${escapeHtml(v.text || '')}</p>`;
  };

  let firstInfo = null;
  const dupBlocked = collectDuplicateEquipBlocked(viewState, p, viewer, is2v2);
  if (pickActs.length > 0 || dupBlocked.length > 0) {
    const grid = document.createElement('div');
    grid.className = 'picker-grid';
    for (const act of pickActs) {
      const info = locateCardInfo(viewState, act[uidKey], viewer, is2v2);
      if (!firstInfo && info?.def) firstInfo = info;
      grid.appendChild(buildVisualCardTile(info, btnLbl, btnCls, showPrev, () => handlers.onAction?.(act)));
    }
    for (const blk of dupBlocked) {
      const info = locateCardInfo(viewState, blk.uid, viewer, is2v2);
      grid.appendChild(buildVisualCardTile(
        info, tr('Đã gắn trùng', 'Already Equipped'), 'btn btn-bronze prompt-btn-sm is-disabled is-clickable-info',
        showPrev, () => handlers.onDuplicateEquip?.(blk), 'is-dup-blocked'
      ));
    }
    inner.appendChild(grid);
  }

  if (directReplays.length > 0 || cancelAct || skipAct) {
    const foot = document.createElement('div');
    foot.className = 'pop-back-row';
    for (const dr of directReplays) {
      const seatTxt = is2v2 && typeof dr.targetPlayer === 'number' ? ` → ${TAG_SEAT_LABELS[dr.targetPlayer]}` : '';
      foot.appendChild(makeBtn(`${tr('Đánh trực tiếp', 'Direct Attack')}${seatTxt}`, 'btn btn-vermilion prompt-btn', () => handlers.onAction?.(dr)));
    }
    if (skipAct) foot.appendChild(makeBtn(tr('Bỏ qua', 'Skip'), 'btn btn-bronze prompt-btn', () => handlers.onAction?.(skipAct)));
    if (cancelAct) foot.appendChild(makeBtn(p.type === 'BATTLE_REPLAY' ? tr('Hủy đòn đánh', 'Cancel Attack') : tr('Hủy lựa chọn', 'Cancel'), 'btn btn-bronze prompt-btn', () => handlers.onAction?.(cancelAct)));
    inner.appendChild(foot);
  }

  inner.appendChild(previewBar);
  if (firstInfo?.def) showPrev(firstInfo.def, firstInfo.tag, null);

  const restoreBar = document.createElement('div');
  restoreBar.className = 'picker-restore-pill imperial-panel';
  restoreBar.appendChild(makeBtn(`▲ ${tr('Mở lại hộp chọn', 'Reopen Selection')}: ${titleTxt}`, 'btn btn-gold picker-restore-btn', () => {
    overlayEl.classList.remove('is-picker-minimized');
  }));

  overlayEl.classList.remove('is-picker-minimized');
  overlayEl.appendChild(frame);
  overlayEl.appendChild(restoreBar);
  return true;
}
