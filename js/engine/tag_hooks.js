// Quy tắc trường & kiểm tra điều kiện chuẩn hóa cho 2vs2 Tag Duel (Jinzo, Lord of D., Vòng Kim Tỏa, D-E-A-T-H, Hàng Quan Tài, Ngũ Linh)

import { getCardDef } from '../data/cards.js';
import { shuffleArray } from './rng.js';
import { getOptTag, normalizeEffect } from './effect_schema.js';
import { DESTINY_SEQ } from './board_hooks.js';
import { checkHacLongCondition } from './hac_long_rules.js';

const teamOf = (seat) => seat % 2;
const oppTeamOf = (seat) => 1 - (seat % 2);
const teamSeats = (teamIdx) => (teamIdx === 0 ? [0, 2] : [1, 3]);

export function isTagTrapLocked(state) {
  if (!state?.teams) return false;
  for (const b of state.teams) {
    for (const m of b.monsters || []) {
      if (m && m.faceUp && !m.effectsNegatedUntilEndOfTurn && getCardDef(m.id)?.trapLock) return true;
    }
  }
  return false;
}

export function isTagTribeTargetProtected(state, card, def) {
  if (!state?.teams || !card?.faceUp || !def) return false;
  const tribes = def.tribe || [];
  if (tribes.length === 0) return false;
  for (const b of state.teams) {
    for (const m of b.monsters || []) {
      if (!m || !m.faceUp || m.effectsNegatedUntilEndOfTurn) continue;
      const prot = getCardDef(m.id)?.protectTribeTarget;
      if (prot && tribes.includes(prot)) return true;
    }
  }
  return false;
}

export function isTagMonsterBound(state, monsterUid) {
  if (!state?.teams || !monsterUid) return false;
  const locked = isTagTrapLocked(state);
  let tDef = null;
  for (const b of state.teams) { const m = (b.monsters || []).find((x) => x?.uid === monsterUid); if (m) { tDef = getCardDef(m.id); break; } }
  for (const b of state.teams) {
    for (const s of b.spells || []) {
      if (!s || !s.faceUp || s.boundTargetUid !== monsterUid) continue;
      if ((locked || tDef?.trapImmune) && getCardDef(s.id)?.kind === 'trap') continue;
      return true;
    }
  }
  return false;
}

export function isTagProtectedFromDestruction(state, teamIndex, card, zone) {
  const board = state.teams?.[teamIndex];
  const defId = card?.id;
  if (!board || !defId) return false;
  const key = `t${teamIndex}:protect:${defId}`;
  if (defId === 'thuan_thien_kiem' && !(state.usedEffectsThisTurn || []).includes(key)) {
    if (board.monsters.some((m) => m && m.faceUp && m.id === 'binh_ngo_kiem_thanh')) {
      (state.usedEffectsThisTurn ||= []).push(key);
      return true;
    }
  }
  const prot = state.zoneProtections || [];
  if (zone === 'field' && prot.some((p) => p.team === teamIndex && p.scope === 'selfFieldEquip')) return true;
  if (zone === 'spells' && card.equipTargetUid && prot.some((p) => p.team === teamIndex && p.scope === 'selfFieldEquip')) return true;
  return false;
}

export function cleanupTagBoundTraps(state, monsterUid, events, sendSTFn) {
  if (!monsterUid || !state?.teams) return;
  for (let t = 0; t < state.teams.length; t++) {
    const spells = state.teams[t].spells || [];
    for (let slot = 0; slot < spells.length; slot++) {
      if (spells[slot]?.boundTargetUid === monsterUid) sendSTFn(state, t, 'spells', slot, events, 'TARGET_LEFT_FIELD');
    }
  }
}

export function cleanupTagDestinyBoardChain(state, teamIndex, cardId, events, sendSTFn) {
  if (!DESTINY_SEQ.includes(cardId) || state._cleaningDestinyBoard) return;
  state._cleaningDestinyBoard = true;
  try {
    const spells = state.teams[teamIndex]?.spells || [];
    for (let slot = 0; slot < spells.length; slot++) {
      if (spells[slot] && DESTINY_SEQ.includes(spells[slot].id)) sendSTFn(state, teamIndex, 'spells', slot, events, 'DESTINY_BROKEN');
    }
  } finally {
    state._cleaningDestinyBoard = false;
  }
}

export function triggerTagCoffinSellers(state, graveOwnerSeat, events, applyDmgFn) {
  if (state.winner !== null || typeof graveOwnerSeat !== 'number') return;
  const oppBoard = state.teams?.[oppTeamOf(graveOwnerSeat)];
  if (!oppBoard) return;
  let dmg = 0;
  for (const s of oppBoard.spells || []) {
    if (s && s.faceUp && getCardDef(s.id)?.coffinBurn) dmg += getCardDef(s.id).coffinBurn;
  }
  if (dmg > 0) applyDmgFn(state, graveOwnerSeat, dmg, events, 'EFFECT_DAMAGE');
}

export function advanceTagDestinyBoardOnEndPhase(state, endingSeat, events) {
  if (state.winner !== null || isTagTrapLocked(state)) return;
  const oppT = oppTeamOf(endingSeat);
  const oppBoard = state.teams?.[oppT];
  if (!oppBoard) return;
  const dCard = oppBoard.spells.find((s) => s && s.faceUp && s.id === 'so_sinh_tu_d');
  if (!dCard) return;
  const ownerSeat = dCard.controller ?? dCard.owner;
  const pl = state.players[ownerSeat];
  if (!pl || pl.eliminated) return;

  const faceUpIds = new Set(oppBoard.spells.filter((s) => s && s.faceUp).map((s) => s.id));
  const nextId = DESTINY_SEQ.slice(1).find((id) => !faceUpIds.has(id));
  if (!nextId) {
    state.winner = oppT; state.winReason = 'DESTINY_BOARD';
    events.push({ type: 'GAME_OVER', winner: oppT, winningTeam: oppT, reason: 'DESTINY_BOARD' });
    return;
  }
  const slot = oppBoard.spells.findIndex((s) => s === null);
  if (slot === -1) return;

  let card = null, from = null;
  const hIdx = pl.hand.findIndex((c) => c.id === nextId);
  if (hIdx !== -1) { [card] = pl.hand.splice(hIdx, 1); from = 'hand'; }
  else {
    const dIdx = pl.deck.findIndex((c) => c.id === nextId);
    if (dIdx !== -1) {
      [card] = pl.deck.splice(dIdx, 1);
      const sh = shuffleArray(pl.deck, state.rngState);
      pl.deck = sh.items; state.rngState = sh.rngState;
      from = 'deck';
    }
  }
  if (!card) return;
  card.controller = ownerSeat; card.faceUp = true; card.setTurn = null;
  oppBoard.spells[slot] = card;
  events.push({ type: 'DESTINY_LETTER_PLACED', player: ownerSeat, team: oppT, cardUid: card.uid, cardId: card.id, slot, from });
  events.push({ type: 'CARD_ACTIVATED', player: ownerSeat, team: oppT, cardUid: card.uid, cardId: card.id, zone: 'spells', slot });

  const nowUp = new Set(oppBoard.spells.filter((s) => s && s.faceUp).map((s) => s.id));
  if (DESTINY_SEQ.every((id) => nowUp.has(id))) {
    state.winner = oppT; state.winReason = 'DESTINY_BOARD';
    events.push({ type: 'GAME_OVER', winner: oppT, winningTeam: oppT, reason: 'DESTINY_BOARD' });
  }
}

export function flushTagExodiaFieldToGraveHooks(state, events, drawFn) {
  const queue = state?.pendingFieldToGraveCards;
  if (!Array.isArray(queue) || queue.length === 0 || state.winner !== null) return;
  const used = (state.usedEffectsThisTurn ||= []);
  for (const item of queue.splice(0)) {
    const pl = state.players?.[item.owner];
    if (!pl || pl.eliminated) continue;
    if (item.cardId === 'ngu_linh_long_huu' && item.reason === 'BATTLE') {
      const key = `${item.owner}:ngu_linh_long_huu:battleReturn`;
      const gIdx = pl.grave.findIndex((c) => c.uid === item.cardUid);
      if (!used.includes(key) && gIdx !== -1) {
        used.push(key);
        const [ret] = pl.grave.splice(gIdx, 1);
        pl.hand.push(ret);
        events.push({ type: 'CARD_SEARCHED', player: item.owner, cardUid: ret.uid, cardId: ret.id, reason: 'EXODIA_RETURN' });
      }
    }
    if (item.cardId === 'ngu_linh_lan_ta') {
      const key = `${item.owner}:ngu_linh_lan_ta:fieldToGraveDraw`;
      if (!used.includes(key)) { used.push(key); drawFn(state, item.owner, events, 'EFFECT'); }
    }
  }
}

export function hasTagSameTribePartner(state, teamIndex, sourceCard) {
  const tribes = sourceCard ? (getCardDef(sourceCard.id)?.tribe || []) : [];
  if (tribes.length === 0) return false;
  return (state.teams?.[teamIndex]?.monsters || []).some((m) =>
    m && m.faceUp && m.uid !== sourceCard.uid && (getCardDef(m.id)?.tribe || []).some((t) => tribes.includes(t))
  );
}

export function checkTagCondition(state, seat, rawEffect, sourceCard, context = {}) {
  const effect = normalizeEffect(rawEffect, sourceCard ? getCardDef(sourceCard.id) : null);
  if (!effect) return false;
  const used = state.usedEffectsThisTurn || [];
  if (effect.oncePerTurn && sourceCard) {
    const tag = getOptTag(effect);
    if (used.includes(`${seat}:${sourceCard.id}:${tag}`) || used.includes(`${sourceCard.uid}:${tag}`)) return false;
  }
  const cond = effect.condition;
  if (!cond) return true;
  const myT = teamOf(seat), oppT = oppTeamOf(seat);
  const pl = state.players[seat], myB = state.teams[myT], oppB = state.teams[oppT];

  if (cond.minSelfMonsters && myB.monsters.filter(Boolean).length < cond.minSelfMonsters) return false;
  if (cond.minSelfFaceUpMonsters && myB.monsters.filter((m) => m && m.faceUp).length < cond.minSelfFaceUpMonsters) return false;
  if (cond.minOppMonsters && oppB.monsters.filter(Boolean).length < cond.minOppMonsters) return false;
  if (cond.minOppFaceUpMonsters && oppB.monsters.filter((m) => m && m.faceUp).length < cond.minOppFaceUpMonsters) return false;
  if (cond.minOppSpellTraps && (oppB.spells.filter(Boolean).length + (oppB.field ? 1 : 0)) < cond.minOppSpellTraps) return false;
  if (cond.oppTurnOnly && teamOf(state.active) === myT) return false;
  if (cond.phase && state.phase !== cond.phase) return false;
  if (cond.noBattleConducted && state.battlePhaseConductedThisTurn) return false;
  if (cond.noNormalSummonUsed && state.active === seat && pl.normalSummonUsed) return false;
  if (cond.noMonsterSummonedThisTurn && (state.summonedMonsterThisTurn?.[seat] || state.summonLockedThisTurn?.[seat])) return false;
  if (Number.isFinite(cond.minSelfLp) && pl.lp < cond.minSelfLp) return false;
  if (Number.isFinite(cond.minEmptyMonsterSlots) && myB.monsters.filter((m) => m === null).length < cond.minEmptyMonsterSlots) return false;
  if (cond.hasBoundTarget) {
    const bUid = sourceCard?.boundTargetUid;
    if (!bUid || !state.teams.some((b) => b.monsters.some((m) => m && m.uid === bUid && m.faceUp))) return false;
  }
  if (Array.isArray(cond.exactGraveIds)) {
    const needEmpty = cond.exactGraveIds.length - (effect.cost?.tributeSelf ? 1 : 0);
    if (myB.monsters.filter((m) => m === null).length < needEmpty) return false;
    const teamGraves = teamSeats(myT).flatMap((s) => state.players[s]?.grave || []);
    const picked = new Set();
    for (const gid of cond.exactGraveIds) {
      const hit = teamGraves.find((c) => c.id === gid && !picked.has(c.uid));
      if (!hit) return false;
      picked.add(hit.uid);
    }
  }
  if (cond.hasOtherMonster && myB.monsters.filter((m) => m && m.uid !== sourceCard?.uid).length < 1) return false;
  if (cond.sameTribeOnField && !hasTagSameTribePartner(state, myT, sourceCard)) return false;
  if (cond.hasOnField) {
    const ids = new Set([
      ...myB.monsters.filter((c) => c && c.faceUp).map((c) => c.id),
      ...myB.spells.filter((c) => c && c.faceUp).map((c) => c.id),
      ...(myB.field && myB.field.faceUp ? [myB.field.id] : [])
    ]);
    if (!cond.hasOnField.every((id) => ids.has(id))) return false;
  }
  if (cond.summonedKind && context.summonKind !== cond.summonedKind) return false;
  if (cond.summonedFaceUp && (context.summonedAtk ?? -1) < 0) return false;
  if (Number.isFinite(cond.summonedMinAtk) && (context.summonedAtk ?? -1) < cond.summonedMinAtk) return false;
  if (Number.isFinite(cond.summonedMaxAtk) && (context.summonedAtk ?? Infinity) > cond.summonedMaxAtk) return false;
  if (cond.hasFaceUpBattleTarget && !(context.targetUid && (context.targetAtk ?? -1) >= 0)) return false;
  if (cond.targetHigherAtk && !(context.targetAtk > context.attackerAtk)) return false;
  if (cond.targetArchetype && (!context.targetId || getCardDef(context.targetId)?.archetype !== cond.targetArchetype)) return false;
  if (cond.respondKind) {
    const top = state.chain[state.chain.length - 1];
    if (!top || (!cond.respondAnySide && teamOf(top.player) === myT)) return false;
    if (cond.respondKind !== 'any' && getCardDef(top.cardId)?.kind !== cond.respondKind) return false;
  }
  return checkHacLongCondition(state, seat, cond, sourceCard, context, true);
}
