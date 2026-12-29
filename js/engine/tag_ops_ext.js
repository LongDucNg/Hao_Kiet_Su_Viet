// Phép toán hiệu ứng mở rộng cho 2vs2 Tag Duel (Thần Minh, Battle City, Ngũ Hành, Ngũ Linh) — đồng bộ 100% với effect_ops_ext.js

import { getCardDef } from '../data/cards.js';
import { flipCoin, nextInt, rollDie } from './rng.js';
import { createCardInstance } from './state.js';
import { startReorderTopDeckPending } from './exodia_rules.js';
import {
  TAG_MONSTER_SLOTS, findTagFieldCard, getAliveTeamSeats, oppTeamOf,
  sendTagMonsterToGrave, sendTagSpellOrFieldToGrave, teamOf, teamSeats
} from './tag_state.js';
import { triggerTagCoffinSellers } from './tag_hooks.js';

export function executeTagExtendedOp(state, link, op, events, helpers) {
  const act = link.player, myT = teamOf(act), oppT = oppTeamOf(act);
  const myB = state.teams[myT], oppB = state.teams[oppT];
  const targetUid = link.targets?.[0] || null;
  const oppAlive = getAliveTeamSeats(state, oppT);

  switch (op.op) {
    case 'sliferDrain': {
      const uid = link.context?.summonedUid;
      const loc = uid ? findTagFieldCard(state, uid) : null;
      if (!loc || loc.zone !== 'monsters' || !loc.card.faceUp) return true;
      const amt = op.amount ?? 2000, isAtk = loc.card.position === 'ATK';
      const mod = { atk: isAtk ? -amt : 0, def: isAtk ? 0 : -amt, duration: 'permanent', sourceUid: link.cardUid, sourceCardId: link.cardId, sourceKind: 'monster' };
      loc.card.modifiers.push(mod);
      events.push({ type: 'STAT_MODIFIED', player: act, cardUid: loc.card.uid, cardId: loc.card.id, atk: mod.atk, def: mod.def });
      const st = helpers.getTagEffectiveStats(state, loc.card);
      if ((isAtk ? st.atk : st.def) <= 0 && !getCardDef(loc.card.id)?.immuneToOppEffectDestroy) {
        const dead = sendTagMonsterToGrave(state, loc.teamIndex, loc.slot, events, 'EFFECT');
        if (dead) (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner });
      }
      return true;
    }
    case 'payLpTo': {
      const selfLoc = findTagFieldCard(state, link.cardUid);
      if (!selfLoc || selfLoc.zone !== 'monsters' || !selfLoc.card.faceUp) return true;
      const pl = state.players[act], leave = op.leaveLp ?? 100;
      const paid = Math.floor(Math.max(0, pl.lp - leave) / 100) * 100;
      if (paid <= 0) return true;
      helpers.applyTagDamage(state, act, paid, events, 'EFFECT_PAY_LP');
      selfLoc.card.modifiers.push({ atk: paid, def: paid, duration: 'permanent', sourceUid: link.cardUid, sourceCardId: link.cardId, sourceKind: 'monster' });
      events.push({ type: 'STAT_MODIFIED', player: act, cardUid: selfLoc.card.uid, cardId: selfLoc.card.id, atk: paid, def: paid });
      return true;
    }
    case 'negateBattleDamage':
      if (state.battleContext) state.battleContext.negateDamageTeam = myT;
      events.push({ type: 'BATTLE_DAMAGE_NEGATED', player: act, cardId: link.cardId });
      return true;
    case 'negateAttack':
      if (state.battleContext) state.battleContext.attackNegated = true;
      events.push({ type: 'ATTACK_NEGATED', player: act, cardId: link.cardId });
      return true;
    case 'spawnTokens': {
      const maxCount = op.count || 1;
      let spawned = 0;
      for (let slot = 0; slot < myB.monsters.length && spawned < maxCount; slot++) {
        if (myB.monsters[slot] !== null) continue;
        const tok = createCardInstance(op.tokenId, act, `ttok_${(state.uidCounter = (state.uidCounter || 1) + 1)}`);
        Object.assign(tok, {
          controller: act, isToken: true, faceUp: true, position: op.position || 'DEF', summonTurn: state.turn,
          destroyAtEndPhase: Boolean(op.destroyAtEndPhase), cannotTributeForSummon: Boolean(op.cannotTribute)
        });
        myB.monsters[slot] = tok;
        spawned += 1;
        events.push({ type: 'MONSTER_SUMMONED', player: act, owner: act, controller: act, team: myT, zone: 'monsters', slot, cardUid: tok.uid, cardId: tok.id, method: 'SPECIAL', from: 'token', position: tok.position, faceUp: true });
      }
      if (op.lockNormalSummon) state.players[act].normalSummonUsed = true;
      return true;
    }
    case 'bindTarget': {
      const trapLoc = findTagFieldCard(state, link.cardUid);
      const monLoc = targetUid ? findTagFieldCard(state, targetUid) : null;
      if (!trapLoc || !monLoc || monLoc.zone !== 'monsters' || !monLoc.card.faceUp) {
        if (trapLoc) sendTagSpellOrFieldToGrave(state, trapLoc.teamIndex, trapLoc.zone, trapLoc.slot, events, 'EFFECT');
        return true;
      }
      trapLoc.card.boundTargetUid = monLoc.card.uid;
      events.push({ type: 'MONSTER_BOUND', player: act, team: myT, trapUid: trapLoc.card.uid, targetUid: monLoc.card.uid, cardId: link.cardId });
      return true;
    }
    case 'setFlag': {
      const card = findTagFieldCard(state, link.cardUid)?.card;
      if (card && op.flag) card[op.flag] = op.value;
      return true;
    }
    case 'setFlagById':
      for (const m of myB.monsters) if (m && m.faceUp && m.id === op.cardId && op.flag) m[op.flag] = op.value;
      return true;
    case 'protectZone':
      (state.zoneProtections ||= []).push({ player: act, team: myT, scope: op.scope, duration: op.duration || 'endOfTurn' });
      return true;
    case 'returnToHand': {
      if (!targetUid) return true;
      for (const s of teamSeats(myT)) {
        const gIdx = state.players[s].grave.findIndex((c) => c.uid === targetUid);
        if (gIdx !== -1) {
          const [card] = state.players[s].grave.splice(gIdx, 1);
          state.players[act].hand.push(card);
          events.push({ type: 'CARD_SEARCHED', player: act, cardUid: card.uid, cardId: card.id });
          return true;
        }
      }
      return true;
    }
    case 'setTrapFromGrave': {
      const slot = myB.spells.findIndex((s) => s === null);
      if (slot === -1 || !targetUid) return true;
      for (const s of teamSeats(myT)) {
        const gIdx = state.players[s].grave.findIndex((c) => c.uid === targetUid);
        if (gIdx !== -1) {
          const [card] = state.players[s].grave.splice(gIdx, 1);
          card.controller = act; card.faceUp = false; card.setTurn = state.turn;
          myB.spells[slot] = card;
          events.push({ type: 'CARD_SET', player: act, owner: card.owner, controller: act, team: myT, zone: 'spells', slot, cardUid: card.uid, cardId: card.id });
          return true;
        }
      }
      return true;
    }
    case 'crushCardVirus': {
      const minAtk = op.minAtk ?? 1500;
      for (let slot = 0; slot < oppB.monsters.length; slot++) {
        const m = oppB.monsters[slot];
        if (!m || !m.faceUp) continue;
        const md = getCardDef(m.id);
        if (md?.divine || md?.immuneToOppEffectDestroy) continue;
        if (helpers.getTagEffectiveStats(state, m).atk >= minAtk) {
          const dead = sendTagMonsterToGrave(state, oppT, slot, events, 'EFFECT');
          if (dead) (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner });
        }
      }
      for (const os of oppAlive) {
        const oppPl = state.players[os];
        for (let i = oppPl.hand.length - 1; i >= 0; i--) {
          const c = oppPl.hand[i], d = getCardDef(c.id);
          if (d?.kind === 'monster' && !d.divine && (d.atk || 0) >= minAtk) {
            oppPl.hand.splice(i, 1); oppPl.grave.push(c);
            events.push({ type: 'CARD_DISCARDED', player: os, cardUid: c.uid, cardId: c.id, reason: 'EFFECT' });
            triggerTagCoffinSellers(state, c.owner, events, helpers.applyTagDamage);
          }
        }
      }
      return true;
    }
    case 'timeWizardCoin': {
      const flip = flipCoin(state.rngState);
      state.rngState = flip.rngState;
      const won = flip.result === 1;
      events.push({ type: 'COIN_FLIPPED', player: act, cardUid: link.cardUid, cardId: link.cardId, result: won ? 'HEADS' : 'TAILS' });
      if (won) {
        for (let slot = 0; slot < TAG_MONSTER_SLOTS; slot++) {
          const m = oppB.monsters[slot];
          if (!m || getCardDef(m.id)?.immuneToOppEffectDestroy) continue;
          const dead = sendTagMonsterToGrave(state, oppT, slot, events, 'EFFECT');
          if (dead) (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner });
        }
        const babySlot = myB.monsters.findIndex((m) => m && m.faceUp && m.id === 'rong_con');
        const tdIdx = state.players[act].extra.findIndex((c) => c.id === 'thien_nien_long');
        if (babySlot !== -1 && tdIdx !== -1) {
          sendTagMonsterToGrave(state, myT, babySlot, events, 'EFFECT');
          const [td] = state.players[act].extra.splice(tdIdx, 1);
          helpers.specialSummonTagCard(state, act, td, 'extra', 'ATK', events);
        }
      } else {
        let totalAtk = 0;
        for (let slot = 0; slot < TAG_MONSTER_SLOTS; slot++) {
          const m = myB.monsters[slot];
          if (!m) continue;
          if (m.faceUp) totalAtk += helpers.getTagEffectiveStats(state, m).atk;
          const dead = sendTagMonsterToGrave(state, myT, slot, events, 'EFFECT');
          if (dead) (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner });
        }
        const dmg = Math.floor((totalAtk / 2) / 100) * 100;
        if (dmg > 0) helpers.applyTagDamage(state, act, dmg, events, 'EFFECT_DAMAGE');
      }
      return true;
    }
    case 'diceStatAll': {
      const rolled = rollDie(state.rngState, 6);
      state.rngState = rolled.rngState;
      const delta = rolled.result * (op.perPip ?? 100) * (op.sign ?? 1);
      events.push({ type: 'DICE_ROLLED', player: act, cardUid: link.cardUid, cardId: link.cardId, roll: rolled.result, delta });
      const b = op.side === 'opp' ? oppB : myB, srcKind = getCardDef(link.cardId)?.kind || null;
      for (const m of b.monsters) {
        if (!m || !m.faceUp) continue;
        m.modifiers.push({ atk: delta, def: delta, duration: op.duration || 'endOfTurn', sourceUid: link.cardUid, sourceCardId: link.cardId, sourceKind: srcKind });
        events.push({ type: 'STAT_MODIFIED', player: act, cardUid: m.uid, cardId: m.id, atk: delta, def: delta });
      }
      return true;
    }
    case 'stealGraveMonster': {
      if (!targetUid) return true;
      for (const os of teamSeats(oppT)) {
        const gIdx = state.players[os].grave.findIndex((c) => c.uid === targetUid);
        if (gIdx === -1) continue;
        const [card] = state.players[os].grave.splice(gIdx, 1);
        if (helpers.specialSummonTagCard(state, act, card, 'grave', op.position || 'ATK', events)) {
          state.pendingSpecialSummon = { player: act, cardUid: card.uid, cardId: card.id, method: 'SPECIAL' };
        } else state.players[os].grave.splice(gIdx, 0, card);
        return true;
      }
      return true;
    }
    case 'reviveSelfFromGrave': {
      const pl = state.players[act], gIdx = pl.grave.findIndex((c) => c.uid === link.cardUid);
      if (gIdx === -1) return true;
      const [card] = pl.grave.splice(gIdx, 1);
      if (helpers.specialSummonTagCard(state, act, card, 'grave', op.position || 'DEF', events)) {
        state.pendingSpecialSummon = { player: act, cardUid: card.uid, cardId: card.id, method: 'SPECIAL' };
      } else pl.grave.splice(gIdx, 0, card);
      return true;
    }
    case 'oppRandomDiscard': {
      const targets = oppAlive.filter((s) => state.players[s].hand.length > 0);
      if (targets.length === 0) return true;
      const victimSeat = targets[0], vPl = state.players[victimSeat];
      const count = Math.min(op.count || 1, vPl.hand.length);
      for (let i = 0; i < count; i++) {
        const pick = nextInt(state.rngState, vPl.hand.length); state.rngState = pick.rngState;
        const [card] = vPl.hand.splice(pick.value, 1); vPl.grave.push(card);
        events.push({ type: 'CARD_DISCARDED', player: victimSeat, cardUid: card.uid, cardId: card.id, reason: 'EFFECT' });
        if (getCardDef(card.id)?.kind === 'monster') triggerTagCoffinSellers(state, card.owner, events, helpers.applyTagDamage);
      }
      return true;
    }
    case 'summonAsTrapMonster': {
      const trapLoc = findTagFieldCard(state, link.cardUid), mSlot = myB.monsters.findIndex((m) => m === null);
      if (!trapLoc || trapLoc.zone !== 'spells' || mSlot === -1) return true;
      const card = trapLoc.card; myB.spells[trapLoc.slot] = null;
      Object.assign(card, {
        controller: act, faceUp: true, position: op.position || 'DEF', summonTurn: state.turn, setTurn: null,
        attacked: false, cannotAttackThisTurn: false, cannotAttackForever: Boolean(op.cannotAttack),
        isTrapMonster: true, trapMonsterStats: { atk: op.atk ?? 0, def: op.def ?? 3000 }, equips: [], modifiers: []
      });
      myB.monsters[mSlot] = card;
      events.push({ type: 'MONSTER_SUMMONED', player: act, owner: card.owner, controller: act, team: myT, zone: 'monsters', slot: mSlot, cardUid: card.uid, cardId: card.id, method: 'SPECIAL', from: 'spells', position: card.position, faceUp: true });
      state.pendingSpecialSummon = { player: act, cardUid: card.uid, cardId: card.id, method: 'SPECIAL' };
      return true;
    }
    case 'specialSummonExactFromGrave': {
      const ids = op.ids || [];
      if (myB.monsters.filter((m) => m === null).length < ids.length) return true;
      const picks = [], used = new Set();
      for (const id of ids) {
        let hit = null;
        for (const s of teamSeats(myT)) {
          const c = state.players[s].grave.find((x) => x.id === id && !used.has(x.uid));
          if (c) { hit = { seat: s, uid: c.uid }; break; }
        }
        if (!hit) return true;
        used.add(hit.uid); picks.push(hit);
      }
      for (const pk of picks) {
        const idx = state.players[pk.seat].grave.findIndex((c) => c.uid === pk.uid);
        if (idx === -1) continue;
        const [card] = state.players[pk.seat].grave.splice(idx, 1);
        helpers.specialSummonTagCard(state, act, card, 'grave', op.position || 'ATK', events);
      }
      return true;
    }
    case 'damageDestroyedOrigAtk': {
      const dmg = link.context?.destroyedOrigAtk || 0;
      const tp = link.context?.destroyedController ?? oppAlive[0];
      if (dmg > 0 && typeof tp === 'number') helpers.applyTagDamage(state, tp, dmg, events, 'EFFECT_DAMAGE');
      return true;
    }
    case 'takeControl': {
      const loc = targetUid ? findTagFieldCard(state, targetUid) : null;
      const dstSlot = myB.monsters.findIndex((m) => m === null);
      if (!loc || loc.zone !== 'monsters' || !loc.card.faceUp || loc.teamIndex === myT || dstSlot === -1) return true;
      const card = loc.card; state.teams[loc.teamIndex].monsters[loc.slot] = null;
      card.controller = act; myB.monsters[dstSlot] = card;
      events.push({ type: 'CONTROL_CHANGED', player: act, team: myT, fromTeam: loc.teamIndex, slot: dstSlot, cardUid: card.uid, cardId: card.id });
      return true;
    }
    case 'reorderTopDeck':
      startReorderTopDeckPending(state, act, op.count || 2, events);
      return true;
    default:
      return false;
  }
}
