// Logic Triệu hồi Dung hợp (Extra Deck) và Triệu hồi Nghi lễ (Ritual) qua state.pending

import { getCardDef } from '../data/cards.js';
import { banishCard, checkVictoryByLP, findFieldCard, sendMonsterToGrave } from './state.js';
import { triggerCoffinSellers } from './board_hooks.js';
import { canSummonMiracleFusion, getValidMiracleMaterials } from './card_mechanics.js';
import { matchesFusionMaterial } from './hac_long_rules.js';

function getAvailableMonsterSources(player, excludeUid = null) {
  const sources = [];
  for (const c of player.hand) {
    if (c.uid === excludeUid) continue;
    const def = getCardDef(c.id);
    if (def?.kind === 'monster') sources.push({ uid: c.uid, id: c.id, zone: 'hand', level: def.level || 0 });
  }
  for (const m of player.monsters) {
    if (!m || m.uid === excludeUid) continue;
    const def = getCardDef(m.id);
    if (def?.kind === 'monster') sources.push({ uid: m.uid, id: m.id, zone: 'monsters', level: def.level || 0 });
  }
  return sources;
}

export function canSummonSpecificFusion(player, fusionDef) {
  const mats = fusionDef?.materials || [];
  if (mats.length === 0) return false;
  const sources = getAvailableMonsterSources(player);
  const hasEmptySlot = player.monsters.some((m) => m === null);

  // Kiểm tra tồn tại phép gán duy nhất cho từng nguyên liệu và đảm bảo có ô trống sau khi gửi vào Mộ
  const used = new Set();
  function backtrack(idx, freedFieldSlot) {
    if (idx === mats.length) return hasEmptySlot || freedFieldSlot;
    for (const s of sources) {
      if (used.has(s.uid) || !matchesFusionMaterial(getCardDef(s.id), mats[idx])) continue;
      used.add(s.uid);
      if (backtrack(idx + 1, freedFieldSlot || s.zone === 'monsters')) return true;
      used.delete(s.uid);
    }
    return false;
  }
  return backtrack(0, false);
}

export function getSummonableFusions(state, playerIndex) {
  const player = state.players[playerIndex];
  return player.extra.filter((c) => canSummonSpecificFusion(player, getCardDef(c.id)));
}

export function canPerformFusion(state, playerIndex) {
  return getSummonableFusions(state, playerIndex).length > 0;
}

export function getSummonableMiracleFusions(state, playerIndex, archetype) {
  const pl = state.players[playerIndex];
  return pl.extra.filter((c) => {
    const d = getCardDef(c.id);
    return d && (!archetype || d.archetype === archetype) && canSummonMiracleFusion(pl.monsters, pl.grave, d);
  });
}

export function canPerformMiracleFusion(state, playerIndex, archetype) {
  return getSummonableMiracleFusions(state, playerIndex, archetype).length > 0;
}

export function startMiracleFusionPending(state, playerIndex, archetype, events) {
  const fusions = getSummonableMiracleFusions(state, playerIndex, archetype);
  if (fusions.length === 0) return;
  state.pending = { type: 'SELECT_FUSION_MONSTER', player: playerIndex, miracleMode: true, candidates: fusions.map((c) => ({ uid: c.uid, id: c.id })) };
  events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
}

function canReachRitualLevel(sources, startIdx, currentSum, minLevel, requiredLevel, needFieldSlot, usedField) {
  if (currentSum >= requiredLevel) {
    return (currentSum - minLevel < requiredLevel) && (!needFieldSlot || usedField);
  }
  if (startIdx >= sources.length) return false;
  const item = sources[startIdx];
  if (canReachRitualLevel(sources, startIdx + 1, currentSum + item.level, Math.min(minLevel, item.level), requiredLevel, needFieldSlot, usedField || item.zone === 'monsters')) {
    return true;
  }
  return canReachRitualLevel(sources, startIdx + 1, currentSum, minLevel, requiredLevel, needFieldSlot, usedField);
}

export function canPerformRitual(state, playerIndex, ritualMonsterIdOrList) {
  if (Array.isArray(ritualMonsterIdOrList)) return ritualMonsterIdOrList.some((id) => canPerformRitual(state, playerIndex, id));
  const player = state.players[playerIndex];
  const ritualCard = player.hand.find((c) => c.id === ritualMonsterIdOrList);
  if (!ritualCard) return false;
  const def = getCardDef(ritualMonsterIdOrList);
  if (!def || !Number.isFinite(def.level)) return false;
  const sources = getAvailableMonsterSources(player, ritualCard.uid);
  const needFieldSlot = !player.monsters.some((m) => m === null);
  return canReachRitualLevel(sources, 0, 0, Infinity, def.level, needFieldSlot, false);
}

export function getValidFusionMaterialUids(state, pending) {
  const player = state.players[pending.player];
  const def = getCardDef(pending.fusionId);
  const mats = def?.materials || [];
  const nextMatId = mats[pending.selectedUids.length];
  if (!nextMatId) return [];

  const chosen = new Set(pending.selectedUids);
  const sources = getAvailableMonsterSources(player).filter((s) => !chosen.has(s.uid));
  const hasEmptySlot = player.monsters.some((m) => m === null);
  const alreadyUsedField = pending.selectedUids.some((u) => player.monsters.some((m) => m && m.uid === u));

  const valid = [];
  for (const cand of sources) {
    if (!matchesFusionMaterial(getCardDef(cand.id), nextMatId)) continue;
    const remSources = sources.filter((s) => s.uid !== cand.uid);
    const used = new Set();
    const checkRest = (idx, freed) => {
      if (idx === mats.length) return hasEmptySlot || freed;
      for (const s of remSources) {
        if (used.has(s.uid) || !matchesFusionMaterial(getCardDef(s.id), mats[idx])) continue;
        used.add(s.uid);
        if (checkRest(idx + 1, freed || s.zone === 'monsters')) return true;
        used.delete(s.uid);
      }
      return false;
    };
    if (checkRest(pending.selectedUids.length + 1, alreadyUsedField || cand.zone === 'monsters')) {
      valid.push({ uid: cand.uid, id: cand.id, zone: cand.zone });
    }
  }
  return valid;
}

export function getValidRitualTributeCandidates(state, pending) {
  const player = state.players[pending.player];
  const chosen = new Set(pending.selectedUids);
  const sources = getAvailableMonsterSources(player, pending.monsterUid).filter((s) => !chosen.has(s.uid));
  const needFieldSlot = !player.monsters.some((m) => m === null);
  const alreadyUsedField = pending.selectedUids.some((u) => player.monsters.some((m) => m && m.uid === u));
  const curMin = Number.isFinite(pending.minSelectedLevel) ? pending.minSelectedLevel : Infinity;

  const valid = [];
  for (const cand of sources) {
    const rest = sources.filter((s) => s.uid !== cand.uid);
    const nextSum = pending.currentLevel + cand.level;
    const nextMin = Math.min(curMin, cand.level);
    const nextUsedField = alreadyUsedField || cand.zone === 'monsters';
    if (canReachRitualLevel(rest, 0, nextSum, nextMin, pending.requiredLevel, needFieldSlot, nextUsedField)) {
      valid.push({ uid: cand.uid, id: cand.id, zone: cand.zone, level: cand.level });
    }
  }
  return valid;
}

export function startFusionSummonPending(state, playerIndex, events) {
  const fusions = getSummonableFusions(state, playerIndex);
  if (fusions.length === 0) return;
  const candidates = fusions.map((c) => ({ uid: c.uid, id: c.id }));
  state.pending = { type: 'SELECT_FUSION_MONSTER', player: playerIndex, candidates };
  events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
}

export function startRitualSummonPending(state, playerIndex, ritualMonsterIdOrList, events) {
  const ids = Array.isArray(ritualMonsterIdOrList) ? ritualMonsterIdOrList : [ritualMonsterIdOrList];
  const player = state.players[playerIndex];
  const summonable = [];
  for (const id of ids) {
    const rc = player.hand.find((c) => c.id === id);
    if (rc && canPerformRitual(state, playerIndex, id)) summonable.push({ uid: rc.uid, id: rc.id, level: getCardDef(id)?.level || 0 });
  }
  if (summonable.length === 0) return;
  if (summonable.length > 1) {
    state.pending = { type: 'SELECT_RITUAL_MONSTER', player: playerIndex, candidates: summonable };
    events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
    return;
  }
  const pick = summonable[0];
  const pending = { type: 'SELECT_RITUAL_TRIBUTE', player: playerIndex, monsterUid: pick.uid, monsterId: pick.id, requiredLevel: pick.level, currentLevel: 0, minSelectedLevel: null, selectedUids: [] };
  pending.candidates = getValidRitualTributeCandidates(state, pending);
  state.pending = pending;
  events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
}

export function getSpecialSummonPendingActions(state, playerIndex) {
  const p = state.pending;
  if (!p || p.player !== playerIndex) return [];
  if (p.type === 'SELECT_FUSION_MONSTER') return (p.candidates || []).map((c) => ({ type: 'SELECT_FUSION_MONSTER', player: playerIndex, fusionUid: c.uid }));
  if (p.type === 'SELECT_FUSION_MATERIAL') return (p.candidates || []).map((c) => ({ type: 'SELECT_FUSION_MATERIAL', player: playerIndex, materialUid: c.uid }));
  if (p.type === 'SELECT_RITUAL_MONSTER') return (p.candidates || []).map((c) => ({ type: 'SELECT_RITUAL_MONSTER', player: playerIndex, monsterUid: c.uid }));
  if (p.type === 'SELECT_RITUAL_TRIBUTE') return (p.candidates || []).map((c) => ({ type: 'SELECT_RITUAL_TRIBUTE', player: playerIndex, tributeUid: c.uid }));
  return [];
}

function sendMaterialToGrave(state, playerIndex, uid, reason, events) {
  const player = state.players[playerIndex];
  const hIdx = player.hand.findIndex((c) => c.uid === uid);
  if (hIdx !== -1) {
    const [card] = player.hand.splice(hIdx, 1);
    card.usedAsFusionMaterial = (reason === 'FUSION_MATERIAL');
    player.grave.push(card);
    events.push({ type: 'CARD_SENT_TO_GRAVE', player: playerIndex, owner: card.owner, zone: 'hand', cardUid: card.uid, cardId: card.id, reason });
    if (getCardDef(card.id)?.kind === 'monster') triggerCoffinSellers(state, card.owner, events, checkVictoryByLP);
    return;
  }
  const loc = findFieldCard(state, uid);
  if (loc && loc.zone === 'monsters') {
    sendMonsterToGrave(state, loc.playerIndex, loc.slot, events, reason);
  }
}

function placeSpecialMonster(state, playerIndex, card, method, from, events) {
  const player = state.players[playerIndex];
  const slot = player.monsters.findIndex((m) => m === null);
  if (slot === -1) throw new Error('Không còn ô quái chính trống để triệu hồi.');
  Object.assign(card, {
    faceUp: true, position: 'ATK', summonTurn: state.turn, properlySummoned: true,
    setTurn: null, attacked: false, positionChangedTurn: null, equips: [], modifiers: []
  });
  player.monsters[slot] = card;
  events.push({ type: 'MONSTER_SUMMONED', player: playerIndex, slot, cardUid: card.uid, cardId: card.id, method, from, position: 'ATK' });
  state.pendingSpecialSummon = { player: playerIndex, cardUid: card.uid, cardId: card.id, method };
}

export function handleSpecialSummonPending(state, action, events) {
  const p = state.pending;
  const pl = state.players[action.player];

  if (action.type === 'SELECT_RITUAL_MONSTER') {
    const chosen = (p.candidates || []).find((c) => c.uid === action.monsterUid);
    const pending = { type: 'SELECT_RITUAL_TRIBUTE', player: action.player, monsterUid: chosen.uid, monsterId: chosen.id, requiredLevel: chosen.level, currentLevel: 0, minSelectedLevel: null, selectedUids: [] };
    pending.candidates = getValidRitualTributeCandidates(state, pending);
    state.pending = pending;
    events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
    return;
  }

  if (action.type === 'SELECT_FUSION_MONSTER') {
    const card = pl.extra.find((c) => c.uid === action.fusionUid);
    const nextPending = {
      type: 'SELECT_FUSION_MATERIAL', player: action.player, fusionUid: card.uid, fusionId: card.id,
      miracleMode: Boolean(p.miracleMode), materialsNeeded: (getCardDef(card.id).materials || []).slice(), selectedUids: []
    };
    nextPending.candidates = nextPending.miracleMode
      ? getValidMiracleMaterials(pl.monsters, pl.grave, getCardDef(card.id), [])
      : getValidFusionMaterialUids(state, nextPending);
    state.pending = nextPending;
    events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
    return;
  }

  if (action.type === 'SELECT_FUSION_MATERIAL') {
    const selectedUids = [...p.selectedUids, action.materialUid];
    if (selectedUids.length < p.materialsNeeded.length) {
      const nextPending = { ...p, selectedUids };
      nextPending.candidates = p.miracleMode
        ? getValidMiracleMaterials(pl.monsters, pl.grave, getCardDef(p.fusionId), selectedUids)
        : getValidFusionMaterialUids(state, nextPending);
      state.pending = nextPending;
      events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
      return;
    }
    state.pending = null;
    for (const uid of selectedUids) {
      if (p.miracleMode) banishCard(state, uid, events, 'FUSION_MATERIAL');
      else sendMaterialToGrave(state, action.player, uid, 'FUSION_MATERIAL', events);
    }
    const eIdx = pl.extra.findIndex((c) => c.uid === p.fusionUid);
    const [fusionCard] = pl.extra.splice(eIdx, 1);
    placeSpecialMonster(state, action.player, fusionCard, 'FUSION', 'extra', events);
    return;
  }

  if (action.type === 'SELECT_RITUAL_TRIBUTE') {
    const chosen = (p.candidates || []).find((c) => c.uid === action.tributeUid);
    const selectedUids = [...p.selectedUids, action.tributeUid];
    const currentLevel = p.currentLevel + (chosen?.level || 0);
    const prevMin = Number.isFinite(p.minSelectedLevel) ? p.minSelectedLevel : Infinity;
    const minSelectedLevel = Math.min(prevMin, chosen?.level || Infinity);
    if (currentLevel < p.requiredLevel) {
      const nextPending = { ...p, selectedUids, currentLevel, minSelectedLevel };
      nextPending.candidates = getValidRitualTributeCandidates(state, nextPending);
      state.pending = nextPending;
      events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
      return;
    }
    state.pending = null;
    for (const uid of selectedUids) sendMaterialToGrave(state, action.player, uid, 'TRIBUTE', events);
    const hIdx = pl.hand.findIndex((c) => c.uid === p.monsterUid);
    const [ritualCard] = pl.hand.splice(hIdx, 1);
    placeSpecialMonster(state, action.player, ritualCard, 'RITUAL', 'hand', events);
  }
}
