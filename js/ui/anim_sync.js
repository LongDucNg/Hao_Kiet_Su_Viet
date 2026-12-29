// Đồng bộ DOM trước khi chạy animation: giữ LP cũ trước khi trừ/hồi & ẩn bài vừa rút cho đến khi lá bay từ Bộ về Tay

import { setCardLpInstant } from './vfx.js';

function getDeckBadgeEl(ui, player, viewer, is2v2) {
  const deckEl = ui?.deckEls?.[player] || ((is2v2 ? (player % 2) === (viewer % 2) : player === viewer) ? ui?.selfDeckPile : ui?.oppDeckPile);
  return deckEl?.querySelector?.('.stack-count-badge') || null;
}

function findDrawTargetCard(ui, step, viewer, is2v2, claimed) {
  if (step.cardUid) {
    const exact = ui?.handGrid?.querySelector?.(`[data-uid="${step.cardUid}"]`);
    if (exact && !claimed.has(exact)) { claimed.add(exact); return exact; }
  }
  const host = ui?.handEls?.[step.player] || (step.player === viewer ? ui?.handGrid : ui?.oppHandRow);
  const backs = host?.querySelectorAll?.('.opp-hand-card, .tag-watch-card-back');
  if (backs?.length) {
    for (let i = backs.length - 1; i >= 0; i--) {
      if (!claimed.has(backs[i])) { claimed.add(backs[i]); return backs[i]; }
    }
  }
  return null;
}

export function primePreAnimationVisuals(ui, steps, viewer, is2v2) {
  if (!ui || !Array.isArray(steps) || steps.length === 0) {
    return { onDrawLaunch() {}, onDrawLand() {}, restoreAll() {} };
  }
  const lpMap = new Map();
  const claimed = new Set();
  const deckBadges = new Map();
  const primedCards = [];

  for (const step of steps) {
    if (step.kind === 'LP' && typeof step.player === 'number') {
      const prev = lpMap.get(step.player);
      if (!prev) lpMap.set(step.player, { firstBefore: step.before, finalAfter: step.after });
      else prev.finalAfter = step.after;
    } else if (step.kind === 'DRAW') {
      const cardEl = findDrawTargetCard(ui, step, viewer, is2v2, claimed);
      if (cardEl) {
        cardEl.classList.add('anim-draw-pending');
        step._targetCardEl = cardEl;
        primedCards.push(cardEl);
      }
      const badgeEl = getDeckBadgeEl(ui, step.player, viewer, is2v2);
      if (badgeEl) {
        const curNum = parseInt(badgeEl.textContent, 10);
        if (Number.isFinite(curNum)) {
          const entry = deckBadges.get(badgeEl) || { finalCount: curNum, pending: 0 };
          entry.pending += 1;
          deckBadges.set(badgeEl, entry);
          step._deckBadgeEl = badgeEl;
        }
      }
    }
  }

  for (const [player, info] of lpMap.entries()) {
    setCardLpInstant(ui.playerCards?.[player], info.firstBefore);
  }
  for (const [badgeEl, entry] of deckBadges.entries()) {
    badgeEl.textContent = String(entry.finalCount + entry.pending);
  }

  let restored = false;
  return {
    onDrawLaunch(step) {
      const entry = step?._deckBadgeEl ? deckBadges.get(step._deckBadgeEl) : null;
      if (entry && entry.pending > 0) {
        entry.pending -= 1;
        step._deckBadgeEl.textContent = String(entry.finalCount + entry.pending);
      }
    },
    onDrawLand(step, fast) {
      const el = step?._targetCardEl;
      if (!el || !el.classList.contains('anim-draw-pending')) return;
      el.classList.remove('anim-draw-pending');
      if (!fast) {
        el.classList.add('anim-draw-land');
        setTimeout(() => el.classList.remove('anim-draw-land'), 320);
      }
    },
    restoreAll() {
      if (restored) return;
      restored = true;
      for (const el of primedCards) el.classList.remove('anim-draw-pending');
      for (const [badgeEl, entry] of deckBadges.entries()) badgeEl.textContent = String(entry.finalCount);
      for (const [player, info] of lpMap.entries()) setCardLpInstant(ui.playerCards?.[player], info.finalAfter);
    }
  };
}
