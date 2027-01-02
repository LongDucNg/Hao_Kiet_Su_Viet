// Cơ chế Triệu hồi Đặc biệt (Contact Fusion, Nghi lễ, Thần Minh, Triệu hồi tay) & thu thập Trigger cho 2vs2 Tag Duel

import { getCardDef } from '../data/cards.js';
import { matchesNormalizedFilter, normalizeCardEffects, normalizeEffect } from './effect_schema.js';
import { banishTagCard, findTagFieldCard, getAliveTeamSeats, oppTeamOf, pushTagGrave, sendTagMonsterToGrave, teamOf, teamSeats } from './tag_state.js';
import { checkTagCondition, isTagTrapLocked, triggerTagCoffinSellers } from './tag_hooks.js';
import { applyTagDamage, canTagPayCost, getTagEffectiveStats, getTagFusionCandidates, getTagValidTargets, specialSummonTagCard } from './tag_effects.js';
import { getTagMiracleFusionCandidates, startTagMiracleFusion, canTagSpecialHandTribute } from './tag_summon_ext.js';
import { effectSummonsMonster, isSummonLockedThisTurn } from './card_mechanics.js';
import { hasHacLongResolutionTarget, isMonsterEffectNegated } from './hac_long_rules.js';
export { startTagMiracleFusion as startTagMiracleFusionPending };

function getTagRitualSources(state, seat, excludeUid = null) {
  const pl = state.players[seat], board = state.teams[teamOf(seat)], out = [];
  for (const c of pl.hand) {
    if (c.uid === excludeUid) continue;
    const d = getCardDef(c.id);
    if (d?.kind === 'monster') out.push({ uid: c.uid, id: c.id, zone: 'hand', level: d.level || 0 });
  }
  for (const m of board.monsters) {
    if (!m || m.uid === excludeUid || m.cannotTributeForSummon) continue;
    const d = getCardDef(m.id);
    if (d?.kind === 'monster') out.push({ uid: m.uid, id: m.id, zone: 'monsters', level: d.level || 0 });
  }
  return out;
}

function canReachLevel(sources, idx, sum, minLv, req, needSlot, usedField) {
  if (sum >= req) return (sum - minLv < req) && (!needSlot || usedField);
  if (idx >= sources.length) return false;
  const it = sources[idx];
  return canReachLevel(sources, idx + 1, sum + it.level, Math.min(minLv, it.level), req, needSlot, usedField || it.zone === 'monsters')
    || canReachLevel(sources, idx + 1, sum, minLv, req, needSlot, usedField);
}

export function canTagPerformRitual(state, seat, monsterIdOrList) {
  if (Array.isArray(monsterIdOrList)) return monsterIdOrList.some((id) => canTagPerformRitual(state, seat, id));
  const pl = state.players[seat], board = state.teams[teamOf(seat)];
  const rc = pl?.hand?.find((c) => c.id === monsterIdOrList), def = getCardDef(monsterIdOrList);
  if (!rc || !def || !Number.isFinite(def.level)) return false;
  return canReachLevel(getTagRitualSources(state, seat, rc.uid), 0, 0, Infinity, def.level, !board.monsters.some((m) => m === null), false);
}

export function getTagRitualTributeCandidates(state, p) {
  const chosen = new Set(p.selectedUids || []), board = state.teams[teamOf(p.player)];
  const sources = getTagRitualSources(state, p.player, p.monsterUid).filter((s) => !chosen.has(s.uid));
  const needSlot = !board.monsters.some((m) => m === null);
  const usedField = (p.selectedUids || []).some((u) => board.monsters.some((m) => m && m.uid === u));
  const curMin = Number.isFinite(p.minSelectedLevel) ? p.minSelectedLevel : Infinity;
  return sources.filter((c) => canReachLevel(sources.filter((x) => x.uid !== c.uid), 0, p.currentLevel + c.level, Math.min(curMin, c.level), p.requiredLevel, needSlot, usedField || c.zone === 'monsters'));
}

export function startTagRitualPending(state, seat, monsterIdOrList, events) {
  const ids = Array.isArray(monsterIdOrList) ? monsterIdOrList : [monsterIdOrList], pl = state.players[seat];
  const list = ids.map((id) => { const rc = pl?.hand?.find((c) => c.id === id); return (rc && canTagPerformRitual(state, seat, id)) ? { uid: rc.uid, id: rc.id, level: getCardDef(id)?.level || 0 } : null; }).filter(Boolean);
  if (list.length === 0) return;
  if (list.length > 1) { state.pending = { type: 'SELECT_RITUAL_MONSTER', player: seat, candidates: list }; events.push({ type: 'PENDING_SET', pending: { ...state.pending } }); return; }
  const pk = list[0], p = { type: 'SELECT_RITUAL_TRIBUTE', player: seat, monsterUid: pk.uid, monsterId: pk.id, requiredLevel: pk.level, currentLevel: 0, minSelectedLevel: null, selectedUids: [] };
  p.candidates = getTagRitualTributeCandidates(state, p); state.pending = p;
  events.push({ type: 'PENDING_SET', pending: { ...p } });
}

export function handleTagRitualTribute(state, action, events) {
  const p = state.pending, pl = state.players[action.player];
  const chosen = (p.candidates || []).find((c) => c.uid === action.tributeUid);
  const selectedUids = [...p.selectedUids, action.tributeUid];
  const currentLevel = p.currentLevel + (chosen?.level || 0);
  const minSelectedLevel = Math.min(Number.isFinite(p.minSelectedLevel) ? p.minSelectedLevel : Infinity, chosen?.level || Infinity);
  if (currentLevel < p.requiredLevel) {
    const nextP = { ...p, selectedUids, currentLevel, minSelectedLevel };
    nextP.candidates = getTagRitualTributeCandidates(state, nextP);
    state.pending = nextP;
    events.push({ type: 'PENDING_SET', pending: { ...nextP } });
    return false;
  }
  state.pending = null;
  for (const uid of selectedUids) {
    const fLoc = findTagFieldCard(state, uid);
    if (fLoc?.zone === 'monsters') sendTagMonsterToGrave(state, fLoc.teamIndex, fLoc.slot, events, 'TRIBUTE');
    else {
      const hi = pl.hand.findIndex((h) => h.uid === uid);
      if (hi !== -1) {
        const [mc] = pl.hand.splice(hi, 1); pushTagGrave(state, mc.owner ?? action.player, mc);
        events.push({ type: 'CARD_SENT_TO_GRAVE', player: action.player, owner: mc.owner, zone: 'hand', cardUid: mc.uid, cardId: mc.id, reason: 'TRIBUTE' });
        if (getCardDef(mc.id)?.kind === 'monster') triggerTagCoffinSellers(state, mc.owner, events, applyTagDamage);
      }
    }
  }
  const [rc] = pl.hand.splice(pl.hand.findIndex((c) => c.uid === p.monsterUid), 1);
  rc.properlySummoned = true;
  if (specialSummonTagCard(state, action.player, rc, 'hand', 'ATK', events, 'RITUAL')) {
    state.pendingSpecialSummon = { player: action.player, cardUid: rc.uid, cardId: rc.id, method: 'RITUAL' };
  }
  return true;
}

export function findTagContactMaterials(board, materials) {
  const used = new Set(), matched = [];
  for (const id of materials || []) {
    const m = board.monsters.find((x) => x && x.faceUp && x.id === id && !used.has(x.uid));
    if (!m) return null;
    used.add(m.uid); matched.push(m.uid);
  }
  return matched;
}

export function getTagContactFusionActions(state, seat) {
  const pl = state.players[seat], board = state.teams[teamOf(seat)];
  return (pl.extra || []).filter((ex) => { const d = getCardDef(ex.id); return d?.contactFusion && findTagContactMaterials(board, d.materials); }).map((ex) => ({ type: 'CONTACT_FUSION', player: seat, fusionUid: ex.uid }));
}

export function handleTagContactFusion(state, action, events) {
  const pl = state.players[action.player], board = state.teams[teamOf(action.player)];
  const ei = pl.extra.findIndex((c) => c.uid === action.fusionUid);
  const def = getCardDef(pl.extra[ei].id), mats = findTagContactMaterials(board, def.materials);
  for (const uid of mats) banishTagCard(state, uid, events, 'CONTACT_FUSION');
  const [fc] = pl.extra.splice(ei, 1);
  fc.properlySummoned = true;
  specialSummonTagCard(state, action.player, fc, 'extra', 'ATK', events, 'FUSION');
  return fc;
}

function findTagHandOrFieldTributes(pl, board, reqIds, excludeUid) {
  const hasEmpty = board.monsters.some((m) => m === null), pool = [];
  for (const m of board.monsters) if (m && m.uid !== excludeUid) pool.push({ uid: m.uid, id: m.id, zone: 'monsters' });
  for (const h of pl.hand) if (h && h.uid !== excludeUid) pool.push({ uid: h.uid, id: h.id, zone: 'hand' });
  const used = new Set(), chosen = [];
  for (const needId of reqIds) {
    const hit = pool.find((x) => x.id === needId && !used.has(x.uid));
    if (!hit) return null;
    used.add(hit.uid); chosen.push(hit);
  }
  if (!hasEmpty && !chosen.some((x) => x.zone === 'monsters')) return null;
  return chosen;
}

export function getTagSpecialSummonActions(state, seat) {
  const pl = state.players[seat], myT = teamOf(seat), myB = state.teams[myT], oppB = state.teams[oppTeamOf(seat)];
  const hasEmpty = myB.monsters.some((m) => m === null), out = [];
  const faceUpIds = new Set(myB.monsters.filter((m) => m && m.faceUp).map((m) => m.id));
  for (const c of pl.hand) {
    const d = getCardDef(c.id);
    if (!d?.specialSummonOnly) continue;
    if (Array.isArray(d.summonTributes) && d.summonTributes.length > 0 && d.summonTributes.every((id) => faceUpIds.has(id))) {
      out.push({ type: 'SPECIAL_SUMMON_DIVINE', player: seat, cardUid: c.uid });
    } else if (Array.isArray(d.summonTributesHandOrField) && findTagHandOrFieldTributes(pl, myB, d.summonTributesHandOrField, c.uid)) {
      out.push({ type: 'SPECIAL_SUMMON_HAND', player: seat, cardUid: c.uid });
    } else if (d.summonBanishGrave && hasEmpty) {
      const cands = pl.grave.filter((g) => { const gd = getCardDef(g.id); return gd && (!d.summonBanishGrave.kind || gd.kind === d.summonBanishGrave.kind) && (!d.summonBanishGrave.archetype || gd.archetype === d.summonBanishGrave.archetype); });
      if (cands.length >= (d.summonBanishGrave.count || 1)) out.push({ type: 'SPECIAL_SUMMON_HAND', player: seat, cardUid: c.uid });
    } else if (d.summonTributeFilter && canTagSpecialHandTribute(state, seat, d)) {
      out.push({ type: 'SPECIAL_SUMMON_HAND', player: seat, cardUid: c.uid });
    } else if (Number.isFinite(d.summonTributeOpp) && d.summonTributeOpp > 0 && !pl.normalSummonUsed && oppB.monsters.filter(Boolean).length >= d.summonTributeOpp) {
      out.push({ type: 'SPECIAL_SUMMON_HAND', player: seat, cardUid: c.uid });
    }
  }
  return out;
}

export function handleTagSpecialSummonDivine(state, action, events) {
  const seat = action.player, myT = teamOf(seat), pl = state.players[seat], board = state.teams[myT];
  const hi = pl.hand.findIndex((c) => c.uid === action.cardUid), card = pl.hand[hi], def = getCardDef(card.id);
  for (const reqId of def.summonTributes || []) {
    const sl = board.monsters.findIndex((m) => m && m.faceUp && m.id === reqId);
    if (sl !== -1) sendTagMonsterToGrave(state, myT, sl, events, 'TRIBUTE');
  }
  state.pendingTributedCards = [];
  pl.hand.splice(hi, 1);
  specialSummonTagCard(state, seat, card, 'hand', 'ATK', events, 'SPECIAL');
  if (def.unnegatableSummonWin) {
    state.winner = myT; state.winReason = 'DIVINE_VICTORY';
    events.push({ type: 'GAME_OVER', winner: myT, winningTeam: myT, reason: 'DIVINE_VICTORY' });
    return null;
  }
  return card;
}

export function handleTagSpecialHandSummon(state, action, events) {
  const seat = action.player, myT = teamOf(seat), pl = state.players[seat], myB = state.teams[myT];
  const card = pl.hand.find((c) => c.uid === action.cardUid), def = getCardDef(card.id);
  if (def.summonTributeFilter) { state.pending = { type: 'SELECT_TRIBUTE', player: seat, cardUid: card.uid, mode: 'SPECIAL_HAND', required: 1, tributeFilter: def.summonTributeFilter, selectedUids: [] }; events.push({ type: 'PENDING_SET', pending: { ...state.pending } }); return null; }
  if (Number.isFinite(def.summonTributeOpp) && def.summonTributeOpp > 0) {
    state.pending = { type: 'SELECT_OPP_TRIBUTE', player: seat, cardUid: card.uid, required: def.summonTributeOpp, selectedUids: [] };
    events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
    return null;
  }
  if (Array.isArray(def.summonTributesHandOrField)) {
    for (const m of findTagHandOrFieldTributes(pl, myB, def.summonTributesHandOrField, card.uid) || []) {
      if (m.zone === 'monsters') { const sl = myB.monsters.findIndex((x) => x?.uid === m.uid); if (sl !== -1) sendTagMonsterToGrave(state, myT, sl, events, 'TRIBUTE'); }
      else {
        const hi = pl.hand.findIndex((x) => x.uid === m.uid);
        if (hi !== -1) {
          const [mc] = pl.hand.splice(hi, 1); pushTagGrave(state, mc.owner ?? seat, mc);
          events.push({ type: 'CARD_SENT_TO_GRAVE', player: seat, owner: mc.owner, zone: 'hand', cardUid: mc.uid, cardId: mc.id, reason: 'TRIBUTE' });
          if (getCardDef(mc.id)?.kind === 'monster') triggerTagCoffinSellers(state, mc.owner, events, applyTagDamage);
        }
      }
    }
  } else if (def.summonBanishGrave) {
    const cands = pl.grave.filter((g) => { const gd = getCardDef(g.id); return gd && (!def.summonBanishGrave.kind || gd.kind === def.summonBanishGrave.kind) && (!def.summonBanishGrave.archetype || gd.archetype === def.summonBanishGrave.archetype); });
    for (let i = 0; i < (def.summonBanishGrave.count || 3); i++) banishTagCard(state, cands[i].uid, events, 'SUMMON_COST');
  }
  const [summoned] = pl.hand.splice(pl.hand.findIndex((c) => c.uid === card.uid), 1);
  summoned.properlySummoned = true;
  specialSummonTagCard(state, seat, summoned, 'hand', 'ATK', events, 'SPECIAL');
  return { card: summoned, controller: seat };
}

export function handleTagSelectOppTribute(state, action, events) {
  const p = state.pending, sel = [...p.selectedUids, action.targetUid];
  if (sel.length < p.required) { state.pending = { ...p, selectedUids: sel }; events.push({ type: 'PENDING_SET', pending: { ...state.pending } }); return null; }
  const seat = p.player, oppT = oppTeamOf(seat), pl = state.players[seat];
  const oppCtrl = getAliveTeamSeats(state, oppT)[0];
  for (const uid of sel) { const loc = findTagFieldCard(state, uid); if (loc?.zone === 'monsters') sendTagMonsterToGrave(state, loc.teamIndex, loc.slot, events, 'TRIBUTE'); }
  const [card] = pl.hand.splice(pl.hand.findIndex((c) => c.uid === p.cardUid), 1);
  pl.normalSummonUsed = true; state.pending = null; card.properlySummoned = true;
  specialSummonTagCard(state, oppCtrl, card, 'hand', 'ATK', events, 'SPECIAL');
  return { card, controller: oppCtrl };
}

export function hasTagLegalResolutionTarget(state, seat, rawEffect, sourceCard) {
  const effect = normalizeEffect(rawEffect, sourceCard ? getCardDef(sourceCard.id) : null);
  if (!effect) return false;
  const myT = teamOf(seat), myB = state.teams[myT], oppB = state.teams[oppTeamOf(seat)], pl = state.players[seat];
  const isRevive = (effect.do || []).some((op) => (op.op === 'specialSummon' && op.from === 'grave') || op.op === 'stealGraveMonster');
  if (effect.targets.length > 0 && !effect.allowZeroTargets) {
    const checkSpec = (sp) => getTagValidTargets(state, seat, sp, sourceCard?.uid, isRevive).length >= (sp.count || 1);
    if (!(effect.requireAllTargets ? effect.targets.every(checkSpec) : effect.targets.some(checkSpec))) return false;
  }
  const hasMonSlot = myB.monsters.some((m) => m === null);
  for (const op of effect.do || []) {
    if (op.mode === 'fusion' && getTagFusionCandidates(state, seat).length === 0) return false;
    if (op.mode === 'miracleFusion' && getTagMiracleFusionCandidates(state, seat, op.archetype).length === 0) return false;
    if (op.mode === 'ritual' && !canTagPerformRitual(state, seat, op.monsterIds || op.monsterId)) return false;
    if (op.op === 'specialSummon' && op.from === 'grave' && !hasMonSlot) return false;
    if (op.op === 'specialSummon' && op.from === 'hand' && (!hasMonSlot || !pl.hand.some((c) => c.uid !== sourceCard?.uid && matchesNormalizedFilter(getCardDef(c.id), op.filter)))) return false;
    if ((op.op === 'stealGraveMonster' || op.op === 'summonAsTrapMonster' || op.op === 'takeControl' || op.op === 'reviveSelfFromGrave') && !hasMonSlot) return false;
    if (op.op === 'setTrapFromGrave' && !myB.spells.some((s) => s === null)) return false;
    if (op.op === 'reorderTopDeck' && pl.deck.length < (op.count || 2)) return false;
    if (op.op === 'destroy' && op.scope === 'allOppAttackMonsters' && !oppB.monsters.some((m) => m && m.faceUp && m.position === 'ATK')) return false;
    if (op.op === 'search' && !(effect.on === 'flip' && effect.mandatory) && !pl.deck.some((c) => matchesNormalizedFilter(getCardDef(c.id), op.filter))) return false;
  }
  return hasHacLongResolutionTarget(state, seat, effect, sourceCard, true);
}

export function canTagActivateEffect(state, seat, card, zone, eff, context = {}) {
  const def = getCardDef(card.id);
  if (!def || !eff || def.cannotPlayManually || (zone === 'monsters' && isMonsterEffectNegated(card))) return false;
  if (def.kind === 'trap' && isTagTrapLocked(state)) return false;
  if (isSummonLockedThisTurn(state, seat) && effectSummonsMonster(eff)) return false;
  if (!checkTagCondition(state, seat, eff, card, context)) return false;
  if (!canTagPayCost(state, seat, eff.cost, card).ok) return false;
  if (!hasTagLegalResolutionTarget(state, seat, eff, card)) return false;
  if (zone === 'hand' && def.kind === 'spell' && !(def.sub || []).includes('field') && !state.teams[teamOf(seat)].spells.some((s) => s === null)) return false;
  return true;
}

export function collectTagEventTriggers(state, eventName, context = {}) {
  const found = [];
  const offList = (eventName === 'destroyed' || eventName === 'flip') && Array.isArray(context.offFieldCards) ? context.offFieldCards
    : eventName === 'tributed' && Array.isArray(context.tributedCards) ? context.tributedCards
    : eventName === 'fieldToGrave' && Array.isArray(context.fieldToGraveCards) ? context.fieldToGraveCards
    : eventName === 'destroyed' && Array.isArray(context.destroyedCards) ? context.destroyedCards : null;
  if (offList) {
    for (const it of offList) {
      if (state.players[it.owner]?.eliminated) continue;
      const itemCtx = eventName === 'destroyed' ? { ...context, destroyedItem: it } : context;
      normalizeCardEffects(getCardDef(it.cardId)).forEach((eff, idx) => {
        if (eff.on === eventName && canTagActivateEffect(state, it.owner, { uid: it.cardUid, id: it.cardId }, 'grave', eff, itemCtx)) found.push({ player: it.owner, cardUid: it.cardUid, cardId: it.cardId, zone: 'grave', slot: -1, effectIndex: idx, mandatory: Boolean(eff.mandatory), speed: eff.speed, context: itemCtx });
      });
    }
    return found;
  }
  const activeT = teamOf(state.active);
  for (const t of [activeT, 1 - activeT]) {
    const b = state.teams[t];
    const items = [...b.monsters.map((c, slot) => ({ c, zone: 'monsters', slot })), ...b.spells.map((c, slot) => ({ c, zone: 'spells', slot })), ...(b.field ? [{ c: b.field, zone: 'field', slot: 0 }] : [])];
    for (const { c, zone, slot } of items) {
      if (!c || !c.faceUp) continue;
      const ctrl = c.controller ?? c.owner;
      if (state.players[ctrl]?.eliminated) continue;
      if (eventName === 'oppSummon') { if (t === teamOf(context.summonPlayer)) continue; }
      else if (context.sourceUid && c.uid !== context.sourceUid && !(eventName === 'equippedBattleDestroy' && c.equipTargetUid === context.sourceUid)) continue;
      const def = getCardDef(c.id);
      if (def?.kind === 'trap' && isTagTrapLocked(state)) continue;
      normalizeCardEffects(def).forEach((eff, idx) => {
        if (eventName === 'standby') { if (!((eff.on === 'standby' && ctrl === state.active) || (eff.on === 'oppStandby' && t !== activeT))) return; }
        else if (eff.on !== eventName) return;
        if (canTagActivateEffect(state, ctrl, c, zone, eff, context)) found.push({ player: ctrl, cardUid: c.uid, cardId: c.id, zone, slot, effectIndex: idx, mandatory: Boolean(eff.mandatory), speed: eff.speed, context });
      });
    }
  }
  return found;
}
