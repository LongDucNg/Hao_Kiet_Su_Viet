// Đồng hồ thi đấu chuẩn Yu-Gi-Oh (1 ô duy nhất): 3:00/lượt (nới +15s mỗi combo tối đa 5:00), cảnh cáo câu giờ 1/2 -> tự kết thúc lượt, 2/2 -> xử thua; giới hạn trận 50:00 xét LP

export const DEFAULT_TURN_SEC = 180;
export const DEFAULT_RESERVE_SEC = 0;
export const COMBO_BONUS_SEC = 15;
export const MAX_TURN_SEC = 300;
export const DEFAULT_MATCH_SEC = 3000;
export const MAX_SLOW_PLAY_WARNINGS = 2;

const COMBO_ACTION_TYPES = new Set([
  'NORMAL_SUMMON', 'NORMAL_SET', 'FLIP_SUMMON', 'SPECIAL_SUMMON_HAND', 'SPECIAL_SUMMON_DIVINE',
  'CONTACT_FUSION', 'ACTIVATE_EFFECT', 'DECLARE_ATTACK'
]);

export function createTurnClock({
  turnSec = DEFAULT_TURN_SEC,
  reserveSec = DEFAULT_RESERVE_SEC,
  maxTurnSec = MAX_TURN_SEC,
  matchSec = DEFAULT_MATCH_SEC,
  playerCount = 2
} = {}) {
  const t = Math.max(10, Math.floor(Number(turnSec) || DEFAULT_TURN_SEC));
  const r = Math.max(0, Math.floor(Number(reserveSec) || 0));
  const cap = Math.max(t, Math.floor(Number(maxTurnSec) || MAX_TURN_SEC));
  const m = Math.max(60, Math.floor(Number(matchSec) || DEFAULT_MATCH_SEC));
  const count = Math.max(2, Math.floor(Number(playerCount) || 2));
  return {
    turnLimitSec: t,
    maxTurnSec: cap,
    reserveLimitSec: r,
    matchLimitSec: m,
    matchRemainingSec: m,
    players: Array.from({ length: count }, () => ({
      turnRemainingSec: t,
      reserveRemainingSec: r,
      slowPlayWarnings: 0
    }))
  };
}

export function cloneTurnClock(clock) {
  if (!clock || !Array.isArray(clock.players)) return createTurnClock();
  const t = Math.max(10, Math.floor(Number(clock.turnLimitSec) || DEFAULT_TURN_SEC));
  return {
    turnLimitSec: t,
    maxTurnSec: Math.max(t, Math.floor(Number(clock.maxTurnSec) || MAX_TURN_SEC)),
    reserveLimitSec: Math.max(0, Math.floor(Number(clock.reserveLimitSec) || 0)),
    matchLimitSec: Math.max(60, Math.floor(Number(clock.matchLimitSec) || DEFAULT_MATCH_SEC)),
    matchRemainingSec: Number.isFinite(clock.matchRemainingSec) ? Math.max(0, clock.matchRemainingSec) : DEFAULT_MATCH_SEC,
    players: clock.players.map((p) => ({
      turnRemainingSec: Number.isFinite(p?.turnRemainingSec) ? p.turnRemainingSec : t,
      reserveRemainingSec: Number.isFinite(p?.reserveRemainingSec) ? p.reserveRemainingSec : 0,
      slowPlayWarnings: Number.isFinite(p?.slowPlayWarnings) ? p.slowPlayWarnings : 0
    }))
  };
}

export function resetTurnTimer(clock, playerIndex) {
  const next = cloneTurnClock(clock);
  if (next.players[playerIndex]) {
    next.players[playerIndex].turnRemainingSec = next.turnLimitSec;
  }
  return next;
}

export function extendComboTimer(clock, playerIndex, actionType = null, bonusSec = COMBO_BONUS_SEC) {
  const next = cloneTurnClock(clock);
  const slot = next.players[playerIndex];
  if (!slot || (actionType && !COMBO_ACTION_TYPES.has(actionType))) return next;
  const add = Math.max(0, Number(bonusSec) || 0);
  slot.turnRemainingSec = Math.min(next.maxTurnSec, Number((slot.turnRemainingSec + add).toFixed(3)));
  return next;
}

export function tickTurnClock(clock, playerIndex, elapsedSec = 1) {
  const next = cloneTurnClock(clock);
  const slot = next.players[playerIndex];
  const delta = Math.max(0, Number(elapsedSec) || 0);
  if (!slot || delta <= 0) return { clock: next, timedOut: false, matchTimeOver: false };

  next.matchRemainingSec = Math.max(0, Number((next.matchRemainingSec - delta).toFixed(3)));
  const matchTimeOver = next.matchRemainingSec <= 0;

  if (slot.turnRemainingSec >= delta) {
    slot.turnRemainingSec = Number((slot.turnRemainingSec - delta).toFixed(3));
    const zeroed = slot.turnRemainingSec <= 0 && (slot.reserveRemainingSec || 0) <= 0;
    return { clock: next, timedOut: zeroed, matchTimeOver };
  }

  const overflow = delta - slot.turnRemainingSec;
  slot.turnRemainingSec = 0;
  slot.reserveRemainingSec = Math.max(0, Number(((slot.reserveRemainingSec || 0) - overflow).toFixed(3)));
  return { clock: next, timedOut: slot.reserveRemainingSec <= 0, matchTimeOver };
}

export function applyTurnTimeoutRule(clock, playerIndex) {
  const next = cloneTurnClock(clock);
  const slot = next.players[playerIndex];
  if (!slot) return { clock: next, penalty: 'GAME_LOSS', warnings: MAX_SLOW_PLAY_WARNINGS };
  slot.slowPlayWarnings = (slot.slowPlayWarnings || 0) + 1;
  if (slot.slowPlayWarnings < MAX_SLOW_PLAY_WARNINGS) {
    slot.turnRemainingSec = next.turnLimitSec;
    return { clock: next, penalty: 'WARNING_AUTO_END', warnings: slot.slowPlayWarnings };
  }
  return { clock: next, penalty: 'GAME_LOSS', warnings: slot.slowPlayWarnings };
}

export function pickAutoTimeoutAction(legalActions) {
  const list = Array.isArray(legalActions) ? legalActions : [];
  return list.find((a) => a.type === 'PASS_CHAIN')
    || list.find((a) => a.type === 'DECLINE_TRIGGER')
    || list.find((a) => a.type === 'SKIP_PENDING')
    || list.find((a) => a.type === 'CANCEL_ATTACK')
    || list.find((a) => a.type === 'CANCEL_PENDING')
    || list.find((a) => a.type === 'ROLL_DICE')
    || list.find((a) => a.type === 'FLIP_COIN')
    || list.find((a) => a.type === 'CHANGE_PHASE' && a.phase === 'EP')
    || list.find((a) => a.type === 'END_TURN')
    || list.find((a) => a.type === 'DISCARD_HAND_LIMIT' || a.type === 'SELECT_DISCARD' || a.type === 'SELECT_EFFECT_DISCARD')
    || list.find((a) => a.type !== 'SURRENDER' && a.type !== 'PROPOSE_SURRENDER')
    || null;
}

export function getDisplayClockSeconds(slot) {
  if (!slot) return DEFAULT_TURN_SEC;
  return Math.max(0, (Number(slot.turnRemainingSec) || 0) + (Number(slot.reserveRemainingSec) || 0));
}

export function formatClockSeconds(seconds) {
  const s = Math.max(0, Math.ceil(Number(seconds) || 0));
  const mm = Math.floor(s / 60);
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}
