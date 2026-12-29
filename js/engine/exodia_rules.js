// Luật thắng tức thì Ngũ Linh Thần Tổ (1vs1 & 2vs2), hook Long Hữu / Lân Tả & xếp lại 2 lá đỉnh Bộ bài (Phượng Tả)

import { EXODIA_PIECE_IDS } from '../data/archetypes/ngu_linh_than_to.js';
import { getCardDef } from '../data/cards.js';
import { drawCard } from './phases.js';

export { EXODIA_PIECE_IDS };

export function hasAllExodiaPieces(hand) {
  if (!Array.isArray(hand) || hand.length < EXODIA_PIECE_IDS.length) return false;
  const ids = new Set(hand.map((c) => c?.id).filter(Boolean));
  return EXODIA_PIECE_IDS.every((id) => ids.has(id));
}

export function checkExodiaVictory(state, events) {
  if (!state || state.winner !== null) return false;
  const players = state.players || [];
  const is2v2 = state.mode === '2v2';
  for (let p = 0; p < players.length; p++) {
    const pl = players[p];
    if (!pl || pl.eliminated) continue;
    if (hasAllExodiaPieces(pl.hand)) {
      const winner = is2v2 ? (p % 2) : p;
      state.winner = winner;
      state.winReason = 'EXODIA_VICTORY';
      state.pending = null;
      state.pendingPrompt = null;
      state.chain = [];
      state.resolvingChain = null;
      events.push({ type: 'EXODIA_ASSEMBLED', player: p, ...(is2v2 ? { winningTeam: winner } : {}) });
      events.push({ type: 'GAME_OVER', winner, ...(is2v2 ? { winningTeam: winner } : {}), reason: 'EXODIA_VICTORY' });
      return true;
    }
  }
  return false;
}

export function flushExodiaFieldToGraveHooks(state, events) {
  const queue = state?.pendingFieldToGraveCards;
  if (!Array.isArray(queue) || queue.length === 0) return;
  for (const item of queue.splice(0)) {
    onMonsterLeftFieldToGraveExodia(state, item.owner, { uid: item.cardUid, id: item.cardId }, item.reason, events);
  }
}

export function onMonsterLeftFieldToGraveExodia(state, ownerIdx, card, reason, events) {
  if (!state || !card || state.winner !== null) return;
  const pl = state.players?.[ownerIdx];
  if (!pl || pl.eliminated) return;
  const used = (state.usedEffectsThisTurn ||= []);

  // Long Hữu: mỗi lượt 1 lần khi bị phá hủy trong chiến đấu -> trả về tay
  if (card.id === 'ngu_linh_long_huu' && reason === 'BATTLE') {
    const key = `${ownerIdx}:ngu_linh_long_huu:battleReturn`;
    if (!used.includes(key)) {
      const gIdx = pl.grave.findIndex((c) => c.uid === card.uid);
      if (gIdx !== -1) {
        used.push(key);
        const [returned] = pl.grave.splice(gIdx, 1);
        pl.hand.push(returned);
        events.push({ type: 'CARD_SEARCHED', player: ownerIdx, cardUid: returned.uid, cardId: returned.id, reason: 'EXODIA_RETURN' });
      }
    }
  }

  // Lân Tả: mỗi lượt 1 lần khi đi từ sân xuống Mộ -> rút 1 lá
  if (card.id === 'ngu_linh_lan_ta') {
    const key = `${ownerIdx}:ngu_linh_lan_ta:fieldToGraveDraw`;
    if (!used.includes(key)) {
      used.push(key);
      drawCard(state, ownerIdx, events, 'EFFECT');
    }
  }
}

export function startReorderTopDeckPending(state, playerIndex, count, events) {
  const pl = state.players[playerIndex];
  if (!pl || pl.deck.length < 2) return;
  const top = pl.deck.slice(0, Math.min(count || 2, pl.deck.length)).map((c) => ({ uid: c.uid, id: c.id }));
  state.pending = { type: 'ORDER_TOP_DECK', player: playerIndex, topCards: top };
  events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
}

export function getExodiaPendingActions(state, playerIndex) {
  const p = state.pending;
  if (!p || p.type !== 'ORDER_TOP_DECK' || p.player !== playerIndex) return [];
  return [
    { type: 'ORDER_TOP_DECK', player: playerIndex, order: 'keep' },
    { type: 'ORDER_TOP_DECK', player: playerIndex, order: 'swap' }
  ];
}

export function handleOrderTopDeckAction(state, action, events) {
  const p = state.pending;
  state.pending = null;
  if (!p || p.type !== 'ORDER_TOP_DECK') return;
  const pl = state.players[action.player];
  if (action.order === 'swap' && pl && pl.deck.length >= 2) {
    const tmp = pl.deck[0];
    pl.deck[0] = pl.deck[1];
    pl.deck[1] = tmp;
  }
  events.push({ type: 'TOP_DECK_ORDERED', player: action.player, order: action.order });
}

export function openPostSearchNonPieceDiscardIfNeeded(state, playerIndex, events) {
  if (checkExodiaVictory(state, events)) return true;
  const pl = state.players[playerIndex];
  const nonPieces = (pl?.hand || []).filter((c) => !getCardDef(c.id)?.exodiaPiece);
  if (nonPieces.length === 0) return false;
  state.pending = { type: 'SELECT_EFFECT_DISCARD', player: playerIndex, count: 1, excludeExodia: true };
  events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
  return true;
}
