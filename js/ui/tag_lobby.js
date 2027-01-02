// Bộ điều phối trận đấu 2vs2 Tag Duel (Offline, Co-op & PvP 4P): dùng chung Settings, Chat, CardMenu, ZoneModal, Clock 4P & Hàng đợi VFX tuần tự

import { createRandomSeed } from '../engine/rng.js';
import { applyTurnTimeoutRule, createTurnClock, extendComboTimer, pickAutoTimeoutAction, resetTurnTimer, tickTurnClock } from '../engine/clock.js';
import { clearActiveTagDuel, loadActiveTagDuel, saveActiveTagDuel, setActiveDuelAutoResume, setActiveTagDuelAutoResume } from '../duel_resume.js';
import { TAG_SEAT_LABELS, createTagGame, maskTagEventsForPlayer, maskTagStateForPlayer } from '../engine/tag_state.js';
import { getDuplicateEquipBlockInfo } from '../engine/card_mechanics.js';
import { TAG_SURRENDER_ACTION_TYPES } from '../engine/tag_surrender.js';
import { dispatchTag, getTagLegalActions } from '../engine/tag_actions.js';
import { buildAIDeckByDifficulty } from '../ai/deck_builder.js';
import { chooseTagAiAction, shouldAiYieldToHumanTeammate } from '../ai/tag_ai.js';
import { createTagOnlineSession } from '../net/tag_session.js';
import { clearTagResumeSession } from '../net/tag_sync.js';
import { getCardDef } from '../data/cards.js';
import { tr } from '../i18n.js';
import { renderCardDetail } from './cardview.js';
import { bindMobileArenaScaling } from './board_hud.js';
import { buildCardMenuActions, closeCardActionMenu, openCardActionMenu } from './card_menu.js';
import { findTagCardIdForPopup, openDuplicateEquipPopup } from './duel_ux.js';
import { openSettingsDialog, renderChatDrawer, renderPostDuelModal } from './chat_panel.js';
import { notifyTagSurrenderEvents, openTagSurrenderFlow } from './tag_surrender_ui.js';
import { appendTagHistory } from './tag_history.js';
import { renderZoneModal } from './menu.js';
import { collectTagUiRefs, renderTagDuelScreen, syncTagClockUi, syncTagSelectionDom, syncTagSpeedUi } from './tag_board.js';
import { formatTagLiveAction, isTagViewerInControl } from './tag_slots.js';
import { collectGraveTargetGroups, openGraveInspectorModal, renderGraveTargetPicker, renderTagPositionModal } from './grave_picker.js';
import { createTagLobbyFlow } from './tag_lobby_modal.js';
import { createAnimationQueue, nextAnimSpeed } from './animationQueue.js';
import { isChanceOverlayActive, syncChancePendingOverlays } from './coin_toss.js';
import { playExodiaFullSequence } from './exodia_fx.js';

export function createTagDuelController({
  screenEl, modalEl, chatDrawerEl, cardActionMenuEl, getProfile, getPlayerName, getAuthUser, onOpenAuth, onOpenDeckBuilder,
  audio, onSaveAudio, onSavePref, onToggleLang, onToggleReduceMotion, onBackMenu, onShowTagScreen
}) {
  let tagState = null, onlineView = null, onlineSession = null, lastOfflineOpts = { difficulty: 'medium', startingPlayer: 0 };
  let viewerSeat = 0, aiDifficulty = 'medium', aiTimer = null, aiToken = 0, clockTimer = null, postModalTimer = null;
  let selectedCardUid = null, selectedCardId = null, selectedHidden = false, selectedAttackerUid = null;
  let tagClock = createTurnClock({ playerCount: 4 }), lastClockTurn = 1, clockSyncTicks = 0, lastHandSeat = -1;
  let chatOpen = false, unreadChat = 0, chatMessages = [], tagHistory = [], postShown = false, viewQueue = Promise.resolve(), viewGen = 0;
  let liveActionText = '', gravePickerMinimized = false, lastPendingSig = '', openGraveTab = null, inWaitingRoom = false, lastOnlineRound = 0, roomClosedByHost = false;

  const getSpeed = () => getProfile?.()?.animSpeed || 1;
  const isActiveView = () => Boolean(screenEl && !screenEl.classList.contains('hidden') && (onlineView || tagState));
  const getCurrentView = () => (onlineView ? onlineView.state : (tagState ? maskTagStateForPlayer(tagState, viewerSeat) : null));
  const getChainOn = () => { const v = getCurrentView(); return v ? v.chainToggle?.[viewerSeat] !== false : true; };
  const syncRail = () => syncTagSpeedUi(screenEl, { chainOn: getChainOn(), unreadChat, chatOpen, animSpeed: getSpeed(), animBusy: animQueue.isBusy() });

  const animQueue = createAnimationQueue({
    mode: '2v2', getUi: () => collectTagUiRefs(screenEl, viewerSeat), getReduceMotion: () => Boolean(getProfile?.()?.reduceMotion),
    getSpeed, getAudioSettings: () => audio?.getSettings?.() || getProfile?.()?.audio || {}, onExodiaWin: (opts) => playExodiaFullSequence(opts),
    onAutoInspect: (cardId) => { const d = getCardDef(cardId); if (!d) return; selectedCardId = cardId; selectedHidden = false; const det = screenEl?.querySelector?.('#tag-card-detail'); if (det) renderCardDetail(det, d, {}); },
    onLockChange: () => syncRail()
  });
  const syncMobileScale = bindMobileArenaScaling(screenEl, {}, { stageW: 1260, stageH: 690 });

  const lobby = createTagLobbyFlow({
    modalEl, getProfile, getPlayerName, getAuthUser, onOpenAuth, onOpenDeckBuilder,
    onResumeOffline: () => { const s = loadActiveTagDuel(); if (s) resumeOfflineTag(s); },
    onStartOffline: (opts) => startOfflineTag(opts), onCloseOnline: () => closeOnline(),
    onLaunchRoom: (opts) => onlineSession?.startMatch?.(opts),
    onToggleReady: (ready, deck) => onlineSession?.setMyReady?.(ready, deck),
    onSyncDeck: (deck) => onlineSession?.updateMyDeck?.(deck),
    onBindOnline: async (transport, info, shouldRestore) => { bindOnlineSession(transport, info); if (shouldRestore) await onlineSession?.restoreHostState?.(); }
  });

  const persistOfflineTag = (resumeOnBoot = true) => { if (onlineSession) return; if (!tagState || tagState.winner !== null) { clearActiveTagDuel(); return; } saveActiveTagDuel({ tagState, viewerSeat, aiDifficulty, lastOfflineOpts, tagClock, lastClockTurn, liveActionText, tagHistory, resumeOnBoot }); };
  const stopMatchTimers = () => { if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; } if (clockTimer) { clearInterval(clockTimer); clockTimer = null; } if (postModalTimer) { clearTimeout(postModalTimer); postModalTimer = null; } aiToken += 1; animQueue.clear(); closeCardActionMenu(cardActionMenuEl); };
  const stopTimers = () => { stopMatchTimers(); viewGen += 1; };
  const closeOnline = () => { onlineSession?.destroy?.(); onlineSession = null; onlineView = null; inWaitingRoom = false; lastOnlineRound = 0; roomClosedByHost = false; };
  const leaveToMenu = () => { if (!onlineSession && tagState?.winner === null) setActiveTagDuelAutoResume(false); stopTimers(); closeOnline(); tagState = null; lobby.clearRoom(); chatOpen = false; chatDrawerEl?.classList.add('hidden'); onBackMenu?.(false); };
  const leaveRoomAndMenu = (reopenLobby = false) => { const tab = lobby.getTab(); onlineSession?.leaveRoom?.().catch(() => {}); clearTagResumeSession(); leaveToMenu(); if (reopenLobby) lobby.openLobby(tab); };
  function returnToRoomLobby() {
    if (!onlineSession || roomClosedByHost) { const closed = roomClosedByHost; leaveRoomAndMenu(false); if (closed) lobby.notifyHostCancelled(); else lobby.openLobby(lobby.getTab()); return; }
    inWaitingRoom = true; stopMatchTimers(); chatOpen = false; chatDrawerEl?.classList.add('hidden');
    lobby.setMatchRound(onlineSession.getMatchRound());
    onBackMenu?.(true);
    if (onlineSession.role === 'host') onlineSession.reopenLobby(lobby.getRoomOpts()).catch(() => {});
    lobby.setSeats(onlineSession.getSeats(), false);
    lobby.openLobby(lobby.getTab(), tr('Đã giữ phòng & các kỳ thủ cũ — bấm "Sẵn sàng" để đấu tiếp hoặc "Rời phòng".', 'Room & players kept — click "Ready" to play again or "Leave Room".'));
  }

  function renderTagChat() {
    if (!isActiveView()) return;
    renderChatDrawer(chatDrawerEl, { open: chatOpen, messages: chatMessages, onlineMode: Boolean(onlineSession) }, {
      onClose: () => { chatOpen = false; renderTagChat(); syncRail(); },
      onSend: (text) => { const sender = `${getPlayerName?.() || tr('Bạn', 'You')} (${TAG_SEAT_LABELS[viewerSeat]})`; if (onlineSession) onlineSession.sendChat(text, sender); else { chatMessages.push({ sender, text, isSelf: true }); renderTagChat(); } }
    });
  }
  function startClockLoop() {
    if (clockTimer) return;
    clockTimer = setInterval(() => {
      if (!isActiveView() || animQueue.isBusy() || isChanceOverlayActive()) return;
      const v = getCurrentView(); if (!v || v.winner !== null) return;
      const actor = v.pending?.player ?? v.active, ticked = tickTurnClock(tagClock, actor, 1);
      tagClock = ticked.clock; syncTagClockUi(screenEl, tagClock, actor, true);
      if (onlineSession?.role === 'host') { clockSyncTicks += 1; if (clockSyncTicks % 3 === 0 || ticked.timedOut || ticked.matchTimeOver) onlineSession.syncHostClock(tagClock); }
      if (ticked.matchTimeOver && (!onlineSession || onlineSession.role === 'host')) { sendTagAction({ type: 'MATCH_TIME_OVER', player: actor }); return; }
      if (ticked.timedOut && (!onlineSession || onlineSession.role === 'host')) {
        const rule = applyTurnTimeoutRule(tagClock, actor); tagClock = rule.clock; syncTagClockUi(screenEl, tagClock, actor, true); if (onlineSession?.role === 'host') onlineSession.syncHostClock(tagClock);
        if (rule.penalty === 'WARNING_AUTO_END') { const full = onlineSession ? onlineSession.getFullState() : tagState, autoAct = full ? pickAutoTimeoutAction(getTagLegalActions(full, actor)) : null; if (autoAct) sendTagAction(autoAct); } else sendTagAction({ type: 'TIMEOUT_LOSS', player: actor });
      }
    }, 1000);
  }
  function sendTagAction(act) {
    const isPrio = act && (act.type === 'SET_CHAIN_TOGGLE' || TAG_SURRENDER_ACTION_TYPES.has(act.type));
    if (!act || (animQueue.isBusy() && !isPrio)) return;
    closeCardActionMenu(cardActionMenuEl);
    if (onlineSession) { onlineSession.sendAction(act); return; }
    if (!tagState) return;
    try {
      const prevTurn = tagState.turn, res = dispatchTag(tagState, act); tagState = res.nextState;
      tagClock = tagState.turn !== prevTurn ? resetTurnTimer(tagClock, tagState.active) : extendComboTimer(tagClock, act.player, act.type);
      selectedAttackerUid = null; persistOfflineTag(true); scheduleAiAfter(renderArena(maskTagEventsForPlayer(res.events, viewerSeat)));
    } catch { /* bỏ qua hành động không hợp lệ */ }
  }
  const getLegal = () => (onlineView ? (onlineView.legalActions || []) : (tagState ? getTagLegalActions(tagState, viewerSeat) : []));
  const showGravePicker = (v, legal, initialSeat = null) => {
    gravePickerMinimized = false;
    renderGraveTargetPicker(modalEl, { viewState: v, legalActions: legal, viewer: viewerSeat, is2v2: true, initialSeat, onSelectCard: (uid, cid) => { selectedCardUid = uid; selectedCardId = cid; selectedHidden = false; renderCardDetail(screenEl?.querySelector('#tag-card-detail'), getCardDef(cid), {}); }, onAction: sendTagAction, onMinimize: () => { gravePickerMinimized = true; } });
  };
  function openZone(zone, target) {
    const v = getCurrentView(); if (!v) return;
    if (zone === 'grave') {
      const legal = getLegal(), seatNum = typeof target === 'number' ? target : null;
      if (isTagViewerInControl(v, legal, viewerSeat) && collectGraveTargetGroups(v, legal, viewerSeat, { is2v2: true }).totalTargets > 0) { openGraveTab = null; showGravePicker(v, legal, seatNum); return; }
      openGraveTab = seatNum !== null ? `s:${seatNum}` : (target === 'opp' ? 'opp' : 'ally');
      openGraveInspectorModal(modalEl, { viewState: v, viewer: viewerSeat, is2v2: true, initialTab: openGraveTab, activeCardUid: selectedCardUid, onTabChange: (id) => { openGraveTab = id; }, onClose: () => { openGraveTab = null; }, onInspect: (uid, cid) => { if (cid) { selectedCardUid = uid; selectedCardId = cid; selectedHidden = false; renderCardDetail(screenEl?.querySelector('#tag-card-detail'), getCardDef(cid), {}); } } });
      return;
    }
    const seat = typeof target === 'number' ? target : viewerSeat, raw = v.players[seat]?.extra || []; openGraveTab = null;
    renderZoneModal(modalEl, tr(`Bộ bài Phụ · ${TAG_SEAT_LABELS[seat]}`, `Extra Deck · ${TAG_SEAT_LABELS[seat]}`), raw, { onInspect: (uid) => { const h = raw.find((c) => c.uid === uid); if (h && !h.hidden) { selectedCardUid = uid; selectedCardId = h.id; selectedHidden = false; renderCardDetail(screenEl?.querySelector('#tag-card-detail'), getCardDef(h.id), {}); } } });
  }
  function openTagSettings() {
    const v = getCurrentView(), room = lobby.getActiveRoom();
    const statusText = room?.roomId ? tr(`2vs2 Online · Phòng ${room.roomId} (${TAG_SEAT_LABELS[viewerSeat]})`, `2v2 Online · Room ${room.roomId} (${TAG_SEAT_LABELS[viewerSeat]})`) : tr(`2vs2 Offline · Lượt ${v?.turn || 1}`, `2v2 Offline · Turn ${v?.turn || 1}`);
    openSettingsDialog(modalEl, {
      audio, getProfile, onSaveAudio: (p) => onSaveAudio?.(p), onToggleReduceMotion: () => onToggleReduceMotion?.(),
      onCycleSpeed: () => { onSavePref?.({ animSpeed: nextAnimSpeed(getSpeed()) }); syncRail(); },
      onToggleLang: () => { onToggleLang?.(); if (isActiveView()) renderArena(); },
      getStatusText: () => statusText, canSurrender: () => v && v.winner === null && !v.players[viewerSeat]?.eliminated, isSandbox: () => false,
      onReplay: () => (onlineSession ? (v?.winner !== null ? returnToRoomLobby() : leaveRoomAndMenu(true)) : startOfflineTag(lastOfflineOpts)),
      onBackMenu: () => (onlineSession ? leaveRoomAndMenu(false) : leaveToMenu()),
      onSurrender: () => openTagSurrenderFlow(modalEl, getCurrentView(), viewerSeat, sendTagAction)
    });
  }

  function renderArena(recentEvents = []) {
    const view = getCurrentView();
    if (!screenEl || !view) return Promise.resolve();
    const legal = onlineView ? (onlineView.legalActions || []) : getTagLegalActions(tagState, viewerSeat);
    const myControl = isTagViewerInControl(view, legal, viewerSeat);
    const curHandSeat = myControl ? viewerSeat : (typeof view.pending?.player === 'number' ? view.pending.player : view.active);
    const handSwitched = lastHandSeat !== -1 && curHandSeat !== lastHandSeat;
    lastHandSeat = curHandSeat;
    if (!myControl) closeCardActionMenu(cardActionMenuEl);
    if (recentEvents.length > 0) tagHistory = appendTagHistory(tagHistory, recentEvents, view);
    if (recentEvents.length > 0 || !liveActionText) liveActionText = formatTagLiveAction(recentEvents, view);
    if (!selectedCardId) selectedCardId = view.players[viewerSeat]?.hand?.find((c) => !c.hidden)?.id || null;
    if (!myControl || (selectedAttackerUid && (view.phase !== 'BP' || !legal.some((a) => a.type === 'DECLARE_ATTACK' && a.attackerUid === selectedAttackerUid)))) selectedAttackerUid = null;

    const pSig = view.pending ? `${view.pending.type}:${view.pending.player ?? ''}:${view.pending.cardUid || view.pending.activation?.cardUid || ''}:${view.pending.validTargetUids?.length || 0}` : '';
    if (pSig !== lastPendingSig) { lastPendingSig = pSig; gravePickerMinimized = false; }
    const room = lobby.getActiveRoom();
    renderTagDuelScreen(screenEl, {
      viewState: view, legalActions: legal, viewerSeat, selectedCardId, selectedCardUid, selectedHidden, selectedAttackerUid,
      animSpeed: getSpeed(), animBusy: animQueue.isBusy(), clock: tagClock, clockActive: true,
      chainOn: getChainOn(), unreadChat, chatOpen, roomTag: room?.roomId ? `${room.roomId}·${TAG_SEAT_LABELS[viewerSeat]}` : `2vs2·${TAG_SEAT_LABELS[viewerSeat]}`,
      liveActionText, handSwitched, tagHistory
    }, {
      onInspectHistoryCard: (cid) => { const d = getCardDef(cid); if (!d) return; selectedCardId = cid; selectedHidden = false; renderCardDetail(screenEl?.querySelector('#tag-card-detail'), d, {}); },
      onHoverCard: (uid) => { const cid = findTagCardIdForPopup(view, viewerSeat, uid); if (cid) renderCardDetail(screenEl?.querySelector('#tag-card-detail'), getCardDef(cid), {}); },
      onCardClick: (uid, anchorEl, cardId, isHid) => {
        selectedCardUid = uid; selectedHidden = isHid; if (!isHid && cardId) selectedCardId = cardId;
        syncTagSelectionDom(screenEl, { viewState: view, legalActions: myControl ? legal : [], viewerSeat, selectedCardUid, selectedCardId, selectedHidden });
        if (!myControl || animQueue.isBusy()) { closeCardActionMenu(cardActionMenuEl); return; }
        const dupEquip = getDuplicateEquipBlockInfo(view, uid, true);
        if (dupEquip) { closeCardActionMenu(cardActionMenuEl); openDuplicateEquipPopup(modalEl, dupEquip); return; }
        const def = !isHid && cardId ? getCardDef(cardId) : null;
        const items = buildCardMenuActions(uid, legal, { cardId, state: view, player: viewerSeat, is2v2: true, seatLabels: TAG_SEAT_LABELS, selectedAttackerUid, isSelectedAttacker: selectedAttackerUid === uid });
        openCardActionMenu(cardActionMenuEl, anchorEl, def, items, { onAction: sendTagAction, onDuplicateEquip: (info) => openDuplicateEquipPopup(modalEl, info), onToggleAttacker: () => { selectedAttackerUid = selectedAttackerUid === uid ? null : uid; renderArena(); } });
      },
      onCycleSpeed: () => { onSavePref?.({ animSpeed: nextAnimSpeed(getSpeed()) }); syncRail(); },
      onSkipAnim: () => { animQueue.skip(); syncRail(); },
      onToggleChain: () => sendTagAction({ type: 'SET_CHAIN_TOGGLE', player: viewerSeat, enabled: !getChainOn() }),
      onToggleChat: () => { chatOpen = !chatOpen; if (chatOpen) unreadChat = 0; renderTagChat(); syncRail(); },
      onOpenSettings: openTagSettings, onOpenGravePicker: () => showGravePicker(getCurrentView(), getLegal(), null),
      onOpenSurrender: () => openTagSurrenderFlow(modalEl, view, viewerSeat, sendTagAction),
      onOpenZone: openZone, onAction: sendTagAction, onDuplicateEquip: (info) => openDuplicateEquipPopup(modalEl, info)
    });
    syncMobileScale(); notifyTagSurrenderEvents(modalEl, recentEvents, view, viewerSeat);
    if (openGraveTab && modalEl && !modalEl.classList.contains('hidden') && modalEl.querySelector?.('.zone-modal-box')) openZone('grave', openGraveTab.startsWith('s:') ? Number(openGraveTab.slice(2)) : openGraveTab);

    const syncPendingModal = () => {
      if (!isActiveView()) return;
      const cur = getCurrentView(), curLegal = getLegal(), inCtrl = isTagViewerInControl(cur, curLegal, viewerSeat);
      const dRoller = (cur?.pending?.type === 'ROLL_DICE' || cur?.pending?.type === 'CHOOSE_COIN') ? `${TAG_SEAT_LABELS[cur.pending.player] || ''} · ${cur.players?.[cur.pending.player]?.name || ''}` : '';
      syncChancePendingOverlays(cur, viewerSeat, { rollerLabel: dRoller, canInteract: inCtrl, onTriggerRoll: () => sendTagAction({ type: 'ROLL_DICE', player: viewerSeat }), onChooseCoin: (call) => sendTagAction({ type: 'FLIP_COIN', player: viewerSeat, call }) });
      if (!cur || !inCtrl) { if (modalEl?.querySelector?.('.grave-picker-modal, .pos-picker-modal')) modalEl.classList.add('hidden'); return; }
      if (cur.pending?.type === 'SELECT_TARGET' && collectGraveTargetGroups(cur, curLegal, viewerSeat, { is2v2: true }).totalTargets > 0) { if (!gravePickerMinimized) showGravePicker(cur, curLegal, null); }
      else if (cur.pending?.type === 'SELECT_POSITION') renderTagPositionModal(modalEl, cur.pending, curLegal, { onAction: sendTagAction });
      else if (modalEl?.querySelector?.('.grave-picker-modal, .pos-picker-modal')) modalEl.classList.add('hidden');
    };
    if (view.winner !== null && !postShown) {
      postShown = true;
      postModalTimer = setTimeout(() => { if (!isActiveView()) return; renderPostDuelModal(modalEl, { winner: view.winner, viewer: viewerSeat % 2, reason: view.winReason || '', isOnline: Boolean(onlineSession), isTagRoom: Boolean(onlineSession) }, { onNewDuel: () => (onlineSession ? returnToRoomLobby() : startOfflineTag(lastOfflineOpts)), onBackMenu: () => (onlineSession ? leaveRoomAndMenu(false) : leaveToMenu()) }); }, 2100);
    }
    if (recentEvents.length > 0) { audio?.playEventsAudio?.(recentEvents, viewerSeat, true); return animQueue.enqueue(recentEvents, viewerSeat).then(() => syncPendingModal()); }
    syncPendingModal(); return Promise.resolve();
  }

  function scheduleAiAfter(playPromise) {
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    const tok = ++aiToken, isHost = Boolean(onlineSession && onlineSession.role === 'host');
    const st = isHost ? onlineSession.getFullState() : tagState;
    if (!st || st.winner !== null) return;
    let aiSeat = null;
    if (st.pending?.type === 'CHAIN_RESPONSE') {
      const t = st.pending.respondingTeam;
      const cand = [t, t + 2].find((s) => st.players[s] && !st.players[s].eliminated && st.players[s].seatType === 'ai' && !shouldAiYieldToHumanTeammate(st, s));
      if (cand !== undefined) aiSeat = cand;
    } else if (st.players[st.pending?.player ?? st.active]?.seatType === 'ai') aiSeat = st.pending?.player ?? st.active;
    if (aiSeat === null) return;

    Promise.resolve(playPromise).catch(() => {}).then(() => {
      if (tok !== aiToken) return;
      aiTimer = setTimeout(async () => {
        aiTimer = null; if (tok !== aiToken) return;
        if (isHost) { await onlineSession?.stepAiIfReady?.(); return; }
        if (!tagState || tagState.winner !== null) return;
        const act = chooseTagAiAction(tagState, aiSeat, aiDifficulty); if (!act) return;
        const prevTurn = tagState.turn, res = dispatchTag(tagState, act); tagState = res.nextState;
        if (tagState.turn !== prevTurn) tagClock = resetTurnTimer(tagClock, tagState.active);
        persistOfflineTag(true);
        scheduleAiAfter(renderArena(maskTagEventsForPlayer(res.events, viewerSeat)));
      }, Math.max(160, Math.round(860 / getSpeed())));
    });
  }

  function enterOfflineMatch(state, events, { seat = 0, clock = null, clockTurn = 1, liveText = '', history = [] } = {}) {
    tagState = state; viewerSeat = seat; tagClock = clock?.players?.length === 4 ? clock : createTurnClock({ playerCount: 4 });
    lastClockTurn = clockTurn; liveActionText = liveText; tagHistory = Array.isArray(history) ? history.slice(-70) : [];
    selectedCardUid = null; selectedCardId = null; selectedHidden = false; selectedAttackerUid = null; lastHandSeat = -1;
    chatMessages = []; unreadChat = 0; chatOpen = false; postShown = false;
    persistOfflineTag(true); modalEl?.classList.add('hidden'); onShowTagScreen?.(); startClockLoop(); scheduleAiAfter(renderArena(events));
  }
  function startOfflineTag({ difficulty = 'medium', startingPlayer = 0, deck = null } = {}) {
    stopTimers(); closeOnline(); setActiveDuelAutoResume(false); aiDifficulty = difficulty; lastOfflineOpts = { difficulty, startingPlayer, deck };
    const seed = createRandomSeed(), myDeck = deck || getProfile?.()?.onlineDeck || getProfile?.()?.deck;
    const decks = [myDeck, buildAIDeckByDifficulty(difficulty, seed + 11, { fullCardPool: true }), buildAIDeckByDifficulty(difficulty, seed + 22, { fullCardPool: true }), buildAIDeckByDifficulty(difficulty, seed + 33, { fullCardPool: true })];
    const names = [getPlayerName?.() || tr('Bạn (1A)', 'You (1A)'), tr('AI Địch 2A', 'AI Opp 2A'), tr('AI Đồng đội 1B', 'AI Ally 1B'), tr('AI Địch 2B', 'AI Opp 2B')];
    const res = createTagGame({ seed, decks, startingPlayer, seatTypes: ['human', 'ai', 'ai', 'ai'], names, subMode: 'tag_offline' });
    enterOfflineMatch(res.state, maskTagEventsForPlayer(res.events, 0));
  }
  function resumeOfflineTag(saved) {
    if (!saved?.tagState || saved.tagState.winner !== null) return false;
    stopTimers(); closeOnline(); setActiveDuelAutoResume(false); aiDifficulty = saved.aiDifficulty || 'medium'; lastOfflineOpts = saved.lastOfflineOpts || { difficulty: aiDifficulty, startingPlayer: 0 };
    enterOfflineMatch(saved.tagState, [], { seat: Number(saved.viewerSeat) || 0, clock: saved.tagClock, clockTurn: Number(saved.lastClockTurn) || saved.tagState.turn, liveText: saved.liveActionText || '', history: saved.tagHistory || [] }); return true;
  }

  function bindOnlineSession(transport, info) {
    closeOnline(); const myGen = ++viewGen; viewQueue = Promise.resolve();
    onlineSession = createTagOnlineSession({
      transport, roomId: info.roomId, seat: info.seat, role: info.role, aiDifficulty: info.difficulty || 'medium',
      onMetaChange: (m) => {
        if (m?.status === 'closed') { roomClosedByHost = true; if (lobby.getActiveRoom()?.role !== 'host' && (!onlineView || inWaitingRoom)) { inWaitingRoom = false; lobby.notifyHostCancelled(); } }
        else if (m?.matchRound) lobby.setMatchRound(m.matchRound);
      },
      onSeatsChange: (s) => lobby.setSeats(s, Boolean(onlineView && !inWaitingRoom)),
      onClockUpdate: (clk) => { tagClock = clk; const v = getCurrentView(); if (v && isActiveView()) syncTagClockUi(screenEl, tagClock, v.pending?.player ?? v.active, v.winner === null); },
      onChatUpdate: (msgs) => { const prevLen = chatMessages.length; chatMessages = msgs || []; if (!chatOpen && chatMessages.length > prevLen && !chatMessages[chatMessages.length - 1]?.isSelf) unreadChat += 1; if (isActiveView()) { renderTagChat(); syncRail(); } },
      onViewUpdate: (v) => {
        viewQueue = viewQueue.then(async () => {
          if (myGen !== viewGen) return;
          const rnd = Number(v.matchRound || 1);
          if (inWaitingRoom && v.state?.winner !== null && rnd <= lastOnlineRound) return;
          const isNew = !onlineView || rnd !== lastOnlineRound; onlineView = v; viewerSeat = v.seat;
          if (isNew) { lastOnlineRound = rnd; inWaitingRoom = false; roomClosedByHost = false; lobby.setMatchRound(rnd); animQueue.clear(); tagClock = createTurnClock({ playerCount: 4 }); lastClockTurn = v.state.turn; lastHandSeat = -1; liveActionText = ''; tagHistory = []; selectedCardUid = null; selectedCardId = null; selectedAttackerUid = null; postShown = false; modalEl?.classList.add('hidden'); onShowTagScreen?.(); startClockLoop(); }
          else if (v.state.turn !== lastClockTurn) { lastClockTurn = v.state.turn; tagClock = resetTurnTimer(tagClock, v.state.active); if (onlineSession?.role === 'host') onlineSession.syncHostClock(tagClock); }
          await renderArena(v.recentEvents || []);
          if (myGen === viewGen && onlineSession?.role === 'host') scheduleAiAfter(Promise.resolve());
        }).catch(() => {});
      },
      onError: (msg) => lobby.openLobby(lobby.getTab(), '', msg)
    });
  }

  return {
    openLobby: lobby.openLobby, startOfflineTag, resumeOfflineTag, retryPendingInvite: lobby.retryPendingInvite, tryAutoJoinFromUrl: lobby.tryAutoJoinFromUrl,
    hasActiveRoom: () => Boolean(lobby.getActiveRoom()),
    syncDeckAndOpenLobby: async () => { if (onlineSession) await onlineSession.updateMyDeck(lobby.getSelectedDeck()).catch(() => {}); lobby.openLobby(lobby.getTab()); },
    tryAutoResumeOfflineTag: () => { const s = loadActiveTagDuel(); return s?.resumeOnBoot ? resumeOfflineTag(s) : false; },
    saveBeforeUnload: () => { if (!onlineSession && tagState?.winner === null) persistOfflineTag(true); },
    refreshLang: () => { if (isActiveView()) { renderArena(); renderTagChat(); } },
    stop: () => { stopTimers(); closeOnline(); chatOpen = false; },
    getState: () => getCurrentView()
  };
}
