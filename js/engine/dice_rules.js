// Quy tắc tung xúc xắc tương tác dùng chung cho cả 1vs1 và 2vs2 — thuần Engine, không đụng DOM

import { getCardDef } from '../data/cards.js';
import { rollDie } from './rng.js';
import { isCardImmuneToSource } from './card_mechanics.js';

export function openDiceRollPending(state, link, op, events) {
  state.pending = {
    type: 'ROLL_DICE',
    player: link.player,
    cardUid: link.cardUid,
    cardId: link.cardId,
    side: op.side === 'opp' ? 'opp' : 'self',
    sign: Number(op.sign) < 0 ? -1 : 1,
    perPip: Number(op.perPip) || 100,
    duration: op.duration || 'endOfTurn'
  };
  events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
}

export function resolveDiceRollPending(state, action, events, { getMonsters, getStats }) {
  const p = state?.pending;
  if (!p || p.type !== 'ROLL_DICE') return false;
  state.pending = null;

  const rolled = rollDie(state.rngState, 6);
  state.rngState = rolled.rngState;
  const roll = rolled.result;
  const perPip = Number(p.perPip) || 100;
  const sign = Number(p.sign) < 0 ? -1 : 1;
  const delta = roll * perPip * sign;
  const srcDef = getCardDef(p.cardId), srcKind = srcDef?.kind || null;
  const monsters = getMonsters(state, p.side, p.player) || [];
  const statEvents = [];

  for (const m of monsters) {
    if (!m || !m.faceUp || isCardImmuneToSource(m, getCardDef(m.id), srcDef)) continue;
    const before = getStats(state, m);
    m.modifiers.push({
      atk: delta,
      def: delta,
      duration: p.duration || 'endOfTurn',
      sourceUid: p.cardUid,
      sourceCardId: p.cardId,
      sourceKind: srcKind,
      stackable: true
    });
    const after = getStats(state, m);
    statEvents.push({
      type: 'STAT_MODIFIED',
      player: p.player,
      cardUid: m.uid,
      cardId: m.id,
      atk: delta,
      def: delta,
      beforeAtk: before.atk,
      beforeDef: before.def,
      afterAtk: after.atk,
      afterDef: after.def,
      sourceCardId: p.cardId
    });
  }

  events.push({
    type: 'DICE_ROLLED',
    player: p.player,
    cardUid: p.cardUid,
    cardId: p.cardId,
    roll,
    perPip,
    sign,
    side: p.side,
    delta,
    affectedCount: statEvents.length
  });
  for (const se of statEvents) events.push(se);
  return true;
}

export function maskDicePending(pending, isMine) {
  return {
    type: 'ROLL_DICE',
    player: pending.player,
    cardUid: pending.cardUid || null,
    cardId: pending.cardId || null,
    side: pending.side || 'self',
    sign: pending.sign ?? 1,
    perPip: pending.perPip || 100,
    waiting: !isMine
  };
}
