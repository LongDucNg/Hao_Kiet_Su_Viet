// Chuẩn hóa lược đồ hiệu ứng (Effect Schema) & bộ lọc lá bài thuần Engine — không đụng DOM

import { isTrapLocked } from './board_hooks.js';

const clampSpeed = (val) => Math.max(1, Math.min(3, Math.floor(Number(val) || 1)));

function inferSpeed(effect, cardDef) {
  if (Number.isFinite(effect?.speed)) return clampSpeed(effect.speed);
  if (!cardDef) return 1;
  if (cardDef.kind === 'trap') return (cardDef.sub || []).includes('counter') ? 3 : 2;
  if (cardDef.kind === 'spell') return (cardDef.sub || []).includes('quick') ? 2 : 1;
  return effect?.on === 'quick' ? 2 : 1;
}

export function normalizeFilter(filter) {
  if (!filter || typeof filter !== 'object') return null;
  const out = {};
  if (Array.isArray(filter.anyOf)) out.anyOf = filter.anyOf.map(normalizeFilter).filter(Boolean);
  const ids = [];
  if (typeof filter.id === 'string') ids.push(filter.id);
  if (Array.isArray(filter.ids)) ids.push(...filter.ids.filter((x) => typeof x === 'string'));
  if (ids.length > 0) out.ids = [...new Set(ids)];

  if (Array.isArray(filter.excludeIds) && filter.excludeIds.length > 0) {
    out.excludeIds = [...new Set(filter.excludeIds.filter((x) => typeof x === 'string'))];
  }
  const kinds = [];
  if (typeof filter.kind === 'string') kinds.push(filter.kind);
  if (Array.isArray(filter.kinds)) kinds.push(...filter.kinds.filter((x) => typeof x === 'string'));
  if (kinds.length > 0) out.kinds = [...new Set(kinds)];

  const subs = [];
  if (typeof filter.sub === 'string') subs.push(filter.sub);
  if (Array.isArray(filter.subs)) subs.push(...filter.subs.filter((x) => typeof x === 'string'));
  if (subs.length > 0) out.subs = [...new Set(subs)];

  if (typeof filter.element === 'string') out.element = filter.element;
  if (typeof filter.tribe === 'string') out.tribe = filter.tribe;
  if (Array.isArray(filter.tribes) && filter.tribes.length > 0) out.tribes = [...new Set(filter.tribes.filter((x) => typeof x === 'string'))];
  if (typeof filter.archetype === 'string') out.archetype = filter.archetype;
  if (typeof filter.series === 'string') out.series = filter.series;
  if (Number.isFinite(filter.minLevel)) out.minLevel = filter.minLevel;
  if (Number.isFinite(filter.maxLevel)) out.maxLevel = filter.maxLevel;
  if (Number.isFinite(filter.maxAtk)) out.maxAtk = filter.maxAtk;
  return Object.keys(out).length > 0 ? out : null;
}

export function normalizeTargetSpec(spec) {
  if (!spec || typeof spec !== 'object') return null;
  const filter = normalizeFilter(spec);
  return {
    side: spec.side || 'any',
    zone: spec.zone || 'monster',
    count: Math.max(1, Math.floor(Number(spec.count) || 1)),
    faceUp: Boolean(spec.faceUp),
    faceDown: Boolean(spec.faceDown),
    excludeSelf: Boolean(spec.excludeSelf),
    optional: Boolean(spec.optional),
    noDuplicateSpellBuff: Boolean(spec.noDuplicateSpellBuff),
    maxAtkOppLp: Boolean(spec.maxAtkOppLp),
    origAtkLessThanSourceAtk: Boolean(spec.origAtkLessThanSourceAtk),
    usedAsFusionMaterial: Boolean(spec.usedAsFusionMaterial),
    ...(spec.position ? { position: spec.position } : {}),
    ...(Number.isFinite(spec.maxAtk) ? { maxAtk: spec.maxAtk } : {}),
    ...(filter || {})
  };
}

export function normalizeEffect(effect, cardDef = null) {
  if (!effect || typeof effect !== 'object') return null;
  const rawTargets = Array.isArray(effect.targets)
    ? effect.targets
    : (effect.target ? [effect.target] : []);
  const targets = rawTargets.map(normalizeTargetSpec).filter(Boolean);
  const ops = (Array.isArray(effect.do) ? effect.do : []).map((op) => (
    op?.filter ? { ...op, filter: normalizeFilter(op.filter) } : { ...op }
  ));

  return {
    ...effect,
    speed: inferSpeed(effect, cardDef),
    damageStepOk: Boolean(effect.damageStepOk),
    oncePerTurn: Boolean(effect.oncePerTurn),
    mandatory: Boolean(effect.mandatory),
    allowZeroTargets: Boolean(effect.allowZeroTargets),
    requireAllTargets: Boolean(effect.requireAllTargets || (!effect.allowZeroTargets && targets.length > 0 && targets.every((t) => !t.optional))),
    targets,
    do: ops
  };
}

export function normalizeCardEffects(cardDef) {
  if (!cardDef || !Array.isArray(cardDef.effects)) return [];
  return cardDef.effects.map((eff) => normalizeEffect(eff, cardDef)).filter(Boolean);
}

export function matchesNormalizedFilter(cardDef, rawFilter) {
  if (!cardDef) return false;
  const f = normalizeFilter(rawFilter);
  if (!f) return true;
  if (f.anyOf && !f.anyOf.some((sub) => matchesNormalizedFilter(cardDef, sub))) return false;
  if (f.ids && !f.ids.includes(cardDef.id)) return false;
  if (f.excludeIds && f.excludeIds.includes(cardDef.id)) return false;
  if (f.kinds && !f.kinds.includes(cardDef.kind)) return false;
  if (f.subs && !f.subs.some((s) => (cardDef.sub || []).includes(s))) return false;
  if ((f.element && cardDef.element !== f.element) || (f.tribe && !(cardDef.tribe || []).includes(f.tribe)) || (f.tribes && !f.tribes.some((t) => (cardDef.tribe || []).includes(t))) || (f.archetype && cardDef.archetype !== f.archetype) || (f.series && cardDef.series !== f.series) || (Number.isFinite(f.minLevel) && (cardDef.level || 0) < f.minLevel) || (Number.isFinite(f.maxLevel) && (cardDef.level || 99) > f.maxLevel)) return false;
  return true;
}

export function isProtectedFromDestruction(state, playerIndex, card, zone) {
  const pl = state.players[playerIndex];
  const def = card ? card.id : null;
  if (!pl || !def) return false;
  const key = `${playerIndex}:protect:${def}`;
  if (def === 'thuan_thien_kiem' && !(state.usedEffectsThisTurn || []).includes(key)) {
    const hasGuardian = pl.monsters.some((m) => m && m.faceUp && m.id === 'binh_ngo_kiem_thanh');
    if (hasGuardian) { (state.usedEffectsThisTurn ||= []).push(key); return true; }
  }
  const prot = state.zoneProtections || [];
  if (zone === 'field' && prot.some((p) => p.player === playerIndex && p.scope === 'selfFieldEquip')) return true;
  if (zone === 'spells' && card.equipTargetUid && prot.some((p) => p.player === playerIndex && p.scope === 'selfFieldEquip')) return true;
  return false;
}

export function hasSameTribePartner(state, playerIndex, sourceCard, getCardDefFn) {
  const def = sourceCard ? getCardDefFn(sourceCard.id) : null;
  const tribes = def?.tribe || [];
  if (tribes.length === 0) return false;
  return state.players[playerIndex].monsters.some((m) => {
    if (!m || !m.faceUp || m.uid === sourceCard.uid) return false;
    const otherTribes = getCardDefFn(m.id)?.tribe || [];
    return tribes.some((t) => otherTribes.includes(t));
  });
}

export function sumCardModifiers(modifiers) {
  let atk = 0, defense = 0, piercing = false;
  const seenSpellBuffIds = new Set();
  for (const mod of modifiers || []) {
    const isSpellBuff = !mod?.stackable && mod?.sourceKind === 'spell' && ((mod.atk || 0) > 0 || (mod.def || 0) > 0);
    if (isSpellBuff && mod.sourceCardId) {
      if (seenSpellBuffIds.has(mod.sourceCardId)) continue;
      seenSpellBuffIds.add(mod.sourceCardId);
    }
    if (Number.isFinite(mod.atk)) atk += mod.atk;
    if (Number.isFinite(mod.def)) defense += mod.def;
    if (mod.piercing) piercing = true;
  }
  return { atk, def: defense, piercing };
}

export function computeContinuousStatBonus(state, card, def, ctrl, getCardDefFn) {
  let atk = 0, defense = 0, piercing = false;
  if (!card.effectsNegatedUntilEndOfTurn) for (const eff of normalizeCardEffects(def)) {
    if (eff.on !== 'continuous') continue;
    if (eff.condition?.hasOtherMonster && state.players[ctrl].monsters.filter(Boolean).length < 2) continue;
    if (eff.condition?.sameTribeOnField && !hasSameTribePartner(state, ctrl, card, getCardDefFn)) continue;
    for (const op of eff.do) {
      if (op.op === 'modifyStat' && op.scope === 'self') { atk += op.atk || 0; defense += op.def || 0; }
      else if (op.op === 'handCountAtk' && op.scope === 'self') {
        atk += Math.min(op.max ?? 1000, (state.players[ctrl].hand?.length || 0) * (op.perCard ?? 200));
      } else if (op.op === 'handCountStats' && op.scope === 'self') {
        const val = (state.players[ctrl].hand?.length || 0) * (op.perCard ?? 1000);
        const capped = Number.isFinite(op.max) ? Math.min(op.max, val) : val;
        atk += capped; defense += capped;
      } else if (op.op === 'graveCountStat' && op.scope === 'self') {
        const sides = op.side === 'self' ? [ctrl] : op.side === 'opp' ? [1 - ctrl] : [0, 1];
        let cnt = 0;
        for (const p of sides) for (const g of state.players[p].grave || []) if (op.ids?.includes(g.id)) cnt += 1;
        atk += cnt * (op.atkPerCard || 0); defense += cnt * (op.defPerCard || 0);
      } else if (op.op === 'otherArchetypeFieldCountStat' && op.scope === 'self') {
        let cnt = 0;
        for (const pl of state.players || []) {
          for (const m of pl.monsters || []) {
            if (m && m.faceUp && m.uid !== card.uid && getCardDefFn(m.id)?.archetype === op.archetype) cnt += 1;
          }
        }
        atk += cnt * (op.atkPerCard || 0); defense += cnt * (op.defPerCard || 0);
      } else if (op.op === 'graveArchetypeCountStat' && op.scope === 'self') {
        const sides = op.side === 'self' ? [ctrl] : op.side === 'opp' ? [1 - ctrl] : [0, 1];
        let cnt = 0;
        for (const p of sides) for (const g of state.players[p].grave || []) {
          const gd = getCardDefFn(g.id);
          if (gd?.archetype === op.archetype && (!op.kind || gd.kind === op.kind)) cnt += 1;
        }
        atk += cnt * (op.atkPerCard || 0); defense += cnt * (op.defPerCard || 0);
      } else if (op.op === 'fieldAndGraveCountStat' && op.scope === 'self') {
        const sides = op.side === 'self' ? [ctrl] : op.side === 'opp' ? [1 - ctrl] : [0, 1];
        let cnt = 0;
        for (const p of sides) {
          for (const m of state.players[p].monsters || []) if (m && m.faceUp && (getCardDefFn(m.id)?.tribe || []).includes(op.tribe)) cnt += 1;
          for (const g of state.players[p].grave || []) if ((getCardDefFn(g.id)?.tribe || []).includes(op.tribe)) cnt += 1;
        }
        atk += cnt * (op.atkPerCard || 0); defense += cnt * (op.defPerCard || 0);
      }
    }
  }
  const trapLocked = isTrapLocked(state);
  // Phép buff trùng tên (cùng cardId) không cộng dồn; khác tên cộng dồn bình thường
  const seenSpellBuffIds = new Set();
  for (let p = 0; p < state.players.length; p++) {
    const auras = [...state.players[p].spells.filter(Boolean), state.players[p].field].filter((c) => c && c.faceUp);
    for (const ac of auras) {
      const acDef = getCardDefFn(ac.id);
      if ((trapLocked || (def.trapImmune && !card.effectsNegatedUntilEndOfTurn)) && acDef?.kind === 'trap') continue;
      if (ac.isMonsterEquip && ac.equipTargetUid === card.uid) { atk += ac.equipAtkBonus || 0; defense += ac.equipDefBonus || 0; continue; }
      if (ac.boundTargetUid === card.uid && Number.isFinite(acDef?.boundAtkDelta)) atk += acDef.boundAtkDelta;
      const isSpell = acDef?.kind === 'spell';
      for (const eff of normalizeCardEffects(acDef)) {
        for (const op of eff.do) {
          if (eff.on === 'continuous' && op.op === 'modifyStat') {
            const matchSelf = op.scope === 'allSelfMonsters' && p === ctrl;
            const matchOpp = op.scope === 'allOppMonsters' && p !== ctrl;
            const matchArch = op.scope === 'archetype' && p === ctrl && def.archetype === op.archetype;
            const matchEl = op.scope === 'allElementMonsters' && def.element === op.element;
            if (!matchSelf && !matchOpp && !matchArch && !matchEl) continue;
            const isBuff = isSpell && ((op.atk || 0) > 0 || (op.def || 0) > 0);
            if (isBuff) { if (seenSpellBuffIds.has(ac.id)) continue; seenSpellBuffIds.add(ac.id); }
            atk += op.atk || 0; defense += op.def || 0;
          } else if (op.op === 'equip' && ac.equipTargetUid === card.uid) {
            if (op.piercing) piercing = true;
            const isBuff = isSpell && ((op.atk || 0) > 0 || (op.def || 0) > 0);
            if (isBuff) { if (seenSpellBuffIds.has(ac.id)) continue; seenSpellBuffIds.add(ac.id); }
            atk += op.atk || 0; defense += op.def || 0;
          }
        }
      }
    }
  }
  return { atk, def: defense, piercing };
}

export const getOptTag = (effect) => effect?.optGroup || effect?.on || 'effect';

export function checkNormalizedCondition(state, playerIndex, rawEffect, sourceCard, context, getCardDefFn) {
  const effect = normalizeEffect(rawEffect, sourceCard ? getCardDefFn(sourceCard.id) : null);
  if (!effect) return false;
  const used = state.usedEffectsThisTurn || [];
  if (effect.oncePerTurn && sourceCard) {
    const tag = getOptTag(effect);
    if (used.includes(`${playerIndex}:${sourceCard.id}:${tag}`) || used.includes(`${sourceCard.uid}:${tag}`)) return false;
  }
  const cond = effect.condition;
  if (!cond) return true;
  const self = state.players[playerIndex];
  const opp = state.players[1 - playerIndex];

  if (cond.minSelfMonsters && self.monsters.filter(Boolean).length < cond.minSelfMonsters) return false;
  if (cond.minSelfFaceUpMonsters && self.monsters.filter((m) => m && m.faceUp).length < cond.minSelfFaceUpMonsters) return false;
  if (cond.minOppMonsters && (!opp || opp.monsters.filter(Boolean).length < cond.minOppMonsters)) return false;
  if (cond.minOppFaceUpMonsters && (!opp || opp.monsters.filter((m) => m && m.faceUp).length < cond.minOppFaceUpMonsters)) return false;
  if (cond.minOppSpellTraps && (!opp || (opp.spells.filter(Boolean).length + (opp.field ? 1 : 0)) < cond.minOppSpellTraps)) return false;
  if ((cond.oppTurnOnly && state.active === playerIndex) || (cond.phase && state.phase !== cond.phase) || (cond.noBattleConducted && state.battlePhaseConductedThisTurn) || (cond.noNormalSummonUsed && state.active === playerIndex && self.normalSummonUsed)) return false;
  if (cond.noMonsterSummonedThisTurn && (state.summonedMonsterThisTurn?.[playerIndex] || state.summonLockedThisTurn?.[playerIndex])) return false;
  if ((Number.isFinite(cond.minSelfLp) && self.lp < cond.minSelfLp) || (Number.isFinite(cond.minEmptyMonsterSlots) && self.monsters.filter((m) => m === null).length < cond.minEmptyMonsterSlots)) return false;
  if (cond.hasBoundTarget) {
    const bUid = sourceCard?.boundTargetUid;
    const exists = bUid && state.players.some((pl) => (pl.monsters || []).some((m) => m && m.uid === bUid && m.faceUp));
    if (!exists) return false;
  }
  if (Array.isArray(cond.exactGraveIds)) {
    const needEmpty = cond.exactGraveIds.length - (effect.cost?.tributeSelf ? 1 : 0);
    if (self.monsters.filter((m) => m === null).length < needEmpty) return false;
    const used = new Set();
    for (const gid of cond.exactGraveIds) {
      const hit = self.grave.find((c) => c.id === gid && !used.has(c.uid));
      if (!hit) return false;
      used.add(hit.uid);
    }
  }
  if (cond.hasOtherMonster && self.monsters.filter((m) => m && m.uid !== sourceCard?.uid).length < 1) return false;
  if (cond.sameTribeOnField && !hasSameTribePartner(state, playerIndex, sourceCard, getCardDefFn)) return false;
  if (cond.hasOnField) {
    const ids = new Set([
      ...self.monsters.filter((c) => c && c.faceUp).map((c) => c.id),
      ...self.spells.filter((c) => c && c.faceUp).map((c) => c.id),
      ...(self.field && self.field.faceUp ? [self.field.id] : [])
    ]);
    if (!cond.hasOnField.every((id) => ids.has(id))) return false;
  }
  if (cond.summonedKind && context.summonKind !== cond.summonedKind) return false;
  if (cond.summonedFaceUp && (context.summonedAtk ?? -1) < 0) return false;
  if (Number.isFinite(cond.summonedMinAtk) && (context.summonedAtk ?? -1) < cond.summonedMinAtk) return false;
  if (Number.isFinite(cond.summonedMaxAtk) && (context.summonedAtk ?? Infinity) > cond.summonedMaxAtk) return false;
  if (cond.hasFaceUpBattleTarget && !(context.targetUid && (context.targetAtk ?? -1) >= 0)) return false;
  if (cond.targetHigherAtk && !(context.targetAtk > context.attackerAtk)) return false;
  if (cond.targetArchetype && (!context.targetId || getCardDefFn(context.targetId)?.archetype !== cond.targetArchetype)) return false;
  if (cond.respondKind) {
    const top = state.chain[state.chain.length - 1];
    if (!top || (!cond.respondAnySide && top.player === playerIndex)) return false;
    if (cond.respondKind !== 'any' && getCardDefFn(top.cardId)?.kind !== cond.respondKind) return false;
  }
  return true;
}
