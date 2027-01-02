// Chiến đấu 2vs2 (Battle Replay, Ngũ Hành Trận, Thổ Thần Tướng, hậu chiến đấu Flip/BattleDestroy/Destroyed) & Chuyển lượt Standby/End Phase

import { getCardDef } from '../data/cards.js';
import {
  findTagFieldCard, getNextTagSeat, oppTeamOf, sendTagMonsterToGrave, sendTagSpellOrFieldToGrave, teamOf
} from './tag_state.js';
import { advanceTagDestinyBoardOnEndPhase } from './tag_hooks.js';
import { applyTagDamage, drawTagCard, getTagEffectiveStats } from './tag_effects.js';
import { collectTagEventTriggers } from './tag_special.js';
import { canMonsterSurviveBattle, shouldKeepModifierAtEndPhase, tickSwordsOnEndPhase } from './card_mechanics.js';
import { tryBanishDragonLordProtection } from './hac_long_rules.js';

export function resolveTagBattleDamage(state, events, openTriggersFn) {
  const ctx = state.battleContext;
  state.battleContext = null;
  if (!ctx || ctx.attackNegated || state.winner !== null) return;
  const atkLoc = findTagFieldCard(state, ctx.attackerUid);
  if (!atkLoc || atkLoc.zone !== 'monsters') return;
  const attacker = atkLoc.card, atkSt = getTagEffectiveStats(state, attacker), oppT = 1 - atkLoc.teamIndex;
  state.battleStep = 'DAMAGE';

  if (ctx.targetUid === null) {
    attacker.battledThisTurn = true;
    if (ctx.negateDamageTeam !== oppT && ctx.negateDamageFor !== ctx.targetPlayer) {
      applyTagDamage(state, ctx.targetPlayer, atkSt.atk, events, 'DIRECT_ATTACK');
    }
    events.push({ type: 'BATTLE_RESOLVED', player: ctx.attackerPlayer, attackerUid: attacker.uid, targetUid: null, targetPlayer: ctx.targetPlayer, outcome: 'DIRECT_HIT' });
    state.battleStep = null;
    return;
  }

  const defLoc = findTagFieldCard(state, ctx.targetUid);
  if (!defLoc || defLoc.zone !== 'monsters') { state.battleStep = null; return; }
  const defender = defLoc.card, defCtrl = defender.controller ?? defender.owner, flipped = [], wasFaceDown = !defender.faceUp;
  attacker.battledThisTurn = true; defender.battledThisTurn = true;
  if (wasFaceDown) {
    defender.faceUp = true;
    events.push({ type: 'MONSTER_FLIPPED', player: defCtrl, team: defLoc.teamIndex, slot: defLoc.slot, cardUid: defender.uid, cardId: defender.id, reason: 'BATTLE' });
    flipped.push({ cardUid: defender.uid, cardId: defender.id, owner: defCtrl });
  }

  const defSt = getTagEffectiveStats(state, defender), atkDef = getCardDef(attacker.id), defDef = getCardDef(defender.id);
  if (atkDef?.archetype === 'ngu_hanh_than_tuong' && state.teams[atkLoc.teamIndex].field?.faceUp && state.teams[atkLoc.teamIndex].field.id === 'ngu_hanh_tran' && atkSt.atk < defSt.atk) {
    atkSt.atk += 500;
  }
  const survive = (teamI, mon, mDef) => canMonsterSurviveBattle(state, mon, mDef, 'tag', findTagFieldCard) || tryBanishDragonLordProtection(state, teamI, mon, events, true);
  const dmgTo = (seat, amt, r) => {
    if (amt > 0 && ctx.negateDamageTeam !== teamOf(seat) && ctx.negateDamageFor !== seat) applyTagDamage(state, seat, amt, events, r);
  };

  const destroyed = [];
  let defDead = false, destroyedOrigAtk = 0;
  if (defender.position === 'ATK') {
    if (atkSt.atk > defSt.atk) {
      if (!survive(defLoc.teamIndex, defender, defDef)) {
        const d = sendTagMonsterToGrave(state, defLoc.teamIndex, defLoc.slot, events, 'BATTLE');
        if (d) { destroyed.push({ cardUid: d.uid, cardId: d.id, owner: d.owner, reason: 'BATTLE', byOpponent: true }); destroyedOrigAtk = defDef?.atk || 0; defDead = true; }
      }
      dmgTo(defCtrl, atkSt.atk - defSt.atk, 'BATTLE_DAMAGE');
    } else if (atkSt.atk < defSt.atk) {
      if (!survive(atkLoc.teamIndex, attacker, atkDef)) {
        const d = sendTagMonsterToGrave(state, atkLoc.teamIndex, atkLoc.slot, events, 'BATTLE');
        if (d) destroyed.push({ cardUid: d.uid, cardId: d.id, owner: d.owner, reason: 'BATTLE', byOpponent: true });
      }
      dmgTo(ctx.attackerPlayer, defSt.atk - atkSt.atk, 'BATTLE_DAMAGE');
    } else {
      if (!survive(defLoc.teamIndex, defender, defDef)) {
        const d = sendTagMonsterToGrave(state, defLoc.teamIndex, defLoc.slot, events, 'BATTLE');
        if (d) { destroyed.push({ cardUid: d.uid, cardId: d.id, owner: d.owner, reason: 'BATTLE', byOpponent: true }); destroyedOrigAtk = defDef?.atk || 0; defDead = true; }
      }
      if (!survive(atkLoc.teamIndex, attacker, atkDef)) {
        const d = sendTagMonsterToGrave(state, atkLoc.teamIndex, atkLoc.slot, events, 'BATTLE');
        if (d) destroyed.push({ cardUid: d.uid, cardId: d.id, owner: d.owner, reason: 'BATTLE', byOpponent: true });
      }
    }
  } else if (atkSt.atk > defSt.def) {
    if (!survive(defLoc.teamIndex, defender, defDef)) {
      const d = sendTagMonsterToGrave(state, defLoc.teamIndex, defLoc.slot, events, 'BATTLE');
      if (d) { destroyed.push({ cardUid: d.uid, cardId: d.id, owner: d.owner, reason: 'BATTLE', byOpponent: true }); destroyedOrigAtk = defDef?.atk || 0; defDead = true; }
    }
    if (atkSt.piercing) dmgTo(defCtrl, atkSt.atk - defSt.def, 'PIERCING_DAMAGE');
  } else if (atkSt.atk < defSt.def) {
    dmgTo(ctx.attackerPlayer, defSt.def - atkSt.atk, 'DEFENSE_REFLECT');
  }

  events.push({ type: 'BATTLE_RESOLVED', player: ctx.attackerPlayer, attackerUid: attacker.uid, targetUid: defender.uid, targetPlayer: defCtrl, outcome: 'RESOLVED' });
  if (wasFaceDown && defDef?.faceDownAttackedBurn > 0 && state.winner === null) {
    applyTagDamage(state, ctx.attackerPlayer, defDef.faceDownAttackedBurn, events, 'EFFECT_DAMAGE');
  }
  if (defDef?.bigShieldGardna && !defDead && defender.position === 'DEF' && findTagFieldCard(state, defender.uid) && state.winner === null) {
    defender.position = 'ATK';
    events.push({ type: 'POSITION_CHANGED', player: defCtrl, team: defLoc.teamIndex, slot: defLoc.slot, cardUid: defender.uid, cardId: defender.id, from: 'DEF', to: 'ATK' });
  }
  state.battleStep = null;
  if (state.winner !== null) return;

  const post = [];
  if (flipped.length) post.push(...collectTagEventTriggers(state, 'flip', findTagFieldCard(state, defender.uid) ? { sourceUid: defender.uid } : { offFieldCards: flipped }));
  if (defDead && findTagFieldCard(state, attacker.uid)) {
    const bCtx = { sourceUid: attacker.uid, destroyedOrigAtk, destroyedController: defCtrl };
    post.push(...collectTagEventTriggers(state, 'battleDestroy', bCtx), ...collectTagEventTriggers(state, 'equippedBattleDestroy', bCtx));
  }
  if (destroyed.length) post.push(...collectTagEventTriggers(state, 'destroyed', { destroyedCards: destroyed }));
  if (state.pendingFieldToGraveTriggers?.length) post.push(...collectTagEventTriggers(state, 'fieldToGrave', { fieldToGraveCards: state.pendingFieldToGraveTriggers.splice(0) }));
  if (post.length && openTriggersFn) openTriggersFn(state, post, ctx.attackerPlayer, { event: 'POST_BATTLE' }, events, false);
}

export function finishTagContinuation(state, events, openTriggersFn) {
  if (state.pending || state.chain.length > 0 || state.resolvingChain || state.winner !== null || !state.continuation) return;
  const cont = state.continuation;
  state.continuation = null;
  if (cont.type === 'ENTER_TAG_M1') {
    state.phase = 'M1';
    events.push({ type: 'PHASE_CHANGE', phase: 'M1', turn: state.turn, active: state.active });
    return;
  }
  if (cont.type === 'TAG_CHANGE_PHASE_AFTER_BP') {
    const seat = state.active, pl = state.players[seat];
    if (cont.targetPhase === 'EP') {
      state.phase = 'EP'; events.push({ type: 'PHASE_CHANGE', phase: 'EP', turn: state.turn, active: seat });
      if (pl.hand.length > 7) { state.pending = { type: 'DISCARD_HAND_LIMIT', player: seat, count: pl.hand.length - 7 }; events.push({ type: 'PENDING_SET', pending: { ...state.pending } }); }
      else advanceTagTurn(state, events, openTriggersFn);
    } else { state.phase = cont.targetPhase; events.push({ type: 'PHASE_CHANGE', phase: cont.targetPhase, turn: state.turn, active: seat }); }
    return;
  }
  if (cont.type !== 'RESUME_TAG_BATTLE') return;
  const ctx = state.battleContext;
  if (!ctx) return;
  const atkLoc = findTagFieldCard(state, ctx.attackerUid), oppB = state.teams[oppTeamOf(ctx.attackerPlayer)];
  if (ctx.attackNegated || !atkLoc || atkLoc.zone !== 'monsters' || !atkLoc.card.faceUp || atkLoc.card.position !== 'ATK') {
    events.push({ type: 'ATTACK_CANCELLED', player: ctx.attackerPlayer, attackerUid: ctx.attackerUid, reason: ctx.attackNegated ? 'EFFECT' : 'ATTACKER_LEFT' });
    state.battleContext = null;
    return;
  }
  const curOppCnt = oppB.monsters.filter(Boolean).length;
  const tgtMissing = ctx.targetUid !== null && !findTagFieldCard(state, ctx.targetUid);
  if ((Number.isFinite(ctx.oppMonsterCountBefore) && curOppCnt !== ctx.oppMonsterCountBefore) || tgtMissing) {
    state.pending = { type: 'BATTLE_REPLAY', player: ctx.attackerPlayer, attackerUid: ctx.attackerUid };
    events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
    return;
  }
  resolveTagBattleDamage(state, events, openTriggersFn);
}

export function advanceTagTurn(state, events, openTriggersFn) {
  const endingTeam = teamOf(state.active);
  for (let t = 0; t < state.teams.length; t++) {
    const b = state.teams[t];
    for (let i = 0; i < b.monsters.length; i++) {
      const m = b.monsters[i]; if (!m) continue;
      if (m.destroyAtEndPhase) { sendTagMonsterToGrave(state, t, i, events, 'EFFECT'); continue; }
      m.modifiers = (m.modifiers || []).filter((x) => shouldKeepModifierAtEndPhase(x, endingTeam));
      m.attacked = false; m.attackedDirect = false; m.attackedTargetUids = []; m.cannotAttackThisTurn = false; m.battledThisTurn = false; m.effectsNegatedUntilEndOfTurn = false;
    }
  }
  state.handLevelReduction = {};
  state.soulExchangeTargets = [];
  state.battlePhaseLockedThisTurn = false;
  state.battlePhaseConductedThisTurn = false;
  tickSwordsOnEndPhase(state, endingTeam, events, sendTagSpellOrFieldToGrave, true);
  state.zoneProtections = (state.zoneProtections || []).filter((p) => p.duration !== 'endOfTurn');
  for (const e of (state.tempBanished || []).splice(0)) {
    const pl = state.players[e.owner], ctrl = e.controller ?? e.owner, b = state.teams[teamOf(ctrl)];
    const bi = pl?.banished?.findIndex((c) => c.uid === e.uid) ?? -1, sl = b?.monsters?.findIndex((m) => m === null) ?? -1;
    if (bi !== -1 && sl !== -1) {
      const [c] = pl.banished.splice(bi, 1);
      Object.assign(c, { controller: ctrl, faceUp: true, position: e.position || 'ATK', summonTurn: state.turn, setTurn: null, attacked: false, cannotAttackThisTurn: false, equips: [], modifiers: [] });
      b.monsters[sl] = c;
      events.push({ type: 'MONSTER_RETURNED', player: ctrl, team: teamOf(ctrl), slot: sl, cardUid: c.uid, cardId: c.id });
    }
  }
  advanceTagDestinyBoardOnEndPhase(state, state.active, events);
  if (state.winner !== null) return;
  state.usedEffectsThisTurn = [];
  state.summonedMonsterThisTurn = {}; state.summonLockedThisTurn = {};
  const nextSeat = getNextTagSeat(state, state.active);
  state.turn += 1; state.active = nextSeat; state.phase = 'DP'; state.players[nextSeat].normalSummonUsed = false;
  events.push({ type: 'TURN_START', turn: state.turn, active: nextSeat });
  events.push({ type: 'PHASE_CHANGE', phase: 'DP', turn: state.turn, active: nextSeat });
  if (!drawTagCard(state, nextSeat, events, 'TURN_DRAW') || state.winner !== null) return;
  state.phase = 'SP';
  events.push({ type: 'PHASE_CHANGE', phase: 'SP', turn: state.turn, active: nextSeat });
  state.continuation = { type: 'ENTER_TAG_M1' };
  const spTrigs = collectTagEventTriggers(state, 'standby', { event: 'STANDBY' });
  if (spTrigs.length > 0 && openTriggersFn) openTriggersFn(state, spTrigs, nextSeat, { event: 'STANDBY' }, events, false);
  else finishTagContinuation(state, events, openTriggersFn);
}
