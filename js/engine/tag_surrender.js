// Biểu quyết đầu hàng 2vs2 (thuần Engine): khi cả 2 người chơi cùng phe còn sống, bắt buộc đủ 2/2 phiếu đồng ý mới được đầu hàng

import { getAliveTeamSeats, partnerOf, teamOf } from './tag_state.js';

export const TAG_SURRENDER_ACTION_TYPES = Object.freeze(new Set([
  'SURRENDER', 'PROPOSE_SURRENDER', 'VOTE_SURRENDER', 'CANCEL_SURRENDER_VOTE'
]));

export const TAG_SURRENDER_PRIVATE_EVENTS = Object.freeze(new Set([
  'SURRENDER_VOTE_STARTED', 'SURRENDER_VOTE_REJECTED', 'SURRENDER_VOTE_CANCELLED'
]));

export function getAliveHumanTeamSeats(state, teamIdx) {
  return getAliveTeamSeats(state, teamIdx).filter((s) => state.players?.[s]?.seatType === 'human');
}

export function needsTeammateSurrenderVote(state, seat) {
  if (!state || state.winner !== null) return false;
  const pl = state.players?.[seat];
  if (!pl || pl.eliminated || pl.seatType !== 'human') return false;
  return getAliveHumanTeamSeats(state, teamOf(seat)).length >= 2;
}

export function getTeamSurrenderVote(state, seatOrTeam, isTeamIdx = false) {
  const t = isTeamIdx ? seatOrTeam : teamOf(seatOrTeam);
  return state?.surrenderVotes?.[t] || null;
}

export function validateTagSurrenderAction(state, action) {
  if (!state || state.winner !== null) return { valid: false, reason: 'Trận đấu đã kết thúc.' };
  const seat = action?.player;
  const pl = state.players?.[seat];
  if (!pl || pl.eliminated) return { valid: false, reason: 'Kỳ thủ không còn trong trận.' };
  const myT = teamOf(seat);
  const vote = state.surrenderVotes?.[myT] || null;

  if (action.type === 'SURRENDER' || action.type === 'PROPOSE_SURRENDER') {
    if (needsTeammateSurrenderVote(state, seat) && vote && (vote.voters || []).includes(seat)) {
      return { valid: false, reason: 'Bạn đã bỏ phiếu đầu hàng — đang chờ đồng đội quyết định.' };
    }
    return { valid: true, reason: null };
  }
  if (action.type === 'VOTE_SURRENDER') {
    if (typeof action.accept !== 'boolean') return { valid: false, reason: 'Thiếu lựa chọn đồng ý hoặc từ chối đầu hàng.' };
    if (!vote) return { valid: false, reason: 'Đội bạn hiện không có yêu cầu đầu hàng nào.' };
    if (pl.seatType !== 'human') return { valid: false, reason: 'Chỉ người chơi mới có thể bỏ phiếu đầu hàng.' };
    if ((vote.voters || []).includes(seat)) return { valid: false, reason: 'Bạn đã bỏ phiếu rồi — cần phiếu của đồng đội.' };
    return { valid: true, reason: null };
  }
  if (action.type === 'CANCEL_SURRENDER_VOTE') {
    if (!vote) return { valid: false, reason: 'Không có yêu cầu đầu hàng nào để hủy.' };
    if (vote.proposer !== seat) return { valid: false, reason: 'Chỉ người đề nghị mới có thể hủy phiếu đầu hàng.' };
    return { valid: true, reason: null };
  }
  return { valid: false, reason: 'Hành động đầu hàng không hợp lệ.' };
}

function finalizeTeamSurrender(next, losingTeam, actorSeat, events, voters = null) {
  const winningTeam = 1 - losingTeam;
  if (voters) events.push({ type: 'SURRENDER_VOTE_PASSED', team: losingTeam, proposer: voters[0], voters });
  next.surrenderVotes = [null, null];
  next.pending = null;
  next.pendingPrompt = null;
  next.continuation = null;
  next.winner = winningTeam;
  next.winReason = 'SURRENDER';
  events.push({ type: 'SURRENDER', player: actorSeat, team: losingTeam });
  events.push({ type: 'GAME_OVER', winner: winningTeam, winningTeam, reason: 'SURRENDER' });
}

export function applyTagSurrenderAction(next, action, events) {
  const seat = action.player;
  const myT = teamOf(seat);
  if (!Array.isArray(next.surrenderVotes)) next.surrenderVotes = [null, null];
  const vote = next.surrenderVotes[myT];

  if (action.type === 'SURRENDER' || action.type === 'PROPOSE_SURRENDER') {
    const needVote = needsTeammateSurrenderVote(next, seat);
    if (!needVote) {
      finalizeTeamSurrender(next, myT, seat, events, null);
      return;
    }
    if (vote && !vote.voters.includes(seat)) {
      const voters = [...vote.voters, seat];
      finalizeTeamSurrender(next, myT, seat, events, voters);
      return;
    }
    const mate = partnerOf(seat);
    next.surrenderVotes[myT] = { team: myT, proposer: seat, targetMate: mate, voters: [seat], required: 2, turn: next.turn };
    events.push({ type: 'SURRENDER_VOTE_STARTED', team: myT, proposer: seat, targetMate: mate, votes: 1, required: 2 });
    return;
  }

  if (action.type === 'VOTE_SURRENDER') {
    if (!vote) return;
    if (action.accept) {
      const voters = [...vote.voters, seat];
      finalizeTeamSurrender(next, myT, seat, events, voters);
    } else {
      const proposer = vote.proposer;
      next.surrenderVotes[myT] = null;
      events.push({ type: 'SURRENDER_VOTE_REJECTED', team: myT, proposer, rejectedBy: seat });
    }
    return;
  }

  if (action.type === 'CANCEL_SURRENDER_VOTE' && vote) {
    next.surrenderVotes[myT] = null;
    events.push({ type: 'SURRENDER_VOTE_CANCELLED', team: myT, proposer: seat });
  }
}

export function maskTagSurrenderVotes(state, myTeam) {
  const raw = Array.isArray(state?.surrenderVotes) ? state.surrenderVotes : [null, null];
  return [myTeam === 0 ? (raw[0] || null) : null, myTeam === 1 ? (raw[1] || null) : null];
}

export function resolveTagMatchTimeOver(next, events) {
  const teamLp = (t) => [t, t + 2].reduce((sum, s) => sum + (next.players[s]?.eliminated ? 0 : Math.max(0, next.players[s]?.lp || 0)), 0);
  const lp0 = teamLp(0), lp1 = teamLp(1);
  const winner = lp0 === lp1 ? 'DRAW' : (lp0 > lp1 ? 0 : 1);
  next.winner = winner; next.winReason = 'TIME_LIMIT_LP'; next.pending = null; next.pendingPrompt = null; next.surrenderVotes = [null, null];
  events.push({ type: 'MATCH_TIME_OVER', lp0, lp1, winner });
  events.push({ type: 'GAME_OVER', winner, ...(winner === 'DRAW' ? {} : { winningTeam: winner }), reason: 'TIME_LIMIT_LP' });
}
