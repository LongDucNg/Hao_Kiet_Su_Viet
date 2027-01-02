// Quản lý vòng đời 6 giai đoạn lượt chơi, rút bài, bỏ bài thừa và đổi lượt

import { getCardDef } from '../data/cards.js';
import { HAND_LIMIT, checkVictoryByLP, sendMonsterToGrave, sendSpellOrFieldToGrave } from './state.js';
import { triggerCoffinSellers } from './board_hooks.js';
import { advanceDestinyBoardOnEndPhase } from './special_rules.js';
import { isBattlePhaseLocked, shouldKeepModifierAtEndPhase, tickSwordsOnEndPhase } from './card_mechanics.js';

function emitPhaseChange(state, phase, events, battleStep = null) {
  state.phase = phase;
  state.battleStep = battleStep;
  events.push({ type: 'PHASE_CHANGE', phase, turn: state.turn, active: state.active });
}

function setHandLimitPending(state, playerIndex, events) {
  const count = state.players[playerIndex].hand.length - HAND_LIMIT;
  state.pending = { type: 'DISCARD_HAND_LIMIT', player: playerIndex, count };
  events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
}

export function drawCard(state, playerIndex, events, reason = 'DRAW_PHASE') {
  if (state.winner !== null) return false;
  const player = state.players[playerIndex];

  if (player.deck.length === 0) {
    const winner = 1 - playerIndex;
    state.winner = winner;
    state.winReason = 'DECK_OUT';
    events.push({ type: 'DECK_OUT', player: playerIndex, reason });
    events.push({ type: 'GAME_OVER', winner, reason: 'DECK_OUT' });
    return false;
  }

  const card = player.deck.shift();
  player.hand.push(card);
  events.push({
    type: 'CARD_DRAWN',
    player: playerIndex,
    cardUid: card.uid,
    cardId: card.id,
    reason,
    handCount: player.hand.length,
    deckCount: player.deck.length
  });
  return true;
}

export function clearEndOfTurnModifiers(state, events = []) {
  for (let p = 0; p < state.players.length; p++) {
    const player = state.players[p];
    for (let slot = 0; slot < player.monsters.length; slot++) {
      const monster = player.monsters[slot];
      if (!monster) continue;
      if (monster.destroyAtEndPhase) { sendMonsterToGrave(state, p, slot, events, 'EFFECT'); continue; }
      if (Array.isArray(monster.modifiers)) monster.modifiers = monster.modifiers.filter((m) => shouldKeepModifierAtEndPhase(m, state.active));
      monster.cannotAttackThisTurn = false;
      monster.attackedDirect = false; monster.attackedTargetUids = [];
      monster.battledThisTurn = false; monster.effectsNegatedUntilEndOfTurn = false;
    }
  }
  state.handLevelReduction = {};
  state.soulExchangeTargets = [];
  state.battlePhaseLockedThisTurn = false;
  state.battlePhaseConductedThisTurn = false;
  tickSwordsOnEndPhase(state, state.active, events, sendSpellOrFieldToGrave, false);
  state.zoneProtections = (state.zoneProtections || []).filter((p) => p.duration !== 'endOfTurn');
  const temp = state.tempBanished || [];
  if (temp.length > 0) {
    state.tempBanished = [];
    for (const entry of temp) {
      const pl = state.players[entry.owner];
      const bIdx = pl?.banished?.findIndex((c) => c.uid === entry.uid) ?? -1;
      const slot = pl?.monsters?.findIndex((m) => m === null) ?? -1;
      if (bIdx !== -1 && slot !== -1) {
        const [card] = pl.banished.splice(bIdx, 1);
        Object.assign(card, { faceUp: true, position: entry.position || 'ATK', summonTurn: state.turn, setTurn: null, attacked: false, cannotAttackThisTurn: false, equips: [], modifiers: [] });
        pl.monsters[slot] = card;
        events.push({ type: 'MONSTER_RETURNED', player: entry.owner, slot, cardUid: card.uid, cardId: card.id });
      }
    }
  }
}

function resetTurnFlags(state) {
  state.usedEffectsThisTurn = [];
  state.summonedMonsterThisTurn = {};
  state.summonLockedThisTurn = {};
  const activePlayer = state.players[state.active];
  activePlayer.normalSummonUsed = false;
  for (const monster of activePlayer.monsters) {
    if (monster) { monster.attacked = false; monster.attackedDirect = false; monster.attackedTargetUids = []; monster.cannotAttackThisTurn = false; monster.battledThisTurn = false; }
  }
}

export function startTurnToStandby(state, events) {
  resetTurnFlags(state);
  events.push({ type: 'TURN_START', turn: state.turn, active: state.active });

  // 1. Giai đoạn Rút bài (DP)
  emitPhaseChange(state, 'DP', events);
  if (state.turn === 1) {
    events.push({ type: 'DRAW_SKIPPED', player: state.active, reason: 'FIRST_TURN' });
  } else {
    const ok = drawCard(state, state.active, events, 'DRAW_PHASE');
    if (!ok || state.winner !== null) return false;
  }

  // 2. Giai đoạn Chuẩn bị (SP)
  emitPhaseChange(state, 'SP', events);
  return state.winner === null;
}

export function enterMain1(state, events) {
  if (state.winner !== null || state.pending || state.chain.length > 0) return;
  emitPhaseChange(state, 'M1', events);
}

export function startTurn(state, events) {
  if (!startTurnToStandby(state, events)) return;
  if (state.pending || state.winner !== null) return;
  enterMain1(state, events);
}

export function advanceTurn(state, events) {
  if (state.winner !== null) return false;
  events.push({ type: 'TURN_END', turn: state.turn, active: state.active });
  state.turn += 1;
  state.active = 1 - state.active;
  return startTurnToStandby(state, events);
}

export function finishTurn(state, events) {
  if (!advanceTurn(state, events)) return;
  if (state.pending || state.winner !== null) return;
  enterMain1(state, events);
}

export function resolveEndPhase(state, events) {
  clearEndOfTurnModifiers(state, events);
  advanceDestinyBoardOnEndPhase(state, state.active, events);
  if (state.winner !== null) return false;
  if (state.players[state.active].hand.length > HAND_LIMIT) {
    setHandLimitPending(state, state.active, events);
    return false;
  }
  return advanceTurn(state, events);
}

export function enterPhase(state, targetPhase, events) {
  if (state.phase === 'BP' && targetPhase !== 'BP') {
    state.battleStep = 'END';
    events.push({ type: 'BATTLE_STEP_CHANGE', step: 'END', turn: state.turn, active: state.active });
  }

  if (targetPhase === 'BP') {
    state.battlePhaseConductedThisTurn = true;
    emitPhaseChange(state, 'BP', events, 'START');
    events.push({ type: 'BATTLE_STEP_CHANGE', step: 'START', turn: state.turn, active: state.active });
    return false;
  }

  if (targetPhase === 'M2' || targetPhase === 'SP' || targetPhase === 'M1') {
    emitPhaseChange(state, targetPhase, events);
    return false;
  }

  if (targetPhase === 'EP') {
    emitPhaseChange(state, 'EP', events);
    return resolveEndPhase(state, events);
  }
  return false;
}

export function handleHandLimitDiscard(state, action, events) {
  const player = state.players[action.player];
  const idx = player.hand.findIndex((c) => c.uid === action.cardUid);
  if (idx === -1) throw new Error(`Không tìm thấy lá "${action.cardUid}" trên tay để bỏ.`);

  const [discarded] = player.hand.splice(idx, 1);
  player.grave.push(discarded);
  events.push({
    type: 'CARD_DISCARDED',
    player: action.player,
    cardUid: discarded.uid,
    cardId: discarded.id,
    reason: 'HAND_LIMIT'
  });
  if (getCardDef(discarded.id)?.kind === 'monster') triggerCoffinSellers(state, discarded.owner, events, checkVictoryByLP);
  if (state.winner !== null) return false;

  if (player.hand.length > HAND_LIMIT) {
    setHandLimitPending(state, action.player, events);
    return false;
  }

  state.pending = null;
  events.push({ type: 'PENDING_CLEARED', reason: 'DISCARD_HAND_LIMIT' });
  return advanceTurn(state, events);
}

export function getPhaseLegalActions(state, playerIndex) {
  if (state.winner !== null) return [];

  if (state.pending) {
    if (state.pending.type === 'DISCARD_HAND_LIMIT' && state.pending.player === playerIndex) {
      return state.players[playerIndex].hand.map((card) => ({
        type: 'SELECT_DISCARD',
        player: playerIndex,
        cardUid: card.uid
      }));
    }
    return [];
  }

  if (state.chain.length > 0 || playerIndex !== state.active) return [];

  if (state.phase === 'M1') {
    const actions = [];
    if (state.turn > 1 && !isBattlePhaseLocked(state)) actions.push({ type: 'CHANGE_PHASE', player: playerIndex, phase: 'BP' });
    actions.push({ type: 'CHANGE_PHASE', player: playerIndex, phase: 'EP' });
    return actions;
  }
  if (state.phase === 'BP') {
    return [
      { type: 'CHANGE_PHASE', player: playerIndex, phase: 'M2' },
      { type: 'CHANGE_PHASE', player: playerIndex, phase: 'EP' }
    ];
  }
  if (state.phase === 'M2') return [{ type: 'CHANGE_PHASE', player: playerIndex, phase: 'EP' }];
  if (state.phase === 'DP') return [{ type: 'CHANGE_PHASE', player: playerIndex, phase: 'SP' }];
  if (state.phase === 'SP') return [{ type: 'CHANGE_PHASE', player: playerIndex, phase: 'M1' }];
  if (state.phase === 'EP') return [{ type: 'END_TURN', player: playerIndex }];
  return [];
}
