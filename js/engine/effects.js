// Tính chỉ số Aura động, kiểm tra điều kiện/chi phí/mục tiêu và thực thi toàn bộ thao tác hiệu ứng

import { getCardDef } from '../data/cards.js';
import { shuffleArray } from './rng.js';
import { PLAYER_COUNT, banishCard, checkVictoryByLP, destroyAttachedEquips, findFieldCard, sendMonsterToGrave, sendSpellOrFieldToGrave } from './state.js';
import { drawCard } from './phases.js';
import { startFusionSummonPending, startMiracleFusionPending, startRitualSummonPending } from './special_summon.js';
import { getActiveSoulExchangeMonsters, hasSameEquipAttached, isEquipSpellDef, markMonsterSummonedThisTurn } from './card_mechanics.js';
import { checkNormalizedCondition, computeContinuousStatBonus, isProtectedFromDestruction, matchesNormalizedFilter, normalizeEffect, sumCardModifiers } from './effect_schema.js';
import { executeExtendedOp, findAnyCardByUid, isImmuneToSpellTrap } from './effect_ops_ext.js';
import { isTribeTargetProtected } from './board_hooks.js';
import { applyOnEquipHooks, executeChangePositionOp, executeSpecialSummonOp, isMonsterRevivable } from './position_pending.js';
import { startReorderTopDeckPending } from './exodia_rules.js';
import { canPayHacLongCost, checkHacLongCondition, hasEffectDestructionImmunity, tryBanishDragonLordProtection } from './hac_long_rules.js';

export function getEffectiveStats(state, card) {
  const def = card ? getCardDef(card.id) : null;
  if (!def) return { atk: 0, def: 0, piercing: false };
  const mods = sumCardModifiers(card.modifiers);
  const baseAtk = card.isTrapMonster && card.trapMonsterStats ? card.trapMonsterStats.atk : (def.atk || 0);
  const baseDef = card.isTrapMonster && card.trapMonsterStats ? card.trapMonsterStats.def : (def.def || 0);
  const atk = baseAtk + mods.atk, defense = baseDef + mods.def, piercing = Boolean(def.piercing) || mods.piercing;
  const loc = state ? findFieldCard(state, card.uid) : null;
  if (!loc || loc.zone !== 'monsters' || !card.faceUp) {
    return { atk: Math.max(0, atk), def: Math.max(0, defense), piercing };
  }
  const bonus = computeContinuousStatBonus(state, card, def, loc.playerIndex, getCardDef);
  return { atk: Math.max(0, atk + bonus.atk), def: Math.max(0, defense + bonus.def), piercing: piercing || bonus.piercing };
}

export const matchesCardFilter = (cardDef, filter) => matchesNormalizedFilter(cardDef, filter);
export const checkEffectCondition = (state, playerIndex, effect, sourceCard, context = {}) =>
  checkNormalizedCondition(state, playerIndex, effect, sourceCard, context, getCardDef)
  && checkHacLongCondition(state, playerIndex, effect?.condition, sourceCard, context, false);

export function getValidTargets(state, playerIndex, spec, sourceUid = null, isRevive = false, sourceDef = null) {
  if (!spec) return [];
  const srcCard = sourceUid ? findAnyCardByUid(state, sourceUid) : null;
  const srcDef = sourceDef || (srcCard ? getCardDef(srcCard.id) : null);
  const sides = spec.side === 'self' ? [playerIndex] : spec.side === 'opp' ? [1 - playerIndex] : [0, 1];
  const out = [];
  for (const p of sides) {
    const pl = state.players[p];
    const pushMon = (m) => {
      if (!m || (spec.excludeSelf && m.uid === sourceUid) || (spec.faceUp && !m.faceUp) || (spec.faceDown && m.faceUp) || (spec.position && m.position !== spec.position)) return;
      const mDef = getCardDef(m.id);
      if (isImmuneToSpellTrap(m, mDef, srcDef) || isTribeTargetProtected(state, m, mDef)) return;
      if (isEquipSpellDef(srcDef) && hasSameEquipAttached(state, m, srcDef.id, false)) return;
      if (spec.noDuplicateSpellBuff && srcDef?.kind === 'spell' && m.modifiers.some((x) => x.sourceKind === 'spell' && x.sourceCardId === srcDef.id && ((x.atk || 0) > 0 || (x.def || 0) > 0))) return;
      if (!matchesNormalizedFilter(mDef, spec)) return;
      const effAtk = getEffectiveStats(state, m).atk;
      if (Number.isFinite(spec.maxAtk) && effAtk > spec.maxAtk) return;
      if (spec.maxAtkOppLp && effAtk > pl.lp) return;
      if (spec.origAtkLessThanSourceAtk && (!srcCard || (mDef?.atk ?? Infinity) >= getEffectiveStats(state, srcCard).atk)) return;
      out.push({ uid: m.uid, playerIndex: p, zone: 'monsters' });
    };
    const pushST = (s, zone) => {
      if (!s || s.uid === sourceUid || (spec.faceUp && !s.faceUp) || (spec.faceDown && s.faceUp)) return;
      out.push({ uid: s.uid, playerIndex: p, zone });
    };
    if (spec.zone === 'monster') {
      for (const m of pl.monsters) pushMon(m);
    } else if (spec.zone === 'spellTrap' || spec.zone === 'spellTrapField') {
      for (const s of pl.spells) pushST(s, 'spells');
      if (spec.zone === 'spellTrapField') pushST(pl.field, 'field');
    } else if (spec.zone === 'anyField') {
      for (const m of pl.monsters) pushMon(m);
      for (const s of pl.spells) pushST(s, 'spells');
      pushST(pl.field, 'field');
    } else if (spec.zone === 'grave') {
      for (const g of pl.grave) {
        if (spec.excludeSelf && g.uid === sourceUid) continue;
        const gDef = getCardDef(g.id);
        if (isRevive && !isMonsterRevivable(g, gDef)) continue;
        if (spec.usedAsFusionMaterial && !g.usedAsFusionMaterial) continue;
        if (matchesNormalizedFilter(gDef, spec)) out.push({ uid: g.uid, playerIndex: p, zone: 'grave' });
      }
    }
  }
  return out;
}

export function canPayCost(state, playerIndex, cost, sourceCard) {
  if (!cost) return true;
  const pl = state.players[playerIndex];
  if (cost.lp && pl.lp <= cost.lp) return false;
  if (cost.discard && pl.hand.filter((c) => c.uid !== sourceCard?.uid).length < cost.discard) return false;
  if (cost.discardSelf && (!sourceCard || !pl.hand.some((c) => c.uid === sourceCard.uid))) return false;
  if (cost.tributeSelf && (!sourceCard || !findFieldCard(state, sourceCard.uid))) return false;
  if (cost.tributeMonsters) {
    const elig = [...pl.monsters, ...getActiveSoulExchangeMonsters(state, playerIndex, false)].filter((m) => m && (!cost.excludeSelf || m.uid !== sourceCard?.uid) && (!Number.isFinite(cost.maxAtk) || (m.faceUp && getEffectiveStats(state, m).atk <= cost.maxAtk)));
    if (elig.length < cost.tributeMonsters) return false;
  }
  if (cost.sendOtherFieldCardToGrave && [...pl.monsters, ...pl.spells, pl.field].filter((c) => c && c.uid !== sourceCard?.uid).length < cost.sendOtherFieldCardToGrave) return false;
  return canPayHacLongCost(state, playerIndex, cost, sourceCard, false);
}

export function specialSummonCard(state, playerIndex, card, from, position, events) {
  const def = card ? getCardDef(card.id) : null;
  if ((from === 'grave' || from === 'banished') && !isMonsterRevivable(card, def)) return false;
  const pl = state.players[playerIndex], slot = pl.monsters.findIndex((m) => m === null);
  if (slot === -1) return false;
  const isSet = position === 'SET';
  Object.assign(card, {
    faceUp: !isSet, position: isSet ? 'DEF' : (position || 'ATK'), summonTurn: state.turn,
    setTurn: isSet ? state.turn : null, attacked: false, cannotAttackThisTurn: false, positionChangedTurn: null, equips: [], modifiers: []
  });
  pl.monsters[slot] = card;
  markMonsterSummonedThisTurn(state, playerIndex);
  events.push({ type: 'MONSTER_SUMMONED', player: playerIndex, slot, cardUid: card.uid, cardId: card.id, method: 'SPECIAL', from, position: isSet ? 'SET' : card.position, faceUp: !isSet });
  return true;
}

export function completeDeckSearch(state, playerIndex, cardUid, events) {
  const pl = state.players[playerIndex];
  const idx = pl.deck.findIndex((c) => c.uid === cardUid);
  if (idx === -1) throw new Error(`Không tìm thấy lá tìm kiếm "${cardUid}" trong Bộ bài.`);
  const [card] = pl.deck.splice(idx, 1);
  pl.hand.push(card);
  const shuffled = shuffleArray(pl.deck, state.rngState);
  pl.deck = shuffled.items; state.rngState = shuffled.rngState;
  events.push({ type: 'CARD_SEARCHED', player: playerIndex, cardUid: card.uid, cardId: card.id });
}

function resolveStatTargets(state, link, op, selfIdx, oppIdx, targetUid) {
  if (op.scope === 'self') return [findFieldCard(state, link.cardUid)?.card].filter(Boolean);
  if (op.scope === 'attacker') return [findFieldCard(state, link.context?.attackerUid)?.card].filter((m) => m && m.faceUp);
  if (op.scope === 'battleTarget') return [findFieldCard(state, link.context?.targetUid)?.card].filter((m) => m && m.faceUp);
  if (op.scope === 'summoned') return [findFieldCard(state, link.context?.summonedUid)?.card].filter((m) => m && m.faceUp);
  if (op.scope === 'allSelfMonsters') return state.players[selfIdx].monsters.filter((m) => m && m.faceUp);
  if (op.scope === 'allOppMonsters') return state.players[oppIdx].monsters.filter((m) => m && m.faceUp);
  if (op.scope === 'sameElementOrArchetype') {
    const srcDef = getCardDef(link.cardId);
    return state.players[selfIdx].monsters.filter((m) => {
      if (!m || !m.faceUp) return false;
      const d = getCardDef(m.id);
      return Boolean(d && ((srcDef?.element && d.element === srcDef.element) || (srcDef?.archetype && d.archetype === srcDef.archetype)));
    });
  }
  return [findFieldCard(state, targetUid)?.card].filter((m) => m && m.faceUp);
}

export function executeEffectOp(state, link, op, events) {
  const selfIdx = link.player, oppIdx = 1 - selfIdx;
  const targetUid = link.targets?.[0] || null;

  switch (op.op) {
    case 'draw': {
      const pIdx = op.side === 'opp' ? oppIdx : selfIdx;
      for (let i = 0; i < (op.count || 1); i++) if (!drawCard(state, pIdx, events, 'EFFECT')) return;
      const needDiscard = op.thenDiscard || (Number.isFinite(op.discardIfHandOver) && state.players[pIdx].hand.length > op.discardIfHandOver ? 1 : 0);
      if (needDiscard > 0 && state.players[pIdx].hand.length > 0) {
        state.pending = { type: 'SELECT_EFFECT_DISCARD', player: pIdx, count: needDiscard };
        events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
      }
      return;
    }
    case 'damage': {
      const pIdx = op.side === 'self' ? selfIdx : oppIdx;
      const before = state.players[pIdx].lp;
      state.players[pIdx].lp = Math.max(0, before - op.amount);
      events.push({ type: 'LP_CHANGED', player: pIdx, delta: -op.amount, before, lp: state.players[pIdx].lp, reason: 'EFFECT_DAMAGE' });
      checkVictoryByLP(state, events);
      return;
    }
    case 'heal': {
      const pIdx = op.side === 'opp' ? oppIdx : selfIdx;
      const before = state.players[pIdx].lp;
      state.players[pIdx].lp = before + op.amount;
      events.push({ type: 'LP_CHANGED', player: pIdx, delta: op.amount, before, lp: state.players[pIdx].lp, reason: 'EFFECT_HEAL' });
      return;
    }
    case 'destroy': {
      const srcDef = getCardDef(link.cardId);
      const effSpec = link.effectIndex >= 0 ? normalizeEffect((srcDef?.effects || [])[link.effectIndex], srcDef)?.targets : null;
      const isTargeted = !op.scope && Boolean(link.targets?.length || targetUid);
      const uids = op.scope === 'oppField' ? [state.players[oppIdx].field?.uid]
        : op.scope === 'summoned' ? [link.context?.summonedUid]
        : op.scope === 'attacker' ? [link.context?.attackerUid]
        : op.scope === 'allOppMonsters' ? state.players[oppIdx].monsters.filter(Boolean).map((m) => m.uid)
        : op.scope === 'allOppAttackMonsters' ? state.players[oppIdx].monsters.filter((m) => m && m.faceUp && m.position === 'ATK').map((m) => m.uid)
        : op.scope === 'allOppFaceUpMonsters' ? state.players[oppIdx].monsters.filter((m) => m && m.faceUp).map((m) => m.uid)
        : op.scope === 'allOppSpellTraps' ? [...state.players[oppIdx].spells.filter(Boolean).map((s) => s.uid), state.players[oppIdx].field?.uid]
        : (link.targets?.length ? link.targets : [targetUid]);
      uids.filter(Boolean).forEach((uid, idx) => {
        const loc = findFieldCard(state, uid);
        if (!loc) return;
        const spec = isTargeted ? (effSpec?.[idx] || effSpec?.[0]) : null;
        if (spec?.faceUp && !loc.card.faceUp) return;
        if (spec?.faceDown && loc.card.faceUp) return;
        if (spec?.position && loc.zone === 'monsters' && loc.card.position !== spec.position) return;
        if (spec?.origAtkLessThanSourceAtk && loc.zone === 'monsters') { const sc = findFieldCard(state, link.cardUid)?.card; if (!sc || (getCardDef(loc.card.id)?.atk ?? Infinity) >= getEffectiveStats(state, sc).atk) return; }
        if (loc.zone === 'monsters' && (isImmuneToSpellTrap(loc.card, getCardDef(loc.card.id), srcDef) || hasEffectDestructionImmunity(state, loc.card, loc.playerIndex, selfIdx, false))) return;
        if (loc.zone === 'monsters' && tryBanishDragonLordProtection(state, loc.playerIndex, loc.card, events, false)) return;
        if (loc.zone !== 'monsters' && isProtectedFromDestruction(state, loc.playerIndex, loc.card, loc.zone)) return;
        if (loc.zone === 'monsters') {
          const dead = sendMonsterToGrave(state, loc.playerIndex, loc.slot, events, 'EFFECT');
          if (dead) (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner, reason: 'EFFECT', byOpponent: loc.playerIndex !== selfIdx });
        } else sendSpellOrFieldToGrave(state, loc.playerIndex, loc.zone, loc.slot, events, 'EFFECT');
      });
      return;
    }
    case 'banish': {
      if (!targetUid) return;
      const loc = findFieldCard(state, targetUid);
      const srcDef = getCardDef(link.cardId);
      const spec = link.effectIndex >= 0 ? normalizeEffect((srcDef?.effects || [])[link.effectIndex], srcDef)?.targets?.[0] : null;
      if (loc && ((spec?.faceUp && !loc.card.faceUp) || (spec?.faceDown && loc.card.faceUp))) return;
      if (loc?.zone === 'monsters' && isImmuneToSpellTrap(loc.card, getCardDef(loc.card.id), srcDef)) return;
      const prevPos = loc?.card?.position || 'ATK', prevOwner = loc?.card?.owner;
      if (banishCard(state, targetUid, events, 'EFFECT') && op.untilEndPhase && loc?.zone === 'monsters') {
        (state.tempBanished ||= []).push({ uid: targetUid, owner: prevOwner, position: prevPos });
      }
      return;
    }
    case 'modifyStat': {
      const srcDef = getCardDef(link.cardId), srcKind = srcDef?.kind || null;
      const mod = { atk: op.atk || 0, def: op.def || 0, duration: op.duration || 'endOfTurn', ...(op.duration === 'untilOppTurnEnd' ? { expiresOnEndOfSide: oppIdx } : {}), sourceUid: link.cardUid, sourceCardId: link.cardId, sourceKind: srcKind };
      const isSpellBuff = srcKind === 'spell' && (mod.atk > 0 || mod.def > 0);
      for (const m of resolveStatTargets(state, link, op, selfIdx, oppIdx, targetUid)) {
        if (isImmuneToSpellTrap(m, getCardDef(m.id), srcDef)) continue;
        if (isSpellBuff && m.modifiers.some((x) => x.sourceKind === 'spell' && x.sourceCardId === link.cardId && ((x.atk || 0) > 0 || (x.def || 0) > 0))) continue;
        m.modifiers.push({ ...mod });
        events.push({ type: 'STAT_MODIFIED', player: selfIdx, cardUid: m.uid, cardId: m.id, atk: mod.atk, def: mod.def });
      }
      return;
    }
    case 'setFlag': {
      const card = findFieldCard(state, link.cardUid)?.card; if (card && op.flag) card[op.flag] = op.value;
      return;
    }
    case 'protectZone': (state.zoneProtections ||= []).push({ player: selfIdx, scope: op.scope, duration: op.duration || 'endOfTurn' }); return;
    case 'returnToHand': {
      const gIdx = targetUid ? state.players[selfIdx].grave.findIndex((c) => c.uid === targetUid) : -1;
      if (gIdx === -1) return;
      const [card] = state.players[selfIdx].grave.splice(gIdx, 1); state.players[selfIdx].hand.push(card);
      events.push({ type: 'CARD_SEARCHED', player: selfIdx, cardUid: card.uid, cardId: card.id }); return;
    }
    case 'setTrapFromGrave': {
      const pl = state.players[selfIdx], slot = pl.spells.findIndex((s) => s === null), gIdx = targetUid ? pl.grave.findIndex((c) => c.uid === targetUid) : -1;
      if (slot === -1 || gIdx === -1) return;
      const [card] = pl.grave.splice(gIdx, 1); card.faceUp = false; card.setTurn = state.turn; pl.spells[slot] = card;
      events.push({ type: 'CARD_SET', player: selfIdx, zone: 'spells', slot, cardUid: card.uid, cardId: card.id }); return;
    }
    case 'negate': {
      const targetLink = state.resolvingChain?.find((l) => l.linkNumber === link.negateLinkNumber);
      if (!targetLink) return;
      targetLink.negated = true;
      events.push({ type: 'CHAIN_LINK_NEGATED', player: selfIdx, targetLinkNumber: targetLink.linkNumber, cardId: targetLink.cardId });
      if (op.destroy) {
        const loc = findFieldCard(state, targetLink.cardUid);
        if (loc) {
          if (loc.zone === 'monsters') {
            const dead = sendMonsterToGrave(state, loc.playerIndex, loc.slot, events, 'NEGATED');
            if (dead) (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner });
          } else sendSpellOrFieldToGrave(state, loc.playerIndex, loc.zone, loc.slot, events, 'NEGATED');
        }
      }
      return;
    }
    case 'equip': {
      const eqLoc = findFieldCard(state, link.cardUid), monLoc = targetUid ? findFieldCard(state, targetUid) : null;
      if (!eqLoc || !monLoc || monLoc.zone !== 'monsters' || !monLoc.card.faceUp) {
        if (eqLoc) sendSpellOrFieldToGrave(state, eqLoc.playerIndex, eqLoc.zone, eqLoc.slot, events, 'EFFECT');
        return;
      }
      eqLoc.card.equipTargetUid = monLoc.card.uid;
      if (!monLoc.card.equips.includes(eqLoc.card.uid)) monLoc.card.equips.push(eqLoc.card.uid);
      events.push({ type: 'CARD_EQUIPPED', player: selfIdx, equipUid: eqLoc.card.uid, equipId: eqLoc.card.id, targetUid: monLoc.card.uid });
      applyOnEquipHooks(state, eqLoc.card, monLoc.card, events);
      return;
    }
    case 'specialSummon':
      executeSpecialSummonOp(state, selfIdx, op, targetUid, events, specialSummonCard, matchesNormalizedFilter, startFusionSummonPending, startRitualSummonPending, startMiracleFusionPending);
      return;
    case 'search': {
      const matches = state.players[selfIdx].deck.filter((c) => matchesNormalizedFilter(getCardDef(c.id), op.filter));
      if (matches.length === 0) { events.push({ type: 'SEARCH_EMPTY', player: selfIdx, cardUid: link.cardUid, cardId: link.cardId }); return; }
      const candidates = matches.map((c) => ({ uid: c.uid, id: c.id })).sort((a, b) => a.id.localeCompare(b.id));
      state.pending = { type: 'SELECT_SEARCH', player: selfIdx, cardUids: candidates.map((c) => c.uid), candidates, thenDiscardNonPiece: Boolean(op.thenDiscardNonPiece) };
      events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
      return;
    }
    case 'reorderTopDeck':
      startReorderTopDeckPending(state, selfIdx, op.count || 2, events);
      return;
    case 'changePosition':
      executeChangePositionOp(state, selfIdx, link, op, targetUid, events);
      return;
    case 'win':
      state.winner = selfIdx; state.winReason = op.reason || 'SPECIAL_WIN';
      events.push({ type: 'GAME_OVER', winner: selfIdx, reason: state.winReason });
      return;
    default:
      executeExtendedOp(state, link, op, events, { getEffectiveStats, specialSummonCard });
      return;
  }
}
