// Kiểm thử GĐ5 & GĐ6 (mục 6.4): 16 bộ mẫu Deck Builder & buildAIDeckByDifficulty với 500 seed/độ khó (2000 bộ bài)

import { ARCHETYPE_IDS, ARCHETYPE_POOLS, DIVINE_BY_ID, STAPLES_BY_ID, getCardDef, isExtraDeckCard } from '../js/data/cards.js';
import { PRESET_DECKS, validateDeck } from '../js/data/decks.js';
import { DECK_LIMITS, getMaxCopiesForCard, validateDeckRules } from '../js/engine/deck_tools.js';
import { deckSatisfiesMaterial } from '../js/engine/hac_long_rules.js';
import { AI_DECK_TIERS, buildAIDeckByDifficulty } from '../js/ai/deck_builder.js';

export function registerBattleCityDeckTests(test, assert) {
  test('GĐ5: Đủ 18 bộ mẫu Deck Builder (gồm Thần Phù, Bạch Long, Hảo Hán, Âm Ty, Ngũ Hành, Ngũ Linh), mọi bộ hợp lệ', () => {
    for (const archId of ARCHETYPE_IDS) {
      const preset = PRESET_DECKS[archId];
      assert.ok(preset, `Thiếu bộ mẫu cho archetype ${archId}`);
      assert.equal(validateDeck(preset).valid, true, `Bộ mẫu ${archId} phải hợp lệ`);
      assert.ok(preset.main.length >= DECK_LIMITS.mainMin && preset.main.length <= DECK_LIMITS.mainMax);
      assert.ok(preset.extra.length <= DECK_LIMITS.extraMax);
      assert.ok(preset.side.length <= DECK_LIMITS.sideMax);
    }
    // Kiểm tra lá lõi các archetype mới
    assert.ok(PRESET_DECKS.long_co.main.includes('xa_co_than_no') && PRESET_DECKS.long_co.main.includes('long_dau_co') && PRESET_DECKS.long_co.main.includes('thiet_giap_xa'));
    for (const id of ['so_sinh_tu_d', 'tu_phu_e', 'tu_phu_a', 'tu_phu_t', 'tu_phu_h']) {
      assert.ok(PRESET_DECKS.am_ty.main.includes(id), `Bộ mẫu am_ty phải có đủ ${id}`);
    }
    assert.ok(PRESET_DECKS.than_phu.main.includes('phap_su_nguyen_minh_khong') && PRESET_DECKS.than_phu.main.includes('tu_thach_hop_the'));
    assert.ok(PRESET_DECKS.hao_han.main.includes('thach_nhan_pha_tran') && PRESET_DECKS.hao_han.main.includes('ong_but_thoi_gian'));
  });

  test('GĐ6 (mục 6.4): buildAIDeckByDifficulty 500 seed × 4 tầng = 2000 bộ bài hợp lệ, đúng pool/staple/extra/Divine & tất định', () => {
    const SEEDS_PER_TIER = 500;
    const poolBefore = Object.fromEntries(Object.entries(ARCHETYPE_POOLS).map(([k, v]) => [k, v.length]));

    for (const tier of ['easy', 'medium', 'hard', 'challenge']) {
      const cfg = AI_DECK_TIERS[tier];
      let divineHits = 0;

      for (let i = 0; i < SEEDS_PER_TIER; i++) {
        const seed = 70000 + i * 31 + (tier.charCodeAt(0) * 13);
        const d = buildAIDeckByDifficulty(tier, seed);

        // Kiểm tra cấu trúc trả về & tính tất định ở mẫu đại diện
        if (i < 5) {
          const again = buildAIDeckByDifficulty(tier, seed);
          assert.deepEqual(d, again, `Cùng tier=${tier} và seed=${seed} phải ra đúng cùng 1 bộ bài`);
        }
        assert.equal(d.seed, seed);
        assert.ok(cfg.archetypes.includes(d.archetypeId), `Archetype ${d.archetypeId} phải nằm trong pool ${tier}`);
        assert.equal(validateDeck(d).valid, true, `validateDeck lỗi ở tier=${tier}, seed=${seed}`);
        assert.equal(validateDeckRules(d).valid, true, `validateDeckRules lỗi ở tier=${tier}, seed=${seed}`);

        // Kiểm tra số lá Staple thực tế trong Main khớp biên tầng
        const actualMainStaples = d.main.filter((id) => Boolean(STAPLES_BY_ID[id])).length;
        assert.ok(
          actualMainStaples >= cfg.stapleRange[0] && actualMainStaples <= cfg.stapleRange[1],
          `Tầng ${tier} (seed ${seed}, arch ${d.archetypeId}): số Staple thực tế=${actualMainStaples}, ngoài biên [${cfg.stapleRange}]`
        );

        // Kiểm tra maxNegates ở hard (tối đa 1) và easy (0)
        const mainNegates = d.main.filter((id) => STAPLES_BY_ID[id]?.stapleRole === 'negate').length;
        if (tier === 'easy') assert.equal(mainNegates, 0, `easy không được dùng negate (seed ${seed})`);
        if (tier === 'hard') assert.ok(mainNegates <= 1, `hard tối đa 1 negate trong Main (nhận ${mainNegates}, seed ${seed})`);

        // Kiểm tra Extra Deck <= extraCount và mọi lá Extra đều triệu hồi được (đủ nguyên liệu trong Main)
        assert.ok(d.extra.length <= d.extraCount, `Extra Deck (${d.extra.length}) không vượt extraCount (${d.extraCount})`);
        const mainSet = new Set(d.main);
        for (const exId of d.extra) {
          const exDef = getCardDef(exId);
          assert.ok(isExtraDeckCard(exId), `${exId} phải là Extra Deck`);
          assert.ok((exDef.materials || []).every((m) => deckSatisfiesMaterial(d.main, m)), `Extra ${exId} thiếu nguyên liệu trong Main (seed ${seed})`);
        }

        // Kiểm tra DIVINE_CARDS: cấm hoàn toàn khi includeDivine=false, cấm Liễu Hạnh trong AI deck, tối đa 1 lá Thần
        const allIds = [...d.main, ...d.extra, ...d.side];
        const divineInDeck = allIds.filter((id) => Boolean(DIVINE_BY_ID[id]));
        assert.equal(divineInDeck.includes('lieu_hanh_thanh_mau'), false, 'Không đưa Liễu Hạnh vào deck AI');
        if (!d.includeDivine) {
          assert.equal(divineInDeck.length, 0, `Rò rỉ DIVINE_CARDS khi includeDivine=false (${tier}, seed ${seed})`);
        } else {
          assert.equal(tier, 'challenge', 'Chỉ tầng challenge mới được có lá Thần');
          assert.equal(divineInDeck.length, 1, `Challenge chỉ mang đúng 1 lá Thần (nhận ${divineInDeck.length})`);
          divineHits += 1;
        }

        // Kiểm tra không vượt getMaxCopiesForCard cho bất kỳ lá nào
        const counts = {};
        for (const id of allIds) counts[id] = (counts[id] || 0) + 1;
        for (const [id, cnt] of Object.entries(counts)) {
          assert.ok(cnt <= getMaxCopiesForCard(id), `Lá ${id} vượt giới hạn copy (${cnt}/${getMaxCopiesForCard(id)})`);
        }
      }

      if (tier === 'challenge') {
        assert.ok(divineHits > 30 && divineHits < 130, `Tỷ lệ Thần ở challenge (~15% / 500 seed) phải hợp lý (nhận ${divineHits}/500)`);
      }
    }

    // Xác nhận UNIVERSAL_STAPLES không bị trộn vào ARCHETYPE_POOLS
    for (const [archId, list] of Object.entries(ARCHETYPE_POOLS)) {
      assert.equal(list.length, poolBefore[archId], `ARCHETYPE_POOLS.${archId} không được bị thay đổi`);
      assert.equal(list.some((c) => Boolean(STAPLES_BY_ID[c.id]) || Boolean(DIVINE_BY_ID[c.id])), false, `Không trộn Staple/Divine vào ${archId}`);
    }
  });
}
