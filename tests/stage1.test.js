// Bộ kiểm thử Giai đoạn 1: Dữ liệu 80 lá, bộ bài, RNG, rút bài, đổi lượt, che bài

import { CARDS, CARDS_BY_ID } from '../js/data/cards.js';
import { PRESET_DECKS, STARTER_DECK, validateDeck } from '../js/data/decks.js';
import { deckSatisfiesMaterial } from '../js/engine/hac_long_rules.js';
import { createRngState, shuffleArray, flipCoin } from '../js/engine/rng.js';
import {
  HAND_LIMIT,
  START_LP,
  START_HAND,
  cloneState,
  checkVictoryByLP,
  maskStateForPlayer,
  maskEventsForPlayer
} from '../js/engine/state.js';
import { createGame, getLegalActions, applyAction } from '../js/engine/actions.js';

export function registerStage1Tests(test, assert) {
  test('Dữ liệu có đúng 228 lá bài, mã không trùng và đủ tỷ lệ Main/Extra/Spell/Trap', () => {
    assert.equal(CARDS.length, 228, 'Tổng số lá phải đúng 228');
    assert.equal(Object.keys(CARDS_BY_ID).length, 228, 'Mọi ID lá bài phải duy nhất');

    const monsters = CARDS.filter((c) => c.kind === 'monster');
    const effectMonsters = monsters.filter((c) => c.sub.includes('effect'));
    const spells = CARDS.filter((c) => c.kind === 'spell');
    const traps = CARDS.filter((c) => c.kind === 'trap');

    assert.equal(monsters.length, 148, 'Số quái phải là 148 (117 Main + 31 Extra)');
    assert.ok(effectMonsters.length >= 100, 'Đa số quái có hiệu ứng rõ ràng');
    assert.equal(spells.length, 51, 'Số Phép phải là 51');
    assert.equal(traps.length, 29, 'Số Bẫy phải là 29');
    assert.equal(CARDS_BY_ID.tran_hung_dao.atk, 3000, 'Trần Hưng Đạo ATK 3000');
    assert.equal(CARDS_BY_ID.quang_trung.atk, 3000, 'Quang Trung ATK 3000 (trần Cấp 7–8 Main Deck)');
  });

  test('18 bộ bài mẫu hợp lệ, triệu hồi được Extra Deck và validateDeck bắt đúng các lỗi', () => {
    for (const [id, deck] of Object.entries(PRESET_DECKS)) {
      const check = validateDeck(deck);
      assert.equal(check.valid, true, `Bộ bài ${id} phải hợp lệ: ${check.errors.join('; ')}`);
      if (deck.extra.length > 0) {
        const needsSpell = deck.extra.some((exId) => !CARDS_BY_ID[exId]?.contactFusion);
        if (needsSpell) assert.ok(deck.main.includes('dung_hop_hao_khi'), `Bộ bài ${id} có Fusion thường phải có phép Dung hợp`);
        for (const extraId of deck.extra) {
          for (const mat of CARDS_BY_ID[extraId].materials) {
            assert.ok(deckSatisfiesMaterial(deck.main, mat), `Bộ bài ${id} phải có nguyên liệu ${JSON.stringify(mat)} cho ${extraId}`);
          }
        }
      }
    }
    const invalid = validateDeck({
      main: ['tran_hung_dao', 'tran_hung_dao', 'tran_hung_dao', 'tran_hung_dao', 'song_tuong_thuy_chien'],
      extra: ['tran_hung_dao'],
      side: []
    });
    assert.equal(invalid.valid, false, 'Bộ bài sai luật phải báo lỗi');
    assert.ok(invalid.errors.length >= 4, 'Phải bắt lỗi thiếu lá, quá 3 bản, Dung hợp sai vùng và bài thường ở Bộ bài Phụ');
  });

  test('RNG tất định theo seed cho kết quả giống hệt nhau', () => {
    const r1 = createRngState('su_viet_2026');
    const r2 = createRngState('su_viet_2026');
    const s1 = shuffleArray([1, 2, 3, 4, 5, 6, 7, 8], r1);
    const s2 = shuffleArray([1, 2, 3, 4, 5, 6, 7, 8], r2);
    assert.deepEqual(s1.items, s2.items, 'Xào bài cùng seed phải trùng khớp');
    assert.equal(flipCoin(s1.rngState).result, flipCoin(s2.rngState).result, 'Tung xu cùng seed phải giống nhau');
  });

  test('Khởi tạo ván: 8000 LP, rút 5 lá, người đi trước không rút và không vào Battle lượt 1', () => {
    const { state, events } = createGame({
      seed: 42,
      decks: [STARTER_DECK, PRESET_DECKS.co_loa],
      startingPlayer: 1
    });

    assert.equal(state.turn, 1);
    assert.equal(state.active, 1, 'Hỗ trợ người chơi 1 đi trước');
    assert.equal(state.phase, 'M1');
    assert.equal(state.players[0].lp, START_LP);
    assert.equal(state.players[1].lp, START_LP);
    assert.equal(state.players[1].hand.length, START_HAND, 'Người đi trước chỉ có 5 lá');
    assert.equal(state.players[0].hand.length, START_HAND);
    assert.equal(state.players[1].deck.length, 35);
    assert.ok(events.some((e) => e.type === 'DRAW_SKIPPED' && e.player === 1));

    const legalP1 = getLegalActions(state, 1);
    assert.equal(legalP1.some((a) => a.type === 'CHANGE_PHASE' && a.phase === 'BP'), false, 'Lượt 1 cấm vào BP');
    assert.equal(legalP1.some((a) => a.type === 'CHANGE_PHASE' && a.phase === 'EP'), true, 'Lượt 1 được sang EP');
  });

  test('Đổi lượt đúng: lượt 2 người đi sau rút 1 lá và đi qua M1 -> BP -> M2 -> EP', () => {
    const { state: s0 } = createGame({
      seed: 99,
      decks: [STARTER_DECK, PRESET_DECKS.co_loa],
      startingPlayer: 0
    });

    const r1 = applyAction(s0, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' });
    assert.equal(r1.state.turn, 2);
    assert.equal(r1.state.active, 1);
    assert.equal(r1.state.phase, 'M1');
    assert.equal(r1.state.players[1].hand.length, 6, 'Người 1 rút lá thứ 6 ở lượt 2');
    assert.equal(r1.state.players[0].hand.length, 5);
    assert.equal(s0.turn, 1, 'State cũ không bị thay đổi (immutable)');

    const r2 = applyAction(r1.state, { type: 'CHANGE_PHASE', player: 1, phase: 'BP' });
    assert.equal(r2.state.phase, 'BP');
    const r3 = applyAction(r2.state, { type: 'CHANGE_PHASE', player: 1, phase: 'M2' });
    assert.equal(r3.state.phase, 'M2');
    const r4 = applyAction(r3.state, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' });
    assert.equal(r4.state.turn, 3);
    assert.equal(r4.state.active, 0);
    assert.equal(r4.state.players[0].hand.length, 6, 'Lượt 3 người 0 rút lá thứ 6');
  });

  test('Giới hạn 7 lá (HAND_LIMIT): tạo pending tự chọn bỏ và chặn đổi phase khi chưa bỏ xong', () => {
    assert.equal(HAND_LIMIT, 7);
    const { state: s0 } = createGame({
      seed: 7,
      decks: [STARTER_DECK, PRESET_DECKS.co_loa],
      startingPlayer: 0,
      initialHandSize: 9
    });

    const r1 = applyAction(s0, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' });
    assert.equal(r1.state.phase, 'EP');
    assert.equal(r1.state.turn, 1);
    assert.equal(r1.state.pending.type, 'DISCARD_HAND_LIMIT');
    assert.equal(r1.state.pending.count, 2);

    const legal = getLegalActions(r1.state, 0);
    assert.equal(legal.some((a) => a.type === 'CHANGE_PHASE'), false, 'Không được đổi phase khi đang pending');
    const discards = legal.filter((a) => a.type === 'SELECT_DISCARD');
    assert.equal(discards.length, 9);

    const r2 = applyAction(r1.state, discards[0]);
    assert.equal(r2.state.players[0].hand.length, 8);
    assert.equal(r2.state.pending.count, 1);

    const discards2 = getLegalActions(r2.state, 0).filter((a) => a.type === 'SELECT_DISCARD');
    const r3 = applyAction(r2.state, discards2[0]);
    assert.equal(r3.state.players[0].hand.length, 7);
    assert.equal(r3.state.players[0].grave.length, 2);
    assert.equal(r3.state.pending, null);
    assert.equal(r3.state.turn, 2);
  });

  test('Thắng thua do Deck-out, Đầu hàng, LP về 0 và Hòa khi cả hai LP về 0', () => {
    const tinyDeck = { main: ['tran_hung_dao', 'quang_trung', 'le_loi', 'le_lai', 'nguyen_trai'], extra: [] };
    const { state: s0 } = createGame({ seed: 12, decks: [tinyDeck, tinyDeck], startingPlayer: 0 });

    const r1 = applyAction(s0, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' });
    assert.equal(r1.state.winner, 0);
    assert.equal(r1.state.winReason, 'DECK_OUT');
    assert.equal(getLegalActions(r1.state, 0).length, 0);

    const rSur = applyAction(s0, { type: 'SURRENDER', player: 0 });
    assert.equal(rSur.state.winner, 1);
    assert.equal(rSur.state.winReason, 'SURRENDER');

    const lpState = cloneState(s0);
    const lpEvents = [];
    lpState.players[1].lp = 0;
    checkVictoryByLP(lpState, lpEvents);
    assert.equal(lpState.winner, 0);
    assert.equal(lpState.winReason, 'LP_ZERO');

    const drawState = cloneState(s0);
    const drawEvents = [];
    drawState.players[0].lp = 0;
    drawState.players[1].lp = 0;
    checkVictoryByLP(drawState, drawEvents);
    assert.equal(drawState.winner, 'DRAW');
    assert.equal(drawState.winReason, 'DOUBLE_LP_ZERO');
  });

  test('maskStateForPlayer và maskEventsForPlayer che kín toàn bộ thông tin bí mật', () => {
    const { state: base, events: startEvents } = createGame({
      seed: 33,
      decks: [STARTER_DECK, PRESET_DECKS.co_loa],
      startingPlayer: 0
    });

    // Kiểm tra uid cấp sau khi xào (5 lá tay đầu tiên của P0 phải là c_1..c_5)
    assert.deepEqual(base.players[0].hand.map((c) => c.uid), ['c_1', 'c_2', 'c_3', 'c_4', 'c_5']);

    // Đặt thử quái ngửa, quái úp, phép úp, môi trường úp và pending của P0 để kiểm tra lọc
    const s = cloneState(base);
    s.players[0].monsters[0] = { ...s.players[0].hand[0], faceUp: true, position: 'ATK' };
    s.players[0].monsters[1] = { ...s.players[0].hand[1], faceUp: false, position: 'DEF', setTurn: 1 };
    s.players[0].spells[0] = { ...s.players[0].hand[2], faceUp: false, setTurn: 1 };
    s.players[0].field = { ...s.players[0].hand[3], faceUp: false, setTurn: 1 };
    s.pending = { type: 'DISCARD_HAND_LIMIT', player: 0, count: 1, secretOptions: ['c_1'] };

    const maskedForP1 = maskStateForPlayer(s, 1);
    assert.equal(maskedForP1.rngState, null, 'Ẩn rngState');
    assert.ok(maskedForP1.players[0].hand.every((c) => c.hidden && !c.id), 'Che tay địch');
    assert.ok(maskedForP1.players[0].extra.every((c) => c.hidden && !c.id), 'Che Bộ bài Phụ địch');
    assert.ok(maskedForP1.players[1].deck.every((c) => c.hidden && !c.id), 'Che thứ tự bộ bài của chính mình');
    assert.ok(maskedForP1.players[1].hand.every((c) => Boolean(c.id)), 'Thấy tay của chính mình');
    assert.equal(maskedForP1.players[0].monsters[0].id, s.players[0].monsters[0].id, 'Quái ngửa địch phải nhìn thấy');
    assert.equal(maskedForP1.players[0].monsters[1].id, undefined, 'Quái úp địch phải bị che');
    assert.equal(maskedForP1.players[0].spells[0].id, undefined, 'Phép/Bẫy úp địch phải bị che');
    assert.equal(maskedForP1.players[0].field.id, undefined, 'Phép Môi Trường úp địch phải bị che');
    assert.equal(maskedForP1.pending.waiting, true, 'Pending của địch chỉ hiện trạng thái chờ');
    assert.equal(maskedForP1.pending.secretOptions, undefined, 'Không lộ dữ liệu chọn của địch');

    const turn2 = applyAction(base, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' });
    const maskedTurn2ForP0 = maskEventsForPlayer(turn2.events, 0);
    const oppDrawEv = maskedTurn2ForP0.find((e) => e.type === 'CARD_DRAWN' && e.player === 1);
    assert.ok(oppDrawEv, 'Phải có sự kiện rút bài của địch');
    assert.equal(oppDrawEv.cardId, undefined, 'Không lộ cardId địch vừa rút');

    const maskedStartForP1 = maskEventsForPlayer(startEvents, 1);
    const p0Init = maskedStartForP1.find((e) => e.type === 'INITIAL_HAND_DRAWN' && e.player === 0);
    assert.equal(p0Init.cardIds, undefined, 'Không lộ bài tay khởi đầu của địch');

    const maskedCustom = maskEventsForPlayer([
      { type: 'CARD_SET', player: 0, zone: 'spells', slot: 0, cardId: 'coc_bach_dang' },
      { type: 'PENDING_SET', pending: { type: 'SEARCH', player: 0, choices: ['tran_hung_dao'] } }
    ], 1);
    assert.equal(maskedCustom[0].cardId, undefined, 'Không lộ bài úp trong sự kiện CARD_SET');
    assert.equal(maskedCustom[1].pending.choices, undefined, 'Không lộ lựa chọn trong PENDING_SET');
  });

  test('Trạng thái là JSON thuần và chặn hành động sai lượt', () => {
    const { state } = createGame({
      seed: 100,
      decks: [STARTER_DECK, PRESET_DECKS.co_loa],
      startingPlayer: 0
    });
    assert.deepEqual(JSON.parse(JSON.stringify(state)), state, 'Trạng thái phải thuần JSON');

    let threw = false;
    try {
      applyAction(state, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' });
    } catch {
      threw = true;
    }
    assert.equal(threw, true, 'Người không trong lượt không được đổi giai đoạn');
  });
}
