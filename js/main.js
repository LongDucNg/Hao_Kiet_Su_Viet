// Điều phối tổng: Menu → BO3 AI/PvP/Online (RPS 30s + Clock + Chat) → Bàn đấu 3 cột PlayYugi + AnimationQueue + i18n
import { CARDS, getCardDef } from './data/cards.js';
import { PRESET_DECKS } from './data/decks.js';
import { cloneDeck } from './data/deck_tools.js';
import { getOpponentById } from './data/opponents.js';
import { getOpponentLine } from './data/lines.js';
import { createRandomSeed } from './engine/rng.js';
import { START_HAND, maskStateForPlayer } from './engine/state.js';
import { getDuplicateEquipBlockInfo } from './engine/card_mechanics.js';
import { createGame, dispatch as engineDispatch, getLegalActions, isChainToggleOn, validateAction } from './engine/actions.js';
import { applyTurnTimeoutRule, createTurnClock, extendComboTimer, pickAutoTimeoutAction, resetTurnTimer, tickTurnClock } from './engine/clock.js';
import { buildAIDeckByDifficulty, createDuelAI } from './ai/ai.js';
import { createAiWorkerClient } from './ai/ai_client.js';
import { applyAiSideSwap, createMatchState, recordGameOutcome } from './ai/match.js';
import { clearActiveDuel, getUnlockedSummary, loadActiveDuel, loadProfile, recordMatchOutcome, saveActiveDuel, saveAudioSettings, saveLanguageSetting, saveProfile, saveUiPreferences, setActiveDuelAutoResume, setActiveTagDuelAutoResume } from './storage.js';
import { applyStaticDomLang, getDeckName, getOpponentDisplay, setLang, toggleLang, tr } from './i18n.js';
import { renderBoard } from './ui/board.js';
import { bindDuelGlobalEvents, bindMobileArenaScaling, collectDuelUiRefs, renderDuelTopStatus, renderRightUtilityRail, updateClockDisplay } from './ui/board_hud.js';
import { animateScreenEnter, initGlobalMotion } from './ui/motion.js';
import { applyArenaThemeToEl, renderCardDetail, setActiveSleeveTheme } from './ui/cardview.js';
import { createAnimationQueue, nextAnimSpeed } from './ui/animationQueue.js';
import { isChanceOverlayActive, syncChancePendingOverlays } from './ui/coin_toss.js';
import { bindAudioControls, createAudioController } from './ui/audio.js';
import { buildCardMenuActions, closeCardActionMenu, openCardActionMenu } from './ui/card_menu.js';
import { openDuplicateEquipPopup } from './ui/duel_ux.js';
import { openSettingsDialog, renderChatDrawer, renderPostDuelModal, renderSurrenderModal } from './ui/chat_panel.js';
import { renderMenuScreen, renderZoneModal, updateHubAccountBtn } from './ui/menu.js';
import { openGraveInspectorModal } from './ui/grave_picker.js';
import { buildSearchCardMap, findVisibleCardByUid, formatMatchScore, pickOpponentLineKey, renderMatchModal } from './ui/match_ui.js';
import { createAuthFlow } from './ui/auth_ui.js';
import { createOnlineController } from './ui/online_ui.js';
import { createScreenFlows } from './ui/screen_flows.js';
import { createTagDuelController } from './ui/tag_lobby.js';
import { playExodiaFullSequence } from './ui/exodia_fx.js';
const MAX_LOG = 160, TEST_HAND = 9, AI_THINK_MS = 950, MATCH_DELAY_MS = 2350, $ = (id) => document.getElementById(id);
const hiddenMsg = () => tr('Lá bài đang úp của đối thủ — không thể xem chi tiết.', 'Opponent face-down card — details hidden.');
const screens = { menu: $('screen-menu'), deck: $('screen-deck'), coin: $('screen-coin'), tutorial: $('screen-tutorial'), duel: $('screen-duel'), tag: $('screen-tag') };
const ui = collectDuelUiRefs();

let profile = loadProfile(), currentScreen = 'menu', currentOpponent = null, duelMode = 'ai', gameState = null, recordedWinner = false, duelAi = null;
const applyCosmetics = () => { document.body?.classList.toggle('reduce-motion', Boolean(profile.reduceMotion)); applyArenaThemeToEl(screens.duel, profile.arenaTheme); applyArenaThemeToEl(screens.tag, profile.arenaTheme); setActiveSleeveTheme(profile.sleeveTheme); };
setLang(profile.lang); applyCosmetics();
const audio = createAudioController(profile.audio), aiWorker = createAiWorkerClient();
let eventHistory = [], selectedCardUid = null, selectedHidden = false, selectedAttackerUid = null, matchState = null, lastRewards = [], lastMatchWinner = null, aiTimer = null, aiThinking = false, matchModalTimer = null, clockTimer = null;
let aiTurnToken = 0, currentLineKey = 'intro', aiSideSwappedForGame = 0, lastOnlineTurn = 0, lastDuelActive = -1, sandboxDeckId = '', duelStatusText = '', turnClock = createTurnClock(), chatOpen = false, logOpen = false, unreadChat = 0, chatMessages = [], openGraveTab = null;
const animQueue = createAnimationQueue({ getUi: () => ui, getReduceMotion: () => Boolean(profile.reduceMotion), getSpeed: () => profile.animSpeed || 1, getAudioSettings: () => audio.getSettings(), onExodiaWin: (opts) => playExodiaFullSequence(opts), onAutoInspect: (cardId) => { const d = getCardDef(cardId); if (d) renderCardDetail(ui.cardDetailScroll, d, {}); }, onLockChange: (locked) => { screens.duel?.classList.toggle('arena-locked', locked); ui.btnAnimSkip?.classList.toggle('hidden', !locked); } });
const authFlow = createAuthFlow({ modalEl: ui.zoneModal, getProfile: () => profile, getUnlockedSummary, onProfileMerged: (merged) => { profile = merged; saveProfile(profile); applyCosmetics(); if (currentScreen === 'menu') renderMenuContent(); }, onAuthChanged: (user) => { if (user) tagDuel.retryPendingInvite(); if (currentScreen === 'menu') { if (!updateHubAccountBtn(screens.menu, user, () => authFlow.openModal('login'))) renderMenuContent(); online.refreshIfOpen(); } else if (currentScreen === 'duel') renderDuel(); } });
const persistProfile = (p) => { profile = p; saveProfile(p); authFlow.syncProfile(p); };
const online = createOnlineController({
  modalEl: ui.zoneModal, getDeck: () => profile.onlineDeck || profile.deck, getAuthUser: () => authFlow.getUser(),
  onOpenAuth: (after) => authFlow.openModal('login', after), isMenuActive: () => currentScreen === 'menu', onToggleLang: () => handleToggleLang(),
  onClockUpdate: (clk) => { if (clk?.players) { turnClock = clk; if (currentScreen === 'duel') { const st = online.getView()?.state; if (st) updateClockDisplay(ui, turnClock, st.pending?.player ?? st.active, st.winner === null); } } },
  onChatUpdate: (msgs) => {
    const prevLen = chatMessages.length; chatMessages = msgs || [];
    if (!chatOpen && chatMessages.length > prevLen && chatMessages[chatMessages.length - 1] && !chatMessages[chatMessages.length - 1].isSelf) unreadChat += 1;
    if (currentScreen === 'duel') { renderChatPanel(); syncUtilityRail(); }
  },
  onViewUpdate: (view) => {
    duelMode = 'online'; if (view?.state?.winner === null) recordedWinner = false;
    ui.zoneModal?.classList.add('hidden'); showScreen('duel'); startClockTicker();
    const sess = online.getSession();
    if (sess?.role === 'host' && view?.state && view.state.winner === null) {
      const turnChanged = view.state.turn !== lastOnlineTurn; lastOnlineTurn = view.state.turn;
      online.syncHostClock(view.state.pending?.player ?? view.state.active, turnChanged);
    }
    renderDuel(view.recentEvents || []);
  }
});
const flows = createScreenFlows({ screens, getProfile: () => profile, setProfile: (p) => { profile = p; }, saveProfile: persistProfile, showScreen, onBackMenu: () => openMenu(), onToggleLang: () => handleToggleLang(), onLaunchFromCoin: (starter) => launchDuel(starter, START_HAND), nextSeed: () => createRandomSeed() });
const tagDuel = createTagDuelController({ screenEl: screens.tag, modalEl: ui.zoneModal, chatDrawerEl: ui.chatDrawer, cardActionMenuEl: ui.cardActionMenu, getProfile: () => profile, getPlayerName: () => authFlow.getDisplayName() || '', getAuthUser: () => authFlow.getUser(), onOpenAuth: (after) => authFlow.openModal('login', after), onOpenDeckBuilder: () => { clearTimers(); online.close(); ui.zoneModal?.classList.add('hidden'); flows.openDeckBuilder('edit', '', null, tagDuel.hasActiveRoom() ? (saved) => { if (saved) persistProfile({ ...profile, onlineDeck: saved, deck: saved }); openMenu(true); tagDuel.syncDeckAndOpenLobby(); } : null, true); }, audio, onSaveAudio: (p) => { profile = saveAudioSettings(profile, p); }, onSavePref: (p) => { profile = saveUiPreferences(profile, p); }, onToggleLang: handleToggleLang, onToggleReduceMotion: () => { profile = saveUiPreferences(profile, { reduceMotion: !profile.reduceMotion }); applyCosmetics(); }, onBackMenu: (keepRoom = false) => openMenu(keepRoom), onShowTagScreen: () => showScreen('tag') });
const isAiDuelActive = () => duelMode === 'ai' && Boolean(currentOpponent);
function clearTimers() {
  if (aiTimer !== null) { clearTimeout(aiTimer); aiTimer = null; } if (matchModalTimer !== null) { clearTimeout(matchModalTimer); matchModalTimer = null; }
  if (clockTimer !== null) { clearInterval(clockTimer); clockTimer = null; } aiThinking = false; aiTurnToken += 1; aiWorker.cancel(); animQueue.clear(); closeCardActionMenu(ui.cardActionMenu);
}
function showScreen(name) { const changed = currentScreen !== name; currentScreen = name; document.body?.classList.toggle('in-duel', name === 'duel' || name === 'tag'); for (const [k, el] of Object.entries(screens)) el?.classList.toggle('hidden', k !== name); if (changed) animateScreenEnter(screens[name]); }
function persistDuel(resumeOnBoot = true) { if (duelMode === 'online') return; if (!gameState || gameState.winner !== null) { clearActiveDuel(); return; } if (resumeOnBoot) setActiveTagDuelAutoResume(false); saveActiveDuel({ duelMode, opponentId: currentOpponent?.id || null, matchState, gameState, eventHistory, currentLineKey, aiSideSwappedForGame, turnClock, resumeOnBoot }); }
function restoreSavedDuel(saved) {
  online.close(); duelMode = saved.duelMode || 'ai'; currentOpponent = duelMode === 'ai' ? getOpponentById(saved.opponentId) : null; duelAi = currentOpponent ? createDuelAI(currentOpponent.difficulty) : null;
  matchState = saved.matchState || null; gameState = saved.gameState; eventHistory = Array.isArray(saved.eventHistory) ? saved.eventHistory : [];
  currentLineKey = saved.currentLineKey || 'intro'; aiSideSwappedForGame = Number(saved.aiSideSwappedForGame) || 0; recordedWinner = false; selectedCardUid = null; selectedHidden = false; selectedAttackerUid = null;
  turnClock = saved.turnClock?.players?.length === 2 ? saved.turnClock : createTurnClock();
}
function getDuelContext() { const ov = online.getView(), isOnline = duelMode === 'online' && Boolean(ov), st = isOnline ? ov.state : gameState; return { ov, isOnline, st, seat: isOnline ? ov.seat : (isAiDuelActive() ? 0 : (st?.pending?.player ?? st?.active ?? 0)) }; }
function syncUtilityRail() { const { st, seat } = getDuelContext(); renderRightUtilityRail(ui, { chainOn: isChainToggleOn(st, seat), unreadChat, chatOpen, logOpen, animSpeed: profile.animSpeed || 1, animBusy: animQueue.isBusy(), canSurrender: st?.winner === null }); }
function startClockTicker() {
  if (clockTimer !== null) return;
  clockTimer = setInterval(() => {
    if (currentScreen !== 'duel' || animQueue.isBusy() || isChanceOverlayActive()) return;
    const { isOnline, st } = getDuelContext(); if (!st || st.winner !== null) return;
    const actor = st.pending?.player ?? st.active, ticked = tickTurnClock(turnClock, actor, 1);
    turnClock = ticked.clock; updateClockDisplay(ui, turnClock, actor, true);
    if (ticked.matchTimeOver) { if (!isOnline) dispatchAction({ type: 'MATCH_TIME_OVER', player: actor }); else if (online.getSession()?.role === 'host') dispatchAction({ type: 'MATCH_TIME_OVER', player: actor }); return; }
    if (ticked.timedOut) {
      const rule = applyTurnTimeoutRule(turnClock, actor); turnClock = rule.clock; updateClockDisplay(ui, turnClock, actor, true);
      if (rule.penalty === 'WARNING_AUTO_END') { const autoAct = pickAutoTimeoutAction(!isOnline ? getLegalActions(gameState, actor) : (online.getView()?.seat === actor ? online.getView().legalActions : [])); if (autoAct) dispatchAction(autoAct); }
      else if (!isOnline) dispatchAction({ type: 'TIMEOUT_LOSS', player: actor }); else if (online.getSession()?.role === 'host') online.claimTimeout(actor);
    }
  }, 1000);
}

function renderMenuContent() {
  const savedDuel = loadActiveDuel(), unlocked = getUnlockedSummary(profile);
  renderMenuScreen(screens.menu, {
    hasSavedDuel: Boolean(savedDuel), stats: profile.stats, ownedCounts: profile.ownedCounts, totalCards: unlocked.totalCards, unlockedCount: unlocked.uniqueUnlocked,
    activeDeckName: getDeckName(profile.deck), tutorialCompleted: Boolean(profile.tutorialCompleted), audio: audio.getSettings(), authUser: authFlow.getUser(),
    reduceMotion: Boolean(profile.reduceMotion), skipDuelistTalk: Boolean(profile.skipDuelistTalk), chainToggle: profile.chainToggle, arenaTheme: profile.arenaTheme, sleeveTheme: profile.sleeveTheme
  }, {
    onContinue: () => { const latest = loadActiveDuel(); if (latest) { restoreSavedDuel(latest); persistDuel(true); showScreen('duel'); startClockTicker(); renderDuel(); } else renderMenuContent(); },
    onChallenge: (oppId) => startCoinFlow('ai', getOpponentById(oppId), false), onLocalPvp: () => startCoinFlow('pvp', null, false),
    onOpenDeckBuilder: (isOnlineMode = false) => { clearTimers(); online.close(); flows.openDeckBuilder('edit', '', null, null, isOnlineMode); },
    onOpenGuide: () => { clearTimers(); online.close(); ui.zoneModal?.classList.add('hidden'); flows.openTutorial(0); },
    onOpenOnline: () => online.openLobby({}, true), onOpenTagDuel: (tab) => tagDuel.openLobby(tab), onOpenAuth: () => authFlow.openModal('login'), onToggleLang: handleToggleLang,
    onAudioChange: (p, silent = false) => { if ('muted' in p) audio.setMuted(p.muted); if ('volume' in p) audio.setVolume(p.volume); if ('musicVolume' in p) audio.setMusicVolume(p.musicVolume); if ('sfxVolume' in p) audio.setSfxVolume(p.sfxVolume); if ('bgmEnabled' in p) audio.setBgmEnabled(p.bgmEnabled); if ('sfxEnabled' in p) audio.setSfxEnabled(p.sfxEnabled); profile = saveAudioSettings(profile, { ...audio.getSettings(), ...p }); if (!silent) renderMenuContent(); },
    onPrefChange: (p) => { profile = saveUiPreferences(profile, p); authFlow.syncProfile(profile); applyCosmetics(); renderMenuContent(); },
    onToggleFullscreen: () => { if (!document.fullscreenElement) document.documentElement?.requestFullscreen?.().catch(() => {}); else document.exitFullscreen?.().catch(() => {}); setTimeout(renderMenuContent, 120); }
  });
}
function openMenu(keepTag = false) { setActiveDuelAutoResume(false); setActiveTagDuelAutoResume(false); clearTimers(); online.close(false); if (!keepTag) tagDuel.stop(); lastOnlineTurn = 0; chatOpen = false; logOpen = false; [ui.chatDrawer, ui.logDrawer, ui.promptPanel, ui.promptStripDock, ...(keepTag ? [] : [ui.zoneModal])].forEach((n) => n?.classList.add('hidden')); showScreen('menu'); renderMenuContent(); }

function startCoinFlow(mode, opponent, keepMatch = false) {
  clearTimers(); online.close(); ui.zoneModal?.classList.add('hidden'); duelMode = mode; currentOpponent = opponent; currentLineKey = 'intro';
  if (mode === 'ai' && opponent && (!keepMatch || !matchState)) {
    const rolledDeck = buildAIDeckByDifficulty(opponent.difficulty, createRandomSeed());
    matchState = createMatchState({ opponentId: opponent.id, difficulty: opponent.difficulty, playerDeck: profile.deck, aiDeck: rolledDeck, isBestOfThree: true });
    duelAi = createDuelAI(opponent.difficulty); aiSideSwappedForGame = 0; lastRewards = [];
  } else if (mode !== 'ai' || !opponent) { matchState = null; duelAi = null; aiSideSwappedForGame = 0; lastRewards = []; }
  flows.openCoinScreen(opponent);
}

function launchDuel(startingPlayer = 0, initialHandSize = START_HAND) {
  clearTimers(); online.close(); ui.zoneModal?.classList.add('hidden');
  const freshSeed = createRandomSeed();
  selectedCardUid = null; selectedHidden = false; selectedAttackerUid = null; lastDuelActive = -1; recordedWinner = false; currentLineKey = 'intro'; lastRewards = []; turnClock = createTurnClock(); chatMessages = []; unreadChat = 0;
  let p0Deck = duelMode === 'pvp' && PRESET_DECKS[sandboxDeckId] ? PRESET_DECKS[sandboxDeckId] : profile.deck;
  let oppDeck = currentOpponent ? (matchState?.aiDeck || buildAIDeckByDifficulty(currentOpponent.difficulty, freshSeed)) : PRESET_DECKS.co_loa;
  if (isAiDuelActive() && matchState) {
    if (!duelAi || duelAi.difficulty !== currentOpponent.difficulty) duelAi = createDuelAI(currentOpponent.difficulty);
    if (matchState.gameNumber >= 2 && aiSideSwappedForGame < matchState.gameNumber) { matchState = { ...matchState, aiDeck: applyAiSideSwap(matchState.aiDeck, currentOpponent.difficulty, duelAi.getOppSignals()) }; aiSideSwappedForGame = matchState.gameNumber; }
    p0Deck = matchState.playerDeck; oppDeck = matchState.aiDeck;
  }
  const result = createGame({ seed: freshSeed, decks: [p0Deck, oppDeck], startingPlayer, initialHandSize });
  gameState = profile.chainToggle === 'OFF' ? engineDispatch(result.state, { type: 'SET_CHAIN_TOGGLE', player: 0, enabled: false }).nextState : result.state;
  eventHistory = result.events.slice(-MAX_LOG); persistDuel(); showScreen('duel'); startClockTicker(); renderDuel(result.events);
}

function openMatchModal(lastWinner, rewards = lastRewards, surrendered = false) {
  if (!matchState) return;
  lastMatchWinner = lastWinner;
  renderMatchModal(ui.zoneModal, { match: matchState, lastWinner, opponent: currentOpponent, aiSideSwapped: matchState.gameNumber >= 2 && matchState.matchWinner === null, rewards, surrendered }, {
    onOpenSideDeck: () => { clearTimers(); flows.openDeckBuilder('side', () => formatMatchScore(matchState, getOpponentDisplay(currentOpponent)?.name), matchState.playerDeck, (saved) => { if (saved) matchState = { ...matchState, playerDeck: cloneDeck(saved) }; showScreen('duel'); renderDuel(); openMatchModal(lastWinner, rewards, surrendered); }); },
    onNextGame: (s) => launchDuel(s, START_HAND), onCoinNext: () => startCoinFlow('ai', currentOpponent, true), onRematch: () => startCoinFlow('ai', currentOpponent, false), onBackMenu: openMenu, onToggleLang: handleToggleLang
  });
}

function updateInspector(viewState, viewer, uid, isHidden, searchCardMap) {
  if (isHidden) { renderCardDetail(ui.cardDetailScroll, null, { emptyText: hiddenMsg() }); return; }
  const hit = findVisibleCardByUid(viewState, viewer, uid, searchCardMap);
  renderCardDetail(ui.cardDetailScroll, hit ? getCardDef(hit.id) : null, {});
}

function renderDuel(recentEvents = []) {
  const onlineSession = online.getSession(), onlineView = online.getView();
  const isOnline = duelMode === 'online' && Boolean(onlineView);
  if (!isOnline && !gameState) return;
  const isAi = !isOnline && isAiDuelActive();
  const viewer = isOnline ? onlineView.seat : (isAi ? 0 : (gameState.pending?.player ?? gameState.active));
  const isAiTurn = !isOnline && isAi && gameState.winner === null && (gameState.pending?.player ?? gameState.active) === 1;
  const viewState = isOnline ? onlineView.state : maskStateForPlayer(gameState, viewer);
  const legalActions = isOnline ? (onlineView.legalActions || []) : (isAiTurn ? [] : getLegalActions(gameState, viewer));
  const history = isOnline ? (onlineView.eventHistory || []) : eventHistory, searchCardMap = buildSearchCardMap(viewState, viewer);
  if (selectedAttackerUid && (viewState.phase !== 'BP' || !legalActions.some((a) => a.type === 'DECLARE_ATTACK' && a.attackerUid === selectedAttackerUid))) selectedAttackerUid = null;
  if (!selectedHidden && !findVisibleCardByUid(viewState, viewer, selectedCardUid, searchCardMap)) {
    const fallback = (viewState.players[viewer]?.hand || []).find((c) => !c.hidden) || (viewState.players[viewer]?.monsters || []).find((m) => m && !m.hidden) || null;
    selectedCardUid = fallback ? fallback.uid : null;
  }

  if (viewState.winner !== null && !recordedWinner) {
    recordedWinner = true; clearTimers(); clearActiveDuel();
    const isSurr = viewState.winReason === 'SURRENDER';
    if (!isOnline && isAi && matchState) {
      const lw = gameState.winner; matchState = recordGameOutcome(matchState, lw); let rw = [];
      if (matchState.matchWinner !== null) { const res = recordMatchOutcome(profile, { opponentId: currentOpponent.id, difficulty: currentOpponent.difficulty, won: matchState.matchWinner === 0, rewardSeed: createRandomSeed(), matchId: matchState.matchId }); profile = res.profile; authFlow.syncProfile(profile); rw = res.rewards; lastRewards = rw; }
      matchModalTimer = setTimeout(() => { matchModalTimer = null; if (currentScreen === 'duel' && matchState) openMatchModal(lw, rw, isSurr); }, MATCH_DELAY_MS);
    } else {
      matchModalTimer = setTimeout(() => { matchModalTimer = null; if (currentScreen === 'duel') openPostDuelChoice(viewState, viewer, isOnline); }, MATCH_DELAY_MS);
    }
  }

  if (isAi) currentLineKey = pickOpponentLineKey(recentEvents, gameState, currentLineKey);
  duelStatusText = renderDuelTopStatus(ui, {
    isOnline, isAi, skipTalk: Boolean(profile.skipDuelistTalk), onlineSession, onlineView, opponent: currentOpponent, totalCards: CARDS.length,
    lineText: isAi ? getOpponentLine(currentOpponent.id, currentLineKey) : '',
    matchScoreText: isAi && matchState ? formatMatchScore(matchState, getOpponentDisplay(currentOpponent)?.name) : ''
  });

  const thinkingText = isAiTurn ? tr('Đối thủ đang suy nghĩ...', 'Opponent is thinking...')
    : (isOnline && viewState.winner === null && (viewState.pending?.player ?? viewState.active) !== viewer ? tr('Đang chờ đối thủ...', 'Waiting for opponent...') : '');

  const turnSwitched = lastDuelActive !== -1 && viewState.active !== lastDuelActive; lastDuelActive = viewState.active;
  renderBoard(ui, viewState, legalActions, history, viewer, {
    selectedCardUid, selectedAttackerUid, searchCardMap,
    onSelectCard: (uid) => { selectedHidden = false; selectedCardUid = uid; updateInspector(viewState, viewer, uid, false, searchCardMap); },
    onSelectHidden: (uid) => { selectedHidden = true; selectedCardUid = uid; updateInspector(viewState, viewer, uid, true, searchCardMap); },
    onHoverCard: (uid, isHid) => updateInspector(viewState, viewer, uid, isHid, searchCardMap),
    onCardClick: (uid, anchorEl, cardDef, isHid) => {
      selectedHidden = isHid; selectedCardUid = uid; updateInspector(viewState, viewer, uid, isHid, searchCardMap);
      if (animQueue.isBusy()) return;
      const dupEquip = getDuplicateEquipBlockInfo(viewState, uid, false);
      if (dupEquip) { closeCardActionMenu(ui.cardActionMenu); openDuplicateEquipPopup(ui.zoneModal, dupEquip); return; }
      const items = buildCardMenuActions(uid, legalActions, { cardId: cardDef?.id, state: viewState, player: viewer, selectedAttackerUid, isSelectedAttacker: selectedAttackerUid === uid });
      openCardActionMenu(ui.cardActionMenu, anchorEl, cardDef, items, { onAction: dispatchAction, onDuplicateEquip: (info) => openDuplicateEquipPopup(ui.zoneModal, info), onToggleAttacker: () => { selectedAttackerUid = selectedAttackerUid === uid ? null : uid; renderDuel(); } });
    },
    onToggleAttacker: (uid) => { selectedAttackerUid = selectedAttackerUid === uid ? null : uid; renderDuel(); },
    onDeckClick: () => { if (viewState.winner === null && !animQueue.isBusy()) openSurrenderConfirm(); }, onOpenZone: (z) => openZoneModal(z === 'selfGrave' ? 'grave' : z), onAction: dispatchAction, onDuplicateEquip: (info) => openDuplicateEquipPopup(ui.zoneModal, info), onInspectDef: (def) => renderCardDetail(ui.cardDetailScroll, def, {})
  }, { opponent: isAi ? currentOpponent : null, oppArchetypeId: isAi ? (matchState?.lockedArchetypeId || matchState?.aiDeck?.archetypeId || null) : null, selfName: authFlow.getDisplayName() || '', clock: turnClock, clockActive: currentScreen === 'duel', thinkingText, animSpeed: profile.animSpeed || 1, turnSwitched });

  renderRightUtilityRail(ui, { chainOn: isChainToggleOn(viewState, viewer), unreadChat, chatOpen, logOpen, animSpeed: profile.animSpeed || 1, animBusy: animQueue.isBusy(), canSurrender: viewState.winner === null });
  updateInspector(viewState, viewer, selectedCardUid, selectedHidden, searchCardMap); renderChatPanel();
  if (openGraveTab && ui.zoneModal && !ui.zoneModal.classList.contains('hidden') && ui.zoneModal.querySelector?.('.zone-modal-box')) openZoneModal(openGraveTab);
  const playDone = recentEvents.length > 0 ? (audio.playEventsAudio(recentEvents, viewer), animQueue.enqueue(recentEvents, viewer)) : Promise.resolve();
  playDone.catch(() => {}).then(() => { if (currentScreen !== 'duel') return; const ctx = getDuelContext(), cur = ctx.isOnline ? ctx.ov?.state : (gameState ? maskStateForPlayer(gameState, viewer) : null); const who = cur?.pending?.player === viewer ? tr('Bạn', 'You') : (isAi && getOpponentDisplay(currentOpponent)?.name) || tr('Đối thủ', 'Opponent'); syncChancePendingOverlays(cur, viewer, { rollerLabel: who, canInteract: !isAiTurn, onTriggerRoll: () => dispatchAction({ type: 'ROLL_DICE', player: viewer }), onChooseCoin: (call) => dispatchAction({ type: 'FLIP_COIN', player: viewer, call }) }); });
  if (isAiTurn && !aiThinking) {
    aiThinking = true; const token = ++aiTurnToken, live = () => token === aiTurnToken && currentScreen === 'duel' && gameState && gameState.winner === null;
    playDone.catch(() => {}).then(() => {
      if (!live()) { aiThinking = false; return; }
      if (!duelAi) duelAi = createDuelAI(currentOpponent.difficulty);
      const t0 = Date.now(), minWait = (gameState.pending?.type === 'ROLL_DICE' || gameState.pending?.type === 'CHOOSE_COIN') ? 320 : AI_THINK_MS;
      aiWorker.chooseActionAsync(duelAi, gameState, 1, { timeoutMs: 2000 }).catch(() => null).then((act) => {
        if (!live()) { aiThinking = false; return; }
        aiTimer = setTimeout(() => { aiTimer = null; aiThinking = false; if (!live()) return; const finalAct = act && validateAction(gameState, act).valid ? act : getLegalActions(gameState, 1).find((a) => a.type !== 'SURRENDER' && a.type !== 'CANCEL_PENDING') || null; if (finalAct) dispatchAction(finalAct); }, Math.max(0, minWait - (Date.now() - t0)));
      });
    });
  } else if (!isAiTurn && (aiTimer !== null || aiThinking)) { if (aiTimer !== null) { clearTimeout(aiTimer); aiTimer = null; } aiThinking = false; aiTurnToken += 1; aiWorker.cancel(); }
}

function dispatchAction(action) {
  closeCardActionMenu(ui.cardActionMenu);
  if (duelMode === 'online' && online.getSession()) { online.sendAction(action); return; }
  if (!validateAction(gameState, action).valid) return;
  const { turn: prevTurn, phase: prevPhase, active: prevActive } = gameState;
  const { nextState, events } = engineDispatch(gameState, action);
  gameState = nextState;
  if (isAiDuelActive() && duelAi) duelAi.observe(maskStateForPlayer(gameState, 1), 1, events);
  turnClock = gameState.turn !== prevTurn ? resetTurnTimer(turnClock, gameState.active) : extendComboTimer(turnClock, action.player, action.type);
  if (action.type === 'DECLARE_ATTACK' || gameState.turn !== prevTurn || gameState.phase !== prevPhase) selectedAttackerUid = null;
  if (!isAiDuelActive() && gameState.active !== prevActive) { selectedCardUid = null; selectedHidden = false; }
  eventHistory = eventHistory.concat(events).slice(-MAX_LOG); persistDuel(); renderDuel(events);
}
function openZoneModal(zone) {
  const { ov, isOnline, st, seat } = getDuelContext(); if (!st) return;
  const vs = isOnline ? ov.state : maskStateForPlayer(st, seat), isExtra = zone === 'extra' || zone === 'oppExtra', searchMap = buildSearchCardMap(vs, seat);
  const onInspect = (uid) => { selectedHidden = false; selectedCardUid = uid; updateInspector(vs, seat, uid, false, searchMap); };
  if (!isExtra) { openGraveTab = zone === 'oppGrave' ? 'oppGrave' : 'grave'; openGraveInspectorModal(ui.zoneModal, { viewState: vs, viewer: seat, is2v2: false, initialTab: openGraveTab, activeCardUid: selectedCardUid, onTabChange: (id) => { openGraveTab = id; }, onClose: () => { openGraveTab = null; }, onInspect }); return; }
  openGraveTab = null;
  renderZoneModal(ui.zoneModal, zone === 'oppExtra' ? tr('Bộ bài Phụ của đối thủ', 'Opponent Extra Deck') : tr('Bộ bài Phụ của bạn (Dung hợp)', 'Your Extra Deck (Fusion)'), vs.players[zone === 'oppExtra' ? 1 - seat : seat]?.extra || [], { onInspect });
}
const renderChatPanel = () => renderChatDrawer(ui.chatDrawer, { open: chatOpen, messages: chatMessages, onlineMode: duelMode === 'online' }, { onClose: () => { chatOpen = false; renderChatPanel(); syncUtilityRail(); }, onSend: (text) => { if (duelMode === 'online' && online.getSession()) online.sendChat(text); else { chatMessages.push({ sender: tr('Bạn', 'You'), text, isSelf: true }); renderChatPanel(); } } });
function handleToggleLang() {
  profile = saveLanguageSetting(profile, toggleLang()); applyStaticDomLang();
  if (currentScreen === 'menu') { renderMenuContent(); online.refreshIfOpen(); authFlow.refreshIfOpen(); } else if (currentScreen === 'deck') { flows.clearDeckError(); flows.drawDeckBuilder(); } else if (currentScreen === 'coin') flows.drawCoinScreen(); else if (currentScreen === 'tutorial') flows.drawTutorial(); else if (currentScreen === 'duel' && (gameState || online.getView())) { renderDuel(); if (matchState && gameState?.winner !== null && !ui.zoneModal?.classList.contains('hidden')) openMatchModal(lastMatchWinner, lastRewards); } else if (currentScreen === 'tag') tagDuel.refreshLang();
}
const openSurrenderConfirm = () => renderSurrenderModal(ui.zoneModal, { onConfirm: () => dispatchAction({ type: 'SURRENDER', player: getDuelContext().seat }) });
const replayCurrentDuel = () => (duelMode === 'online' ? (online.close(true), openMenu(), online.openLobby({}, true)) : startCoinFlow(duelMode, currentOpponent, false));
const openPostDuelChoice = (vs, viewer, isOnline) => renderPostDuelModal(ui.zoneModal, { winner: vs.winner, viewer, reason: vs.winReason, isOnline }, { onNewDuel: () => (isOnline ? replayCurrentDuel() : (isAiDuelActive() ? startCoinFlow('ai', currentOpponent, false) : launchDuel(0, START_HAND))), onBackMenu: () => { if (isOnline) online.close(true); openMenu(); } });
applyStaticDomLang();
bindDuelGlobalEvents(ui, {
  onToggleLang: handleToggleLang, onBackMenu: openMenu, onOpenZone: openZoneModal, onOpenSurrender: openSurrenderConfirm,
  onNewGame: () => launchDuel(0, START_HAND), onTestDiscard: () => launchDuel(0, TEST_HAND), onReplayDuel: replayCurrentDuel,
  onToggleChain: () => { const { st, seat } = getDuelContext(); if (!st || st.winner !== null) return; const nextOn = !isChainToggleOn(st, seat); profile = saveUiPreferences(profile, { chainToggle: nextOn ? 'ON' : 'OFF' }); dispatchAction({ type: 'SET_CHAIN_TOGGLE', player: seat, enabled: nextOn }); },
  onToggleAnimSpeed: () => { profile = saveUiPreferences(profile, { animSpeed: nextAnimSpeed(profile.animSpeed || 1) }); syncUtilityRail(); },
  onSkipAnim: () => { animQueue.skip(); syncUtilityRail(); },
  onToggleChat: () => { chatOpen = !chatOpen; if (chatOpen) { logOpen = false; unreadChat = 0; ui.logDrawer?.classList.add('hidden'); } renderDuel(); },
  onToggleLog: () => { logOpen = !logOpen; ui.logDrawer?.classList.toggle('hidden', !logOpen); if (logOpen) { chatOpen = false; ui.chatDrawer?.classList.add('hidden'); } renderDuel(); },
  onCloseLog: () => { logOpen = false; ui.logDrawer?.classList.add('hidden'); renderDuel(); },
  onOpenSettings: () => openSettingsDialog(ui.zoneModal, {
    audio, getProfile: () => profile, onSaveAudio: (p) => { profile = saveAudioSettings(profile, p); }, onToggleLang: handleToggleLang,
    onCycleSpeed: () => { profile = saveUiPreferences(profile, { animSpeed: nextAnimSpeed(profile.animSpeed || 1) }); syncUtilityRail(); },
    onToggleReduceMotion: () => { profile = saveUiPreferences(profile, { reduceMotion: !profile.reduceMotion }); applyCosmetics(); },
    getStatusText: () => duelStatusText, canSurrender: () => getDuelContext().st?.winner === null, isSandbox: () => duelMode === 'pvp',
    getPresetDecks: () => Object.values(PRESET_DECKS).map((d) => ({ id: d.id, label: getDeckName(d) })),
    getSelectedDeckId: () => sandboxDeckId || profile.deck?.id || '',
    onSelectDeck: (id) => { sandboxDeckId = id; }, onNewGame: () => launchDuel(0, START_HAND), onTestDiscard: () => launchDuel(0, TEST_HAND),
    onReplay: replayCurrentDuel, onBackMenu: openMenu, onSurrender: openSurrenderConfirm
  }),
  onEscape: () => {
    closeCardActionMenu(ui.cardActionMenu);
    if (chatOpen || logOpen) { chatOpen = false; logOpen = false; ui.chatDrawer?.classList.add('hidden'); ui.logDrawer?.classList.add('hidden'); syncUtilityRail(); }
    if (ui.zoneModal && !ui.zoneModal.classList.contains('hidden') && !ui.zoneModal.querySelector('.match-modal-box, .rps-modal-box')) { if (currentScreen === 'menu') online.close(false); openGraveTab = null; ui.zoneModal.classList.add('hidden'); }
  },
  onOutsideClick: () => closeCardActionMenu(ui.cardActionMenu)
});
bindAudioControls(audio, ui, (p) => { profile = saveAudioSettings(profile, p); });
bindMobileArenaScaling(screens.duel, ui); initGlobalMotion();
if (typeof window !== 'undefined') window.addEventListener('beforeunload', () => { if (currentScreen === 'duel' && duelMode !== 'online' && gameState?.winner === null) persistDuel(true); else if (currentScreen === 'tag') tagDuel.saveBeforeUnload(); });
if (!tagDuel.tryAutoJoinFromUrl() && !online.tryAutoJoinFromUrl() && !tagDuel.tryAutoResumeOfflineTag()) { const a1 = loadActiveDuel(); if (a1?.resumeOnBoot) { restoreSavedDuel(a1); showScreen('duel'); startClockTicker(); renderDuel(); } else openMenu(); }
setTimeout(() => authFlow.init(), 420);
