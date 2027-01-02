// Cơ chế đặc biệt Battle City: Contact Fusion (không cần Phép), Sổ Sinh Tử D-E-A-T-H & Triệu hồi Đặc biệt từ tay (Valkyrion, Lava Golem, Dark Necrofear)

import { getCardDef } from '../data/cards.js';
import { shuffleArray } from './rng.js';
import { banishCard, checkVictoryByLP, findMonsterSlot, sendMonsterToGrave } from './state.js';
import { DESTINY_SEQ, isTrapLocked, triggerCoffinSellers } from './board_hooks.js';
import { matchesNormalizedFilter } from './effect_schema.js';

export function advanceDestinyBoardOnEndPhase(state, endingTurnPlayer, events) {
  if (state.winner !== null || isTrapLocked(state)) return;
  const owner = 1 - endingTurnPlayer;
  const pl = state.players[owner];
  if (!pl) return;
  const faceUpIds = new Set(pl.spells.filter((s) => s && s.faceUp).map((s) => s.id));
  if (!faceUpIds.has('so_sinh_tu_d')) return;

  const nextId = DESTINY_SEQ.slice(1).find((id) => !faceUpIds.has(id));
  if (!nextId) {
    state.winner = owner;
    state.winReason = 'DESTINY_BOARD';
    events.push({ type: 'GAME_OVER', winner: owner, reason: 'DESTINY_BOARD' });
    return;
  }

  const slot = pl.spells.findIndex((s) => s === null);
  if (slot === -1) return;

  let card = null;
  let from = null;
  const hIdx = pl.hand.findIndex((c) => c.id === nextId);
  if (hIdx !== -1) {
    [card] = pl.hand.splice(hIdx, 1);
    from = 'hand';
  } else {
    const dIdx = pl.deck.findIndex((c) => c.id === nextId);
    if (dIdx !== -1) {
      [card] = pl.deck.splice(dIdx, 1);
      const sh = shuffleArray(pl.deck, state.rngState);
      pl.deck = sh.items;
      state.rngState = sh.rngState;
      from = 'deck';
    }
  }
  if (!card) return;

  card.faceUp = true;
  card.setTurn = null;
  pl.spells[slot] = card;
  events.push({ type: 'DESTINY_LETTER_PLACED', player: owner, cardUid: card.uid, cardId: card.id, slot, from });
  events.push({ type: 'CARD_ACTIVATED', player: owner, cardUid: card.uid, cardId: card.id, zone: 'spells', slot });

  const nowUp = new Set(pl.spells.filter((s) => s && s.faceUp).map((s) => s.id));
  if (DESTINY_SEQ.every((id) => nowUp.has(id))) {
    state.winner = owner;
    state.winReason = 'DESTINY_BOARD';
    events.push({ type: 'GAME_OVER', winner: owner, reason: 'DESTINY_BOARD' });
  }
}

function findFieldMaterialsForContact(player, materials) {
  const used = new Set();
  const matched = [];
  for (const matId of materials || []) {
    const m = player.monsters.find((x) => x && x.faceUp && x.id === matId && !used.has(x.uid));
    if (!m) return null;
    used.add(m.uid);
    matched.push(m.uid);
  }
  return matched;
}

export function getContactFusionLegalActions(state, playerIndex) {
  const pl = state.players[playerIndex];
  const actions = [];
  for (const extraCard of pl.extra) {
    const def = getCardDef(extraCard.id);
    if (!def?.contactFusion || !Array.isArray(def.materials) || def.materials.length === 0) continue;
    if (findFieldMaterialsForContact(pl, def.materials)) {
      actions.push({ type: 'CONTACT_FUSION', player: playerIndex, fusionUid: extraCard.uid });
    }
  }
  return actions;
}

export function handleContactFusion(state, action, events) {
  const pl = state.players[action.player];
  const eIdx = pl.extra.findIndex((c) => c.uid === action.fusionUid);
  if (eIdx === -1) throw new Error('Không tìm thấy quái Dung hợp liên kết trong Extra Deck.');
  const def = getCardDef(pl.extra[eIdx].id);
  const matUids = findFieldMaterialsForContact(pl, def.materials);
  if (!matUids) throw new Error('Thiếu nguyên liệu ngửa trên sân cho Dung hợp liên kết.');

  for (const uid of matUids) banishCard(state, uid, events, 'CONTACT_FUSION');
  const [fusionCard] = pl.extra.splice(eIdx, 1);
  const slot = pl.monsters.findIndex((m) => m === null);
  if (slot === -1) throw new Error('Không còn ô quái trống trên sân.');
  Object.assign(fusionCard, {
    faceUp: true, position: 'ATK', summonTurn: state.turn, setTurn: null, properlySummoned: true,
    attacked: false, cannotAttackThisTurn: false, positionChangedTurn: null, equips: [], modifiers: []
  });
  pl.monsters[slot] = fusionCard;
  events.push({ type: 'MONSTER_SUMMONED', player: action.player, slot, cardUid: fusionCard.uid, cardId: fusionCard.id, method: 'FUSION', from: 'extra', position: 'ATK' });
  return fusionCard;
}

function findHandOrFieldTributes(player, reqIds, excludeUid) {
  const hasEmpty = player.monsters.some((m) => m === null);
  const pool = [];
  // Ưu tiên sân trước nếu sân đang đầy
  for (const m of player.monsters) if (m && m.uid !== excludeUid) pool.push({ uid: m.uid, id: m.id, zone: 'monsters' });
  for (const h of player.hand) if (h && h.uid !== excludeUid) pool.push({ uid: h.uid, id: h.id, zone: 'hand' });
  const used = new Set();
  const chosen = [];
  for (const needId of reqIds) {
    const hit = pool.find((x) => x.id === needId && !used.has(x.uid));
    if (!hit) return null;
    used.add(hit.uid);
    chosen.push(hit);
  }
  if (!hasEmpty && !chosen.some((x) => x.zone === 'monsters')) return null;
  return chosen;
}

function findGraveBanishCandidates(player, spec) {
  return player.grave.filter((c) => {
    const d = getCardDef(c.id);
    if (!d) return false;
    if (spec.kind && d.kind !== spec.kind) return false;
    if (spec.archetype && d.archetype !== spec.archetype) return false;
    return true;
  });
}

export function getSpecialHandSummonActions(state, playerIndex) {
  const pl = state.players[playerIndex];
  const opp = state.players[1 - playerIndex];
  const actions = [];
  const hasEmptySelf = pl.monsters.some((m) => m === null);

  for (const card of pl.hand) {
    const def = getCardDef(card.id);
    if (!def?.specialSummonOnly) continue;
    if (Array.isArray(def.summonTributesHandOrField) && def.summonTributesHandOrField.length > 0) {
      if (findHandOrFieldTributes(pl, def.summonTributesHandOrField, card.uid)) {
        actions.push({ type: 'SPECIAL_SUMMON_HAND', player: playerIndex, cardUid: card.uid });
      }
    } else if (def.summonBanishGrave && hasEmptySelf) {
      if (findGraveBanishCandidates(pl, def.summonBanishGrave).length >= (def.summonBanishGrave.count || 1)) {
        actions.push({ type: 'SPECIAL_SUMMON_HAND', player: playerIndex, cardUid: card.uid });
      }
    } else if (def.summonTributeFilter) {
      const optKey = `${playerIndex}:${def.id}:specialHand`;
      if (def.summonOncePerTurn && (state.usedEffectsThisTurn || []).includes(optKey)) continue;
      if (pl.monsters.some((m) => m && !m.cannotTributeForSummon && matchesNormalizedFilter(getCardDef(m.id), def.summonTributeFilter))) {
        actions.push({ type: 'SPECIAL_SUMMON_HAND', player: playerIndex, cardUid: card.uid });
      }
    } else if (Number.isFinite(def.summonTributeOpp) && def.summonTributeOpp > 0) {
      if (!pl.normalSummonUsed && opp.monsters.filter(Boolean).length >= def.summonTributeOpp) {
        actions.push({ type: 'SPECIAL_SUMMON_HAND', player: playerIndex, cardUid: card.uid });
      }
    }
  }
  return actions;
}

export function getSelectOppTributeActions(state, playerIndex) {
  const p = state.pending;
  if (!p || p.type !== 'SELECT_OPP_TRIBUTE' || p.player !== playerIndex) return [];
  const opp = state.players[1 - playerIndex];
  const chosen = new Set(p.selectedUids || []);
  const list = opp.monsters
    .filter((m) => m && !chosen.has(m.uid))
    .map((m) => ({ type: 'SELECT_OPP_TRIBUTE', player: playerIndex, targetUid: m.uid }));
  return [...list, { type: 'CANCEL_PENDING', player: playerIndex }];
}

export function handleSpecialHandSummon(state, action, events) {
  const pl = state.players[action.player];
  const hIdx = pl.hand.findIndex((c) => c.uid === action.cardUid);
  if (hIdx === -1) throw new Error('Không tìm thấy lá bài trên tay.');
  const card = pl.hand[hIdx];
  const def = getCardDef(card.id);

  if (def.summonTributeFilter) {
    state.pending = {
      type: 'SELECT_TRIBUTE', player: action.player, cardUid: card.uid, mode: 'SPECIAL_HAND',
      required: 1, tributeFilter: def.summonTributeFilter, selectedUids: []
    };
    events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
    return null;
  }

  if (Number.isFinite(def.summonTributeOpp) && def.summonTributeOpp > 0) {
    state.pending = {
      type: 'SELECT_OPP_TRIBUTE', player: action.player, cardUid: card.uid,
      required: def.summonTributeOpp, selectedUids: []
    };
    events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
    return null;
  }

  if (Array.isArray(def.summonTributesHandOrField)) {
    const mats = findHandOrFieldTributes(pl, def.summonTributesHandOrField, card.uid);
    if (!mats) throw new Error('Thiếu nguyên liệu hiến tế trên tay hoặc sân.');
    for (const m of mats) {
      if (m.zone === 'monsters') {
        const sl = findMonsterSlot(pl, m.uid);
        if (sl !== -1) sendMonsterToGrave(state, action.player, sl, events, 'TRIBUTE');
      } else {
        const hi = pl.hand.findIndex((x) => x.uid === m.uid);
        if (hi !== -1) {
          const [mc] = pl.hand.splice(hi, 1);
          pl.grave.push(mc);
          events.push({ type: 'CARD_SENT_TO_GRAVE', player: action.player, owner: mc.owner, zone: 'hand', cardUid: mc.uid, cardId: mc.id, reason: 'TRIBUTE' });
          if (getCardDef(mc.id)?.kind === 'monster') triggerCoffinSellers(state, mc.owner, events, checkVictoryByLP);
        }
      }
    }
  } else if (def.summonBanishGrave) {
    const cands = findGraveBanishCandidates(pl, def.summonBanishGrave);
    const need = def.summonBanishGrave.count || 3;
    if (cands.length < need) throw new Error('Không đủ quái trong Mộ để trục xuất.');
    for (let i = 0; i < need; i++) banishCard(state, cands[i].uid, events, 'SUMMON_COST');
  }

  const curIdx = pl.hand.findIndex((c) => c.uid === action.cardUid);
  const [summoned] = pl.hand.splice(curIdx, 1);
  const slot = pl.monsters.findIndex((m) => m === null);
  Object.assign(summoned, {
    faceUp: true, position: 'ATK', summonTurn: state.turn, setTurn: null, properlySummoned: true,
    attacked: false, cannotAttackThisTurn: false, positionChangedTurn: null, equips: [], modifiers: []
  });
  pl.monsters[slot] = summoned;
  events.push({ type: 'MONSTER_SUMMONED', player: action.player, slot, cardUid: summoned.uid, cardId: summoned.id, method: 'SPECIAL', from: 'hand', position: 'ATK' });
  return { card: summoned, controller: action.player };
}

export function handleSelectOppTribute(state, action, events) {
  const p = state.pending;
  const selectedUids = [...p.selectedUids, action.targetUid];
  if (selectedUids.length < p.required) {
    state.pending = { ...p, selectedUids };
    events.push({ type: 'PENDING_SET', pending: { ...state.pending } });
    return null;
  }

  const actorIdx = p.player;
  const oppIdx = 1 - actorIdx;
  const actor = state.players[actorIdx];
  const opp = state.players[oppIdx];
  for (const uid of selectedUids) {
    const sl = findMonsterSlot(opp, uid);
    if (sl === -1) throw new Error('Không tìm thấy quái đối thủ để hiến tế.');
    sendMonsterToGrave(state, oppIdx, sl, events, 'TRIBUTE');
  }

  const hIdx = actor.hand.findIndex((c) => c.uid === p.cardUid);
  const [card] = actor.hand.splice(hIdx, 1);
  actor.normalSummonUsed = true;
  state.pending = null;
  events.push({ type: 'PENDING_CLEARED', reason: 'SELECT_OPP_TRIBUTE' });

  const dstSlot = opp.monsters.findIndex((m) => m === null);
  Object.assign(card, {
    faceUp: true, position: 'ATK', summonTurn: state.turn, setTurn: null, properlySummoned: true,
    attacked: false, cannotAttackThisTurn: false, positionChangedTurn: null, equips: [], modifiers: []
  });
  opp.monsters[dstSlot] = card;
  events.push({ type: 'MONSTER_SUMMONED', player: oppIdx, summonedBy: actorIdx, slot: dstSlot, cardUid: card.uid, cardId: card.id, method: 'SPECIAL', from: 'hand', position: 'ATK' });
  return { card, controller: oppIdx };
}
