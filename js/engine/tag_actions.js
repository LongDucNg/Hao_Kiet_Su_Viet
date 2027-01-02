// Giao diện hành động chính 2vs2 Tag Duel: getTagLegalActions, validateTagAction & dispatchTag (hỗ trợ đủ 185 lá bài)

import { getCardDef } from '../data/cards.js';
import { getRequiredTributes } from './summon.js';
import { normalizeCardEffects } from './effect_schema.js';
import {
  HAND_LIMIT, TAG_MONSTER_SLOTS, TAG_NO_BATTLE_TURNS, cloneState, eliminateTagPlayer,
  findTagFieldCard, getAliveTeamSeats, partnerOf, sendTagMonsterToGrave, sendTagSpellOrFieldToGrave, teamOf
} from './tag_state.js';
import { flushTagExodiaFieldToGraveHooks, isTagMonsterBound, isTagTrapLocked } from './tag_hooks.js';
import { drawTagCard, getTagEffectiveStats, inspectTagSetCardUsability } from './tag_effects.js';
import { canTagActivateEffect, collectTagEventTriggers, getTagContactFusionActions, getTagSpecialSummonActions, handleTagContactFusion, handleTagSelectOppTribute, handleTagSpecialHandSummon, handleTagSpecialSummonDivine } from './tag_special.js';
import { advanceTagTurn, getTagChainResponseActions, handleTagChainAndPending, openTagCombinedTriggersWindow, resolveTagChain } from './tag_chain.js';
import { checkExodiaVictory, getExodiaPendingActions, handleOrderTopDeckAction } from './exodia_rules.js';
import { resolveDiceRollPending } from './dice_rules.js';
import { getCoinPendingActions } from './coin_rules.js';
import { canMonsterAttackMore, canSummonWithTributes, consumeSoulExchangeUid, getActiveSoulExchangeMonsters, getRequiredTributesForState, getTributeSelectionPool, getTributeWeightSum, isAttackBlockedBySwords, isBattlePhaseLocked, isSummonLockedThisTurn, markMonsterSummonedThisTurn, recordMonsterAttacked } from './card_mechanics.js';
import { finishTagSpecialHandTribute, getTagCostDiscardActions, getTagCostFieldGraveActions, resolveTagCoinFlip } from './tag_summon_ext.js';
import { getExtraActivationActions, isMonsterEffectNegated } from './hac_long_rules.js';
import { TAG_SURRENDER_ACTION_TYPES, applyTagSurrenderAction, resolveTagMatchTimeOver, validateTagSurrenderAction } from './tag_surrender.js';

export function getTagLegalActions(state, seat) {
  if (!state || state.winner !== null) return [];
  const pl = state.players[seat];
  if (!pl || pl.eliminated) return [];
  const myT = teamOf(seat), oppT = 1 - myT;
  const board = state.teams[myT], oppBoard = state.teams[oppT];

  if (state.pending) {
    const p = state.pending;
    if (p.type === 'CHAIN_RESPONSE') {
      if (p.respondingTeam !== myT || (p.passedSeats || []).includes(seat)) return [];
      return [...getTagChainResponseActions(state, seat, p.minSpeed, p.context || {}), { type: 'PASS_CHAIN', player: seat }];
    }
    if (p.player !== seat) return [];
    if (p.type === 'SELECT_COST_DISCARD') return getTagCostDiscardActions(state, seat, p);
    if (p.type === 'DISCARD_HAND_LIMIT' || p.type === 'SELECT_EFFECT_DISCARD') {
      const excl = new Set([...(p.selectedUids || []), p.activation?.cardUid].filter(Boolean));
      return pl.hand.filter((c) => !excl.has(c.uid) && (!p.excludeExodia || !getCardDef(c.id)?.exodiaPiece)).map((c) => ({ type: p.type, player: seat, cardUid: c.uid }));
    }
    if (p.type === 'SELECT_TRIBUTE') return [...getTributeSelectionPool(state, p, true).map((m) => ({ type: 'SELECT_TRIBUTE', player: seat, targetUid: m.uid })), { type: 'CANCEL_PENDING', player: seat }];
    if (p.type === 'SELECT_COST_TRIBUTE') {
      const chosen = new Set(p.selectedUids || []);
      return [...[...board.monsters, ...getActiveSoulExchangeMonsters(state, seat, true)].filter((m) => m && m.uid !== p.excludeUid && !chosen.has(m.uid) && (!Number.isFinite(p.maxAtk) || (m.faceUp && getTagEffectiveStats(state, m).atk <= p.maxAtk))).map((m) => ({ type: 'SELECT_COST_TRIBUTE', player: seat, targetUid: m.uid })), { type: 'CANCEL_PENDING', player: seat }];
    }
    if (p.type === 'SELECT_COST_FIELD_GRAVE') return getTagCostFieldGraveActions(state, seat, p);
    if (p.type === 'SELECT_OPP_TRIBUTE') {
      const chosen = new Set(p.selectedUids || []);
      return [...oppBoard.monsters.filter((m) => m && !chosen.has(m.uid)).map((m) => ({ type: 'SELECT_OPP_TRIBUTE', player: seat, targetUid: m.uid })), { type: 'CANCEL_PENDING', player: seat }];
    }
    if (p.type === 'SELECT_TARGET') {
      const chosen = new Set(p.selectedUids || []);
      return (p.validTargetUids || []).filter((u) => !chosen.has(u)).map((targetUid) => ({ type: 'SELECT_TARGET', player: seat, targetUid }));
    }
    if (p.type === 'SELECT_POSITION') return (p.choices || []).map((position) => ({ type: 'SELECT_POSITION', player: seat, position }));
    if (p.type === 'SELECT_SEARCH') return (p.cardUids || []).map((cardUid) => ({ type: 'SELECT_SEARCH', player: seat, cardUid }));
    if (p.type === 'SELECT_HAND_SUMMON') {
      const acts = (p.cardUids || []).map((cardUid) => ({ type: 'SELECT_HAND_SUMMON', player: seat, cardUid }));
      return p.optional ? [...acts, { type: 'SKIP_PENDING', player: seat }] : acts;
    }
    if (p.type === 'SELECT_OPPONENT') return (p.candidates || []).map((targetPlayer) => ({ type: 'SELECT_OPPONENT', player: seat, targetPlayer }));
    if (p.type === 'SELECT_FUSION_MONSTER') return (p.candidates || []).map((c) => ({ type: 'SELECT_FUSION_MONSTER', player: seat, fusionUid: c.uid }));
    if (p.type === 'SELECT_FUSION_MATERIAL') return (p.candidates || []).map((c) => ({ type: 'SELECT_FUSION_MATERIAL', player: seat, materialUid: c.uid }));
    if (p.type === 'SELECT_RITUAL_MONSTER') return (p.candidates || []).map((c) => ({ type: 'SELECT_RITUAL_MONSTER', player: seat, monsterUid: c.uid }));
    if (p.type === 'SELECT_RITUAL_TRIBUTE') return (p.candidates || []).map((c) => ({ type: 'SELECT_RITUAL_TRIBUTE', player: seat, tributeUid: c.uid }));
    if (p.type === 'CONFIRM_TRIGGER') return [{ type: 'ACCEPT_TRIGGER', player: seat }, { type: 'DECLINE_TRIGGER', player: seat }];
    if (p.type === 'ORDER_TOP_DECK') return getExodiaPendingActions(state, seat);
    if (p.type === 'ROLL_DICE') return [{ type: 'ROLL_DICE', player: seat }];
    if (p.type === 'CHOOSE_COIN') return getCoinPendingActions(state, seat);
    if (p.type === 'BATTLE_REPLAY') {
      const oppMons = oppBoard.monsters.filter(Boolean), oppAlive = getAliveTeamSeats(state, oppT);
      const tgts = oppMons.length === 0
        ? oppAlive.map((tp) => ({ type: 'REPLAY_ATTACK', player: seat, targetUid: null, targetPlayer: tp }))
        : oppMons.map((m) => ({ type: 'REPLAY_ATTACK', player: seat, targetUid: m.uid, targetPlayer: m.controller ?? m.owner }));
      return [...tgts, { type: 'CANCEL_ATTACK', player: seat }];
    }
    return [];
  }

  if (state.active !== seat) return [];
  const actions = [], inMain = state.phase === 'M1' || state.phase === 'M2', summonLocked = isSummonLockedThisTurn(state, seat);

  if (inMain) {
    if (!pl.normalSummonUsed) {
      for (const c of pl.hand) {
        const def = getCardDef(c.id);
        if (!def || def.kind !== 'monster' || (def.sub || []).includes('fusion') || (def.sub || []).includes('ritual') || def.specialSummonOnly) continue;
        if (!summonLocked && canSummonWithTributes(state, seat, def, true, false)) actions.push({ type: 'NORMAL_SUMMON', player: seat, cardUid: c.uid });
        if (!def.divine && canSummonWithTributes(state, seat, def, true, true)) actions.push({ type: 'NORMAL_SET', player: seat, cardUid: c.uid });
      }
    }
    if (!summonLocked) actions.push(...getTagSpecialSummonActions(state, seat), ...getTagContactFusionActions(state, seat));
    for (const m of board.monsters) {
      if (!m || isTagMonsterBound(state, m.uid)) continue;
      if (!m.faceUp) { if (!summonLocked && m.setTurn !== null && m.setTurn < state.turn) actions.push({ type: 'FLIP_SUMMON', player: seat, cardUid: m.uid }); }
      else if (m.summonTurn !== state.turn && m.setTurn !== state.turn && m.positionChangedTurn !== state.turn && !m.attacked) {
        actions.push({ type: 'CHANGE_POSITION', player: seat, cardUid: m.uid });
      }
    }
    // Ignition của Quái ngửa trên sân đội (của kỳ thủ đang đi lượt)
    board.monsters.forEach((m, slot) => {
      if (!m || !m.faceUp || (m.controller ?? m.owner) !== seat) return;
      normalizeCardEffects(getCardDef(m.id)).forEach((eff, idx) => {
        if (eff.on === 'ignition' && eff.zone !== 'grave' && canTagActivateEffect(state, seat, m, 'monsters', eff)) actions.push({ type: 'ACTIVATE_EFFECT', player: seat, cardUid: m.uid, zone: 'monsters', slot, effectIndex: idx });
      });
    });
    actions.push(...getExtraActivationActions(state, seat, true, { canActivateFn: canTagActivateEffect, trapLocked: isTagTrapLocked(state), inMain: true, inBattle: false, isChain: false, minSpeed: 1 }));
    const hasEmptyST = board.spells.some((s) => s === null);
    for (let i = 0; i < pl.hand.length; i++) {
      const c = pl.hand[i], def = getCardDef(c.id);
      if (!def || def.cannotPlayManually || (def.kind !== 'spell' && def.kind !== 'trap')) continue;
      const isField = (def.sub || []).includes('field'), isQuick = (def.sub || []).includes('quick');
      if (isField || hasEmptyST) actions.push({ type: 'SET_SPELL_TRAP', player: seat, cardUid: c.uid });
      if (def.kind === 'spell' && !isQuick && (isField || hasEmptyST)) {
        const effs = normalizeCardEffects(def), actIdx = effs.findIndex((e) => e.on === 'activate');
        if (actIdx !== -1) {
          if (canTagActivateEffect(state, seat, c, 'hand', effs[actIdx])) actions.push({ type: 'ACTIVATE_EFFECT', player: seat, cardUid: c.uid, zone: 'hand', slot: i, effectIndex: actIdx });
        } else if (isField || (def.sub || []).includes('continuous')) {
          actions.push({ type: 'ACTIVATE_EFFECT', player: seat, cardUid: c.uid, zone: 'hand', slot: i, effectIndex: -1 });
        }
      }
    }
    board.spells.forEach((s, slot) => {
      if (!s) return;
      const def = getCardDef(s.id);
      if (!s.faceUp && def?.kind === 'spell' && !(def.sub || []).includes('quick')) {
        const chk = inspectTagSetCardUsability(state, seat, s, { inChain: false });
        if (chk.usable) actions.push({ type: 'ACTIVATE_EFFECT', player: seat, cardUid: s.uid, zone: 'spells', slot, effectIndex: chk.effectIndex });
      } else if (s.faceUp) {
        normalizeCardEffects(def).forEach((eff, idx) => {
          if (eff.on === 'ignition' && canTagActivateEffect(state, seat, s, 'spells', eff)) {
            actions.push({ type: 'ACTIVATE_EFFECT', player: seat, cardUid: s.uid, zone: 'spells', slot, effectIndex: idx });
          }
        });
      }
    });
    if (board.field && !board.field.faceUp) {
      const chk = inspectTagSetCardUsability(state, seat, board.field, { inChain: false });
      if (chk.usable) actions.push({ type: 'ACTIVATE_EFFECT', player: seat, cardUid: board.field.uid, zone: 'field', slot: 0, effectIndex: chk.effectIndex });
    }
    if (state.phase === 'M1' && state.turn > TAG_NO_BATTLE_TURNS && !isBattlePhaseLocked(state)) actions.push({ type: 'CHANGE_PHASE', player: seat, phase: 'BP' });
    actions.push({ type: 'CHANGE_PHASE', player: seat, phase: 'EP' });
  } else if (state.phase === 'BP' && state.turn > TAG_NO_BATTLE_TURNS) {
    if (!isAttackBlockedBySwords(state, myT, true)) {
      const oppMons = oppBoard.monsters.filter(Boolean), oppAlive = getAliveTeamSeats(state, oppT), tLock = isTagTrapLocked(state);
      for (const m of board.monsters) {
        if (!m || !m.faceUp || m.position !== 'ATK' || m.cannotAttackThisTurn || m.cannotAttackForever || isTagMonsterBound(state, m.uid)) continue;
        const def = getCardDef(m.id);
        if (oppMons.length === 0) {
          if (canMonsterAttackMore(m, null, state, true, tLock)) for (const tp of oppAlive) actions.push({ type: 'DECLARE_ATTACK', player: seat, attackerUid: m.uid, targetUid: null, targetPlayer: tp });
        } else {
          if (def?.directAttackRule === 'allOppAtkMin1600' && !isMonsterEffectNegated(m) && canMonsterAttackMore(m, null, state, true, tLock) && oppMons.every((d) => d.faceUp && getTagEffectiveStats(state, d).atk >= 1600)) {
            for (const tp of oppAlive) actions.push({ type: 'DECLARE_ATTACK', player: seat, attackerUid: m.uid, targetUid: null, targetPlayer: tp });
          }
          for (const d of oppMons) if (canMonsterAttackMore(m, d.uid, state, true, tLock)) actions.push({ type: 'DECLARE_ATTACK', player: seat, attackerUid: m.uid, targetUid: d.uid, targetPlayer: d.controller ?? d.owner });
        }
      }
    }
    actions.push({ type: 'CHANGE_PHASE', player: seat, phase: 'M2' }, { type: 'CHANGE_PHASE', player: seat, phase: 'EP' });
  }

  if (inMain || state.phase === 'BP') actions.push(...getTagChainResponseActions(state, seat, 2, {}));
  actions.push({ type: 'SURRENDER', player: seat });
  return actions;
}

export function validateTagAction(state, action) {
  if (!state || !action || typeof action.type !== 'string') return { valid: false, reason: 'Hành động không hợp lệ.' };
  if (action.type === 'TIMEOUT_LOSS' || action.type === 'MATCH_TIME_OVER') return state.winner === null ? { valid: true, reason: null } : { valid: false, reason: 'Trận đấu đã kết thúc.' };
  if (action.type === 'SET_CHAIN_TOGGLE') return { valid: true, reason: null };
  if (TAG_SURRENDER_ACTION_TYPES.has(action.type)) return validateTagSurrenderAction(state, action);
  const ok = getTagLegalActions(state, action.player).some((a) => Object.keys(a).length === Object.keys(action).length && Object.keys(a).every((k) => a[k] === action[k]));
  return ok ? { valid: true, reason: null } : { valid: false, reason: `Hành động không hợp lệ: ${JSON.stringify(action)}` };
}

function finishNormalTagSummon(next, seat, card, isSet, isTribute, events) {
  const myT = teamOf(seat), board = next.teams[myT], slot = board.monsters.findIndex((m) => m === null);
  next.players[seat].normalSummonUsed = true;
  Object.assign(card, { controller: seat, faceUp: !isSet, position: isSet ? 'DEF' : 'ATK', summonTurn: next.turn, setTurn: isSet ? next.turn : null, attacked: false, cannotAttackThisTurn: false, positionChangedTurn: null, equips: [], modifiers: [] });
  board.monsters[slot] = card;
  const trib = (next.pendingTributedCards || []).splice(0), f2g = (next.pendingFieldToGraveTriggers || []).splice(0);
  events.push({ type: isSet ? 'CARD_SET' : 'MONSTER_SUMMONED', player: seat, owner: card.owner, controller: seat, team: myT, zone: 'monsters', slot, cardUid: card.uid, cardId: card.id, method: isTribute ? 'TRIBUTE' : 'NORMAL', position: isSet ? 'SET' : 'ATK', faceUp: !isSet });
  if (!isSet) {
    markMonsterSummonedThisTurn(next, seat);
    const ctx = { event: 'SUMMON', summonKind: 'normal', summonPlayer: seat, summonedUid: card.uid, summonedAtk: getTagEffectiveStats(next, card).atk, sourceUid: card.uid };
    const trigs = [...collectTagEventTriggers(next, 'normalSummon', ctx), ...collectTagEventTriggers(next, 'oppSummon', ctx)];
    if (isTribute) trigs.push(...collectTagEventTriggers(next, 'tributeSummon', ctx));
    if (trib.length) trigs.push(...collectTagEventTriggers(next, 'tributed', { tributedCards: trib }));
    if (f2g.length) trigs.push(...collectTagEventTriggers(next, 'fieldToGrave', { fieldToGraveCards: f2g }));
    openTagCombinedTriggersWindow(next, trigs, seat, ctx, events, true);
  } else {
    const trigs = [...(trib.length ? collectTagEventTriggers(next, 'tributed', { tributedCards: trib }) : []), ...(f2g.length ? collectTagEventTriggers(next, 'fieldToGrave', { fieldToGraveCards: f2g }) : [])];
    if (trigs.length) openTagCombinedTriggersWindow(next, trigs, seat, {}, events, false);
  }
}

export function dispatchTag(state, action) {
  const check = validateTagAction(state, action);
  if (!check.valid) throw new Error(check.reason);
  const next = cloneState(state), events = [], seat = action.player, myT = teamOf(seat), pl = next.players[seat], board = next.teams[myT];
  const finalize = () => { flushTagExodiaFieldToGraveHooks(next, events, drawTagCard); checkExodiaVictory(next, events); return { nextState: next, events }; };

  if (action.type === 'SET_CHAIN_TOGGLE') { next.chainToggle[seat] = Boolean(action.enabled); return finalize(); }
  if (TAG_SURRENDER_ACTION_TYPES.has(action.type)) { applyTagSurrenderAction(next, action, events); return finalize(); }
  if (action.type === 'MATCH_TIME_OVER') { resolveTagMatchTimeOver(next, events); return finalize(); }
  if (action.type === 'TIMEOUT_LOSS') {
    eliminateTagPlayer(next, seat, events, 'TIMEOUT');
    if (next.winner === null && next.active === seat) advanceTagTurn(next, events);
    return finalize();
  }
  if (action.type === 'CHANGE_PHASE') {
    if (next.phase === 'BP' && action.phase !== 'BP') {
      const bpTrigs = collectTagEventTriggers(next, 'endOfBattlePhase', { event: 'END_OF_BATTLE' });
      if (bpTrigs.length > 0) { next.continuation = { type: 'TAG_CHANGE_PHASE_AFTER_BP', targetPhase: action.phase }; openTagCombinedTriggersWindow(next, bpTrigs, seat, { event: 'END_OF_BATTLE' }, events, false); return finalize(); }
    }
    if (action.phase === 'EP') {
      next.phase = 'EP'; events.push({ type: 'PHASE_CHANGE', phase: 'EP', turn: next.turn, active: seat });
      if (pl.hand.length > HAND_LIMIT) { next.pending = { type: 'DISCARD_HAND_LIMIT', player: seat, count: pl.hand.length - HAND_LIMIT }; events.push({ type: 'PENDING_SET', pending: { ...next.pending } }); }
      else advanceTagTurn(next, events);
    } else { if (action.phase === 'BP') next.battlePhaseConductedThisTurn = true; next.phase = action.phase; events.push({ type: 'PHASE_CHANGE', phase: action.phase, turn: next.turn, active: seat }); }
    return finalize();
  }
  if (action.type === 'NORMAL_SUMMON' || action.type === 'NORMAL_SET') {
    const idx = pl.hand.findIndex((c) => c.uid === action.cardUid), card = pl.hand[idx], req = getRequiredTributesForState(next, seat, getCardDef(card.id), action.type === 'NORMAL_SET');
    if (req > 0) { next.pending = { type: 'SELECT_TRIBUTE', player: seat, cardUid: card.uid, mode: action.type, required: req, selectedUids: [] }; events.push({ type: 'PENDING_SET', pending: { ...next.pending } }); return finalize(); }
    pl.hand.splice(idx, 1); finishNormalTagSummon(next, seat, card, action.type === 'NORMAL_SET', false, events); return finalize();
  }
  if (action.type === 'SELECT_TRIBUTE') {
    const p = next.pending, sel = [...p.selectedUids, action.targetUid];
    if (getTributeWeightSum(next, p, sel, true) < p.required) { next.pending = { ...p, selectedUids: sel }; return finalize(); }
    next.pending = null;
    for (const uid of sel) { const loc = findTagFieldCard(next, uid); if (loc?.zone === 'monsters') { sendTagMonsterToGrave(next, loc.teamIndex, loc.slot, events, 'TRIBUTE'); consumeSoulExchangeUid(next, uid); } }
    if (p.mode === 'SPECIAL_HAND') { finishTagSpecialHandTribute(next, seat, p, events, collectTagEventTriggers, openTagCombinedTriggersWindow); return finalize(); }
    const [card] = pl.hand.splice(pl.hand.findIndex((c) => c.uid === p.cardUid), 1);
    finishNormalTagSummon(next, seat, card, p.mode === 'NORMAL_SET', true, events); return finalize();
  }
  if (action.type === 'CANCEL_PENDING') { next.pending = next.pending?.previousPending || null; return finalize(); }
  if (action.type === 'SPECIAL_SUMMON_DIVINE') {
    const card = handleTagSpecialSummonDivine(next, action, events);
    if (card && next.winner === null) { const ctx = { event: 'SUMMON', summonKind: 'special', summonPlayer: seat, summonedUid: card.uid, summonedAtk: getTagEffectiveStats(next, card).atk, sourceUid: card.uid }; openTagCombinedTriggersWindow(next, [...collectTagEventTriggers(next, 'specialSummon', ctx), ...collectTagEventTriggers(next, 'oppSummon', ctx)], seat, ctx, events, true); }
    return finalize();
  }
  if (action.type === 'CONTACT_FUSION') {
    const fc = handleTagContactFusion(next, action, events);
    const ctx = { event: 'SUMMON', summonKind: 'special', summonPlayer: seat, summonedUid: fc.uid, summonedAtk: getTagEffectiveStats(next, fc).atk, sourceUid: fc.uid };
    openTagCombinedTriggersWindow(next, [...collectTagEventTriggers(next, 'fusionSummon', ctx), ...collectTagEventTriggers(next, 'oppSummon', ctx)], seat, ctx, events, true);
    return finalize();
  }
  if (action.type === 'SPECIAL_SUMMON_HAND' || action.type === 'SELECT_OPP_TRIBUTE') {
    const res = action.type === 'SELECT_OPP_TRIBUTE' ? handleTagSelectOppTribute(next, action, events) : handleTagSpecialHandSummon(next, action, events);
    if (res?.card) {
      const ctx = { event: 'SUMMON', summonKind: 'special', summonPlayer: res.controller, summonedUid: res.card.uid, summonedAtk: getTagEffectiveStats(next, res.card).atk, sourceUid: res.card.uid };
      const trib = (next.pendingTributedCards || []).splice(0), f2g = (next.pendingFieldToGraveTriggers || []).splice(0);
      const trigs = [...collectTagEventTriggers(next, 'specialSummon', ctx), ...collectTagEventTriggers(next, 'oppSummon', ctx)];
      if (trib.length) trigs.push(...collectTagEventTriggers(next, 'tributed', { tributedCards: trib }));
      if (f2g.length) trigs.push(...collectTagEventTriggers(next, 'fieldToGrave', { fieldToGraveCards: f2g }));
      openTagCombinedTriggersWindow(next, trigs, res.controller, ctx, events, true);
    }
    return finalize();
  }
  if (action.type === 'FLIP_SUMMON' || action.type === 'CHANGE_POSITION') {
    const loc = findTagFieldCard(next, action.cardUid);
    if (loc?.zone === 'monsters') {
      if (action.type === 'FLIP_SUMMON') {
        loc.card.faceUp = true; loc.card.position = 'ATK'; loc.card.positionChangedTurn = next.turn; markMonsterSummonedThisTurn(next, seat);
        events.push({ type: 'MONSTER_FLIPPED', player: seat, team: loc.teamIndex, slot: loc.slot, cardUid: loc.card.uid, cardId: loc.card.id, reason: 'FLIP_SUMMON' });
        const ctx = { event: 'SUMMON', summonKind: 'flip', summonPlayer: seat, summonedUid: loc.card.uid, summonedAtk: getTagEffectiveStats(next, loc.card).atk, sourceUid: loc.card.uid };
        openTagCombinedTriggersWindow(next, [...collectTagEventTriggers(next, 'flip', ctx), ...collectTagEventTriggers(next, 'oppSummon', ctx)], seat, ctx, events, true);
      } else { loc.card.position = loc.card.position === 'ATK' ? 'DEF' : 'ATK'; loc.card.positionChangedTurn = next.turn; events.push({ type: 'POSITION_CHANGED', player: seat, team: loc.teamIndex, slot: loc.slot, cardUid: loc.card.uid, to: loc.card.position }); }
    }
    return finalize();
  }
  if (action.type === 'SET_SPELL_TRAP') {
    const [card] = pl.hand.splice(pl.hand.findIndex((c) => c.uid === action.cardUid), 1), isField = (getCardDef(card.id).sub || []).includes('field');
    card.controller = seat; card.faceUp = false; card.setTurn = next.turn;
    const slot = isField ? 0 : board.spells.findIndex((s) => s === null);
    if (isField) { if (board.field) sendTagSpellOrFieldToGrave(next, myT, 'field', 0, events, 'REPLACED'); board.field = card; } else board.spells[slot] = card;
    events.push({ type: 'CARD_SET', player: seat, owner: card.owner, controller: seat, team: myT, zone: isField ? 'field' : 'spells', slot, cardUid: card.uid, cardId: card.id }); return finalize();
  }
  if (action.type === 'DECLARE_ATTACK') {
    const loc = findTagFieldCard(next, action.attackerUid), defLoc = action.targetUid ? findTagFieldCard(next, action.targetUid) : null;
    recordMonsterAttacked(loc.card, action.targetUid);
    next.battleContext = { attackerPlayer: seat, attackerUid: action.attackerUid, targetUid: action.targetUid, targetPlayer: action.targetPlayer, oppMonsterCountBefore: next.teams[1 - myT].monsters.filter(Boolean).length };
    next.continuation = { type: 'RESUME_TAG_BATTLE' };
    events.push({ type: 'ATTACK_DECLARED', player: seat, team: myT, attackerUid: action.attackerUid, attackerSlot: loc.slot, targetUid: action.targetUid, targetPlayer: action.targetPlayer });
    const ctx = { event: 'ATTACK', attackerPlayer: seat, attackerUid: action.attackerUid, targetUid: action.targetUid, targetId: defLoc?.card?.id || null, sourceUid: action.attackerUid, attackerAtk: getTagEffectiveStats(next, loc.card).atk, targetAtk: defLoc?.card?.faceUp ? getTagEffectiveStats(next, defLoc.card).atk : -1, direct: action.targetUid === null };
    openTagCombinedTriggersWindow(next, collectTagEventTriggers(next, 'attackDeclared', ctx), seat, ctx, events, true); return finalize();
  }
  if (action.type === 'ORDER_TOP_DECK') { handleOrderTopDeckAction(next, action, events); resolveTagChain(next, events); return finalize(); }
  if (action.type === 'ROLL_DICE') { resolveDiceRollPending(next, action, events, { getMonsters: (s, side, act) => s.teams[side === 'opp' ? 1 - teamOf(act) : teamOf(act)].monsters, getStats: getTagEffectiveStats }); resolveTagChain(next, events); return finalize(); }
  if (action.type === 'FLIP_COIN') { resolveTagCoinFlip(next, action, events); resolveTagChain(next, events); return finalize(); }
  handleTagChainAndPending(next, action, events); return finalize();
}

export const getTagSimultaneousOrder = (state) => [state.active, partnerOf(state.active), (state.active + 1) % 4, (state.active + 3) % 4].filter((s) => !state.players[s]?.eliminated);
