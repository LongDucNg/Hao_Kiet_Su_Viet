// Xử lý chọn thế chiến đấu (SELECT_POSITION), điều kiện hồi sinh hợp lệ (properlySummoned) & hiệu ứng gắn Trang bị

import { getCardDef } from '../data/cards.js';
import { PLAYER_COUNT, destroyAttachedEquips, findFieldCard } from './state.js';

export function isMonsterRevivable(card, cardDef) {
  if (!card || !cardDef || cardDef.kind !== 'monster') return false;
  if (cardDef.noReviveFromGraveOrBanish || cardDef.divine) return false;
  const subs = cardDef.sub || [];
  if ((subs.includes('fusion') || subs.includes('ritual') || cardDef.specialSummonOnly) && !card.properlySummoned) {
    return false;
  }
  return true;
}

export function findGraveCardWithOwner(state, uid) {
  if (!state || !uid) return null;
  for (let p = 0; p < PLAYER_COUNT; p++) {
    const idx = state.players[p].grave.findIndex((c) => c.uid === uid);
    if (idx !== -1) return { ownerIndex: p, index: idx, card: state.players[p].grave[idx] };
  }
  return null;
}

export function applyOnEquipHooks(state, equipCard, targetMonster, events) {
  if (!equipCard || !targetMonster) return;
  if (equipCard.id === 'thuan_thien_kiem' && targetMonster.id === 'binh_ngo_kiem_thanh') {
    const tag = 'binh_ngo_kiem_thanh_sword';
    if (!targetMonster.modifiers.some((m) => m.sourceCardId === tag)) {
      targetMonster.modifiers.push({
        atk: 200, def: 0, duration: 'permanent',
        sourceUid: targetMonster.uid, sourceCardId: tag, sourceKind: 'monster'
      });
      events.push({ type: 'STAT_MODIFIED', player: targetMonster.owner, cardUid: targetMonster.uid, cardId: targetMonster.id, atk: 200, def: 0 });
    }
  }
}

export function getSelectPositionLegalActions(state, playerIndex) {
  const p = state.pending;
  if (!p || p.type !== 'SELECT_POSITION' || p.player !== playerIndex) return [];
  return (p.choices || []).map((position) => ({ type: 'SELECT_POSITION', player: playerIndex, position }));
}

export function executeSpecialSummonOp(state, selfIdx, op, targetUid, events, specialSummonCardFn, matchesNormalizedFilterFn, startFusionFn, startRitualFn, startMiracleFn = null) {
  if (op.mode === 'fusion') { startFusionFn(state, selfIdx, events); return; }
  if (op.mode === 'miracleFusion') { startMiracleFn?.(state, selfIdx, op.archetype, events); return; }
  if (op.mode === 'ritual') { startRitualFn(state, selfIdx, op.monsterIds || op.monsterId, events); return; }
  if (op.from === 'grave' && targetUid) {
    const found = findGraveCardWithOwner(state, targetUid);
    if (!found || !state.players[selfIdx].monsters.some((m) => m === null) || !isMonsterRevivable(found.card, getCardDef(found.card.id))) return;
    if (Array.isArray(op.choosePositions) && op.choosePositions.length > 1) {
      state.pending = { type: 'SELECT_POSITION', player: selfIdx, mode: 'revive', cardUid: found.card.uid, cardId: found.card.id, choices: op.choosePositions.slice(), cannotAttackForever: Boolean(op.cannotAttackForever) };
      events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
      return;
    }
    const [card] = state.players[found.ownerIndex].grave.splice(found.index, 1);
    card.usedAsFusionMaterial = false;
    if (specialSummonCardFn(state, selfIdx, card, 'grave', op.position || 'ATK', events)) {
      if (op.cannotAttackForever) card.cannotAttackForever = true;
      state.pendingSpecialSummon = { player: selfIdx, cardUid: card.uid, cardId: card.id, method: 'SPECIAL' };
    } else state.players[found.ownerIndex].grave.splice(found.index, 0, card);
  } else if (op.from === 'hand') {
    const matches = state.players[selfIdx].hand.filter((c) => matchesNormalizedFilterFn(getCardDef(c.id), op.filter));
    if (state.players[selfIdx].monsters.some((m) => m === null) && matches.length > 0) {
      state.pending = { type: 'SELECT_HAND_SUMMON', player: selfIdx, cardUids: matches.map((c) => c.uid), optional: Boolean(op.optional), position: op.position || 'ATK', choosePositions: op.choosePositions || null, remaining: op.count || 1, filter: op.filter || null };
      events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
    }
  }
}

export function executeChangePositionOp(state, selfIdx, link, op, targetUid, events) {
  const uid = op.scope === 'attacker' ? link.context?.attackerUid : targetUid;
  const loc = uid ? findFieldCard(state, uid) : null;
  if (!loc || loc.zone !== 'monsters' || !loc.card.faceUp) return;
  let forcedTo = op.to;
  if (Array.isArray(op.choosePositions) && op.choosePositions.length > 0) {
    const choices = op.choosePositions.filter((pos) => pos !== 'SET' || !loc.card.isToken);
    if (choices.length > 1) {
      state.pending = { type: 'SELECT_POSITION', player: selfIdx, mode: 'changePosition', cardUid: loc.card.uid, cardId: loc.card.id, choices };
      events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
      return;
    }
    if (choices.length === 1) forcedTo = choices[0];
  }
  const prev = loc.card.position;
  if (forcedTo === 'SET' && !loc.card.isToken) {
    const equips = Array.isArray(loc.card.equips) ? loc.card.equips.slice() : [];
    loc.card.faceUp = false; loc.card.position = 'DEF'; loc.card.setTurn = state.turn; loc.card.equips = []; loc.card.modifiers = [];
    events.push({ type: 'POSITION_CHANGED', player: loc.playerIndex, slot: loc.slot, cardUid: loc.card.uid, cardId: loc.card.id, from: prev, to: 'SET' });
    destroyAttachedEquips(state, equips, events);
    return;
  }
  const next = forcedTo === 'DEF' ? 'DEF' : forcedTo === 'ATK' ? 'ATK' : (prev === 'ATK' ? 'DEF' : 'ATK');
  if (next !== prev) {
    loc.card.position = next;
    events.push({ type: 'POSITION_CHANGED', player: loc.playerIndex, slot: loc.slot, cardUid: loc.card.uid, cardId: loc.card.id, from: prev, to: next });
  }
}

export function applyPositionChoice(state, action, events, specialSummonCardFn, matchesCardFilterFn) {
  const p = state.pending;
  const pos = action.position;
  state.pending = null;
  if (!p || p.type !== 'SELECT_POSITION') return;

  if (p.mode === 'revive') {
    const found = findGraveCardWithOwner(state, p.cardUid);
    if (!found || !isMonsterRevivable(found.card, getCardDef(found.card.id))) return;
    const ownerGrave = state.players[found.ownerIndex].grave;
    const [card] = ownerGrave.splice(found.index, 1);
    card.usedAsFusionMaterial = false;
    if (specialSummonCardFn(state, action.player, card, 'grave', pos, events)) {
      if (p.cannotAttackForever) card.cannotAttackForever = true;
      state.pendingSpecialSummon = { player: action.player, cardUid: card.uid, cardId: card.id, method: 'SPECIAL' };
    } else {
      ownerGrave.splice(found.index, 0, card);
    }
    return;
  }

  if (p.mode === 'handSummon') {
    const pl = state.players[action.player];
    const hIdx = pl.hand.findIndex((c) => c.uid === p.cardUid);
    if (hIdx !== -1) {
      const [card] = pl.hand.splice(hIdx, 1);
      if (specialSummonCardFn(state, action.player, card, 'hand', pos, events)) {
        state.pendingSpecialSummon = { player: action.player, cardUid: card.uid, cardId: card.id, method: 'SPECIAL' };
      } else {
        pl.hand.splice(hIdx, 0, card);
      }
    }
    if ((p.remaining || 0) > 0 && pl.monsters.some((m) => m === null)) {
      const nextMatches = pl.hand.filter((c) => matchesCardFilterFn(getCardDef(c.id), p.filter));
      if (nextMatches.length > 0) {
        state.pending = {
          type: 'SELECT_HAND_SUMMON', player: action.player, cardUids: nextMatches.map((c) => c.uid),
          optional: true, position: pos, choosePositions: p.choices || null, remaining: p.remaining, filter: p.filter || null
        };
        events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
      }
    }
    return;
  }

  if (p.mode === 'changePosition') {
    const loc = findFieldCard(state, p.cardUid);
    if (!loc || loc.zone !== 'monsters' || !loc.card.faceUp) return;
    const prev = loc.card.position;
    if (pos === 'SET' && !loc.card.isToken) {
      const equips = Array.isArray(loc.card.equips) ? loc.card.equips.slice() : [];
      loc.card.faceUp = false; loc.card.position = 'DEF'; loc.card.setTurn = state.turn;
      loc.card.equips = []; loc.card.modifiers = [];
      events.push({ type: 'POSITION_CHANGED', player: loc.playerIndex, slot: loc.slot, cardUid: loc.card.uid, cardId: loc.card.id, from: prev, to: 'SET' });
      destroyAttachedEquips(state, equips, events);
      return;
    }
    const next = pos === 'DEF' ? 'DEF' : 'ATK';
    if (next !== prev) {
      loc.card.position = next;
      events.push({ type: 'POSITION_CHANGED', player: loc.playerIndex, slot: loc.slot, cardUid: loc.card.uid, cardId: loc.card.id, from: prev, to: next });
    }
  }
}
