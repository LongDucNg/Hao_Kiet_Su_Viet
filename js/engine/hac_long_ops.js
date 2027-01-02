// Thực thi các phép toán hiệu ứng nhánh Hắc Long (1vs1 & 2vs2) — thuần Engine

import { getCardDef } from '../data/cards.js';
import { shuffleArray } from './rng.js';
import { matchesNormalizedFilter } from './effect_schema.js';
import { isCardImmuneToSource } from './card_mechanics.js';

export function pushFieldToGraveTriggerIfNeeded(state, card, reason) {
  if (!state || !card || card.isToken) return;
  if (getCardDef(card.id)?.hasFieldToGraveTrigger) {
    (state.pendingFieldToGraveTriggers ||= []).push({ cardUid: card.uid, cardId: card.id, owner: card.owner, reason });
  }
}

export function attachCardAsMonsterEquip(state, seat, card, targetMon, atkBonus, events, ctx) {
  const board = ctx.is2v2 ? state.teams[ctx.selfSide] : state.players[seat];
  const sSlot = board.spells.findIndex((s) => s === null);
  if (sSlot === -1 || !targetMon || !targetMon.faceUp) return false;
  Object.assign(card, {
    ...(ctx.is2v2 ? { controller: seat } : {}),
    faceUp: true, position: null, setTurn: null, equipTargetUid: targetMon.uid,
    isMonsterEquip: true, equipAtkBonus: atkBonus || 0, equips: [], modifiers: []
  });
  board.spells[sSlot] = card;
  if (!targetMon.equips.includes(card.uid)) targetMon.equips.push(card.uid);
  events.push({
    type: 'CARD_EQUIPPED', player: seat, ...(ctx.is2v2 ? { team: ctx.selfSide } : {}),
    equipUid: card.uid, equipId: card.id, targetUid: targetMon.uid, slot: sSlot
  });
  return true;
}

export function executeHacLongOp(state, link, op, events, ctx) {
  const act = link.player;
  const pl = state.players[act];
  const targetUid = link.targets?.[0] || null;

  switch (op.op) {
    case 'specialSummonFromDeck': {
      const board = ctx.is2v2 ? state.teams[ctx.selfSide] : pl;
      if (!board.monsters.some((m) => m === null)) return true;
      const cands = [];
      if (op.includeHand) {
        for (const h of pl.hand) {
          if (matchesNormalizedFilter(getCardDef(h.id), op.filter)) cands.push({ uid: h.uid, id: h.id, zone: 'hand' });
        }
      }
      for (const d of pl.deck) {
        if (matchesNormalizedFilter(getCardDef(d.id), op.filter)) cands.push({ uid: d.uid, id: d.id, zone: 'deck' });
      }
      if (cands.length === 0) return true;
      cands.sort((a, b) => a.zone.localeCompare(b.zone) || a.id.localeCompare(b.id));
      state.pending = {
        type: 'SELECT_SEARCH', player: act,
        searchMode: op.includeHand ? 'handOrDeckSummon' : 'deckSummon',
        cardUids: cands.map((c) => c.uid), candidates: cands,
        cannotAttackThisTurn: Boolean(op.cannotAttackThisTurn),
        equipSelfUid: op.equipSelfFromGraveAtk ? link.cardUid : null,
        equipSelfAtk: op.equipSelfFromGraveAtk || 0,
        sourceCardId: link.cardId
      };
      events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
      return true;
    }

    case 'sendHandOrDeckToGrave': {
      const cands = [];
      for (const h of pl.hand) {
        if (h.uid !== link.cardUid && matchesNormalizedFilter(getCardDef(h.id), op.filter)) {
          cands.push({ uid: h.uid, id: h.id, zone: 'hand' });
        }
      }
      for (const d of pl.deck) {
        if (matchesNormalizedFilter(getCardDef(d.id), op.filter)) {
          cands.push({ uid: d.uid, id: d.id, zone: 'deck' });
        }
      }
      if (cands.length === 0) return true;
      cands.sort((a, b) => a.zone.localeCompare(b.zone) || a.id.localeCompare(b.id));
      state.pending = {
        type: 'SELECT_SEARCH', player: act, searchMode: 'sendToGrave',
        cardUids: cands.map((c) => c.uid), candidates: cands,
        thenSearchFilter: op.thenSearchFilter || null,
        burnHalfOrigAtkCap: Number.isFinite(op.burnHalfOrigAtkCap) ? op.burnHalfOrigAtkCap : null,
        sourceCardId: link.cardId
      };
      events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
      return true;
    }

    case 'equipMonsterSelf': {
      const monLoc = targetUid ? ctx.findFieldCard(state, targetUid) : null;
      if (!monLoc || monLoc.zone !== 'monsters' || !monLoc.card.faceUp) return true;
      const board = ctx.is2v2 ? state.teams[ctx.selfSide] : pl;
      if (!board.spells.some((s) => s === null)) return true;

      let card = null;
      const hIdx = pl.hand.findIndex((c) => c.uid === link.cardUid);
      if (hIdx !== -1) {
        [card] = pl.hand.splice(hIdx, 1);
      } else {
        const fLoc = ctx.findFieldCard(state, link.cardUid);
        if (fLoc && fLoc.zone === 'monsters') {
          card = fLoc.card;
          const mBoard = ctx.is2v2 ? state.teams[fLoc.teamIndex] : state.players[fLoc.playerIndex];
          mBoard.monsters[fLoc.slot] = null;
        }
      }
      if (!card) return true;
      attachCardAsMonsterEquip(state, act, card, monLoc.card, op.atk || 0, events, ctx);
      return true;
    }

    case 'returnGraveToDeckAndRecoverSelf': {
      if (!targetUid) return true;
      const gIdx = pl.grave.findIndex((c) => c.uid === targetUid);
      const selfIdx = pl.grave.findIndex((c) => c.uid === link.cardUid);
      if (gIdx === -1 || selfIdx === -1 || gIdx === selfIdx) return true;
      const [retCard] = pl.grave.splice(gIdx, 1);
      const ownerPl = state.players[retCard.owner ?? act];
      ownerPl.deck.push(retCard);
      const sh = shuffleArray(ownerPl.deck, state.rngState);
      ownerPl.deck = sh.items; state.rngState = sh.rngState;
      events.push({ type: 'CARD_RETURNED_TO_DECK', player: act, cardUid: retCard.uid, cardId: retCard.id });

      const curSelfIdx = pl.grave.findIndex((c) => c.uid === link.cardUid);
      if (curSelfIdx !== -1) {
        const [selfCard] = pl.grave.splice(curSelfIdx, 1);
        pl.hand.push(selfCard);
        events.push({ type: 'CARD_SEARCHED', player: act, cardUid: selfCard.uid, cardId: selfCard.id, from: 'grave' });
      }
      return true;
    }

    case 'negateMonsterEffects': {
      if (!targetUid) return true;
      const loc = ctx.findFieldCard(state, targetUid);
      if (!loc || loc.zone !== 'monsters' || !loc.card.faceUp) return true;
      if (isCardImmuneToSource(loc.card, getCardDef(loc.card.id), getCardDef(link.cardId))) return true;
      loc.card.effectsNegatedUntilEndOfTurn = true;
      events.push({
        type: 'MONSTER_EFFECT_NEGATED', player: act, cardUid: loc.card.uid, cardId: loc.card.id,
        byCardId: link.cardId
      });
      return true;
    }

    default:
      return false;
  }
}

export function resolveHacLongSearchPending(state, seat, cardUid, pending, events, ctx) {
  const mode = pending?.searchMode;
  if (!mode || mode === 'hand') return false;
  const pl = state.players[seat];

  if (mode === 'deckSummon' || mode === 'handOrDeckSummon') {
    let card = null, from = 'deck';
    const dIdx = pl.deck.findIndex((c) => c.uid === cardUid);
    if (dIdx !== -1) {
      [card] = pl.deck.splice(dIdx, 1);
      const sh = shuffleArray(pl.deck, state.rngState);
      pl.deck = sh.items; state.rngState = sh.rngState;
      from = 'deck';
    } else if (mode === 'handOrDeckSummon') {
      const hIdx = pl.hand.findIndex((c) => c.uid === cardUid);
      if (hIdx !== -1) { [card] = pl.hand.splice(hIdx, 1); from = 'hand'; }
    }
    if (card) {
      if (ctx.specialSummonCard(state, seat, card, from, 'ATK', events)) {
        if (pending.cannotAttackThisTurn) card.cannotAttackThisTurn = true;
        state.pendingSpecialSummon = { player: seat, cardUid: card.uid, cardId: card.id, method: 'SPECIAL' };
        if (pending.equipSelfUid && pending.equipSelfAtk > 0) {
          const gIdx = pl.grave.findIndex((g) => g.uid === pending.equipSelfUid);
          if (gIdx !== -1) {
            const [eqCard] = pl.grave.splice(gIdx, 1);
            if (!attachCardAsMonsterEquip(state, seat, eqCard, card, pending.equipSelfAtk, events, ctx)) {
              pl.grave.splice(gIdx, 0, eqCard);
            }
          }
        }
      } else {
        (from === 'hand' ? pl.hand : pl.deck).push(card);
      }
    }
    return true;
  }

  if (mode === 'sendToGrave') {
    let card = null, fromZone = 'deck';
    const hIdx = pl.hand.findIndex((c) => c.uid === cardUid);
    if (hIdx !== -1) {
      [card] = pl.hand.splice(hIdx, 1); fromZone = 'hand';
    } else {
      const dIdx = pl.deck.findIndex((c) => c.uid === cardUid);
      if (dIdx !== -1) {
        [card] = pl.deck.splice(dIdx, 1);
        const sh = shuffleArray(pl.deck, state.rngState);
        pl.deck = sh.items; state.rngState = sh.rngState;
        fromZone = 'deck';
      }
    }
    if (!card) return true;
    ctx.pushToGrave(state, card.owner ?? seat, card);
    events.push({ type: 'CARD_SENT_TO_GRAVE', player: seat, owner: card.owner ?? seat, zone: fromZone, cardUid: card.uid, cardId: card.id, reason: 'EFFECT' });
    if (getCardDef(card.id)?.kind === 'monster') ctx.triggerCoffin?.(state, card.owner ?? seat, events);
    if (state.winner !== null) return true;

    if (pending.thenSearchFilter) {
      const matches = pl.deck.filter((c) => matchesNormalizedFilter(getCardDef(c.id), pending.thenSearchFilter));
      if (matches.length > 0) {
        const cands = matches.map((c) => ({ uid: c.uid, id: c.id })).sort((a, b) => a.id.localeCompare(b.id));
        state.pending = { type: 'SELECT_SEARCH', player: seat, searchMode: 'hand', cardUids: cands.map((c) => c.uid), candidates: cands, sourceCardId: pending.sourceCardId };
        events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
      }
    }

    if (Number.isFinite(pending.burnHalfOrigAtkCap)) {
      const origAtk = getCardDef(card.id)?.atk || 0;
      const dmg = Math.min(pending.burnHalfOrigAtkCap, Math.floor(origAtk / 2));
      if (dmg > 0) ctx.applyOppBurn(state, seat, dmg, events);
    }
    return true;
  }

  return false;
}
