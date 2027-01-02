// Trạng thái ván đấu 2vs2 Tag Duel: 4 kỳ thủ (1A->2A->1B->2B), sân chung 6 Quái / 6 Phép-Bẫy / 1 Sân, che bài bảo mật

import { getCardDef } from '../data/cards.js';
import { createRngState, shuffleArray } from './rng.js';
import { HAND_LIMIT, PHASES, START_HAND, START_LP, cloneState, createCardInstance, resetCardFieldProps } from './state.js';
import { checkExodiaVictory } from './exodia_rules.js';
import { maskDicePending } from './dice_rules.js';
import { maskCoinPending } from './coin_rules.js';
import { applyFieldToGraveSpellHeal } from './board_hooks.js';
import { pushFieldToGraveTriggerIfNeeded } from './hac_long_ops.js';
import { cleanupTagBoundTraps, cleanupTagDestinyBoardChain, triggerTagCoffinSellers } from './tag_hooks.js';

export const TAG_PLAYER_COUNT = 4;
export const TAG_TEAM_COUNT = 2;
export const TAG_MONSTER_SLOTS = 6;
export const TAG_SPELL_SLOTS = 6;
export const TAG_NO_BATTLE_TURNS = 3;
export const TAG_SEAT_LABELS = Object.freeze(['1A', '2A', '1B', '2B']);

export { HAND_LIMIT, PHASES, START_HAND, START_LP, cloneState };

export const teamOf = (seat) => seat % 2;
export const partnerOf = (seat) => (seat + 2) % 4;
export const oppTeamOf = (seat) => 1 - (seat % 2);
export const teamSeats = (teamIdx) => (teamIdx === 0 ? [0, 2] : [1, 3]);
export const isSameTeam = (a, b) => teamOf(a) === teamOf(b);

export function getAliveTeamSeats(state, teamIdx) {
  return teamSeats(teamIdx).filter((s) => state.players[s] && !state.players[s].eliminated);
}

export function getNextTagSeat(state, fromSeat) {
  for (let step = 1; step <= TAG_PLAYER_COUNT; step++) {
    const cand = (fromSeat + step) % TAG_PLAYER_COUNT;
    if (state.players[cand] && !state.players[cand].eliminated) return cand;
  }
  return fromSeat;
}

export function findTagFieldCard(state, uid) {
  if (!uid) return null;
  for (let t = 0; t < TAG_TEAM_COUNT; t++) {
    const b = state.teams[t];
    const ms = b.monsters.findIndex((c) => c && c.uid === uid); if (ms !== -1) return { teamIndex: t, zone: 'monsters', slot: ms, card: b.monsters[ms] };
    const ss = b.spells.findIndex((c) => c && c.uid === uid); if (ss !== -1) return { teamIndex: t, zone: 'spells', slot: ss, card: b.spells[ss] };
    if (b.field && b.field.uid === uid) return { teamIndex: t, zone: 'field', slot: 0, card: b.field };
  }
  return null;
}

export function destroyTagAttachedEquips(state, equipUids, events) {
  for (const eqUid of equipUids || []) {
    const loc = findTagFieldCard(state, eqUid);
    if (loc?.zone === 'spells') sendTagSpellOrFieldToGrave(state, loc.teamIndex, 'spells', loc.slot, events, 'EQUIP_TARGET_LEFT');
  }
}

export function pushTagGrave(state, owner, card) {
  if (!card || card.isToken || !state.players?.[owner]) return;
  card.graveSeq = (state.graveSeq = (state.graveSeq || 0) + 1);
  state.players[owner].grave.push(card);
}

export function sendTagMonsterToGrave(state, teamIndex, slot, events, reason = 'DESTROYED') {
  const board = state.teams[teamIndex], card = board.monsters[slot];
  if (!card) return null;
  const attached = (card.equips || []).slice(), isToken = Boolean(card.isToken);
  board.monsters[slot] = null;
  const owner = card.owner, controller = card.controller ?? owner;
  resetCardFieldProps(card);
  card.usedAsFusionMaterial = (reason === 'FUSION_MATERIAL');
  if (!isToken) pushTagGrave(state, owner, card);
  const type = reason === 'TRIBUTE' ? 'MONSTER_TRIBUTED' : reason === 'FUSION_MATERIAL' ? 'CARD_SENT_TO_GRAVE' : 'MONSTER_DESTROYED';
  events.push({ type, player: controller, owner, controller, team: teamIndex, zone: 'monsters', slot, cardUid: card.uid, cardId: card.id, reason });
  if (reason === 'TRIBUTE' && !isToken) (state.pendingTributedCards ||= []).push({ cardUid: card.uid, cardId: card.id, owner });
  if (!isToken && (card.id === 'ngu_linh_long_huu' || card.id === 'ngu_linh_lan_ta')) (state.pendingFieldToGraveCards ||= []).push({ cardUid: card.uid, cardId: card.id, owner, reason });
  pushFieldToGraveTriggerIfNeeded(state, card, reason);
  destroyTagAttachedEquips(state, attached, events);
  cleanupTagBoundTraps(state, card.uid, events, sendTagSpellOrFieldToGrave);
  if (!isToken) triggerTagCoffinSellers(state, owner, events, applyTagLpLossDirect);
  return card;
}

function applyTagLpLossDirect(state, seat, amount, events, reason) {
  const pl = state.players[seat];
  if (!pl || pl.eliminated || amount <= 0) return;
  const before = pl.lp; pl.lp = Math.max(0, before - amount);
  events.push({ type: 'LP_CHANGED', player: seat, delta: -amount, before, lp: pl.lp, reason });
  if (pl.lp <= 0) eliminateTagPlayer(state, seat, events, 'LP_ZERO');
}

export function sendTagSpellOrFieldToGrave(state, teamIndex, zone, slot, events, reason = 'DESTROYED') {
  const board = state.teams[teamIndex], card = zone === 'field' ? board.field : board.spells[slot];
  if (!card) return null;
  if (zone === 'field') board.field = null; else board.spells[slot] = null;
  if (card.equipTargetUid) { const mLoc = findTagFieldCard(state, card.equipTargetUid); if (mLoc?.zone === 'monsters') mLoc.card.equips = mLoc.card.equips.filter((u) => u !== card.uid); }
  const owner = card.owner, controller = card.controller ?? owner;
  resetCardFieldProps(card);
  pushTagGrave(state, owner, card);
  events.push({ type: reason === 'RESOLVED' || reason === 'REPLACED' ? 'SPELL_TRAP_TO_GRAVE' : 'SPELL_TRAP_DESTROYED', player: controller, owner, controller, team: teamIndex, zone, slot, cardUid: card.uid, cardId: card.id, reason });
  cleanupTagDestinyBoardChain(state, teamIndex, card.id, events, sendTagSpellOrFieldToGrave);
  pushFieldToGraveTriggerIfNeeded(state, card, reason); applyFieldToGraveSpellHeal(state, card, events);
  return card;
}

export function banishTagCard(state, uid, events, reason = 'EFFECT') {
  const loc = findTagFieldCard(state, uid);
  if (!loc) {
    for (let s = 0; s < TAG_PLAYER_COUNT; s++) {
      const gi = state.players[s]?.grave?.findIndex((c) => c.uid === uid) ?? -1;
      if (gi !== -1) { const [gc] = state.players[s].grave.splice(gi, 1); state.players[gc.owner].banished.push(gc); events.push({ type: 'CARD_BANISHED', player: s, owner: gc.owner, cardUid: gc.uid, cardId: gc.id, reason }); return gc; }
    }
    return null;
  }
  const board = state.teams[loc.teamIndex], card = loc.card, attached = loc.zone === 'monsters' ? (card.equips || []).slice() : [];
  if (loc.zone === 'monsters') board.monsters[loc.slot] = null; else if (loc.zone === 'spells') board.spells[loc.slot] = null; else board.field = null;
  if (card.equipTargetUid) { const mLoc = findTagFieldCard(state, card.equipTargetUid); if (mLoc?.zone === 'monsters') mLoc.card.equips = mLoc.card.equips.filter((u) => u !== card.uid); }
  const owner = card.owner, controller = card.controller ?? owner, isToken = Boolean(card.isToken);
  resetCardFieldProps(card);
  if (!isToken && state.players[owner]) state.players[owner].banished.push(card);
  events.push({ type: 'CARD_BANISHED', player: controller, owner, controller, team: loc.teamIndex, zone: loc.zone, slot: loc.slot, cardUid: card.uid, cardId: card.id, reason });
  destroyTagAttachedEquips(state, attached, events);
  if (loc.zone === 'monsters') cleanupTagBoundTraps(state, card.uid, events, sendTagSpellOrFieldToGrave);
  else cleanupTagDestinyBoardChain(state, loc.teamIndex, card.id, events, sendTagSpellOrFieldToGrave);
  return card;
}

export function eliminateTagPlayer(state, seat, events, reason = 'LP_ZERO') {
  const pl = state.players[seat];
  if (!pl || pl.eliminated) return;
  pl.eliminated = true;
  pl.lp = Math.max(0, pl.lp);
  const t = teamOf(seat);
  for (let ti = 0; ti < TAG_TEAM_COUNT; ti++) {
    const board = state.teams[ti];
    for (let i = 0; i < board.monsters.length; i++) {
      const m = board.monsters[i];
      if (m && (m.owner === seat || m.controller === seat)) {
        const eq = (m.equips || []).slice(), isTok = Boolean(m.isToken), own = m.owner;
        board.monsters[i] = null; resetCardFieldProps(m);
        if (!isTok) pushTagGrave(state, own, m);
        destroyTagAttachedEquips(state, eq, events);
      }
    }
    for (let i = 0; i < board.spells.length; i++) {
      const s = board.spells[i];
      if (s && (s.owner === seat || s.controller === seat)) {
        const own = s.owner; board.spells[i] = null;
        if (s.equipTargetUid) { const mLoc = findTagFieldCard(state, s.equipTargetUid); if (mLoc?.zone === 'monsters') mLoc.card.equips = mLoc.card.equips.filter((u) => u !== s.uid); }
        resetCardFieldProps(s); pushTagGrave(state, own, s);
      }
    }
    if (board.field && (board.field.owner === seat || board.field.controller === seat)) {
      const f = board.field, own = f.owner; board.field = null; resetCardFieldProps(f); pushTagGrave(state, own, f);
    }
  }
  pl.hand = [];
  if (Array.isArray(state.surrenderVotes)) state.surrenderVotes[t] = null;
  events.push({ type: 'PLAYER_ELIMINATED', player: seat, team: t, reason });
  checkTagVictory(state, events, reason);
}

export function checkTagVictory(state, events, reason = 'LP_ZERO') {
  if (state.winner !== null) return true;
  const alive0 = getAliveTeamSeats(state, 0).length;
  const alive1 = getAliveTeamSeats(state, 1).length;
  if (alive0 === 0 && alive1 === 0) {
    state.winner = 'DRAW'; state.winReason = 'DOUBLE_TEAM_ELIMINATED';
    events.push({ type: 'GAME_OVER', winner: 'DRAW', reason: state.winReason });
    return true;
  }
  if (alive0 === 0 || alive1 === 0) {
    state.winner = alive0 === 0 ? 1 : 0;
    state.winReason = reason;
    events.push({ type: 'GAME_OVER', winner: state.winner, winningTeam: state.winner, reason });
    return true;
  }
  return false;
}

export function createTagGame({
  seed = 2026, decks, startingPlayer = 0, initialHandSize = START_HAND,
  skipShuffle = false, seatTypes = ['human', 'ai', 'ai', 'ai'], names = null, subMode = 'tag_offline'
}) {
  if (!Array.isArray(decks) || decks.length !== TAG_PLAYER_COUNT) {
    throw new Error('Chế độ 2vs2 yêu cầu đúng 4 bộ bài.');
  }
  let rngState = createRngState(seed);
  let uidCounter = 1;
  const nextUid = () => `tc_${uidCounter++}`;
  const players = [];

  for (let s = 0; s < TAG_PLAYER_COUNT; s++) {
    const mainIds = (decks[s]?.main || []).slice();
    const extraIds = (decks[s]?.extra || []).slice();
    let ordered = mainIds;
    if (!skipShuffle) {
      const sh = shuffleArray(mainIds, rngState);
      ordered = sh.items; rngState = sh.rngState;
    }
    const deck = ordered.map((id) => createCardInstance(id, s, nextUid()));
    const extra = extraIds.map((id) => createCardInstance(id, s, nextUid()));
    const hand = [];
    for (let i = 0; i < initialHandSize && deck.length > 0; i++) hand.push(deck.shift());
    players.push({
      seat: s, team: teamOf(s), label: TAG_SEAT_LABELS[s],
      name: names?.[s] || `Kỳ thủ ${TAG_SEAT_LABELS[s]}`,
      seatType: seatTypes[s] || 'ai',
      lp: START_LP, eliminated: false,
      deck, hand, extra, grave: [], banished: [],
      normalSummonUsed: false
    });
  }

  const makeTeamBoard = (t) => ({
    team: t,
    monsters: Array(TAG_MONSTER_SLOTS).fill(null),
    spells: Array(TAG_SPELL_SLOTS).fill(null),
    field: null
  });

  const state = {
    mode: '2v2', subMode,
    seed, rngState, uidCounter,
    turn: 1, active: startingPlayer % TAG_PLAYER_COUNT, phase: 'M1', battleStep: null,
    winner: null, winReason: null,
    players, teams: [makeTeamBoard(0), makeTeamBoard(1)],
    chain: [], resolvingChain: null, resolvingIndex: -1, resolvingOpIndex: 0,
    pending: null, pendingPrompt: null,
    battleContext: null, continuation: null,
    usedEffectsThisTurn: [], tempBanished: [], zoneProtections: [],
    pendingSpecialSummon: null, pendingDestroyedCards: [], pendingTributedCards: [], pendingFieldToGraveCards: [],
    chainToggle: [true, true, true, true],
    surrenderVotes: [null, null]
  };

  const events = [
    { type: 'GAME_START', mode: '2v2', startingPlayer: state.active, turn: 1 },
    { type: 'TURN_START', turn: 1, active: state.active },
    { type: 'PHASE_CHANGE', phase: 'DP', turn: 1, active: state.active },
    { type: 'DRAW_SKIPPED', player: state.active, reason: 'FIRST_TURN' },
    { type: 'PHASE_CHANGE', phase: 'M1', turn: 1, active: state.active }
  ];
  checkExodiaVictory(state, events);
  return { state, events };
}

export function maskTagStateForPlayer(state, viewerSeat) {
  const masked = cloneState(state);
  masked.rngState = null;
  const myTeam = teamOf(viewerSeat);
  const hide = (c) => ({ uid: c.uid, owner: c.owner, hidden: true, faceUp: false, position: c.position, setTurn: c.setTurn ?? null });

  for (let s = 0; s < TAG_PLAYER_COUNT; s++) {
    const p = masked.players[s];
    p.deck = p.deck.map(hide);
    // Cùng phe (1A & 1B) xem được trực tiếp bài trên tay & Bộ Phụ của nhau; tuyệt đối ẩn bài của phe đối thủ!
    if (teamOf(s) !== myTeam) {
      p.hand = p.hand.map(hide);
      p.extra = p.extra.map(hide);
    }
  }
  const oppT = 1 - myTeam;
  const oppBoard = masked.teams[oppT];
  oppBoard.monsters = oppBoard.monsters.map((m) => (m && !m.faceUp ? hide(m) : m));
  oppBoard.spells = oppBoard.spells.map((s) => (s && !s.faceUp ? hide(s) : s));
  if (oppBoard.field && !oppBoard.field.faceUp) oppBoard.field = hide(oppBoard.field);
  const rv = Array.isArray(masked.surrenderVotes) ? masked.surrenderVotes : [null, null];
  masked.surrenderVotes = [myTeam === 0 ? rv[0] : null, myTeam === 1 ? rv[1] : null];

  if (masked.pending) {
    const p = masked.pending;
    const isMyPending = p.type === 'CHAIN_RESPONSE'
      ? (p.respondingTeam === myTeam && !(p.passedSeats || []).includes(viewerSeat))
      : p.player === viewerSeat;
    if (!isMyPending) masked.pending = p.type === 'ROLL_DICE' ? maskDicePending(p, false) : p.type === 'CHOOSE_COIN' ? maskCoinPending(p, false) : { type: p.type, player: p.player ?? null, respondingTeam: p.respondingTeam ?? null, waiting: true };
  }
  return masked;
}

export function maskTagEventsForPlayer(events, viewerSeat) {
  const myTeam = teamOf(viewerSeat);
  return (events || []).filter((ev) => !(ev && typeof ev.team === 'number' && ev.team !== myTeam && (ev.type === 'SURRENDER_VOTE_STARTED' || ev.type === 'SURRENDER_VOTE_REJECTED' || ev.type === 'SURRENDER_VOTE_CANCELLED'))).map((ev) => {
    if (!ev || typeof ev !== 'object') return ev;
    const copy = { ...ev };
    const isOpp = typeof copy.player === 'number' && teamOf(copy.player) !== myTeam;
    if (isOpp && (copy.type === 'CARD_DRAWN' || copy.type === 'CARD_SEARCHED' || copy.type === 'CARD_SET' || copy.type === 'MONSTER_SET' || copy.type === 'SPELL_TRAP_SET')) delete copy.cardId;
    if (isOpp && copy.type === 'MONSTER_SUMMONED' && (copy.position === 'SET' || copy.faceUp === false)) delete copy.cardId;
    if (copy.type === 'PENDING_SET' && copy.pending) {
      const p = copy.pending;
      const mine = p.type === 'CHAIN_RESPONSE' ? p.respondingTeam === myTeam : p.player === viewerSeat;
      if (!mine) copy.pending = p.type === 'ROLL_DICE' ? maskDicePending(p, false) : p.type === 'CHOOSE_COIN' ? maskCoinPending(p, false) : { type: p.type, player: p.player ?? null, waiting: true };
    }
    return copy;
  });
}

export const getTagCardDef = (cardId) => getCardDef(cardId);
