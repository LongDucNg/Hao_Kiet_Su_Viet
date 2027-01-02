// Tính chỉ số sân chung 2vs2 (đủ mọi Aura quái/Phép/Bẫy/Trap Monster), kiểm tra điều kiện, mục tiêu & Dung hợp

import { getCardDef } from '../data/cards.js';
import { shuffleArray } from './rng.js';
import { matchesNormalizedFilter, normalizeCardEffects, normalizeEffect, sumCardModifiers } from './effect_schema.js';
import { isMonsterRevivable } from './position_pending.js';
import { eliminateTagPlayer, findTagFieldCard, teamOf, teamSeats } from './tag_state.js';
import { checkTagCondition, hasTagSameTribePartner, isTagTrapLocked, isTagTribeTargetProtected } from './tag_hooks.js';
import { effectSummonsMonster, getActiveSoulExchangeMonsters, hasSameEquipAttached, isCardImmuneToSource, isEquipSpellDef, isSummonLockedThisTurn, markMonsterSummonedThisTurn } from './card_mechanics.js';
import { canPayHacLongCost, hasHacLongResolutionTarget, matchesFusionMaterial } from './hac_long_rules.js';

export function getTagEffectiveStats(state, card) {
  const def = card ? getCardDef(card.id) : null;
  if (!def) return { atk: 0, def: 0, piercing: false };
  const mods = sumCardModifiers(card.modifiers);
  let atk = (card.isTrapMonster && card.trapMonsterStats ? card.trapMonsterStats.atk : (def.atk || 0)) + mods.atk;
  let defense = (card.isTrapMonster && card.trapMonsterStats ? card.trapMonsterStats.def : (def.def || 0)) + mods.def;
  let piercing = Boolean(def.piercing) || mods.piercing;
  const loc = state ? findTagFieldCard(state, card.uid) : null;
  if (!loc || loc.zone !== 'monsters' || !card.faceUp) return { atk: Math.max(0, atk), def: Math.max(0, defense), piercing };

  const myT = loc.teamIndex, oppT = 1 - myT, ctrl = card.controller ?? card.owner;
  const myB = state.teams[myT], oppB = state.teams[oppT];

  // Continuous Monster self auras (Phạm Ngũ Lão, Giáng Hương, Thạch Sanh, Phù Đổng, Lôi Kiếm...)
  if (!card.effectsNegatedUntilEndOfTurn) for (const eff of normalizeCardEffects(def)) {
    if (eff.on !== 'continuous') continue;
    if (eff.condition?.hasOtherMonster && myB.monsters.filter(Boolean).length < 2) continue;
    if (eff.condition?.sameTribeOnField && !hasTagSameTribePartner(state, myT, card)) continue;
    for (const op of eff.do) {
      if (op.op === 'modifyStat' && op.scope === 'self') { atk += op.atk || 0; defense += op.def || 0; }
      else if (op.op === 'handCountStats' && op.scope === 'self') {
        const val = (state.players[ctrl]?.hand?.length || 0) * (op.perCard ?? 1000);
        const cap = Number.isFinite(op.max) ? Math.min(op.max, val) : val;
        atk += cap; defense += cap;
      } else if (op.op === 'graveCountStat' && op.scope === 'self') {
        const seats = op.side === 'self' ? teamSeats(myT) : op.side === 'opp' ? teamSeats(oppT) : [0, 1, 2, 3];
        let cnt = 0;
        for (const s of seats) for (const g of state.players[s]?.grave || []) if (op.ids?.includes(g.id)) cnt += 1;
        atk += cnt * (op.atkPerCard || 0); defense += cnt * (op.defPerCard || 0);
      } else if (op.op === 'otherArchetypeFieldCountStat' && op.scope === 'self') {
        let cnt = 0;
        for (const b of state.teams) for (const m of b.monsters) if (m && m.faceUp && m.uid !== card.uid && getCardDef(m.id)?.archetype === op.archetype) cnt += 1;
        atk += cnt * (op.atkPerCard || 0); defense += cnt * (op.defPerCard || 0);
      } else if (op.op === 'graveArchetypeCountStat' && op.scope === 'self') {
        const seats = op.side === 'self' ? teamSeats(myT) : op.side === 'opp' ? teamSeats(oppT) : [0, 1, 2, 3];
        let cnt = 0;
        for (const s of seats) for (const g of state.players[s]?.grave || []) {
          const gd = getCardDef(g.id);
          if (gd?.archetype === op.archetype && (!op.kind || gd.kind === op.kind)) cnt += 1;
        }
        atk += cnt * (op.atkPerCard || 0); defense += cnt * (op.defPerCard || 0);
      } else if (op.op === 'fieldAndGraveCountStat' && op.scope === 'self') {
        const teams = op.side === 'self' ? [myT] : op.side === 'opp' ? [oppT] : [0, 1];
        let cnt = 0;
        for (const t of teams) {
          for (const m of state.teams[t].monsters) if (m && m.faceUp && (getCardDef(m.id)?.tribe || []).includes(op.tribe)) cnt += 1;
          for (const s of teamSeats(t)) for (const g of state.players[s]?.grave || []) if ((getCardDef(g.id)?.tribe || []).includes(op.tribe)) cnt += 1;
        }
        atk += cnt * (op.atkPerCard || 0); defense += cnt * (op.defPerCard || 0);
      }
    }
  }

  const trapLocked = isTagTrapLocked(state);
  const seenSpellBuff = new Set();
  for (let t = 0; t < state.teams.length; t++) {
    const auras = [...state.teams[t].spells.filter(Boolean), state.teams[t].field].filter((c) => c && c.faceUp);
    for (const ac of auras) {
      const acDef = getCardDef(ac.id);
      if (!acDef || ((trapLocked || (def.trapImmune && !card.effectsNegatedUntilEndOfTurn)) && acDef.kind === 'trap')) continue;
      if (ac.isMonsterEquip && ac.equipTargetUid === card.uid) { atk += ac.equipAtkBonus || 0; defense += ac.equipDefBonus || 0; continue; }
      if (ac.boundTargetUid === card.uid && Number.isFinite(acDef.boundAtkDelta)) atk += acDef.boundAtkDelta;
      const isSpell = acDef.kind === 'spell';
      for (const eff of normalizeCardEffects(acDef)) {
        for (const op of eff.do) {
          if (eff.on === 'continuous' && op.op === 'modifyStat') {
            const ok = (op.scope === 'allSelfMonsters' && t === myT) || (op.scope === 'allOppMonsters' && t !== myT) || (op.scope === 'archetype' && t === myT && def.archetype === op.archetype) || (op.scope === 'allElementMonsters' && def.element === op.element);
            if (!ok) continue;
            const isBuff = isSpell && ((op.atk || 0) > 0 || (op.def || 0) > 0);
            if (isBuff) { if (seenSpellBuff.has(ac.id)) continue; seenSpellBuff.add(ac.id); }
            atk += op.atk || 0; defense += op.def || 0;
          } else if (op.op === 'equip' && ac.equipTargetUid === card.uid) {
            if (op.piercing) piercing = true;
            const isBuff = isSpell && ((op.atk || 0) > 0 || (op.def || 0) > 0);
            if (isBuff) { if (seenSpellBuff.has(ac.id)) continue; seenSpellBuff.add(ac.id); }
            atk += op.atk || 0; defense += op.def || 0;
          }
        }
      }
    }
  }
  return { atk: Math.max(0, atk), def: Math.max(0, defense), piercing };
}

export function getTagTeamGrave(state, teamIdx) {
  const out = [];
  for (const seat of teamSeats(teamIdx)) for (const c of state.players[seat]?.grave || []) out.push({ card: c, owner: seat });
  return out;
}

export function getTagValidTargets(state, activator, spec, sourceUid = null, isRevive = false) {
  if (!spec) return [];
  const myT = teamOf(activator), oppT = 1 - myT;
  const teams = spec.side === 'self' ? [myT] : spec.side === 'opp' ? [oppT] : [0, 1];
  const srcCard = sourceUid ? (findTagFieldCard(state, sourceUid)?.card || state.players[activator]?.hand?.find((c) => c.uid === sourceUid) || state.players[activator]?.grave?.find((c) => c.uid === sourceUid)) : null;
  const srcDef = srcCard ? getCardDef(srcCard.id) : null;
  const out = [];
  for (const t of teams) {
    const b = state.teams[t];
    const pushMon = (m) => {
      if (!m || (spec.excludeSelf && m.uid === sourceUid) || (spec.faceUp && !m.faceUp) || (spec.faceDown && m.faceUp) || (spec.position && m.position !== spec.position)) return;
      const d = getCardDef(m.id);
      if (isCardImmuneToSource(m, d, srcDef) || isTagTribeTargetProtected(state, m, d)) return;
      if (isEquipSpellDef(srcDef) && hasSameEquipAttached(state, m, srcDef.id, true)) return;
      if (spec.noDuplicateSpellBuff && srcDef?.kind === 'spell' && m.modifiers.some((x) => x.sourceKind === 'spell' && x.sourceCardId === srcDef.id && ((x.atk || 0) > 0 || (x.def || 0) > 0))) return;
      if (!matchesNormalizedFilter(d, spec)) return;
      const effAtk = getTagEffectiveStats(state, m).atk;
      if (Number.isFinite(spec.maxAtk) && effAtk > spec.maxAtk) return;
      if (spec.maxAtkOppLp && effAtk > (state.players[m.controller ?? m.owner]?.lp ?? 0)) return;
      if (spec.origAtkLessThanSourceAtk && (!srcCard || (d?.atk ?? Infinity) >= getTagEffectiveStats(state, srcCard).atk)) return;
      out.push({ uid: m.uid, teamIndex: t, zone: 'monsters' });
    };
    const pushST = (s, zone) => {
      if (!s || s.uid === sourceUid || (spec.faceUp && !s.faceUp) || (spec.faceDown && s.faceUp)) return;
      out.push({ uid: s.uid, teamIndex: t, zone });
    };
    if (spec.zone === 'monster') b.monsters.forEach(pushMon);
    else if (spec.zone === 'spellTrap' || spec.zone === 'spellTrapField') { b.spells.forEach((s) => pushST(s, 'spells')); if (spec.zone === 'spellTrapField') pushST(b.field, 'field'); }
    else if (spec.zone === 'anyField') { b.monsters.forEach(pushMon); b.spells.forEach((s) => pushST(s, 'spells')); pushST(b.field, 'field'); }
    else if (spec.zone === 'grave') {
      for (const { card } of getTagTeamGrave(state, t)) {
        if (spec.excludeSelf && card.uid === sourceUid) continue;
        const gDef = getCardDef(card.id);
        if (isRevive && !isMonsterRevivable(card, gDef)) continue;
        if (spec.usedAsFusionMaterial && !card.usedAsFusionMaterial) continue;
        if (matchesNormalizedFilter(gDef, spec)) out.push({ uid: card.uid, teamIndex: t, zone: 'grave' });
      }
    }
  }
  return out;
}

export function canTagPayCost(state, activator, cost, sourceCard) {
  if (!cost) return { ok: true, reason: null };
  const pl = state.players[activator];
  if (!pl || pl.eliminated) return { ok: false, reason: 'Bạn đã bị loại khỏi trận.' };
  if (cost.lp && pl.lp <= cost.lp) return { ok: false, reason: `Cần trên ${cost.lp} LP để kích hoạt.` };
  if (cost.discard && pl.hand.filter((c) => c.uid !== sourceCard?.uid).length < cost.discard) {
    return { ok: false, reason: `Cần ít nhất ${cost.discard} lá trên tay để bỏ.` };
  }
  if (cost.discardSelf && (!sourceCard || !pl.hand.some((c) => c.uid === sourceCard.uid))) {
    return { ok: false, reason: 'Cần có lá này trên tay để bỏ.' };
  }
  if (cost.tributeSelf && (!sourceCard || !findTagFieldCard(state, sourceCard.uid))) return { ok: false, reason: 'Lá bài không còn trên sân.' };
  if (cost.tributeMonsters) {
    const elig = [...state.teams[teamOf(activator)].monsters, ...getActiveSoulExchangeMonsters(state, activator, true)].filter((m) =>
      m && (!cost.excludeSelf || m.uid !== sourceCard?.uid) && (!Number.isFinite(cost.maxAtk) || (m.faceUp && getTagEffectiveStats(state, m).atk <= cost.maxAtk))
    );
    if (elig.length < cost.tributeMonsters) {
      return { ok: false, reason: Number.isFinite(cost.maxAtk) ? `Cần ${cost.tributeMonsters} quái ngửa ATK ≤ ${cost.maxAtk} để hiến tế.` : `Cần ${cost.tributeMonsters} quái khác trên sân đội để hiến tế.` };
    }
  }
  if (cost.sendOtherFieldCardToGrave) {
    const b = state.teams[teamOf(activator)];
    const others = [...b.monsters, ...b.spells, b.field].filter((c) => c && c.uid !== sourceCard?.uid);
    if (others.length < cost.sendOtherFieldCardToGrave) return { ok: false, reason: 'Cần ít nhất 1 lá khác trên sân đội để gửi xuống Mộ.' };
  }
  if (!canPayHacLongCost(state, activator, cost, sourceCard, true)) return { ok: false, reason: 'Chưa đủ bài/Trang Bị phù hợp để trả chi phí.' };
  return { ok: true, reason: null };
}

export function getTagFusionCandidates(state, activator) {
  const pl = state.players[activator], board = state.teams[teamOf(activator)];
  if (!pl || pl.eliminated) return [];
  const hasEmpty = board.monsters.some((m) => m === null);
  const pool = [...board.monsters.filter(Boolean).map((c) => ({ uid: c.uid, id: c.id, zone: 'field' })), ...pl.hand.map((c) => ({ uid: c.uid, id: c.id, zone: 'hand' }))];
  const out = [];
  for (const ex of pl.extra || []) {
    const def = getCardDef(ex.id);
    if (!def?.materials?.length || def.contactFusion) continue;
    const used = new Set();
    const bt = (idx, freed) => {
      if (idx === def.materials.length) return hasEmpty || freed;
      for (const m of pool) {
        if (used.has(m.uid) || !matchesFusionMaterial(getCardDef(m.id), def.materials[idx])) continue;
        used.add(m.uid);
        if (bt(idx + 1, freed || m.zone === 'field')) return true;
        used.delete(m.uid);
      }
      return false;
    };
    if (bt(0, false)) out.push({ uid: ex.uid, id: ex.id, materials: def.materials });
  }
  return out;
}

export function inspectTagSetCardUsability(state, activator, card, context = {}) {
  if (!card || card.faceUp) return { usable: false, reason: 'Lá bài không ở trạng thái úp.' };
  const def = getCardDef(card.id);
  if (!def || def.cannotPlayManually) return { usable: false, reason: 'Lá bài không thể kích hoạt thủ công.' };
  if (def.kind === 'trap' && isTagTrapLocked(state)) return { usable: false, reason: 'Bị Thạch Nhân Phá Trận cấm kích hoạt Bẫy.' };
  const subs = def.sub || [];
  if (card.setTurn === state.turn && (def.kind === 'trap' || subs.includes('quick'))) {
    return { usable: false, reason: 'Bẫy / Phép Tức Thời vừa úp không thể kích hoạt ngay trong lượt này.' };
  }
  const inChain = context.inChain === true;
  if (def.kind === 'trap' && subs.includes('continuous') && !(def.effects || []).some((e) => e.on === 'activate')) {
    return { usable: true, reason: null, effectIndex: -1, speed: 2 };
  }
  const effs = (def.effects || []).map((e, i) => ({ eff: normalizeEffect(e, def), idx: i }));
  if (effs.length === 0 && (subs.includes('field') || subs.includes('continuous')) && def.kind === 'spell' && !inChain && state.active === activator) {
    return { usable: true, reason: null, effectIndex: -1, speed: 1 };
  }
  for (const { eff, idx } of effs) {
    if (eff.on === 'chainRespond' && (!inChain || state.chain.length === 0)) continue;
    if (eff.on === 'oppAttackDeclared' && (context.event !== 'ATTACK' || teamOf(context.attackerPlayer ?? -1) === teamOf(activator))) continue;
    if (eff.on === 'oppDirectAttack' && (context.event !== 'ATTACK' || !context.direct || teamOf(context.attackerPlayer ?? -1) === teamOf(activator))) continue;
    if (eff.on === 'oppSummon' && (context.event !== 'SUMMON' || teamOf(context.summonPlayer ?? -1) === teamOf(activator))) continue;
    if (eff.on === 'activate' && !inChain && state.active !== activator && def.kind === 'spell' && !subs.includes('quick')) {
      return { usable: false, reason: 'Phép Thường chỉ dùng trong lượt của bạn.' };
    }
    if (eff.on !== 'activate' && eff.on !== 'chainRespond' && eff.on !== 'oppAttackDeclared' && eff.on !== 'oppDirectAttack' && eff.on !== 'oppSummon') continue;
    if (isSummonLockedThisTurn(state, activator) && effectSummonsMonster(eff)) return { usable: false, reason: 'Hiệu ứng Đàn Trâu Cờ Lau cấm Triệu hồi quái khác trong lượt này.' };
    if (!checkTagCondition(state, activator, eff, card, context)) return { usable: false, reason: 'Chưa đủ điều kiện kích hoạt lá bài.' };
    const costCheck = canTagPayCost(state, activator, eff.cost, card);
    if (!costCheck.ok) return { usable: false, reason: costCheck.reason };
    const isRevive = (eff.do || []).some((op) => (op.op === 'specialSummon' && op.from === 'grave') || op.op === 'stealGraveMonster');
    if (eff.targets?.length && !eff.allowZeroTargets) {
      const checkSp = (sp) => getTagValidTargets(state, activator, sp, card.uid, isRevive).length >= (sp.count || 1);
      if (!(eff.requireAllTargets ? eff.targets.every(checkSp) : eff.targets.some(checkSp))) {
        return { usable: false, reason: 'Không có mục tiêu hợp lệ trên sân hoặc Mộ.' };
      }
    }
    if ((eff.do || []).some((op) => op.op === 'specialSummon' && op.from === 'grave' || op.op === 'stealGraveMonster' || op.op === 'summonAsTrapMonster') && !state.teams[teamOf(activator)].monsters.some((m) => m === null)) {
      return { usable: false, reason: 'Sân quái đội đã đầy (6/6 ô).' };
    }
    if ((eff.do || []).some((op) => op.op === 'destroy' && op.scope === 'allOppAttackMonsters') && !state.teams[1 - teamOf(activator)].monsters.some((m) => m && m.faceUp && m.position === 'ATK')) {
      return { usable: false, reason: 'Đối thủ không có quái thế Công.' };
    }
    if ((eff.do || []).some((op) => op.op === 'search') && !state.players[activator].deck.some((c) => matchesNormalizedFilter(getCardDef(c.id), eff.do.find((o) => o.op === 'search').filter))) {
      return { usable: false, reason: 'Bộ bài của bạn không có lá phù hợp để tìm.' };
    }
    if ((eff.do || []).some((op) => op.op === 'specialSummon' && op.mode === 'fusion') && getTagFusionCandidates(state, activator).length === 0) {
      return { usable: false, reason: 'Không đủ nguyên liệu Dung hợp trên tay/sân.' };
    }
    if (!hasHacLongResolutionTarget(state, activator, eff, card, true)) return { usable: false, reason: 'Chưa đủ mục tiêu/ô trống hợp lệ để thực thi.' };
    return { usable: true, reason: null, effectIndex: idx, speed: eff.speed || (def.kind === 'trap' ? 2 : 1) };
  }
  return { usable: false, reason: 'Chưa đúng thời điểm kích hoạt lá bài này.' };
}

export function drawTagCard(state, seat, events, reason = 'DRAW') {
  const pl = state.players[seat];
  if (!pl || pl.eliminated) return false;
  if (pl.deck.length === 0) { eliminateTagPlayer(state, seat, events, 'DECK_OUT'); return false; }
  const card = pl.deck.shift(); pl.hand.push(card);
  events.push({ type: 'CARD_DRAWN', player: seat, cardUid: card.uid, cardId: card.id, reason });
  return true;
}

export function specialSummonTagCard(state, seat, card, from, position, events, method = 'SPECIAL') {
  const def = card ? getCardDef(card.id) : null;
  if ((from === 'grave' || from === 'banished') && !isMonsterRevivable(card, def)) return false;
  const t = teamOf(seat), board = state.teams[t], slot = board.monsters.findIndex((m) => m === null);
  if (slot === -1) return false;
  const isSet = position === 'SET';
  Object.assign(card, { controller: seat, faceUp: !isSet, position: isSet ? 'DEF' : (position || 'ATK'), summonTurn: state.turn, setTurn: isSet ? state.turn : null, attacked: false, cannotAttackThisTurn: false, positionChangedTurn: null, equips: [], modifiers: [] });
  board.monsters[slot] = card;
  markMonsterSummonedThisTurn(state, seat);
  events.push({ type: 'MONSTER_SUMMONED', player: seat, owner: card.owner, controller: seat, team: t, zone: 'monsters', slot, cardUid: card.uid, cardId: card.id, method, from, position: isSet ? 'SET' : card.position, faceUp: !isSet });
  return true;
}

export function applyTagDamage(state, targetSeat, amount, events, reason = 'EFFECT_DAMAGE') {
  const pl = state.players[targetSeat];
  if (!pl || pl.eliminated || amount <= 0) return;
  const before = pl.lp; pl.lp = Math.max(0, before - amount);
  events.push({ type: 'LP_CHANGED', player: targetSeat, delta: -amount, before, lp: pl.lp, reason });
  if (pl.lp <= 0) eliminateTagPlayer(state, targetSeat, events, 'LP_ZERO');
}

export function completeTagDeckSearch(state, seat, cardUid, events) {
  const pl = state.players[seat], idx = pl.deck.findIndex((c) => c.uid === cardUid);
  if (idx === -1) return;
  const [card] = pl.deck.splice(idx, 1); pl.hand.push(card);
  const sh = shuffleArray(pl.deck, state.rngState); pl.deck = sh.items; state.rngState = sh.rngState;
  events.push({ type: 'CARD_SEARCHED', player: seat, cardUid: card.uid, cardId: card.id });
}
