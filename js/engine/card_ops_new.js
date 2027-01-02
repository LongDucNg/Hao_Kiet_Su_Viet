// Thực thi các phép toán hiệu ứng mới (Mục E & cân bằng) dùng chung cho cả 1vs1 và 2vs2 — thuần Engine

import { getCardDef } from '../data/cards.js';
import { openCoinChoicePending } from './coin_rules.js';
import { isCardImmuneToSource } from './card_mechanics.js';
import { hasEffectDestructionImmunity, tryBanishDragonLordProtection } from './hac_long_rules.js';
import { executeHacLongOp } from './hac_long_ops.js';

export function executeNewCardOp(state, link, op, events, ctx) {
  const act = link.player;
  const targetUid = link.targets?.[0] || null;
  const srcDef = getCardDef(link.cardId);

  switch (op.op) {
    case 'timeWizardCoin':
      openCoinChoicePending(state, link, op, events);
      return true;

    case 'reduceHandLevels': {
      state.handLevelReduction ||= {};
      state.handLevelReduction[act] = (state.handLevelReduction[act] || 0) + (op.amount || 2);
      events.push({ type: 'HAND_LEVEL_REDUCED', player: act, amount: op.amount || 2, cardId: link.cardId });
      return true;
    }

    case 'soulExchange': {
      if (!targetUid) return true;
      const loc = ctx.findFieldCard(state, targetUid);
      if (!loc || loc.zone !== 'monsters') return true;
      state.battlePhaseLockedThisTurn = true;
      (state.soulExchangeTargets ||= []).push({ player: act, targetUid });
      events.push({ type: 'SOUL_EXCHANGE_SET', player: act, targetUid, cardId: link.cardId });
      return true;
    }

    case 'ringOfDestruction': {
      if (!targetUid) return true;
      const loc = ctx.findFieldCard(state, targetUid);
      if (!loc || loc.zone !== 'monsters' || !loc.card.faceUp) return true;
      const tDef = getCardDef(loc.card.id);
      const monSide = ctx.is2v2 ? loc.teamIndex : loc.playerIndex;
      if (isCardImmuneToSource(loc.card, tDef, srcDef) || hasEffectDestructionImmunity(state, loc.card, monSide, ctx.selfSide, ctx.is2v2)) return true;
      if (tryBanishDragonLordProtection(state, monSide, loc.card, events, ctx.is2v2)) return true;
      const origAtk = tDef?.atk || 0;
      const targetCtrl = ctx.is2v2 ? (loc.card.controller ?? loc.card.owner) : loc.playerIndex;
      const dead = ctx.destroyMonsterAt(state, loc, events, 'EFFECT');
      if (!dead) return true;
      (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner, reason: 'EFFECT', byOpponent: monSide !== ctx.selfSide });
      if (origAtk > 0) {
        // Mình nhận sát thương bằng ATK gốc trước, nếu chưa thua thì địch mới nhận đúng số đó
        ctx.applyDamage(state, act, origAtk, events, 'EFFECT_DAMAGE');
        if (state.winner === null) ctx.applyDamage(state, targetCtrl, origAtk, events, 'EFFECT_DAMAGE');
      }
      return true;
    }

    case 'swordsOfRevealingLight': {
      const sLoc = ctx.findFieldCard(state, link.cardUid);
      if (sLoc?.card) {
        sLoc.card.swordsTurnsLeft = op.turns || 3;
        sLoc.card.swordsOwnerSide = ctx.selfSide;
      }
      const oppMons = ctx.getOppMonsters(state);
      const flipped = [];
      for (let slot = 0; slot < oppMons.length; slot++) {
        const m = oppMons[slot];
        if (!m || m.faceUp) continue;
        m.faceUp = true;
        const mCtrl = ctx.is2v2 ? (m.controller ?? m.owner) : ctx.oppSide;
        events.push({
          type: 'MONSTER_FLIPPED', player: mCtrl, ...(ctx.is2v2 ? { team: ctx.oppSide } : {}),
          slot, cardUid: m.uid, cardId: m.id, reason: 'EFFECT'
        });
        flipped.push({ cardUid: m.uid, cardId: m.id, owner: mCtrl });
      }
      if (flipped.length > 0) (state.pendingFlippedCards ||= []).push(...flipped);
      return true;
    }

    case 'damageAttackerAtk': {
      const atkUid = link.context?.attackerUid;
      const atkLoc = atkUid ? ctx.findFieldCard(state, atkUid) : null;
      const dmg = atkLoc?.card ? ctx.getStats(state, atkLoc.card).atk : (link.context?.attackerAtk || 0);
      const victim = ctx.is2v2 ? link.context?.attackerPlayer : ctx.oppSide;
      if (dmg > 0 && typeof victim === 'number') ctx.applyDamage(state, victim, dmg, events, 'EFFECT_DAMAGE');
      return true;
    }

    case 'protectBattleWhileSourceFaceUp': {
      const srcLoc = ctx.findFieldCard(state, link.cardUid);
      const monLoc = targetUid ? ctx.findFieldCard(state, targetUid) : null;
      if (!srcLoc || !srcLoc.card.faceUp || !monLoc || monLoc.zone !== 'monsters') return true;
      monLoc.card.battleProtectedByUids ||= [];
      if (!monLoc.card.battleProtectedByUids.includes(srcLoc.card.uid)) {
        monLoc.card.battleProtectedByUids.push(srcLoc.card.uid);
      }
      events.push({ type: 'BATTLE_PROTECT_SET', player: act, sourceUid: srcLoc.card.uid, targetUid: monLoc.card.uid, cardId: link.cardId });
      return true;
    }

    case 'returnTargetsToHand': {
      const uids = Array.isArray(link.targets) ? link.targets : (targetUid ? [targetUid] : []);
      for (const uid of uids) {
        if (!uid) continue;
        const card = ctx.takeFromSelfGrave(state, uid);
        if (!card) continue;
        card.usedAsFusionMaterial = false;
        state.players[act].hand.push(card);
        events.push({ type: 'CARD_SEARCHED', player: act, cardUid: card.uid, cardId: card.id });
      }
      return true;
    }

    default:
      return executeHacLongOp(state, link, op, events, ctx);
  }
}
