// Quy tắc nhánh Hắc Long & hiệu ứng nâng cao dùng chung cho 1vs1, 2vs2, Deck Builder và AI — thuần Engine (không đụng DOM)

import { getCardDef } from '../data/cards.js';
import { matchesNormalizedFilter, normalizeCardEffects } from './effect_schema.js';

export const isMonsterEffectNegated = (card) => Boolean(card && card.effectsNegatedUntilEndOfTurn);

export function matchesFusionMaterial(cardDef, matSpec) {
  if (!cardDef || !matSpec) return false;
  if (typeof matSpec === 'string') return cardDef.id === matSpec;
  return matchesNormalizedFilter(cardDef, matSpec);
}

export function deckSatisfiesMaterial(mainIds, matSpec) {
  if (!Array.isArray(mainIds) || !matSpec) return false;
  if (typeof matSpec === 'string') return mainIds.includes(matSpec);
  return mainIds.some((id) => matchesFusionMaterial(getCardDef(id), matSpec));
}

export function findMaterialCardIdForDeck(matSpec, pool) {
  if (typeof matSpec === 'string') return matSpec;
  const list = Array.isArray(pool) ? pool : [];
  const hit = list.find((c) => c && c.kind === 'monster' && !(c.sub || []).includes('fusion') && !c.specialSummonOnly && matchesNormalizedFilter(c, matSpec))
    || list.find((c) => c && c.kind === 'monster' && !(c.sub || []).includes('fusion') && matchesNormalizedFilter(c, matSpec));
  return hit?.id || null;
}

const getBoards = (state, is2v2) => (is2v2 ? (state?.teams || []) : (state?.players || []));
const getSideOf = (seat, is2v2) => (is2v2 ? (seat % 2) : seat);

function findMonsterWithSide(state, uid, is2v2) {
  if (!state || !uid) return null;
  const boards = getBoards(state, is2v2);
  for (let side = 0; side < boards.length; side++) {
    const m = (boards[side]?.monsters || []).find((x) => x && x.uid === uid);
    if (m) return { side, card: m };
  }
  return null;
}

export function isOwnCardUid(state, seat, uid, is2v2 = false) {
  if (!state || !uid) return false;
  const side = getSideOf(seat, is2v2);
  const b = getBoards(state, is2v2)[side];
  if (b) {
    if ((b.monsters || []).some((m) => m?.uid === uid)) return true;
    if ((b.spells || []).some((s) => s?.uid === uid)) return true;
    if (b.field?.uid === uid) return true;
  }
  const seats = is2v2 ? (side === 0 ? [0, 2] : [1, 3]) : [seat];
  return seats.some((s) => (state.players?.[s]?.grave || []).some((g) => g?.uid === uid));
}

export function hasEffectDestructionImmunity(state, monsterCard, monSide, destroyerSide, is2v2 = false) {
  if (!monsterCard || !monsterCard.faceUp || monSide === destroyerSide) return false;
  const def = getCardDef(monsterCard.id);
  if (def?.immuneToOppEffectDestroy && !isMonsterEffectNegated(monsterCard)) return true;
  for (const b of getBoards(state, is2v2)) {
    for (const s of b?.spells || []) {
      if (s && s.faceUp && s.equipTargetUid === monsterCard.uid && getCardDef(s.id)?.equipImmuneToOppEffectDestroy) return true;
    }
  }
  return false;
}

export function tryBanishDragonLordProtection(state, defenderSide, monsterCard, events, is2v2 = false) {
  if (!state || !monsterCard || !monsterCard.faceUp) return false;
  const def = getCardDef(monsterCard.id);
  if (!(def?.tribe || []).includes('than_thoai')) return false;
  const ctrl = monsterCard.controller ?? monsterCard.owner;
  const seats = is2v2
    ? [ctrl, (ctrl + 2) % 4].filter((s, i, a) => a.indexOf(s) === i && (s % 2) === defenderSide)
    : [defenderSide];
  for (const s of seats) {
    const pl = state.players?.[s];
    if (!pl || pl.eliminated) continue;
    const gIdx = (pl.grave || []).findIndex((g) => getCardDef(g.id)?.graveProtectTribeDestroy === 'than_thoai');
    if (gIdx === -1) continue;
    const [prot] = pl.grave.splice(gIdx, 1);
    const ownerSeat = prot.owner ?? s;
    state.players[ownerSeat].banished.push(prot);
    events.push({ type: 'CARD_BANISHED', player: s, owner: ownerSeat, cardUid: prot.uid, cardId: prot.id, reason: 'DRAGON_LORD_PROTECT' });
    events.push({ type: 'DESTRUCTION_PREVENTED', player: s, cardUid: monsterCard.uid, cardId: monsterCard.id, byCardId: prot.id });
    return true;
  }
  return false;
}

export function isBattleSealBlocking(state, responderPlayer, is2v2 = false) {
  const bc = state?.battleContext;
  if (!bc) return false;
  const respSide = getSideOf(responderPlayer, is2v2);
  for (const uid of [bc.attackerUid, bc.targetUid]) {
    if (!uid) continue;
    const loc = findMonsterWithSide(state, uid, is2v2);
    if (loc && loc.card.faceUp && !isMonsterEffectNegated(loc.card) && getCardDef(loc.card.id)?.sealOppDuringBattle && loc.side !== respSide) {
      return true;
    }
  }
  return false;
}

export function playerHasNoFieldCards(state, seat, is2v2 = false) {
  const b = getBoards(state, is2v2)[getSideOf(seat, is2v2)];
  if (!b) return false;
  return (b.monsters || []).every((m) => !m) && (b.spells || []).every((s) => !s) && !b.field;
}

export function canActivateTrapFromHand(state, seat, def, is2v2 = false, trapLocked = false) {
  return Boolean(def && def.kind === 'trap' && def.activatableFromHandIfNoFieldCards && !trapLocked && playerHasNoFieldCards(state, seat, is2v2));
}

export function hasDoubleMonsterAttackEquip(state, attacker, is2v2 = false, trapLocked = false) {
  if (!state || !attacker) return false;
  const aDef = getCardDef(attacker.id);
  const trapImmune = Boolean(aDef?.trapImmune && !isMonsterEffectNegated(attacker));
  for (const b of getBoards(state, is2v2)) {
    for (const s of b?.spells || []) {
      if (!s || !s.faceUp || s.equipTargetUid !== attacker.uid) continue;
      const sDef = getCardDef(s.id);
      if (!sDef?.grantsDoubleMonsterAttack) continue;
      if (sDef.kind === 'trap' && (trapLocked || trapImmune)) continue;
      return true;
    }
  }
  return false;
}

export function getEquippedCardsOfMonster(state, monUid, is2v2 = false) {
  if (!state || !monUid) return [];
  return getBoards(state, is2v2).flatMap((b) => (b?.spells || []).filter((s) => s && s.faceUp && s.equipTargetUid === monUid));
}

export const getSelfEquipCards = (state, seat, is2v2 = false) =>
  (getBoards(state, is2v2)[getSideOf(seat, is2v2)]?.spells || []).filter((s) => s && s.faceUp && Boolean(s.equipTargetUid));

export function canPayHacLongCost(state, seat, cost, sourceCard, is2v2 = false) {
  if (!cost) return true;
  const pl = state.players?.[seat];
  if (!pl) return false;
  if (cost.discard && cost.discardFilter) {
    const elig = (pl.hand || []).filter((c) => c.uid !== sourceCard?.uid && matchesNormalizedFilter(getCardDef(c.id), cost.discardFilter));
    if (elig.length < cost.discard) return false;
  }
  if (cost.sendEquippedToGrave) {
    if (!sourceCard || getEquippedCardsOfMonster(state, sourceCard.uid, is2v2).length < cost.sendEquippedToGrave) return false;
  }
  if (cost.sendSelfEquipToGrave) {
    if (getSelfEquipCards(state, seat, is2v2).length < cost.sendSelfEquipToGrave) return false;
  }
  return true;
}

export function filterCostDiscardCandidates(pl, pending) {
  const chosen = new Set(pending?.selectedUids || []);
  const srcUid = pending?.activation?.cardUid;
  const flt = pending?.discardFilter || null;
  const raw = (pl?.hand || []).filter((c) => c.uid !== srcUid && !chosen.has(c.uid) && (!flt || matchesNormalizedFilter(getCardDef(c.id), flt)));
  if (pending?.requireRemainingHandMatch && !pending?.deckHasMatch) {
    return raw.filter((c) => (pl?.hand || []).some((h) => h.uid !== c.uid && h.uid !== srcUid && matchesNormalizedFilter(getCardDef(h.id), pending.requireRemainingHandMatch)));
  }
  return raw;
}

export function filterCostFieldGraveCandidates(state, seat, pending, is2v2 = false) {
  const chosen = new Set(pending?.selectedUids || []);
  if (pending?.filterMode === 'equippedToSelf') {
    return getEquippedCardsOfMonster(state, pending.sourceUid, is2v2).filter((c) => !chosen.has(c.uid));
  }
  if (pending?.filterMode === 'anySelfEquip') {
    return getSelfEquipCards(state, seat, is2v2).filter((c) => !chosen.has(c.uid));
  }
  const b = getBoards(state, is2v2)[getSideOf(seat, is2v2)];
  return [...(b?.monsters || []), ...(b?.spells || []), b?.field].filter((c) => c && c.uid !== pending?.excludeUid && !chosen.has(c.uid));
}

export function checkHacLongCondition(state, seat, cond, sourceCard, context, is2v2 = false) {
  if (!cond) return true;
  const side = getSideOf(seat, is2v2);
  const myB = getBoards(state, is2v2)[side];
  const pl = state.players?.[seat];
  if (cond.hasSeriesFaceUp) {
    if (!(myB?.monsters || []).some((m) => m && m.faceUp && getCardDef(m.id)?.series === cond.hasSeriesFaceUp)) return false;
  }
  if (Number.isFinite(cond.minDeckCards) && (pl?.deck?.length || 0) < cond.minDeckCards) return false;
  if (cond.destroyedByBattle && context?.destroyedItem?.reason !== 'BATTLE') return false;
  if (cond.destroyedByBattleOrOppEffect) {
    const it = context?.destroyedItem;
    if (!it || (it.reason !== 'BATTLE' && !(it.reason === 'EFFECT' && it.byOpponent === true))) return false;
  }
  if (cond.battledThisTurn && !sourceCard?.battledThisTurn) return false;
  if (cond.respondTargetsOwnCard) {
    const top = state.chain?.[state.chain.length - 1];
    if (!top || getSideOf(top.player, is2v2) === side) return false;
    if (!(top.targets || []).some((uid) => isOwnCardUid(state, seat, uid, is2v2))) return false;
  }
  return true;
}

export function hasHacLongResolutionTarget(state, seat, effect, sourceCard, is2v2 = false) {
  const pl = state.players?.[seat];
  const myB = getBoards(state, is2v2)[getSideOf(seat, is2v2)];
  if (!pl || !myB) return false;
  const hasMonSlot = myB.monsters.some((m) => m === null) || Boolean(effect?.cost?.tributeSelf);
  for (const op of effect?.do || []) {
    if (op.op === 'specialSummonFromDeck') {
      if (!hasMonSlot) return false;
      const deckHas = pl.deck.some((c) => matchesNormalizedFilter(getCardDef(c.id), op.filter));
      if (!op.includeHand) {
        if (!deckHas) return false;
      } else if (!deckHas) {
        const discFlt = effect.cost?.discardFilter || null;
        const canStillSummon = pl.hand.some((d) =>
          d.uid !== sourceCard?.uid && (!discFlt || matchesNormalizedFilter(getCardDef(d.id), discFlt))
          && pl.hand.some((h) => h.uid !== d.uid && h.uid !== sourceCard?.uid && matchesNormalizedFilter(getCardDef(h.id), op.filter))
        );
        if (!canStillSummon) return false;
      }
    } else if (op.op === 'sendHandOrDeckToGrave') {
      const hasSend = pl.hand.some((c) => c.uid !== sourceCard?.uid && matchesNormalizedFilter(getCardDef(c.id), op.filter))
        || pl.deck.some((c) => matchesNormalizedFilter(getCardDef(c.id), op.filter));
      if (!hasSend) return false;
      if (op.thenSearchFilter && !pl.deck.some((c) => matchesNormalizedFilter(getCardDef(c.id), op.thenSearchFilter))) return false;
    } else if (op.op === 'equipMonsterSelf') {
      if (!myB.spells.some((s) => s === null)) return false;
    } else if (op.op === 'returnGraveToDeckAndRecoverSelf') {
      if (!sourceCard || !pl.grave.some((g) => g.uid === sourceCard.uid)) return false;
    }
  }
  return true;
}

export function getExtraActivationActions(state, seat, is2v2, { canActivateFn, trapLocked, inMain, inBattle, isChain, minSpeed = 1, context = {} }) {
  const pl = state.players?.[seat];
  const myB = getBoards(state, is2v2)[getSideOf(seat, is2v2)];
  if (!pl || !myB || pl.eliminated) return [];
  const out = [];
  const isDmg = state.battleStep === 'DAMAGE';

  // 1. Mộ bài (Ignition, ví dụ Trứng Rồng Dạ Trạch eff2) & Quái trên tay (Hắc Thiết Long eff0)
  if (!isChain && inMain && state.active === seat && minSpeed <= 1) {
    (pl.grave || []).forEach((c, idx) => {
      normalizeCardEffects(getCardDef(c.id)).forEach((eff, effectIndex) => {
        if (eff.zone === 'grave' && eff.on === 'ignition' && canActivateFn(state, seat, c, 'grave', eff, context)) {
          out.push({ type: 'ACTIVATE_EFFECT', player: seat, cardUid: c.uid, zone: 'grave', slot: idx, effectIndex });
        }
      });
    });
    (pl.hand || []).forEach((c, idx) => {
      const def = getCardDef(c.id);
      if (def?.kind !== 'monster') return;
      normalizeCardEffects(def).forEach((eff, effectIndex) => {
        if (eff.zone === 'handOrField' && eff.on === 'ignition' && canActivateFn(state, seat, c, 'hand', eff, context)) {
          out.push({ type: 'ACTIVATE_EFFECT', player: seat, cardUid: c.uid, zone: 'hand', slot: idx, effectIndex });
        }
      });
    });
  }

  // 2. Bẫy Liên Tục ngửa có hiệu ứng Speed 2 (Hắc Long Trở Lại) & Bẫy kích hoạt từ tay khi sân trống (Phong Ấn Thần Lực)
  if (!trapLocked && (isChain || ((inMain || inBattle) && state.active === seat))) {
    (myB.spells || []).forEach((s, slot) => {
      if (!s || !s.faceUp) return;
      const def = getCardDef(s.id);
      if (def?.kind !== 'trap') return;
      normalizeCardEffects(def).forEach((eff, effectIndex) => {
        if (eff.zone !== 'spellsFaceUp' || eff.on !== 'quick') return;
        if (eff.speed < minSpeed || (isDmg && !eff.damageStepOk)) return;
        if (canActivateFn(state, seat, s, 'spells', eff, context)) {
          out.push({ type: 'ACTIVATE_EFFECT', player: seat, cardUid: s.uid, zone: 'spells', slot, effectIndex });
        }
      });
    });
    (pl.hand || []).forEach((c, slot) => {
      const def = getCardDef(c.id);
      if (!canActivateTrapFromHand(state, seat, def, is2v2, trapLocked)) return;
      normalizeCardEffects(def).forEach((eff, effectIndex) => {
        if (eff.on !== 'activate' || eff.speed < minSpeed || (isDmg && !eff.damageStepOk)) return;
        if (canActivateFn(state, seat, c, 'hand', eff, context)) {
          out.push({ type: 'ACTIVATE_EFFECT', player: seat, cardUid: c.uid, zone: 'hand', slot, effectIndex });
        }
      });
    });
  }
  return out;
}
