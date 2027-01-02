// Hàng đợi Animation & VFX dùng chung cho 1vs1 và 2vs2: tốc độ x1/x2/x4, tham số player/team/slot, không cứng 2 người

import { getCardDef } from '../data/cards.js';
import { getPhaseLabel, tr } from '../i18n.js';
import { animateLpCounter, buildBossCutinHtml, buildEndDuelOverlayHtml, buildRibbonHtml, clearFieldVfx, createDestroyStandIn, pulseClass, spawnCenterLpBurst, spawnSlotVfx, triggerDestroyGhost } from './vfx.js';
import { buildActivateCinemaHtml, buildDrawCinemaHtml, clearCinemaVfx, spawnAncientSwordVfx, spawnDeckSwitchVfx, spawnDongSonSummonRing, spawnDrawGlideVfx, spawnSetCardGlideVfx, spawnShatterToGraveVfx, spawnSummonZoomVfx } from './cinema_vfx.js';
import { DICE_HOLD_MS, DICE_ROLL_MS, rollDice } from './dice_roller.js';
import { COIN_FLIP_MS, COIN_HOLD_MS, flipCoinOverlay, stopAllChanceUi } from './coin_toss.js';
import { isDivineFxCard, playDivineSummonFx, stopActiveDivineFx } from './divine_fx.js';
import { stopActiveExodiaFx } from './exodia_fx.js';
import { primePreAnimationVisuals, spawnStatFloatOnCard } from './anim_sync.js';

export const ANIM_SPEEDS = Object.freeze([1, 2, 4]);
export const nextAnimSpeed = (cur) => ANIM_SPEEDS[(ANIM_SPEEDS.indexOf(Number(cur)) + 1) % ANIM_SPEEDS.length] || 1;
const SEAT_TAGS = Object.freeze(['1A', '2A', '1B', '2B']);
const isReduced = (opt) => Boolean(opt) || (typeof document !== 'undefined' && document.body?.classList.contains('reduce-motion')) || (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const isFriendlySeat = (player, viewer, is2v2) => (typeof player === 'number' ? (is2v2 ? (player % 2) === (viewer % 2) : player === viewer) : false);
const seatTag = (player, is2v2) => (is2v2 && typeof player === 'number' && SEAT_TAGS[player] ? SEAT_TAGS[player] : '');

function findCardEl(ui, uid) {
  if (!uid || !ui) return null;
  if (typeof ui.findCardEl === 'function') return ui.findCardEl(uid);
  for (const z of [ui.selfMonsters, ui.oppMonsters, ui.selfSpells, ui.oppSpells, ui.selfField, ui.oppField]) {
    const hit = z?.querySelector?.(`[data-uid="${uid}"]`) || z?.querySelector?.(`[data-tag-uid="${uid}"]`);
    if (hit) return hit;
  }
  return null;
}

function findSlotEl(ui, player, team, zone, slot, viewer = 0, is2v2 = false) {
  if (!ui) return null;
  if (typeof ui.findSlotEl === 'function') return ui.findSlotEl(player, team, zone, slot, viewer);
  const sideTeam = typeof team === 'number' ? team : (is2v2 ? (player % 2) : player);
  const isAlly = is2v2 ? sideTeam === (viewer % 2) : sideTeam === viewer;
  if (zone === 'field') return isAlly ? ui.selfField : ui.oppField;
  const row = zone === 'spells' ? (isAlly ? ui.selfSpells : ui.oppSpells) : (isAlly ? ui.selfMonsters : ui.oppMonsters);
  return (row?.children && Number.isInteger(slot) && slot >= 0 && slot < row.children.length) ? row.children[slot] : null;
}

const getDeckEl = (ui, p, v, is2) => (ui?.deckEls?.[p] || (isFriendlySeat(p, v, is2) ? ui?.selfDeckPile : ui?.oppDeckPile) || null);
const getHandEl = (ui, p, v, is2) => (ui?.handEls?.[p] || (p === v ? ui?.handGrid : (isFriendlySeat(p, v, is2) ? ui?.playerCards?.[p] : ui?.oppHandRow || ui?.playerCards?.[p])) || null);
const getGraveEl = (ui, o, v, is2) => (ui?.graveEls?.[o] || (isFriendlySeat(o, v, is2) ? ui?.selfGravePile : ui?.oppGravePile) || ui?.playerCards?.[o] || null);
function orderVisualSteps(steps) {
  const out = steps.slice();
  for (let i = 0; i < out.length; i++) {
    if (out[i].kind !== 'ATTACK_IMPACT') continue;
    let at = i;
    while (at > 0 && ['DESTROY', 'BANISH', 'LP', 'ELIMINATED', 'GAME_OVER'].includes(out[at - 1].kind)) at -= 1;
    if (at < i) out.splice(at, 0, out.splice(i, 1)[0]);
  }
  const oi = out.findIndex((s) => s.kind === 'GAME_OVER');
  if (oi !== -1 && oi < out.length - 1) out.push(out.splice(oi, 1)[0]);
  return out;
}

export function classifyAnimationSteps(events, viewer = 0, { is2v2 = false } = {}) {
  if (!Array.isArray(events) || events.length === 0) return [];
  const hasTurnStart = events.some((ev) => ev?.type === 'TURN_START');
  const locByUid = new Map(), activatedUids = new Set();
  for (const ev of events) {
    if ((ev?.type === 'MONSTER_DESTROYED' || ev?.type === 'SPELL_TRAP_DESTROYED' || ev?.type === 'CARD_BANISHED') && ev.cardUid) {
      locByUid.set(ev.cardUid, { player: ev.player, team: ev.team, zone: ev.zone || 'monsters', slot: ev.slot });
    } else if (ev?.type === 'ATTACK_DECLARED' && ev.attackerUid && Number.isInteger(ev.attackerSlot)) {
      locByUid.set(ev.attackerUid, { player: ev.player, team: ev.team, zone: 'monsters', slot: ev.attackerSlot });
    } else if (ev?.type === 'CARD_ACTIVATED' && ev.cardUid) activatedUids.add(ev.cardUid);
  }
  const steps = [];
  for (const ev of events) {
    if (!ev?.type) continue;
    if (ev.type === 'TURN_START') {
      steps.push({ kind: 'TURN_BANNER', turn: ev.turn, active: ev.active, isSelf: ev.active === viewer, isAlly: isFriendlySeat(ev.active, viewer, is2v2), seat: seatTag(ev.active, is2v2) });
      if (is2v2 && ev.turn > 1) steps.push({ kind: 'DECK_SWITCH', active: ev.active, isSelf: ev.active === viewer, isAlly: isFriendlySeat(ev.active, viewer, is2v2), seat: seatTag(ev.active, is2v2) });
    }
    else if (ev.type === 'PHASE_CHANGE' && !(hasTurnStart && ['DP', 'SP', 'EP'].includes(ev.phase))) steps.push({ kind: 'PHASE_BANNER', phase: ev.phase, active: ev.active, isAlly: isFriendlySeat(ev.active, viewer, is2v2), seat: seatTag(ev.active, is2v2) });
    else if (ev.type === 'CARD_DRAWN') steps.push({ kind: 'DRAW', player: ev.player, cardUid: ev.cardUid || null, cardId: ev.cardId || null, isSelf: ev.player === viewer, isAlly: isFriendlySeat(ev.player, viewer, is2v2), seat: seatTag(ev.player, is2v2) });
    else if (ev.type === 'MONSTER_TRIBUTED') steps.push({ kind: 'TRIBUTE', cardUid: ev.cardUid, player: ev.player, team: ev.team, zone: 'monsters', slot: ev.slot });
    else if (ev.type === 'MONSTER_SUMMONED') {
      const isSet = ev.position === 'SET' || ev.faceUp === false;
      if (isSet) { steps.push({ kind: 'SET_CARD', cardUid: ev.cardUid || null, player: ev.player, team: ev.team, zone: 'monsters', slot: ev.slot }); continue; }
      if (ev.from === 'token') { steps.push({ kind: 'TOKEN_SUMMON', cardUid: ev.cardUid, cardId: ev.cardId, player: ev.player, team: ev.team, zone: 'monsters', slot: ev.slot }); continue; }
      const def = getCardDef(ev.cardId), isDiv = isDivineFxCard(ev.cardId);
      const isBoss = !isDiv && Boolean(def && (def.level >= 7 || (def.sub || []).includes('fusion') || (def.sub || []).includes('ritual')));
      steps.push({ kind: isDiv ? 'DIVINE_SUMMON' : (isBoss ? 'BOSS_CUTIN' : 'SUMMON'), cardUid: ev.cardUid, cardId: ev.cardId, player: ev.player, team: ev.team, zone: 'monsters', slot: ev.slot, method: ev.method, seat: seatTag(ev.player, is2v2) });
    } else if (ev.type === 'CARD_SET' || ev.type === 'MONSTER_SET' || ev.type === 'SPELL_TRAP_SET') steps.push({ kind: 'SET_CARD', cardUid: ev.cardUid || null, player: ev.player, team: ev.team, zone: ev.zone || 'spells', slot: ev.slot });
    else if (ev.type === 'CARD_ACTIVATED') steps.push({ kind: 'ACTIVATE_CARD', cardUid: ev.cardUid, cardId: ev.cardId, player: ev.player, team: ev.team, zone: ev.zone || 'spells', slot: ev.slot, seat: seatTag(ev.player, is2v2) });
    else if (ev.type === 'MONSTER_FLIPPED') steps.push({ kind: 'FLIP', cardUid: ev.cardUid, cardId: ev.cardId || null, player: ev.player, team: ev.team, zone: 'monsters', slot: ev.slot });
    else if (ev.type === 'CHAIN_LINK_ADDED') {
      const def = getCardDef(ev.cardId);
      steps.push(def?.kind === 'monster' && !activatedUids.has(ev.cardUid)
        ? { kind: 'ACTIVATE_CARD', cardUid: ev.cardUid, cardId: ev.cardId, player: ev.player, explicitKind: 'monster', seat: seatTag(ev.player, is2v2) }
        : { kind: 'CHAIN_LINK', cardUid: ev.cardUid, linkNumber: ev.linkNumber, cardId: ev.cardId });
    } else if (ev.type === 'DICE_ROLLED') steps.push({ kind: 'DICE', roll: ev.roll, player: ev.player, cardId: ev.cardId || null, delta: ev.delta ?? 0, perPip: ev.perPip ?? 100, sign: ev.sign ?? (ev.delta < 0 ? -1 : 1), seat: seatTag(ev.player, is2v2) });
    else if (ev.type === 'STAT_MODIFIED' && ev.cardUid && (ev.atk || ev.def)) steps.push({ kind: 'STAT_MOD', cardUid: ev.cardUid, cardId: ev.cardId || null, atk: ev.atk || 0, def: ev.def || 0, beforeAtk: ev.beforeAtk, beforeDef: ev.beforeDef, afterAtk: ev.afterAtk, afterDef: ev.afterDef });
    else if (ev.type === 'COIN_FLIPPED') steps.push({ kind: 'COIN', result: ev.result, call: ev.call || 'HEADS', won: ev.won ?? (ev.result === 'HEADS'), player: ev.player, cardId: ev.cardId || null, seat: seatTag(ev.player, is2v2) });
    else if (ev.type === 'ATTACK_DECLARED') steps.push({ kind: 'ATTACK_TELEGRAPH', attackerUid: ev.attackerUid, targetUid: ev.targetUid, targetPlayer: ev.targetPlayer, player: ev.player, team: ev.team, direct: ev.targetUid === null, attackerLoc: locByUid.get(ev.attackerUid) || null, targetLoc: locByUid.get(ev.targetUid) || null });
    else if (ev.type === 'ATTACK_NEGATED') steps.push({ kind: 'ATTACK_NEGATED', attackerUid: ev.attackerUid || null, player: ev.player, cardId: ev.cardId || null, isAlly: isFriendlySeat(ev.player, viewer, is2v2), seat: seatTag(ev.player, is2v2) });
    else if (ev.type === 'BATTLE_RESOLVED') steps.push({ kind: 'ATTACK_IMPACT', attackerUid: ev.attackerUid, targetUid: ev.targetUid, targetPlayer: ev.targetPlayer, player: ev.player, outcome: ev.outcome, attackerLoc: locByUid.get(ev.attackerUid) || null, targetLoc: locByUid.get(ev.targetUid) || null });
    else if (ev.type === 'LP_CHANGED' && typeof ev.player === 'number' && Number.isFinite(ev.delta) && ev.delta !== 0) {
      const after = Number.isFinite(ev.lp) ? ev.lp : 0, before = Number.isFinite(ev.before) ? ev.before : Math.max(0, after - ev.delta);
      steps.push({ kind: 'LP', player: ev.player, before, after, delta: ev.delta, reason: ev.reason || null, isAlly: isFriendlySeat(ev.player, viewer, is2v2), seat: seatTag(ev.player, is2v2) });
    } else if (ev.type === 'MONSTER_DESTROYED' || ev.type === 'SPELL_TRAP_DESTROYED') {
      steps.push({ kind: 'DESTROY', cardUid: ev.cardUid, cardId: ev.cardId || null, player: ev.player, owner: ev.owner ?? ev.player, team: ev.team, zone: ev.zone || 'monsters', slot: ev.slot });
    } else if (ev.type === 'CARD_BANISHED') {
      steps.push({ kind: 'BANISH', cardUid: ev.cardUid, cardId: ev.cardId || null, player: ev.player, owner: ev.owner ?? ev.player, team: ev.team, zone: ev.zone || 'monsters', slot: ev.slot });
    } else if (ev.type === 'PLAYER_ELIMINATED') {
      steps.push({ kind: 'ELIMINATED', player: ev.player, isAlly: isFriendlySeat(ev.player, viewer, is2v2), seat: seatTag(ev.player, is2v2), reason: ev.reason });
    } else if (ev.type === 'EXODIA_ASSEMBLED') steps.push({ kind: 'EXODIA_WIN', player: ev.player });
    else if (ev.type === 'GAME_OVER') steps.push({ kind: 'GAME_OVER', winner: ev.winner, reason: ev.reason, isWin: is2v2 ? ev.winner === (viewer % 2) : ev.winner === viewer });
  }
  return orderVisualSteps(steps);
}

const ghostKey = (s) => s.cardUid || `${s.team ?? s.player}:${s.zone}:${s.slot}`;

export function createAnimationQueue({ getUi, mode = '1v1', getReduceMotion = () => false, getSpeed = () => 1, getAudioSettings = () => ({}), onExodiaWin = null, onAutoInspect = null, onLockChange = () => {} } = {}) {
  const is2v2 = mode === '2v2';
  let busy = false, queue = Promise.resolve(), runGen = 0, cancelSleep = null, activeSync = null;
  const sleep = (ms) => new Promise((resolve) => { const id = setTimeout(() => { cancelSleep = null; resolve(); }, Math.max(0, ms)); cancelSleep = () => { clearTimeout(id); cancelSleep = null; resolve(); }; });
  const hideOverlays = (ui) => [ui?.phaseBannerOverlay, ui?.drawGlideOverlay, ui?.cutinOverlay, ui?.resultOverlay].forEach((el) => { if (el) { el.classList.add('hidden'); el.innerHTML = ''; } });
  const showOverlay = (el, html, ms) => (!el ? Promise.resolve() : (el.innerHTML = html, el.classList.remove('hidden'), sleep(ms).then(() => { el.classList.add('hidden'); el.innerHTML = ''; })));

  async function runStep(step, ui, fast, nextStep, ghosts, scaleMs, sync) {
    if (!ui || typeof document === 'undefined') return;
    const viewer = ui._viewer || 0;
    const field = ui.fieldEl || ui.selfMonsters?.closest?.('.duel-field') || null;
    const mat = ui.matEl || field?.closest?.('.brocade-mat') || field;
    const locate = (uid, loc) => findCardEl(ui, uid) || (uid && ghosts.get(uid)) || (loc ? findSlotEl(ui, loc.player, loc.team, loc.zone, loc.slot, viewer, is2v2) : null);

    switch (step.kind) {
      case 'TURN_BANNER': {
        const sTag = step.seat ? ` · ${step.seat}` : '';
        const mainText = step.turn === 1 ? tr('BẮT ĐẦU ĐẤU BÀI!', 'DUEL START!')
          : step.isSelf ? `${tr('ĐẾN LƯỢT BẠN', 'YOUR TURN')}${sTag}`
          : step.isAlly ? `${tr('ĐẾN LƯỢT ĐỒNG ĐỘI', "ALLY'S TURN")}${sTag}`
          : `${tr('ĐẾN LƯỢT ĐỐI PHƯƠNG', "OPPONENT'S TURN")}${sTag}`;
        const subText = `${tr(`Lượt ${step.turn}`, `Turn ${step.turn}`)}${sTag}`;
        await showOverlay(ui.phaseBannerOverlay, buildRibbonHtml(mainText, subText, step.isAlly ? 'ribbon-team-ally' : 'ribbon-team-opp'), scaleMs(1240, 150));
        break;
      }
      case 'DECK_SWITCH': {
        const dur = scaleMs(1020, 110);
        pulseClass(getDeckEl(ui, step.active, viewer, is2v2), 'anim-deck-switch', dur);
        pulseClass(ui.playerCards?.[step.active], 'anim-deck-switch', dur);
        if (!fast && field) spawnDeckSwitchVfx(field, { seatLabel: step.seat, isAlly: step.isAlly, isViewer: step.isSelf }, dur);
        await sleep(dur);
        break;
      }
      case 'PHASE_BANNER': {
        const sub = step.seat ? `${step.phase} · ${step.seat}` : step.phase;
        await showOverlay(ui.phaseBannerOverlay, buildRibbonHtml(getPhaseLabel(step.phase), sub, step.isAlly ? 'ribbon-team-ally' : 'ribbon-team-opp'), scaleMs(780, 110));
        break;
      }
      case 'DRAW': {
        const dur = scaleMs(800, 80), reveal = step.isSelf || (is2v2 && step.isAlly && Boolean(step.cardId));
        sync?.onDrawLaunch(step);
        if (!fast && field) {
          spawnDrawGlideVfx(field, getDeckEl(ui, step.player, viewer, is2v2), step._targetCardEl || getHandEl(ui, step.player, viewer, is2v2), { cardId: reveal ? step.cardId : null, isViewer: reveal, isAlly: step.isAlly, seatLabel: step.seat }, dur);
          await sleep(Math.round(dur * 0.84)); sync?.onDrawLand(step, fast); await sleep(Math.max(40, Math.round(dur * 0.16)));
        } else { await showOverlay(ui.drawGlideOverlay, buildDrawCinemaHtml(reveal ? step.cardId : null, reveal, step.seat), dur); sync?.onDrawLand(step, true); }
        break;
      }
      case 'TRIBUTE':
        pulseClass(field, 'anim-tribute', scaleMs(640, 100)); if (!fast) spawnSlotVfx(field, locate(step.cardUid, step), 'shatter', tr('Hiến tế', 'Tribute'), scaleMs(560, 90)); await sleep(scaleMs(480, 35)); break;
      case 'DIVINE_SUMMON':
        if (step.cardId) onAutoInspect?.(step.cardId); await playDivineSummonFx(step.cardId, { audioSettings: getAudioSettings?.(), reducedMotion: fast, allowSkip: true }); pulseClass(locate(step.cardUid, step), 'anim-summon', scaleMs(580, 110)); break;
      case 'EXODIA_WIN': if (onExodiaWin) await onExodiaWin({ player: step.player, audioSettings: getAudioSettings?.(), reducedMotion: fast }); break;
      case 'BOSS_CUTIN': {
        const def = getCardDef(step.cardId), el = locate(step.cardUid, step); if (step.cardId) onAutoInspect?.(step.cardId);
        pulseClass(el, 'anim-summon', scaleMs(720, 130)); if (!fast) spawnSummonZoomVfx(field, el, def, { seatLabel: step.seat }, scaleMs(760, 120));
        if (def) await showOverlay(ui.cutinOverlay, buildBossCutinHtml(def, step.method), scaleMs(1180, 150)); break;
      }
      case 'SUMMON': {
        const def = getCardDef(step.cardId), el = locate(step.cardUid, step); if (step.cardId) onAutoInspect?.(step.cardId);
        pulseClass(el, 'anim-summon', scaleMs(680, 110)); if (!fast) spawnSummonZoomVfx(field, el, def, { seatLabel: step.seat }, scaleMs(720, 110)); await sleep(scaleMs(620, 35)); break;
      }
      case 'SET_CARD': {
        const el = locate(step.cardUid, step), dur = scaleMs(520, 50); pulseClass(el, 'anim-set-slam', dur);
        if (!fast) spawnSetCardGlideVfx(field, el, { isMonster: step.zone === 'monsters', isAlly: isFriendlySeat(step.player, viewer, is2v2) }, dur); await sleep(Math.round(dur * 0.92)); break;
      }
      case 'ACTIVATE_CARD': {
        const def = getCardDef(step.cardId); if (step.cardId) onAutoInspect?.(step.cardId); pulseClass(locate(step.cardUid, step), 'anim-phase-pulse', scaleMs(700, 100));
        if (!fast && def && ui.cutinOverlay) await showOverlay(ui.cutinOverlay, buildActivateCinemaHtml(def, step.explicitKind, step.seat), scaleMs(1150, 130)); else await sleep(scaleMs(460, 35)); break;
      }
      case 'FLIP':
        if (step.cardId) onAutoInspect?.(step.cardId); pulseClass(locate(step.cardUid, step), 'anim-flip', scaleMs(580, 100));
        if (!fast) spawnDongSonSummonRing(field, locate(step.cardUid, step), scaleMs(600, 100)); await sleep(scaleMs(460, 35)); break;
      case 'CHAIN_LINK':
        if (step.cardId) onAutoInspect?.(step.cardId); pulseClass(findCardEl(ui, step.cardUid), 'anim-phase-pulse', scaleMs(560, 90)); await sleep(scaleMs(400, 30)); break;
      case 'DICE': {
        const who = step.seat || (step.player === viewer ? tr('Bạn', 'You') : tr('Đối thủ', 'Opponent'));
        await rollDice({ cardId: step.cardId, rollerLabel: who, interactive: false, result: step.roll, perPip: step.perPip, sign: step.sign, rollDurationMs: scaleMs(DICE_ROLL_MS, 220), holdDurationMs: scaleMs(DICE_HOLD_MS, 260), reducedMotion: fast, audioSettings: getAudioSettings?.() });
        break;
      }
      case 'STAT_MOD': if (sync) sync.onStatApply(step, fast); else spawnStatFloatOnCard(findCardEl(ui, step.cardUid), step.atk, step.def, fast); break;
      case 'ATTACK_NEGATED': {
        const atkEl = locate(step.attackerUid, null);
        if (!fast) spawnSlotVfx(field, atkEl, 'activate-trap', tr('Vô hiệu đòn đánh!', 'Attack Negated!'), scaleMs(640, 100));
        await showOverlay(ui.phaseBannerOverlay, buildRibbonHtml(tr('VÔ HIỆU ĐÒN TẤN CÔNG!', 'ATTACK NEGATED!'), step.seat ? `${step.seat}` : '', step.isAlly ? 'ribbon-team-ally' : 'ribbon-team-opp'), scaleMs(720, 110)); break;
      }
      case 'COIN': await flipCoinOverlay({ cardId: step.cardId, rollerLabel: step.seat || (step.player === viewer ? tr('Bạn', 'You') : tr('Đối thủ', 'Opponent')), call: step.call, result: step.result, won: step.won, flipDurationMs: scaleMs(COIN_FLIP_MS, 200), holdDurationMs: scaleMs(COIN_HOLD_MS, 240), reducedMotion: fast, audioSettings: getAudioSettings?.() }); break;
      case 'ATTACK_TELEGRAPH': {
        const atkEl = locate(step.attackerUid, step.attackerLoc), tgtEl = step.direct ? (typeof step.targetPlayer === 'number' ? ui.playerCards?.[step.targetPlayer] : null) : locate(step.targetUid, step.targetLoc);
        pulseClass(atkEl, 'anim-phase-pulse', scaleMs(500, 80)); pulseClass(tgtEl, 'anim-phase-pulse', scaleMs(500, 80));
        const dur = scaleMs(620, 80); if (!fast) spawnAncientSwordVfx(field, atkEl, tgtEl, { isDirect: step.direct, attackerIsSelf: isFriendlySeat(step.player, viewer, is2v2) }, dur);
        await sleep(Math.round(dur * 0.82)); break;
      }
      case 'ATTACK_IMPACT': {
        const atkEl = locate(step.attackerUid, step.attackerLoc), tgtEl = step.targetUid === null ? (typeof step.targetPlayer === 'number' ? ui.playerCards?.[step.targetPlayer] : null) : locate(step.targetUid, step.targetLoc);
        const hasDestroy = nextStep?.kind === 'DESTROY'; pulseClass(atkEl, 'anim-attack', scaleMs(460, 90));
        if (!hasDestroy) pulseClass(tgtEl || mat || field, 'anim-destroy', scaleMs(440, 90));
        if (!fast) { pulseClass(mat, 'anim-board-shake', 300); spawnSlotVfx(field, tgtEl, 'slash', step.outcome === 'DIRECT_HIT' ? tr('Đánh trực tiếp!', 'Direct Hit!') : '', scaleMs(480, 90)); }
        await sleep(scaleMs(hasDestroy ? 180 : 460, 35)); break;
      }
      case 'LP': {
        const cardEl = ui.playerCards?.[step.player], cntMs = scaleMs(780, 120);
        pulseClass(cardEl, step.delta > 0 ? 'anim-lp-heal' : 'anim-lp-damage', scaleMs(860, 150));
        animateLpCounter(cardEl, step.before, step.after, step.delta, fast, cntMs);
        spawnCenterLpBurst(field, { delta: step.delta, before: step.before, after: step.after, isSelf: step.isAlly, targetLabel: step.seat, reason: step.reason, fast, durationMs: scaleMs(1220, 260) });
        await sleep(scaleMs(840, 50)); break;
      }
      case 'ELIMINATED':
        pulseClass(ui.playerCards?.[step.player], 'anim-lp-damage', scaleMs(900, 140));
        await showOverlay(ui.phaseBannerOverlay, buildRibbonHtml(`${step.seat || tr('Kỳ thủ', 'Player')} ${tr('BỊ LOẠI!', 'ELIMINATED!')}`, tr('Toàn bộ lá bài rời khỏi trận', 'All cards removed from duel'), step.isAlly ? 'ribbon-team-opp' : 'ribbon-team-ally'), scaleMs(1100, 140)); break;
      case 'GAME_OVER': await showOverlay(ui.resultOverlay, buildEndDuelOverlayHtml({ winner: step.winner, isWin: step.isWin, reason: step.reason }), scaleMs(1900, 220)); break;
      default: break;
    }
  }

  function abortCurrent() {
    runGen += 1;
    if (cancelSleep) cancelSleep();
    activeSync?.restoreAll(); activeSync = null;
    stopActiveDivineFx(); stopActiveExodiaFx(); stopAllChanceUi();
    const ui = getUi?.(), field = ui?.fieldEl || ui?.selfMonsters?.closest?.('.duel-field');
    hideOverlays(ui); clearFieldVfx(field); clearCinemaVfx(field);
    busy = false; onLockChange(false);
  }

  return {
    isBusy: () => busy, whenIdle: () => queue, skip: abortCurrent, clear: abortCurrent,
    enqueue(events, viewer = 0) {
      const steps = classifyAnimationSteps(events, viewer, { is2v2 });
      if (steps.length === 0) return Promise.resolve();
      const myGen = runGen, fastNow = isReduced(getReduceMotion()), initUi = getUi?.();
      const sync = !fastNow && initUi ? primePreAnimationVisuals(initUi, steps, viewer, is2v2) : null;
      queue = queue.then(async () => {
        if (myGen !== runGen) { sync?.restoreAll(); return; }
        activeSync = sync;
        const ui = getUi?.(); if (ui) ui._viewer = viewer;
        const fast = isReduced(getReduceMotion()), rawSpd = Number(getSpeed?.());
        const speed = ANIM_SPEEDS.includes(rawSpd) ? rawSpd : 1;
        const scaleMs = (n, f) => (fast ? f : Math.max(45, Math.round(n / speed)));
        const field = ui?.fieldEl || ui?.selfMonsters?.closest?.('.duel-field') || null, ghosts = new Map();
        if (!fast && field && ui) {
          for (const s of steps) if (s.kind === 'DESTROY' || s.kind === 'BANISH') {
            const node = createDestroyStandIn(field, findSlotEl(ui, s.player, s.team, s.zone, s.slot, viewer, is2v2), s.cardId ? getCardDef(s.cardId) : null);
            if (node) ghosts.set(ghostKey(s), node);
          }
        }
        busy = true; onLockChange(true);
        try {
          for (let i = 0; i < steps.length; i++) {
            if (myGen !== runGen) break;
            if (steps[i].kind === 'DESTROY' || steps[i].kind === 'BANISH') {
              while (i < steps.length && (steps[i].kind === 'DESTROY' || steps[i].kind === 'BANISH')) {
                const s = steps[i], k = ghostKey(s), g = ghosts.get(k) || null; ghosts.delete(k);
                const slotEl = findSlotEl(ui, s.player, s.team, s.zone, s.slot, viewer, is2v2);
                const gyEl = getGraveEl(ui, s.owner ?? s.player, viewer, is2v2);
                if (!fast && field && ui) {
                  triggerDestroyGhost(field, slotEl, s.cardId ? getCardDef(s.cardId) : null, g, scaleMs(520, 75));
                  spawnShatterToGraveVfx(field, slotEl, gyEl, scaleMs(560, 75), s.kind === 'BANISH');
                } else g?.remove?.();
                i += 1;
              }
              i -= 1; await sleep(scaleMs(500, 25));
            } else if (steps[i].kind === 'TOKEN_SUMMON') {
              let cnt = 0;
              while (i < steps.length && steps[i].kind === 'TOKEN_SUMMON') {
                const ts = steps[i], el = findCardEl(ui, ts.cardUid) || findSlotEl(ui, ts.player, ts.team, ts.zone, ts.slot, viewer, is2v2);
                setTimeout(() => { pulseClass(el, 'anim-summon', scaleMs(420, 75)); if (!fast && field) spawnDongSonSummonRing(field, el, scaleMs(400, 65)); }, fast ? 0 : cnt * 50);
                cnt += 1; i += 1;
              }
              i -= 1; await sleep(scaleMs(320 + Math.min(cnt, 4) * 45, 45));
            } else if (steps[i].kind === 'STAT_MOD') {
              while (i < steps.length && steps[i].kind === 'STAT_MOD') { await runStep(steps[i], ui, fast, steps[i + 1] || null, ghosts, scaleMs, sync); i += 1; }
              i -= 1; await sleep(scaleMs(620, 45));
            } else await runStep(steps[i], ui, fast, steps[i + 1] || null, ghosts, scaleMs, sync);
          }
        } finally { sync?.restoreAll(); if (activeSync === sync) activeSync = null; ghosts.forEach((n) => n?.remove?.()); if (myGen === runGen) { busy = false; onLockChange(false); } }
      }).catch(() => { sync?.restoreAll(); if (myGen === runGen) { busy = false; onLockChange(false); } });
      return queue;
    }
  };
}
