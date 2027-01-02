// Chuỗi Chain 2vs2 (LIFO, Fizzle bài liên tục, Trigger batch & xử lý Pending) — đồng bộ đầy đủ 185 lá

import { getCardDef } from '../data/cards.js';
import { getOptTag, matchesNormalizedFilter, normalizeCardEffects, normalizeEffect } from './effect_schema.js';
import { openPostSearchNonPieceDiscardIfNeeded } from './exodia_rules.js';
import { destroyTagAttachedEquips, findTagFieldCard, getAliveTeamSeats, oppTeamOf, partnerOf, pushTagGrave, sendTagMonsterToGrave, sendTagSpellOrFieldToGrave, teamOf } from './tag_state.js';
import { isTagTrapLocked, triggerTagCoffinSellers } from './tag_hooks.js';
import { applyTagDamage, completeTagDeckSearch, getTagEffectiveStats, getTagValidTargets, inspectTagSetCardUsability, specialSummonTagCard } from './tag_effects.js';
import { canTagActivateEffect, collectTagEventTriggers, getTagRitualTributeCandidates, handleTagRitualTribute } from './tag_special.js';
import { executeTagEffectOp } from './tag_ops.js';
import { advanceTagTurn as runAdvanceTagTurn, finishTagContinuation as runFinishCont, resolveTagBattleDamage } from './tag_battle.js';
import { consumeSoulExchangeUid, tryNegateByBigShieldGardna } from './card_mechanics.js';
import { createTagCostPendingIfNeeded, finishTagMiracleMaterials, getTagFusionMaterialsForPending, getTagMiracleMaterialsForPending, payTagFieldGraveCost, resolveTagHacLongSearch } from './tag_summon_ext.js';
import { getExtraActivationActions, isBattleSealBlocking, isMonsterEffectNegated } from './hac_long_rules.js';

const isPermST = (def) => Boolean(def && (def.kind === 'spell' || def.kind === 'trap') && ((def.sub || []).includes('field') || (def.sub || []).includes('equip') || (def.sub || []).includes('continuous')));
const getEff = (def, idx) => ((!def || idx < 0) ? null : normalizeEffect((def.effects || [])[idx] || null, def));

export const advanceTagTurn = (state, events) => runAdvanceTagTurn(state, events, openTagCombinedTriggersWindow);
export const finishTagContinuation = (state, events) => runFinishCont(state, events, openTagCombinedTriggersWindow);

export function getTagChainResponseActions(state, seat, minSpeed, context = {}) {
  const pl = state.players[seat];
  if (!pl || pl.eliminated || isBattleSealBlocking(state, seat, true)) return [];
  const myT = teamOf(seat), board = state.teams[myT], out = [];
  const isDmg = state.battleStep === 'DAMAGE';
  for (let slot = 0; slot < board.spells.length; slot++) {
    const s = board.spells[slot]; if (!s || s.faceUp) continue;
    const chk = inspectTagSetCardUsability(state, seat, s, { ...context, inChain: true });
    if (chk.usable && chk.speed >= minSpeed && (!isDmg || chk.speed >= 3 || getEff(getCardDef(s.id), chk.effectIndex)?.damageStepOk)) {
      out.push({ type: 'ACTIVATE_EFFECT', player: seat, cardUid: s.uid, zone: 'spells', slot, effectIndex: chk.effectIndex });
    }
  }
  for (let slot = 0; slot < board.monsters.length; slot++) {
    const m = board.monsters[slot]; if (!m || !m.faceUp || (m.controller ?? m.owner) !== seat) continue;
    normalizeCardEffects(getCardDef(m.id)).forEach((eff, idx) => {
      const mMatch = eff.on === 'quick' || (eff.on === 'chainRespond' && state.chain.length > 0);
      if (mMatch && eff.speed >= minSpeed && (!isDmg || eff.damageStepOk) && canTagActivateEffect(state, seat, m, 'monsters', eff, context)) {
        out.push({ type: 'ACTIVATE_EFFECT', player: seat, cardUid: m.uid, zone: 'monsters', slot, effectIndex: idx });
      }
    });
  }
  pl.hand.forEach((c, slot) => {
    const def = getCardDef(c.id); if (!def || def.cannotPlayManually) return;
    if (def.kind === 'spell' && (def.sub || []).includes('quick') && state.active === seat) {
      normalizeCardEffects(def).forEach((eff, idx) => {
        if (eff.on === 'activate' && eff.speed >= minSpeed && (!isDmg || eff.damageStepOk) && canTagActivateEffect(state, seat, c, 'hand', eff, context)) out.push({ type: 'ACTIVATE_EFFECT', player: seat, cardUid: c.uid, zone: 'hand', slot, effectIndex: idx });
      });
    } else if (def.kind === 'monster') {
      normalizeCardEffects(def).forEach((eff, idx) => {
        if (eff.zone !== 'hand' || eff.speed < minSpeed || (isDmg && !eff.damageStepOk)) return;
        const match = eff.on === 'quick' || (eff.on === 'oppAttackDeclared' && context.event === 'ATTACK' && teamOf(context.attackerPlayer ?? -1) !== myT);
        if (match && canTagActivateEffect(state, seat, c, 'hand', eff, context)) out.push({ type: 'ACTIVATE_EFFECT', player: seat, cardUid: c.uid, zone: 'hand', slot, effectIndex: idx });
      });
    }
  });
  out.push(...getExtraActivationActions(state, seat, true, { canActivateFn: canTagActivateEffect, trapLocked: isTagTrapLocked(state), inMain: false, inBattle: false, isChain: true, minSpeed, context }));
  return out;
}

const canSeatRespond = (state, seat, minSpeed, context) =>
  state.chainToggle?.[seat] !== false && getTagChainResponseActions(state, seat, minSpeed, context).length > 0;

export function offerTagChainResponse(state, activator, lastSpeed, context, events) {
  if (state.winner !== null) return;
  const minSpeed = Math.max(2, lastSpeed);
  for (const [respTeam, passedCount] of [[oppTeamOf(activator), 0], [teamOf(activator), 1]]) {
    if (getAliveTeamSeats(state, respTeam).some((s) => canSeatRespond(state, s, minSpeed, context))) {
      state.pending = { type: 'CHAIN_RESPONSE', respondingTeam: respTeam, activator, passedCount, minSpeed, context, teamLinkAdded: false };
      events.push({ type: 'PENDING_SET', pending: { ...state.pending } }); return;
    }
  }
  if (state.chain.length > 0) resolveTagChain(state, events); else finishTagContinuation(state, events);
}

function addTagLinkOnly(state, activation, targets, events) {
  const def = getCardDef(activation.cardId), eff = getEff(def, activation.effectIndex);
  const speed = eff?.speed || (def?.kind === 'trap' ? ((def.sub || []).includes('counter') ? 3 : 2) : 1);
  if (eff?.oncePerTurn) state.usedEffectsThisTurn.push(`${activation.player}:${activation.cardId}:${getOptTag(eff)}`);
  const link = { linkNumber: state.chain.length + 1, ...activation, speed, targets: targets || [], negateLinkNumber: eff?.on === 'chainRespond' ? state.chain.length : null, requiresFaceUpOnField: isPermST(def), negated: false };
  state.chain.push(link); events.push({ type: 'CHAIN_LINK_ADDED', linkNumber: link.linkNumber, player: link.player, cardUid: link.cardUid, cardId: link.cardId, speed, targets: link.targets });
  return link;
}

function advanceTagTargets(state, activation, specs, specIdx, selectedUids, batch, events) {
  const eff = getEff(getCardDef(activation.cardId), activation.effectIndex);
  const isRevive = (eff?.do || []).some((op) => (op.op === 'specialSummon' && op.from === 'grave') || op.op === 'stealGraveMonster');
  for (let i = specIdx; i < specs.length; i++) {
    const valid = getTagValidTargets(state, activation.player, specs[i], activation.cardUid, isRevive).map((t) => t.uid), count = specs[i].count || 1;
    if (valid.length >= count) { state.pending = { type: 'SELECT_TARGET', player: activation.player, activation, specs, specIdx: i, validTargetUids: valid, count, currentSpecSelected: [], selectedUids, batch }; events.push({ type: 'PENDING_SET', pending: { ...state.pending } }); return; }
  }
  const link = addTagLinkOnly(state, activation, selectedUids, events);
  if (batch) resumeTagTriggerBatch(state, batch, events); else offerTagChainResponse(state, link.player, link.speed, activation.context || {}, events);
}

function continueTagActivation(state, activation, discardUids, tributeUids, events, batch = null, fieldGraveUids = []) {
  const seat = activation.player, myT = teamOf(seat), pl = state.players[seat], board = state.teams[myT];
  const def = getCardDef(activation.cardId), eff = getEff(def, activation.effectIndex);
  if (def.kind === 'spell' || def.kind === 'trap') {
    if (activation.zone === 'hand') {
      const [card] = pl.hand.splice(pl.hand.findIndex((c) => c.uid === activation.cardUid), 1);
      card.controller = seat; card.faceUp = true; card.setTurn = null;
      if ((def.sub || []).includes('field')) { if (board.field) sendTagSpellOrFieldToGrave(state, myT, 'field', 0, events, 'REPLACED'); board.field = card; activation.zone = 'field'; activation.slot = 0; }
      else { const sl = board.spells.findIndex((s) => s === null); board.spells[sl] = card; activation.zone = 'spells'; activation.slot = sl; }
      events.push({ type: 'CARD_ACTIVATED', player: seat, team: myT, zone: activation.zone, slot: activation.slot, cardUid: card.uid, cardId: card.id });
    } else {
      const loc = findTagFieldCard(state, activation.cardUid);
      if (loc && !loc.card.faceUp) { loc.card.faceUp = true; events.push({ type: 'CARD_ACTIVATED', player: seat, team: loc.teamIndex, zone: loc.zone, slot: loc.slot, cardUid: loc.card.uid, cardId: loc.card.id }); }
    }
  }
  if (eff?.cost?.lp) applyTagDamage(state, seat, eff.cost.lp, events, 'COST');
  for (const uid of [...(discardUids || []), ...(eff?.cost?.discardSelf ? [activation.cardUid] : [])]) {
    const hi = pl.hand.findIndex((c) => c.uid === uid); if (hi === -1) continue;
    const [card] = pl.hand.splice(hi, 1); pushTagGrave(state, card.owner ?? seat, card);
    events.push({ type: 'CARD_DISCARDED', player: seat, cardUid: card.uid, cardId: card.id, reason: 'COST' });
    if (getCardDef(card.id)?.kind === 'monster') triggerTagCoffinSellers(state, card.owner, events, applyTagDamage);
  }
  for (const uid of [...(tributeUids || []), ...(eff?.cost?.tributeSelf ? [activation.cardUid] : [])]) {
    const loc = findTagFieldCard(state, uid);
    if (loc?.zone === 'monsters') { sendTagMonsterToGrave(state, loc.teamIndex, loc.slot, events, 'TRIBUTE'); consumeSoulExchangeUid(state, uid); }
  }
  payTagFieldGraveCost(state, fieldGraveUids, events, sendTagSpellOrFieldToGrave);
  if (state.winner !== null) return;
  advanceTagTargets(state, activation, eff?.targets || [], 0, [], batch, events);
}

function resumeTagTriggerBatch(state, batch, events) {
  while (batch.mandatory.length > 0) {
    const trig = batch.mandatory.shift(), eff = getEff(getCardDef(trig.cardId), trig.effectIndex);
    if (eff?.targets?.length) { advanceTagTargets(state, { ...trig, context: trig.context || {} }, eff.targets, 0, [], batch, events); return; }
    addTagLinkOnly(state, trig, [], events);
  }
  if (batch.optional.length > 0) {
    const next = batch.optional.shift();
    state.pending = { type: 'CONFIRM_TRIGGER', player: next.player, trigger: next, batch, responseContext: batch.responseContext };
    events.push({ type: 'PENDING_SET', pending: { ...state.pending } }); return;
  }
  offerTagChainResponse(state, batch.actorPlayer, state.chain.length > 0 ? state.chain[state.chain.length - 1].speed : 1, batch.responseContext || {}, events);
}

export function openTagCombinedTriggersWindow(state, triggers, actorPlayer, responseContext, events, openWhenEmpty = false) {
  if (triggers.length === 0 && !openWhenEmpty) { finishTagContinuation(state, events); return; }
  resumeTagTriggerBatch(state, { mandatory: triggers.filter((t) => t.mandatory), optional: triggers.filter((t) => !t.mandatory), actorPlayer, responseContext }, events);
}

function flushTagPostChainTriggers(state, events) {
  if (state.winner !== null) return false;
  const trigs = []; let actor = state.active, ctx = {}, openEmpty = false;
  if (state.pendingSpecialSummon) {
    const ss = state.pendingSpecialSummon; state.pendingSpecialSummon = null;
    const loc = findTagFieldCard(state, ss.cardUid);
    if (loc) {
      const ev = ss.method === 'FUSION' ? 'fusionSummon' : ss.method === 'RITUAL' ? 'ritualSummon' : 'specialSummon';
      actor = ss.player; openEmpty = true;
      ctx = { event: 'SUMMON', summonKind: 'special', summonPlayer: ss.player, summonedUid: ss.cardUid, summonedAtk: loc.card.faceUp ? getTagEffectiveStats(state, loc.card).atk : -1, sourceUid: ss.cardUid };
      trigs.push(...collectTagEventTriggers(state, ev, ctx), ...collectTagEventTriggers(state, 'oppSummon', ctx));
    }
  }
  if (state.pendingDestroyedCards?.length) trigs.push(...collectTagEventTriggers(state, 'destroyed', { destroyedCards: state.pendingDestroyedCards.splice(0) }));
  if (state.pendingTributedCards?.length) trigs.push(...collectTagEventTriggers(state, 'tributed', { tributedCards: state.pendingTributedCards.splice(0) }));
  if (state.pendingFieldToGraveTriggers?.length) trigs.push(...collectTagEventTriggers(state, 'fieldToGrave', { fieldToGraveCards: state.pendingFieldToGraveTriggers.splice(0) }));
  if (state.pendingFlippedCards?.length) for (const fc of state.pendingFlippedCards.splice(0)) trigs.push(...collectTagEventTriggers(state, 'flip', { sourceUid: fc.cardUid }));
  if (trigs.length > 0 || openEmpty) { openTagCombinedTriggersWindow(state, trigs, actor, ctx, events, openEmpty); return true; }
  return false;
}

export function resolveTagChain(state, events) {
  if (state.chain.length > 0 && !state.resolvingChain) {
    state.resolvingChain = state.chain.slice(); state.resolvingIndex = state.resolvingChain.length - 1; state.resolvingOpIndex = 0; state.chain = [];
    events.push({ type: 'CHAIN_RESOLVING', length: state.resolvingChain.length });
  }
  while (state.resolvingChain && state.resolvingIndex >= 0 && !state.pending && state.winner === null) {
    const link = state.resolvingChain[state.resolvingIndex], def = getCardDef(link.cardId), eff = getEff(def, link.effectIndex);
    const monNeg = link.zone === 'monsters' && isMonsterEffectNegated(findTagFieldCard(state, link.cardUid)?.card);
    if (link.negated || monNeg || (def?.kind === 'trap' && isTagTrapLocked(state)) || (state.resolvingOpIndex === 0 && tryNegateByBigShieldGardna(state, link, events, findTagFieldCard, true))) {
      if (!link.negated) events.push({ type: 'CHAIN_LINK_NEGATED', player: link.player, targetLinkNumber: link.linkNumber, cardId: link.cardId });
      state.resolvingIndex -= 1; state.resolvingOpIndex = 0; continue;
    }
    if (link.requiresFaceUpOnField) {
      const loc = findTagFieldCard(state, link.cardUid);
      if (!loc || !loc.card.faceUp) { events.push({ type: 'CHAIN_LINK_FIZZLED', linkNumber: link.linkNumber, cardId: link.cardId }); state.resolvingIndex -= 1; state.resolvingOpIndex = 0; continue; }
    }
    const ops = eff?.do || [];
    while (state.resolvingOpIndex < ops.length && !state.pending && state.winner === null) executeTagEffectOp(state, link, ops[state.resolvingOpIndex++], events);
    if (state.pending || state.winner !== null) return;
    events.push({ type: 'CHAIN_LINK_RESOLVED', linkNumber: link.linkNumber, player: link.player, cardId: link.cardId });
    state.resolvingIndex -= 1; state.resolvingOpIndex = 0;
  }
  if (state.pending || !state.resolvingChain) return;
  for (const link of state.resolvingChain) {
    const def = getCardDef(link.cardId);
    if ((def?.kind === 'spell' || def?.kind === 'trap') && !isPermST(def)) {
      const loc = findTagFieldCard(state, link.cardUid);
      if (loc && (loc.zone === 'spells' || loc.zone === 'field') && !(loc.card.swordsTurnsLeft > 0) && !loc.card.equipTargetUid) sendTagSpellOrFieldToGrave(state, loc.teamIndex, loc.zone, loc.slot, events, 'RESOLVED');
    }
  }
  state.resolvingChain = null; state.resolvingIndex = -1; state.resolvingOpIndex = 0;
  events.push({ type: 'CHAIN_RESOLVED' });
  if (!flushTagPostChainTriggers(state, events)) finishTagContinuation(state, events);
}

export function handleTagChainAndPending(next, action, events) {
  const seat = action.player, myT = teamOf(seat), pl = next.players[seat], board = next.teams[myT], p = next.pending;
  if (action.type === 'ACTIVATE_EFFECT') {
    const prev = p?.type === 'CHAIN_RESPONSE' ? p : null; next.pending = null;
    const card = action.zone === 'hand' ? pl.hand.find((c) => c.uid === action.cardUid) : action.zone === 'grave' ? pl.grave.find((c) => c.uid === action.cardUid) : findTagFieldCard(next, action.cardUid)?.card;
    const eff = getEff(getCardDef(card.id), action.effectIndex);
    const actv = { player: seat, cardUid: card.uid, cardId: card.id, zone: action.zone, slot: action.slot ?? 0, effectIndex: action.effectIndex, context: prev?.context || {} };
    const costPend = createTagCostPendingIfNeeded(next, seat, actv, eff, card, prev);
    if (costPend) { next.pending = costPend; events.push({ type: 'PENDING_SET', pending: { ...costPend } }); return; }
    continueTagActivation(next, actv, [], [], events);
  } else if (action.type === 'SELECT_COST_DISCARD' || action.type === 'SELECT_COST_TRIBUTE' || action.type === 'SELECT_COST_FIELD_GRAVE') {
    const sel = [...(p.selectedUids || []), action.cardUid || action.targetUid];
    if (sel.length < p.count) { next.pending = { ...p, selectedUids: sel }; return; }
    next.pending = null;
    if (action.type === 'SELECT_COST_DISCARD') continueTagActivation(next, p.activation, sel, [], events, p.batch || null);
    else if (action.type === 'SELECT_COST_TRIBUTE') continueTagActivation(next, p.activation, [], sel, events, p.batch || null);
    else continueTagActivation(next, p.activation, [], [], events, p.batch || null, sel);
  } else if (action.type === 'SELECT_TARGET') {
    const curSel = [...(p.currentSpecSelected || []), action.targetUid], allSel = [...(p.selectedUids || []), action.targetUid];
    if (curSel.length < (p.count || 1)) { next.pending = { ...p, currentSpecSelected: curSel, selectedUids: allSel }; return; }
    next.pending = null; advanceTagTargets(next, p.activation, p.specs || [], (p.specIdx ?? 0) + 1, allSel, p.batch || null, events);
  } else if (action.type === 'PASS_CHAIN') {
    const passed = [...new Set([...(p.passedSeats || []), seat])], mate = partnerOf(seat);
    const waitMate = next.subMode !== 'tag_offline' && next.players[seat]?.seatType === 'human' && next.players[mate]?.seatType === 'human' && !next.players[mate]?.eliminated && !passed.includes(mate) && canSeatRespond(next, mate, p.minSpeed, p.context || {});
    if (waitMate) { next.pending = { ...p, passedSeats: passed }; events.push({ type: 'PENDING_SET', pending: { ...next.pending } }); return; }
    next.pending = null; const otherT = 1 - p.respondingTeam;
    if (p.passedCount === 0 && getAliveTeamSeats(next, otherT).some((s) => canSeatRespond(next, s, p.minSpeed, p.context || {}))) { next.pending = { ...p, respondingTeam: otherT, passedCount: 1, passedSeats: [] }; events.push({ type: 'PENDING_SET', pending: { ...next.pending } }); return; }
    if (next.chain.length > 0) resolveTagChain(next, events); else finishTagContinuation(next, events);
  } else if (action.type === 'ACCEPT_TRIGGER') {
    const trig = { ...p.trigger, context: p.trigger.context || {} }, eff = getEff(getCardDef(trig.cardId), trig.effectIndex);
    next.pending = null;
    if (eff?.cost?.discard) { next.pending = { type: 'SELECT_COST_DISCARD', player: seat, activation: trig, count: eff.cost.discard, selectedUids: [], batch: p.batch || null, previousPending: p }; events.push({ type: 'PENDING_SET', pending: { ...next.pending } }); return; }
    continueTagActivation(next, trig, [], [], events, p.batch || null);
  } else if (action.type === 'DECLINE_TRIGGER') {
    next.pending = null; if (p.batch) resumeTagTriggerBatch(next, p.batch, events); else offerTagChainResponse(next, p.trigger.player, next.chain.length ? next.chain[next.chain.length - 1].speed : 1, p.responseContext || {}, events);
  } else if (action.type === 'DISCARD_HAND_LIMIT' || action.type === 'SELECT_EFFECT_DISCARD') {
    const [card] = pl.hand.splice(pl.hand.findIndex((c) => c.uid === action.cardUid), 1); pushTagGrave(next, card.owner ?? seat, card);
    events.push({ type: 'CARD_DISCARDED', player: seat, cardUid: card.uid, cardId: card.id, reason: action.type === 'DISCARD_HAND_LIMIT' ? 'HAND_LIMIT' : 'EFFECT' });
    if (getCardDef(card.id)?.kind === 'monster') triggerTagCoffinSellers(next, card.owner, events, applyTagDamage);
    if (next.winner !== null) return;
    if (p.count > 1 && pl.hand.length > 0) { next.pending = { ...p, count: p.count - 1 }; return; }
    next.pending = null; if (action.type === 'DISCARD_HAND_LIMIT') advanceTagTurn(next, events); else resolveTagChain(next, events);
  } else if (action.type === 'SELECT_SEARCH') {
    const prevP = p, discNP = Boolean(p.thenDiscardNonPiece); next.pending = null;
    if (!resolveTagHacLongSearch(next, seat, action.cardUid, prevP, events)) completeTagDeckSearch(next, seat, action.cardUid, events);
    if (!next.pending && (!discNP || !openPostSearchNonPieceDiscardIfNeeded(next, seat, events))) resolveTagChain(next, events);
  } else if (action.type === 'SELECT_OPPONENT') {
    next.pending = null; applyTagDamage(next, action.targetPlayer, p.op.amount, events, 'EFFECT_DAMAGE'); resolveTagChain(next, events);
  } else if (action.type === 'SELECT_POSITION') {
    next.pending = null;
    if (p.mode === 'revive') {
      for (let s = 0; s < 4; s++) { const i = next.players[s].grave.findIndex((c) => c.uid === p.cardUid); if (i !== -1) { const [c] = next.players[s].grave.splice(i, 1); c.usedAsFusionMaterial = false; if (specialSummonTagCard(next, seat, c, 'grave', action.position, events)) { if (p.cannotAttackForever) c.cannotAttackForever = true; next.pendingSpecialSummon = { player: seat, cardUid: c.uid, cardId: c.id, method: 'SPECIAL' }; } else next.players[s].grave.splice(i, 0, c); break; } }
    } else if (p.mode === 'changePosition') {
      const loc = findTagFieldCard(next, p.cardUid);
      if (loc?.zone === 'monsters') {
        if (action.position === 'SET' && !loc.card.isToken) { const eqs = (loc.card.equips || []).slice(); loc.card.faceUp = false; loc.card.position = 'DEF'; loc.card.setTurn = next.turn; loc.card.equips = []; loc.card.modifiers = []; destroyTagAttachedEquips(next, eqs, events); }
        else loc.card.position = action.position === 'ATK' ? 'ATK' : 'DEF';
        events.push({ type: 'POSITION_CHANGED', player: seat, team: loc.teamIndex, slot: loc.slot, cardUid: loc.card.uid, to: action.position });
      }
    } else if (p.mode === 'handSummon') {
      const i = pl.hand.findIndex((c) => c.uid === p.cardUid); if (i !== -1) { const [c] = pl.hand.splice(i, 1); if (specialSummonTagCard(next, seat, c, 'hand', action.position, events)) next.pendingSpecialSummon = { player: seat, cardUid: c.uid, cardId: c.id, method: 'SPECIAL' }; else pl.hand.splice(i, 0, c); }
      if ((p.remaining || 0) > 0 && board.monsters.some((m) => m === null)) { const nm = pl.hand.filter((c) => matchesNormalizedFilter(getCardDef(c.id), p.filter)); if (nm.length) { next.pending = { type: 'SELECT_HAND_SUMMON', player: seat, cardUids: nm.map((c) => c.uid), optional: true, position: action.position, choosePositions: p.choices || null, remaining: p.remaining, filter: p.filter }; return; } }
    }
    resolveTagChain(next, events);
  } else if (action.type === 'SELECT_HAND_SUMMON') {
    const rem = (p.remaining || 1) - 1, flt = p.filter || null; next.pending = null;
    if (Array.isArray(p.choosePositions) && p.choosePositions.length > 1) { const c = pl.hand.find((x) => x.uid === action.cardUid); next.pending = { type: 'SELECT_POSITION', player: seat, mode: 'handSummon', cardUid: action.cardUid, cardId: c.id, choices: p.choosePositions.slice(), remaining: rem, filter: flt }; return; }
    const i = pl.hand.findIndex((c) => c.uid === action.cardUid); if (i !== -1) { const [c] = pl.hand.splice(i, 1); if (specialSummonTagCard(next, seat, c, 'hand', p.position || 'ATK', events)) next.pendingSpecialSummon = { player: seat, cardUid: c.uid, cardId: c.id, method: 'SPECIAL' }; else pl.hand.splice(i, 0, c); }
    if (rem > 0 && board.monsters.some((m) => m === null)) { const nm = pl.hand.filter((c) => matchesNormalizedFilter(getCardDef(c.id), flt)); if (nm.length) { next.pending = { type: 'SELECT_HAND_SUMMON', player: seat, cardUids: nm.map((c) => c.uid), optional: true, position: p.position || 'ATK', remaining: rem, filter: flt }; return; } }
    resolveTagChain(next, events);
  } else if (action.type === 'SELECT_FUSION_MONSTER') {
    const cand = p.candidates.find((c) => c.uid === action.fusionUid), needed = cand.materials.slice(), mir = Boolean(p.miracleMode);
    const cands = mir ? getTagMiracleMaterialsForPending(next, seat, cand.id, []) : getTagFusionMaterialsForPending(next, seat, cand.id, []);
    next.pending = { type: 'SELECT_FUSION_MATERIAL', player: seat, fusionUid: cand.uid, fusionId: cand.id, miracleMode: mir, remainingMaterials: needed, selectedUids: [], candidates: cands };
  } else if (action.type === 'SELECT_FUSION_MATERIAL') {
    const sel = [...p.selectedUids, action.materialUid], rem = p.remainingMaterials.slice(1);
    if (rem.length > 0) { next.pending = { ...p, remainingMaterials: rem, selectedUids: sel, candidates: p.miracleMode ? getTagMiracleMaterialsForPending(next, seat, p.fusionId, sel) : getTagFusionMaterialsForPending(next, seat, p.fusionId, sel) }; return; }
    next.pending = null;
    if (p.miracleMode) finishTagMiracleMaterials(next, sel, events);
    else for (const u of sel) { const fLoc = findTagFieldCard(next, u); if (fLoc?.zone === 'monsters') sendTagMonsterToGrave(next, fLoc.teamIndex, fLoc.slot, events, 'FUSION_MATERIAL'); else { const hi = pl.hand.findIndex((h) => h.uid === u); if (hi !== -1) { const [mc] = pl.hand.splice(hi, 1); mc.usedAsFusionMaterial = true; pushTagGrave(next, mc.owner ?? seat, mc); if (getCardDef(mc.id)?.kind === 'monster') triggerTagCoffinSellers(next, mc.owner, events, applyTagDamage); } } }
    const ei = pl.extra.findIndex((e) => e.uid === p.fusionUid);
    if (ei !== -1) { const [fus] = pl.extra.splice(ei, 1); fus.properlySummoned = true; if (specialSummonTagCard(next, seat, fus, 'extra', 'ATK', events, 'FUSION')) next.pendingSpecialSummon = { player: seat, cardUid: fus.uid, cardId: fus.id, method: 'FUSION' }; }
    resolveTagChain(next, events);
  } else if (action.type === 'SELECT_RITUAL_MONSTER') {
    const ch = (p.candidates || []).find((c) => c.uid === action.monsterUid);
    const rp = { type: 'SELECT_RITUAL_TRIBUTE', player: seat, monsterUid: ch.uid, monsterId: ch.id, requiredLevel: ch.level, currentLevel: 0, minSelectedLevel: null, selectedUids: [] };
    rp.candidates = getTagRitualTributeCandidates(next, rp); next.pending = rp; events.push({ type: 'PENDING_SET', pending: { ...rp } });
  } else if (action.type === 'SELECT_RITUAL_TRIBUTE') { if (handleTagRitualTribute(next, action, events)) resolveTagChain(next, events); }
  else if (action.type === 'REPLAY_ATTACK' || action.type === 'CANCEL_ATTACK') {
    next.pending = null;
    if (action.type === 'CANCEL_ATTACK' || !next.battleContext) { events.push({ type: 'ATTACK_CANCELLED', player: seat, attackerUid: next.battleContext?.attackerUid || null }); next.battleContext = null; }
    else { next.battleContext.targetUid = action.targetUid; if (typeof action.targetPlayer === 'number') next.battleContext.targetPlayer = action.targetPlayer; resolveTagBattleDamage(next, events, openTagCombinedTriggersWindow); }
  } else if (action.type === 'SKIP_PENDING') { next.pending = null; resolveTagChain(next, events); }
}
