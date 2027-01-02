// Cổng giao tiếp duy nhất của Engine: createGame, getLegalActions và applyAction

import { cloneState, createBaseGameState, checkVictoryByLP, sendMonsterToGrave } from './state.js';
import { createTurnClock, resetTurnTimer, tickTurnClock } from './clock.js';
import { buildPendingPrompt, getActiveBattleTarget, getChainLinkBadges, isChainToggleOn, normalizeChainToggle, unwrapResolvePromptAction } from './prompt.js';
import { startTurnToStandby, enterMain1, enterPhase, resolveEndPhase, getPhaseLegalActions, handleHandLimitDiscard } from './phases.js';
import { getSummonLegalActions, handleNormalSummonOrSet, handleFlipSummon, handleSelectTribute, handleCancelPending, handleChangePosition, handleSpecialSummonDivine } from './summon.js';
import { getBattleLegalActions, handleDeclareAttack, handleReplayAction, resumeBattleAfterChain } from './battle.js';
import { getSpellTrapLegalActions, handleSetSpellTrap, handleChainAction, continueChainResolution, openCombinedTriggersWindow, openEventWindow } from './chain.js';
import { getEffectiveStats, specialSummonCard } from './effects.js';
import { collectEventTriggers } from './triggers.js';
import { handleSpecialSummonPending } from './special_summon.js';
import { handleContactFusion, handleSelectOppTribute, handleSpecialHandSummon } from './special_rules.js';
import { checkExodiaVictory, flushExodiaFieldToGraveHooks, handleOrderTopDeckAction } from './exodia_rules.js';
import { resolveDiceRollPending } from './dice_rules.js';
import { resolveCoinFlipPending } from './coin_rules.js';

function runStandbyAndContinue(state, events) {
  if (state.winner !== null) return;
  state.continuation = { type: 'ENTER_M1' };
  openEventWindow(state, 'standby', state.active, { event: 'STANDBY' }, events);
  runContinuation(state, events);
}

function runContinuation(state, events) {
  while (state.continuation && !state.pending && state.chain.length === 0 && !state.resolvingChain && state.winner === null) {
    const cont = state.continuation;
    state.continuation = null;
    if (cont.type === 'ENTER_M1') {
      enterMain1(state, events);
    } else if (cont.type === 'RESUME_BATTLE_DAMAGE') {
      resumeBattleAfterChain(state, events);
    } else if (cont.type === 'CHANGE_PHASE_AFTER_BP') {
      if (enterPhase(state, cont.targetPhase, events)) runStandbyAndContinue(state, events);
    }
  }
}

function syncPendingPrompt(state) {
  if (!state.pending || state.winner !== null) { state.pendingPrompt = null; return; }
  state.pendingPrompt = buildPendingPrompt(state, getLegalActions(state, state.pending.player));
}

function autoPassMutedChains(state, events) {
  let guard = 0;
  while (state.winner === null && state.pending?.type === 'CHAIN_RESPONSE' && !isChainToggleOn(state, state.pending.player) && guard < 6) {
    guard += 1;
    handleChainAction(state, { type: 'PASS_CHAIN', player: state.pending.player }, events);
    runContinuation(state, events);
    checkVictoryByLP(state, events);
  }
}

export function createGame(options) {
  const { state, events } = createBaseGameState(options);
  if (startTurnToStandby(state, events)) runStandbyAndContinue(state, events);
  checkExodiaVictory(state, events);
  autoPassMutedChains(state, events);
  syncPendingPrompt(state);
  return { state, events };
}

export function createInitialState(options) {
  return createGame(options).state;
}

function actionsMatch(a, b) {
  if (!a || !b || a.type !== b.type || a.player !== b.player) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

export function getLegalActions(state, playerIndex) {
  if (!state || (playerIndex !== 0 && playerIndex !== 1)) return [];
  if (state.winner !== null) return [];

  return [
    ...getSummonLegalActions(state, playerIndex),
    ...getBattleLegalActions(state, playerIndex),
    ...getSpellTrapLegalActions(state, playerIndex),
    ...getPhaseLegalActions(state, playerIndex),
    { type: 'SURRENDER', player: playerIndex }
  ];
}

export function isActionLegal(state, action) {
  if (!action || (action.player !== 0 && action.player !== 1)) return false;
  return getLegalActions(state, action.player).some((candidate) => actionsMatch(candidate, action));
}

export function validateAction(state, action) {
  if (!state) return { valid: false, reason: 'NO_STATE' };
  if (state.winner !== null) return { valid: false, reason: 'GAME_OVER' };
  if (!action || typeof action !== 'object') return { valid: false, reason: 'INVALID_ACTION' };
  if (action.player !== 0 && action.player !== 1) return { valid: false, reason: 'INVALID_PLAYER' };
  if (action.type === 'SET_CHAIN_TOGGLE') return { valid: true, reason: null };
  if (action.type === 'TIMEOUT_LOSS') {
    const expectedActor = state.pending?.player ?? state.active;
    return action.player === expectedActor ? { valid: true, reason: null } : { valid: false, reason: 'WRONG_TIMEOUT_PLAYER' };
  }
  if (action.type === 'MATCH_TIME_OVER') return { valid: true, reason: null };
  if (action.type === 'RESOLVE_PROMPT') {
    if (!state.pending || state.pending.player !== action.player) return { valid: false, reason: 'NO_ACTIVE_PROMPT' };
    const inner = unwrapResolvePromptAction(action);
    if (!inner || !isActionLegal(state, inner)) return { valid: false, reason: 'ILLEGAL_PROMPT_CHOICE' };
    return { valid: true, reason: null };
  }
  if (!isActionLegal(state, action)) return { valid: false, reason: 'ILLEGAL_ACTION' };
  return { valid: true, reason: null };
}

export function hasActivatableGraveCard(state, legalActions, playerIndex) {
  if (!state || !Array.isArray(legalActions) || (playerIndex !== 0 && playerIndex !== 1)) return false;
  const graveUids = new Set((state.players[playerIndex]?.grave || []).map((c) => c?.uid).filter(Boolean));
  if (graveUids.size === 0) return false;
  return legalActions.some((a) =>
    (a.type === 'SELECT_TARGET' && graveUids.has(a.targetUid))
    || (a.type === 'ACTIVATE_EFFECT' && a.zone === 'grave' && graveUids.has(a.cardUid))
  );
}

export { createTurnClock, resetTurnTimer, tickTurnClock, getActiveBattleTarget, getChainLinkBadges, isChainToggleOn };

const CHAIN_ACTION_TYPES = new Set([
  'ACTIVATE_EFFECT', 'SELECT_COST_DISCARD', 'SELECT_COST_TRIBUTE', 'SELECT_COST_FIELD_GRAVE', 'SELECT_TARGET', 'PASS_CHAIN',
  'ACCEPT_TRIGGER', 'DECLINE_TRIGGER', 'SELECT_SEARCH', 'SELECT_EFFECT_DISCARD', 'SELECT_HAND_SUMMON', 'SELECT_POSITION', 'SKIP_PENDING'
]);

const SPECIAL_SUMMON_PENDING_TYPES = new Set(['SELECT_FUSION_MONSTER', 'SELECT_FUSION_MATERIAL', 'SELECT_RITUAL_MONSTER', 'SELECT_RITUAL_TRIBUTE']);

export function applyAction(state, action) {
  const check = validateAction(state, action);
  if (!check.valid) {
    throw new Error(`Hành động không hợp lệ: ${JSON.stringify(action)}`);
  }

  const nextState = cloneState(state);
  const events = [];

  if (action.type === 'MATCH_TIME_OVER') {
    const lp0 = nextState.players[0].lp, lp1 = nextState.players[1].lp;
    const winner = lp0 === lp1 ? 'DRAW' : (lp0 > lp1 ? 0 : 1);
    nextState.winner = winner; nextState.winReason = 'TIME_LIMIT_LP'; nextState.pending = null; nextState.pendingPrompt = null;
    events.push({ type: 'MATCH_TIME_OVER', lp0, lp1, winner });
    events.push({ type: 'GAME_OVER', winner, reason: 'TIME_LIMIT_LP' });
    return { state: nextState, events };
  }

  if (action.type === 'TIMEOUT_LOSS') {
    const winner = 1 - action.player;
    nextState.winner = winner;
    nextState.winReason = 'TIMEOUT';
    nextState.pending = null;
    nextState.pendingPrompt = null;
    events.push({ type: 'TIMEOUT', player: action.player });
    events.push({ type: 'GAME_OVER', winner, reason: 'TIMEOUT' });
    return { state: nextState, events };
  }

  if (action.type === 'SET_CHAIN_TOGGLE') {
    if (!Array.isArray(nextState.chainToggle)) nextState.chainToggle = ['ON', 'ON'];
    const mode = normalizeChainToggle(action.enabled ?? action.mode);
    nextState.chainToggle[action.player] = mode;
    events.push({ type: 'CHAIN_TOGGLE_CHANGED', player: action.player, mode });
    autoPassMutedChains(nextState, events);
    syncPendingPrompt(nextState);
    return { state: nextState, events };
  }

  const effectiveAction = action.type === 'RESOLVE_PROMPT' ? unwrapResolvePromptAction(action) : action;

  if (SPECIAL_SUMMON_PENDING_TYPES.has(effectiveAction.type)) {
    handleSpecialSummonPending(nextState, effectiveAction, events);
    if (!nextState.pending) continueChainResolution(nextState, events);
  } else if (CHAIN_ACTION_TYPES.has(effectiveAction.type)) {
    handleChainAction(nextState, effectiveAction, events);
  } else {
    switch (effectiveAction.type) {
      case 'SURRENDER': {
        const winner = 1 - effectiveAction.player;
        nextState.winner = winner;
        nextState.winReason = 'SURRENDER';
        nextState.pending = null;
        events.push({ type: 'SURRENDER', player: effectiveAction.player });
        events.push({ type: 'GAME_OVER', winner, reason: 'SURRENDER' });
        break;
      }
      case 'CHANGE_PHASE': {
        if (nextState.phase === 'BP' && effectiveAction.phase !== 'BP') {
          const bpTrigs = collectEventTriggers(nextState, 'endOfBattlePhase', { event: 'END_OF_BATTLE' });
          if (bpTrigs.length > 0) {
            nextState.continuation = { type: 'CHANGE_PHASE_AFTER_BP', targetPhase: effectiveAction.phase };
            openCombinedTriggersWindow(nextState, bpTrigs, effectiveAction.player, { event: 'END_OF_BATTLE' }, events, false);
            break;
          }
        }
        if (enterPhase(nextState, effectiveAction.phase, events)) runStandbyAndContinue(nextState, events);
        break;
      }
      case 'SELECT_DISCARD':
        if (handleHandLimitDiscard(nextState, effectiveAction, events)) runStandbyAndContinue(nextState, events);
        break;
      case 'END_TURN':
        if (resolveEndPhase(nextState, effectiveAction, events)) runStandbyAndContinue(nextState, events);
        break;
      case 'NORMAL_SUMMON':
      case 'NORMAL_SET':
        handleNormalSummonOrSet(nextState, effectiveAction, events);
        break;
      case 'SPECIAL_SUMMON_DIVINE':
        handleSpecialSummonDivine(nextState, effectiveAction, events);
        break;
      case 'CONTACT_FUSION': {
        const fc = handleContactFusion(nextState, effectiveAction, events);
        const ctx = { event: 'SUMMON', summonKind: 'special', summonPlayer: effectiveAction.player, summonedUid: fc.uid, summonedAtk: getEffectiveStats(nextState, fc).atk, sourceUid: fc.uid };
        openCombinedTriggersWindow(nextState, [...collectEventTriggers(nextState, 'fusionSummon', ctx), ...collectEventTriggers(nextState, 'oppSummon', ctx)], effectiveAction.player, ctx, events, true);
        break;
      }
      case 'SPECIAL_SUMMON_HAND':
      case 'SELECT_OPP_TRIBUTE': {
        const res = effectiveAction.type === 'SELECT_OPP_TRIBUTE'
          ? handleSelectOppTribute(nextState, effectiveAction, events)
          : handleSpecialHandSummon(nextState, effectiveAction, events);
        if (res?.card) {
          const ctx = { event: 'SUMMON', summonKind: 'special', summonPlayer: res.controller, summonedUid: res.card.uid, summonedAtk: getEffectiveStats(nextState, res.card).atk, sourceUid: res.card.uid };
          const trib = (nextState.pendingTributedCards || []).splice(0), f2g = (nextState.pendingFieldToGraveTriggers || []).splice(0);
          const trigs = [...collectEventTriggers(nextState, 'specialSummon', ctx), ...collectEventTriggers(nextState, 'oppSummon', ctx)];
          if (trib.length > 0) trigs.push(...collectEventTriggers(nextState, 'tributed', { tributedCards: trib }));
          if (f2g.length > 0) trigs.push(...collectEventTriggers(nextState, 'fieldToGrave', { fieldToGraveCards: f2g }));
          openCombinedTriggersWindow(nextState, trigs, res.controller, ctx, events, true);
        }
        break;
      }
      case 'FLIP_SUMMON':
        handleFlipSummon(nextState, effectiveAction, events);
        break;
      case 'SELECT_TRIBUTE':
        handleSelectTribute(nextState, effectiveAction, events);
        break;
      case 'CANCEL_PENDING':
        handleCancelPending(nextState, effectiveAction, events);
        break;
      case 'CHANGE_POSITION':
        handleChangePosition(nextState, effectiveAction, events);
        break;
      case 'DECLARE_ATTACK':
        handleDeclareAttack(nextState, effectiveAction, events);
        break;
      case 'REPLAY_ATTACK':
      case 'CANCEL_ATTACK':
        handleReplayAction(nextState, effectiveAction, events);
        break;
      case 'SET_SPELL_TRAP':
        handleSetSpellTrap(nextState, effectiveAction, events);
        break;
      case 'ORDER_TOP_DECK':
        handleOrderTopDeckAction(nextState, effectiveAction, events);
        continueChainResolution(nextState, events);
        break;
      case 'ROLL_DICE':
        resolveDiceRollPending(nextState, effectiveAction, events, { getMonsters: (s, side, act) => s.players[side === 'opp' ? 1 - act : act].monsters, getStats: getEffectiveStats });
        continueChainResolution(nextState, events);
        break;
      case 'FLIP_COIN':
        resolveCoinFlipPending(nextState, effectiveAction, events, {
          getOppMonsters: (s, act) => s.players[1 - act].monsters,
          getSelfMonsters: (s, act) => s.players[act].monsters,
          destroyOppMonster: (s, act, sl, evs) => sendMonsterToGrave(s, 1 - act, sl, evs, 'EFFECT'),
          destroySelfMonster: (s, act, sl, evs) => sendMonsterToGrave(s, act, sl, evs, 'EFFECT'),
          specialSummonExtra: (s, act, card, evs) => specialSummonCard(s, act, card, 'extra', 'ATK', evs),
          getStats: getEffectiveStats,
          damageSelf: (s, act, amt, evs) => { const pl = s.players[act], b = pl.lp; pl.lp = Math.max(0, b - amt); evs.push({ type: 'LP_CHANGED', player: act, delta: -amt, before: b, lp: pl.lp, reason: 'EFFECT_DAMAGE' }); checkVictoryByLP(s, evs); }
        });
        continueChainResolution(nextState, events);
        break;
      default:
        throw new Error(`Chưa hỗ trợ loại hành động: ${effectiveAction.type}`);
    }
  }

  runContinuation(nextState, events);
  flushExodiaFieldToGraveHooks(nextState, events);
  checkVictoryByLP(nextState, events);
  checkExodiaVictory(nextState, events);
  autoPassMutedChains(nextState, events);
  syncPendingPrompt(nextState);
  return { state: nextState, events };
}

export function dispatch(state, action) {
  const { state: nextState, events } = applyAction(state, action);
  return { nextState, events };
}
