// Tiện ích mở rộng cho 2vs2: Multi-Ritual, Kỳ Tích Dung Hợp (Miracle Fusion) & Tung đồng xu tương tác

import { getCardDef } from '../data/cards.js';
import { banishTagCard, findTagFieldCard, oppTeamOf, sendTagMonsterToGrave, teamOf, teamSeats } from './tag_state.js';
import { applyTagDamage, getTagEffectiveStats, specialSummonTagCard } from './tag_effects.js';
import { canSummonMiracleFusion, getValidMiracleMaterials } from './card_mechanics.js';
import { resolveCoinFlipPending } from './coin_rules.js';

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
  const b = state.teams[teamOf(seat)], chosen = new Set(pending.selectedUids || []);
  const list = [...b.monsters, ...b.spells, b.field]
    .filter((c) => c && c.uid !== pending.excludeUid && !chosen.has(c.uid))
    .map((c) => ({ type: 'SELECT_COST_FIELD_GRAVE', player: seat, targetUid: c.uid }));
  return [...list, { type: 'CANCEL_PENDING', player: seat }];
}

export function payTagFieldGraveCost(state, uids, events, sendSpellFn) {
  for (const uid of uids || []) {
    const loc = findTagFieldCard(state, uid);
    if (loc?.zone === 'monsters') sendTagMonsterToGrave(state, loc.teamIndex, loc.slot, events, 'COST');
    else if (loc) sendSpellFn(state, loc.teamIndex, loc.zone, loc.slot, events, 'COST');
  }
}
