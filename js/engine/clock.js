// Logic thuần cho đồng hồ lượt (90 giây mỗi lượt + 180 giây dự phòng R cho cả trận) — không đụng DOM

export const DEFAULT_TURN_SEC = 90;
export const DEFAULT_RESERVE_SEC = 180;

export function createTurnClock({ turnSec = DEFAULT_TURN_SEC, reserveSec = DEFAULT_RESERVE_SEC, playerCount = 2 } = {}) {
  const t = Math.max(10, Math.floor(Number(turnSec) || DEFAULT_TURN_SEC));
  const r = Math.max(0, Math.floor(Number(reserveSec) || DEFAULT_RESERVE_SEC));
  const count = Math.max(2, Math.floor(Number(playerCount) || 2));
  return {
    turnLimitSec: t,
    reserveLimitSec: r,
    players: Array.from({ length: count }, () => ({ turnRemainingSec: t, reserveRemainingSec: r }))
  };
}

export function cloneTurnClock(clock) {
  if (!clock || !Array.isArray(clock.players)) return createTurnClock();
  return {
    turnLimitSec: clock.turnLimitSec,
    reserveLimitSec: clock.reserveLimitSec,
    players: clock.players.map((p) => ({
      turnRemainingSec: p.turnRemainingSec,
      reserveRemainingSec: p.reserveRemainingSec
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

export function tickTurnClock(clock, playerIndex, elapsedSec = 1) {
  const next = cloneTurnClock(clock);
  const slot = next.players[playerIndex];
  const delta = Math.max(0, Number(elapsedSec) || 0);
  if (!slot || delta <= 0) return { clock: next, timedOut: false };

  if (slot.turnRemainingSec >= delta) {
    slot.turnRemainingSec = Number((slot.turnRemainingSec - delta).toFixed(3));
    return { clock: next, timedOut: false };
  }

  const overflow = delta - slot.turnRemainingSec;
  slot.turnRemainingSec = 0;
  slot.reserveRemainingSec = Math.max(0, Number((slot.reserveRemainingSec - overflow).toFixed(3)));
  return { clock: next, timedOut: slot.reserveRemainingSec <= 0 };
}

export function formatClockSeconds(seconds) {
  const s = Math.max(0, Math.ceil(Number(seconds) || 0));
  const mm = Math.floor(s / 60);
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}
