// Đồng bộ DOM trước khi chạy animation: giữ LP cũ, ẩn bài vừa rút & giữ ATK/DEF cũ cho đến khi Xúc Xắc xong rồi nổi số xanh/đỏ

import { getCardDef } from '../data/cards.js';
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

function findMonsterCardEl(ui, uid) {
  if (!uid || !ui) return null;
  if (typeof ui.findCardEl === 'function') return ui.findCardEl(uid);
  for (const z of [ui.selfMonsters, ui.oppMonsters]) {
    const hit = z?.querySelector?.(`[data-uid="${uid}"]`) || z?.querySelector?.(`[data-tag-uid="${uid}"]`);
    if (hit) return hit;
  }
  return null;
}

function setMonsterStatReadout(cardEl, atkVal, defVal, cardId) {
  if (!cardEl || !Number.isFinite(atkVal) || !Number.isFinite(defVal)) return;
  const readout = cardEl.querySelector?.('.field-stat-readout');
  if (!readout || !readout.children || readout.children.length < 3) return;
  const def = cardId ? getCardDef(cardId) : null;
  if (def?.alwaysQuestionStats) return;
  const atkEl = readout.children[0], defEl = readout.children[2];
  const a = Math.max(0, Math.round(atkVal)), d = Math.max(0, Math.round(defVal));
  atkEl.textContent = String(a);
  defEl.textContent = String(d);
  if (def && atkEl.classList && defEl.classList) {
    atkEl.classList.toggle('buff', a > def.atk);
    atkEl.classList.toggle('debuff', a < def.atk);
    defEl.classList.toggle('buff', d > def.def);
    defEl.classList.toggle('debuff', d < def.def);
  }
}

export function spawnStatFloatOnCard(cardEl, atkDelta, defDelta, fast = false) {
  if (!cardEl || typeof document === 'undefined') return;
  const delta = Number(atkDelta) || Number(defDelta) || 0;
  if (!delta) return;
  const isBuff = delta > 0;
  const signed = `${isBuff ? '+' : '-'}${Math.abs(Math.round(delta))}`;
  const label = (atkDelta && defDelta && atkDelta === defDelta) ? `${signed} ATK/DEF` : (atkDelta ? `${signed} ATK` : `${signed} DEF`);
  const glowCls = isBuff ? 'anim-stat-buff' : 'anim-stat-debuff';
  cardEl.classList?.remove?.('anim-stat-buff', 'anim-stat-debuff');
  void cardEl.offsetWidth;
  cardEl.classList?.add?.(glowCls);
  setTimeout(() => cardEl.classList?.remove?.(glowCls), fast ? 260 : 960);

  const pop = document.createElement('span');
  pop.className = `stat-float-popup ${isBuff ? 'is-buff' : 'is-debuff'}`;
  pop.textContent = label;
  cardEl.appendChild(pop);
  setTimeout(() => pop.remove(), fast ? 320 : 1180);
}

export function primePreAnimationVisuals(ui, steps, viewer, is2v2) {
  if (!ui || !Array.isArray(steps) || steps.length === 0) {
    return { onDrawLaunch() {}, onDrawLand() {}, onStatApply() {}, restoreAll() {} };
  }
  const lpMap = new Map();
  const statMap = new Map();
  const claimed = new Set();
  const deckBadges = new Map();
  const primedCards = [];

  for (const step of steps) {
    if (step.kind === 'LP' && typeof step.player === 'number') {
      const prev = lpMap.get(step.player);
      if (!prev) lpMap.set(step.player, { firstBefore: step.before, finalAfter: step.after });
      else prev.finalAfter = step.after;
    } else if (step.kind === 'STAT_MOD' && step.cardUid && Number.isFinite(step.beforeAtk) && Number.isFinite(step.afterAtk)) {
      const prev = statMap.get(step.cardUid);
      if (!prev) statMap.set(step.cardUid, { cardId: step.cardId, firstAtk: step.beforeAtk, firstDef: step.beforeDef, finalAtk: step.afterAtk, finalDef: step.afterDef });
      else { prev.finalAtk = step.afterAtk; prev.finalDef = step.afterDef; }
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
  for (const [uid, info] of statMap.entries()) {
    setMonsterStatReadout(findMonsterCardEl(ui, uid), info.firstAtk, info.firstDef, info.cardId);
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
    onStatApply(step, fast) {
      const el = findMonsterCardEl(ui, step.cardUid);
      if (!el) return;
      if (Number.isFinite(step.afterAtk) && Number.isFinite(step.afterDef)) {
        setMonsterStatReadout(el, step.afterAtk, step.afterDef, step.cardId);
      }
      spawnStatFloatOnCard(el, step.atk, step.def, fast);
    },
    restoreAll() {
      if (restored) return;
      restored = true;
      for (const el of primedCards) el.classList.remove('anim-draw-pending');
      for (const [badgeEl, entry] of deckBadges.entries()) badgeEl.textContent = String(entry.finalCount);
      for (const [player, info] of lpMap.entries()) setCardLpInstant(ui.playerCards?.[player], info.finalAfter);
      for (const [uid, info] of statMap.entries()) setMonsterStatReadout(findMonsterCardEl(ui, uid), info.finalAtk, info.finalDef, info.cardId);
    }
  };
}
