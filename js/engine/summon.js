// Luật Triệu hồi Thường, Úp Thường, Hiến tế (tự chọn qua pending) và Đổi thế

import { getCardDef } from '../data/cards.js';
import { findMonsterSlot, sendMonsterToGrave } from './state.js';
import { getEffectiveStats } from './effects.js';
import { openCombinedTriggersWindow, openEventWindow } from './chain.js';
import { collectEventTriggers } from './triggers.js';
import { isMonsterBound } from './board_hooks.js';
import { getContactFusionLegalActions, getSelectOppTributeActions, getSpecialHandSummonActions } from './special_rules.js';
import { canSummonWithTributes, consumeSoulExchangeUid, getRequiredTributesForState, getTributeSelectionPool, getTributeWeightSum, isSummonLockedThisTurn, markMonsterSummonedThisTurn } from './card_mechanics.js';

export function getRequiredTributes(cardDefOrLevel) {
  if (cardDefOrLevel && typeof cardDefOrLevel === 'object') {
    if (Number.isFinite(cardDefOrLevel.requiredTributes)) return cardDefOrLevel.requiredTributes;
    if (cardDefOrLevel.divine && !cardDefOrLevel.specialSummonOnly) return 3;
    return getRequiredTributes(cardDefOrLevel.level);
  }
  const level = cardDefOrLevel;
  if (!Number.isFinite(level) || level <= 4) return 0;
  if (level <= 6) return 1;
  return 2;
}

export function isNormalSummonableMonster(cardDef) {
  if (!cardDef || cardDef.kind !== 'monster' || cardDef.specialSummonOnly) return false;
  const subs = Array.isArray(cardDef.sub) ? cardDef.sub : [];
  return !subs.includes('fusion') && !subs.includes('ritual');
}

function canDivineSpecialSummon(state, playerIndex, cardDef) {
  if (!cardDef?.specialSummonOnly || !Array.isArray(cardDef.summonTributes) || cardDef.summonTributes.length === 0) return false;
  if (cardDef.oncePerTurn && (state.usedEffectsThisTurn || []).includes(`${playerIndex}:${cardDef.id}:specialSummon`)) return false;
  const faceUpIds = new Set(state.players[playerIndex].monsters.filter((m) => m && m.faceUp).map((m) => m.id));
  return cardDef.summonTributes.every((id) => faceUpIds.has(id));
}

function getMonsterCount(player) {
  return player.monsters.filter(Boolean).length;
}

function findEmptyMonsterSlot(player) {
  return player.monsters.findIndex((m) => m === null);
}

function canChangePosition(state, monster) {
  if (!monster || !monster.faceUp || isMonsterBound(state, monster.uid)) return false;
  if (monster.summonTurn === state.turn || monster.setTurn === state.turn) return false;
  if (monster.positionChangedTurn === state.turn) return false;
  if (monster.attacked) return false;
  return true;
}

function canFlipSummon(state, monster) {
  if (!monster || monster.faceUp || isMonsterBound(state, monster.uid)) return false;
  return monster.setTurn !== null && monster.setTurn < state.turn;
}

export function getSummonLegalActions(state, playerIndex) {
  if (state.winner !== null) return [];

  if (state.pending) {
    if (state.pending.type === 'SELECT_OPP_TRIBUTE') return getSelectOppTributeActions(state, playerIndex);
    if (state.pending.type === 'SELECT_TRIBUTE' && state.pending.player === playerIndex) {
      const pool = getTributeSelectionPool(state, state.pending, false);
      return [...pool.map((m) => ({ type: 'SELECT_TRIBUTE', player: playerIndex, targetUid: m.uid })), { type: 'CANCEL_PENDING', player: playerIndex }];
    }
    return [];
  }

  if (playerIndex !== state.active) return [];
  if (state.phase !== 'M1' && state.phase !== 'M2') return [];
  if (state.chain.length > 0) return [];

  const player = state.players[playerIndex];
  const summonLocked = isSummonLockedThisTurn(state, playerIndex);
  const actions = [];

  // 1. Triệu hồi Thường hoặc Úp Thường (1 lần mỗi lượt; Đàn Trâu Cờ Lau cấm Triệu hồi nhưng vẫn cho phép Úp Thường!)
  if (!player.normalSummonUsed) {
    for (const card of player.hand) {
      const def = getCardDef(card.id);
      if (!isNormalSummonableMonster(def)) continue;
      if (!summonLocked && canSummonWithTributes(state, playerIndex, def, false, false)) actions.push({ type: 'NORMAL_SUMMON', player: playerIndex, cardUid: card.uid });
      if (canSummonWithTributes(state, playerIndex, def, false, true)) actions.push({ type: 'NORMAL_SET', player: playerIndex, cardUid: card.uid });
    }
  }

  // 1b. Triệu hồi Đặc biệt Thần Minh (Liễu Hạnh), Đặc biệt từ tay & Contact Fusion (bị khóa nếu đã kích hoạt Đàn Trâu Cờ Lau)
  if (!summonLocked) {
    for (const card of player.hand) {
      if (canDivineSpecialSummon(state, playerIndex, getCardDef(card.id))) {
        actions.push({ type: 'SPECIAL_SUMMON_DIVINE', player: playerIndex, cardUid: card.uid });
      }
    }
    actions.push(...getSpecialHandSummonActions(state, playerIndex), ...getContactFusionLegalActions(state, playerIndex));
  }

  // 2. Triệu hồi Lật (Flip Summon) và Đổi thế chiến đấu (quái ngửa: Công <-> Thủ)
  for (const monster of player.monsters) {
    if (!summonLocked && canFlipSummon(state, monster)) {
      actions.push({ type: 'FLIP_SUMMON', player: playerIndex, cardUid: monster.uid });
    } else if (canChangePosition(state, monster)) {
      actions.push({ type: 'CHANGE_POSITION', player: playerIndex, cardUid: monster.uid });
    }
  }

  return actions;
}

function placeNormalMonster(state, playerIndex, cardUid, mode, events, isTributeSummon = false) {
  const player = state.players[playerIndex];
  const handIdx = player.hand.findIndex((c) => c.uid === cardUid);
  if (handIdx === -1) throw new Error(`Không tìm thấy quái "${cardUid}" trên tay để triệu hồi.`);
  const slot = findEmptyMonsterSlot(player);
  if (slot === -1) throw new Error('Không còn ô quái trống trên sân.');

  const [card] = player.hand.splice(handIdx, 1);
  const isSummon = mode === 'SUMMON';
  Object.assign(card, {
    faceUp: isSummon, position: isSummon ? 'ATK' : 'DEF', summonTurn: state.turn,
    setTurn: isSummon ? null : state.turn, attacked: false, cannotAttackThisTurn: false,
    positionChangedTurn: null, equips: [], modifiers: []
  });
  player.monsters[slot] = card;
  player.normalSummonUsed = true;

  const tributed = (state.pendingTributedCards || []).splice(0);
  const f2g = (state.pendingFieldToGraveTriggers || []).splice(0);
  if (isSummon) {
    markMonsterSummonedThisTurn(state, playerIndex);
    events.push({ type: 'MONSTER_SUMMONED', player: playerIndex, slot, cardUid: card.uid, cardId: card.id, method: isTributeSummon ? 'TRIBUTE' : 'NORMAL', position: 'ATK' });
    const stats = getEffectiveStats(state, card);
    const ctx = { event: 'SUMMON', summonKind: 'normal', summonPlayer: playerIndex, summonedUid: card.uid, summonedAtk: stats.atk, sourceUid: card.uid };
    const trigs = [...collectEventTriggers(state, 'normalSummon', ctx), ...collectEventTriggers(state, 'oppSummon', ctx)];
    if (isTributeSummon) trigs.push(...collectEventTriggers(state, 'tributeSummon', ctx));
    if (tributed.length > 0) trigs.push(...collectEventTriggers(state, 'tributed', { tributedCards: tributed }));
    if (f2g.length > 0) trigs.push(...collectEventTriggers(state, 'fieldToGrave', { fieldToGraveCards: f2g }));
    openCombinedTriggersWindow(state, trigs, playerIndex, ctx, events, true);
  } else {
    events.push({ type: 'CARD_SET', player: playerIndex, zone: 'monsters', slot, cardUid: card.uid, cardId: card.id });
    const trigs = [...(tributed.length ? collectEventTriggers(state, 'tributed', { tributedCards: tributed }) : []), ...(f2g.length ? collectEventTriggers(state, 'fieldToGrave', { fieldToGraveCards: f2g }) : [])];
    if (trigs.length > 0) openCombinedTriggersWindow(state, trigs, playerIndex, {}, events, false);
  }
}

export function handleSpecialSummonDivine(state, action, events) {
  const player = state.players[action.player];
  const hIdx = player.hand.findIndex((c) => c.uid === action.cardUid);
  if (hIdx === -1) throw new Error('Không tìm thấy lá Thần Minh trên tay.');
  const card = player.hand[hIdx];
  const def = getCardDef(card.id);
  for (const reqId of def.summonTributes || []) {
    const slot = player.monsters.findIndex((m) => m && m.faceUp && m.id === reqId);
    if (slot === -1) throw new Error(`Thiếu quái hiến tế Thần Minh: ${reqId}`);
    sendMonsterToGrave(state, action.player, slot, events, 'TRIBUTE');
  }
  state.pendingTributedCards = [];
  player.hand.splice(hIdx, 1);
  const dstSlot = findEmptyMonsterSlot(player);
  Object.assign(card, { faceUp: true, position: 'ATK', summonTurn: state.turn, setTurn: null, attacked: false, cannotAttackThisTurn: false, positionChangedTurn: null, equips: [], modifiers: [] });
  player.monsters[dstSlot] = card;
  markMonsterSummonedThisTurn(state, action.player);
  events.push({ type: 'MONSTER_SUMMONED', player: action.player, slot: dstSlot, cardUid: card.uid, cardId: card.id, method: 'SPECIAL', from: 'hand', position: 'ATK', divineWin: Boolean(def.unnegatableSummonWin) });
  if (def.unnegatableSummonWin) {
    state.winner = action.player;
    state.winReason = 'DIVINE_VICTORY';
    events.push({ type: 'GAME_OVER', winner: action.player, reason: 'DIVINE_VICTORY' });
    return;
  }
  const stats = getEffectiveStats(state, card);
  const ctx = { event: 'SUMMON', summonKind: 'special', summonPlayer: action.player, summonedUid: card.uid, summonedAtk: stats.atk, sourceUid: card.uid };
  const trigs = [...collectEventTriggers(state, 'specialSummon', ctx), ...collectEventTriggers(state, 'oppSummon', ctx)];
  openCombinedTriggersWindow(state, trigs, action.player, ctx, events, true);
}

export function handleNormalSummonOrSet(state, action, events) {
  const player = state.players[action.player];
  const card = player.hand.find((c) => c.uid === action.cardUid);
  if (!card) {
    throw new Error(`Không tìm thấy lá bài "${action.cardUid}" trên tay.`);
  }

  const def = getCardDef(card.id);
  const mode = action.type === 'NORMAL_SUMMON' ? 'SUMMON' : 'SET';
  const required = getRequiredTributesForState(state, action.player, def, mode === 'SET');

  if (required === 0) {
    placeNormalMonster(state, action.player, card.uid, mode, events);
    return;
  }

  state.pending = {
    type: 'SELECT_TRIBUTE',
    player: action.player,
    cardUid: card.uid,
    mode,
    required,
    selectedUids: []
  };
  events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
}

export function handleSelectTribute(state, action, events) {
  const pending = state.pending;
  const selectedUids = [...pending.selectedUids, action.targetUid];

  if (getTributeWeightSum(state, pending, selectedUids, false) < pending.required) {
    state.pending = { ...pending, selectedUids };
    events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
    return;
  }

  const player = state.players[pending.player], oppIdx = 1 - pending.player;
  for (const uid of selectedUids) {
    const slot = findMonsterSlot(player, uid);
    if (slot !== -1) sendMonsterToGrave(state, pending.player, slot, events, 'TRIBUTE');
    else {
      const oSlot = findMonsterSlot(state.players[oppIdx], uid);
      if (oSlot === -1) throw new Error(`Không tìm thấy quái hiến tế "${uid}" trên sân.`);
      sendMonsterToGrave(state, oppIdx, oSlot, events, 'TRIBUTE');
      consumeSoulExchangeUid(state, uid);
    }
  }

  const { player: pIdx, cardUid, mode } = pending;
  state.pending = null;
  events.push({ type: 'PENDING_CLEARED', reason: 'SELECT_TRIBUTE' });
  if (mode === 'SPECIAL_HAND') {
    const hi = player.hand.findIndex((c) => c.uid === cardUid), [sc] = player.hand.splice(hi, 1), def = getCardDef(sc.id);
    if (def?.summonOncePerTurn) (state.usedEffectsThisTurn ||= []).push(`${pIdx}:${sc.id}:specialHand`);
    const slot = findEmptyMonsterSlot(player);
    Object.assign(sc, { faceUp: true, position: 'ATK', summonTurn: state.turn, setTurn: null, properlySummoned: true, attacked: false, cannotAttackThisTurn: false, positionChangedTurn: null, equips: [], modifiers: [] });
    player.monsters[slot] = sc; markMonsterSummonedThisTurn(state, pIdx);
    events.push({ type: 'MONSTER_SUMMONED', player: pIdx, slot, cardUid: sc.uid, cardId: sc.id, method: 'SPECIAL', from: 'hand', position: 'ATK' });
    const ctx = { event: 'SUMMON', summonKind: 'special', summonPlayer: pIdx, summonedUid: sc.uid, summonedAtk: getEffectiveStats(state, sc).atk, sourceUid: sc.uid };
    const trib = (state.pendingTributedCards || []).splice(0), f2g = (state.pendingFieldToGraveTriggers || []).splice(0);
    const trigs = [...collectEventTriggers(state, 'specialSummon', ctx), ...collectEventTriggers(state, 'oppSummon', ctx), ...(trib.length ? collectEventTriggers(state, 'tributed', { tributedCards: trib }) : []), ...(f2g.length ? collectEventTriggers(state, 'fieldToGrave', { fieldToGraveCards: f2g }) : [])];
    openCombinedTriggersWindow(state, trigs, pIdx, ctx, events, true);
    return;
  }
  placeNormalMonster(state, pIdx, cardUid, mode, events, true);
}

export function handleCancelPending(state, action, events) {
  const prev = state.pending?.previousPending || null;
  const reason = state.pending?.type || 'CANCELLED';
  state.pending = prev;
  events.push({ type: 'PENDING_CLEARED', reason: `${reason}_CANCELLED`, player: action.player });
}

export function handleFlipSummon(state, action, events) {
  const player = state.players[action.player];
  const slot = findMonsterSlot(player, action.cardUid);
  if (slot === -1) throw new Error(`Không tìm thấy quái úp "${action.cardUid}" để Triệu hồi Lật.`);

  const monster = player.monsters[slot];
  monster.faceUp = true;
  monster.position = 'ATK';
  monster.positionChangedTurn = state.turn;
  markMonsterSummonedThisTurn(state, action.player);

  events.push({ type: 'MONSTER_FLIPPED', player: action.player, slot, cardUid: monster.uid, cardId: monster.id, reason: 'FLIP_SUMMON' });
  events.push({ type: 'MONSTER_SUMMONED', player: action.player, slot, cardUid: monster.uid, cardId: monster.id, method: 'FLIP', position: 'ATK' });

  const stats = getEffectiveStats(state, monster);
  const ctx = { event: 'SUMMON', summonKind: 'flip', summonPlayer: action.player, summonedUid: monster.uid, summonedAtk: stats.atk, sourceUid: monster.uid };
  const trigs = [...collectEventTriggers(state, 'flip', ctx), ...collectEventTriggers(state, 'oppSummon', ctx)];
  openCombinedTriggersWindow(state, trigs, action.player, ctx, events, true);
}

export function handleChangePosition(state, action, events) {
  const player = state.players[action.player];
  const slot = findMonsterSlot(player, action.cardUid);
  if (slot === -1) {
    throw new Error(`Không tìm thấy quái "${action.cardUid}" trên sân để đổi thế.`);
  }

  const monster = player.monsters[slot];
  const prevPosition = monster.position;
  monster.position = prevPosition === 'ATK' ? 'DEF' : 'ATK';
  monster.positionChangedTurn = state.turn;

  events.push({
    type: 'POSITION_CHANGED',
    player: action.player,
    slot,
    cardUid: monster.uid,
    cardId: monster.id,
    from: prevPosition,
    to: monster.position
  });
}
