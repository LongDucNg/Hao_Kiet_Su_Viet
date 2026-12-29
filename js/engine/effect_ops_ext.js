// Thao tác hiệu ứng mở rộng (Thần Minh Battle City & cơ chế 4 archetype mới) — thuần Engine, không đụng DOM

import { getCardDef } from '../data/cards.js';
import { flipCoin, nextInt, rollDie } from './rng.js';
import { PLAYER_COUNT, checkVictoryByLP, createCardInstance, findFieldCard, sendMonsterToGrave, sendSpellOrFieldToGrave } from './state.js';
import { triggerCoffinSellers } from './board_hooks.js';

export function findAnyCardByUid(state, uid) {
  if (!state || !uid) return null;
  const onField = findFieldCard(state, uid);
  if (onField) return onField.card;
  for (let p = 0; p < PLAYER_COUNT; p++) {
    const pl = state.players[p];
    for (const list of [pl.hand, pl.grave, pl.banished, pl.extra, pl.deck]) {
      const hit = list?.find((c) => c && c.uid === uid);
      if (hit) return hit;
    }
  }
  return null;
}

export function isImmuneToSpellTrap(targetCard, targetDef, sourceDef) {
  if (!targetCard || !targetCard.faceUp || !targetDef || !sourceDef) return false;
  if (sourceDef.kind !== 'spell' && sourceDef.kind !== 'trap') return false;
  return Boolean(targetDef.divine);
}

export function executeExtendedOp(state, link, op, events, helpers) {
  const selfIdx = link.player;
  const oppIdx = 1 - selfIdx;
  const targetUid = link.targets?.[0] || null;

  switch (op.op) {
    case 'sliferDrain': {
      const uid = link.context?.summonedUid;
      const loc = uid ? findFieldCard(state, uid) : null;
      if (!loc || loc.zone !== 'monsters' || !loc.card.faceUp) return true;
      const amt = op.amount ?? 2000;
      const isAtk = loc.card.position === 'ATK';
      const mod = { atk: isAtk ? -amt : 0, def: isAtk ? 0 : -amt, duration: 'permanent', sourceUid: link.cardUid, sourceCardId: link.cardId, sourceKind: 'monster' };
      loc.card.modifiers.push(mod);
      events.push({ type: 'STAT_MODIFIED', player: selfIdx, cardUid: loc.card.uid, cardId: loc.card.id, atk: mod.atk, def: mod.def });
      const stats = helpers.getEffectiveStats(state, loc.card);
      if ((isAtk ? stats.atk : stats.def) <= 0 && !getCardDef(loc.card.id)?.immuneToOppEffectDestroy) {
        const dead = sendMonsterToGrave(state, loc.playerIndex, loc.slot, events, 'EFFECT');
        if (dead) (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner });
      }
      return true;
    }
    case 'payLpTo': {
      const selfLoc = findFieldCard(state, link.cardUid);
      if (!selfLoc?.card || selfLoc.zone !== 'monsters' || !selfLoc.card.faceUp) return true;
      const pl = state.players[selfIdx];
      const leave = op.leaveLp ?? 100;
      const paid = Math.floor(Math.max(0, pl.lp - leave) / 100) * 100;
      if (paid <= 0) return true;
      const before = pl.lp;
      pl.lp = before - paid;
      events.push({ type: 'LP_CHANGED', player: selfIdx, delta: -paid, before, lp: pl.lp, reason: 'EFFECT_PAY_LP' });
      selfLoc.card.modifiers.push({ atk: paid, def: paid, duration: 'permanent', sourceUid: link.cardUid, sourceCardId: link.cardId, sourceKind: 'monster' });
      events.push({ type: 'STAT_MODIFIED', player: selfIdx, cardUid: selfLoc.card.uid, cardId: selfLoc.card.id, atk: paid, def: paid });
      checkVictoryByLP(state, events);
      return true;
    }
    case 'negateBattleDamage':
      if (state.battleContext) state.battleContext.negateDamageFor = selfIdx;
      events.push({ type: 'BATTLE_DAMAGE_NEGATED', player: selfIdx, cardId: link.cardId });
      return true;
    case 'negateAttack':
      if (state.battleContext) state.battleContext.attackNegated = true;
      events.push({ type: 'ATTACK_NEGATED', player: selfIdx, cardId: link.cardId });
      return true;
    case 'spawnTokens': {
      const pl = state.players[selfIdx];
      const maxCount = op.count || 1;
      let spawned = 0;
      for (let slot = 0; slot < pl.monsters.length && spawned < maxCount; slot++) {
        if (pl.monsters[slot] !== null) continue;
        const tok = createCardInstance(op.tokenId, selfIdx, `tok_${state.nextUid++}`);
        Object.assign(tok, {
          isToken: true, faceUp: true, position: op.position || 'DEF', summonTurn: state.turn,
          destroyAtEndPhase: Boolean(op.destroyAtEndPhase), cannotTributeForSummon: Boolean(op.cannotTribute)
        });
        pl.monsters[slot] = tok;
        spawned += 1;
        events.push({ type: 'MONSTER_SUMMONED', player: selfIdx, slot, cardUid: tok.uid, cardId: tok.id, method: 'SPECIAL', from: 'token', position: tok.position });
      }
      if (op.lockNormalSummon) pl.normalSummonUsed = true;
      return true;
    }
    case 'bindTarget': {
      const trapLoc = findFieldCard(state, link.cardUid);
      const monLoc = targetUid ? findFieldCard(state, targetUid) : null;
      if (!trapLoc || !monLoc || monLoc.zone !== 'monsters' || !monLoc.card.faceUp) {
        if (trapLoc) sendSpellOrFieldToGrave(state, trapLoc.playerIndex, trapLoc.zone, trapLoc.slot, events, 'EFFECT');
        return true;
      }
      trapLoc.card.boundTargetUid = monLoc.card.uid;
      events.push({ type: 'MONSTER_BOUND', player: selfIdx, trapUid: trapLoc.card.uid, targetUid: monLoc.card.uid, cardId: link.cardId });
      return true;
    }
    case 'setFlagById': {
      for (const m of state.players[selfIdx].monsters) {
        if (m && m.faceUp && m.id === op.cardId && op.flag) m[op.flag] = op.value;
      }
      return true;
    }
    case 'crushCardVirus': {
      const minAtk = op.minAtk ?? 1500;
      const opp = state.players[oppIdx];
      for (let slot = 0; slot < opp.monsters.length; slot++) {
        const m = opp.monsters[slot];
        if (!m || !m.faceUp) continue;
        const mDef = getCardDef(m.id);
        if (mDef?.divine || mDef?.immuneToOppEffectDestroy) continue;
        if (helpers.getEffectiveStats(state, m).atk >= minAtk) {
          const dead = sendMonsterToGrave(state, oppIdx, slot, events, 'EFFECT');
          if (dead) (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner });
        }
      }
      for (let i = opp.hand.length - 1; i >= 0; i--) {
        const c = opp.hand[i];
        const d = getCardDef(c.id);
        if (d?.kind === 'monster' && !d.divine && (d.atk || 0) >= minAtk) {
          opp.hand.splice(i, 1);
          opp.grave.push(c);
          events.push({ type: 'CARD_DISCARDED', player: oppIdx, cardUid: c.uid, cardId: c.id, reason: 'EFFECT' });
          triggerCoffinSellers(state, c.owner, events, checkVictoryByLP);
        }
      }
      return true;
    }
    case 'timeWizardCoin': {
      const flip = flipCoin(state.rngState);
      state.rngState = flip.rngState;
      const won = flip.result === 1;
      events.push({ type: 'COIN_FLIPPED', player: selfIdx, cardUid: link.cardUid, cardId: link.cardId, result: won ? 'HEADS' : 'TAILS' });
      if (won) {
        const opp = state.players[oppIdx];
        for (let slot = 0; slot < opp.monsters.length; slot++) {
          if (!opp.monsters[slot] || getCardDef(opp.monsters[slot].id)?.immuneToOppEffectDestroy) continue;
          const dead = sendMonsterToGrave(state, oppIdx, slot, events, 'EFFECT');
          if (dead) (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner });
        }
        // Tiến hóa Rồng Con trên sân thành Thiên Niên Long từ Extra Deck nếu có!
        const self = state.players[selfIdx];
        const babySlot = self.monsters.findIndex((m) => m && m.faceUp && m.id === 'rong_con');
        const tdIdx = self.extra.findIndex((c) => c.id === 'thien_nien_long');
        if (babySlot !== -1 && tdIdx !== -1) {
          sendMonsterToGrave(state, selfIdx, babySlot, events, 'EFFECT');
          const [td] = self.extra.splice(tdIdx, 1);
          helpers.specialSummonCard(state, selfIdx, td, 'extra', 'ATK', events);
        }
      } else {
        const self = state.players[selfIdx];
        let totalAtk = 0;
        for (let slot = 0; slot < self.monsters.length; slot++) {
          const m = self.monsters[slot];
          if (!m) continue;
          if (m.faceUp) totalAtk += helpers.getEffectiveStats(state, m).atk;
          const dead = sendMonsterToGrave(state, selfIdx, slot, events, 'EFFECT');
          if (dead) (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner });
        }
        const selfDmg = Math.floor((totalAtk / 2) / 100) * 100;
        if (selfDmg > 0) {
          const before = self.lp;
          self.lp = Math.max(0, before - selfDmg);
          events.push({ type: 'LP_CHANGED', player: selfIdx, delta: -selfDmg, before, lp: self.lp, reason: 'EFFECT_DAMAGE' });
          checkVictoryByLP(state, events);
        }
      }
      return true;
    }
    case 'diceStatAll': {
      const rolled = rollDie(state.rngState, 6);
      state.rngState = rolled.rngState;
      const delta = rolled.result * (op.perPip ?? 100) * (op.sign ?? 1);
      events.push({ type: 'DICE_ROLLED', player: selfIdx, cardUid: link.cardUid, cardId: link.cardId, roll: rolled.result, delta });
      const targetSide = op.side === 'opp' ? oppIdx : selfIdx;
      const srcKind = getCardDef(link.cardId)?.kind || null;
      for (const m of state.players[targetSide].monsters) {
        if (!m || !m.faceUp) continue;
        m.modifiers.push({ atk: delta, def: delta, duration: op.duration || 'endOfTurn', sourceUid: link.cardUid, sourceCardId: link.cardId, sourceKind: srcKind });
        events.push({ type: 'STAT_MODIFIED', player: selfIdx, cardUid: m.uid, cardId: m.id, atk: delta, def: delta });
      }
      return true;
    }
    case 'stealGraveMonster': {
      if (!targetUid) return true;
      const opp = state.players[oppIdx];
      const gIdx = opp.grave.findIndex((c) => c.uid === targetUid);
      if (gIdx === -1) return true;
      const [card] = opp.grave.splice(gIdx, 1);
      if (helpers.specialSummonCard(state, selfIdx, card, 'grave', op.position || 'ATK', events)) {
        state.pendingSpecialSummon = { player: selfIdx, cardUid: card.uid, cardId: card.id, method: 'SPECIAL' };
      } else {
        opp.grave.splice(gIdx, 0, card);
      }
      return true;
    }
    case 'reviveSelfFromGrave': {
      const pl = state.players[selfIdx];
      const gIdx = pl.grave.findIndex((c) => c.uid === link.cardUid);
      if (gIdx === -1) return true;
      const [card] = pl.grave.splice(gIdx, 1);
      if (helpers.specialSummonCard(state, selfIdx, card, 'grave', op.position || 'DEF', events)) {
        state.pendingSpecialSummon = { player: selfIdx, cardUid: card.uid, cardId: card.id, method: 'SPECIAL' };
      } else {
        pl.grave.splice(gIdx, 0, card);
      }
      return true;
    }
    case 'oppRandomDiscard': {
      const opp = state.players[oppIdx];
      const count = Math.min(op.count || 1, opp.hand.length);
      for (let i = 0; i < count; i++) {
        const pick = nextInt(state.rngState, opp.hand.length);
        state.rngState = pick.rngState;
        const [card] = opp.hand.splice(pick.value, 1);
        opp.grave.push(card);
        events.push({ type: 'CARD_DISCARDED', player: oppIdx, cardUid: card.uid, cardId: card.id, reason: 'EFFECT' });
        if (getCardDef(card.id)?.kind === 'monster') triggerCoffinSellers(state, card.owner, events, checkVictoryByLP);
      }
      return true;
    }
    case 'summonAsTrapMonster': {
      const trapLoc = findFieldCard(state, link.cardUid);
      const pl = state.players[selfIdx];
      const mSlot = pl.monsters.findIndex((m) => m === null);
      if (!trapLoc || trapLoc.zone !== 'spells' || mSlot === -1) return true;
      const card = trapLoc.card;
      pl.spells[trapLoc.slot] = null;
      Object.assign(card, {
        faceUp: true, position: op.position || 'DEF', summonTurn: state.turn, setTurn: null,
        attacked: false, cannotAttackThisTurn: false, cannotAttackForever: Boolean(op.cannotAttack),
        isTrapMonster: true, trapMonsterStats: { atk: op.atk ?? 0, def: op.def ?? 3000 },
        equips: [], modifiers: []
      });
      pl.monsters[mSlot] = card;
      events.push({ type: 'MONSTER_SUMMONED', player: selfIdx, slot: mSlot, cardUid: card.uid, cardId: card.id, method: 'SPECIAL', from: 'spells', position: card.position });
      state.pendingSpecialSummon = { player: selfIdx, cardUid: card.uid, cardId: card.id, method: 'SPECIAL' };
      return true;
    }
    case 'specialSummonExactFromGrave': {
      const pl = state.players[selfIdx];
      const ids = op.ids || [];
      const emptyCount = pl.monsters.filter((m) => m === null).length;
      if (emptyCount < ids.length) return true;
      const found = [];
      const used = new Set();
      for (const id of ids) {
        const hit = pl.grave.find((c) => c.id === id && !used.has(c.uid));
        if (!hit) return true;
        used.add(hit.uid);
        found.push(hit.uid);
      }
      for (const uid of found) {
        const idx = pl.grave.findIndex((c) => c.uid === uid);
        if (idx === -1) continue;
        const [card] = pl.grave.splice(idx, 1);
        helpers.specialSummonCard(state, selfIdx, card, 'grave', op.position || 'ATK', events);
      }
      return true;
    }
    case 'damageDestroyedOrigAtk': {
      const dmg = link.context?.destroyedOrigAtk || 0;
      if (dmg > 0) {
        const before = state.players[oppIdx].lp;
        state.players[oppIdx].lp = Math.max(0, before - dmg);
        events.push({ type: 'LP_CHANGED', player: oppIdx, delta: -dmg, before, lp: state.players[oppIdx].lp, reason: 'EFFECT_DAMAGE' });
        checkVictoryByLP(state, events);
      }
      return true;
    }
    case 'takeControl': {
      if (!targetUid) return true;
      const loc = findFieldCard(state, targetUid);
      const pl = state.players[selfIdx];
      const dstSlot = pl.monsters.findIndex((m) => m === null);
      if (!loc || loc.zone !== 'monsters' || !loc.card.faceUp || loc.playerIndex === selfIdx || dstSlot === -1) return true;
      const card = loc.card;
      state.players[loc.playerIndex].monsters[loc.slot] = null;
      pl.monsters[dstSlot] = card;
      events.push({ type: 'CONTROL_CHANGED', player: selfIdx, from: loc.playerIndex, slot: dstSlot, cardUid: card.uid, cardId: card.id });
      return true;
    }
    default:
      return false;
  }
}
