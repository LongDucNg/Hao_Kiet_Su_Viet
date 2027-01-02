// Dựng giao diện bàn đấu 3 cột kiểu PlayYugi: HUD trái, Phase dọc, Bàn 5×4 + 2 cọc bài hai bên, Overlay & Bài tay

import { getCardDef } from '../data/cards.js';
import { getBattleStepLabel, getCardName, getPhaseLabel, tr } from '../i18n.js';
import { getActiveBattleTarget, getChainLinkBadges, hasActivatableGraveCard } from '../engine/actions.js';
import { getEffectiveStats } from '../engine/effects.js';
import { attachCardArt, createCardBackSvg, escapeHtml, getCardFrameClass, renderMiniCardHtml, renderPhysicalPile } from './cardview.js';
import { renderLeftHud, renderVerticalPhaseLadder } from './board_hud.js';
import { buildCardMenuActions } from './card_menu.js';
import { animateArenaResize, captureArenaRects } from './duel_ux.js';
import { BATTLE_STEP_LABELS, PHASE_LABELS, REASON_LABELS, playerName, renderActions, renderBanner, renderInteractivePanel, renderLog } from './prompts.js';

export { PHASE_LABELS, REASON_LABELS };

function makeBtn(label, cls, onClick) {
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = cls; btn.textContent = label;
  btn.addEventListener('click', (e) => { e.stopPropagation(); onClick(e); });
  return btn;
}
function createEmptySlot(cls, label, isOpp = false) {
  const slot = document.createElement('div'); slot.className = `${cls} empty ${isOpp ? 'opp-side' : 'self-side'}`;
  slot.innerHTML = `<span class="slot-empty-label">${escapeHtml(label)}</span>`; return slot;
}

function renderOppHandRow(ui, oppHandLen) {
  const row = ui.oppHandRow;
  if (!row) return;
  const shown = Math.min(oppHandLen, 9);
  const backSvg = createCardBackSvg('opp', 'opp-hand-svg');
  const cards = Array.from({ length: shown }, () => `<span class="opp-hand-card" aria-hidden="true">${backSvg}</span>`).join('');
  const extra = oppHandLen > 9 ? `<span class="opp-hand-more">+${oppHandLen - 9}</span>` : '';
  row.innerHTML = cards + extra;
  row.setAttribute('aria-label', tr(`Bài trên tay đối thủ: ${oppHandLen} lá`, `Opponent hand: ${oppHandLen} cards`));
}

function appendChainBadge(el, uid, chainMap) {
  const link = chainMap.get(uid);
  if (!link) return;
  const badge = document.createElement('span');
  badge.className = 'chain-link-badge';
  badge.textContent = String(link.linkNumber);
  badge.title = `${tr('Mắt xích', 'Chain Link')} ${link.linkNumber}`;
  el.appendChild(badge);
}

function createInteractiveButton(isSelected, label, html, onHover, onClick) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'field-card-select';
  btn.setAttribute('aria-pressed', String(isSelected));
  btn.setAttribute('aria-label', label);
  btn.innerHTML = html;
  if (onHover) btn.addEventListener('mouseenter', onHover);
  btn.addEventListener('click', (e) => { e.stopPropagation(); onClick(btn); });
  return btn;
}

function renderSpellFieldSlot(card, isOpp, isFieldZone, ctx, handlers) {
  if (!card) return createEmptySlot(isFieldZone ? 'spell-slot field-empty-slot' : 'spell-slot', isFieldZone ? tr('Địa hình', 'FIELD') : '', isOpp);
  const slot = document.createElement('div');
  slot.className = 'spell-slot occupied';
  const el = document.createElement('article');
  el.dataset.uid = card.uid;

  const isSelected = handlers.selectedCardUid === card.uid;
  const targetAct = ctx.targetMap.get(card.uid);
  const activateAct = !isOpp ? ctx.activateMap.get(card.uid) : null;
  const isHiddenOpp = Boolean(card.hidden);
  const def = isHiddenOpp ? null : getCardDef(card.id);
  const cls = ['field-card', 'spell-card', isHiddenOpp ? 'face-down' : getCardFrameClass(def)];
  if (!isHiddenOpp && !card.faceUp) cls.push('face-down-self');
  if (isSelected) cls.push('selected');
  if (targetAct) cls.push('effect-target');
  el.className = cls.join(' ');
  appendChainBadge(el, card.uid, ctx.chainMap);

  const onHover = () => handlers.onHoverCard?.(card.uid, isHiddenOpp);
  const onClick = (btn) => {
    if (handlers.onCardClick) handlers.onCardClick(card.uid, btn, def, isHiddenOpp);
    else if (isHiddenOpp) handlers.onSelectHidden?.(card.uid);
    else handlers.onSelectCard?.(card.uid);
  };

  if (isHiddenOpp) {
    el.appendChild(createInteractiveButton(isSelected, tr('Phép/Bẫy úp của đối thủ', 'Opponent set Spell/Trap'), `${createCardBackSvg('opp', 'field-set-back-svg')}<span class="field-set-ribbon"><span class="field-badge down">${tr('Úp', 'Set')}</span></span>`, onHover, onClick));
  } else if (!card.faceUp) {
    const cName = def ? getCardName(def) : tr('Lá bài', 'Card');
    el.classList.add('face-down');
    el.appendChild(createInteractiveButton(isSelected, `${tr('Xem chi tiết', 'Inspect')} ${cName}`, `${createCardBackSvg('self', 'field-set-back-svg')}<span class="field-set-ribbon"><span class="field-set-name">${escapeHtml(cName)}</span><span class="field-badge down">${tr('Úp', 'Set')}</span></span>`, onHover, onClick));
  } else {
    const isEquip = Boolean(card.equipTargetUid) || (def?.kind === 'spell' && (def.sub || []).includes('equip'));
    const cName = def ? getCardName(def) : tr('Lá bài', 'Card');
    const badge = isEquip ? `<span class="field-badge equip">${tr('Trang bị', 'Equip')}</span>`
      : `<span class="field-badge ${def?.kind === 'trap' ? 'trap' : 'spell'}">${def?.kind === 'trap' ? tr('Bẫy', 'Trap') : isFieldZone ? tr('M.Trường', 'Field') : tr('Phép', 'Spell')}</span>`;
    const faceHtml = def ? `${renderMiniCardHtml(def, { showStats: false, showMeta: false })}${badge}` : badge;
    el.appendChild(createInteractiveButton(isSelected, `${tr('Xem chi tiết', 'Inspect')} ${cName}`, faceHtml, onHover, onClick));
    if (def) attachCardArt(el.querySelector('.mini-card-art'), def);
  }

  if (!handlers.onCardClick && (targetAct || activateAct)) {
    const acts = document.createElement('div');
    acts.className = 'field-card-actions';
    if (targetAct) acts.appendChild(makeBtn(tr('Chọn mục tiêu', 'Target'), 'field-act-btn btn-target', () => handlers.onAction(targetAct)));
    if (activateAct) acts.appendChild(makeBtn(tr('Kích hoạt', 'Activate'), 'field-act-btn btn-activate', () => handlers.onAction(activateAct)));
    el.appendChild(acts);
  }
  slot.appendChild(el);
  return slot;
}

function renderMonsterSlot(viewState, m, isOpp, attackAction, ctx, handlers) {
  if (!m) return createEmptySlot('monster-slot', '', isOpp);
  const slot = document.createElement('div');
  slot.className = 'monster-slot occupied';
  const card = document.createElement('article');
  card.dataset.uid = m.uid;

  const isSelected = handlers.selectedCardUid === m.uid;
  const isDef = m.position === 'DEF' || !m.faceUp;
  const isHiddenOpp = isOpp && Boolean(m.hidden);
  const def = isHiddenOpp ? null : getCardDef(m.id);
  const targetAct = ctx.targetMap.get(m.uid);
  const replayAct = isOpp ? ctx.replayMap.get(m.uid) : null;
  const tributeAct = ctx.tributeMap.get(m.uid);
  const isChosenTribute = ctx.chosenTributes.has(m.uid);
  const isAttacker = !isOpp && handlers.selectedAttackerUid === m.uid;

  const rotFrame = isHiddenOpp || !m.faceUp ? 'face-down' : getCardFrameClass(def);
  const cls = ['field-card', 'monster-field-card', rotFrame];
  if (!isOpp && !m.faceUp) cls.push('face-down-self');
  if (isDef) cls.push('pos-def');
  if (isSelected) cls.push('selected');
  if (attackAction || replayAct) cls.push('attack-target');
  if (targetAct) cls.push('effect-target');
  if (tributeAct || isChosenTribute) cls.push('tribute-target');
  if (isAttacker) cls.push('attacker-selected');
  if (ctx.activeBattle?.targetUid === m.uid) cls.push('battle-target-pulse');
  if (ctx.activeBattle?.attackerUid === m.uid) cls.push('attacker-holding');
  card.className = cls.join(' ');
  appendChainBadge(card, m.uid, ctx.chainMap);

  const onHover = () => handlers.onHoverCard?.(m.uid, isHiddenOpp);
  const onClick = (btn) => {
    if (handlers.onCardClick) handlers.onCardClick(m.uid, btn, def, isHiddenOpp);
    else if (isHiddenOpp) handlers.onSelectHidden?.(m.uid);
    else handlers.onSelectCard?.(m.uid);
  };

  if (isHiddenOpp) {
    const html = `<span class="field-card-rotator is-back">${createCardBackSvg('opp', 'field-set-back-svg')}</span><span class="field-set-ribbon"><span class="field-badge down">${tr('Úp · Thủ', 'Set · DEF')}</span></span>`;
    card.appendChild(createInteractiveButton(isSelected, tr('Quái úp của đối thủ', 'Opponent face-down monster'), html, onHover, onClick));
  } else if (!m.faceUp) {
    const stats = getEffectiveStats(viewState, m);
    const cName = def ? getCardName(def) : tr('Quái', 'Monster');
    const chosenHtml = isChosenTribute ? `<span class="field-badge chosen">${tr('Đã chọn hiến tế', 'Tribute')}</span>` : '';
    const html = `<span class="field-card-rotator is-back">${createCardBackSvg('self', 'field-set-back-svg')}</span><span class="field-set-ribbon"><span class="field-set-name">${escapeHtml(cName)}</span><span class="field-badge down">${tr('Úp', 'Set')} · ${stats.def}</span>${chosenHtml}</span>`;
    card.appendChild(createInteractiveButton(isSelected, `${tr('Xem chi tiết', 'Inspect')} ${cName}`, html, onHover, onClick));
  } else {
    const stats = getEffectiveStats(viewState, m);
    const cName = def ? getCardName(def) : tr('Quái', 'Monster');
    const qStat = Boolean(def?.alwaysQuestionStats);
    const atkDisp = qStat ? '?' : stats.atk, defDisp = qStat ? '?' : stats.def;
    const atkMod = !qStat && def && stats.atk !== def.atk ? (stats.atk > def.atk ? ' buff' : ' debuff') : '';
    const defMod = !qStat && def && stats.def !== def.def ? (stats.def > def.def ? ' buff' : ' debuff') : '';
    const atkCls = `${isDef ? 'stat-dim' : 'stat-main atk'}${atkMod}`, defCls = `${isDef ? 'stat-main def' : 'stat-dim'}${defMod}`;
    const chosenHtml = isChosenTribute ? `<span class="field-badge chosen">${tr('Đã chọn hiến tế', 'Tribute Selected')}</span>` : '';
    const attackedHtml = m.attacked ? `<span class="field-badge attacked-badge">${tr('Đã đánh', 'Attacked')}</span>` : '';
    const statReadout = `<div class="field-stat-readout" aria-label="${atkDisp} / ${defDisp}"><span class="${atkCls}">${atkDisp}</span><span class="stat-sep">/</span><span class="${defCls}">${defDisp}</span></div>`;
    const faceHtml = def ? renderMiniCardHtml(def, { showStats: false, showMeta: false }) : `<div class="mini-card-head">${escapeHtml(cName)}</div>`;
    const html = `<span class="field-card-rotator ${rotFrame}">${faceHtml}</span>${attackedHtml}${chosenHtml}${statReadout}`;
    card.appendChild(createInteractiveButton(isSelected, `${tr('Xem chi tiết', 'Inspect')} ${cName} (${atkDisp}/${defDisp})`, html, onHover, onClick));
    if (def) attachCardArt(card.querySelector('.mini-card-art'), def);
  }

  if (!handlers.onCardClick) {
    const acts = document.createElement('div');
    acts.className = 'field-card-actions';
    if (targetAct) acts.appendChild(makeBtn(tr('Chọn mục tiêu', 'Target'), 'field-act-btn btn-target', () => handlers.onAction(targetAct)));
    if (isOpp) {
      if (replayAct) acts.appendChild(makeBtn(tr('Đánh lại', 'Replay'), 'field-act-btn btn-attack', () => handlers.onAction(replayAct)));
      else if (attackAction) acts.appendChild(makeBtn(tr('Tấn công', 'Attack'), 'field-act-btn btn-attack', () => handlers.onAction(attackAction)));
    } else {
      const addAct = (act, label, cls) => { if (act) acts.appendChild(makeBtn(label, cls, () => handlers.onAction(act))); };
      const atkList = ctx.attacksByAttacker.get(m.uid) || [];
      const directAtk = atkList.find((a) => a.targetUid === null);
      addAct(ctx.activateMap.get(m.uid), tr('Kích hoạt', 'Activate'), 'field-act-btn btn-activate');
      addAct(ctx.flipMap.get(m.uid), tr('Triệu hồi Lật', 'Flip Summon'), 'field-act-btn btn-summon');
      addAct(tributeAct, tr('Hiến tế', 'Tribute'), 'field-act-btn btn-tribute');
      addAct(ctx.posMap.get(m.uid), tr('Đổi thế', 'Position'), 'field-act-btn btn-pos');
      if (directAtk) acts.appendChild(makeBtn(tr('Đánh trực tiếp', 'Direct Attack'), 'field-act-btn btn-attack', () => handlers.onAction(directAtk)));
      else if (atkList.length > 0) acts.appendChild(makeBtn(isAttacker ? tr('Hủy chọn', 'Cancel') : tr('Chọn tấn công', 'Attack'), `field-act-btn ${isAttacker ? 'btn-cancel-atk' : 'btn-attack'}`, () => handlers.onToggleAttacker(m.uid)));
    }
    if (acts.childElementCount > 0) card.appendChild(acts);
  }
  slot.appendChild(card);
  return slot;
}

function buildActionMaps(legalActions, viewState) {
  const attacksByAttacker = new Map();
  const activateMap = new Map();
  for (const a of legalActions) {
    if (a.type === 'DECLARE_ATTACK') (attacksByAttacker.get(a.attackerUid) || attacksByAttacker.set(a.attackerUid, []).get(a.attackerUid)).push(a);
    else if (a.type === 'ACTIVATE_EFFECT' && !activateMap.has(a.cardUid)) activateMap.set(a.cardUid, a);
  }
  const byType = (type, key) => new Map(legalActions.filter((a) => a.type === type).map((a) => [a[key], a]));
  const chainMap = new Map(getChainLinkBadges(viewState).map((b) => [b.cardUid, b]));
  return {
    attacksByAttacker, activateMap, chainMap,
    activeBattle: getActiveBattleTarget(viewState),
    tributeMap: new Map(legalActions.filter((a) => a.type === 'SELECT_TRIBUTE' || a.type === 'SELECT_COST_TRIBUTE' || a.type === 'SELECT_OPP_TRIBUTE').map((a) => [a.targetUid, a])),
    flipMap: byType('FLIP_SUMMON', 'cardUid'),
    posMap: byType('CHANGE_POSITION', 'cardUid'),
    targetMap: new Map(legalActions.filter((a) => a.type === 'SELECT_TARGET' || a.type === 'SELECT_COST_FIELD_GRAVE').map((a) => [a.targetUid, a])),
    replayMap: new Map(legalActions.filter((a) => a.type === 'REPLAY_ATTACK' && a.targetUid !== null).map((a) => [a.targetUid, a])),
    chosenTributes: new Set((viewState.pending?.type === 'SELECT_TRIBUTE' || viewState.pending?.type === 'SELECT_COST_TRIBUTE' || viewState.pending?.type === 'SELECT_OPP_TRIBUTE') ? (viewState.pending.selectedUids || []) : [])
  };
}

function renderField(ui, viewState, legalActions, viewer, handlers, boardCtx) {
  const oppIdx = 1 - viewer;
  const opp = viewState.players[oppIdx], self = viewState.players[viewer];
  const topGraveDef = (list) => {
    const top = list?.length ? list[list.length - 1] : null;
    return top && !top.hidden ? getCardDef(top.id) : null;
  };

  renderOppHandRow(ui, opp.hand?.length || 0);
  renderPhysicalPile(ui.oppDeckPile, { count: opp.deck?.length || 0, label: tr('Bộ bài', 'DECK'), kind: 'oppDeck' });
  renderPhysicalPile(ui.oppExtraPile, { count: opp.extra?.length || 0, label: tr('Phụ', 'EXTRA'), kind: 'oppExtra', onClick: () => handlers.onOpenZone?.('oppExtra') });
  renderPhysicalPile(ui.oppGravePile, { count: opp.grave?.length || 0, label: tr('Mộ', 'GRAVE'), kind: 'oppGrave', topCardDef: topGraveDef(opp.grave), onClick: () => handlers.onOpenZone?.('oppGrave') ?? ui.btnViewOppGrave?.click() });
  renderPhysicalPile(ui.selfDeckPile, { count: self.deck?.length || 0, label: tr('Bộ bài', 'DECK'), kind: 'selfDeck', tooltip: tr('Bộ bài chính — Nhấp để Đầu hàng', 'Main Deck — Click to Surrender'), onClick: () => handlers.onDeckClick?.() });
  renderPhysicalPile(ui.selfExtraPile, { count: self.extra?.length || 0, label: tr('Phụ', 'EXTRA'), kind: 'selfExtra', onClick: () => handlers.onOpenZone?.('extra') ?? ui.btnViewExtra?.click() });
  renderPhysicalPile(ui.selfGravePile, { count: self.grave?.length || 0, label: tr('Mộ', 'GRAVE'), kind: 'selfGrave', topCardDef: topGraveDef(self.grave), glow: hasActivatableGraveCard(viewState, legalActions, viewer), onClick: () => handlers.onOpenZone?.('selfGrave') ?? ui.btnViewGrave?.click() });

  const ctx = buildActionMaps(legalActions, viewState);
  const activeAttacks = handlers.selectedAttackerUid ? (ctx.attacksByAttacker.get(handlers.selectedAttackerUid) || []) : [];
  const oppTargetMap = new Map(activeAttacks.filter((a) => a.targetUid !== null).map((a) => [a.targetUid, a]));
  const fillZone = (el, items, fn) => { if (!el) return; el.innerHTML = ''; items.forEach((item) => el.appendChild(fn(item))); };
  const slots5 = (arr) => Array.from({ length: 5 }, (_, i) => arr?.[i] || null);
  fillZone(ui.oppField, [opp.field || null], (c) => renderSpellFieldSlot(c, true, true, ctx, handlers));
  fillZone(ui.oppSpells, slots5(opp.spells), (c) => renderSpellFieldSlot(c, true, false, ctx, handlers));
  fillZone(ui.oppMonsters, slots5(opp.monsters), (m) => renderMonsterSlot(viewState, m, true, m ? oppTargetMap.get(m.uid) : null, ctx, handlers));
  const stepText = viewState.phase === 'BP' && viewState.battleStep ? ` · ${getBattleStepLabel(viewState.battleStep, BATTLE_STEP_LABELS)}` : '';
  const thinkHtml = boardCtx?.thinkingText ? `<span class="divider-thinking">${escapeHtml(boardCtx.thinkingText)}</span>` : '';
  if (ui.battleDivider) ui.battleDivider.innerHTML = `<span class="divider-label">${escapeHtml(`${getPhaseLabel(viewState.phase)}${stepText}`)}</span>${thinkHtml}`;
  fillZone(ui.selfMonsters, slots5(self.monsters), (m) => renderMonsterSlot(viewState, m, false, null, ctx, handlers));
  fillZone(ui.selfField, [self.field || null], (c) => renderSpellFieldSlot(c, false, true, ctx, handlers));
  fillZone(ui.selfSpells, slots5(self.spells), (c) => renderSpellFieldSlot(c, false, false, ctx, handlers));
}

function renderHand(ui, viewState, legalActions, viewer, handlers) {
  const hand = viewState.players[viewer]?.hand || [];
  const discardUids = new Set(legalActions.filter((a) => a.type === 'SELECT_DISCARD' || a.type === 'SELECT_COST_DISCARD' || a.type === 'SELECT_EFFECT_DISCARD').map((a) => a.cardUid));
  if (ui.handHeading) ui.handHeading.textContent = `${tr('Bài trên tay', 'Hand')} · ${playerName(viewer)}`;
  if (ui.handCountBadge) ui.handCountBadge.textContent = tr(`${hand.length} lá`, `${hand.length} cards`);
  if (ui.handSubtitle) {
    ui.handSubtitle.textContent = discardUids.size > 0
      ? tr(`Chờ bỏ ${viewState.pending.count} lá thừa — bấm vào lá bài để bỏ.`, `Discard ${viewState.pending.count} excess card(s) — click a card to discard.`)
      : tr('Di chuột để soi Cuộn Sắc; chạm lá bài hợp lệ để mở menu hành động.', 'Hover to inspect; click a glowing card to open its action menu.');
  }

  const prevScroll = ui.handGrid.scrollLeft || 0;
  ui.handGrid.innerHTML = '';
  for (const inst of hand) {
    const def = !inst.hidden ? getCardDef(inst.id) : null;
    if (!def) continue;
    const isDiscard = discardUids.has(inst.uid), isSelected = handlers.selectedCardUid === inst.uid;
    const menuItems = buildCardMenuActions(inst.uid, legalActions, { cardId: inst.id });
    const el = document.createElement('article'); el.dataset.uid = inst.uid;
    el.className = `hk-card ${getCardFrameClass(def)}${isSelected ? ' selected' : ''}${menuItems.length > 0 ? ' has-actions' : ''}${isDiscard ? ' discard-candidate' : ''}`;

    const cName = getCardName(def);
    const onHover = () => handlers.onHoverCard?.(inst.uid, false);
    const onClick = (btn) => { if (handlers.onCardClick) handlers.onCardClick(inst.uid, btn, def, false); else handlers.onSelectCard?.(inst.uid); };
    const selBtn = createInteractiveButton(isSelected, `${tr('Xem chi tiết', 'Inspect')} ${cName}`, renderMiniCardHtml(def, { showStats: true, showMeta: true }), onHover, onClick);
    selBtn.className = 'hk-card-select';
    attachCardArt(selBtn.querySelector('.mini-card-art'), def);
    el.appendChild(selBtn);
    ui.handGrid.appendChild(el);
  }
  if (prevScroll) ui.handGrid.scrollLeft = prevScroll;
}

export function renderBoard(ui, viewState, legalActions, eventHistory, viewer, handlers, ctx = {}) {
  const rootEl = ui.fieldEl?.closest?.('#screen-duel') || ui.selfMonsters?.closest?.('#screen-duel') || null;
  const prevRects = captureArenaRects(rootEl);
  renderLeftHud(ui, viewState, viewer, ctx);
  renderVerticalPhaseLadder(ui, viewState, legalActions, viewer, handlers);
  renderBanner(ui, viewState, handlers.selectedAttackerUid);
  renderInteractivePanel(ui, viewState, legalActions, viewer, handlers);
  renderField(ui, viewState, legalActions, viewer, handlers, ctx);
  renderHand(ui, viewState, legalActions, viewer, handlers);
  renderActions(ui, legalActions, handlers, viewState, viewer);
  renderLog(ui, eventHistory, viewer, viewState, handlers);
  animateArenaResize(rootEl, prevRects, { durationMs: 780, speed: ctx.animSpeed || 1, turnSwitched: Boolean(ctx.turnSwitched) });
}
