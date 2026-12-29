// Bộ kiểm thử Giai đoạn 3: Phép, Bẫy, Mục tiêu, Aura, Standby, Replay và Chain LIFO

import { cloneState, createCardInstance } from '../js/engine/state.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { createGame, getLegalActions, applyAction } from '../js/engine/actions.js';

function makeDuel(p0Hand, p1Hand, p0Rest = [], p1Rest = []) {
  const pad = ['ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet'];
  return createGame({
    seed: 7,
    decks: [
      { main: [...p0Hand, ...p0Rest, ...pad], extra: [] },
      { main: [...p1Hand, ...p1Rest, ...pad], extra: [] }
    ],
    startingPlayer: 0,
    initialHandSize: Math.max(p0Hand.length, p1Hand.length),
    skipShuffle: true
  }).state;
}

export function registerStage3Tests(test, assert) {
  test('Bẫy & Phép Tức Thời vừa úp không kích hoạt cùng lượt và không bẫy nào tự kích hoạt', () => {
    let st = makeDuel(['doat_luong_thao', 'tap_kich_dem', 'hoi_sinh_hao_kiet'], ['coc_bach_dang', 'nghia_quan_lam_son']);

    // L1: P0 úp Bẫy Thường (Đoạt Lương Thảo) và Phép Tức Thời (Tập Kích Đêm)
    const trap0 = st.players[0].hand[0];
    const quick0 = st.players[0].hand[1];
    st = applyAction(st, { type: 'SET_SPELL_TRAP', player: 0, cardUid: trap0.uid }).state;
    st = applyAction(st, { type: 'SET_SPELL_TRAP', player: 0, cardUid: quick0.uid }).state;
    assert.equal(getLegalActions(st, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && (a.cardUid === trap0.uid || a.cardUid === quick0.uid)), false, 'Bẫy và Quick-Play vừa úp không kích hoạt cùng lượt');

    // L2: P1 úp Cọc Bạch Đằng (chỉ kích hoạt khi Special Summon ATK >= 1500), L3: P0 Special Summon Nghĩa Quân (1800) -> P1 ĐƯỢC HỎI đáp chuỗi!
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const stakes = st.players[1].hand[0];
    st = applyAction(st, { type: 'SET_SPELL_TRAP', player: 1, cardUid: stakes.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;

    const withGrave = cloneState(st);
    withGrave.players[0].grave.push(createCardInstance('nghia_quan_lam_son', 0, 'ss_nq_1850'));
    const rev = withGrave.players[0].hand.find((c) => c.id === 'hoi_sinh_hao_kiet');
    let afterSummon = applyAction(withGrave, getLegalActions(withGrave, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === rev.uid)).state;
    afterSummon = applyAction(afterSummon, { type: 'SELECT_TARGET', player: 0, targetUid: 'ss_nq_1850' }).state;
    while (afterSummon.pending?.type === 'CHAIN_RESPONSE') {
      afterSummon = applyAction(afterSummon, { type: 'PASS_CHAIN', player: afterSummon.pending.player }).state;
    }
    afterSummon = applyAction(afterSummon, { type: 'SELECT_POSITION', player: 0, position: 'ATK' }).state;
    if (afterSummon.pending?.type === 'CHAIN_RESPONSE' && afterSummon.pending.player === 0) {
      afterSummon = applyAction(afterSummon, { type: 'PASS_CHAIN', player: 0 }).state;
    }
    assert.equal(afterSummon.pending?.type, 'CHAIN_RESPONSE', 'Phải dừng hỏi P1, không tự kích hoạt bẫy');
    assert.equal(afterSummon.pending.player, 1);
    assert.equal(afterSummon.players[0].monsters[0].id, 'nghia_quan_lam_son', 'Quái chưa bị phá khi P1 chưa bấm Kích hoạt');

    // Nếu P1 chọn Bỏ qua (Pass) thì quái P0 sống nguyên
    const passed = applyAction(afterSummon, { type: 'PASS_CHAIN', player: 1 }).state;
    assert.equal(passed.players[0].monsters[0].id, 'nghia_quan_lam_son');

    // Nếu P1 chọn Kích hoạt Cọc Bạch Đằng -> phá quái Special Summon 1850 của P0
    const actStakes = getLegalActions(afterSummon, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === stakes.uid);
    let fired = applyAction(afterSummon, actStakes).state;
    while (fired.pending?.type === 'CHAIN_RESPONSE') {
      fired = applyAction(fired, { type: 'PASS_CHAIN', player: fired.pending.player }).state;
    }
    assert.equal(fired.players[0].monsters[0], null, 'Cọc Bạch Đằng phải phá quái Special Summon 1850');
    assert.equal(fired.players[1].spells[0], null, 'Bẫy Thường vào Mộ sau khi giải quyết chuỗi');
  });

  test('Chain xử lý ngược (LIFO) 3 mắt xích, trả cost khi kích hoạt và Counter Trap chỉ bị Counter Trap đáp trả', () => {
    let st = makeDuel(
      ['thien_menh_chieu', 'tap_kich_dem', 'loi_dinh_dot_kich', 'ky_binh_dai_viet'],
      ['pha_tran_than_phao', 'doat_luong_thao', 'nghia_quan_lam_son', 'ky_binh_dai_viet']
    );

    // L1: P0 úp Thiên Mệnh Chiếu (Counter, Speed 3) & Tập Kích Đêm (Quick, Speed 2)
    st = applyAction(st, { type: 'SET_SPELL_TRAP', player: 0, cardUid: st.players[0].hand[0].uid }).state;
    st = applyAction(st, { type: 'SET_SPELL_TRAP', player: 0, cardUid: st.players[0].hand[0].uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;

    // L2: P1 úp Phá Trận Thần Pháo (Counter, Speed 3), úp Đoạt Lương Thảo (Speed 2) và triệu hồi Nghĩa Quân Lam Sơn
    st = applyAction(st, { type: 'SET_SPELL_TRAP', player: 1, cardUid: st.players[1].hand[0].uid }).state;
    st = applyAction(st, { type: 'SET_SPELL_TRAP', player: 1, cardUid: st.players[1].hand[0].uid }).state;
    const p1Mon = st.players[1].hand.find((c) => c.id === 'nghia_quan_lam_son');
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 1, cardUid: p1Mon.uid }).state;
    while (st.pending?.type === 'CHAIN_RESPONSE') st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;

    // L3: P0 kích hoạt Lôi Đình Đột Kích (cost: bỏ 1 lá tay, target: quái P1) -> Link 1 (Speed 1)
    const bolt = st.players[0].hand.find((c) => c.id === 'loi_dinh_dot_kich');
    const actBolt = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === bolt.uid);
    st = applyAction(st, actBolt).state;
    assert.equal(st.pending.type, 'SELECT_COST_DISCARD', 'Phải chọn lá bỏ trả chi phí trước khi kích hoạt');
    const disc0 = getLegalActions(st, 0).find((a) => a.type === 'SELECT_COST_DISCARD');
    st = applyAction(st, disc0).state;
    assert.equal(st.players[0].grave.length, 1, 'Chi phí bỏ bài phải trả ngay lúc kích hoạt');
    assert.equal(st.pending.type, 'SELECT_TARGET');
    st = applyAction(st, { type: 'SELECT_TARGET', player: 0, targetUid: p1Mon.uid }).state;

    // P1 đáp chuỗi bằng Phá Trận Thần Pháo (Counter Trap, Speed 3, cost bỏ 1 lá) -> Link 2
    assert.equal(st.pending.type, 'CHAIN_RESPONSE');
    const counter1 = getLegalActions(st, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && st.players[1].spells[a.slot]?.id === 'pha_tran_than_phao');
    assert.ok(counter1, 'P1 phải được dùng Bẫy Phản Công đáp Phép của P0');
    st = applyAction(st, counter1).state;
    const disc1 = getLegalActions(st, 1).find((a) => a.type === 'SELECT_COST_DISCARD');
    st = applyAction(st, disc1).state;

    // Bây giờ P0 đáp Link 2 (Speed 3): Speed 2 (Tập Kích Đêm) PHẢI BỊ CHẶN, chỉ Speed 3 (Thiên Mệnh Chiếu) được phép!
    assert.equal(st.pending.type, 'CHAIN_RESPONSE');
    assert.equal(st.pending.player, 0);
    assert.equal(st.pending.minSpeed, 3, 'Sau Counter Trap chỉ Speed 3 được đáp trả');
    const p0Resp = getLegalActions(st, 0).filter((a) => a.type === 'ACTIVATE_EFFECT');
    assert.equal(p0Resp.length, 1, 'Chỉ có duy nhất Thiên Mệnh Chiếu (Speed 3) hợp lệ, Tập Kích Đêm (Speed 2) bị chặn');
    assert.equal(st.players[0].spells[p0Resp[0].slot].id, 'thien_menh_chieu');

    // P0 kích hoạt Thiên Mệnh Chiếu (trả 500 LP) -> Link 3! Cả hai Pass -> giải quyết ngược 3 -> 2 -> 1!
    const res3 = applyAction(st, p0Resp[0]);
    st = res3.state;
    assert.equal(st.players[0].lp, 7500, 'Thiên Mệnh Chiếu trả 500 LP ngay lúc kích hoạt');
    while (st.pending?.type === 'CHAIN_RESPONSE') {
      st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;
    }
    assert.equal(st.players[1].monsters[0], null, 'Link 3 hủy Link 2 -> Link 1 giải quyết thành công phá quái P1!');
    assert.equal(st.chain.length, 0);
    assert.equal(st.players[0].spells.filter(Boolean).length, 1, 'Lá Tập Kích Đêm chưa dùng vẫn còn úp, các lá đã dùng vào Mộ');
  });

  test('Phép Môi Trường (2 sân song song), Trang Bị cộng chỉ số/xuyên phá và fizzle khi bị phá giữa chuỗi', () => {
    let st = makeDuel(
      ['rung_lam_son', 'thanh_co_loa', 'thuan_thien_kiem', 'nghia_quan_lam_son'],
      ['song_bach_dang', 'tap_kich_dem', 'ky_binh_dai_viet']
    );

    // L1: P0 triệu hồi Nghĩa Quân (1800/1200) và bật Rừng Lam Sơn (+200/+100 -> 2000/1300)
    const m0 = st.players[0].hand.find((c) => c.id === 'nghia_quan_lam_son');
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 0, cardUid: m0.uid }).state;
    const field0 = st.players[0].hand.find((c) => c.id === 'rung_lam_son');
    const actF0 = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === field0.uid);
    st = applyAction(st, actF0).state;
    assert.equal(getEffectiveStats(st, st.players[0].monsters[0]).atk, 2000);

    // L2: P1 bật Sông Bạch Đằng (+100 mình, -100 địch -> P0 còn 1900) và úp Tập Kích Đêm
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const field1 = st.players[1].hand.find((c) => c.id === 'song_bach_dang');
    st = applyAction(st, getLegalActions(st, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === field1.uid)).state;
    while (st.pending?.type === 'CHAIN_RESPONSE') st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;
    assert.equal(st.players[0].field.id, 'rung_lam_son', 'Hai Phép Môi Trường cùng tồn tại song song');
    assert.equal(getEffectiveStats(st, st.players[0].monsters[0]).atk, 1900, '1800 + 200 - 100 = 1900');
    const raid = st.players[1].hand.find((c) => c.id === 'tap_kich_dem');
    st = applyAction(st, { type: 'SET_SPELL_TRAP', player: 1, cardUid: raid.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;

    // L3: P0 đặt Thành Cổ Loa thay Rừng Lam Sơn (Rừng Lam Sơn vào Mộ, Sông Bạch Đằng giữ nguyên)
    const coLoa = st.players[0].hand.find((c) => c.id === 'thanh_co_loa');
    st = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === coLoa.uid)).state;
    while (st.pending?.type === 'CHAIN_RESPONSE') st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;
    assert.equal(st.players[0].field.id, 'thanh_co_loa');
    assert.equal(st.players[1].field.id, 'song_bach_dang');
    assert.ok(st.players[0].grave.some((c) => c.id === 'rung_lam_son'));

    // P0 kích hoạt Thuận Thiên Kiếm -> P1 chuỗi Tập Kích Đêm phá chính Thuận Thiên Kiếm -> Trang Bị fizzle!
    const sword = st.players[0].hand.find((c) => c.id === 'thuan_thien_kiem');
    st = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === sword.uid)).state;
    st = applyAction(st, { type: 'SELECT_TARGET', player: 0, targetUid: m0.uid }).state;
    const actRaid = getLegalActions(st, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === raid.uid);
    st = applyAction(st, actRaid).state;
    st = applyAction(st, { type: 'SELECT_TARGET', player: 1, targetUid: sword.uid }).state;
    while (st.pending?.type === 'CHAIN_RESPONSE') st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;
    assert.equal(st.players[0].spells[0], null, 'Thuận Thiên Kiếm bị phá giữa chuỗi');
    assert.equal(st.players[0].monsters[0].equips.length, 0, 'Quái không nhận Trang Bị khi lá Trang Bị đã rời sân giữa chuỗi');
    assert.equal(getEffectiveStats(st, st.players[0].monsters[0]).piercing, false);
  });

  test('Tìm bài (Nguyễn Trãi), rút rồi bỏ (Chiêu Hiền Đãi Sĩ), Battle Replay (Hào Sâu Thành Cao) và Standby (Trống Trận)', () => {
    let st = makeDuel(
      ['nguyen_trai', 'trong_tran', 'chieu_hien_dai_si'],
      ['hao_sau_thanh_cao', 'ky_binh_dai_viet'],
      ['rung_lam_son', 'tap_kich_dem']
    );

    // L1: P0 triệu hồi Nguyễn Trãi -> chọn ACCEPT_TRIGGER -> SELECT_SEARCH tìm Rừng Lam Sơn
    const trai = st.players[0].hand.find((c) => c.id === 'nguyen_trai');
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 0, cardUid: trai.uid }).state;
    assert.equal(st.pending.type, 'CONFIRM_TRIGGER');
    st = applyAction(st, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    assert.equal(st.pending.type, 'SELECT_SEARCH');
    const pickField = getLegalActions(st, 0).find((a) => a.type === 'SELECT_SEARCH');
    st = applyAction(st, pickField).state;
    assert.ok(st.players[0].hand.some((c) => c.id === 'rung_lam_son' || c.id === 'tap_kich_dem'));

    // Kích hoạt Trống Trận (Standby sẽ trừ 200 LP địch ở lượt sau) và Chiêu Hiền Đãi Sĩ (rút 2 bỏ 1 tự chọn)
    const drums = st.players[0].hand.find((c) => c.id === 'trong_tran');
    st = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === drums.uid)).state;
    const recruit = st.players[0].hand.find((c) => c.id === 'chieu_hien_dai_si');
    const handBefore = st.players[0].hand.length;
    st = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === recruit.uid)).state;
    assert.equal(st.pending.type, 'SELECT_EFFECT_DISCARD', 'Sau khi rút 2 phải dừng cho người chơi tự chọn bỏ 1');
    const effDisc = getLegalActions(st, 0).find((a) => a.type === 'SELECT_EFFECT_DISCARD');
    st = applyAction(st, effDisc).state;
    assert.equal(st.players[0].hand.length, handBefore, 'Dùng 1 lá (-1), rút 2 (+2), bỏ 1 (-1) = nguyên số lá tay');

    // L2: P1 úp Hào Sâu Thành Cao và đưa 1 quái cấp 4 vào mộ sẵn -> L3: Standby Trống Trận trừ 200 LP P1 -> P0 đánh trực tiếp -> P1 kích hoạt Hào Sâu Thành Cao -> Battle Replay!
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const moat = st.players[1].hand.find((c) => c.id === 'hao_sau_thanh_cao');
    st = applyAction(st, { type: 'SET_SPELL_TRAP', player: 1, cardUid: moat.uid }).state;
    const withGrave = cloneState(st);
    withGrave.players[1].grave.push(createCardInstance('cung_thu_co_loa', 1, 'g_p1'));
    st = applyAction(withGrave, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;

    assert.equal(st.players[1].lp, 7900, 'Standby Lượt 3: Trống Trận tự trừ 100 LP đối thủ');
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    st = applyAction(st, { type: 'DECLARE_ATTACK', player: 0, attackerUid: trai.uid, targetUid: null }).state;
    assert.equal(st.pending.type, 'CHAIN_RESPONSE');
    const actMoat = getLegalActions(st, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === moat.uid);
    st = applyAction(st, actMoat).state;
    st = applyAction(st, { type: 'SELECT_TARGET', player: 1, targetUid: 'g_p1' }).state;
    while (st.pending?.type === 'CHAIN_RESPONSE') st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;

    assert.equal(st.players[1].lp, 7900, 'Hào Sâu Thành Cao không hồi LP (vẫn 7900)');
    assert.equal(st.players[1].monsters[0].id, 'cung_thu_co_loa', 'Triệu hồi Đặc biệt từ Mộ ở thế thủ');
    assert.equal(getEffectiveStats(st, st.players[1].monsters[0]).def, 1500, 'Hào Sâu Thành Cao tăng vĩnh viễn +200 DEF (1300 -> 1500)');
    assert.equal(st.pending?.type, 'BATTLE_REPLAY', 'Số quái địch thay đổi -> phải kích hoạt Battle Replay');
    st = applyAction(st, { type: 'CANCEL_ATTACK', player: 0 }).state;
    assert.equal(st.pending, null);
  });

  test('Lá thắng đặc biệt (Bình Ngô Đại Cáo) chỉ kích hoạt khi đủ Lê Lợi + Nguyễn Trãi + Thuận Thiên Kiếm', () => {
    const base = makeDuel(['binh_ngo_dai_cao'], ['ky_binh_dai_viet']);
    const proclamation = base.players[0].hand[0];

    // Thiếu điều kiện -> không kích hoạt được
    assert.equal(getLegalActions(base, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === proclamation.uid), false);

    // Đủ 3 lá ngửa trên sân -> kích hoạt thắng ngay lập tức!
    const ready = cloneState(base);
    ready.players[0].monsters[0] = { ...createCardInstance('le_loi', 0, 'w_1'), faceUp: true, position: 'ATK' };
    ready.players[0].monsters[1] = { ...createCardInstance('nguyen_trai', 0, 'w_2'), faceUp: true, position: 'ATK' };
    ready.players[0].spells[0] = { ...createCardInstance('thuan_thien_kiem', 0, 'w_3'), faceUp: true, equipTargetUid: 'w_1' };

    const actWin = getLegalActions(ready, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === proclamation.uid);
    assert.ok(actWin, 'Đủ bộ 3 lá phải kích hoạt được Bình Ngô Đại Cáo');
    const done = applyAction(ready, actWin).state;
    assert.equal(done.winner, 0);
    assert.equal(done.winReason, 'SPECIAL_WIN');
  });
}
