// Thực thi từng phép toán hiệu ứng trong chế độ 2vs2 Tag Duel (đồng bộ 100% với 1vs1 + ủy quyền phép toán mở rộng sang tag_ops_ext.js)

import { getCardDef } from '../data/cards.js';
import { matchesNormalizedFilter, normalizeEffect } from './effect_schema.js';
import { applyOnEquipHooks, isMonsterRevivable } from './position_pending.js';
import {
  banishTagCard, destroyTagAttachedEquips, findTagFieldCard, getAliveTeamSeats,
  oppTeamOf, sendTagMonsterToGrave, sendTagSpellOrFieldToGrave, teamOf
} from './tag_state.js';
import { isTagProtectedFromDestruction } from './tag_hooks.js';
import { applyTagDamage, drawTagCard, getTagEffectiveStats, getTagFusionCandidates, specialSummonTagCard } from './tag_effects.js';
import { startTagMiracleFusionPending, startTagRitualPending } from './tag_special.js';
import { executeTagExtendedOp } from './tag_ops_ext.js';
import { isCardImmuneToSource } from './card_mechanics.js';
import { hasEffectDestructionImmunity, tryBanishDragonLordProtection } from './hac_long_rules.js';

function resolveTagStatTargets(state, link, op, myT, oppT, targetUid) {
  const myB = state.teams[myT], oppB = state.teams[oppT];
  if (op.scope === 'self') return [findTagFieldCard(state, link.cardUid)?.card].filter(Boolean);
  if (op.scope === 'attacker') return [findTagFieldCard(state, link.context?.attackerUid)?.card].filter((m) => m?.faceUp);
  if (op.scope === 'battleTarget') return [findTagFieldCard(state, link.context?.targetUid)?.card].filter((m) => m?.faceUp);
  if (op.scope === 'summoned') return [findTagFieldCard(state, link.context?.summonedUid)?.card].filter((m) => m?.faceUp);
  if (op.scope === 'allSelfMonsters') return myB.monsters.filter((m) => m?.faceUp);
  if (op.scope === 'allOppMonsters') return oppB.monsters.filter((m) => m?.faceUp);
  if (op.scope === 'sameElementOrArchetype') {
    const srcDef = getCardDef(link.cardId);
    return myB.monsters.filter((m) => {
      if (!m?.faceUp) return false;
      const d = getCardDef(m.id);
      return Boolean(d && ((srcDef?.element && d.element === srcDef.element) || (srcDef?.archetype && d.archetype === srcDef.archetype)));
    });
  }
  return [findTagFieldCard(state, targetUid)?.card].filter((m) => m?.faceUp);
}

export function executeTagEffectOp(state, link, op, events) {
  const act = link.player, myT = teamOf(act), oppT = oppTeamOf(act);
  const targetUid = link.targets?.[0] || null;
  const oppAlive = getAliveTeamSeats(state, oppT);

  switch (op.op) {
    case 'draw': {
      const seats = op.side === 'opp' ? (link.targetPlayer !== undefined ? [link.targetPlayer] : oppAlive.slice(0, 1)) : [act];
      for (const s of seats) for (let i = 0; i < (op.count || 1); i++) if (!drawTagCard(state, s, events, 'EFFECT')) return;
      const needDiscard = op.thenDiscard || (Number.isFinite(op.discardIfHandOver) && state.players[act].hand.length > op.discardIfHandOver ? 1 : 0);
      if (needDiscard > 0 && state.players[act].hand.length > 0) {
        state.pending = { type: 'SELECT_EFFECT_DISCARD', player: act, count: needDiscard };
        events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
      }
      return;
    }
    case 'damage': {
      if (op.side === 'self') { applyTagDamage(state, act, op.amount, events, 'EFFECT_DAMAGE'); return; }
      if (link.targetPlayer !== undefined && !state.players[link.targetPlayer]?.eliminated) { applyTagDamage(state, link.targetPlayer, op.amount, events, 'EFFECT_DAMAGE'); return; }
      if (oppAlive.length > 1) {
        state.pending = { type: 'SELECT_OPPONENT', player: act, candidates: oppAlive, op: { ...op }, linkNumber: link.linkNumber };
        events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
        return;
      }
      if (oppAlive.length === 1) applyTagDamage(state, oppAlive[0], op.amount, events, 'EFFECT_DAMAGE');
      return;
    }
    case 'heal': {
      const pIdx = op.side === 'opp' ? (link.targetPlayer ?? oppAlive[0]) : act;
      const pl = state.players[pIdx]; if (!pl || pl.eliminated) return;
      const before = pl.lp; pl.lp += op.amount;
      events.push({ type: 'LP_CHANGED', player: pIdx, delta: op.amount, before, lp: pl.lp, reason: 'EFFECT_HEAL' });
      return;
    }
    case 'destroy': {
      const srcDef = getCardDef(link.cardId), oppB = state.teams[oppT];
      const effSpec = link.effectIndex >= 0 ? normalizeEffect((srcDef?.effects || [])[link.effectIndex], srcDef)?.targets : null;
      const isTargeted = !op.scope && Boolean(link.targets?.length || targetUid);
      const uids = op.scope === 'oppField' ? [oppB.field?.uid]
        : op.scope === 'summoned' ? [link.context?.summonedUid]
        : op.scope === 'attacker' ? [link.context?.attackerUid]
        : op.scope === 'allOppMonsters' ? oppB.monsters.filter(Boolean).map((m) => m.uid)
        : op.scope === 'allOppAttackMonsters' ? oppB.monsters.filter((m) => m && m.faceUp && m.position === 'ATK').map((m) => m.uid)
        : op.scope === 'allOppFaceUpMonsters' ? oppB.monsters.filter((m) => m && m.faceUp).map((m) => m.uid)
        : op.scope === 'allOppSpellTraps' ? [...oppB.spells.filter(Boolean).map((s) => s.uid), oppB.field?.uid]
        : (link.targets?.length ? link.targets : [targetUid]);
      uids.filter(Boolean).forEach((uid, idx) => {
        const loc = findTagFieldCard(state, uid); if (!loc) return;
        const spec = isTargeted ? (effSpec?.[idx] || effSpec?.[0]) : null;
        if (spec?.faceUp && !loc.card.faceUp) return;
        if (spec?.faceDown && loc.card.faceUp) return;
        if (spec?.position && loc.zone === 'monsters' && loc.card.position !== spec.position) return;
        if (spec?.origAtkLessThanSourceAtk && loc.zone === 'monsters') { const sc = findTagFieldCard(state, link.cardUid)?.card; if (!sc || (getCardDef(loc.card.id)?.atk ?? Infinity) >= getTagEffectiveStats(state, sc).atk) return; }
        const tDef = getCardDef(loc.card.id);
        if (loc.zone === 'monsters' && (isCardImmuneToSource(loc.card, tDef, srcDef) || hasEffectDestructionImmunity(state, loc.card, loc.teamIndex, myT, true))) return;
        if (loc.zone === 'monsters' && tryBanishDragonLordProtection(state, loc.teamIndex, loc.card, events, true)) return;
        if (loc.zone !== 'monsters' && isTagProtectedFromDestruction(state, loc.teamIndex, loc.card, loc.zone)) return;
        if (loc.zone === 'monsters') {
          const dead = sendTagMonsterToGrave(state, loc.teamIndex, loc.slot, events, 'EFFECT');
          if (dead) (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner, reason: 'EFFECT', byOpponent: loc.teamIndex !== myT });
        } else sendTagSpellOrFieldToGrave(state, loc.teamIndex, loc.zone, loc.slot, events, 'EFFECT');
      });
      return;
    }
    case 'banish': {
      if (!targetUid) return;
      const loc = findTagFieldCard(state, targetUid);
      const srcDef = getCardDef(link.cardId);
      const spec = link.effectIndex >= 0 ? normalizeEffect((srcDef?.effects || [])[link.effectIndex], srcDef)?.targets?.[0] : null;
      if (loc && ((spec?.faceUp && !loc.card.faceUp) || (spec?.faceDown && loc.card.faceUp))) return;
      if (loc?.zone === 'monsters' && isCardImmuneToSource(loc.card, getCardDef(loc.card.id), srcDef)) return;
      const prevPos = loc?.card?.position || 'ATK', prevCtrl = loc?.card?.controller ?? loc?.card?.owner;
      if (banishTagCard(state, targetUid, events, 'EFFECT') && op.untilEndPhase && loc?.zone === 'monsters') {
        (state.tempBanished ||= []).push({ uid: targetUid, owner: loc.card.owner, controller: prevCtrl, position: prevPos });
      }
      return;
    }
    case 'modifyStat': {
      const srcDef = getCardDef(link.cardId), srcKind = srcDef?.kind || null;
      const mod = { atk: op.atk || 0, def: op.def || 0, duration: op.duration || 'endOfTurn', ...(op.duration === 'untilOppTurnEnd' ? { expiresOnEndOfSide: oppT } : {}), sourceUid: link.cardUid, sourceCardId: link.cardId, sourceKind: srcKind };
      const isSpellBuff = srcKind === 'spell' && (mod.atk > 0 || mod.def > 0);
      for (const m of resolveTagStatTargets(state, link, op, myT, oppT, targetUid)) {
        if (isCardImmuneToSource(m, getCardDef(m.id), srcDef)) continue;
        if (isSpellBuff && m.modifiers.some((x) => x.sourceKind === 'spell' && x.sourceCardId === link.cardId && ((x.atk || 0) > 0 || (x.def || 0) > 0))) continue;
        m.modifiers.push({ ...mod });
        events.push({ type: 'STAT_MODIFIED', player: act, cardUid: m.uid, cardId: m.id, atk: mod.atk, def: mod.def });
      }
      return;
    }
    case 'equip': {
      const eqLoc = findTagFieldCard(state, link.cardUid), monLoc = targetUid ? findTagFieldCard(state, targetUid) : null;
      if (!eqLoc || !monLoc || monLoc.zone !== 'monsters' || !monLoc.card.faceUp) {
        if (eqLoc) sendTagSpellOrFieldToGrave(state, eqLoc.teamIndex, eqLoc.zone, eqLoc.slot, events, 'EFFECT');
        return;
      }
      eqLoc.card.equipTargetUid = monLoc.card.uid;
      if (!monLoc.card.equips.includes(eqLoc.card.uid)) monLoc.card.equips.push(eqLoc.card.uid);
      events.push({ type: 'CARD_EQUIPPED', player: act, equipUid: eqLoc.card.uid, equipId: eqLoc.card.id, targetUid: monLoc.card.uid });
      applyOnEquipHooks(state, eqLoc.card, monLoc.card, events);
      return;
    }
    case 'specialSummon': {
      if (op.mode === 'fusion') {
        const cands = getTagFusionCandidates(state, act);
        if (cands.length > 0) { state.pending = { type: 'SELECT_FUSION_MONSTER', player: act, candidates: cands }; events.push({ type: 'PENDING_SET', pending: { ...state.pending } }); }
        return;
      }
      if (op.mode === 'miracleFusion') { startTagMiracleFusionPending(state, act, op.archetype, events); return; }
      if (op.mode === 'ritual') { startTagRitualPending(state, act, op.monsterIds || op.monsterId, events); return; }
      if (op.from === 'grave' && targetUid) {
        let found = null;
        for (let s = 0; s < 4 && !found; s++) { const i = state.players[s].grave.findIndex((c) => c.uid === targetUid); if (i !== -1) found = { owner: s, idx: i, card: state.players[s].grave[i] }; }
        if (!found || !state.teams[myT].monsters.some((m) => m === null) || !isMonsterRevivable(found.card, getCardDef(found.card.id))) return;
        if (Array.isArray(op.choosePositions) && op.choosePositions.length > 1) {
          state.pending = { type: 'SELECT_POSITION', player: act, mode: 'revive', cardUid: found.card.uid, cardId: found.card.id, choices: op.choosePositions.slice(), cannotAttackForever: Boolean(op.cannotAttackForever) };
          events.push({ type: 'PENDING_SET', pending: { ...state.pending } }); return;
        }
        const [card] = state.players[found.owner].grave.splice(found.idx, 1);
        card.usedAsFusionMaterial = false;
        if (specialSummonTagCard(state, act, card, 'grave', op.position || 'ATK', events)) {
          if (op.cannotAttackForever) card.cannotAttackForever = true;
          state.pendingSpecialSummon = { player: act, cardUid: card.uid, cardId: card.id, method: 'SPECIAL' };
        } else state.players[found.owner].grave.splice(found.idx, 0, card);
      } else if (op.from === 'hand') {
        const matches = state.players[act].hand.filter((c) => matchesNormalizedFilter(getCardDef(c.id), op.filter));
        if (state.teams[myT].monsters.some((m) => m === null) && matches.length > 0) {
          state.pending = { type: 'SELECT_HAND_SUMMON', player: act, cardUids: matches.map((c) => c.uid), optional: Boolean(op.optional), position: op.position || 'ATK', choosePositions: op.choosePositions || null, remaining: op.count || 1, filter: op.filter || null };
          events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
        }
      }
      return;
    }
    case 'search': {
      const matches = state.players[act].deck.filter((c) => matchesNormalizedFilter(getCardDef(c.id), op.filter));
      if (matches.length === 0) { events.push({ type: 'SEARCH_EMPTY', player: act, cardUid: link.cardUid, cardId: link.cardId }); return; }
      const candidates = matches.map((c) => ({ uid: c.uid, id: c.id })).sort((a, b) => a.id.localeCompare(b.id));
      state.pending = { type: 'SELECT_SEARCH', player: act, cardUids: candidates.map((c) => c.uid), candidates, thenDiscardNonPiece: Boolean(op.thenDiscardNonPiece) };
      events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
      return;
    }
    case 'changePosition': {
      const uid = op.scope === 'attacker' ? link.context?.attackerUid : targetUid;
      const loc = uid ? findTagFieldCard(state, uid) : null;
      if (!loc || loc.zone !== 'monsters' || !loc.card.faceUp) return;
      let forcedTo = op.to;
      if (Array.isArray(op.choosePositions) && op.choosePositions.length > 0) {
        const choices = op.choosePositions.filter((pos) => pos !== 'SET' || !loc.card.isToken);
        if (choices.length > 1) {
          state.pending = { type: 'SELECT_POSITION', player: act, mode: 'changePosition', cardUid: loc.card.uid, cardId: loc.card.id, choices };
          events.push({ type: 'PENDING_SET', pending: { ...state.pending } }); return;
        }
        if (choices.length === 1) forcedTo = choices[0];
      }
      const prev = loc.card.position;
      if (forcedTo === 'SET' && !loc.card.isToken) {
        const eqs = (loc.card.equips || []).slice();
        loc.card.faceUp = false; loc.card.position = 'DEF'; loc.card.setTurn = state.turn; loc.card.equips = []; loc.card.modifiers = [];
        events.push({ type: 'POSITION_CHANGED', player: act, team: loc.teamIndex, slot: loc.slot, cardUid: loc.card.uid, cardId: loc.card.id, from: prev, to: 'SET' });
        destroyTagAttachedEquips(state, eqs, events);
        return;
      }
      const nextPos = forcedTo === 'DEF' ? 'DEF' : forcedTo === 'ATK' ? 'ATK' : (prev === 'ATK' ? 'DEF' : 'ATK');
      if (nextPos !== prev) { loc.card.position = nextPos; events.push({ type: 'POSITION_CHANGED', player: act, team: loc.teamIndex, slot: loc.slot, cardUid: loc.card.uid, cardId: loc.card.id, from: prev, to: nextPos }); }
      return;
    }
    case 'negate': {
      const tl = state.resolvingChain?.find((l) => l.linkNumber === link.negateLinkNumber);
      if (!tl) return;
      tl.negated = true;
      events.push({ type: 'CHAIN_LINK_NEGATED', player: act, targetLinkNumber: tl.linkNumber, cardId: tl.cardId });
      if (op.destroy) {
        const loc = findTagFieldCard(state, tl.cardUid);
        if (loc) {
          if (loc.zone === 'monsters') { const dead = sendTagMonsterToGrave(state, loc.teamIndex, loc.slot, events, 'NEGATED'); if (dead) (state.pendingDestroyedCards ||= []).push({ cardUid: dead.uid, cardId: dead.id, owner: dead.owner }); }
          else sendTagSpellOrFieldToGrave(state, loc.teamIndex, loc.zone, loc.slot, events, 'NEGATED');
        }
      }
      return;
    }
    case 'win':
      state.winner = myT; state.winReason = op.reason || 'SPECIAL_WIN';
      events.push({ type: 'GAME_OVER', winner: myT, winningTeam: myT, reason: state.winReason });
      return;
    default:
      executeTagExtendedOp(state, link, op, events, { getTagEffectiveStats, specialSummonTagCard, applyTagDamage });
      return;
  }
}
