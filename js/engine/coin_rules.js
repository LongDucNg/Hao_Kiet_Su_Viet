// Quy tắc tung đồng xu tương tác (chọn Sấp/Ngửa) cho Ông Bụt Thời Gian — dùng chung cho 1vs1 và 2vs2, thuần Engine

import { getCardDef } from '../data/cards.js';
import { flipCoin } from './rng.js';

export function openCoinChoicePending(state, link, op, events) {
  state.pending = {
    type: 'CHOOSE_COIN',
    player: link.player,
    cardUid: link.cardUid,
    cardId: link.cardId,
    opKind: op?.op || 'timeWizardCoin'
  };
  events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
}

export function getCoinPendingActions(state, playerIndex) {
  const p = state?.pending;
  if (!p || p.type !== 'CHOOSE_COIN' || p.player !== playerIndex) return [];
  return [
    { type: 'FLIP_COIN', player: playerIndex, call: 'HEADS' },
    { type: 'FLIP_COIN', player: playerIndex, call: 'TAILS' }
  ];
}

export function maskCoinPending(pending, isMine) {
  return {
    type: 'CHOOSE_COIN',
    player: pending.player,
    cardUid: pending.cardUid || null,
    cardId: pending.cardId || null,
    waiting: !isMine
  };
}

export function resolveCoinFlipPending(state, action, events, helpers) {
  const p = state?.pending;
  if (!p || p.type !== 'CHOOSE_COIN') return false;
  state.pending = null;

  const call = action.call === 'TAILS' ? 'TAILS' : 'HEADS';
  let result;
  if (state.forcedCoinResult === 'HEADS' || state.forcedCoinResult === 'TAILS') {
    result = state.forcedCoinResult;
    state.forcedCoinResult = null;
  } else {
    const flip = flipCoin(state.rngState);
    state.rngState = flip.rngState;
    result = flip.result === 1 ? 'HEADS' : 'TAILS';
  }
  const won = call === result;
  const actor = p.player;

  events.push({
    type: 'COIN_FLIPPED',
    player: actor,
    cardUid: p.cardUid,
    cardId: p.cardId,
    call,
    result,
    won
  });

  if (won) {
    const oppMons = helpers.getOppMonsters(state, actor);
    for (let slot = 0; slot < oppMons.length; slot++) {
      const m = oppMons[slot];
      if (!m || getCardDef(m.id)?.immuneToOppEffectDestroy) continue;
      const dead = helpers.destroyOppMonster(state, actor, slot, events);
      if (dead) (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner });
    }
    // Giữ hiệu ứng tiến hóa Rồng Con -> Thiên Niên Long từ Extra Deck nếu có (không xung đột)
    const selfMons = helpers.getSelfMonsters(state, actor);
    const babySlot = selfMons.findIndex((m) => m && m.faceUp && m.id === 'rong_con');
    const extra = state.players[actor]?.extra || [];
    const tdIdx = extra.findIndex((c) => c.id === 'thien_nien_long');
    if (babySlot !== -1 && tdIdx !== -1) {
      helpers.destroySelfMonster(state, actor, babySlot, events);
      const [td] = extra.splice(tdIdx, 1);
      helpers.specialSummonExtra(state, actor, td, events);
    }
  } else {
    const selfMons = helpers.getSelfMonsters(state, actor);
    let totalAtk = 0;
    for (let slot = 0; slot < selfMons.length; slot++) {
      const m = selfMons[slot];
      if (!m) continue;
      if (m.faceUp) totalAtk += helpers.getStats(state, m).atk;
      const dead = helpers.destroySelfMonster(state, actor, slot, events);
      if (dead) (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner });
    }
    const selfDmg = Math.floor(totalAtk / 2);
    if (selfDmg > 0) helpers.damageSelf(state, actor, selfDmg, events);
  }
  return true;
}
