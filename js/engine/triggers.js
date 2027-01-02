// Quét điều kiện kích hoạt Phép/Bẫy/Hiệu ứng, sinh hành động hợp lệ và thu thập Trigger

import { getCardDef } from '../data/cards.js';
import { canPayCost, checkEffectCondition, getEffectiveStats, getValidTargets, matchesCardFilter } from './effects.js';
import { normalizeCardEffects, normalizeEffect } from './effect_schema.js';
import { canPerformFusion, canPerformMiracleFusion, canPerformRitual, getSpecialSummonPendingActions } from './special_summon.js';
import { isTrapLocked } from './board_hooks.js';
import { getSelectPositionLegalActions } from './position_pending.js';
import { getExodiaPendingActions } from './exodia_rules.js';
import { getCoinPendingActions } from './coin_rules.js';
import { effectSummonsMonster, getActiveSoulExchangeMonsters, isSummonLockedThisTurn } from './card_mechanics.js';
import { filterCostDiscardCandidates, filterCostFieldGraveCandidates, getExtraActivationActions, hasHacLongResolutionTarget, isBattleSealBlocking, isMonsterEffectNegated } from './hac_long_rules.js';

export function isPermanentSpellTrap(def) {
  if (!def) return false;
  const subs = def.sub || [];
  if (def.kind === 'spell') return subs.includes('continuous') || subs.includes('equip') || subs.includes('field');
  if (def.kind === 'trap') return subs.includes('continuous');
  return false;
}

export function getCardBaseSpeed(cardDef, effect) {
  if (Number.isFinite(effect?.speed)) return effect.speed;
  if (!cardDef) return 1;
  if (cardDef.kind === 'trap') return (cardDef.sub || []).includes('counter') ? 3 : 2;
  if (cardDef.kind === 'spell') return (cardDef.sub || []).includes('quick') ? 2 : 1;
  return 1;
}

export function hasLegalResolutionTarget(state, playerIndex, rawEffect, sourceCard) {
  const effect = normalizeEffect(rawEffect, sourceCard ? getCardDef(sourceCard.id) : null);
  if (!effect) return false;
  const isRevive = (effect.do || []).some((op) => (op.op === 'specialSummon' && op.from === 'grave') || op.op === 'stealGraveMonster');
  if (effect.targets.length > 0 && !effect.allowZeroTargets) {
    const checkSpec = (spec) => getValidTargets(state, playerIndex, spec, sourceCard?.uid, isRevive).length >= (spec.count || 1);
    const ok = effect.requireAllTargets ? effect.targets.every(checkSpec) : effect.targets.some(checkSpec);
    if (!ok) return false;
  }
  for (const op of effect.do || []) {
    if (op.mode === 'fusion' && !canPerformFusion(state, playerIndex)) return false;
    if (op.mode === 'miracleFusion' && !canPerformMiracleFusion(state, playerIndex, op.archetype)) return false;
    if (op.mode === 'ritual' && !canPerformRitual(state, playerIndex, op.monsterIds || op.monsterId)) return false;
    if (op.op === 'specialSummon' && op.from === 'grave' && !state.players[playerIndex].monsters.some((m) => m === null)) return false;
    if (op.op === 'specialSummon' && op.from === 'hand' && (!state.players[playerIndex].monsters.some((m) => m === null) || !state.players[playerIndex].hand.some((c) => c.uid !== sourceCard?.uid && matchesCardFilter(getCardDef(c.id), op.filter)))) return false;
    if ((op.op === 'stealGraveMonster' || op.op === 'summonAsTrapMonster' || op.op === 'takeControl' || op.op === 'reviveSelfFromGrave') && !state.players[playerIndex].monsters.some((m) => m === null)) return false;
    if (op.op === 'setTrapFromGrave' && !state.players[playerIndex].spells.some((s) => s === null)) return false;
    if (op.op === 'reorderTopDeck' && state.players[playerIndex].deck.length < (op.count || 2)) return false;
    if (op.op === 'destroy' && op.scope === 'allOppAttackMonsters' && !state.players[1 - playerIndex].monsters.some((m) => m && m.faceUp && m.position === 'ATK')) return false;
    if (op.op === 'search' && !(effect.on === 'flip' && effect.mandatory) && !state.players[playerIndex].deck.some((c) => matchesCardFilter(getCardDef(c.id), op.filter))) return false;
  }
  return hasHacLongResolutionTarget(state, playerIndex, effect, sourceCard, false);
}

export function canActivateEffect(state, playerIndex, card, zone, effect, context = {}) {
  const def = getCardDef(card.id);
  if (!def || !effect) return false;
  if (zone === 'monsters' && isMonsterEffectNegated(card)) return false;
  if (isSummonLockedThisTurn(state, playerIndex) && effectSummonsMonster(effect)) return false;
  if (!checkEffectCondition(state, playerIndex, effect, card, context)) return false;
  if (!canPayCost(state, playerIndex, effect.cost, card)) return false;
  if (!hasLegalResolutionTarget(state, playerIndex, effect, card)) return false;
  if (zone === 'hand' && def.kind === 'spell' && !(def.sub || []).includes('field')) {
    if (!state.players[playerIndex].spells.some((s) => s === null)) return false;
  }
  return true;
}

export function getChainResponseActions(state, playerIndex, minSpeed = 2, context = {}) {
  if (isBattleSealBlocking(state, playerIndex, false)) return [];
  const player = state.players[playerIndex];
  const isDamageStep = state.battleStep === 'DAMAGE';
  const trapLocked = isTrapLocked(state);
  const actions = [];

  const scan = (card, zone, slot) => {
    const def = getCardDef(card.id);
    if (!def || def.cannotPlayManually) return;
    if (def.kind === 'trap' && trapLocked) return;
    const subs = def.sub || [];

    // Bẫy vừa úp và Phép Tức Thời vừa úp không được kích hoạt trong lượt vừa úp
    if (zone === 'spells' && !card.faceUp && card.setTurn === state.turn && (def.kind === 'trap' || subs.includes('quick'))) return;
    if (zone === 'hand' && def.kind === 'spell' && (!subs.includes('quick') || state.active !== playerIndex)) return;
    if (zone === 'hand' && def.kind === 'trap') return;
    if (def.kind === 'trap' && (zone !== 'spells' || card.faceUp)) return;
    if (def.kind === 'spell' && zone === 'spells' && (card.faceUp || !subs.includes('quick'))) return;
    if (def.kind === 'monster' && zone !== 'hand' && (zone !== 'monsters' || !card.faceUp)) return;

    const effects = def.effects || [];
    // Bẫy Liên Tục không có hiệu ứng 'activate' (Chiến Lũy Như Nguyệt, Mạng Lưới Mật Thám) vẫn lật kích hoạt được ở Speed 2
    if (def.kind === 'trap' && subs.includes('continuous') && minSpeed <= 2 && !effects.some((e) => e.on === 'activate')) {
      const hasStatAura = effects.some((e) => e.on === 'continuous' && (e.do || []).some((op) => op.op === 'modifyStat'));
      if (!isDamageStep || hasStatAura) {
        actions.push({ type: 'ACTIVATE_EFFECT', player: playerIndex, cardUid: card.uid, zone, slot, effectIndex: -1 });
      }
      return;
    }

    effects.forEach((rawEff, effectIndex) => {
      const eff = normalizeEffect(rawEff, def);
      if (zone === 'hand' && def.kind === 'monster' && eff.zone !== 'hand') return;
      if (zone === 'monsters' && eff.zone === 'hand') return;
      const speed = getCardBaseSpeed(def, eff);
      if (speed < minSpeed) return;
      if (isDamageStep && speed < 3 && !eff.damageStepOk) return;
      const match = eff.on === 'activate' || eff.on === 'quick'
        || (eff.on === 'chainRespond' && state.chain.length > 0)
        || (eff.on === 'oppSummon' && !(def.kind === 'monster' && eff.mandatory) && context.event === 'SUMMON' && context.summonPlayer !== playerIndex)
        || (eff.on === 'oppAttackDeclared' && context.event === 'ATTACK' && context.attackerPlayer !== playerIndex)
        || (eff.on === 'oppDirectAttack' && context.event === 'ATTACK' && context.direct && context.attackerPlayer !== playerIndex);
      if (match && canActivateEffect(state, playerIndex, card, zone, eff, context)) {
        actions.push({ type: 'ACTIVATE_EFFECT', player: playerIndex, cardUid: card.uid, zone, slot, effectIndex });
      }
    });
  };

  player.spells.forEach((c, i) => { if (c) scan(c, 'spells', i); });
  player.monsters.forEach((c, i) => { if (c) scan(c, 'monsters', i); });
  player.hand.forEach((c, i) => { if (c) scan(c, 'hand', i); });
  actions.push(...getExtraActivationActions(state, playerIndex, false, { canActivateFn: canActivateEffect, trapLocked, inMain: false, inBattle: false, isChain: true, minSpeed, context }));
  return actions;
}

export function collectEventTriggers(state, eventName, context = {}) {
  const found = [];
  if ((eventName === 'destroyed' || eventName === 'flip') && Array.isArray(context.offFieldCards)) {
    for (const item of context.offFieldCards) {
      const def = getCardDef(item.cardId);
      (def?.effects || []).forEach((eff, effectIndex) => {
        if (eff.on === eventName && canActivateEffect(state, item.owner, { uid: item.cardUid, id: item.cardId }, 'grave', eff, context)) {
          found.push({ player: item.owner, cardUid: item.cardUid, cardId: item.cardId, zone: 'grave', slot: -1, effectIndex, mandatory: Boolean(eff.mandatory), speed: getCardBaseSpeed(def, eff), context });
        }
      });
    }
    return found;
  }
  if (eventName === 'tributed' && Array.isArray(context.tributedCards)) {
    for (const item of context.tributedCards) {
      const def = getCardDef(item.cardId);
      normalizeCardEffects(def).forEach((eff, effectIndex) => {
        if (eff.on === 'tributed' && canActivateEffect(state, item.owner, { uid: item.cardUid, id: item.cardId }, 'grave', eff, context)) {
          found.push({ player: item.owner, cardUid: item.cardUid, cardId: item.cardId, zone: 'grave', slot: -1, effectIndex, mandatory: Boolean(eff.mandatory), speed: getCardBaseSpeed(def, eff), context });
        }
      });
    }
    return found;
  }
  if ((eventName === 'destroyed' && Array.isArray(context.destroyedCards)) || (eventName === 'fieldToGrave' && Array.isArray(context.fieldToGraveCards))) {
    const list = eventName === 'destroyed' ? context.destroyedCards : context.fieldToGraveCards;
    for (const item of list) {
      const def = getCardDef(item.cardId), itemCtx = eventName === 'destroyed' ? { ...context, destroyedItem: item } : context;
      (def?.effects || []).forEach((eff, effectIndex) => {
        if (eff.on === eventName && canActivateEffect(state, item.owner, { uid: item.cardUid, id: item.cardId }, 'grave', eff, itemCtx)) {
          found.push({ player: item.owner, cardUid: item.cardUid, cardId: item.cardId, zone: 'grave', slot: -1, effectIndex, mandatory: Boolean(eff.mandatory), speed: getCardBaseSpeed(def, eff), context: itemCtx });
        }
      });
    }
    return found;
  }

  for (const p of [state.active, 1 - state.active]) {
    const pl = state.players[p];
    const items = [
      ...pl.monsters.map((c, slot) => ({ c, zone: 'monsters', slot })),
      ...pl.spells.map((c, slot) => ({ c, zone: 'spells', slot })),
      ...(pl.field ? [{ c: pl.field, zone: 'field', slot: 0 }] : [])
    ];
    for (const { c, zone, slot } of items) {
      if (!c || !c.faceUp) continue;
      if (eventName === 'oppSummon') {
        if (p === context.summonPlayer) continue;
      } else if (context.sourceUid && c.uid !== context.sourceUid && !(eventName === 'equippedBattleDestroy' && c.equipTargetUid === context.sourceUid)) continue;
      const def = getCardDef(c.id);
      if (def?.kind === 'trap' && isTrapLocked(state)) continue;
      (def?.effects || []).forEach((eff, effectIndex) => {
        if (eventName === 'standby') {
          const isOwnStandby = eff.on === 'standby' && p === state.active;
          const isOppStandby = eff.on === 'oppStandby' && p !== state.active;
          if (!isOwnStandby && !isOppStandby) return;
        } else if (eff.on !== eventName) {
          return;
        }
        if (canActivateEffect(state, p, c, zone, eff, context)) {
          found.push({ player: p, cardUid: c.uid, cardId: c.id, zone, slot, effectIndex, mandatory: Boolean(eff.mandatory), speed: getCardBaseSpeed(def, eff), context });
        }
      });
    }
  }
  return found;
}

export function getSpellTrapLegalActions(state, playerIndex) {
  if (state.winner !== null) return [];
  if (state.pending) {
    if (state.pending.player !== playerIndex) return [];
    const p = state.pending;
    if (p.type === 'CHAIN_RESPONSE') {
      return [...getChainResponseActions(state, playerIndex, p.minSpeed, p.context), { type: 'PASS_CHAIN', player: playerIndex }];
    }
    if (p.type === 'SELECT_COST_DISCARD') {
      const list = filterCostDiscardCandidates(state.players[playerIndex], p).map((c) => ({ type: 'SELECT_COST_DISCARD', player: playerIndex, cardUid: c.uid }));
      return [...list, { type: 'CANCEL_PENDING', player: playerIndex }];
    }
    if (p.type === 'SELECT_COST_TRIBUTE') {
      const chosen = new Set(p.selectedUids);
      const list = [...state.players[playerIndex].monsters, ...getActiveSoulExchangeMonsters(state, playerIndex, false)]
        .filter((m) => m && m.uid !== p.excludeUid && !chosen.has(m.uid) && (!Number.isFinite(p.maxAtk) || (m.faceUp && getEffectiveStats(state, m).atk <= p.maxAtk)))
        .map((m) => ({ type: 'SELECT_COST_TRIBUTE', player: playerIndex, targetUid: m.uid }));
      return [...list, { type: 'CANCEL_PENDING', player: playerIndex }];
    }
    if (p.type === 'SELECT_COST_FIELD_GRAVE') {
      const list = filterCostFieldGraveCandidates(state, playerIndex, p, false).map((c) => ({ type: 'SELECT_COST_FIELD_GRAVE', player: playerIndex, targetUid: c.uid }));
      return [...list, { type: 'CANCEL_PENDING', player: playerIndex }];
    }
    if (p.type === 'SELECT_TARGET') {
      const chosen = new Set(p.selectedUids);
      return p.validTargetUids.filter((u) => !chosen.has(u)).map((targetUid) => ({ type: 'SELECT_TARGET', player: playerIndex, targetUid }));
    }
    if (p.type === 'SELECT_SEARCH') return p.cardUids.map((cardUid) => ({ type: 'SELECT_SEARCH', player: playerIndex, cardUid }));
    if (p.type === 'SELECT_EFFECT_DISCARD') return state.players[playerIndex].hand.filter((c) => !p.excludeExodia || !getCardDef(c.id)?.exodiaPiece).map((c) => ({ type: 'SELECT_EFFECT_DISCARD', player: playerIndex, cardUid: c.uid }));
    if (p.type === 'ORDER_TOP_DECK') return getExodiaPendingActions(state, playerIndex);
    if (p.type === 'ROLL_DICE') return [{ type: 'ROLL_DICE', player: playerIndex }];
    if (p.type === 'CHOOSE_COIN') return getCoinPendingActions(state, playerIndex);
    if (p.type === 'SELECT_HAND_SUMMON') {
      const list = p.cardUids.map((cardUid) => ({ type: 'SELECT_HAND_SUMMON', player: playerIndex, cardUid }));
      return p.optional ? [...list, { type: 'SKIP_PENDING', player: playerIndex }] : list;
    }
    if (p.type === 'SELECT_POSITION') return getSelectPositionLegalActions(state, playerIndex);
    if (p.type === 'CONFIRM_TRIGGER') {
      return [{ type: 'ACCEPT_TRIGGER', player: playerIndex }, { type: 'DECLINE_TRIGGER', player: playerIndex }];
    }
    return getSpecialSummonPendingActions(state, playerIndex);
  }

  if (state.chain.length > 0 || playerIndex !== state.active) return [];
  const pl = state.players[playerIndex];
  const actions = [];
  const isMain = state.phase === 'M1' || state.phase === 'M2';
  const hasSlot = pl.spells.some((s) => s === null);

  if (isMain) {
    pl.hand.forEach((card, slot) => {
      const def = getCardDef(card.id);
      if (!def || def.cannotPlayManually || (def.kind !== 'spell' && def.kind !== 'trap')) return;
      const isField = def.kind === 'spell' && (def.sub || []).includes('field');
      if (isField || hasSlot) actions.push({ type: 'SET_SPELL_TRAP', player: playerIndex, cardUid: card.uid });
      if (def.kind === 'spell' && !(def.sub || []).includes('quick')) {
        const actIdx = (def.effects || []).findIndex((e) => e.on === 'activate');
        if (actIdx !== -1) {
          if (canActivateEffect(state, playerIndex, card, 'hand', def.effects[actIdx])) {
            actions.push({ type: 'ACTIVATE_EFFECT', player: playerIndex, cardUid: card.uid, zone: 'hand', slot, effectIndex: actIdx });
          }
        } else if (isPermanentSpellTrap(def) && (isField || hasSlot)) {
          actions.push({ type: 'ACTIVATE_EFFECT', player: playerIndex, cardUid: card.uid, zone: 'hand', slot, effectIndex: -1 });
        }
      }
    });

    pl.spells.forEach((card, slot) => {
      if (!card) return;
      const def = getCardDef(card.id);
      if (!card.faceUp && def?.kind === 'spell' && !(def.sub || []).includes('quick')) {
        const actIdx = (def.effects || []).findIndex((e) => e.on === 'activate');
        if (actIdx !== -1 && canActivateEffect(state, playerIndex, card, 'spells', def.effects[actIdx])) {
          actions.push({ type: 'ACTIVATE_EFFECT', player: playerIndex, cardUid: card.uid, zone: 'spells', slot, effectIndex: actIdx });
        } else if (actIdx === -1 && isPermanentSpellTrap(def)) {
          actions.push({ type: 'ACTIVATE_EFFECT', player: playerIndex, cardUid: card.uid, zone: 'spells', slot, effectIndex: -1 });
        }
      }
      if (card.faceUp) {
        (def?.effects || []).forEach((eff, effectIndex) => {
          if (eff.on === 'ignition' && canActivateEffect(state, playerIndex, card, 'spells', eff)) {
            actions.push({ type: 'ACTIVATE_EFFECT', player: playerIndex, cardUid: card.uid, zone: 'spells', slot, effectIndex });
          }
        });
      }
    });
    if (pl.field && !pl.field.faceUp) {
      const fDef = getCardDef(pl.field.id), actIdx = (fDef?.effects || []).findIndex((e) => e.on === 'activate');
      if (actIdx !== -1 && canActivateEffect(state, playerIndex, pl.field, 'field', fDef.effects[actIdx])) actions.push({ type: 'ACTIVATE_EFFECT', player: playerIndex, cardUid: pl.field.uid, zone: 'field', slot: 0, effectIndex: actIdx });
      else if (actIdx === -1) actions.push({ type: 'ACTIVATE_EFFECT', player: playerIndex, cardUid: pl.field.uid, zone: 'field', slot: 0, effectIndex: -1 });
    }
    pl.monsters.forEach((card, slot) => {
      if (!card || !card.faceUp) return;
      (getCardDef(card.id)?.effects || []).forEach((eff, effectIndex) => {
        if (eff.on === 'ignition' && eff.zone !== 'grave' && canActivateEffect(state, playerIndex, card, 'monsters', eff)) {
          actions.push({ type: 'ACTIVATE_EFFECT', player: playerIndex, cardUid: card.uid, zone: 'monsters', slot, effectIndex });
        }
      });
    });
    actions.push(...getExtraActivationActions(state, playerIndex, false, { canActivateFn: canActivateEffect, trapLocked: isTrapLocked(state), inMain: true, inBattle: false, isChain: false, minSpeed: 1 }));
  }

  if (isMain || state.phase === 'BP') actions.push(...getChainResponseActions(state, playerIndex, 2, {}));
  return actions;
}
