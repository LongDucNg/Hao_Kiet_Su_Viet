// Điều phối các màn hình phụ (Deck Builder, Tung đồng xu, Hướng dẫn 6 bài) để giữ main.js gọn dưới 280 dòng

import { ARCHETYPE_IDS, ARCHETYPE_LABELS, CARDS } from '../data/cards.js';
import { PRESET_DECKS } from '../data/decks.js';
import { addCardToDeck, buildDeck, cloneDeck, ownsDeckCopies, removeCardFromDeck, swapWithSideDeck } from '../data/deck_tools.js';
import { createRngState, flipCoin } from '../engine/rng.js';
import { getDeckName, isEn, tr } from '../i18n.js';
import { renderDeckBuilder } from './deckbuilder.js';
import { renderCoinScreen } from './menu.js';
import { createTutorialSession, renderTutorialScreen, stepTutorialSession } from './tutorial.js';

export function createScreenFlows({ screens, getProfile, setProfile, saveProfile, showScreen, onBackMenu, onToggleLang, onLaunchFromCoin, nextSeed }) {
  let dbCtx = null, dbDoneCallback = null, tutSession = null;
  let coinState = { opponent: null, result: null, winner: null, oppStarts: true, animating: false };

  function openTutorial(idx = 0) {
    tutSession = createTutorialSession(idx);
    showScreen('tutorial');
    drawTutorial();
  }

  function drawTutorial() {
    if (!tutSession) return;
    renderTutorialScreen(screens.tutorial, tutSession, {
      onBack: onBackMenu,
      onToggleLang,
      onSelectLesson: (i) => { tutSession = createTutorialSession(i); drawTutorial(); },
      onToggleHint: () => { tutSession = { ...tutSession, showHint: !tutSession.showHint }; drawTutorial(); },
      onInspect: (id) => { tutSession = { ...tutSession, selectedCardId: id }; drawTutorial(); },
      onAction: (a) => { tutSession = stepTutorialSession(tutSession, a); drawTutorial(); },
      onFinishAll: () => {
        const p = { ...getProfile(), tutorialCompleted: true };
        setProfile(p); saveProfile(p); onBackMenu();
      }
    });
  }

  function openDeckBuilder(mode = 'edit', matchInfo = '', sourceDeck = null, onDone = null, startOnlineMode = true) {
    dbDoneCallback = onDone;
    const prof = getProfile();
    const useAll = mode === 'edit' && startOnlineMode !== false;
    const baseDeck = cloneDeck(sourceDeck || (useAll ? (prof.onlineDeck || prof.deck) : prof.deck));
    const baseCounts = mode === 'side' ? { main: baseDeck.main.length, extra: baseDeck.extra.length, side: baseDeck.side.length } : null;
    dbCtx = {
      mode, matchInfo, deck: baseDeck, baseCounts,
      ownedCounts: mode === 'edit' ? prof.ownedCounts : null,
      allCardsMode: useAll, selectedCardId: baseDeck.main[0] || CARDS[0]?.id || null,
      selectedPool: 'all',
      filters: { query: '', kind: 'all', sub: 'all', archetype: 'all', element: 'all', sortBy: 'name' }, error: null
    };
    showScreen('deck');
    drawDeckBuilder();
  }

  function finishDeckBuilder(savedDeck) {
    if (dbDoneCallback) { const cb = dbDoneCallback; dbDoneCallback = null; cb(savedDeck); return; }
    if (savedDeck) {
      const prof = getProfile();
      if (dbCtx?.allCardsMode) setProfile({ ...prof, onlineDeck: savedDeck, deck: cloneDeck(savedDeck) });
      else if (ownsDeckCopies(savedDeck, prof.ownedCounts)) setProfile({ ...prof, deck: savedDeck });
      saveProfile(getProfile());
    }
    onBackMenu();
  }

  function drawDeckBuilder(restoreSearch = false) {
    if (!dbCtx) return;
    const prev = restoreSearch ? screens.deck.querySelector('#db-search') : null;
    const cursor = prev ? prev.selectionStart : null;
    const prof = getProfile();
    renderDeckBuilder(screens.deck, dbCtx, {
      onInspect: (id) => { dbCtx.selectedCardId = id; dbCtx.error = null; },
      onFilterChange: (patch) => { dbCtx.filters = { ...dbCtx.filters, ...patch }; drawDeckBuilder('query' in patch); },
      onToggleAllCards: () => {
        dbCtx.allCardsMode = !dbCtx.allCardsMode;
        dbCtx.deck = cloneDeck(dbCtx.allCardsMode ? (prof.onlineDeck || prof.deck) : prof.deck);
        dbCtx.error = null; drawDeckBuilder();
      },
      onToggleLang,
      onSelectPool: (poolId) => {
        const nextPool = poolId || 'all';
        dbCtx.selectedPool = nextPool;
        dbCtx.filters = { ...dbCtx.filters, archetype: nextPool };
        dbCtx.error = null;
        drawDeckBuilder();
      },
      onLoadPreset: (id) => {
        let preset = null;
        if (id === 'series:hac_long' || id === 'hao_han' || id === 'lam_son') {
          preset = PRESET_DECKS[id === 'series:hac_long' ? 'hao_han' : id];
        } else if (ARCHETYPE_IDS.includes(id)) {
          preset = buildDeck({ archetypeId: id, useStaples: true, stapleCount: 8, extraCount: 4, includeDivine: false });
        } else if (id === 'divine_independent') {
          preset = buildDeck({ archetypeId: 'son_nam_myth', useStaples: true, stapleCount: 8, extraCount: 4, includeDivine: true });
          preset.name = 'DIVINE_CARDS · Tứ Bất Tử';
          preset.nameEn = 'DIVINE_CARDS · Four Immortals';
        } else if (id === 'universal') {
          preset = buildDeck({ archetypeId: 'lam_son', useStaples: true, stapleCount: 13, extraCount: 4, includeDivine: false });
          preset.name = 'UNIVERSAL_STAPLES · Hoàng Triều';
          preset.nameEn = 'UNIVERSAL_STAPLES · Imperial Core';
        } else {
          preset = PRESET_DECKS[id] || PRESET_DECKS.lam_son;
        }
        if (!preset) return;
        const lang = isEn() ? 'en' : 'vi';
        const label = ARCHETYPE_LABELS[id]?.[lang] || getDeckName(preset);
        if (dbCtx.mode === 'edit' && !dbCtx.allCardsMode && !ownsDeckCopies(preset, prof.ownedCounts)) {
          dbCtx.error = tr(
            `Chưa đủ bài sở hữu để nạp "${label}" (chuyển sang "Đủ ${CARDS.length} lá (Chế độ Online)" để tự do build mọi Archetype).`,
            `Not enough owned copies to load "${label}" (switch to "All ${CARDS.length} Cards (Online Mode)" to build freely).`
          );
          drawDeckBuilder(); return;
        }
        dbCtx.deck = cloneDeck(preset); dbCtx.error = null; drawDeckBuilder();
      },
      onAdd: (id, z) => { const r = addCardToDeck(dbCtx.deck, id, z, dbCtx.allCardsMode ? null : prof.ownedCounts); dbCtx.deck = r.deck; dbCtx.error = r.ok ? null : r.error; dbCtx.selectedCardId = id; drawDeckBuilder(); },
      onRemove: (z, id) => { dbCtx.deck = removeCardFromDeck(dbCtx.deck, z, id).deck; dbCtx.error = null; drawDeckBuilder(); },
      onSwap: (z, id) => { const r = swapWithSideDeck(dbCtx.deck, z, id); dbCtx.deck = r.deck; dbCtx.error = r.ok ? null : r.error; drawDeckBuilder(); },
      onSave: () => finishDeckBuilder(cloneDeck(dbCtx.deck)),
      onCancel: () => finishDeckBuilder(null)
    });
    if (restoreSearch) {
      const next = screens.deck.querySelector('#db-search');
      if (next) { next.focus(); if (cursor !== null) next.setSelectionRange(cursor, cursor); }
    }
  }

  function openCoinScreen(opponent) {
    coinState = { opponent, result: null, winner: null, oppStarts: true, animating: false };
    showScreen('coin');
    drawCoinScreen();
  }

  function drawCoinScreen() {
    renderCoinScreen(screens.coin, coinState, {
      onFlip: () => {
        const f = flipCoin(createRngState(Date.now() ^ nextSeed()));
        coinState = { ...coinState, result: f.result, winner: f.result, oppStarts: flipCoin(f.rngState).result === 0, animating: true };
        drawCoinScreen();
        setTimeout(() => { coinState.animating = false; drawCoinScreen(); }, 940);
      },
      onChooseStart: (s) => onLaunchFromCoin(s),
      onEnterDuel: () => onLaunchFromCoin(coinState.oppStarts ? 1 : 0),
      onBackMenu,
      onToggleLang
    });
  }

  return {
    openTutorial, drawTutorial,
    openDeckBuilder, drawDeckBuilder, clearDeckError: () => { if (dbCtx) dbCtx.error = null; },
    openCoinScreen, drawCoinScreen
  };
}
