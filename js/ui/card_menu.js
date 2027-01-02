// Menu hành động nổi khi click vào lá bài hợp lệ trên tay/sân (đóng bằng phím Escape hoặc click ngoài)

import { getCardDef } from '../data/cards.js';
import { getRequiredTributes } from '../engine/summon.js';
import { getRequiredTributesForState } from '../engine/card_mechanics.js';
import { getDisabledCardMenuItems } from '../engine/effect_inspect.js';
import { getCardDisplay, getCardName, getCardTypeLabelL, tr } from '../i18n.js';

export function buildCardMenuActions(cardUid, legalActions, ctx = {}) {
  if (!cardUid || !Array.isArray(legalActions)) return [];
  const items = [];
  const seen = new Set();
  const add = (key, label, cls, action, customHandler = null) => {
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ label, cls, action, customHandler });
  };

  for (const act of legalActions) {
    if (act.type === 'NORMAL_SUMMON' && act.cardUid === cardUid) {
      const def = getCardDef(ctx.cardId);
      const req = def?.kind === 'monster' ? (ctx.state ? getRequiredTributesForState(ctx.state, ctx.player, def) : getRequiredTributes(def)) : 0;
      add('SUMMON', req > 0 ? tr(`Triệu hồi (Hiến ${req})`, `Tribute Summon (${req})`) : tr('Triệu hồi', 'Summon'), 'btn btn-gold', act);
    } else if (act.type === 'NORMAL_SET' && act.cardUid === cardUid) {
      const def = getCardDef(ctx.cardId);
      const req = def?.kind === 'monster' ? (ctx.state ? getRequiredTributesForState(ctx.state, ctx.player, def, true) : getRequiredTributes(def)) : 0;
      add('SET_MON', req > 0 ? tr(`Úp thủ (Hiến ${req})`, `Tribute Set (${req})`) : tr('Úp thủ', 'Set DEF'), 'btn btn-bronze', act);
    } else if (act.type === 'SET_SPELL_TRAP' && act.cardUid === cardUid) {
      add('SET_ST', tr('Úp Phép/Bẫy', 'Set Spell/Trap'), 'btn btn-bronze', act);
    } else if (act.type === 'ACTIVATE_EFFECT' && act.cardUid === cardUid) {
      const def = getCardDef(ctx.cardId), eff = (def?.effects || [])[act.effectIndex];
      const lbl = eff?.labelVi ? tr(eff.labelVi, eff.labelEn || eff.labelVi) : tr('Kích hoạt hiệu ứng', 'Activate Effect');
      add(`ACT_${act.effectIndex}`, lbl, 'btn btn-gold', act);
    } else if (act.type === 'FLIP_SUMMON' && act.cardUid === cardUid) {
      add('FLIP', tr('Triệu hồi Lật', 'Flip Summon'), 'btn btn-gold', act);
    } else if (act.type === 'CHANGE_POSITION' && act.cardUid === cardUid) {
      add('POS', tr('Đổi thế', 'Change Pos'), 'btn btn-bronze', act);
    } else if (act.type === 'SPECIAL_SUMMON_DIVINE' && act.cardUid === cardUid) {
      add('DIVINE_SUM', tr('Triệu hồi Thần Minh (Hiến 3 Tứ Bất Tử)', 'Divine Summon (Tribute 3)'), 'btn btn-gold', act);
    } else if (act.type === 'SPECIAL_SUMMON_HAND' && act.cardUid === cardUid) {
      add('SP_HAND', tr('Triệu hồi Đặc biệt', 'Special Summon'), 'btn btn-gold', act);
    } else if ((act.type === 'SELECT_TRIBUTE' || act.type === 'SELECT_COST_TRIBUTE' || act.type === 'SELECT_OPP_TRIBUTE') && act.targetUid === cardUid) {
      add('TRIB', tr('Chọn hiến tế', 'Tribute'), 'btn btn-vermilion', act);
    } else if (act.type === 'SELECT_COST_FIELD_GRAVE' && act.targetUid === cardUid) {
      add('COST_GY', tr('Gửi xuống Mộ', 'Send to GY'), 'btn btn-vermilion', act);
    } else if (act.type === 'SELECT_TARGET' && act.targetUid === cardUid) {
      add('TGT', tr('Chọn mục tiêu', 'Select Target'), 'btn btn-vermilion', act);
    } else if (act.type === 'SELECT_HAND_SUMMON' && act.cardUid === cardUid) {
      add('HSUM', tr('Triệu hồi Đặc biệt', 'Special Summon'), 'btn btn-gold', act);
    } else if ((act.type === 'SELECT_DISCARD' || act.type === 'DISCARD_HAND_LIMIT' || act.type === 'SELECT_COST_DISCARD' || act.type === 'SELECT_EFFECT_DISCARD') && act.cardUid === cardUid) {
      add('DISC', tr('Bỏ lá này', 'Discard'), 'btn btn-danger', act);
    } else if (act.type === 'REPLAY_ATTACK' && act.targetUid === cardUid) {
      add('REPLAY', tr('Đánh lại', 'Replay Attack'), 'btn btn-vermilion', act);
    }
  }

  // Tấn công từ quái của mình (hỗ trợ cả đánh trực tiếp nhiều đối thủ trong 2vs2)
  const myAttacks = legalActions.filter((a) => a.type === 'DECLARE_ATTACK' && a.attackerUid === cardUid);
  const directAtks = myAttacks.filter((a) => a.targetUid === null);
  const seatLabels = ctx.seatLabels || ['1A', '2A', '1B', '2B'];
  if (directAtks.length === 1) {
    const tag = ctx.is2v2 && typeof directAtks[0].targetPlayer === 'number' ? ` → ${seatLabels[directAtks[0].targetPlayer]}` : '';
    add('DIRECT', `${tr('Đánh trực tiếp', 'Direct Attack')}${tag}`, 'btn btn-vermilion', directAtks[0]);
  } else if (directAtks.length > 1) {
    for (const da of directAtks) add(`DIRECT_${da.targetPlayer}`, `${tr('Đánh trực tiếp', 'Direct')} → ${seatLabels[da.targetPlayer] || da.targetPlayer}`, 'btn btn-vermilion', da);
  } else if (myAttacks.length === 1) {
    add('ATK_ONE', tr('Tấn công', 'Attack'), 'btn btn-vermilion', myAttacks[0]);
  } else if (myAttacks.length > 1) {
    add('ATK_PICK', ctx.isSelectedAttacker ? tr('Hủy chọn đánh', 'Cancel Attack') : tr('Tấn công (Chọn mục tiêu)', 'Attack (Pick Target)'), 'btn btn-vermilion', null, 'toggleAttacker');
  }

  // Khi đang chọn quái tấn công và click vào quái địch
  if (ctx.selectedAttackerUid) {
    const hit = legalActions.find((a) => a.type === 'DECLARE_ATTACK' && a.attackerUid === ctx.selectedAttackerUid && a.targetUid === cardUid);
    if (hit) add('ATK_THIS', tr('Tấn công quái này!', 'Attack This Monster!'), 'btn btn-vermilion', hit);
  }

  if (ctx.state && typeof ctx.player === 'number' && !ctx.skipDisabled) {
    for (const dis of getDisabledCardMenuItems(ctx.state, ctx.player, cardUid, legalActions)) {
      if (seen.has(dis.key)) continue;
      seen.add(dis.key);
      items.push({ label: dis.label, cls: 'btn btn-bronze is-disabled', action: null, disabled: true, reason: dis.reason, duplicateEquip: dis.duplicateEquip || null });
    }
  }

  return items;
}

export function closeCardActionMenu(popoverEl) {
  if (!popoverEl) return;
  popoverEl.classList.add('hidden');
  popoverEl.innerHTML = '';
}

export function openCardActionMenu(popoverEl, anchorEl, cardDef, items, handlers = {}) {
  if (!popoverEl) return;
  const isCompact = typeof window !== 'undefined' && (window.innerWidth <= 1024 || window.innerHeight <= 560);
  const hasItems = Array.isArray(items) && items.length > 0;
  if (!hasItems && (!isCompact || !cardDef)) { closeCardActionMenu(popoverEl); return; }

  popoverEl.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'card-menu-head';
  head.textContent = cardDef ? getCardName(cardDef) : tr('Hành động', 'Actions');
  popoverEl.appendChild(head);

  if (isCompact && cardDef) {
    const view = getCardDisplay(cardDef);
    const prev = document.createElement('div');
    prev.className = 'card-menu-preview';
    const statLine = view.kind === 'monster'
      ? `${getCardTypeLabelL(view)} · ${tr('Cấp', 'Lv')} ${view.level} · ${view.atk}/${view.def}`
      : getCardTypeLabelL(view);
    const stEl = document.createElement('div');
    stEl.className = 'card-menu-stats';
    stEl.textContent = statLine;
    const descEl = document.createElement('div');
    descEl.className = 'card-menu-desc';
    descEl.textContent = view.text || '';
    prev.appendChild(stEl);
    if (view.text) prev.appendChild(descEl);
    popoverEl.appendChild(prev);
  }

  if (hasItems) {
    const list = document.createElement('div');
    list.className = 'card-menu-list';
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `${item.cls} card-menu-btn`;
      if (item.disabled) {
        if (item.duplicateEquip && handlers.onDuplicateEquip) {
          btn.classList.add('is-clickable-info');
          btn.setAttribute('aria-disabled', 'true');
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            closeCardActionMenu(popoverEl);
            handlers.onDuplicateEquip(item.duplicateEquip);
          });
        } else {
          btn.disabled = true;
        }
        btn.title = item.reason || '';
        const lbl = document.createElement('span'); lbl.className = 'card-menu-btn-label'; lbl.textContent = item.label;
        const rsn = document.createElement('span'); rsn.className = 'card-menu-reason'; rsn.textContent = item.reason || '';
        btn.appendChild(lbl);
        if (item.reason) btn.appendChild(rsn);
      } else {
        btn.textContent = item.label;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeCardActionMenu(popoverEl);
          if (item.customHandler === 'toggleAttacker') handlers.onToggleAttacker?.();
          else if (item.action) handlers.onAction?.(item.action);
        });
      }
      list.appendChild(btn);
    }
    popoverEl.appendChild(list);
  }
  popoverEl.classList.remove('hidden');

  if (anchorEl && typeof window !== 'undefined') {
    const rect = anchorEl.getBoundingClientRect();
    const mw = popoverEl.offsetWidth || 180;
    const mh = popoverEl.offsetHeight || 120;
    const left = Math.max(8, Math.min(window.innerWidth - mw - 8, rect.left + rect.width / 2 - mw / 2));
    const top = rect.top > mh + 16 ? rect.top - mh - 8 : Math.min(window.innerHeight - mh - 8, rect.bottom + 8);
    popoverEl.style.left = `${Math.round(left)}px`;
    popoverEl.style.top = `${Math.round(top)}px`;
  }
}
