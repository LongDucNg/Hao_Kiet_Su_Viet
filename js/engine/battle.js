// Luật Chiến đấu: Khai báo tấn công, cửa sổ Bẫy/Chain, Battle Replay và tính sát thương

import { getCardDef } from '../data/cards.js';
import { checkVictoryByLP, findFieldCard, findMonsterSlot, sendMonsterToGrave } from './state.js';
import { getEffectiveStats } from './effects.js';
import { collectEventTriggers } from './triggers.js';
import { openCombinedTriggersWindow, openEventWindow } from './chain.js';
import { isMonsterBound, isTrapLocked } from './board_hooks.js';
import { canMonsterAttackMore, canMonsterSurviveBattle, isAttackBlockedBySwords, recordMonsterAttacked } from './card_mechanics.js';
import { isMonsterEffectNegated, tryBanishDragonLordProtection } from './hac_long_rules.js';

function applyBattleDamage(state, targetPlayerIndex, amount, events, reason, battleCtx = null) {
  if (amount <= 0) return;
  if (battleCtx?.negateDamageFor === targetPlayerIndex) return;
  const target = state.players[targetPlayerIndex];
  const before = target.lp;
  target.lp = Math.max(0, before - amount);
  events.push({ type: 'LP_CHANGED', player: targetPlayerIndex, delta: -amount, before, lp: target.lp, reason });
  checkVictoryByLP(state, events);
}

export function getBattleLegalActions(state, playerIndex) {
  if (state.winner !== null) return [];

  if (state.pending) {
    if (state.pending.type === 'BATTLE_REPLAY' && state.pending.player === playerIndex) {
      const oppMonsters = state.players[1 - playerIndex].monsters.filter(Boolean);
      const targets = oppMonsters.length === 0
        ? [{ type: 'REPLAY_ATTACK', player: playerIndex, targetUid: null }]
        : oppMonsters.map((m) => ({ type: 'REPLAY_ATTACK', player: playerIndex, targetUid: m.uid }));
      return [...targets, { type: 'CANCEL_ATTACK', player: playerIndex }];
    }
    return [];
  }

  if (state.chain.length > 0 || playerIndex !== state.active) return [];
  if (state.phase !== 'BP' || state.turn <= 1 || isAttackBlockedBySwords(state, playerIndex, false)) return [];

  const player = state.players[playerIndex];
  const oppMonsters = state.players[1 - playerIndex].monsters.filter(Boolean);
  const actions = [];

  const trapLocked = isTrapLocked(state);
  for (const attacker of player.monsters) {
    if (!attacker || !attacker.faceUp || attacker.position !== 'ATK' || attacker.cannotAttackThisTurn || attacker.cannotAttackForever || isMonsterBound(state, attacker.uid)) continue;
    const def = getCardDef(attacker.id);
    if (oppMonsters.length === 0) {
      if (canMonsterAttackMore(attacker, null, state, false, trapLocked)) actions.push({ type: 'DECLARE_ATTACK', player: playerIndex, attackerUid: attacker.uid, targetUid: null });
    } else {
      if (def?.directAttackRule === 'allOppAtkMin1600' && !isMonsterEffectNegated(attacker) && canMonsterAttackMore(attacker, null, state, false, trapLocked) && oppMonsters.every((m) => m.faceUp && getEffectiveStats(state, m).atk >= 1600)) {
        actions.push({ type: 'DECLARE_ATTACK', player: playerIndex, attackerUid: attacker.uid, targetUid: null });
      }
      for (const defender of oppMonsters) {
        if (canMonsterAttackMore(attacker, defender.uid, state, false, trapLocked)) actions.push({ type: 'DECLARE_ATTACK', player: playerIndex, attackerUid: attacker.uid, targetUid: defender.uid });
      }
    }
  }
  return actions;
}

export function handleDeclareAttack(state, action, events) {
  const atkPlayerIdx = action.player;
  const defPlayerIdx = 1 - atkPlayerIdx;
  const atkPlayer = state.players[atkPlayerIdx];
  const defPlayer = state.players[defPlayerIdx];

  const atkSlot = findMonsterSlot(atkPlayer, action.attackerUid);
  if (atkSlot === -1) throw new Error(`Không tìm thấy quái tấn công "${action.attackerUid}".`);
  const attacker = atkPlayer.monsters[atkSlot];
  recordMonsterAttacked(attacker, action.targetUid);

  state.battleStep = 'BATTLE';
  events.push({ type: 'BATTLE_STEP_CHANGE', step: 'BATTLE', turn: state.turn, active: atkPlayerIdx });
  events.push({
    type: 'ATTACK_DECLARED',
    player: atkPlayerIdx,
    attackerSlot: atkSlot,
    attackerUid: attacker.uid,
    attackerId: attacker.id,
    targetUid: action.targetUid
  });

  const defSlot = action.targetUid ? findMonsterSlot(defPlayer, action.targetUid) : -1;
  const defender = defSlot !== -1 ? defPlayer.monsters[defSlot] : null;
  const atkStats = getEffectiveStats(state, attacker);
  const targetAtk = defender && defender.faceUp ? getEffectiveStats(state, defender).atk : -1;

  state.battleContext = {
    attackerPlayer: atkPlayerIdx,
    attackerUid: attacker.uid,
    targetUid: action.targetUid,
    oppMonsterCountBefore: defPlayer.monsters.filter(Boolean).length
  };
  state.continuation = { type: 'RESUME_BATTLE_DAMAGE' };

  const respCtx = {
    event: 'ATTACK',
    attackerPlayer: atkPlayerIdx,
    attackerUid: attacker.uid,
    targetUid: action.targetUid,
    targetId: defender?.id || null,
    sourceUid: attacker.uid,
    attackerAtk: atkStats.atk,
    targetAtk,
    direct: action.targetUid === null
  };
  openEventWindow(state, 'attackDeclared', atkPlayerIdx, respCtx, events);
}

export function resumeBattleAfterChain(state, events) {
  const ctx = state.battleContext;
  if (!ctx || state.winner !== null) {
    state.battleContext = null;
    return;
  }

  const atkPlayer = state.players[ctx.attackerPlayer];
  const defPlayer = state.players[1 - ctx.attackerPlayer];
  const atkSlot = findMonsterSlot(atkPlayer, ctx.attackerUid);
  if (ctx.attackNegated || atkSlot === -1 || !atkPlayer.monsters[atkSlot].faceUp || atkPlayer.monsters[atkSlot].position !== 'ATK') {
    events.push({ type: 'ATTACK_CANCELLED', player: ctx.attackerPlayer, attackerUid: ctx.attackerUid, reason: ctx.attackNegated ? 'EFFECT' : 'ATTACKER_LEFT' });
    state.battleContext = null;
    state.battleStep = 'START';
    return;
  }

  // Kiểm tra Đánh lại (Battle Replay) nếu số quái địch thay đổi hoặc mục tiêu rời sân
  const currentOppCount = defPlayer.monsters.filter(Boolean).length;
  const targetMissing = ctx.targetUid !== null && findMonsterSlot(defPlayer, ctx.targetUid) === -1;
  if (currentOppCount !== ctx.oppMonsterCountBefore || targetMissing) {
    state.pending = { type: 'BATTLE_REPLAY', player: ctx.attackerPlayer, attackerUid: ctx.attackerUid };
    events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
    return;
  }

  finishAttackDamage(state, events);
}

export function handleReplayAction(state, action, events) {
  const ctx = state.battleContext;
  state.pending = null;
  if (action.type === 'CANCEL_ATTACK' || !ctx) {
    events.push({ type: 'ATTACK_CANCELLED', player: action.player, attackerUid: ctx?.attackerUid || null, reason: 'REPLAY_CANCEL' });
    state.battleContext = null;
    state.battleStep = 'START';
    return;
  }
  ctx.targetUid = action.targetUid;
  finishAttackDamage(state, events);
}

export function finishAttackDamage(state, events) {
  const ctx = state.battleContext;
  state.battleContext = null;
  if (!ctx || ctx.attackNegated || state.winner !== null) return;

  const atkPlayerIdx = ctx.attackerPlayer;
  const defPlayerIdx = 1 - atkPlayerIdx;
  const atkPlayer = state.players[atkPlayerIdx];
  const defPlayer = state.players[defPlayerIdx];
  const atkSlot = findMonsterSlot(atkPlayer, ctx.attackerUid);
  if (atkSlot === -1) return;
  const attacker = atkPlayer.monsters[atkSlot];

  state.battleStep = 'DAMAGE';
  events.push({ type: 'BATTLE_STEP_CHANGE', step: 'DAMAGE', turn: state.turn, active: atkPlayerIdx });
  const atkStats = getEffectiveStats(state, attacker);

  if (ctx.targetUid === null) {
    attacker.battledThisTurn = true;
    applyBattleDamage(state, defPlayerIdx, atkStats.atk, events, 'DIRECT_ATTACK', ctx);
    events.push({ type: 'BATTLE_RESOLVED', player: atkPlayerIdx, attackerUid: attacker.uid, targetUid: null, outcome: 'DIRECT_HIT', damage: ctx.negateDamageFor === defPlayerIdx ? 0 : atkStats.atk });
    state.battleStep = 'START';
    return;
  }

  const defSlot = findMonsterSlot(defPlayer, ctx.targetUid);
  if (defSlot === -1) { state.battleStep = 'START'; return; }
  const defender = defPlayer.monsters[defSlot];
  attacker.battledThisTurn = true;
  defender.battledThisTurn = true;

  const wasFaceDown = !defender.faceUp;
  const flippedCards = [];
  if (wasFaceDown) {
    defender.faceUp = true;
    events.push({ type: 'MONSTER_FLIPPED', player: defPlayerIdx, slot: defSlot, cardUid: defender.uid, cardId: defender.id, reason: 'BATTLE' });
    flippedCards.push({ cardUid: defender.uid, cardId: defender.id, owner: defPlayerIdx });
  }

  const defStats = getEffectiveStats(state, defender);
  const atkDef = getCardDef(attacker.id), defDef = getCardDef(defender.id);
  if (atkDef?.archetype === 'ngu_hanh_than_tuong' && atkPlayer.field?.faceUp && atkPlayer.field.id === 'ngu_hanh_tran' && atkStats.atk < defStats.atk) {
    atkStats.atk += 500;
  }
  const canSurviveBattle = (pIdx, mon, mDef) => canMonsterSurviveBattle(state, mon, mDef, pIdx, findFieldCard) || tryBanishDragonLordProtection(state, pIdx, mon, events, false);
  let outcome = 'NO_EFFECT';
  let defenderDestroyed = false;
  let destroyedOrigAtk = 0;

  const destroyedInBattle = [];
  if (defender.position === 'ATK') {
    if (atkStats.atk > defStats.atk) {
      if (!canSurviveBattle(defPlayerIdx, defender, defDef)) {
        const dead = sendMonsterToGrave(state, defPlayerIdx, defSlot, events, 'BATTLE');
        if (dead) { destroyedInBattle.push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner, reason: 'BATTLE', byOpponent: true }); destroyedOrigAtk = defDef?.atk || 0; }
        defenderDestroyed = true;
      }
      applyBattleDamage(state, defPlayerIdx, atkStats.atk - defStats.atk, events, 'BATTLE_DAMAGE', ctx);
      outcome = defenderDestroyed ? 'DEFENDER_DESTROYED' : 'NO_EFFECT';
    } else if (atkStats.atk < defStats.atk) {
      if (!canSurviveBattle(atkPlayerIdx, attacker, atkDef)) {
        const dead = sendMonsterToGrave(state, atkPlayerIdx, atkSlot, events, 'BATTLE');
        if (dead) destroyedInBattle.push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner, reason: 'BATTLE', byOpponent: true });
      }
      applyBattleDamage(state, atkPlayerIdx, defStats.atk - atkStats.atk, events, 'BATTLE_DAMAGE', ctx);
      outcome = 'ATTACKER_DESTROYED';
    } else {
      if (!canSurviveBattle(defPlayerIdx, defender, defDef)) {
        const d1 = sendMonsterToGrave(state, defPlayerIdx, defSlot, events, 'BATTLE');
        if (d1) { destroyedInBattle.push({ cardUid: d1.uid, cardId: d1.id, owner: d1.owner, reason: 'BATTLE', byOpponent: true }); destroyedOrigAtk = defDef?.atk || 0; }
        defenderDestroyed = true;
      }
      if (!canSurviveBattle(atkPlayerIdx, attacker, atkDef)) {
        const d2 = sendMonsterToGrave(state, atkPlayerIdx, atkSlot, events, 'BATTLE');
        if (d2) destroyedInBattle.push({ cardUid: d2.uid, cardId: d2.id, owner: d2.owner, reason: 'BATTLE', byOpponent: true });
      }
      outcome = 'DOUBLE_KO';
    }
  } else if (atkStats.atk > defStats.def) {
    if (!canSurviveBattle(defPlayerIdx, defender, defDef)) {
      const dead = sendMonsterToGrave(state, defPlayerIdx, defSlot, events, 'BATTLE');
      if (dead) { destroyedInBattle.push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner, reason: 'BATTLE', byOpponent: true }); destroyedOrigAtk = defDef?.atk || 0; }
      defenderDestroyed = true;
    }
    if (atkStats.piercing) applyBattleDamage(state, defPlayerIdx, atkStats.atk - defStats.def, events, 'PIERCING_DAMAGE', ctx);
    outcome = atkStats.piercing ? 'DEFENDER_PIERCED' : (defenderDestroyed ? 'DEFENDER_DESTROYED' : 'NO_EFFECT');
  } else if (atkStats.atk < defStats.def) {
    applyBattleDamage(state, atkPlayerIdx, defStats.def - atkStats.atk, events, 'DEFENSE_REFLECT', ctx);
    outcome = 'ATTACKER_RECOIL';
  }

  events.push({ type: 'BATTLE_RESOLVED', player: atkPlayerIdx, attackerUid: attacker.uid, targetUid: defender.uid, outcome });
  if (wasFaceDown && defDef?.faceDownAttackedBurn > 0 && state.winner === null) {
    const before = atkPlayer.lp;
    atkPlayer.lp = Math.max(0, before - defDef.faceDownAttackedBurn);
    events.push({ type: 'LP_CHANGED', player: atkPlayerIdx, delta: -defDef.faceDownAttackedBurn, before, lp: atkPlayer.lp, reason: 'EFFECT_DAMAGE' });
    checkVictoryByLP(state, events);
  }
  if (defDef?.bigShieldGardna && !defenderDestroyed && defender.position === 'DEF' && findMonsterSlot(defPlayer, defender.uid) !== -1 && state.winner === null) {
    defender.position = 'ATK';
    events.push({ type: 'POSITION_CHANGED', player: defPlayerIdx, slot: defSlot, cardUid: defender.uid, cardId: defender.id, from: 'DEF', to: 'ATK' });
  }
  state.battleStep = 'START';

  if (state.winner !== null) return;
  const postTriggers = [];
  // Hiệu ứng Lật kích hoạt sau tính sát thương (kể cả khi quái vừa bị phá trong chiến đấu)
  if (flippedCards.length > 0) {
    const stillOnField = findMonsterSlot(defPlayer, defender.uid) !== -1;
    const flipCtx = stillOnField ? { sourceUid: defender.uid } : { offFieldCards: flippedCards };
    postTriggers.push(...collectEventTriggers(state, 'flip', flipCtx));
  }
  if (defenderDestroyed && findMonsterSlot(atkPlayer, attacker.uid) !== -1) {
    postTriggers.push(...collectEventTriggers(state, 'battleDestroy', { sourceUid: attacker.uid, destroyedOrigAtk }));
    postTriggers.push(...collectEventTriggers(state, 'equippedBattleDestroy', { sourceUid: attacker.uid, destroyedOrigAtk }));
  }
  if (destroyedInBattle.length > 0) {
    postTriggers.push(...collectEventTriggers(state, 'destroyed', { destroyedCards: destroyedInBattle }));
  }
  if (state.pendingFieldToGraveTriggers?.length > 0) {
    postTriggers.push(...collectEventTriggers(state, 'fieldToGrave', { fieldToGraveCards: state.pendingFieldToGraveTriggers.splice(0) }));
  }
  if (postTriggers.length > 0) {
    openCombinedTriggersWindow(state, postTriggers, atkPlayerIdx, { event: 'POST_BATTLE' }, events, false);
  }
}
