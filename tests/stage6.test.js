// Bộ kiểm thử Giai đoạn 6: AI 3 mức (Dễ/Thường/Khó), không đi nước sai luật, không nhìn bài ẩn, BO3 & Side Deck

import { ARCHETYPE_POOLS, DIVINE_BY_ID, STAPLES_BY_ID } from '../js/data/cards.js';
import { DECK_LIMITS, PRESET_DECKS, STARTER_DECK, validateDeck } from '../js/data/decks.js';
import { buildDeck, countCopiesInDeck, getMaxCopiesForCard, validateDeckRules } from '../js/engine/deck_tools.js';
import { cloneState, createCardInstance, maskStateForPlayer } from '../js/engine/state.js';
import { createGame, getLegalActions, isActionLegal, applyAction } from '../js/engine/actions.js';
import { evaluateState } from '../js/ai/evaluate.js';
import { buildAIDeckByDifficulty, chooseAiAction, chooseAiActionFromMasked, createDuelAI } from '../js/ai/ai.js';
import { AI_DECK_TIERS } from '../js/ai/deck_builder.js';
import { computeThreatScore, findLethalAction } from '../js/ai/memory.js';
import { createMatchState, recordGameOutcome, applyAiSideSwap } from '../js/ai/match.js';

function simulateAiVsAi(deck0, deck1, diff0, diff1, seed, maxSteps = 220) {
  let { state } = createGame({ seed, decks: [deck0, deck1], startingPlayer: 0 });
  let steps = 0;

  while (state.winner === null && steps < maxSteps) {
    const actor = state.pending?.player ?? state.active;
    const diff = actor === 0 ? diff0 : diff1;
    const legal = getLegalActions(state, actor);
    const masked = maskStateForPlayer(state, actor);
    const action = chooseAiActionFromMasked(masked, legal, actor, diff);
    if (!action) throw new Error(`AI (${diff}) không tìm được nước đi ở bước ${steps}`);
    if (!isActionLegal(state, action)) {
      throw new Error(`AI (${diff}) đi nước SAI LUẬT: ${JSON.stringify(action)}`);
    }
    state = applyAction(state, action).state;
    steps += 1;
  }
  return { state, steps };
}

export function registerStage6Tests(test, assert) {
  test('AI 3 mức (Dễ, Thường, Khó) đấu tự động nhiều ván: 100% nước đi hợp lệ và không bị treo', () => {
    const pairs = [
      [STARTER_DECK, PRESET_DECKS.co_loa, 'easy', 'easy', 101],
      [PRESET_DECKS.bach_dang, PRESET_DECKS.co_loa, 'normal', 'easy', 202],
      [PRESET_DECKS.tay_son, PRESET_DECKS.bach_dang, 'hard', 'normal', 303]
    ];

    for (const [d0, d1, diff0, diff1, seed] of pairs) {
      const { state, steps } = simulateAiVsAi(d0, d1, diff0, diff1, seed, 180);
      assert.ok(steps >= 10, `Ván ${diff0} vs ${diff1} phải diễn ra thực sự (${steps} bước)`);
      assert.ok(state.turn >= 2, `Ván ${diff0} vs ${diff1} phải tiến triển qua nhiều lượt (đạt lượt ${state.turn})`);
    }
  });

  test('AI tuyệt đối không nhìn bài tay hay bài úp của người chơi (chỉ nhận maskedState)', () => {
    const { state: s0 } = createGame({ seed: 77, decks: [STARTER_DECK, PRESET_DECKS.tay_son], startingPlayer: 0 });
    const maskedForAi = maskStateForPlayer(s0, 1);
    assert.ok(maskedForAi.players[0].hand.every((c) => c.hidden && !c.id));
    assert.equal(typeof evaluateState(maskedForAi, 1), 'number');

    const s1 = applyAction(s0, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const legalAi = getLegalActions(s1, 1);
    const a1 = chooseAiAction(s1, 1, 'hard');
    const a2 = chooseAiActionFromMasked(maskStateForPlayer(s1, 1), legalAi, 1, 'hard');
    assert.deepEqual(a1, a2, 'chooseAiAction phải cho kết quả y hệt khi chỉ cấp maskedState (0 rò rỉ thông tin)');
  });

  test('Đấu 3 ván (Match BO3): tính điểm 2/3, người thua chọn đi trước/sau và AI đổi Side Deck hợp lệ', () => {
    let m = createMatchState({
      opponentId: 'tay_son_marshal',
      playerDeck: STARTER_DECK,
      aiDeck: buildAIDeckByDifficulty('hard', 701),
      isBestOfThree: true
    });
    assert.equal(m.gameNumber, 1);
    assert.equal(m.matchWinner, null);

    // Ván 1: Máy thắng -> người chơi thua (0) được chọn đi trước/sau ở Ván 2
    m = recordGameOutcome(m, 1);
    assert.deepEqual(m.scores, [0, 1]);
    assert.equal(m.gameNumber, 2);
    assert.equal(m.nextStarterChooser, 0);
    assert.equal(m.matchWinner, null);

    // AI đổi bài Side Deck giữa ván vẫn phải hợp lệ 100%
    const sidedAi = applyAiSideSwap(m.aiDeck);
    assert.equal(validateDeck(sidedAi).valid, true, 'Bộ bài AI sau khi đổi Side Deck phải hợp lệ');

    // Ván 2 & 3: Người chơi lội ngược dòng 2-1 -> vô địch trận đấu
    m = recordGameOutcome(m, 0);
    assert.deepEqual(m.scores, [1, 1]);
    assert.equal(m.matchWinner, null);
    m = recordGameOutcome(m, 0);
    assert.deepEqual(m.scores, [2, 1]);
    assert.equal(m.matchWinner, 0);
  });

  test('AI chống lặp vô hạn CANCEL_PENDING khi chọn Hiến tế / Chi phí (không đứng hình hết giờ)', () => {
    const cases = [
      [PRESET_DECKS.tay_son, buildDeck({ archetypeId: 'son_nam_myth' }), 'easy', 'normal', 1003],
      [buildDeck({ archetypeId: 'tay_son' }), buildDeck({ archetypeId: 'thang_long' }), 'easy', 'normal', 1024],
      [buildDeck({ archetypeId: 'co_loa' }), PRESET_DECKS.tay_son, 'normal', 'hard', 1054]
    ];
    for (const [d0, d1, diff0, diff1, seed] of cases) {
      let { state } = createGame({ seed, decks: [d0, d1], startingPlayer: seed % 2 });
      let steps = 0, cancels = 0;
      while (state.winner === null && steps < 260) {
        const actor = state.pending?.player ?? state.active;
        const act = chooseAiAction(state, actor, actor === 0 ? diff0 : diff1);
        assert.ok(act && isActionLegal(state, act), `AI phải luôn chọn nước hợp lệ ở seed ${seed}`);
        if (act.type === 'CANCEL_PENDING') cancels += 1;
        state = applyAction(state, act).state;
        steps += 1;
      }
      assert.equal(cancels, 0, `AI không được rơi vào vòng lặp CANCEL_PENDING ở seed ${seed}`);
      assert.ok(state.winner !== null || state.turn >= 12, `Ván seed ${seed} phải tiến triển mượt (đạt lượt ${state.turn})`);
    }
  });

  test('AI chiến thuật (Thường & Khó): không phí buff lượt 1, không buff trùng tên, chọn hiến tế Lưu Nhân Chú & phá Phép ngửa', () => {
    // 1. Lượt 1 không được phí Hành Quân Thần Tốc (+350 ATK tạm) khi chưa có Battle Phase
    let s1 = cloneState(createGame({ seed: 901, decks: [STARTER_DECK, STARTER_DECK], startingPlayer: 1, skipShuffle: true }).state);
    s1.players[1].monsters[0] = { ...createCardInstance('nghia_quan_lam_son', 1, 'ai_m1'), faceUp: true, position: 'ATK', summonTurn: 1 };
    s1.players[1].hand = [createCardInstance('hanh_quan_than_toc', 1, 'ai_hq')];
    const act1 = chooseAiAction(s1, 1, 'hard');
    assert.ok(act1.type !== 'ACTIVATE_EFFECT', `AI Khó không được phí Hành Quân Thần Tốc ở Lượt 1 (nhận ${act1.type})`);

    // 2. Chọn mục tiêu Thuận Thiên Kiếm #2 -> gắn vào quái CHƯA có Thuận Thiên Kiếm thay vì quái đã gắn
    let s2 = cloneState(s1);
    s2.turn = 3; s2.active = 1; s2.phase = 'M1';
    s2.players[1].monsters[0] = { ...createCardInstance('le_loi', 1, 'ai_ll'), faceUp: true, position: 'ATK', summonTurn: 1, equips: ['eq_old'] };
    s2.players[1].monsters[1] = { ...createCardInstance('nghia_quan_lam_son', 1, 'ai_nq'), faceUp: true, position: 'ATK', summonTurn: 1 };
    s2.players[1].spells[0] = { ...createCardInstance('thuan_thien_kiem', 1, 'eq_old'), faceUp: true, equipTargetUid: 'ai_ll' };
    s2.players[1].pending = null;
    s2.pending = {
      type: 'SELECT_TARGET', player: 1,
      activation: { cardUid: 'eq_new', cardId: 'thuan_thien_kiem', player: 1 },
      validTargetUids: ['ai_ll', 'ai_nq'], count: 1, currentSpecSelected: [], selectedUids: []
    };
    const eqPick = chooseAiAction(s2, 1, 'normal');
    assert.equal(eqPick.targetUid, 'ai_nq', 'AI phải gắn Thuận Thiên Kiếm #2 lên quái chưa có để tránh trùng tên vô ích');

    // 3. Hiến tế thông minh: ưu tiên hiến Lưu Nhân Chú (rút 1 lá khi hiến) thay vì quái 2300 ATK
    let s3 = cloneState(s2);
    s3.players[1].monsters[0] = { ...createCardInstance('le_loi', 1, 'ai_boss'), faceUp: true, position: 'ATK', summonTurn: 1 };
    s3.players[1].monsters[1] = { ...createCardInstance('luu_nhan_chu_lam_son', 1, 'ai_lnc'), faceUp: true, position: 'ATK', summonTurn: 1 };
    s3.pending = { type: 'SELECT_TRIBUTE', player: 1, cardUid: 'c_hand', mode: 'SUMMON', required: 1, selectedUids: [] };
    const tribPick = chooseAiAction(s3, 1, 'hard');
    assert.equal(tribPick.targetUid, 'ai_lnc', 'AI Khó phải ưu tiên hiến tế Lưu Nhân Chú để rút 1 lá');

    // 4. Phá Phép/Bẫy địch: ưu tiên phá Phép Môi Trường ngửa (Rừng Lam Sơn) trước lá úp mù
    let s4 = cloneState(s2);
    s4.players[0].field = { ...createCardInstance('rung_lam_son', 0, 'opp_fld'), faceUp: true };
    s4.players[0].spells[0] = { ...createCardInstance('hao_sau_thanh_cao', 0, 'opp_set'), faceUp: false, setTurn: 1 };
    s4.pending = {
      type: 'SELECT_TARGET', player: 1,
      activation: { cardUid: 'tkd1', cardId: 'tap_kich_dem', player: 1 },
      validTargetUids: ['opp_set', 'opp_fld'], count: 1, currentSpecSelected: [], selectedUids: []
    };
    const rmPick = chooseAiAction(s4, 1, 'hard');
    assert.equal(rmPick.targetUid, 'opp_fld', 'AI Khó phải ưu tiên phá Rừng Lam Sơn ngửa thay vì đoán mù lá úp');
  });

  test('Factory createDuelAI 4 tầng (easy|medium|hard|challenge), threatScore, lethalCheck & Side Deck thích ứng', () => {
    const chalDeck = buildAIDeckByDifficulty('challenge', 9090);
    for (const diff of ['easy', 'medium', 'hard', 'challenge']) {
      const bot = createDuelAI(diff);
      assert.equal(bot.difficulty, diff);
      let { state } = createGame({ seed: 555, decks: [STARTER_DECK, chalDeck], startingPlayer: 0 });
      for (let i = 0; i < 16 && state.winner === null; i++) {
        const actor = state.pending?.player ?? state.active;
        const act = bot.chooseAction(state, actor);
        assert.ok(act && isActionLegal(state, act), `createDuelAI(${diff}) phải đi nước hợp lệ`);
        const res = applyAction(state, act);
        bot.observe(maskStateForPlayer(res.state, 1), 1, res.events);
        state = res.state;
      }
    }
    assert.equal(createDuelAI('normal').difficulty, 'medium', 'createDuelAI(normal) phải tương thích ngược về medium');

    // Kiểm tra threatScore & sự khác biệt giữ Bẫy Phản Công giữa Dễ vs Khó/Thử thách
    let cs = cloneState(createGame({ seed: 808, decks: [STARTER_DECK, chalDeck], startingPlayer: 0, skipShuffle: true }).state);
    cs.turn = 3; cs.active = 0; cs.phase = 'M1';
    cs.players[1].spells[0] = { ...createCardInstance('pha_tran_than_phao', 1, 'ai_ct'), faceUp: false, setTurn: 1 };
    cs.players[1].hand = [createCardInstance('nghia_quan_lam_son', 1, 'ai_h1')];
    const weakLink = { linkNumber: 1, player: 0, cardId: 'ke_nghi_binh', speed: 2 };
    const bossLink = { linkNumber: 1, player: 0, cardId: 'dung_hop_hao_khi', speed: 1 };
    assert.ok(computeThreatScore(cs, 1, bossLink) > computeThreatScore(cs, 1, weakLink), 'Dung Hợp Hào Khí phải có threatScore cao hơn Kế Nghi Binh');
    cs.chain = [weakLink];
    cs.pending = { type: 'CHAIN_RESPONSE', player: 1, activator: 0, passedCount: 0, minSpeed: 3, context: { event: 'CHAIN' } };
    const easyResp = createDuelAI('easy').chooseAction(cs, 1);
    const chalResp = createDuelAI('challenge').chooseAction(cs, 1);
    assert.equal(easyResp.type, 'ACTIVATE_EFFECT', 'Tầng 1 (Dễ) dễ kích hoạt Bẫy Phản Công sớm vào phép đe dọa thấp');
    assert.equal(chalResp.type, 'PASS_CHAIN', 'Tầng 4 (Thử thách) giữ Bẫy Phản Công trước lá đe dọa thấp');

    // Lethal check phát hiện đòn kết liễu trực tiếp trong BP
    let ls = cloneState(cs);
    ls.pending = null; ls.chain = []; ls.active = 1; ls.phase = 'BP'; ls.players[0].lp = 1500;
    ls.players[0].monsters = [null, null, null, null, null];
    ls.players[1].monsters[0] = { ...createCardInstance('tran_hung_dao', 1, 'ai_thd'), faceUp: true, position: 'ATK', summonTurn: 1, attacked: false };
    const lethal = findLethalAction(maskStateForPlayer(ls, 1), getLegalActions(ls, 1), 1);
    assert.equal(lethal?.type, 'DECLARE_ATTACK', 'findLethalAction phải nhận diện đòn đánh trực tiếp kết liễu');

    // Side Deck thích ứng của Thử thách dùng swapWithSideDeck giữ đúng maxCopies, maxDivine & 40 lá
    const swapped = applyAiSideSwap(chalDeck, 'challenge', { backrowPlays: 4, specialSummons: 3, fieldPlays: 2, trapTriggers: 3 });
    assert.equal(swapped.main.length, chalDeck.main.length, 'Đổi Side Deck giữ nguyên 40 lá Main');
    assert.equal(swapped.side.length, chalDeck.side.length, 'Đổi Side Deck giữ nguyên kích thước Side');
    assert.equal(validateDeckRules(swapped).valid, true, 'Bộ bài sau swapWithSideDeck phải hợp lệ chuẩn deck_tools');
  });

  test('buildAIDeckByDifficulty: random Archetype đúng trần 4 tầng, không trộn Staples/Divine, hợp lệ validateDeck & khóa BO3', () => {
    const poolSnapshot = Object.fromEntries(Object.entries(ARCHETYPE_POOLS).map(([k, v]) => [k, v.length]));
    const seenByTier = { easy: new Set(), medium: new Set(), hard: new Set(), challenge: new Set() };
    let chalDivineCount = 0;

    for (const tier of ['easy', 'medium', 'hard', 'challenge']) {
      const cfg = AI_DECK_TIERS[tier];
      for (let i = 0; i < 24; i++) {
        const d = buildAIDeckByDifficulty(tier, 31000 + i * 97);
        seenByTier[tier].add(d.archetypeId);
        assert.ok(cfg.archetypes.includes(d.archetypeId), `Archetype ${d.archetypeId} phải thuộc pool của tầng ${tier}`);
        assert.equal(validateDeck(d).valid, true, `buildAIDeckByDifficulty(${tier}, seed ${i}) phải đạt validateDeck`);
        assert.equal(validateDeckRules(d).valid, true, `buildAIDeckByDifficulty(${tier}, seed ${i}) phải đạt validateDeckRules`);
        assert.ok(d.stapleCount >= cfg.stapleRange[0] && d.stapleCount <= cfg.stapleRange[1], `stapleCount tầng ${tier} phải nằm trong biên`);
        assert.ok(d.extraCount >= cfg.extraRange[0] && d.extraCount <= cfg.extraRange[1], `extraCount tầng ${tier} phải nằm trong biên`);

        const mainNegates = d.main.filter((id) => STAPLES_BY_ID[id]?.stapleRole === 'negate').length;
        if (tier === 'hard') assert.ok(mainNegates <= 1, `Tầng hard chỉ được tối đa 1 lá negate trong Main (nhận ${mainNegates})`);
        if (tier === 'easy') assert.equal(mainNegates, 0, 'Tầng easy không dùng lá negate');

        const allIds = [...d.main, ...d.extra, ...d.side];
        if (!d.includeDivine) {
          assert.equal(allIds.some((id) => Boolean(DIVINE_BY_ID[id])), false, `Không được rò rỉ DIVINE_CARDS khi includeDivine=false (${tier})`);
        } else {
          chalDivineCount += 1;
        }
        for (const id of new Set(allIds)) {
          assert.ok(countCopiesInDeck(d, id) <= getMaxCopiesForCard(id), `Lá ${id} vượt trần maxCopies/maxDivinePerDeck`);
        }
      }
      assert.ok(seenByTier[tier].size >= 2, `Tầng ${tier} phải random ra nhiều Archetype khác nhau`);
    }
    assert.ok(chalDivineCount >= 1 && chalDivineCount < 24, `Tầng challenge hỗ trợ includeDivine xác suất thấp (gặp ${chalDivineCount}/24)`);

    // Xác nhận ARCHETYPE_POOLS không hề bị trộn UNIVERSAL_STAPLES hay bị chỉnh sửa
    for (const [k, list] of Object.entries(ARCHETYPE_POOLS)) {
      assert.equal(list.length, poolSnapshot[k], `ARCHETYPE_POOLS[${k}] không được bị biến đổi`);
      assert.equal(list.some((c) => Boolean(STAPLES_BY_ID[c.id]) || Boolean(DIVINE_BY_ID[c.id])), false, `ARCHETYPE_POOLS[${k}] không được chứa Staples/Divine`);
    }

    // Khóa cố định 1 Archetype suốt trận BO3 ngay cả sau khi đổi Side Deck giữa ván
    let m = createMatchState({ opponentId: 'dai_viet_challenge', difficulty: 'challenge', playerDeck: STARTER_DECK, seed: 424242 });
    const lockedArch = m.lockedArchetypeId;
    assert.ok(lockedArch, 'Trận BO3 mới phải khóa sẵn lockedArchetypeId');
    m = recordGameOutcome(m, 0);
    m = { ...m, aiDeck: applyAiSideSwap(m.aiDeck, 'challenge', { backrowPlays: 3, specialSummons: 2 }) };
    assert.equal(m.aiDeck.archetypeId, lockedArch, 'Đổi Side Deck giữa ván BO3 phải giữ nguyên Archetype đã khóa');
    assert.equal(validateDeck(m.aiDeck).valid, true, 'Bộ bài sau Side Deck BO3 vẫn hợp lệ 100%');
    assert.ok(DECK_LIMITS.maxCopies === 3);
  });
}
