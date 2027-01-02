// Quản lý đặt/kích hoạt Phép & Bẫy, cửa sổ đáp chuỗi (Chain), multi-target và giải quyết LIFO

import { getCardDef } from '../data/cards.js';
import { checkVictoryByLP, findFieldCard, sendMonsterToGrave, sendSpellOrFieldToGrave } from './state.js';
import { canPayCost, completeDeckSearch, executeEffectOp, getEffectiveStats, getValidTargets, matchesCardFilter, specialSummonCard } from './effects.js';
import { getOptTag, normalizeEffect } from './effect_schema.js';
import { collectEventTriggers, getCardBaseSpeed, getChainResponseActions, getSpellTrapLegalActions, isPermanentSpellTrap } from './triggers.js';
import { isTrapLocked, triggerCoffinSellers } from './board_hooks.js';
import { applyPositionChoice } from './position_pending.js';
import { openPostSearchNonPieceDiscardIfNeeded } from './exodia_rules.js';
import { consumeSoulExchangeUid, tryNegateByBigShieldGardna } from './card_mechanics.js';
import { isMonsterEffectNegated } from './hac_long_rules.js';
import { resolveHacLongSearchPending } from './hac_long_ops.js';

export { getSpellTrapLegalActions, isPermanentSpellTrap };

const getActivationEffect = (def, idx) => ((!def || idx === -1) ? null : normalizeEffect((def.effects || [])[idx] || null, def));
const getTargetSpecs = (eff) => (Array.isArray(eff?.targets) ? eff.targets : []);
const SUMMON_EVENTS = new Set(['normalSummon', 'tributeSummon', 'flip', 'fusionSummon', 'ritualSummon', 'specialSummon']);

function placeOrFlipSpellTrap(state, playerIndex, activation, events) {
  const player = state.players[playerIndex], isField = (getCardDef(activation.cardId).sub || []).includes('field');
  if (activation.zone === 'hand') {
    const [card] = player.hand.splice(player.hand.findIndex((c) => c.uid === activation.cardUid), 1);
    card.faceUp = true; card.setTurn = null;
    if (isField) {
      if (player.field) sendSpellOrFieldToGrave(state, playerIndex, 'field', 0, events, 'REPLACED');
      player.field = card; activation.zone = 'field'; activation.slot = 0;
    } else {
      const slot = player.spells.findIndex((s) => s === null);
      player.spells[slot] = card; activation.zone = 'spells'; activation.slot = slot;
    }
    events.push({ type: 'CARD_ACTIVATED', player: playerIndex, cardUid: card.uid, cardId: card.id, zone: activation.zone, slot: activation.slot });
    return card;
  }
  const loc = findFieldCard(state, activation.cardUid);
  if (loc && !loc.card.faceUp) { loc.card.faceUp = true; events.push({ type: 'CARD_ACTIVATED', player: playerIndex, cardUid: loc.card.uid, cardId: loc.card.id, zone: loc.zone, slot: loc.slot }); }
  return loc?.card || null;
}

function payActivationCosts(state, playerIndex, effect, activation, discardUids, tributeUids, events, fieldGraveUids = []) {
  const player = state.players[playerIndex];
  if (effect?.cost?.lp) {
    const before = player.lp; player.lp = Math.max(0, before - effect.cost.lp);
    events.push({ type: 'LP_CHANGED', player: playerIndex, delta: -effect.cost.lp, before, lp: player.lp, reason: 'COST' }); checkVictoryByLP(state, events);
  }
  for (const uid of [...(discardUids || []), ...(effect?.cost?.discardSelf ? [activation.cardUid] : [])]) {
    const idx = player.hand.findIndex((c) => c.uid === uid); if (idx === -1) continue;
    const [card] = player.hand.splice(idx, 1); player.grave.push(card);
    events.push({ type: 'CARD_DISCARDED', player: playerIndex, cardUid: card.uid, cardId: card.id, reason: 'COST' });
    if (getCardDef(card.id)?.kind === 'monster') triggerCoffinSellers(state, card.owner, events, checkVictoryByLP);
  }
  for (const uid of [...(tributeUids || []), ...(effect?.cost?.tributeSelf ? [activation.cardUid] : [])]) {
    const loc = findFieldCard(state, uid);
    if (loc?.zone === 'monsters') { sendMonsterToGrave(state, loc.playerIndex, loc.slot, events, 'TRIBUTE'); consumeSoulExchangeUid(state, uid); }
  }
  for (const uid of fieldGraveUids || []) {
    const loc = findFieldCard(state, uid);
    if (loc?.zone === 'monsters') sendMonsterToGrave(state, loc.playerIndex, loc.slot, events, 'COST');
    else if (loc) sendSpellOrFieldToGrave(state, loc.playerIndex, loc.zone, loc.slot, events, 'COST');
  }
}
export function offerChainResponse(state, activator, lastSpeed, context, events) {
  if (state.winner !== null) return;
  const minSpeed = Math.max(2, lastSpeed);
  for (const [p, passedCount] of [[1 - activator, 0], [activator, 1]]) {
    if (getChainResponseActions(state, p, minSpeed, context).length > 0) { state.pending = { type: 'CHAIN_RESPONSE', player: p, activator, passedCount, minSpeed, context }; events.push({ type: 'PENDING_SET', pending: { ...state.pending } }); return; }
  }
  if (state.chain.length > 0) startChainResolution(state, events);
}
function addLinkOnly(state, activation, targets, events) {
  const def = getCardDef(activation.cardId), effect = getActivationEffect(def, activation.effectIndex), speed = getCardBaseSpeed(def, effect);
  if (effect?.oncePerTurn) state.usedEffectsThisTurn.push(`${activation.player}:${activation.cardId}:${getOptTag(effect)}`);
  const linkNumber = state.chain.length + 1;
  const link = { linkNumber, player: activation.player, cardUid: activation.cardUid, cardId: activation.cardId, zone: activation.zone, slot: activation.slot, effectIndex: activation.effectIndex, speed, targets: targets || [], context: activation.context || {}, negateLinkNumber: effect?.on === 'chainRespond' ? state.chain.length : null, requiresFaceUpOnField: isPermanentSpellTrap(def), negated: false };
  state.chain.push(link);
  events.push({ type: 'CHAIN_LINK_ADDED', linkNumber, player: link.player, cardUid: link.cardUid, cardId: link.cardId, speed, targets: link.targets });
  return link;
}

function advanceTargetSelection(state, activation, specs, specIdx, selectedUids, batch, events) {
  const effect = getActivationEffect(getCardDef(activation.cardId), activation.effectIndex);
  const isRevive = (effect?.do || []).some((op) => (op.op === 'specialSummon' && op.from === 'grave') || op.op === 'stealGraveMonster');
  for (let i = specIdx; i < specs.length; i++) {
    const valid = getValidTargets(state, activation.player, specs[i], activation.cardUid, isRevive).map((t) => t.uid), count = specs[i].count || 1;
    if (valid.length >= count) {
      state.pending = { type: 'SELECT_TARGET', player: activation.player, activation, specs, specIdx: i, validTargetUids: valid, count, currentSpecSelected: [], selectedUids, batch };
      events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
      return;
    }
  }
  const link = addLinkOnly(state, activation, selectedUids, events);
  if (batch) resumeTriggerBatch(state, batch, events);
  else offerChainResponse(state, link.player, link.speed, activation.context || {}, events);
}

function continueActivationAfterCost(state, activation, discardUids, events, batch = null, tributeUids = [], fieldGraveUids = []) {
  const def = getCardDef(activation.cardId), effect = getActivationEffect(def, activation.effectIndex);
  if (def.kind === 'spell' || def.kind === 'trap') placeOrFlipSpellTrap(state, activation.player, activation, events);
  payActivationCosts(state, activation.player, effect, activation, discardUids, tributeUids, events, fieldGraveUids);
  if (state.winner !== null) return;
  advanceTargetSelection(state, activation, getTargetSpecs(effect), 0, [], batch, events);
}

function resumeTriggerBatch(state, batch, events) {
  while (batch.mandatory.length > 0) {
    const trig = batch.mandatory.shift(), specs = getTargetSpecs(getActivationEffect(getCardDef(trig.cardId), trig.effectIndex));
    if (specs.length > 0) { advanceTargetSelection(state, { ...trig, context: trig.context || {} }, specs, 0, [], batch, events); return; }
    addLinkOnly(state, trig, [], events);
  }
  if (batch.optional.length > 0) {
    const next = batch.optional.shift();
    state.pending = { type: 'CONFIRM_TRIGGER', player: next.player, trigger: next, batch, responseContext: batch.responseContext };
    events.push({ type: 'PENDING_SET', pending: { ...state.pending } }); return;
  }
  offerChainResponse(state, batch.actorPlayer, state.chain.length > 0 ? state.chain[state.chain.length - 1].speed : 1, batch.responseContext, events);
}

export function startChainResolution(state, events) {
  if (state.chain.length === 0) return;
  state.resolvingChain = state.chain.slice(); state.resolvingIndex = state.resolvingChain.length - 1; state.resolvingOpIndex = 0; state.chain = [];
  events.push({ type: 'CHAIN_RESOLVING', length: state.resolvingChain.length });
  continueChainResolution(state, events);
}

function flushPostChainTriggers(state, events) {
  if (state.winner !== null) return;
  const postTriggers = [];
  let respActor = state.active, respCtx = {}, openEmpty = false;
  if (state.pendingSpecialSummon) {
    const ss = state.pendingSpecialSummon;
    state.pendingSpecialSummon = null;
    const loc = findFieldCard(state, ss.cardUid);
    if (loc) {
      const evName = ss.method === 'FUSION' ? 'fusionSummon' : ss.method === 'RITUAL' ? 'ritualSummon' : 'specialSummon';
      respActor = ss.player; openEmpty = true;
      respCtx = { event: 'SUMMON', summonKind: 'special', summonPlayer: ss.player, summonedUid: ss.cardUid, summonedAtk: loc.card.faceUp ? getEffectiveStats(state, loc.card).atk : -1, sourceUid: ss.cardUid };
      postTriggers.push(...collectEventTriggers(state, evName, respCtx), ...collectEventTriggers(state, 'oppSummon', respCtx));
    }
  }
  if (state.pendingDestroyedCards?.length > 0) {
    postTriggers.push(...collectEventTriggers(state, 'destroyed', { destroyedCards: state.pendingDestroyedCards.splice(0) }));
  }
  if (state.pendingTributedCards?.length > 0) postTriggers.push(...collectEventTriggers(state, 'tributed', { tributedCards: state.pendingTributedCards.splice(0) }));
  if (state.pendingFieldToGraveTriggers?.length > 0) postTriggers.push(...collectEventTriggers(state, 'fieldToGrave', { fieldToGraveCards: state.pendingFieldToGraveTriggers.splice(0) }));
  if (state.pendingFlippedCards?.length > 0) for (const fc of state.pendingFlippedCards.splice(0)) postTriggers.push(...collectEventTriggers(state, 'flip', { sourceUid: fc.cardUid }));
  if (postTriggers.length > 0 || openEmpty) openCombinedTriggersWindow(state, postTriggers, respActor, respCtx, events, openEmpty);
}

export function continueChainResolution(state, events) {
  while (state.resolvingChain && state.resolvingIndex >= 0 && !state.pending && state.winner === null) {
    const link = state.resolvingChain[state.resolvingIndex], linkDef = getCardDef(link.cardId), effect = getActivationEffect(linkDef, link.effectIndex);
    const monNeg = link.zone === 'monsters' && isMonsterEffectNegated(findFieldCard(state, link.cardUid)?.card);
    if (link.negated || monNeg || (linkDef?.kind === 'trap' && isTrapLocked(state)) || (state.resolvingOpIndex === 0 && tryNegateByBigShieldGardna(state, link, events, findFieldCard, false))) {
      if (!link.negated) events.push({ type: 'CHAIN_LINK_NEGATED', player: link.player, targetLinkNumber: link.linkNumber, cardId: link.cardId });
      state.resolvingIndex -= 1; state.resolvingOpIndex = 0; continue;
    }
    if (link.requiresFaceUpOnField) {
      const loc = findFieldCard(state, link.cardUid);
      if (!loc || !loc.card.faceUp) {
        events.push({ type: 'CHAIN_LINK_FIZZLED', linkNumber: link.linkNumber, cardId: link.cardId });
        state.resolvingIndex -= 1; state.resolvingOpIndex = 0; continue;
      }
    }
    const ops = effect?.do || [];
    while (state.resolvingOpIndex < ops.length && !state.pending && state.winner === null) executeEffectOp(state, link, ops[state.resolvingOpIndex++], events);
    if (state.pending || state.winner !== null) return;
    events.push({ type: 'CHAIN_LINK_RESOLVED', linkNumber: link.linkNumber, player: link.player, cardId: link.cardId });
    state.resolvingIndex -= 1; state.resolvingOpIndex = 0;
  }
  if (state.pending || !state.resolvingChain) return;
  for (const link of state.resolvingChain) {
    const def = getCardDef(link.cardId);
    if ((def?.kind === 'spell' || def?.kind === 'trap') && !isPermanentSpellTrap(def)) {
      const loc = findFieldCard(state, link.cardUid);
      if (loc && (loc.zone === 'spells' || loc.zone === 'field') && !(loc.card.swordsTurnsLeft > 0) && !loc.card.equipTargetUid) sendSpellOrFieldToGrave(state, loc.playerIndex, loc.zone, loc.slot, events, 'RESOLVED');
    }
  }
  state.resolvingChain = null; state.resolvingIndex = -1; state.resolvingOpIndex = 0;
  events.push({ type: 'CHAIN_RESOLVED' });
  flushPostChainTriggers(state, events);
}

export function openCombinedTriggersWindow(state, triggers, actorPlayer, responseContext, events, openWhenEmpty = false) {
  if (triggers.length === 0 && !openWhenEmpty) return;
  resumeTriggerBatch(state, { mandatory: triggers.filter((t) => t.mandatory), optional: triggers.filter((t) => !t.mandatory), actorPlayer, responseContext }, events);
}

export function openEventWindow(state, eventName, actorPlayer, responseContext, events) {
  const triggers = collectEventTriggers(state, eventName, responseContext);
  openCombinedTriggersWindow(state, triggers, actorPlayer, responseContext, events, SUMMON_EVENTS.has(eventName) || eventName === 'attackDeclared');
}

export function handleSetSpellTrap(state, action, events) {
  const player = state.players[action.player];
  const [card] = player.hand.splice(player.hand.findIndex((c) => c.uid === action.cardUid), 1);
  const isField = (getCardDef(card.id).sub || []).includes('field');
  card.faceUp = false; card.setTurn = state.turn;
  if (isField) {
    if (player.field) sendSpellOrFieldToGrave(state, action.player, 'field', 0, events, 'REPLACED');
    player.field = card; events.push({ type: 'CARD_SET', player: action.player, zone: 'field', slot: 0, cardUid: card.uid, cardId: card.id });
  } else {
    const slot = player.spells.findIndex((s) => s === null);
    player.spells[slot] = card; events.push({ type: 'CARD_SET', player: action.player, zone: 'spells', slot, cardUid: card.uid, cardId: card.id });
  }
}

export function handleChainAction(state, action, events) {
  const p = state.pending;
  const setPending = (next) => { state.pending = next; events.push({ type: 'PENDING_SET', pending: { ...next } }); };
  if (action.type === 'ACTIVATE_EFFECT') {
    const prev = p?.type === 'CHAIN_RESPONSE' ? p : null; state.pending = null;
    const pl = state.players[action.player];
    const card = action.zone === 'hand' ? pl.hand.find((c) => c.uid === action.cardUid) : action.zone === 'grave' ? pl.grave.find((c) => c.uid === action.cardUid) : findFieldCard(state, action.cardUid)?.card;
    const effect = getActivationEffect(getCardDef(card.id), action.effectIndex);
    const activation = { ...action, cardId: card.id, context: prev ? (prev.context || {}) : {} };
    if (effect?.cost?.discard && canPayCost(state, action.player, effect.cost, card)) {
      const dsOp = (effect.do || []).find((o) => o.op === 'specialSummonFromDeck' && o.includeHand);
      setPending({ type: 'SELECT_COST_DISCARD', player: action.player, activation, count: effect.cost.discard, discardFilter: effect.cost.discardFilter || null, requireRemainingHandMatch: dsOp?.filter || null, deckHasMatch: dsOp ? pl.deck.some((d) => matchesCardFilter(getCardDef(d.id), dsOp.filter)) : true, selectedUids: [], previousPending: prev }); return;
    }
    if (effect?.cost?.tributeMonsters && canPayCost(state, action.player, effect.cost, card)) { setPending({ type: 'SELECT_COST_TRIBUTE', player: action.player, activation, count: effect.cost.tributeMonsters, excludeUid: effect.cost.excludeSelf ? card.uid : null, maxAtk: effect.cost.maxAtk ?? null, selectedUids: [], previousPending: prev }); return; }
    if ((effect?.cost?.sendOtherFieldCardToGrave || effect?.cost?.sendEquippedToGrave || effect?.cost?.sendSelfEquipToGrave) && canPayCost(state, action.player, effect.cost, card)) {
      const cnt = effect.cost.sendOtherFieldCardToGrave || effect.cost.sendEquippedToGrave || effect.cost.sendSelfEquipToGrave;
      const filterMode = effect.cost.sendEquippedToGrave ? 'equippedToSelf' : effect.cost.sendSelfEquipToGrave ? 'anySelfEquip' : 'otherField';
      setPending({ type: 'SELECT_COST_FIELD_GRAVE', player: action.player, activation, count: cnt, excludeUid: card.uid, sourceUid: card.uid, filterMode, selectedUids: [], previousPending: prev }); return;
    }
    continueActivationAfterCost(state, activation, [], events);
  } else if (action.type === 'SELECT_COST_DISCARD') {
    const selected = [...p.selectedUids, action.cardUid];
    if (selected.length < p.count) { state.pending = { ...p, selectedUids: selected }; return; }
    state.pending = null; continueActivationAfterCost(state, p.activation, selected, events, p.batch || null);
  } else if (action.type === 'SELECT_COST_TRIBUTE') {
    const selected = [...p.selectedUids, action.targetUid];
    if (selected.length < p.count) { state.pending = { ...p, selectedUids: selected }; return; }
    state.pending = null; continueActivationAfterCost(state, p.activation, [], events, p.batch || null, selected);
  } else if (action.type === 'SELECT_COST_FIELD_GRAVE') {
    const selected = [...p.selectedUids, action.targetUid];
    if (selected.length < p.count) { state.pending = { ...p, selectedUids: selected }; return; }
    state.pending = null; continueActivationAfterCost(state, p.activation, [], events, p.batch || null, [], selected);
  } else if (action.type === 'SELECT_TARGET') {
    const specSel = [...(p.currentSpecSelected || []), action.targetUid], allSel = [...p.selectedUids, action.targetUid];
    if (specSel.length < p.count) { state.pending = { ...p, currentSpecSelected: specSel, selectedUids: allSel }; return; }
    state.pending = null; advanceTargetSelection(state, p.activation, p.specs || [], (p.specIdx ?? 0) + 1, allSel, p.batch || null, events);
  } else if (action.type === 'PASS_CHAIN') {
    state.pending = null; events.push({ type: 'CHAIN_PASSED', player: action.player });
    if (p.passedCount === 0 && getChainResponseActions(state, 1 - action.player, p.minSpeed, p.context).length > 0) { setPending({ ...p, player: 1 - action.player, passedCount: 1 }); return; }
    if (state.chain.length > 0) startChainResolution(state, events);
  } else if (action.type === 'ACCEPT_TRIGGER') {
    const trig = { ...p.trigger, context: p.trigger.context || {} }, trigEff = getActivationEffect(getCardDef(trig.cardId), trig.effectIndex);
    state.pending = null;
    if (trigEff?.cost?.discard) { setPending({ type: 'SELECT_COST_DISCARD', player: action.player, activation: trig, count: trigEff.cost.discard, selectedUids: [], batch: p.batch || null, previousPending: p }); return; }
    continueActivationAfterCost(state, trig, [], events, p.batch || null);
  } else if (action.type === 'DECLINE_TRIGGER') {
    state.pending = null;
    if (p.batch) resumeTriggerBatch(state, p.batch, events);
    else offerChainResponse(state, p.trigger.player, state.chain.length > 0 ? state.chain[state.chain.length - 1].speed : 1, p.responseContext || {}, events);
  } else if (action.type === 'SELECT_SEARCH') {
    const prevP = p, discNonPiece = Boolean(p.thenDiscardNonPiece); state.pending = null;
    const handled = resolveHacLongSearchPending(state, action.player, action.cardUid, prevP, events, {
      is2v2: false, selfSide: action.player, specialSummonCard, pushToGrave: (s, own, c) => s.players[own].grave.push(c),
      triggerCoffin: (s, own, evs) => triggerCoffinSellers(s, own, evs, checkVictoryByLP),
      applyOppBurn: (s, act, amt, evs) => { const opp = s.players[1 - act], b = opp.lp; opp.lp = Math.max(0, b - amt); evs.push({ type: 'LP_CHANGED', player: 1 - act, delta: -amt, before: b, lp: opp.lp, reason: 'EFFECT_DAMAGE' }); checkVictoryByLP(s, evs); }
    });
    if (!handled) completeDeckSearch(state, action.player, action.cardUid, events);
    if (!state.pending && (!discNonPiece || !openPostSearchNonPieceDiscardIfNeeded(state, action.player, events))) continueChainResolution(state, events);
  } else if (action.type === 'SELECT_EFFECT_DISCARD') {
    const pl = state.players[action.player], [card] = pl.hand.splice(pl.hand.findIndex((c) => c.uid === action.cardUid), 1);
    pl.grave.push(card); events.push({ type: 'CARD_DISCARDED', player: action.player, cardUid: card.uid, cardId: card.id, reason: 'EFFECT' });
    if (getCardDef(card.id)?.kind === 'monster') triggerCoffinSellers(state, card.owner, events, checkVictoryByLP);
    if (p.count > 1 && pl.hand.length > 0) { state.pending = { ...p, count: p.count - 1 }; return; }
    state.pending = null; continueChainResolution(state, events);
  } else if (action.type === 'SELECT_HAND_SUMMON') {
    const pos = p.position || 'ATK', rem = (p.remaining || 1) - 1, flt = p.filter || null, pl = state.players[action.player]; state.pending = null;
    const hIdx = pl.hand.findIndex((c) => c.uid === action.cardUid);
    if (Array.isArray(p.choosePositions) && p.choosePositions.length > 1 && hIdx !== -1) {
      setPending({ type: 'SELECT_POSITION', player: action.player, mode: 'handSummon', cardUid: action.cardUid, cardId: pl.hand[hIdx].id, choices: p.choosePositions.slice(), remaining: rem, filter: flt }); return;
    }
    const [card] = pl.hand.splice(hIdx, 1);
    if (specialSummonCard(state, action.player, card, 'hand', pos, events)) state.pendingSpecialSummon = { player: action.player, cardUid: card.uid, cardId: card.id, method: 'SPECIAL' };
    if (rem > 0 && pl.monsters.some((m) => m === null)) {
      const nextMatches = pl.hand.filter((c) => matchesCardFilter(getCardDef(c.id), flt));
      if (nextMatches.length > 0) { setPending({ type: 'SELECT_HAND_SUMMON', player: action.player, cardUids: nextMatches.map((c) => c.uid), optional: true, position: pos, remaining: rem, filter: flt }); return; }
    }
    continueChainResolution(state, events);
  } else if (action.type === 'SELECT_POSITION') {
    applyPositionChoice(state, action, events, specialSummonCard, matchesCardFilter);
    if (!state.pending) continueChainResolution(state, events);
  } else if (action.type === 'SKIP_PENDING') {
    state.pending = null; events.push({ type: 'PENDING_CLEARED', reason: 'SKIPPED', player: action.player }); continueChainResolution(state, events);
  }
}
