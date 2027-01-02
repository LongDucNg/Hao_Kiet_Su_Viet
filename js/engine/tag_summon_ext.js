// Tiện ích mở rộng cho 2vs2: Multi-Ritual, Kỳ Tích Dung Hợp, Tung đồng xu & cơ chế nhánh Hắc Long

import { getCardDef } from '../data/cards.js';
import { matchesNormalizedFilter } from './effect_schema.js';
import { banishTagCard, findTagFieldCard, getAliveTeamSeats, oppTeamOf, pushTagGrave, sendTagMonsterToGrave, teamOf, teamSeats } from './tag_state.js';
import { triggerTagCoffinSellers } from './tag_hooks.js';
import { applyTagDamage, canTagPayCost, getTagEffectiveStats, specialSummonTagCard } from './tag_effects.js';
import { canSummonMiracleFusion, getValidMiracleMaterials } from './card_mechanics.js';
import { resolveCoinFlipPending } from './coin_rules.js';
import { filterCostDiscardCandidates, filterCostFieldGraveCandidates, matchesFusionMaterial } from './hac_long_rules.js';
import { resolveHacLongSearchPending } from './hac_long_ops.js';

export function getTagTeamGraveCards(state, teamIdx) {
  return teamSeats(teamIdx).flatMap((s) => state.players[s]?.grave || []);
}

export function getTagMiracleFusionCandidates(state, seat, archetype) {
  const pl = state.players[seat], myT = teamOf(seat);
  if (!pl || pl.eliminated) return [];
  const mons = state.teams[myT].monsters, grave = getTagTeamGraveCards(state, myT);
  return (pl.extra || []).filter((ex) => {
    const d = getCardDef(ex.id);
    return d && (!archetype || d.archetype === archetype) && canSummonMiracleFusion(mons, grave, d);
  }).map((ex) => ({ uid: ex.uid, id: ex.id, materials: getCardDef(ex.id).materials }));
}

export function startTagMiracleFusion(state, seat, archetype, events) {
  const cands = getTagMiracleFusionCandidates(state, seat, archetype);
  if (cands.length === 0) return;
  state.pending = { type: 'SELECT_FUSION_MONSTER', player: seat, miracleMode: true, candidates: cands };
  events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
}

export function getTagMiracleMaterialsForPending(state, seat, fusionId, selectedUids) {
  const myT = teamOf(seat);
  return getValidMiracleMaterials(state.teams[myT].monsters, getTagTeamGraveCards(state, myT), getCardDef(fusionId), selectedUids);
}

export function getTagFusionMaterialsForPending(state, seat, fusionId, selectedUids) {
  const pl = state.players[seat], board = state.teams[teamOf(seat)];
  const mats = getCardDef(fusionId)?.materials || [];
  const nextSpec = mats[selectedUids.length];
  if (!nextSpec) return [];
  const chosen = new Set(selectedUids);
  const pool = [
    ...board.monsters.filter((m) => m && !chosen.has(m.uid)).map((m) => ({ uid: m.uid, id: m.id, zone: 'field' })),
    ...pl.hand.filter((h) => !chosen.has(h.uid)).map((h) => ({ uid: h.uid, id: h.id, zone: 'hand' }))
  ];
  const hasEmpty = board.monsters.some((m) => m === null);
  const alreadyField = selectedUids.some((u) => board.monsters.some((m) => m?.uid === u));
  const out = [];
  for (const cand of pool) {
    if (!matchesFusionMaterial(getCardDef(cand.id), nextSpec)) continue;
    const rest = pool.filter((s) => s.uid !== cand.uid);
    const used = new Set();
    const okRest = (idx, freed) => {
      if (idx === mats.length) return hasEmpty || freed;
      for (const s of rest) {
        if (used.has(s.uid) || !matchesFusionMaterial(getCardDef(s.id), mats[idx])) continue;
        used.add(s.uid);
        if (okRest(idx + 1, freed || s.zone === 'field')) return true;
        used.delete(s.uid);
      }
      return false;
    };
    if (okRest(selectedUids.length + 1, alreadyField || cand.zone === 'field')) out.push(cand);
  }
  return out;
}

export function finishTagMiracleMaterials(state, selectedUids, events) {
  for (const u of selectedUids) banishTagCard(state, u, events, 'FUSION_MATERIAL');
}

export function resolveTagCoinFlip(state, action, events) {
  return resolveCoinFlipPending(state, action, events, {
    getOppMonsters: (s, act) => s.teams[oppTeamOf(act)].monsters,
    getSelfMonsters: (s, act) => s.teams[teamOf(act)].monsters,
    destroyOppMonster: (s, act, sl, evs) => sendTagMonsterToGrave(s, oppTeamOf(act), sl, evs, 'EFFECT'),
    destroySelfMonster: (s, act, sl, evs) => sendTagMonsterToGrave(s, teamOf(act), sl, evs, 'EFFECT'),
    specialSummonExtra: (s, act, card, evs) => specialSummonTagCard(s, act, card, 'extra', 'ATK', evs),
    getStats: getTagEffectiveStats,
    damageSelf: (s, act, amt, evs) => applyTagDamage(s, act, amt, evs, 'EFFECT_DAMAGE')
  });
}

export function getTagCostFieldGraveActions(state, seat, pending) {
  const list = filterCostFieldGraveCandidates(state, seat, pending, true)
    .map((c) => ({ type: 'SELECT_COST_FIELD_GRAVE', player: seat, targetUid: c.uid }));
  return [...list, { type: 'CANCEL_PENDING', player: seat }];
}

export function getTagCostDiscardActions(state, seat, pending) {
  const list = filterCostDiscardCandidates(state.players[seat], pending)
    .map((c) => ({ type: 'SELECT_COST_DISCARD', player: seat, cardUid: c.uid }));
  return [...list, { type: 'CANCEL_PENDING', player: seat }];
}

export function payTagFieldGraveCost(state, uids, events, sendSpellFn) {
  for (const uid of uids || []) {
    const loc = findTagFieldCard(state, uid);
    if (loc?.zone === 'monsters') sendTagMonsterToGrave(state, loc.teamIndex, loc.slot, events, 'COST');
    else if (loc) sendSpellFn(state, loc.teamIndex, loc.zone, loc.slot, events, 'COST');
  }
}

export function resolveTagHacLongSearch(state, seat, cardUid, pending, events) {
  return resolveHacLongSearchPending(state, seat, cardUid, pending, events, {
    is2v2: true, selfSide: teamOf(seat),
    specialSummonCard: specialSummonTagCard,
    pushToGrave: pushTagGrave,
    triggerCoffin: (s, own, evs) => triggerTagCoffinSellers(s, own, evs, applyTagDamage),
    applyOppBurn: (s, act, amt, evs) => {
      const alive = getAliveTeamSeats(s, oppTeamOf(act));
      if (alive.length > 1) { s.pending = { type: 'SELECT_OPPONENT', player: act, candidates: alive, op: { op: 'damage', amount: amt } }; evs.push({ type: 'PENDING_SET', pending: { ...s.pending } }); }
      else if (alive.length === 1) applyTagDamage(s, alive[0], amt, evs, 'EFFECT_DAMAGE');
    }
  });
}

export function canTagSpecialHandTribute(state, seat, def) {
  if (!def?.summonTributeFilter) return false;
  if (def.summonOncePerTurn && (state.usedEffectsThisTurn || []).includes(`${seat}:${def.id}:specialHand`)) return false;
  return state.teams[teamOf(seat)].monsters.some((m) => m && !m.cannotTributeForSummon && matchesNormalizedFilter(getCardDef(m.id), def.summonTributeFilter));
}

export function createTagCostPendingIfNeeded(state, seat, actv, eff, card, prev) {
  const pl = state.players[seat];
  if (eff?.cost?.discard && canTagPayCost(state, seat, eff.cost, card).ok) {
    const dsOp = (eff.do || []).find((o) => o.op === 'specialSummonFromDeck' && o.includeHand);
    return {
      type: 'SELECT_COST_DISCARD', player: seat, activation: actv, count: eff.cost.discard,
      discardFilter: eff.cost.discardFilter || null, requireRemainingHandMatch: dsOp?.filter || null,
      deckHasMatch: dsOp ? pl.deck.some((d) => matchesNormalizedFilter(getCardDef(d.id), dsOp.filter)) : true,
      selectedUids: [], previousPending: prev
    };
  }
  if (eff?.cost?.tributeMonsters && canTagPayCost(state, seat, eff.cost, card).ok) {
    return {
      type: 'SELECT_COST_TRIBUTE', player: seat, activation: actv, count: eff.cost.tributeMonsters,
      excludeUid: eff.cost.excludeSelf ? card.uid : null, maxAtk: eff.cost.maxAtk ?? null, selectedUids: [], previousPending: prev
    };
  }
  if ((eff?.cost?.sendOtherFieldCardToGrave || eff?.cost?.sendEquippedToGrave || eff?.cost?.sendSelfEquipToGrave) && canTagPayCost(state, seat, eff.cost, card).ok) {
    const cnt = eff.cost.sendOtherFieldCardToGrave || eff.cost.sendEquippedToGrave || eff.cost.sendSelfEquipToGrave;
    const filterMode = eff.cost.sendEquippedToGrave ? 'equippedToSelf' : eff.cost.sendSelfEquipToGrave ? 'anySelfEquip' : 'otherField';
    return {
      type: 'SELECT_COST_FIELD_GRAVE', player: seat, activation: actv, count: cnt,
      excludeUid: card.uid, sourceUid: card.uid, filterMode, selectedUids: [], previousPending: prev
    };
  }
  return null;
}

export function finishTagSpecialHandTribute(state, seat, pending, events, collectTrigsFn, openTrigsFn) {
  const pl = state.players[seat], hi = pl.hand.findIndex((c) => c.uid === pending.cardUid);
  const [sc] = pl.hand.splice(hi, 1), def = getCardDef(sc.id);
  if (def?.summonOncePerTurn) (state.usedEffectsThisTurn ||= []).push(`${seat}:${sc.id}:specialHand`);
  sc.properlySummoned = true;
  specialSummonTagCard(state, seat, sc, 'hand', 'ATK', events, 'SPECIAL');
  const ctx = { event: 'SUMMON', summonKind: 'special', summonPlayer: seat, summonedUid: sc.uid, summonedAtk: getTagEffectiveStats(state, sc).atk, sourceUid: sc.uid };
  const trib = (state.pendingTributedCards || []).splice(0), f2g = (state.pendingFieldToGraveTriggers || []).splice(0);
  const trigs = [...collectTrigsFn(state, 'specialSummon', ctx), ...collectTrigsFn(state, 'oppSummon', ctx)];
  if (trib.length) trigs.push(...collectTrigsFn(state, 'tributed', { tributedCards: trib }));
  if (f2g.length) trigs.push(...collectTrigsFn(state, 'fieldToGrave', { fieldToGraveCards: f2g }));
  openTrigsFn(state, trigs, seat, ctx, events, true);
}
