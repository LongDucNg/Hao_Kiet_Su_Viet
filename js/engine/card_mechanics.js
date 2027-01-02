// Cơ chế dùng chung cho 1vs1 và 2vs2: Cost Down, Hải Mã 2 hiến tế, Hoán Hồn Đoạt Xá, Thiên Kiếm 3 lượt, Thiết Thuẫn, Dã Tâm, Dã Đao, Linh Cầu, Miracle Fusion & Multi-Ritual

import { getCardDef } from '../data/cards.js';
import { matchesNormalizedFilter } from './effect_schema.js';
import { hasDoubleMonsterAttackEquip, isMonsterEffectNegated, matchesFusionMaterial } from './hac_long_rules.js';

export function getEffectiveMonsterLevel(state, playerIndex, cardDef) {
  if (!cardDef || !Number.isFinite(cardDef.level)) return 0;
  const red = state?.handLevelReduction?.[playerIndex] || 0;
  return Math.max(1, cardDef.level - red);
}

export function getRequiredTributesForState(state, playerIndex, cardDef, isSet = false) {
  if (!cardDef || typeof cardDef !== 'object') return 0;
  if (!isSet && cardDef.noTributeIfFaceUpId) {
    const mons = state?.mode === '2v2' ? state.teams?.[playerIndex % 2]?.monsters : state?.players?.[playerIndex]?.monsters;
    if ((mons || []).some((m) => m && m.faceUp && m.id === cardDef.noTributeIfFaceUpId)) return 0;
  }
  if (Number.isFinite(cardDef.requiredTributes)) return cardDef.requiredTributes;
  if (cardDef.divine && !cardDef.specialSummonOnly) return 3;
  const lv = getEffectiveMonsterLevel(state, playerIndex, cardDef);
  return (!Number.isFinite(lv) || lv <= 4) ? 0 : (lv <= 6 ? 1 : 2);
}

export function getTributeWeight(monsterCard, summonDef) {
  if (!monsterCard?.faceUp || !summonDef || Number.isFinite(summonDef.requiredTributes) || summonDef.divine) return 1;
  const mDef = getCardDef(monsterCard.id);
  return (mDef?.doubleTributeElement && !isMonsterEffectNegated(monsterCard) && mDef.doubleTributeElement === summonDef.element) ? 2 : 1;
}

export function isCardImmuneToSource(targetCard, targetDef, sourceDef) {
  if (!targetCard?.faceUp || !targetDef || !sourceDef) return false;
  return (targetDef.divine && (sourceDef.kind === 'spell' || sourceDef.kind === 'trap'))
    || (targetDef.trapImmune && !isMonsterEffectNegated(targetCard) && sourceDef.kind === 'trap');
}

export const isBattlePhaseLocked = (state) => Boolean(state?.battlePhaseLockedThisTurn);

export function getActiveSoulExchangeMonsters(state, playerIndex, is2v2 = false) {
  const list = state?.soulExchangeTargets || [];
  if (list.length === 0) return [];
  const oppMons = is2v2 ? (state.teams?.[1 - (playerIndex % 2)]?.monsters || []) : (state.players?.[1 - playerIndex]?.monsters || []);
  const out = [];
  for (const entry of list) {
    if (entry.player !== playerIndex) continue;
    const hit = oppMons.find((m) => m && m.uid === entry.targetUid);
    if (hit && !out.some((x) => x.uid === hit.uid)) out.push(hit);
  }
  return out;
}

export function consumeSoulExchangeUid(state, uid) {
  if (!Array.isArray(state?.soulExchangeTargets) || !uid) return;
  state.soulExchangeTargets = state.soulExchangeTargets.filter((e) => e.targetUid !== uid);
}

export function canSummonWithTributes(state, playerIndex, summonDef, is2v2 = false, isSet = false) {
  const req = getRequiredTributesForState(state, playerIndex, summonDef, isSet);
  const myMons = is2v2 ? (state.teams?.[playerIndex % 2]?.monsters || []) : (state.players?.[playerIndex]?.monsters || []);
  const hasEmptySlot = myMons.some((m) => m === null);
  if (req <= 0) return hasEmptySlot;

  const ownElig = myMons.filter((m) => m && !m.cannotTributeForSummon);
  const oppSoul = getActiveSoulExchangeMonsters(state, playerIndex, is2v2);
  const ownWeight = ownElig.reduce((sum, m) => sum + getTributeWeight(m, summonDef), 0);
  const soulWeight = oppSoul.length;
  if (ownWeight + soulWeight < req) return false;
  if (hasEmptySlot) return true;
  // Nếu sân mình đã đầy, bắt buộc phải hiến ít nhất 1 quái của phe mình (không thể chỉ hiến quái đối thủ từ Hoán Hồn!)
  const mandatorySoul = Math.min(soulWeight, req);
  if (mandatorySoul >= req && ownElig.length === 0) return false;
  return ownElig.length > 0 && (req - mandatorySoul >= 1 || ownElig.length >= 1 && soulWeight < req);
}

export function getTributeSelectionPool(state, pending, is2v2 = false) {
  const pIdx = pending.player;
  const myMons = is2v2 ? (state.teams?.[pIdx % 2]?.monsters || []) : (state.players?.[pIdx]?.monsters || []);
  const chosen = new Set(pending.selectedUids || []);
  const card = state.players[pIdx]?.hand?.find((c) => c.uid === pending.cardUid);
  const summonDef = card ? getCardDef(card.id) : null;
  const soulMons = pending.tributeFilter ? [] : getActiveSoulExchangeMonsters(state, pIdx, is2v2).filter((m) => !chosen.has(m.uid));
  const ownMons = myMons.filter((m) => m && !m.cannotTributeForSummon && !chosen.has(m.uid) && (!pending.tributeFilter || matchesNormalizedFilter(getCardDef(m.id), pending.tributeFilter)));

  let curWeight = 0;
  for (const u of chosen) {
    const m = myMons.find((x) => x?.uid === u);
    curWeight += m ? getTributeWeight(m, summonDef) : 1;
  }
  const remWeight = Math.max(1, (pending.required || 1) - curWeight);
  // Nếu còn quái đối thủ từ Hoán Hồn Đoạt Xá: bắt buộc phải dùng khi số lượng hiến tế còn lại <= số quái Hoán Hồn (hoặc nếu chỉ cần 1)
  if (soulMons.length > 0 && remWeight <= soulMons.length) return soulMons;
  // Nếu sân đầy và chưa hiến quái phe mình mà chỉ còn 1 suất -> phải chọn quái phe mình
  const hasEmptySlot = myMons.some((m) => m === null);
  const alreadyOwn = [...chosen].some((u) => myMons.some((x) => x?.uid === u));
  if (!hasEmptySlot && !alreadyOwn && remWeight === 1) return ownMons;
  return [...soulMons, ...ownMons];
}

export function getTributeWeightSum(state, pending, selectedUids, is2v2 = false) {
  const pIdx = pending.player;
  const myMons = is2v2 ? (state.teams?.[pIdx % 2]?.monsters || []) : (state.players?.[pIdx]?.monsters || []);
  const card = state.players[pIdx]?.hand?.find((c) => c.uid === pending.cardUid);
  const summonDef = card ? getCardDef(card.id) : null;
  let sum = 0;
  for (const u of selectedUids) {
    const m = myMons.find((x) => x?.uid === u);
    sum += m ? getTributeWeight(m, summonDef) : 1;
  }
  return sum;
}

export function isAttackBlockedBySwords(state, attackerSide, is2v2 = false) {
  const oppSide = 1 - attackerSide;
  const spells = is2v2 ? (state.teams?.[oppSide]?.spells || []) : (state.players?.[oppSide]?.spells || []);
  return spells.some((s) => s && s.faceUp && (s.swordsTurnsLeft || 0) > 0);
}

export function tickSwordsOnEndPhase(state, endingSide, events, sendSpellFn, is2v2 = false) {
  const oppSide = 1 - endingSide;
  const spells = is2v2 ? (state.teams?.[oppSide]?.spells || []) : (state.players?.[oppSide]?.spells || []);
  for (let slot = 0; slot < spells.length; slot++) {
    const s = spells[slot];
    if (!s || !s.faceUp || !Number.isFinite(s.swordsTurnsLeft) || s.swordsTurnsLeft <= 0) continue;
    s.swordsTurnsLeft -= 1;
    if (s.swordsTurnsLeft <= 0) {
      sendSpellFn(state, oppSide, 'spells', slot, events, 'EFFECT');
    }
  }
}

export function tryNegateByBigShieldGardna(state, link, events, findCardFn, is2v2 = false) {
  const linkDef = getCardDef(link.cardId);
  if (!linkDef || linkDef.kind !== 'spell' || !Array.isArray(link.targets) || link.targets.length !== 1) return false;
  const loc = findCardFn(state, link.targets[0]);
  if (!loc || loc.zone !== 'monsters' || loc.card.faceUp) return false;
  const tDef = getCardDef(loc.card.id);
  if (!tDef?.bigShieldGardna) return false;
  loc.card.faceUp = true;
  loc.card.position = 'DEF';
  const ctrl = is2v2 ? (loc.card.controller ?? loc.card.owner) : loc.playerIndex;
  events.push({
    type: 'MONSTER_FLIPPED', player: ctrl, ...(is2v2 ? { team: loc.teamIndex } : {}),
    slot: loc.slot, cardUid: loc.card.uid, cardId: loc.card.id, reason: 'EFFECT'
  });
  link.negated = true;
  events.push({ type: 'CHAIN_LINK_NEGATED', player: ctrl, targetLinkNumber: link.linkNumber, cardId: link.cardId, negatedBy: loc.card.id });
  return true;
}

export function canMonsterAttackMore(attacker, targetUid, state = null, is2v2 = false, trapLocked = false) {
  if (!attacker) return false;
  const def = getCardDef(attacker.id);
  if (def?.multiAttackAllOppMonsters && !isMonsterEffectNegated(attacker)) {
    if (attacker.attackedDirect) return false;
    if (targetUid === null) return !attacker.attacked && !(attacker.attackedTargetUids?.length > 0);
    return !(attacker.attackedTargetUids || []).includes(targetUid);
  }
  if (state && hasDoubleMonsterAttackEquip(state, attacker, is2v2, trapLocked)) {
    if (attacker.attackedDirect) return false;
    if (targetUid === null) return !attacker.attacked && !(attacker.attackedTargetUids?.length > 0);
    return (attacker.attackedTargetUids?.length || 0) < 2;
  }
  return !attacker.attacked;
}

export function recordMonsterAttacked(attacker, targetUid) {
  if (!attacker) return;
  attacker.attacked = true;
  if (targetUid) (attacker.attackedTargetUids ||= []).push(targetUid);
  else attacker.attackedDirect = true;
}

export function canMonsterSurviveBattle(state, mon, mDef, keyPrefix, findCardFn) {
  if (!mon || !mDef) return false;
  if (mDef.battleDestroyImmune && !isMonsterEffectNegated(mon)) return true;
  if (Array.isArray(mon.battleProtectedByUids) && mon.battleProtectedByUids.length > 0) {
    const alive = mon.battleProtectedByUids.some((u) => {
      const loc = findCardFn(state, u);
      return Boolean(loc && loc.zone === 'monsters' && loc.card.faceUp && !isMonsterEffectNegated(loc.card));
    });
    if (alive) return true;
  }
  if (mDef.battleDestroyImmuneOpt && !isMonsterEffectNegated(mon)) {
    const key = `${keyPrefix}:${mon.uid}:battleImmune`;
    if ((state.usedEffectsThisTurn || []).includes(key)) return false;
    (state.usedEffectsThisTurn ||= []).push(key);
    return true;
  }
  return false;
}

export function shouldKeepModifierAtEndPhase(mod, endingSide) {
  if (!mod) return false;
  if (mod.duration === 'endOfTurn') return false;
  if (mod.duration === 'untilOppTurnEnd' && mod.expiresOnEndOfSide === endingSide) return false;
  return true;
}

export function getRitualMonsterIds(op) {
  if (Array.isArray(op?.monsterIds) && op.monsterIds.length > 0) return op.monsterIds;
  return op?.monsterId ? [op.monsterId] : [];
}

export function getMiracleFusionSources(monsters, grave) {
  const out = [];
  for (const m of monsters || []) if (m) out.push({ uid: m.uid, id: m.id, zone: 'monsters' });
  for (const g of grave || []) {
    if (getCardDef(g.id)?.kind === 'monster') out.push({ uid: g.uid, id: g.id, zone: 'grave' });
  }
  return out;
}

export function canSummonMiracleFusion(monsters, grave, fusionDef) {
  const mats = fusionDef?.materials || [];
  if (mats.length === 0 || fusionDef.contactFusion) return false;
  const sources = getMiracleFusionSources(monsters, grave);
  const hasEmpty = (monsters || []).some((m) => m === null);
  const used = new Set();
  function bt(idx, freed) {
    if (idx === mats.length) return hasEmpty || freed;
    for (const s of sources) {
      if (used.has(s.uid) || !matchesFusionMaterial(getCardDef(s.id), mats[idx])) continue;
      used.add(s.uid);
      if (bt(idx + 1, freed || s.zone === 'monsters')) return true;
      used.delete(s.uid);
    }
    return false;
  }
  return bt(0, false);
}

export function getValidMiracleMaterials(monsters, grave, fusionDef, selectedUids) {
  const mats = fusionDef?.materials || [];
  const nextId = mats[selectedUids.length];
  if (!nextId) return [];
  const chosen = new Set(selectedUids);
  const sources = getMiracleFusionSources(monsters, grave).filter((s) => !chosen.has(s.uid));
  const hasEmpty = (monsters || []).some((m) => m === null);
  const alreadyField = selectedUids.some((u) => (monsters || []).some((m) => m?.uid === u));
  const out = [];
  for (const cand of sources) {
    if (!matchesFusionMaterial(getCardDef(cand.id), nextId)) continue;
    const rest = sources.filter((s) => s.uid !== cand.uid);
    const used = new Set();
    const okRest = (idx, freed) => {
      if (idx === mats.length) return hasEmpty || freed;
      for (const s of rest) {
        if (used.has(s.uid) || !matchesFusionMaterial(getCardDef(s.id), mats[idx])) continue;
        used.add(s.uid);
        if (okRest(idx + 1, freed || s.zone === 'monsters')) return true;
        used.delete(s.uid);
      }
      return false;
    };
    if (okRest(selectedUids.length + 1, alreadyField || cand.zone === 'monsters')) out.push(cand);
  }
  return out;
}

export const isEquipSpellDef = (def) => Boolean(def && def.kind === 'spell' && (def.sub || []).includes('equip'));

export function hasSameEquipAttached(state, monsterCard, equipCardId, is2v2 = false) {
  if (!state || !monsterCard || !equipCardId) return false;
  const spellLists = is2v2 ? (state.teams || []).map((t) => t?.spells || []) : (state.players || []).map((p) => p?.spells || []);
  return spellLists.some((spells) => spells.some((s) => s && s.faceUp && s.id === equipCardId && s.equipTargetUid === monsterCard.uid));
}

export function getDuplicateEquipBlockInfo(state, clickedUid, is2v2 = false) {
  const p = state?.pending;
  if (!p || p.waiting || p.type !== 'SELECT_TARGET' || !clickedUid) return null;
  const equipId = p.activation?.cardId;
  if (!isEquipSpellDef(getCardDef(equipId))) return null;
  if ((p.validTargetUids || []).includes(clickedUid)) return null;
  const monLists = is2v2
    ? (state.teams || []).map((t) => t?.monsters || [])
    : (state.players || []).map((pl) => pl?.monsters || []);
  for (const mons of monLists) {
    const mon = mons.find((m) => m && m.uid === clickedUid && m.faceUp);
    if (mon && hasSameEquipAttached(state, mon, equipId, is2v2)) {
      return { equipId, monsterId: mon.id, monsterUid: mon.uid, allEquipped: false };
    }
  }
  return null;
}

const SUMMON_OPS = new Set(['specialSummon', 'specialSummonFromDeck', 'stealGraveMonster', 'summonAsTrapMonster', 'spawnTokens', 'reviveSelfFromGrave']);
export const markMonsterSummonedThisTurn = (state, seat) => { if (state && typeof seat === 'number') (state.summonedMonsterThisTurn ||= {})[seat] = true; };
export const isSummonLockedThisTurn = (state, seat) => Boolean(state?.summonLockedThisTurn?.[seat]);
export const effectSummonsMonster = (effect) => Boolean((effect?.do || []).some((op) => SUMMON_OPS.has(op?.op)));
