// Giao diện sân đấu 2vs2 bố cục 4 góc cân xứng quanh sân: 2A (trái trên) · 2B (phải trên) · Bạn (trái dưới) · Đồng đội (phải dưới) + tự chuyển tay bài cùng phe theo lượt

import { getCardDef } from '../data/cards.js';
import { getPhaseLabel, tr } from '../i18n.js';
import { TAG_SEAT_LABELS, partnerOf, teamOf, teamSeats } from '../engine/tag_state.js';
import { attachCardArt, createCardBackSvg, escapeHtml, getCardFrameClass, renderCardDetail, renderMiniCardHtml, renderPhysicalPile } from './cardview.js';
import { renderRightUtilityRail, renderVerticalPhaseLadder, updateClockDisplay } from './board_hud.js';
import { buildCardMenuActions } from './card_menu.js';
import { animateArenaResize, captureArenaRects, renderTagCenterPopup } from './duel_ux.js';
import { renderTagHistoryPanelHtml } from './tag_history.js';
import { collectTeamGraveCards } from './grave_picker.js';
import { renderTagSurrenderDock } from './tag_surrender_ui.js';
import { buildTagPromptDock, isTagViewerInControl, renderSeatHudCard, renderTagSlotHtml, renderTagWatchDock } from './tag_slots.js';

export function collectTagUiRefs(container, viewerSeat = 0) {
  if (!container) return null;
  const q = (sel) => container.querySelector(sel), board = q('#tag-board-root');
  const playerCards = [0, 1, 2, 3].map((s) => q(`[data-tag-lp="${s}"]`));
  const selfHand = q('#tag-self-hand'), allyDeckSeat = Number(container.dataset?.allyPileSeat ?? viewerSeat);
  const oppDeckSeat = Number(container.dataset?.oppPileSeat ?? -1);
  const handOwnerSeat = Number(selfHand?.dataset?.handSeat ?? viewerSeat);
  const deckEls = [0, 1, 2, 3].map((s) => (s === allyDeckSeat ? (q('#tag-self-deck') || q(`[data-seat-deck="${s}"]`)) : (s === oppDeckSeat ? (q('#tag-opp-deck') || q(`[data-seat-deck="${s}"]`)) : (q(`[data-seat-deck="${s}"]`) || playerCards[s]))));
  const graveEls = [0, 1, 2, 3].map((s) => (teamOf(s) === teamOf(viewerSeat) ? (q('#tag-self-grave') || q(`[data-seat-gy="${s}"]`)) : (q('#tag-opp-grave') || q(`[data-seat-gy="${s}"]`))));
  const handEls = [0, 1, 2, 3].map((s) => (s === handOwnerSeat && selfHand ? selfHand : (q(`[data-active-hand="${s}"]`) || q(`[data-seat-hand="${s}"]`) || playerCards[s])));
  return {
    fieldEl: board, matEl: q('#tag-mat-root') || board, playerCards, deckEls, handEls, graveEls,
    selfMonsters: q('#tag-self-monsters'), oppMonsters: q('#tag-opp-monsters'),
    selfSpells: q('#tag-self-spells'), oppSpells: q('#tag-opp-spells'),
    selfField: q('#tag-self-field'), oppField: q('#tag-opp-field'), handGrid: selfHand,
    turnInfo: q('#tag-turn-info'), phaseTrack: q('#tag-phase-track'),
    btnChainToggle: q('#tag-btn-chain'), btnChatToggle: q('#tag-btn-chat'), btnSettings: q('#tag-btn-settings'),
    btnAnimSpeed: q('#tag-btn-speed'), btnAnimSkip: q('#tag-btn-skip'),
    btnMobileChat: q('#tag-mobile-chat'), btnMobileSettings: q('#tag-mobile-settings'),
    btnMobileBack: q('#tag-mobile-back'), btnMobileRotateClose: q('#tag-rotate-close'), mobileRotateText: q('#tag-rotate-text'),
    phaseBannerOverlay: q('#tag-phase-overlay'), drawGlideOverlay: q('#tag-draw-overlay'),
    cutinOverlay: q('#tag-cutin-overlay'), resultOverlay: q('#tag-result-overlay')
  };
}

export function syncTagSelectionDom(container, { viewState, legalActions, viewerSeat, selectedCardUid, selectedCardId, selectedHidden }) {
  if (!container || !viewState) return;
  container.querySelectorAll('.hk-card.selected, .field-card.selected').forEach((el) => el.classList.remove('selected'));
  if (selectedCardUid) {
    container.querySelector(`.field-card[data-uid="${selectedCardUid}"]`)?.classList.add('selected');
    container.querySelector(`.hk-card[data-uid="${selectedCardUid}"]`)?.classList.add('selected');
  }
  const det = container.querySelector('#tag-card-detail');
  if (det) renderCardDetail(det, selectedHidden ? null : getCardDef(selectedCardId), { emptyText: selectedHidden ? tr('Lá bài đang úp của đối thủ — không thể xem chi tiết.', 'Opponent face-down card — details hidden.') : undefined });
  const dock = container.querySelector('#tag-prompt-dock');
  if (dock) {
    const built = buildTagPromptDock(viewState, legalActions, viewerSeat, selectedCardUid);
    dock.innerHTML = built.html;
    container._tagRenderedActs = built.actions;
  }
}

export function syncTagSpeedUi(container, { chainOn = true, unreadChat = 0, chatOpen = false, animSpeed = 1, animBusy = false } = {}) {
  if (!container) return;
  renderRightUtilityRail(collectTagUiRefs(container), { chainOn, unreadChat, chatOpen, logOpen: false, animSpeed, animBusy });
  container.classList.toggle('arena-locked', Boolean(animBusy));
  container.querySelector('#tag-prompt-overlay')?.classList.toggle('is-waiting-anim', Boolean(animBusy));
}

export function syncTagClockUi(container, clock, activeActor, running = true) {
  if (container && clock) updateClockDisplay(collectTagUiRefs(container), clock, activeActor, running);
}

export function renderTagDuelScreen(container, {
  viewState, legalActions, viewerSeat, selectedCardId, selectedCardUid, selectedHidden = false, selectedAttackerUid = null,
  animSpeed = 1, animBusy = false, clock = null, clockActive = false, chainOn = true, unreadChat = 0, chatOpen = false, roomTag = '2vs2',
  liveActionText = '', handSwitched = false, tagHistory = []
}, handlers) {
  if (!container || !viewState) return;
  const myT = teamOf(viewerSeat), oppT = 1 - myT, mateSeat = partnerOf(viewerSeat);
  const myBoard = viewState.teams[myT], oppBoard = viewState.teams[oppT];
  const oppSeats = teamSeats(oppT), oppLeftSeat = oppSeats[0], oppRightSeat = oppSeats[1];
  const clockActor = viewState.pending?.player ?? viewState.active;
  const myControl = isTagViewerInControl(viewState, legalActions, viewerSeat);
  const watchSeat = typeof viewState.pending?.player === 'number' ? viewState.pending.player : viewState.active;
  const isMateTurn = !myControl && teamOf(watchSeat) === myT && watchSeat === mateSeat;
  const nextHandMode = (myControl || isMateTurn) ? 'cards' : 'watch';
  const shouldFlip = Boolean(handSwitched || (container.dataset.handMode && container.dataset.handMode !== nextHandMode));
  const prevRects = shouldFlip ? captureArenaRects(container) : null;
  container.dataset.handMode = nextHandMode;
  const prevScroll = handSwitched ? 0 : (container.querySelector('#tag-self-hand')?.scrollLeft || 0);
  const prevHistScroll = container.querySelector('#tag-history-list')?.scrollTop || 0;
  const prevHistCount = Number(container.dataset?.histCount || 0);

  // Tự chuyển cọc bộ bài & Mộ 3D theo người đang đi lượt trong phe (cùng phe thấy trực tiếp tay bài của nhau!)
  const allyPileSeat = isMateTurn ? mateSeat : viewerSeat;
  const oppPileSeat = teamOf(watchSeat) === oppT ? watchSeat : (oppSeats.find((s) => !viewState.players[s]?.eliminated) ?? oppLeftSeat);
  const allyPilePl = viewState.players[allyPileSeat], oppPilePl = viewState.players[oppPileSeat];
  container.dataset.allyPileSeat = String(allyPileSeat);
  container.dataset.oppPileSeat = String(oppPileSeat);

  const targetUids = new Set(myControl ? legalActions.filter((a) => a.type === 'SELECT_TARGET' || a.type === 'SELECT_COST_FIELD_GRAVE').map((a) => a.targetUid) : []);
  const tributeUids = new Set(myControl ? [...legalActions.filter((a) => a.type === 'SELECT_TRIBUTE' || a.type === 'SELECT_COST_TRIBUTE' || a.type === 'SELECT_OPP_TRIBUTE').map((a) => a.targetUid), ...(viewState.pending?.selectedUids || [])] : []);
  const attackTargetUids = new Set(myControl && selectedAttackerUid ? legalActions.filter((a) => a.type === 'DECLARE_ATTACK' && a.attackerUid === selectedAttackerUid && a.targetUid).map((a) => a.targetUid) : []);
  const chainLinkMap = new Map((viewState.chain || []).map((l) => [l.cardUid, l.linkNumber]));
  const slotCtx = { selectedCardUid, selectedAttackerUid: myControl ? selectedAttackerUid : null, targetUids, tributeUids, attackTargetUids, chainLinkMap };

  const mkHud = (s, isV, isP) => renderSeatHudCard(viewState.players[s], {
    isActive: viewState.active === s && viewState.winner === null, isViewer: isV, isPartner: isP,
    clockSlot: clock?.players?.[s], isClockRunning: clockActive && viewState.winner === null && clockActor === s
  });
  const topLeftHud = mkHud(oppLeftSeat, false, false), topRightHud = mkHud(oppRightSeat, false, false);
  const botLeftHud = mkHud(viewerSeat, true, false), botRightHud = mkHud(mateSeat, false, true);

  const topOppCount = oppPilePl?.hand?.length || 0;
  const oppBacks = Array.from({ length: Math.min(topOppCount, 8) }, () => `<span class="opp-hand-card" aria-hidden="true">${createCardBackSvg('opp', 'opp-hand-svg')}</span>`).join('');
  const promptBuilt = myControl ? buildTagPromptDock(viewState, legalActions, viewerSeat, selectedCardUid) : { actions: [], html: '' };

  // Tới lượt mình -> hiện tay mình (có nút hành động); tới lượt đồng đội -> hiện thẳng tay bài thật của đồng đội (chỉ xem/soi); tới lượt địch -> ẩn tay địch!
  const renderFaceUpHand = (pl, interactive) => (pl?.hand || []).map((c) => {
    const def = !c.hidden ? getCardDef(c.id) : null; if (!def) return '';
    const hasActs = interactive && buildCardMenuActions(c.uid, legalActions, { cardId: c.id, is2v2: true }).length > 0;
    const isDisc = interactive && legalActions.some((a) => (a.type === 'DISCARD_HAND_LIMIT' || a.type === 'SELECT_COST_DISCARD' || a.type === 'SELECT_EFFECT_DISCARD') && a.cardUid === c.uid);
    return `<article class="hk-card ${getCardFrameClass(def)}${selectedCardUid === c.uid ? ' selected' : ''}${hasActs ? ' has-actions' : ''}${isDisc ? ' discard-candidate' : ''}${interactive ? '' : ' is-ally-view'}" data-uid="${escapeHtml(c.uid)}"><button type="button" class="hk-card-select" data-tag-click="${escapeHtml(c.uid)}" data-card-id="${escapeHtml(c.id)}">${renderMiniCardHtml(def, { showStats: true, showMeta: true })}</button></article>`;
  }).join('');

  const swCls = handSwitched ? ' tag-hand-switch-in' : '';
  let handDockHtml = '';
  if (myControl) {
    const me = viewState.players[viewerSeat];
    handDockHtml = `<div class="tag-hand-owner-bar is-self"><span class="tag-seat-chip">${TAG_SEAT_LABELS[viewerSeat]}</span><strong>${escapeHtml(me.name)}</strong><span class="tag-hand-owner-tag">${tr('Lượt của bạn', 'Your Turn')}</span></div>
      <div class="hand-grid${swCls}" id="tag-self-hand" data-hand-seat="${viewerSeat}">${renderFaceUpHand(me, true)}</div>
      <span class="count-badge hand-count-float">${tr(`${me.hand.length} lá`, `${me.hand.length} cards`)}</span>`;
  } else if (isMateTurn) {
    const mate = viewState.players[mateSeat];
    handDockHtml = `<div class="tag-hand-owner-bar is-ally"><span class="tag-seat-chip">${TAG_SEAT_LABELS[mateSeat]}</span><strong>${escapeHtml(mate.name)}</strong><span class="tag-hand-owner-tag">${escapeHtml(liveActionText || tr('Đang lượt đồng đội (xem trực tiếp)', 'Ally Turn (Live View)'))}</span></div>
      <div class="hand-grid${swCls}" id="tag-self-hand" data-hand-seat="${mateSeat}">${renderFaceUpHand(mate, false)}</div>
      <span class="count-badge hand-count-float">${tr(`${mate.hand.length} lá`, `${mate.hand.length} cards`)}</span>`;
  } else {
    handDockHtml = `<div class="tag-watch-wrap${swCls}">${renderTagWatchDock({ viewState, activeSeat: watchSeat, liveActionText })}</div>`;
  }

  const divLabel = `${getPhaseLabel(viewState.phase)} · ${TAG_SEAT_LABELS[viewState.active]}${viewState.turn <= 3 ? ` · ${tr('Khóa BP L1–3', 'No BP T1–3')}` : ''}`;
  const thinkHtml = !myControl && viewState.winner === null ? `<span class="divider-thinking">${escapeHtml(liveActionText || tr(`Đang lượt ${TAG_SEAT_LABELS[watchSeat]}...`, `${TAG_SEAT_LABELS[watchSeat]}'s turn...`))}</span>` : '';
  const [roomCodePart, roomSeatPart] = String(roomTag || '').split('·');
  container.classList.toggle('arena-locked', Boolean(animBusy));

  container.innerHTML = `
    <div id="tag-rotate-hint" class="mobile-only-ctrl mobile-rotate-pill" role="status"><span class="mobile-rotate-icon" aria-hidden="true">📱</span><span id="tag-rotate-text">${tr('Xoay ngang để bàn đấu lớn hơn', 'Rotate for a bigger board')}</span><button type="button" class="mobile-rotate-close" id="tag-rotate-close" data-tag-nav="close-rotate" aria-label="${tr('Đóng', 'Close')}">×</button></div>
    <div class="mobile-only-ctrl mobile-top-bar">
      <button type="button" class="mobile-float-btn" id="tag-mobile-chat" data-tag-nav="chat" aria-label="${tr('Trò chuyện', 'Chat')}">💬</button>
      <button type="button" class="mobile-float-btn" id="tag-mobile-settings" data-tag-nav="settings" aria-label="${tr('Cài đặt', 'Settings')}">⚙</button>
    </div>
    <button type="button" class="mobile-only-ctrl mobile-float-btn mobile-back-btn" id="tag-mobile-back" data-tag-nav="back" aria-label="${tr('Quay lại', 'Back')}">←</button>
    <div class="duel-stage-viewport">
      <main class="duel-arena-grid tag-arena-grid">
        <aside class="left-hud-column tag-left-hud">
          <div class="tag-corner-slot" data-role="opp">${topLeftHud}</div>
          <div class="hud-prompt-dock" id="tag-prompt-dock">${promptBuilt.html}</div>
          <div id="tag-card-detail" class="scroll-viewer"></div>
          <div class="tag-corner-slot" data-role="self">${botLeftHud}</div>
        </aside>
        <nav class="phase-ladder imperial-panel" aria-label="${tr('Thanh Phase dọc', 'Phase Ladder')}">
          <div class="turn-chip" id="tag-turn-info">L${viewState.turn}</div>
          <ol class="phase-track" id="tag-phase-track"></ol>
        </nav>
        <div class="arena-column">
          <div class="opp-hand-row tag-top-hands">
            <div class="tag-opp-backs">${oppBacks}${topOppCount > 8 ? `<span class="opp-hand-more">+${topOppCount - 8}</span>` : ''}</div>
          </div>
          <section class="brocade-mat tag-brocade-mat" id="tag-mat-root" aria-label="${tr('Sân Chiến Đấu 2vs2', '2v2 Duel Field')}">
            <span class="corner-motif tl" aria-hidden="true"></span><span class="corner-motif tr" aria-hidden="true"></span>
            <span class="corner-motif bl" aria-hidden="true"></span><span class="corner-motif br" aria-hidden="true"></span>
            <div class="mat-inner duel-field" id="tag-board-root">
              <div id="tag-draw-overlay" class="anim-overlay hidden" aria-hidden="true"></div>
              <div id="tag-cutin-overlay" class="anim-overlay hidden" aria-hidden="true"></div>
              <div class="board-row tag-board-row opp-back">
                <div class="pile-slot" id="tag-opp-deck"></div>
                <div class="spell-row tag-slots-6" id="tag-opp-spells">${oppBoard.spells.map((c) => renderTagSlotHtml(viewState, c, true, 'spells', oppT, slotCtx)).join('')}</div>
                <div class="pile-slot" id="tag-opp-extra"></div>
              </div>
              <div class="board-row tag-board-row opp-front">
                <div class="pile-slot" id="tag-opp-grave"></div>
                <div class="field-row tag-slots-6" id="tag-opp-monsters">${oppBoard.monsters.map((c) => renderTagSlotHtml(viewState, c, true, 'monsters', oppT, slotCtx)).join('')}</div>
                <div class="field-zone-slot" id="tag-opp-field">${renderTagSlotHtml(viewState, oppBoard.field, true, 'field', oppT, slotCtx)}</div>
              </div>
              <div class="battle-divider"><span class="divider-label">${escapeHtml(divLabel)}</span>${thinkHtml}</div>
              <div class="board-row tag-board-row self-front">
                <div class="field-zone-slot" id="tag-self-field">${renderTagSlotHtml(viewState, myBoard.field, false, 'field', myT, slotCtx)}</div>
                <div class="field-row tag-slots-6" id="tag-self-monsters">${myBoard.monsters.map((c) => renderTagSlotHtml(viewState, c, false, 'monsters', myT, slotCtx)).join('')}</div>
                <div class="pile-slot" id="tag-self-grave"></div>
              </div>
              <div class="board-row tag-board-row self-back">
                <div class="pile-slot" id="tag-self-extra"></div>
                <div class="spell-row tag-slots-6" id="tag-self-spells">${myBoard.spells.map((c) => renderTagSlotHtml(viewState, c, false, 'spells', myT, slotCtx)).join('')}</div>
                <div class="pile-slot" id="tag-self-deck"></div>
              </div>
            </div>
          </section>
          <section class="self-hand-dock tag-hand-dock${myControl || isMateTurn ? ' has-cards' : ' is-watching'}" aria-label="${tr('Bài trên tay theo lượt', 'Active Turn Hand')}">${handDockHtml}</section>
        </div>
        <aside class="right-utility-rail tag-right-hud" aria-label="${tr('Tiện ích & Ghế phải 2vs2', 'Right Seats & Utilities')}">
          <div class="tag-corner-slot tag-right-top">${topRightHud}</div>
          <div class="tag-right-center">
            <div class="tag-ctrl-dock">
              <div class="rail-top-icons tag-ctrl-icons">
                <button type="button" class="rail-icon-btn" id="tag-btn-chat" data-tag-nav="chat"></button>
                <button type="button" class="rail-icon-btn" id="tag-btn-back" data-tag-nav="back" title="${tr('Quay lại / Menu trận đấu', 'Back / Menu')}" aria-label="${tr('Quay lại', 'Back')}">←</button>
                <button type="button" class="rail-icon-btn" id="tag-btn-settings" data-tag-nav="settings"></button>
              </div>
              <div class="tag-ctrl-sep" aria-hidden="true"></div>
              <div class="rail-mid-orb"><button type="button" class="chain-orb-btn on" id="tag-btn-chain" data-tag-nav="chain"></button></div>
              <div class="tag-ctrl-foot">
                <div class="rail-anim-controls tag-rail-speed">
                  <button type="button" class="rail-pill-btn" id="tag-btn-speed" data-tag-nav="speed">×1</button>
                  <button type="button" class="rail-pill-btn skip-btn hidden" id="tag-btn-skip" data-tag-nav="skip">${tr('Bỏ qua', 'Skip')}</button>
                </div>
                <div class="rail-match-tag tag-room-chip" title="${escapeHtml(roomTag)}">
                  <span class="tag-room-code-txt">${escapeHtml(roomCodePart || roomTag)}</span>
                  ${roomSeatPart ? `<span class="tag-room-seat-pill">${escapeHtml(roomSeatPart)}</span>` : ''}
                </div>
              </div>
            </div>
            ${renderTagHistoryPanelHtml(tagHistory, viewerSeat)}
          </div>
          <div class="tag-corner-slot tag-right-bot">${botRightHud}</div>
        </aside>
      </main>
    </div>
    <section id="tag-prompt-overlay" class="prompt-panel hidden" aria-live="polite"></section>
    <section id="tag-surrender-dock" class="tag-surrender-dock hidden" aria-live="assertive"></section>
    <div id="tag-phase-overlay" class="ribbon-screen-overlay hidden" aria-hidden="true"></div>
    <div id="tag-result-overlay" class="ribbon-screen-overlay hidden" aria-hidden="true"></div>`;

  const refs = collectTagUiRefs(container, viewerSeat);
  const allyTeamGraves = collectTeamGraveCards(viewState, myT), oppTeamGraves = collectTeamGraveCards(viewState, oppT);
  const topGraveDef = (list) => { const t = list?.[0]; return t && !t.hidden ? getCardDef(t.id) : null; };
  renderPhysicalPile(container.querySelector('#tag-opp-deck'), { count: oppPilePl?.deck?.length || 0, label: `${tr('Bộ', 'D')} ${TAG_SEAT_LABELS[oppPileSeat]}`, kind: 'oppDeck' });
  renderPhysicalPile(container.querySelector('#tag-opp-extra'), { count: oppPilePl?.extra?.length || 0, label: `${tr('Phụ', 'EX')} ${TAG_SEAT_LABELS[oppPileSeat]}`, kind: 'oppExtra', onClick: () => handlers.onOpenZone?.('extra', oppPileSeat) });
  renderPhysicalPile(container.querySelector('#tag-opp-grave'), { count: oppTeamGraves.length, label: tr('Mộ Địch', 'Opp GY'), kind: 'oppGrave', topCardDef: topGraveDef(oppTeamGraves), tooltip: tr(`Xem Mộ phe Đối thủ (${oppTeamGraves.length} lá · 2A & 2B)`, `Inspect Opponent Team GY (${oppTeamGraves.length} · 2A & 2B)`), onClick: () => handlers.onOpenZone?.('grave', 'opp') });
  renderPhysicalPile(container.querySelector('#tag-self-deck'), { count: allyPilePl?.deck?.length || 0, label: `${tr('Bộ', 'D')} ${TAG_SEAT_LABELS[allyPileSeat]}`, kind: 'selfDeck', tooltip: tr('Nhấp để Đầu hàng', 'Click to Surrender'), onClick: () => handlers.onOpenSurrender?.() });
  renderPhysicalPile(container.querySelector('#tag-self-extra'), { count: allyPilePl?.extra?.length || 0, label: `${tr('Phụ', 'EX')} ${TAG_SEAT_LABELS[allyPileSeat]}`, kind: 'selfExtra', onClick: () => handlers.onOpenZone?.('extra', allyPileSeat) });
  renderPhysicalPile(container.querySelector('#tag-self-grave'), { count: allyTeamGraves.length, label: tr('Mộ Phe ta', 'Ally GY'), kind: 'selfGrave', topCardDef: topGraveDef(allyTeamGraves), tooltip: tr(`Xem Mộ Phe ta (${allyTeamGraves.length} lá · 1A & 1B)`, `Inspect Ally Team GY (${allyTeamGraves.length} · 1A & 1B)`), onClick: () => handlers.onOpenZone?.('grave', 'ally') });

  renderVerticalPhaseLadder(refs, viewState, legalActions, viewerSeat, { onAction: handlers.onAction }, {
    isAllyTurn: teamOf(viewState.active) === myT, turnChipText: `L${viewState.turn}·${TAG_SEAT_LABELS[viewState.active]}`
  });
  renderRightUtilityRail(refs, { chainOn, unreadChat, chatOpen, logOpen: false, animSpeed, animBusy });
  renderCardDetail(container.querySelector('#tag-card-detail'), selectedHidden ? null : getCardDef(selectedCardId), {
    emptyText: selectedHidden ? tr('Lá bài đang úp của đối thủ — không thể xem chi tiết.', 'Opponent face-down card — details hidden.') : undefined
  });
  renderTagCenterPopup(container.querySelector('#tag-prompt-overlay'), viewState, myControl ? legalActions : [], viewerSeat, {
    onAction: handlers.onAction, onDuplicateEquip: handlers.onDuplicateEquip,
    onSelectCard: (uid) => handlers.onHoverCard?.(uid),
    onInspectDef: (def) => renderCardDetail(container.querySelector('#tag-card-detail'), def, {})
  }, { animBusy });
  renderTagSurrenderDock(container.querySelector('#tag-surrender-dock'), viewState, viewerSeat, handlers.onAction);
  if (shouldFlip && prevRects) animateArenaResize(container, prevRects, { durationMs: 780, speed: animSpeed, handSwitched });

  container._tagRenderedActs = promptBuilt.actions;
  const handEl = container.querySelector('#tag-self-hand');
  if (handEl && prevScroll) handEl.scrollLeft = prevScroll;
  const histEl = container.querySelector('#tag-history-list');
  container.dataset.histCount = String(tagHistory.length);
  if (histEl && prevHistScroll && tagHistory.length === prevHistCount) histEl.scrollTop = prevHistScroll;
  container.querySelectorAll('[data-card-id]').forEach((el) => { const d = getCardDef(el.dataset.cardId); if (d) attachCardArt(el.querySelector('.mini-card-art'), d); });

  if (!container._tagDelegated) {
    container._tagDelegated = true;
    container.addEventListener('click', (e) => {
      const h = container._tagHandlers, t = e.target;
      if (!h) return;
      const zoneSpec = t?.closest?.('[data-tag-zone]')?.dataset?.tagZone;
      if (zoneSpec) { const [z, s] = zoneSpec.split(':'); h.onOpenZone?.(z, Number(s)); return; }
      const nav = t?.closest?.('[data-tag-nav]')?.dataset?.tagNav;
      if (nav) {
        if (nav === 'speed') h.onCycleSpeed?.();
        else if (nav === 'skip') h.onSkipAnim?.();
        else if (nav === 'chain') h.onToggleChain?.();
        else if (nav === 'chat') h.onToggleChat?.();
        else if (nav === 'settings' || nav === 'back') h.onOpenSettings?.();
        else if (nav === 'open-grave-picker') h.onOpenGravePicker?.();
        else if (nav === 'close-rotate') container.classList.add('rotate-dismissed');
        return;
      }
      const histCard = t?.closest?.('[data-hist-card]')?.dataset?.histCard;
      if (histCard) { h.onInspectHistoryCard?.(histCard); return; }
      const actBtn = t?.closest?.('[data-tag-act]');
      if (actBtn) { const act = container._tagRenderedActs?.[Number(actBtn.dataset.tagAct)]; if (act) h.onAction?.(act); return; }
      const cardBtn = t?.closest?.('[data-tag-click]');
      if (cardBtn) { e.stopPropagation(); h.onCardClick?.(cardBtn.dataset.tagClick, cardBtn, cardBtn.dataset.cardId || null, cardBtn.dataset.hidden === '1'); }
    });
  }
  container._tagHandlers = handlers;
}
