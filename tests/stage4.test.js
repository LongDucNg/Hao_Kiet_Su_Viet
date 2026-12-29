// Bộ kiểm thử Giai đoạn 4: Triệu hồi Lật (Flip), Dung hợp (Fusion), Nghi lễ (Ritual) & Extra Deck

import { cloneState, createCardInstance } from '../js/engine/state.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { createGame, getLegalActions, applyAction } from '../js/engine/actions.js';

function makeDuel(p0Hand, p1Hand, p0Extra = [], p0Rest = [], p1Rest = []) {
  const pad = ['ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet'];
  return createGame({
    seed: 44,
    decks: [
      { main: [...p0Hand, ...p0Rest, ...pad], extra: p0Extra },
      { main: [...p1Hand, ...p1Rest, ...pad], extra: [] }
    ],
    startingPlayer: 0,
    initialHandSize: Math.max(p0Hand.length, p1Hand.length),
    skipShuffle: true
  }).state;
}

export function registerStage4Tests(test, assert) {
  test('Triệu hồi Lật (Flip Summon): cấm lật lượt vừa úp, không tốn lượt Triệu hồi Thường, kích hoạt hiệu ứng Lật và không đổi lại thế cùng lượt', () => {
    let st = makeDuel(['su_gia_binh_ngo', 'mat_tham_dai_viet', 'ky_binh_dai_viet'], ['rung_lam_son', 'ky_binh_dai_viet']);
    const messenger = st.players[0].hand[0];

    // L1: Úp Sứ Giả Bình Ngô (Lật: rút 1 lá) -> cùng lượt KHÔNG được Flip Summon
    st = applyAction(st, { type: 'NORMAL_SET', player: 0, cardUid: messenger.uid }).state;
    assert.equal(getLegalActions(st, 0).some((a) => a.type === 'FLIP_SUMMON'), false, 'Không được Triệu hồi Lật trong lượt vừa úp');

    // L2: P1 bật Rừng Lam Sơn -> L3: P0 Flip Summon Sứ Giả Bình Ngô!
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const field1 = st.players[1].hand[0];
    st = applyAction(st, getLegalActions(st, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === field1.uid)).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;

    const handBeforeFlip = st.players[0].hand.length;
    const flipAct = getLegalActions(st, 0).find((a) => a.type === 'FLIP_SUMMON' && a.cardUid === messenger.uid);
    assert.ok(flipAct, 'Sang lượt sau phải có hành động Triệu hồi Lật');
    st = applyAction(st, flipAct).state;

    assert.equal(st.players[0].monsters[0].faceUp, true);
    assert.equal(st.players[0].monsters[0].position, 'ATK', 'Triệu hồi Lật phải chuyển lên thế CÔNG');
    assert.equal(st.players[0].hand.length, handBeforeFlip + 1, 'Hiệu ứng Lật của Sứ Giả Bình Ngô phải rút 1 lá');
    assert.equal(st.players[0].normalSummonUsed, false, 'Triệu hồi Lật không tốn lượt Triệu hồi Thường');
    assert.equal(getLegalActions(st, 0).some((a) => a.type === 'CHANGE_POSITION' && a.cardUid === messenger.uid), false, 'Flip Summon tính là đã đổi thế trong lượt');
  });

  test('Hiệu ứng Lật khi bị tấn công (Đội Cảm Tử Xương Giang & Thợ Rèn Đúc Kiếm): kích hoạt cả khi quái bị phá trong chiến đấu', () => {
    let st = makeDuel(['cam_tu_xuong_giang', 'tho_ren_duc_kiem'], ['nghia_quan_lam_son', 'ky_binh_dai_viet'], [], ['thuan_thien_kiem']);
    const bomber = st.players[0].hand[0]; // 600/1000, Lật: chọn phá 1 quái địch

    // L1: P0 úp Đội Cảm Tử Xương Giang -> L2: P1 triệu hồi Nghĩa Quân (1900) đánh vào
    st = applyAction(st, { type: 'NORMAL_SET', player: 0, cardUid: bomber.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const nq = st.players[1].hand[0];
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 1, cardUid: nq.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'BP' }).state;
    st = applyAction(st, { type: 'DECLARE_ATTACK', player: 1, attackerUid: nq.uid, targetUid: bomber.uid }).state;

    // Đội Cảm Tử Xương Giang bị phá (1900 > 1000), nhưng hiệu ứng Lật BẮT BUỘC vẫn kích hoạt chọn phá quái địch!
    assert.equal(st.players[0].monsters[0], null, 'Đội Cảm Tử Xương Giang bị phá trong chiến đấu');
    assert.equal(st.pending?.type, 'SELECT_TARGET', 'Hiệu ứng Lật phải mở SELECT_TARGET cho P0 chọn quái địch để phá');
    assert.equal(st.pending.player, 0);
    st = applyAction(st, { type: 'SELECT_TARGET', player: 0, targetUid: nq.uid }).state;
    assert.equal(st.players[1].monsters[0], null, 'Hiệu ứng Lật của Đội Cảm Tử Xương Giang phá hủy Nghĩa Quân Lam Sơn');
  });

  test('Triệu hồi Dung hợp (Fusion) từ Extra Deck: Dung Hợp Hào Khí + Yết Kiêu & Dã Tượng -> Song Tướng Thủy Chiến (vào ô quái chính, không tốn Normal Summon)', () => {
    let st = makeDuel(
      ['dung_hop_hao_khi', 'yet_kieu', 'da_tuong', 'ky_binh_dai_viet'],
      ['rung_lam_son', 'ky_binh_dai_viet'],
      ['song_tuong_thuy_chien']
    );

    // L1: P0 triệu hồi Thường Yết Kiêu (tốn Normal Summon), sau đó vẫn Dung hợp được bằng Dã Tượng trên tay + Yết Kiêu trên sân!
    const yk = st.players[0].hand.find((c) => c.id === 'yet_kieu');
    const dt = st.players[0].hand.find((c) => c.id === 'da_tuong');
    const poly = st.players[0].hand.find((c) => c.id === 'dung_hop_hao_khi');
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 0, cardUid: yk.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;

    // L2: P1 bật Rừng Lam Sơn để làm mục tiêu cho Song Tướng Thủy Chiến
    const field1 = st.players[1].hand[0];
    st = applyAction(st, getLegalActions(st, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === field1.uid)).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;

    // L3: P0 dùng Dung Hợp Hào Khí (dù chưa hay đã dùng Normal Summon vẫn được!)
    const actPoly = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === poly.uid);
    assert.ok(actPoly, 'Đủ nguyên liệu Yết Kiêu (sân) + Dã Tượng (tay) phải kích hoạt được Dung Hợp Hào Khí');
    st = applyAction(st, actPoly).state;
    assert.equal(st.pending.type, 'SELECT_FUSION_MONSTER');
    st = applyAction(st, { type: 'SELECT_FUSION_MONSTER', player: 0, fusionUid: st.pending.candidates[0].uid }).state;
    assert.equal(st.pending.type, 'SELECT_FUSION_MATERIAL');
    st = applyAction(st, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: yk.uid }).state;
    st = applyAction(st, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: dt.uid }).state;

    // Song Tướng Thủy Chiến lên ô quái chính từ Extra Deck, 2 nguyên liệu vào Mộ, và kích hoạt hiệu ứng fusionSummon phá Rừng Lam Sơn!
    assert.equal(st.players[0].extra.length, 0, 'Extra Deck đã rút Song Tướng Thủy Chiến ra sân');
    assert.equal(st.players[0].monsters[0].id, 'song_tuong_thuy_chien', 'Quái Dung hợp phải vào ô quái chính');
    assert.equal(st.players[0].normalSummonUsed, false, 'Triệu hồi Dung hợp không tốn lượt Triệu hồi Thường');
    assert.ok(st.players[0].grave.some((c) => c.id === 'yet_kieu') && st.players[0].grave.some((c) => c.id === 'da_tuong'), 'Cả 2 nguyên liệu phải vào Mộ');
    assert.equal(st.pending?.type, 'CONFIRM_TRIGGER', 'Song Tướng Thủy Chiến hỏi kích hoạt hiệu ứng khi Dung hợp');
    st = applyAction(st, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    st = applyAction(st, { type: 'SELECT_TARGET', player: 0, targetUid: field1.uid }).state;
    assert.equal(st.players[1].field, null, 'Song Tướng Thủy Chiến phá Rừng Lam Sơn của địch');
  });

  test('Triệu hồi Nghi lễ (Ritual): Thánh Gióng Hiển Linh hiến tổng cấp ≥ 8 gọi Thánh Gióng phá cả quái lẫn Phép địch, không tốn Normal Summon', () => {
    let st = makeDuel(
      ['thanh_giong_hien_linh', 'thanh_giong', 'nghia_quan_lam_son', 'cung_thu_co_loa', 'ky_binh_dai_viet'],
      ['nghia_quan_lam_son', 'rung_lam_son']
    );

    // Nếu thiếu tổng cấp (ví dụ chỉ có 1 quái cấp 4 trên tay) -> không kích hoạt được Thánh Gióng Hiển Linh
    const short = cloneState(st);
    short.players[0].hand = short.players[0].hand.filter((c) => c.id === 'thanh_giong_hien_linh' || c.id === 'thanh_giong' || c.id === 'cung_thu_co_loa');
    assert.equal(getLegalActions(short, 0).some((a) => a.type === 'ACTIVATE_EFFECT'), false, 'Tổng cấp 4 < 8 không được kích hoạt Phép Nghi Lễ');

    // L1 qua lượt -> L2 P1 gọi quái + bật Rừng Lam Sơn -> L3 P0 kích hoạt Thánh Gióng Hiển Linh hiến 2 quái cấp 4 (= 8)
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const oppMon = st.players[1].hand.find((c) => c.id === 'nghia_quan_lam_son');
    const oppFld = st.players[1].hand.find((c) => c.id === 'rung_lam_son');
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 1, cardUid: oppMon.uid }).state;
    st = applyAction(st, getLegalActions(st, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === oppFld.uid)).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;

    const ritualSpell = st.players[0].hand.find((c) => c.id === 'thanh_giong_hien_linh');
    const m4a = st.players[0].hand.find((c) => c.id === 'nghia_quan_lam_son');
    const m4b = st.players[0].hand.find((c) => c.id === 'cung_thu_co_loa');

    st = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === ritualSpell.uid)).state;
    assert.equal(st.pending.type, 'SELECT_RITUAL_TRIBUTE');
    assert.equal(st.pending.requiredLevel, 8);
    // Chọn 2 quái cấp 4 (4 + 4 = 8 -> tự hoàn tất không cho hiến thừa!)
    st = applyAction(st, { type: 'SELECT_RITUAL_TRIBUTE', player: 0, tributeUid: m4a.uid }).state;
    assert.equal(st.pending.currentLevel, 4);
    st = applyAction(st, { type: 'SELECT_RITUAL_TRIBUTE', player: 0, tributeUid: m4b.uid }).state;

    assert.equal(st.players[0].monsters[0].id, 'thanh_giong', 'Thánh Gióng phải vào ô quái chính');
    assert.equal(st.players[0].normalSummonUsed, false, 'Triệu hồi Nghi lễ không tốn lượt Triệu hồi Thường');
    assert.equal(getEffectiveStats(st, st.players[0].monsters[0]).piercing, true, 'Thánh Gióng có Xuyên phá');

    // Kích hoạt hiệu ứng multi-target của Thánh Gióng: chọn phá cả quái địch lẫn Rừng Lam Sơn!
    assert.equal(st.pending?.type, 'CONFIRM_TRIGGER');
    st = applyAction(st, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    assert.equal(st.pending.type, 'SELECT_TARGET');
    st = applyAction(st, { type: 'SELECT_TARGET', player: 0, targetUid: oppMon.uid }).state;
    assert.equal(st.pending.type, 'SELECT_TARGET', 'Tiếp tục chọn mục tiêu thứ 2 (Phép/Bẫy/Môi Trường)');
    st = applyAction(st, { type: 'SELECT_TARGET', player: 0, targetUid: oppFld.uid }).state;
    assert.equal(st.players[1].monsters[0], null, 'Thánh Gióng phá quái địch');
    assert.equal(st.players[1].field, null, 'Thánh Gióng phá Phép Môi Trường địch');
  });

  test('Cọc Bạch Đằng phản ứng được cả khi địch Triệu hồi Nghi lễ / Dung hợp / Đặc biệt (ATK ≥ 1500)', () => {
    let st = makeDuel(['le_te_tan_vien', 'son_tinh', 'tran_hung_dao'], ['coc_bach_dang']);
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const stakes = st.players[1].hand[0];
    st = applyAction(st, { type: 'SET_SPELL_TRAP', player: 1, cardUid: stakes.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;

    // L3: P0 triệu hồi Nghi lễ Sơn Tinh (2700, hiến Trần Hưng Đạo cấp 8 >= 7) -> P1 được hỏi bật Cọc Bạch Đằng!
    const spell = st.players[0].hand.find((c) => c.id === 'le_te_tan_vien');
    const thd = st.players[0].hand.find((c) => c.id === 'tran_hung_dao');
    st = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === spell.uid)).state;
    st = applyAction(st, { type: 'SELECT_RITUAL_TRIBUTE', player: 0, tributeUid: thd.uid }).state;

    assert.equal(st.pending?.type, 'CHAIN_RESPONSE', 'Sau khi Sơn Tinh lên sân phải mở cửa sổ đáp chuỗi cho Cọc Bạch Đằng');
    assert.equal(st.pending.player, 1);
    const fire = getLegalActions(st, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === stakes.uid);
    assert.ok(fire, 'Cọc Bạch Đằng kích hoạt được trước Sơn Tinh (2700 ≥ 1500)');
    st = applyAction(st, fire).state;
    while (st.pending?.type === 'CHAIN_RESPONSE') st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;
    assert.equal(st.players[0].monsters[0], null, 'Cọc Bạch Đằng phá hủy Sơn Tinh vừa Triệu hồi Nghi lễ');
  });
}
