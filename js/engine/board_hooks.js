// Quy tắc lá trường (Jinzo cấm Bẫy, Lord of D. bảo vệ mục tiêu, Ràng buộc, Sổ Sinh Tử, Hàng Quan Tài) — module lá không phụ thuộc state.js

import { getCardDef } from '../data/cards.js';

export const DESTINY_SEQ = Object.freeze(['so_sinh_tu_d', 'tu_phu_e', 'tu_phu_a', 'tu_phu_t', 'tu_phu_h']);

export function isTrapLocked(state) {
  if (!state?.players) return false;
  for (const pl of state.players) {
    for (const m of pl.monsters || []) {
      if (m && m.faceUp && !m.effectsNegatedUntilEndOfTurn && getCardDef(m.id)?.trapLock) return true;
    }
  }
  return false;
}

export function isTribeTargetProtected(state, targetCard, targetDef) {
  if (!state?.players || !targetCard?.faceUp || !targetDef) return false;
  const targetTribes = targetDef.tribe || [];
  if (targetTribes.length === 0) return false;
  for (const pl of state.players) {
    for (const m of pl.monsters || []) {
      if (!m || !m.faceUp || m.effectsNegatedUntilEndOfTurn) continue;
      const protTribe = getCardDef(m.id)?.protectTribeTarget;
      if (protTribe && targetTribes.includes(protTribe)) return true;
    }
  }
  return false;
}

export function isMonsterBound(state, monsterUid) {
  if (!state?.players || !monsterUid) return false;
  const locked = isTrapLocked(state);
  let targetDef = null;
  for (const pl of state.players) { const m = (pl.monsters || []).find((x) => x?.uid === monsterUid); if (m) { targetDef = getCardDef(m.id); break; } }
  for (const pl of state.players) {
    for (const s of pl.spells || []) {
      if (!s || !s.faceUp || s.boundTargetUid !== monsterUid) continue;
      const def = getCardDef(s.id);
      if ((locked || targetDef?.trapImmune) && def?.kind === 'trap') continue;
      return true;
    }
  }
  return false;
}

export function applyFieldToGraveSpellHeal(state, card, events) {
  if (!card || !state?.players || state.winner !== null) return;
  const healAmt = getCardDef(card.id)?.graveHealFromField || 0;
  if (healAmt <= 0) return;
  const pl = state.players[card.owner];
  if (!pl || pl.eliminated) return;
  const before = pl.lp;
  pl.lp = before + healAmt;
  events.push({ type: 'LP_CHANGED', player: card.owner, delta: healAmt, before, lp: pl.lp, reason: 'EFFECT_HEAL' });
}

export function cleanupBoundTraps(state, monsterUid, events, sendSpellOrFieldToGraveFn) {
  if (!monsterUid || !state?.players) return;
  for (let p = 0; p < state.players.length; p++) {
    const spells = state.players[p].spells || [];
    for (let slot = 0; slot < spells.length; slot++) {
      const s = spells[slot];
      if (s && s.boundTargetUid === monsterUid) {
        sendSpellOrFieldToGraveFn(state, p, 'spells', slot, events, 'TARGET_LEFT_FIELD');
      }
    }
  }
}

export function cleanupDestinyBoardChain(state, playerIndex, cardId, events, sendSpellOrFieldToGraveFn) {
  if (!DESTINY_SEQ.includes(cardId) || state._cleaningDestinyBoard) return;
  state._cleaningDestinyBoard = true;
  try {
    const spells = state.players[playerIndex]?.spells || [];
    for (let slot = 0; slot < spells.length; slot++) {
      const s = spells[slot];
      if (s && DESTINY_SEQ.includes(s.id)) {
        sendSpellOrFieldToGraveFn(state, playerIndex, 'spells', slot, events, 'DESTINY_BROKEN');
      }
    }
  } finally {
    state._cleaningDestinyBoard = false;
  }
}

export function triggerCoffinSellers(state, graveOwnerIdx, events, checkVictoryByLPFn) {
  const oppIdx = 1 - graveOwnerIdx;
  const opp = state.players?.[oppIdx];
  const victim = state.players?.[graveOwnerIdx];
  if (!opp || !victim || state.winner !== null) return;
  let dmg = 0;
  for (const s of opp.spells || []) {
    if (s && s.faceUp && getCardDef(s.id)?.coffinBurn) dmg += getCardDef(s.id).coffinBurn;
  }
  if (dmg <= 0) return;
  const before = victim.lp;
  victim.lp = Math.max(0, before - dmg);
  events.push({ type: 'LP_CHANGED', player: graveOwnerIdx, delta: -dmg, before, lp: victim.lp, reason: 'EFFECT_DAMAGE' });
  checkVictoryByLPFn(state, events);
}
