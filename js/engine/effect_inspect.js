// Kiểm tra lý do chi tiết khi nút "Kích hoạt hiệu ứng" / Triệu hồi đặc biệt bị làm mờ (dùng chung 1vs1 & 2vs2 — thuần Engine)

import { getCardDef } from '../data/cards.js';
import { effectSummonsMonster, hasSameEquipAttached, isEquipSpellDef, isSummonLockedThisTurn } from './card_mechanics.js';
import { getOptTag, matchesNormalizedFilter, normalizeCardEffects } from './effect_schema.js';
import { findFieldCard } from './state.js';
import { canPayCost, getValidTargets } from './effects.js';
import { canPerformFusion, canPerformRitual } from './special_summon.js';
import { isTrapLocked } from './board_hooks.js';
import { findTagFieldCard, oppTeamOf, teamOf, teamSeats } from './tag_state.js';
import { isTagTrapLocked } from './tag_hooks.js';
import { canTagPayCost, getTagFusionCandidates, getTagValidTargets } from './tag_effects.js';
import { canTagPerformRitual, findTagContactMaterials } from './tag_special.js';
import { canPayHacLongCost, hasHacLongResolutionTarget, isMonsterEffectNegated, playerHasNoFieldCards } from './hac_long_rules.js';

function describeTargetSpec(spec) {
  if (!spec) return 'Không có mục tiêu hợp lệ.';
  const side = spec.side === 'self' ? 'sân mình' : spec.side === 'opp' ? 'sân địch' : 'sân đấu';
  const face = spec.faceDown ? ' úp' : spec.faceUp ? ' ngửa' : '';
  const pos = spec.position === 'DEF' ? ' ở thế Thủ' : spec.position === 'ATK' ? ' ở thế Công' : '';
  if (spec.zone === 'grave') {
    const gSide = spec.side === 'self' ? 'Mộ phe mình' : spec.side === 'opp' ? 'Mộ địch' : 'Mộ hai bên';
    return spec.kind === 'trap' ? `Không có lá Bẫy hợp lệ trong ${gSide}.`
      : spec.maxLevel ? `Không có quái cấp ≤ ${spec.maxLevel} hợp lệ trong ${gSide}.`
      : `Không có mục tiêu hợp lệ trong ${gSide}.`;
  }
  if (spec.zone === 'spellTrap' || spec.zone === 'spellTrapField') return `Không có Phép/Bẫy${face} trên ${side}.`;
  if (spec.zone === 'anyField') return `Không có lá bài hợp lệ trên ${side}.`;
  const atkTxt = Number.isFinite(spec.maxAtk) ? ` (ATK ≤ ${spec.maxAtk})` : '';
  return `Không có quái${face}${pos}${atkTxt} hợp lệ trên ${side}.`;
}

function locatePlayerCard(state, playerIndex, cardUid) {
  const is2v2 = state.mode === '2v2';
  const pl = state.players?.[playerIndex];
  if (!pl) return null;
  const h = pl.hand?.find((c) => c && !c.hidden && c.uid === cardUid);
  if (h) return { card: h, zone: 'hand', isOwner: true };
  const ex = pl.extra?.find((c) => c && !c.hidden && c.uid === cardUid);
  if (ex) return { card: ex, zone: 'extra', isOwner: true };
  if (is2v2) {
    const loc = findTagFieldCard(state, cardUid);
    if (!loc || loc.teamIndex !== teamOf(playerIndex) || loc.card.hidden) return null;
    return { card: loc.card, zone: loc.zone, isOwner: (loc.card.controller ?? loc.card.owner) === playerIndex || loc.zone !== 'monsters' };
  }
  const loc = findFieldCard(state, cardUid);
  if (!loc || loc.playerIndex !== playerIndex || loc.card.hidden) return null;
  return { card: loc.card, zone: loc.zone, isOwner: true };
}

function checkOptBlocked(state, playerIndex, card, eff) {
  if (!eff?.oncePerTurn) return false;
  const tag = getOptTag(eff), used = state.usedEffectsThisTurn || [];
  return used.includes(`${playerIndex}:${card.id}:${tag}`) || used.includes(`${card.uid}:${tag}`);
}

function checkCostReason(state, playerIndex, cost, card, is2v2) {
  if (!cost) return null;
  const pl = state.players[playerIndex];
  if (cost.lp && pl.lp <= cost.lp) return `Cần trên ${cost.lp} LP để trả chi phí.`;
  if (cost.discard && pl.hand.filter((c) => c.uid !== card.uid).length < cost.discard) return `Cần bỏ ${cost.discard} lá trên tay để trả chi phí.`;
  if (cost.discardSelf && !pl.hand.some((c) => c.uid === card.uid)) return 'Cần có lá này trên tay để bỏ.';
  if (cost.tributeSelf && !(is2v2 ? findTagFieldCard(state, card.uid) : findFieldCard(state, card.uid))) return 'Lá bài cần ở trên sân để tự hiến tế.';
  if (cost.tributeMonsters) {
    const ok = is2v2 ? canTagPayCost(state, playerIndex, cost, card).ok : canPayCost(state, playerIndex, cost, card);
    if (!ok) return Number.isFinite(cost.maxAtk) ? `Cần ${cost.tributeMonsters} quái ngửa ATK ≤ ${cost.maxAtk} để hiến tế.` : `Cần ${cost.tributeMonsters} quái khác trên sân để hiến tế.`;
  }
  if (!canPayHacLongCost(state, playerIndex, cost, card, is2v2)) {
    if (cost.sendEquippedToGrave) return 'Cần có ít nhất 1 lá Trang Bị đang gắn trên lá này để gửi vào Mộ.';
    if (cost.sendSelfEquipToGrave) return 'Cần có ít nhất 1 lá Trang Bị của bạn trên sân để gửi vào Mộ.';
    return 'Trên tay không có lá bài đúng điều kiện để bỏ trả chi phí.';
  }
  return null;
}

function checkConditionReason(state, playerIndex, eff, card, is2v2) {
  const cond = eff?.condition;
  if (!cond) return null;
  const pl = state.players[playerIndex];
  const myMons = is2v2 ? state.teams[teamOf(playerIndex)].monsters : pl.monsters;
  const oppMons = is2v2 ? state.teams[oppTeamOf(playerIndex)].monsters : state.players[1 - playerIndex].monsters;
  if (cond.noNormalSummonUsed && state.active === playerIndex && pl.normalSummonUsed) return 'Lượt này đã Triệu hồi Thường nên không thể kích hoạt.';
  if (cond.noMonsterSummonedThisTurn && (state.summonedMonsterThisTurn?.[playerIndex] || isSummonLockedThisTurn(state, playerIndex))) return 'Lượt này bạn đã Triệu hồi quái nên không thể kích hoạt Đàn Trâu Cờ Lau.';
  if (Number.isFinite(cond.minSelfLp) && pl.lp < cond.minSelfLp) return `Cần ít nhất ${cond.minSelfLp} LP để kích hoạt.`;
  if (Number.isFinite(cond.minEmptyMonsterSlots) && myMons.filter((m) => m === null).length < cond.minEmptyMonsterSlots) return `Cần ít nhất ${cond.minEmptyMonsterSlots} ô quái trống trên sân.`;
  if (cond.minSelfMonsters && myMons.filter(Boolean).length < cond.minSelfMonsters) return 'Cần có ít nhất 1 quái trên sân mình.';
  if (cond.minSelfFaceUpMonsters && myMons.filter((m) => m && m.faceUp).length < cond.minSelfFaceUpMonsters) return 'Cần có ít nhất 1 quái ngửa trên sân mình.';
  if (cond.minOppMonsters && oppMons.filter(Boolean).length < cond.minOppMonsters) return 'Đối thủ không có quái trên sân.';
  if (cond.minOppFaceUpMonsters && oppMons.filter((m) => m && m.faceUp).length < cond.minOppFaceUpMonsters) return 'Đối thủ không có quái ngửa trên sân.';
  if (cond.hasSeriesFaceUp && !myMons.some((m) => m && m.faceUp && getCardDef(m.id)?.series === cond.hasSeriesFaceUp)) return 'Cần có quái Hắc Long ngửa trên sân.';
  if (Number.isFinite(cond.minDeckCards) && (pl.deck?.length || 0) < cond.minDeckCards) return `Bộ bài cần còn ít nhất ${cond.minDeckCards} lá.`;
  if (cond.hasOnField) {
    const myB = is2v2 ? state.teams[teamOf(playerIndex)] : pl;
    const upIds = new Set([...myB.monsters.filter((m) => m?.faceUp).map((m) => m.id), ...myB.spells.filter((s) => s?.faceUp).map((s) => s.id), ...(myB.field?.faceUp ? [myB.field.id] : [])]);
    const miss = cond.hasOnField.filter((id) => !upIds.has(id)).map((id) => getCardDef(id)?.name || id);
    if (miss.length) return `Cần có "${miss.join(', ')}" ngửa trên sân.`;
  }
  if (Array.isArray(cond.exactGraveIds)) {
    const needEmpty = cond.exactGraveIds.length - (eff.cost?.tributeSelf ? 1 : 0);
    if (myMons.filter((m) => m === null).length < needEmpty) return `Cần ít nhất ${needEmpty} ô quái trống trên sân.`;
    const graves = is2v2 ? teamSeats(teamOf(playerIndex)).flatMap((s) => state.players[s]?.grave || []) : pl.grave;
    const picked = new Set();
    for (const gid of cond.exactGraveIds) {
      const hit = graves.find((c) => c.id === gid && !picked.has(c.uid));
      if (!hit) return `Cần đủ 3 lá Từ Thạch (${cond.exactGraveIds.map((id) => getCardDef(id)?.name || id).join(', ')}) trong Mộ.`;
      picked.add(hit.uid);
    }
  }
  return null;
}

function checkResolutionReason(state, playerIndex, eff, card, zone, is2v2) {
  const def = getCardDef(card.id), pl = state.players[playerIndex];
  const myB = is2v2 ? state.teams[teamOf(playerIndex)] : pl;
  const oppB = is2v2 ? state.teams[oppTeamOf(playerIndex)] : state.players[1 - playerIndex];
  if (zone === 'hand' && def.kind === 'spell' && !(def.sub || []).includes('field') && !myB.spells.some((s) => s === null)) {
    return 'Hàng Phép/Bẫy đã đầy, không thể đặt thêm.';
  }
  const isRevive = (eff.do || []).some((op) => (op.op === 'specialSummon' && op.from === 'grave') || op.op === 'stealGraveMonster');
  for (const spec of eff.targets || []) {
    const tgts = is2v2 ? getTagValidTargets(state, playerIndex, spec, card.uid, isRevive) : getValidTargets(state, playerIndex, spec, card.uid, isRevive);
    if (tgts.length < (spec.count || 1)) {
      if (isEquipSpellDef(def) && spec.zone === 'monster') {
        const pool = spec.side === 'self' ? myB.monsters : spec.side === 'opp' ? oppB.monsters : [...myB.monsters, ...oppB.monsters];
        const dupMon = pool.find((m) => m && m.faceUp && hasSameEquipAttached(state, m, def.id, is2v2));
        if (dupMon) {
          return {
            reason: `Mọi quái hợp lệ đều đã được trang bị "${def.name}" — hãy chọn hoặc triệu hồi quái khác.`,
            duplicateEquip: { equipId: def.id, monsterId: dupMon.id, allEquipped: true }
          };
        }
      }
      return describeTargetSpec(spec);
    }
  }
  const hasMonSlot = myB.monsters.some((m) => m === null);
  for (const op of eff.do || []) {
    if (op.mode === 'fusion' && !(is2v2 ? getTagFusionCandidates(state, playerIndex).length > 0 : canPerformFusion(state, playerIndex))) return 'Không đủ nguyên liệu hoặc quái Dung hợp hợp lệ.';
    if (op.mode === 'ritual' && !(is2v2 ? canTagPerformRitual(state, playerIndex, op.monsterId) : canPerformRitual(state, playerIndex, op.monsterId))) {
      return `Cần có ${getCardDef(op.monsterId)?.name || 'quái Nghi lễ'} trên tay và đủ cấp hiến tế.`;
    }
    if ((op.op === 'specialSummon' && op.from === 'grave') || op.op === 'stealGraveMonster' || op.op === 'summonAsTrapMonster' || op.op === 'takeControl') {
      if (!hasMonSlot) return 'Sân quái đã đầy, không còn ô trống.';
    }
    if (op.op === 'specialSummon' && op.from === 'hand') {
      if (!hasMonSlot) return 'Sân quái đã đầy, không còn ô trống.';
      if (!pl.hand.some((c) => c.uid !== card.uid && matchesNormalizedFilter(getCardDef(c.id), op.filter))) return 'Trên tay không có quái phù hợp để Triệu hồi Đặc biệt.';
    }
    if (op.op === 'destroy' && op.scope === 'allOppAttackMonsters' && !oppB.monsters.some((m) => m && m.faceUp && m.position === 'ATK')) return 'Đối thủ không có quái ở thế Công.';
    if (op.op === 'search' && !pl.deck.some((c) => matchesNormalizedFilter(getCardDef(c.id), op.filter))) return 'Bộ bài không còn lá phù hợp để tìm.';
  }
  if (!hasHacLongResolutionTarget(state, playerIndex, eff, card, is2v2)) return 'Không đủ lá bài phù hợp trong tay/Bộ bài hoặc ô sân trống để thực thi.';
  return null;
}

function getSpecialSummonReason(state, playerIndex, card, def, is2v2) {
  if (state.active !== playerIndex || (state.phase !== 'M1' && state.phase !== 'M2') || state.pending) return 'Chỉ Triệu hồi Đặc biệt trong Giai đoạn Chính 1 hoặc 2 của bạn.';
  const pl = state.players[playerIndex];
  const myB = is2v2 ? state.teams[teamOf(playerIndex)] : pl;
  const oppB = is2v2 ? state.teams[oppTeamOf(playerIndex)] : state.players[1 - playerIndex];
  if (Array.isArray(def.summonTributes)) {
    const up = new Set(myB.monsters.filter((m) => m?.faceUp).map((m) => m.id));
    const miss = def.summonTributes.filter((id) => !up.has(id)).map((id) => getCardDef(id)?.name || id);
    return miss.length ? `Cần đủ 3 Thần Minh ngửa trên sân (thiếu: ${miss.join(', ')}).` : null;
  }
  if (Array.isArray(def.summonTributesHandOrField)) {
    return 'Cần đủ 3 Chiến Binh Từ Thạch (Giáp, Ất, Bính) trên tay hoặc sân để hiến tế.';
  }
  if (def.summonBanishGrave) {
    if (!myB.monsters.some((m) => m === null)) return 'Sân quái đã đầy, không còn ô trống.';
    return `Cần ít nhất ${def.summonBanishGrave.count || 3} quái Âm Ty trong Mộ để trục xuất.`;
  }
  if (def.summonTributeFilter) {
    return (state.usedEffectsThisTurn || []).includes(`${playerIndex}:${def.id}:specialHand`) ? 'Đã dùng lượt Triệu hồi Đặc biệt lá này trong lượt.' : 'Cần có ít nhất 1 quái Hắc Long trên sân để hiến tế.';
  }
  if (Number.isFinite(def.summonTributeOpp)) {
    if (pl.normalSummonUsed) return 'Đã dùng lượt Triệu hồi Thường trong lượt này.';
    return `Đối thủ cần có ít nhất ${def.summonTributeOpp} quái trên sân để hiến tế.`;
  }
  return null;
}

export function getDisabledCardMenuItems(state, playerIndex, cardUid, legalActions = []) {
  if (!state || state.winner !== null || !cardUid) return [];
  const is2v2 = state.mode === '2v2';
  const loc = locatePlayerCard(state, playerIndex, cardUid);
  if (!loc) return [];
  const { card, zone, isOwner } = loc;
  const def = getCardDef(card.id);
  if (!def) return [];
  const hasAct = (type) => legalActions.some((a) => a.type === type && (a.cardUid === cardUid || a.fusionUid === cardUid));
  const out = [];

  if (zone === 'hand' && def.cannotPlayManually) {
    out.push({ key: 'DIS_LOCK', label: 'Kích hoạt hiệu ứng', disabled: true, reason: 'Không thể tự đánh ra — chỉ đặt tự động bởi Sổ Sinh Tử · Chữ D.' });
    return out;
  }
  if (zone === 'hand' && def.specialSummonOnly && !hasAct('SPECIAL_SUMMON_HAND') && !hasAct('SPECIAL_SUMMON_DIVINE')) {
    const r = getSpecialSummonReason(state, playerIndex, card, def, is2v2);
    if (r) out.push({ key: 'DIS_SP', label: 'Triệu hồi Đặc biệt', disabled: true, reason: r });
    return out;
  }
  if (zone === 'extra' && def.contactFusion && !hasAct('CONTACT_FUSION')) {
    const myB = is2v2 ? state.teams[teamOf(playerIndex)] : state.players[playerIndex];
    const okMats = is2v2 ? Boolean(findTagContactMaterials(myB, def.materials)) : def.materials.every((id) => myB.monsters.some((m) => m && m.faceUp && m.id === id));
    const reason = (state.active !== playerIndex || (state.phase !== 'M1' && state.phase !== 'M2')) ? 'Chỉ Hợp thể Liên kết trong Giai đoạn Chính 1 hoặc 2 của bạn.'
      : !okMats ? `Cần đủ nguyên liệu ngửa trên sân: ${def.materials.map((id) => getCardDef(id)?.name || id).join(' + ')}.` : 'Đang chờ thao tác khác hoàn tất.';
    out.push({ key: 'DIS_CF', label: 'Hợp thể Liên kết', disabled: true, reason });
    return out;
  }
  if (hasAct('ACTIVATE_EFFECT')) return out;

  const effs = normalizeCardEffects(def);
  const inMain = state.phase === 'M1' || state.phase === 'M2';
  const isMyTurn = state.active === playerIndex;
  const isChainWin = state.pending?.type === 'CHAIN_RESPONSE' && !state.pending.waiting;
  const subs = def.sub || [];

  // Tìm hiệu ứng có thể kích hoạt thủ công ở zone hiện tại
  let targetEff = null;
  if (zone === 'monsters' && card.faceUp) {
    targetEff = effs.find((e) => e.on === 'ignition' || e.on === 'quick');
  } else if (zone === 'spells' && card.faceUp) {
    targetEff = effs.find((e) => e.on === 'ignition');
  } else if (zone === 'hand' && def.kind === 'spell') {
    targetEff = effs.find((e) => e.on === 'activate') || null;
  } else if (zone === 'hand' && def.kind === 'monster') {
    targetEff = effs.find((e) => e.zone === 'hand' || e.zone === 'handOrField') || null;
  } else if (zone === 'hand' && def.kind === 'trap' && def.activatableFromHandIfNoFieldCards) {
    targetEff = effs.find((e) => e.on === 'activate') || null;
  } else if ((zone === 'spells' || zone === 'field') && !card.faceUp) {
    targetEff = effs.find((e) => ['activate', 'oppAttackDeclared', 'oppDirectAttack', 'oppSummon', 'chainRespond'].includes(e.on)) || (def.kind === 'trap' && subs.includes('continuous') ? { on: 'activate', speed: 2, do: [], targets: [] } : null);
  }
  if (!targetEff) return out;

  let reason = null;
  let duplicateEquip = null;
  if (!isOwner && zone === 'monsters') reason = 'Quái này thuộc quyền điều khiển của đồng đội.';
  else if (zone === 'monsters' && isMonsterEffectNegated(card)) reason = 'Hiệu ứng của quái này đang bị vô hiệu hóa đến hết lượt.';
  else if (zone === 'hand' && def.kind === 'trap' && def.activatableFromHandIfNoFieldCards && !playerHasNoFieldCards(state, playerIndex, is2v2)) reason = 'Chỉ kích hoạt từ tay khi bạn không có lá nào trên sân (hoặc úp xuống sân trước).';
  else if (def.kind === 'trap' && (is2v2 ? isTagTrapLocked(state) : isTrapLocked(state))) reason = 'Bị Thạch Nhân Phá Trận cấm kích hoạt mọi lá Bẫy.';
  else if ((zone === 'spells' || zone === 'field') && !card.faceUp && card.setTurn === state.turn && (def.kind === 'trap' || subs.includes('quick'))) reason = 'Bẫy / Phép Tức Thời vừa úp không thể kích hoạt ngay trong lượt này.';
  else if (state.pending && !isChainWin) reason = 'Hoàn tất lựa chọn hiện tại trước khi kích hoạt hiệu ứng khác.';
  else if (targetEff.on === 'ignition' && (!isMyTurn || !inMain)) reason = 'Chỉ kích hoạt trong Giai đoạn Chính 1 hoặc 2 của lượt bạn.';
  else if (zone === 'hand' && def.kind === 'spell' && !subs.includes('quick') && (!isMyTurn || !inMain)) reason = 'Phép Thường/Trang Bị/Môi Trường chỉ dùng trong Giai đoạn Chính 1 hoặc 2 của bạn.';
  else if (zone === 'hand' && def.kind === 'spell' && subs.includes('quick') && !isMyTurn) reason = 'Phép Tức Thời trên tay chỉ dùng trong lượt của bạn (úp xuống để dùng lượt địch).';
  else if (targetEff.on === 'oppAttackDeclared' || targetEff.on === 'oppDirectAttack') reason = 'Chỉ kích hoạt khi đối thủ tuyên bố tấn công.';
  else if (targetEff.on === 'oppSummon') reason = 'Chỉ kích hoạt khi đối thủ vừa Triệu hồi quái phù hợp.';
  else if (targetEff.on === 'chainRespond') reason = 'Chỉ kích hoạt để phản công khi đối thủ vừa kích hoạt lá bài trong chuỗi.';
  else if (checkOptBlocked(state, playerIndex, card, targetEff)) reason = 'Đã dùng hiệu ứng này 1 lần trong lượt.';
  else if (isSummonLockedThisTurn(state, playerIndex) && effectSummonsMonster(targetEff)) reason = 'Hiệu ứng Đàn Trâu Cờ Lau cấm Triệu hồi quái khác trong lượt này.';
  else {
    const resCheck = checkConditionReason(state, playerIndex, targetEff, card, is2v2)
      || checkCostReason(state, playerIndex, targetEff.cost, card, is2v2)
      || checkResolutionReason(state, playerIndex, targetEff, card, zone, is2v2);
    if (resCheck && typeof resCheck === 'object') { reason = resCheck.reason; duplicateEquip = resCheck.duplicateEquip || null; }
    else reason = resCheck || (!isMyTurn && !isChainWin ? 'Chưa đến lượt hoặc chưa đúng thời điểm phản đòn.' : 'Chưa đủ điều kiện kích hoạt.');
  }

  out.push({ key: 'DIS_ACT', label: 'Kích hoạt hiệu ứng', disabled: true, reason, ...(duplicateEquip ? { duplicateEquip } : {}) });
  return out;
}
