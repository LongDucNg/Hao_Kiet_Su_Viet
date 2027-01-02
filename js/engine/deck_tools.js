// Công cụ tạo & kiểm tra Bộ bài thuần Engine: buildDeck (16 archetype + coreCards + archetype phụ), swapWithSideDeck, maxCopies

import { ARCHETYPE_POOLS, DIVINE_CARDS, UNIVERSAL_STAPLES, getCardDef, isDivineCard, isExtraDeckCard } from '../data/cards.js';
import { ARCHETYPE_CORE_CARDS, SUPPORT_EXCLUDED_IDS } from '../data/archetype_cores.js';
import { ARCHETYPE_LABELS } from '../data/taxonomy.js';
import { deckSatisfiesMaterial, findMaterialCardIdForDeck } from './hac_long_rules.js';

export const DECK_LIMITS = Object.freeze({
  mainMin: 40, mainMax: 60, extraMax: 15, sideMax: 15, maxCopies: 3, maxDivinePerDeck: 1
});

export function getMaxCopiesForCard(cardId) {
  const def = getCardDef(cardId);
  if (Number.isFinite(def?.maxCopies)) return def.maxCopies;
  return isDivineCard(cardId) ? DECK_LIMITS.maxDivinePerDeck : DECK_LIMITS.maxCopies;
}

export function cloneDeck(deck) {
  return {
    id: deck?.id || 'custom',
    archetypeId: deck?.archetypeId || null,
    supportArchetypeId: deck?.supportArchetypeId || null,
    name: deck?.name || 'Bộ bài tùy chỉnh',
    nameEn: deck?.nameEn || deck?.name || 'Custom Deck',
    main: Array.isArray(deck?.main) ? deck.main.slice() : [],
    extra: Array.isArray(deck?.extra) ? deck.extra.slice() : [],
    side: Array.isArray(deck?.side) ? deck.side.slice() : []
  };
}

export function countCopiesInDeck(deck, cardId) {
  let total = 0;
  for (const zone of ['main', 'extra', 'side']) {
    for (const id of deck?.[zone] || []) if (id === cardId) total += 1;
  }
  return total;
}

export function removeCardFromDeck(deck, zone, cardId) {
  const next = cloneDeck(deck);
  const idx = (next[zone] || []).indexOf(cardId);
  if (idx === -1) return { ok: false, deck };
  next[zone].splice(idx, 1);
  return { ok: true, deck: next };
}

export function ownsDeckCopies(deck, ownedCounts) {
  if (!ownedCounts) return true;
  const seen = new Set();
  for (const z of ['main', 'extra', 'side']) {
    for (const id of deck?.[z] || []) {
      if (seen.has(id)) continue;
      seen.add(id);
      if (countCopiesInDeck(deck, id) > (ownedCounts[id] || 0)) return false;
    }
  }
  return true;
}

export function swapWithSideDeck(deck, fromZone, cardId) {
  if (!['main', 'extra', 'side'].includes(fromZone)) return { ok: false, code: 'INVALID_ZONE', error: 'Vùng bài không hợp lệ.', deck };
  const def = getCardDef(cardId);
  if (!def) return { ok: false, code: 'UNKNOWN_CARD', error: 'Không tìm thấy lá bài.', deck };

  const next = cloneDeck(deck);
  const isExtra = isExtraDeckCard(cardId);
  const toZone = fromZone === 'side' ? (isExtra ? 'extra' : 'main') : 'side';
  const idx = next[fromZone].indexOf(cardId);
  if (idx === -1) return { ok: false, code: 'NOT_FOUND', error: 'Không tìm thấy lá cần đổi.', deck };

  if (toZone === 'main' && isExtra) return { ok: false, code: 'WRONG_ZONE', error: 'Quái Dung hợp không thể vào Bộ bài Chính.', deck };
  if (toZone === 'extra' && !isExtra) return { ok: false, code: 'WRONG_ZONE', error: 'Chỉ quái Dung hợp được vào Bộ bài Phụ.', deck };

  const maxAllowed = getMaxCopiesForCard(cardId);
  if (countCopiesInDeck(next, cardId) > maxAllowed) return { ok: false, code: 'MAX_COPIES', error: `Lá bài vượt giới hạn ${maxAllowed} bản.`, deck };
  if (toZone === 'side' && next.side.length >= DECK_LIMITS.sideMax) return { ok: false, code: 'ZONE_FULL', error: `Bộ bài Dự bị đã đầy (${DECK_LIMITS.sideMax} lá).`, deck };
  if (toZone === 'extra' && next.extra.length >= DECK_LIMITS.extraMax) return { ok: false, code: 'ZONE_FULL', error: `Bộ bài Phụ đã đầy (${DECK_LIMITS.extraMax} lá).`, deck };
  if (toZone === 'main' && next.main.length >= DECK_LIMITS.mainMax) return { ok: false, code: 'ZONE_FULL', error: `Bộ bài Chính đã đầy (${DECK_LIMITS.mainMax} lá).`, deck };

  next[fromZone].splice(idx, 1);
  next[toZone].push(cardId);
  return { ok: true, code: null, error: null, deck: next };
}

export function validateDeckRules(deck) {
  const errors = [];
  const main = Array.isArray(deck?.main) ? deck.main : [];
  const extra = Array.isArray(deck?.extra) ? deck.extra : [];
  const side = Array.isArray(deck?.side) ? deck.side : [];

  if (main.length < DECK_LIMITS.mainMin || main.length > DECK_LIMITS.mainMax) errors.push({ code: 'MAIN_SIZE', count: main.length });
  if (extra.length > DECK_LIMITS.extraMax) errors.push({ code: 'EXTRA_SIZE', count: extra.length });
  if (side.length > DECK_LIMITS.sideMax) errors.push({ code: 'SIDE_SIZE', count: side.length });

  const counts = {};
  for (const [zoneKey, ids] of [['main', main], ['extra', extra], ['side', side]]) {
    for (const id of ids) {
      const def = getCardDef(id);
      if (!def) { errors.push({ code: 'UNKNOWN_CARD', id, zone: zoneKey }); continue; }
      const isExtra = isExtraDeckCard(id);
      if (zoneKey === 'main' && isExtra) errors.push({ code: 'FUSION_IN_MAIN', id });
      if (zoneKey === 'extra' && !isExtra) errors.push({ code: 'NON_FUSION_IN_EXTRA', id });
      counts[id] = (counts[id] || 0) + 1;
      const limit = getMaxCopiesForCard(id);
      if (counts[id] === limit + 1) errors.push({ code: isDivineCard(id) ? 'MAX_DIVINE' : 'MAX_COPIES', id, limit });
    }
  }
  return { valid: errors.length === 0, errors };
}

const STAPLE_ROLE_ORDER = ['removal', 'draw', 'negate', 'recovery', 'defense'];
const STAPLE_PRIORITY = Object.freeze({
  cuong_phong_quet_trai: 104, phan_kich_than_toc: 102, loi_dinh_dot_kich: 100, chieu_hien_dai_si: 98, hoi_sinh_hao_kiet: 96, hon_thieng_song_nui: 94,
  luu_day_ngoai_xam: 92, chan_dung_tien_quan: 90, tap_kich_dem: 86, hao_sau_thanh_cao: 84,
  thien_menh_chieu: 80, ke_nghi_binh: 76, pha_tran_than_phao: 74, doat_luong_thao: 68, hoa_cong_pha_trai: 55
});

function scoreSupportSynergy(primaryId, candidateId, optimizeCurve = false) {
  const pPool = ARCHETYPE_POOLS[primaryId] || [];
  const cPool = ARCHETYPE_POOLS[candidateId] || [];
  const pEls = new Set(pPool.filter((c) => c.kind === 'monster').map((c) => c.element));
  const pTribes = new Set(pPool.flatMap((c) => c.tribe || []));
  let score = 0, playableCount = 0, lowMonsters = 0, lv4AtkSum = 0;
  for (const c of cPool) {
    if (isExtraDeckCard(c.id) || SUPPORT_EXCLUDED_IDS.has(c.id)) continue;
    playableCount += getMaxCopiesForCard(c.id);
    if (c.kind === 'monster' && !c.specialSummonOnly && c.level <= 4) {
      lowMonsters += 1;
      lv4AtkSum += (c.atk || 0);
    }
    if (pEls.has(c.element)) score += 3;
    if ((c.tribe || []).some((t) => pTribes.has(t))) score += 4;
  }
  const avgLv4Atk = lowMonsters > 0 ? lv4AtkSum / lowMonsters : 0;
  return score + lowMonsters * 3 + Math.min(24, playableCount) + (optimizeCurve ? avgLv4Atk * 0.035 : 0);
}

function selectSupportArchetypes(primaryId, candidateIds, preferredSupportId = null, optimizeCurve = false) {
  const others = (candidateIds || Object.keys(ARCHETYPE_POOLS)).filter((id) => id !== primaryId && ARCHETYPE_POOLS[id]);
  const ranked = others.slice().sort((a, b) => scoreSupportSynergy(primaryId, b, optimizeCurve) - scoreSupportSynergy(primaryId, a, optimizeCurve) || a.localeCompare(b));
  if (preferredSupportId && others.includes(preferredSupportId)) {
    return [preferredSupportId, ...ranked.filter((id) => id !== preferredSupportId)];
  }
  return ranked;
}

const CONDITIONAL_SINGLETONS = new Set([
  'binh_ngo_dai_cao', 'than_phu_cong_kich', 'ngan_mui_phi_dao', 'bao_liet_long_tuc',
  'sao_goi_rong', 'thanh_giong_hien_linh', 'le_te_tan_vien', 'doc_trung_diet_binh',
  'hang_quan_tai', 'so_sinh_tu_d', 'banh_xe_luan_hoi'
]);

export function buildDeck({
  archetypeId = 'lam_son', supportArchetypeId = null, supportPoolIds = null, useStaples = true, stapleCount = 8,
  extraCount = 4, includeDivine = false, divineCardId = null, stapleRoles = STAPLE_ROLE_ORDER,
  maxNegates = Infinity, optimizeCurve = false, maxHighMonsters = 99, excludeCardIds = null
} = {}) {
  const excludedSet = excludeCardIds instanceof Set ? excludeCardIds : (Array.isArray(excludeCardIds) ? new Set(excludeCardIds) : null);
  const pool = ARCHETYPE_POOLS[archetypeId] || ARCHETYPE_POOLS.lam_son;
  const label = ARCHETYPE_LABELS[archetypeId] || ARCHETYPE_LABELS.lam_son;
  const deck = { id: `build_${archetypeId}`, archetypeId, supportArchetypeId: null, name: label.vi, nameEn: label.en, main: [], extra: [], side: [] };
  const counts = {};
  let highMonCount = 0;
  const isHighMon = (d) => Boolean(d && d.kind === 'monster' && !isExtraDeckCard(d.id) && (d.level >= 5 || d.specialSummonOnly));
  const copyCap = (id) => {
    const hardMax = getMaxCopiesForCard(id);
    if (!optimizeCurve) return hardMax;
    const d = getCardDef(id);
    if (!d) return hardMax;
    if (CONDITIONAL_SINGLETONS.has(id)) return Math.min(hardMax, 1);
    if (d.kind === 'monster' && d.level >= 7 && id !== 'bach_long_giang') return Math.min(hardMax, 1);
    if (d.kind === 'monster' && d.level >= 5) return Math.min(hardMax, 2);
    if (d.kind === 'monster' && d.level <= 4 && (d.atk || 0) <= 1300 && (d.def || 0) <= 1500) return Math.min(hardMax, 1);
    if (d.kind === 'monster' && d.level <= 4 && (d.atk || 0) <= 1500 && (d.def || 0) <= 1700) return Math.min(hardMax, 2);
    return hardMax;
  };
  const canAdd = (id, respectCap = true) => {
    if (excludedSet?.has(id)) return false;
    const lim = respectCap ? copyCap(id) : getMaxCopiesForCard(id);
    if ((counts[id] || 0) >= lim) return false;
    if (respectCap && optimizeCurve && !isDivineCard(id) && isHighMon(getCardDef(id)) && highMonCount >= maxHighMonsters) return false;
    return true;
  };
  const push = (zone, id, maxMain = DECK_LIMITS.mainMin, respectCap = true) => {
    const d = getCardDef(id);
    if (!d || !canAdd(id, respectCap)) return false;
    if (zone === 'main' && (isExtraDeckCard(id) || deck.main.length >= maxMain)) return false;
    if (zone === 'extra' && (!isExtraDeckCard(id) || deck.extra.length >= Math.min(extraCount, DECK_LIMITS.extraMax))) return false;
    deck[zone].push(id); counts[id] = (counts[id] || 0) + 1;
    if (zone === 'main' && isHighMon(d)) highMonCount += 1;
    return true;
  };

  // 1. Extra Deck từ archetype chính (chỉ nạp lá có nguyên liệu hợp lệ, không nhét lá vô dụng)
  const archExtra = pool.filter((c) => isExtraDeckCard(c.id));
  const extraTarget = Math.max(0, Math.min(extraCount, DECK_LIMITS.extraMax));
  for (let round = 0; round < DECK_LIMITS.maxCopies && deck.extra.length < extraTarget; round++) {
    for (const c of archExtra) { if (deck.extra.length >= extraTarget) break; push('extra', c.id); }
  }

  // 2. Lá lõi (coreCards) & nguyên liệu cho Extra Deck của archetype chính
  const divineReserved = includeDivine ? (divineCardId ? 1 : DIVINE_CARDS.length) : 0;
  const stapleTarget = useStaples && stapleCount > 0 ? Math.min(stapleCount, 18) : 0;
  const mainCapBeforeStaples = Math.max(20, DECK_LIMITS.mainMin - stapleTarget - divineReserved);

  const hasNonContactFusion = deck.extra.some((id) => !getCardDef(id)?.contactFusion);
  if (hasNonContactFusion) {
    push('main', 'dung_hop_hao_khi', mainCapBeforeStaples);
    push('main', 'dung_hop_hao_khi', mainCapBeforeStaples);
  }
  for (const exId of [...new Set(deck.extra)]) {
    const mats = getCardDef(exId)?.materials || [];
    for (const mSpec of mats) {
      const mId = findMaterialCardIdForDeck(mSpec, pool);
      if (mId) push('main', mId, mainCapBeforeStaples);
    }
  }
  const coreIds = ARCHETYPE_CORE_CARDS[archetypeId] || [];
  for (const id of coreIds) push('main', id, mainCapBeforeStaples);
  // Nhân bản thêm lá lõi quái cấp 1-4 để ổn định nhịp đánh & hiến tế
  for (const id of coreIds) {
    const d = getCardDef(id);
    if (d?.kind === 'monster' && d.level <= 4 && !d.specialSummonOnly) push('main', id, mainCapBeforeStaples);
  }

  // 3. Lá còn lại của archetype chính (ưu tiên quái Lv1-4 trước khi nạp bài phụ trợ/cấp cao)
  const archMain = pool.filter((c) => !isExtraDeckCard(c.id)).slice().sort((a, b) => {
    const ra = a.kind === 'monster' && !a.specialSummonOnly && a.level <= 4 ? 0 : (a.kind === 'monster' ? 2 : 1);
    const rb = b.kind === 'monster' && !b.specialSummonOnly && b.level <= 4 ? 0 : (b.kind === 'monster' ? 2 : 1);
    return ra - rb || (b.atk || 0) - (a.atk || 0);
  });
  for (let copy = 0; copy < DECK_LIMITS.maxCopies && deck.main.length < mainCapBeforeStaples; copy++) {
    for (const c of archMain) { if (deck.main.length >= mainCapBeforeStaples) break; push('main', c.id, mainCapBeforeStaples); }
  }
  // Đảm bảo lá tìm kiếm đặc thù luôn có mục tiêu hợp lệ
  if (deck.main.includes('tho_ren_duc_kiem')) for (const id of ['thuan_thien_kiem', 'binh_thu_yeu_luoc']) push('main', id, mainCapBeforeStaples);
  if (deck.main.includes('dao_duy_tu_hien_si')) for (const id of ['trong_tran', 'hich_tuong_si']) push('main', id, mainCapBeforeStaples);
  if (deck.main.includes('an_duong_vuong_au_lac')) push('main', 'thanh_co_loa', mainCapBeforeStaples);

  // 4. Bộ độc lập Hệ Thần (chỉ 1 lá theo divineCardId khi AI challenge, hoặc đủ 4 lá khi người chơi chọn preset Divine)
  if (includeDivine) {
    if (divineCardId) push('main', divineCardId, DECK_LIMITS.mainMin, false);
    else for (const d of DIVINE_CARDS) push('main', d.id, DECK_LIMITS.mainMin, false);
  }

  // 5. Đủ đúng stapleTarget lá từ UNIVERSAL_STAPLES (theo stapleRoles & giới hạn maxNegates)
  if (stapleTarget > 0) {
    let added = 0, negatesAdded = 0;
    const roles = Array.isArray(stapleRoles) && stapleRoles.length ? stapleRoles : STAPLE_ROLE_ORDER;
    for (let pass = 0; pass < 6 && added < stapleTarget; pass++) {
      for (const role of roles) {
        if (added >= stapleTarget || (role === 'negate' && negatesAdded >= maxNegates)) continue;
        const cands = UNIVERSAL_STAPLES.filter((s) => s.stapleRole === role).slice()
          .sort((a, b) => optimizeCurve ? ((STAPLE_PRIORITY[b.id] || 50) - (STAPLE_PRIORITY[a.id] || 50)) : 0);
        const pick = cands[pass % cands.length];
        if (pick && push('main', pick.id, DECK_LIMITS.mainMin, false)) { added += 1; if (role === 'negate') negatesAdded += 1; }
      }
    }
  }

  // 6. Nếu Main chưa đủ 40 lá: bổ sung từ MỘT archetype phụ đồng pool (chọn theo độ hợp Hệ/Tộc/combo, loại bỏ lá chết)
  if (deck.main.length < DECK_LIMITS.mainMin) {
    const rankedSupports = selectSupportArchetypes(archetypeId, supportPoolIds, supportArchetypeId, optimizeCurve);
    for (const supId of rankedSupports) {
      if (deck.main.length >= DECK_LIMITS.mainMin) break;
      const supCards = (ARCHETYPE_POOLS[supId] || []).filter((c) => !isExtraDeckCard(c.id) && !SUPPORT_EXCLUDED_IDS.has(c.id));
      // Ưu tiên quái cấp 1-4 trước để đủ lực hiến tế (đặc biệt khi có Thần Minh)
      supCards.sort((a, b) => ((a.kind === 'monster' && a.level <= 4 ? 0 : 1) - (b.kind === 'monster' && b.level <= 4 ? 0 : 1)) || ((b.atk || 0) - (a.atk || 0)));
      let usedThisSupport = false;
      for (let copy = 0; copy < DECK_LIMITS.maxCopies && deck.main.length < DECK_LIMITS.mainMin; copy++) {
        for (const c of supCards) {
          if (deck.main.length >= DECK_LIMITS.mainMin) break;
          if (push('main', c.id, DECK_LIMITS.mainMin)) usedThisSupport = true;
        }
      }
      if (usedThisSupport && !deck.supportArchetypeId) deck.supportArchetypeId = supId;
    }
  }

  // 7. Nếu vẫn còn slot Extra và archetype phụ có Fusion dùng được với nguyên liệu đã có trong Main, nạp thêm tối đa extraTarget
  if (deck.extra.length < extraTarget && deck.supportArchetypeId) {
    const mainSet = new Set(deck.main);
    const supExtras = (ARCHETYPE_POOLS[deck.supportArchetypeId] || []).filter((c) => isExtraDeckCard(c.id));
    for (const ex of supExtras) {
      if (deck.extra.length >= extraTarget) break;
      const matsOk = (ex.materials || []).every((m) => deckSatisfiesMaterial(deck.main, m));
      if (matsOk && (ex.contactFusion || mainSet.has('dung_hop_hao_khi'))) push('extra', ex.id);
    }
  }

  return deck;
}
