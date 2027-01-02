// Trạng thái ván đấu thuần JSON, hằng số luật, di chuyển lá bài và che bí mật

import { createRngState, shuffleArray } from './rng.js';
import { getCardDef } from '../data/cards.js';
import { applyFieldToGraveSpellHeal, cleanupBoundTraps, cleanupDestinyBoardChain, triggerCoffinSellers } from './board_hooks.js';
import { pushFieldToGraveTriggerIfNeeded } from './hac_long_ops.js';
import { maskDicePending } from './dice_rules.js';
import { maskCoinPending } from './coin_rules.js';

export const PLAYER_COUNT = 2;
export const HAND_LIMIT = 7;
export const START_LP = 8000;
export const START_HAND = 5;
export const MONSTER_ZONES = 5;
export const SPELL_ZONES = 5;
export const PHASES = Object.freeze(['DP', 'SP', 'M1', 'BP', 'M2', 'EP']);

export function cloneState(state) {
  if (typeof structuredClone === 'function') return structuredClone(state);
  return JSON.parse(JSON.stringify(state));
}

export function createCardInstance(cardId, owner, uid) {
  if (!getCardDef(cardId)) throw new Error(`Không tồn tại mã lá bài: ${cardId}`);
  return {
    uid, id: cardId, owner, faceUp: false, position: null,
    setTurn: null, summonTurn: null, attacked: false, cannotAttackThisTurn: false,
    positionChangedTurn: null, equips: [], equipTargetUid: null, modifiers: [], properlySummoned: false
  };
}

export function resetCardFieldProps(card) {
  card.faceUp = false; card.position = null; card.setTurn = null; card.summonTurn = null;
  card.attacked = false; card.attackedDirect = false; card.attackedTargetUids = []; card.cannotAttackThisTurn = false; card.cannotAttackForever = false; card.battledThisTurn = false; card.effectsNegatedUntilEndOfTurn = false;
  card.positionChangedTurn = null; card.equips = []; card.equipTargetUid = null; card.isMonsterEquip = false; card.equipAtkBonus = 0;
  card.boundTargetUid = null; card.isTrapMonster = false; card.trapMonsterStats = null;
  card.destroyAtEndPhase = false; card.battleProtectedByUids = []; card.swordsTurnsLeft = 0; card.swordsOwnerSide = null; card.modifiers = [];
}

function createEmptyPlayer() {
  return {
    lp: START_LP, deck: [], extra: [], hand: [],
    monsters: Array(MONSTER_ZONES).fill(null),
    spells: Array(SPELL_ZONES).fill(null),
    field: null, grave: [], banished: [], normalSummonUsed: false
  };
}

export function createBaseGameState({
  seed = 1, decks, startingPlayer = 0, initialHandSize = START_HAND, skipShuffle = false
}) {
  if (!Array.isArray(decks) || decks.length !== PLAYER_COUNT) {
    throw new Error('Cần cung cấp đúng 2 bộ bài để bắt đầu ván đấu.');
  }
  if (startingPlayer !== 0 && startingPlayer !== 1) {
    throw new Error('Người đi trước phải là 0 hoặc 1.');
  }

  let rngState = createRngState(seed);
  let uidCounter = 1;
  const players = [createEmptyPlayer(), createEmptyPlayer()];
  const events = [];

  for (let p = 0; p < PLAYER_COUNT; p++) {
    let mainIds = Array.isArray(decks[p]?.main) ? decks[p].main.slice() : [];
    const extraIds = Array.isArray(decks[p]?.extra) ? decks[p].extra : [];
    if (!skipShuffle) {
      const shuffled = shuffleArray(mainIds, rngState);
      mainIds = shuffled.items;
      rngState = shuffled.rngState;
    }
    players[p].deck = mainIds.map((id) => createCardInstance(id, p, `c_${uidCounter++}`));
    players[p].extra = extraIds.map((id) => createCardInstance(id, p, `c_${uidCounter++}`));
  }

  events.push({ type: 'GAME_START', seed, startingPlayer });
  for (let p = 0; p < PLAYER_COUNT; p++) {
    const drawnUids = [];
    const drawnIds = [];
    const count = Math.min(initialHandSize, players[p].deck.length);
    for (let i = 0; i < count; i++) {
      const card = players[p].deck.shift();
      players[p].hand.push(card);
      drawnUids.push(card.uid);
      drawnIds.push(card.id);
    }
    events.push({ type: 'INITIAL_HAND_DRAWN', player: p, count, cardUids: drawnUids, cardIds: drawnIds });
  }

  const state = {
    seed, rngState, nextUid: uidCounter, turn: 1, active: startingPlayer,
    phase: 'DP', battleStep: null, chain: [], resolvingChain: null,
    chainToggle: ['ON', 'ON'], pending: null, pendingPrompt: null,
    continuation: null, battleContext: null,
    pendingSpecialSummon: null, pendingDestroyedCards: [], pendingTributedCards: [],
    tempBanished: [], zoneProtections: [],
    usedEffectsThisTurn: [], winner: null, winReason: null, players
  };
  return { state, events };
}

export function findMonsterSlot(player, uid) {
  return player.monsters.findIndex((m) => m && m.uid === uid);
}

export function findFieldCard(state, uid) {
  for (let p = 0; p < PLAYER_COUNT; p++) {
    const pl = state.players[p];
    const mSlot = pl.monsters.findIndex((c) => c && c.uid === uid);
    if (mSlot !== -1) return { playerIndex: p, zone: 'monsters', slot: mSlot, card: pl.monsters[mSlot] };
    const sSlot = pl.spells.findIndex((c) => c && c.uid === uid);
    if (sSlot !== -1) return { playerIndex: p, zone: 'spells', slot: sSlot, card: pl.spells[sSlot] };
    if (pl.field && pl.field.uid === uid) return { playerIndex: p, zone: 'field', slot: 0, card: pl.field };
  }
  return null;
}

export function detachEquipFromMonster(state, equipUid) {
  for (let p = 0; p < PLAYER_COUNT; p++) {
    for (const m of state.players[p].monsters) {
      if (m && Array.isArray(m.equips) && m.equips.includes(equipUid)) {
        m.equips = m.equips.filter((id) => id !== equipUid);
      }
    }
  }
}

export function destroyAttachedEquips(state, equipUids, events) {
  if (!Array.isArray(equipUids) || equipUids.length === 0) return;
  for (const eqUid of equipUids) {
    for (let p = 0; p < PLAYER_COUNT; p++) {
      const idx = state.players[p].spells.findIndex((s) => s && s.uid === eqUid);
      if (idx !== -1) {
        const eq = state.players[p].spells[idx];
        state.players[p].spells[idx] = null;
        const ownerIdx = eq.owner;
        resetCardFieldProps(eq);
        state.players[ownerIdx].grave.push(eq);
        events.push({ type: 'EQUIP_DESTROYED', player: ownerIdx, cardUid: eq.uid, cardId: eq.id, reason: 'TARGET_LEFT_FIELD' });
        pushFieldToGraveTriggerIfNeeded(state, eq, 'TARGET_LEFT_FIELD');
        applyFieldToGraveSpellHeal(state, eq, events);
      }
    }
  }
}

export function sendMonsterToGrave(state, playerIndex, slotIndex, events, reason = 'DESTROYED') {
  const player = state.players[playerIndex];
  const monster = player.monsters[slotIndex];
  if (!monster) return null;

  const attachedEquips = Array.isArray(monster.equips) ? monster.equips.slice() : [];
  const isToken = Boolean(monster.isToken);
  player.monsters[slotIndex] = null;
  const ownerIdx = monster.owner;
  resetCardFieldProps(monster);
  monster.usedAsFusionMaterial = (reason === 'FUSION_MATERIAL');
  if (!isToken) state.players[ownerIdx].grave.push(monster);

  const evType = reason === 'TRIBUTE' ? 'MONSTER_TRIBUTED'
    : reason === 'FUSION_MATERIAL' ? 'CARD_SENT_TO_GRAVE' : 'MONSTER_DESTROYED';
  events.push({
    type: evType, player: playerIndex, owner: ownerIdx, zone: 'monsters', slot: slotIndex,
    cardUid: monster.uid, cardId: monster.id, reason
  });
  if (reason === 'TRIBUTE' && !isToken) (state.pendingTributedCards ||= []).push({ cardUid: monster.uid, cardId: monster.id, owner: ownerIdx });
  if (!isToken && (monster.id === 'ngu_linh_long_huu' || monster.id === 'ngu_linh_lan_ta')) {
    (state.pendingFieldToGraveCards ||= []).push({ cardUid: monster.uid, cardId: monster.id, owner: ownerIdx, reason });
  }
  pushFieldToGraveTriggerIfNeeded(state, monster, reason);
  destroyAttachedEquips(state, attachedEquips, events);
  cleanupBoundTraps(state, monster.uid, events, sendSpellOrFieldToGrave);
  if (!isToken) triggerCoffinSellers(state, ownerIdx, events, checkVictoryByLP);
  return monster;
}

export function sendSpellOrFieldToGrave(state, playerIndex, zone, slotIndex, events, reason = 'DESTROYED') {
  const player = state.players[playerIndex];
  const card = zone === 'field' ? player.field : player.spells[slotIndex];
  if (!card) return null;

  if (zone === 'field') player.field = null;
  else player.spells[slotIndex] = null;
  detachEquipFromMonster(state, card.uid);

  const ownerIdx = card.owner;
  resetCardFieldProps(card);
  state.players[ownerIdx].grave.push(card);

  const isDestroyed = reason === 'DESTROYED' || reason === 'EFFECT' || reason === 'NEGATED';
  events.push({
    type: isDestroyed ? 'SPELL_TRAP_DESTROYED' : 'CARD_SENT_TO_GRAVE',
    player: playerIndex, owner: ownerIdx, zone, slot: slotIndex,
    cardUid: card.uid, cardId: card.id, reason
  });
  cleanupDestinyBoardChain(state, playerIndex, card.id, events, sendSpellOrFieldToGrave);
  pushFieldToGraveTriggerIfNeeded(state, card, reason);
  applyFieldToGraveSpellHeal(state, card, events);
  return card;
}

export function banishCard(state, uid, events, reason = 'EFFECT') {
  const loc = findFieldCard(state, uid);
  if (loc) {
    const pl = state.players[loc.playerIndex];
    const card = loc.card;
    const equips = loc.zone === 'monsters' ? (card.equips || []).slice() : [];
    if (loc.zone === 'monsters') pl.monsters[loc.slot] = null;
    else if (loc.zone === 'spells') { pl.spells[loc.slot] = null; detachEquipFromMonster(state, card.uid); }
    else pl.field = null;
    const ownerIdx = card.owner;
    const isToken = Boolean(card.isToken);
    resetCardFieldProps(card);
    if (!isToken) state.players[ownerIdx].banished.push(card);
    events.push({ type: 'CARD_BANISHED', player: loc.playerIndex, owner: ownerIdx, cardUid: card.uid, cardId: card.id, reason });
    destroyAttachedEquips(state, equips, events);
    if (loc.zone === 'monsters') cleanupBoundTraps(state, card.uid, events, sendSpellOrFieldToGrave);
    else cleanupDestinyBoardChain(state, loc.playerIndex, card.id, events, sendSpellOrFieldToGrave);
    return true;
  }
  for (let p = 0; p < PLAYER_COUNT; p++) {
    const gIdx = state.players[p].grave.findIndex((c) => c.uid === uid);
    if (gIdx !== -1) {
      const [card] = state.players[p].grave.splice(gIdx, 1);
      state.players[card.owner].banished.push(card);
      events.push({ type: 'CARD_BANISHED', player: p, owner: card.owner, cardUid: card.uid, cardId: card.id, reason });
      return true;
    }
  }
  return false;
}

export function checkVictoryByLP(state, events) {
  if (state.winner !== null) return;
  const lp0 = state.players[0].lp;
  const lp1 = state.players[1].lp;
  if (lp0 <= 0 && lp1 <= 0) {
    state.winner = 'DRAW';
    state.winReason = 'DOUBLE_LP_ZERO';
    events.push({ type: 'GAME_OVER', winner: 'DRAW', reason: 'DOUBLE_LP_ZERO' });
  } else if (lp0 <= 0) {
    state.winner = 1;
    state.winReason = 'LP_ZERO';
    events.push({ type: 'GAME_OVER', winner: 1, reason: 'LP_ZERO' });
  } else if (lp1 <= 0) {
    state.winner = 0;
    state.winReason = 'LP_ZERO';
    events.push({ type: 'GAME_OVER', winner: 0, reason: 'LP_ZERO' });
  }
}

function maskFaceDownCard(card) {
  if (!card || card.faceUp) return card;
  return { uid: card.uid, owner: card.owner, faceUp: false, position: card.position, setTurn: card.setTurn, hidden: true };
}

export function maskStateForPlayer(state, viewerIndex) {
  const masked = cloneState(state);
  masked.seed = null;
  masked.rngState = null;
  for (let p = 0; p < PLAYER_COUNT; p++) {
    masked.players[p].deck = masked.players[p].deck.map(() => ({ hidden: true }));
  }
  const opp = 1 - viewerIndex;
  masked.players[opp].hand = masked.players[opp].hand.map(() => ({ hidden: true }));
  masked.players[opp].extra = masked.players[opp].extra.map(() => ({ hidden: true }));
  masked.players[opp].monsters = masked.players[opp].monsters.map(maskFaceDownCard);
  masked.players[opp].spells = masked.players[opp].spells.map(maskFaceDownCard);
  masked.players[opp].field = maskFaceDownCard(masked.players[opp].field);

  if (masked.pending && masked.pending.player !== viewerIndex) {
    masked.pending = masked.pending.type === 'ROLL_DICE' ? maskDicePending(masked.pending, false) : masked.pending.type === 'CHOOSE_COIN' ? maskCoinPending(masked.pending, false) : { type: masked.pending.type, player: masked.pending.player, waiting: true };
  }
  if (masked.pendingPrompt && masked.pendingPrompt.player !== viewerIndex) {
    masked.pendingPrompt = { kind: masked.pendingPrompt.kind, player: masked.pendingPrompt.player, waiting: true, required: 0, selectedCount: 0, cancelable: false, options: [] };
  }
  return masked;
}

export function maskEventsForPlayer(events, viewerIndex) {
  return events.map((ev) => {
    if (ev.type === 'PENDING_SET' && ev.pending && ev.pending.player !== viewerIndex) {
      const mp = ev.pending.type === 'ROLL_DICE' ? maskDicePending(ev.pending, false) : ev.pending.type === 'CHOOSE_COIN' ? maskCoinPending(ev.pending, false) : { type: ev.pending.type, player: ev.pending.player, waiting: true };
      return { type: ev.type, pending: mp };
    }
    if (ev.player === viewerIndex) return { ...ev };
    if (ev.type === 'CARD_DRAWN') {
      return { type: ev.type, player: ev.player, reason: ev.reason, handCount: ev.handCount, deckCount: ev.deckCount };
    }
    if (ev.type === 'INITIAL_HAND_DRAWN') return { type: ev.type, player: ev.player, count: ev.count };
    if (ev.type === 'CARD_SET') return { type: ev.type, player: ev.player, zone: ev.zone, slot: ev.slot };
    if (ev.type === 'MONSTER_SUMMONED' && ev.position === 'SET') {
      return { type: ev.type, player: ev.player, slot: ev.slot, method: ev.method, from: ev.from, position: 'SET', faceUp: false };
    }
    return { ...ev };
  });
}
