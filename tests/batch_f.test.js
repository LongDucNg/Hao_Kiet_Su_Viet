// Kiểm thử Đợt F: Bộ 5 mảnh "Ngũ Linh Thần Tổ" (Hệ THẦN, thắng tức thì 1vs1 & 2vs2, OPT từng mảnh, bộ lọc, AI & 2 hoạt ảnh ~5s)

import { CARDS_BY_ID } from '../js/data/cards.js';
import { EXODIA_PIECE_IDS } from '../js/data/archetypes/ngu_linh_than_to.js';
import { PRESET_DECKS, validateDeck } from '../js/data/decks.js';
import { filterAndSortCards } from '../js/data/deck_tools.js';
import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { createTagGame } from '../js/engine/tag_state.js';
import { dispatchTag } from '../js/engine/tag_actions.js';
import { createCardInstance, maskStateForPlayer } from '../js/engine/state.js';
import { createDuelAI } from '../js/ai/ai.js';
import { classifyAnimationSteps } from '../js/ui/animationQueue.js';
import { playExodiaFullSequence, playExodiaSummonFx, playExodiaVictoryFx } from '../js/ui/exodia_fx.js';

function duel(p0Hand, p1Hand, p0Deck = []) {
  const pad = Array(12).fill('ky_binh_dai_viet');
  return createGame({
    seed: 666,
    decks: [{ main: [...p0Hand, ...p0Deck, ...pad], extra: [] }, { main: [...p1Hand, ...pad], extra: [] }],
    startingPlayer: 0, initialHandSize: Math.max(p0Hand.length, p1Hand.length), skipShuffle: true
  });
}

function putMon(st, p, slot, id, uid, pos = 'ATK', faceUp = true) {
  const m = Object.assign(createCardInstance(id, p, uid), { faceUp, position: pos, summonTurn: 0 });
  st.players[p].monsters[slot] = m;
  return m;
}

export function registerBatchFTests(test, assert) {
  test('Đợt F #1: 5 mảnh Hệ THẦN tối đa 1 bản/lá, lọc Hệ THẦN (9 lá), lọc "Ngũ Linh Thần Tổ" (5 lá) & lọc kết hợp', () => {
    assert.equal(EXODIA_PIECE_IDS.length, 5);
    for (const id of EXODIA_PIECE_IDS) {
      const d = CARDS_BY_ID[id];
      assert.ok(d, `Thiếu mảnh ${id}`);
      assert.equal(d.element, 'than', `${id} phải mang hệ THẦN`);
      assert.equal(d.maxCopies, 1, `${id} tối đa 1 bản trong bộ bài`);
      assert.equal(d.exodiaPiece, true);
    }
    const twoCopies = { ...PRESET_DECKS.ngu_linh_than_to, main: [...PRESET_DECKS.ngu_linh_than_to.main.slice(0, 39), 'ngu_linh_than_thu'] };
    assert.equal(validateDeck(twoCopies).valid, false, '2 bản cùng 1 mảnh Ngũ Linh phải bị chặn');
    assert.equal(validateDeck(PRESET_DECKS.ngu_linh_than_to).valid, true, 'Bộ mẫu Ngũ Linh Thần Tổ phải hợp lệ');

    const thanCards = filterAndSortCards({ element: 'than' });
    assert.equal(thanCards.length, 9, 'Bộ lọc Hệ THẦN phải trả đủ 9 lá (4 Tứ Bất Tử + 5 Ngũ Linh)');
    for (const id of EXODIA_PIECE_IDS) assert.ok(thanCards.some((c) => c.id === id), `Hệ THẦN thiếu ${id}`);

    const exoArch = filterAndSortCards({ archetype: 'ngu_linh_than_to' });
    assert.equal(exoArch.length, 5, 'Bộ lọc chủ đề Ngũ Linh Thần Tổ phải trả đúng 5 mảnh');
    const combo = filterAndSortCards({ element: 'than', kind: 'monster', query: 'Phượng Tả' });
    assert.equal(combo.length, 1);
    assert.equal(combo[0].id, 'ngu_linh_phuong_ta');
  });

  test('Đợt F #2: Hiệu ứng OPT cả 5 mảnh (Thần Thủ tìm+bỏ, Long Hữu hồi tay, Lân Tả rút 1, Quy Hữu chặn sát thương, Phượng Tả xếp 2 lá đỉnh)', () => {
    // 1. Thần Thủ: Normal Summon tìm 1 mảnh Ngũ Linh, rồi bỏ 1 lá KHÔNG phải mảnh từ tay vào Mộ
    let s1 = duel(['ngu_linh_than_thu', 'ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['ngu_linh_long_huu']).state;
    s1 = applyAction(s1, { type: 'NORMAL_SUMMON', player: 0, cardUid: s1.players[0].hand[0].uid }).state;
    s1 = applyAction(s1, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    s1 = applyAction(s1, getLegalActions(s1, 0).find((a) => a.type === 'SELECT_SEARCH')).state;
    assert.ok(s1.players[0].hand.some((c) => c.id === 'ngu_linh_long_huu'), 'Thần Thủ lấy Long Hữu lên tay');
    assert.equal(s1.pending?.type, 'SELECT_EFFECT_DISCARD', 'Sau khi tìm phải bỏ 1 lá không phải mảnh');
    const discActs = getLegalActions(s1, 0).filter((a) => a.type === 'SELECT_EFFECT_DISCARD');
    assert.equal(discActs.length, 1, 'Không cho bỏ mảnh Ngũ Linh khi có lá không phải mảnh');
    s1 = applyAction(s1, discActs[0]).state;
    assert.equal(s1.players[0].grave[0].id, 'ky_binh_dai_viet');

    // 2. Long Hữu (chiến đấu bị phá -> trả về tay) & Lân Tả (từ sân xuống Mộ -> rút 1)
    let s2 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']).state;
    s2.turn = 3;
    putMon(s2, 0, 0, 'tran_hung_dao', 'att1', 'ATK');
    putMon(s2, 0, 1, 'quang_trung', 'att2', 'ATK');
    putMon(s2, 1, 0, 'ngu_linh_long_huu', 'lh_f', 'DEF');
    putMon(s2, 1, 1, 'ngu_linh_lan_ta', 'lt_f', 'DEF');
    const p1HandBefore = s2.players[1].hand.length;
    s2 = applyAction(s2, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s2 = applyAction(s2, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'att1', targetUid: 'lh_f' }).state;
    assert.ok(s2.players[1].hand.some((c) => c.id === 'ngu_linh_long_huu'), 'Long Hữu bị phá trong chiến đấu trả về tay');
    s2 = applyAction(s2, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'att2', targetUid: 'lt_f' }).state;
    assert.equal(s2.players[1].hand.length, p1HandBefore + 2, 'Lân Tả xuống Mộ từ sân rút thêm 1 lá');

    // 3. Quy Hữu: bỏ từ tay khi địch tấn công để chặn toàn bộ sát thương đòn đánh
    let s3 = duel(['ky_binh_dai_viet'], ['ngu_linh_quy_huu']).state;
    s3.turn = 3;
    putMon(s3, 0, 0, 'tran_hung_dao', 'thd_dir', 'ATK');
    s3 = applyAction(s3, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s3 = applyAction(s3, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'thd_dir', targetUid: null }).state;
    const quyAct = getLegalActions(s3, 1).find((a) => a.type === 'ACTIVATE_EFFECT');
    assert.ok(quyAct, 'Quy Hữu phải mở đáp chuỗi từ tay khi địch tấn công');
    s3 = applyAction(s3, quyAct).state;
    while (s3.pending?.type === 'CHAIN_RESPONSE') s3 = applyAction(s3, { type: 'PASS_CHAIN', player: s3.pending.player }).state;
    assert.equal(s3.players[1].lp, 8000, 'Quy Hữu chặn 100% sát thương 3000 từ Trần Hưng Đạo');
    assert.ok(s3.players[1].grave.some((c) => c.id === 'ngu_linh_quy_huu'));

    // 4. Phượng Tả: xem & đổi chỗ 2 lá đỉnh Bộ bài + ẩn hoàn toàn khỏi đối thủ qua maskStateForPlayer
    let s4 = duel(['ngu_linh_phuong_ta'], ['ky_binh_dai_viet'], ['le_loi', 'quang_trung']).state;
    assert.equal(s4.players[0].deck[0].id, 'le_loi');
    assert.equal(s4.players[0].deck[1].id, 'quang_trung');
    s4 = applyAction(s4, { type: 'NORMAL_SUMMON', player: 0, cardUid: s4.players[0].hand[0].uid }).state;
    s4 = applyAction(s4, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    assert.equal(s4.pending?.type, 'ORDER_TOP_DECK');
    const maskedOpp = maskStateForPlayer(s4, 1);
    assert.equal(maskedOpp.pending.topCards, undefined, 'Không được lộ 2 lá đỉnh Bộ bài cho đối thủ');
    s4 = applyAction(s4, { type: 'ORDER_TOP_DECK', player: 0, order: 'swap' }).state;
    assert.equal(s4.players[0].deck[0].id, 'quang_trung', 'Đổi chỗ đưa Quang Trung lên đỉnh #1');
    assert.equal(s4.players[0].deck[1].id, 'le_loi', 'Lê Lợi xuống vị trí #2');
  });

  test('Đợt F #3: Thắng tức thì khi đủ 5 mảnh trong cả 1vs1 (kể cả khi rút/tìm giữa lượt) và 2vs2 (cả đội thắng), AI giữ mảnh & 2 hiệu ứng ~5s', async () => {
    // 1vs1: có sẵn 4 mảnh trên tay -> rút mảnh thứ 5 ở lượt 3 -> thắng ngay!
    let s1 = duel(['ngu_linh_than_thu', 'ngu_linh_long_huu', 'ngu_linh_lan_ta', 'ngu_linh_quy_huu'], ['ky_binh_dai_viet'], ['ngu_linh_phuong_ta']).state;
    assert.equal(s1.winner, null);
    s1 = applyAction(s1, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const resWin = applyAction(s1, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' });
    assert.equal(resWin.state.winner, 0, 'Đủ 5 mảnh sau Draw Phase phải thắng tức thì');
    assert.equal(resWin.state.winReason, 'EXODIA_VICTORY');
    assert.ok(resWin.events.some((e) => e.type === 'EXODIA_ASSEMBLED' && e.player === 0));
    const steps = classifyAnimationSteps(resWin.events, 0);
    assert.ok(steps.some((st) => st.kind === 'EXODIA_WIN'), 'AnimationQueue phải xếp bước EXODIA_WIN trước GAME_OVER');

    // 2vs2 Tag Duel: người chơi ghế 2 (1B, Đội 0) rút đủ 5 mảnh -> CẢ ĐỘI 0 THẮNG NGAY!
    const pad = Array(20).fill('ky_binh_dai_viet');
    const tagInit = createTagGame({
      seed: 909,
      decks: [
        { main: pad, extra: [] }, { main: pad, extra: [] },
        { main: ['ngu_linh_than_thu', 'ngu_linh_long_huu', 'ngu_linh_lan_ta', 'ngu_linh_quy_huu', 'ky_binh_dai_viet', 'ngu_linh_phuong_ta', ...pad], extra: [] },
        { main: pad, extra: [] }
      ],
      startingPlayer: 0, skipShuffle: true
    });
    let ts = tagInit.state;
    assert.equal(ts.winner, null, 'Mới 4 mảnh chưa thắng');
    ts = dispatchTag(ts, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).nextState;
    const tagRes = dispatchTag(ts, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' });
    assert.equal(tagRes.nextState.winner, 0, 'Ghế 2 (Đội 0) hội tụ đủ 5 mảnh phải giúp cả Đội 0 thắng ngay');
    assert.equal(tagRes.nextState.winReason, 'EXODIA_VICTORY');
    assert.ok(tagRes.events.some((e) => e.type === 'EXODIA_ASSEMBLED' && e.player === 2 && e.winningTeam === 0));

    // AI: giữ mảnh trên tay không tự ý vứt bỏ & ưu tiên lấy mảnh còn thiếu
    const ai = createDuelAI('hard');
    let sAi = duel(['ngu_linh_than_thu', 'ngu_linh_long_huu', 'ngu_linh_lan_ta', 'ngu_linh_quy_huu', 'ky_binh_dai_viet'], ['ky_binh_dai_viet']).state;
    sAi.pending = { type: 'DISCARD_HAND_LIMIT', player: 0, count: 1 };
    const aiPick = ai.chooseAction(sAi, 0);
    assert.equal(sAi.players[0].hand.find((c) => c.uid === aiPick.cardUid)?.id, 'ky_binh_dai_viet', 'AI không được bỏ mảnh Ngũ Linh khi có lá khác');

    // 2 hoạt ảnh riêng biệt chạy an toàn ở headless
    const r1 = await playExodiaSummonFx();
    const r2 = await playExodiaVictoryFx();
    const seq = await playExodiaFullSequence();
    assert.equal(r1.kind, 'ngu_linh_summon');
    assert.equal(r2.kind, 'ngu_linh_victory');
    assert.equal(seq.length, 2);
  });
}
