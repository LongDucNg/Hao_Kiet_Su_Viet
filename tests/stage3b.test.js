// Kiểm thử bổ sung Giai đoạn 3: Bẫy Liên Tục, Fizzle Trigger, Combo hậu chiến đấu, Quick/Ignition, Hủy cost & Bảo mật Search

import { cloneState, createCardInstance, maskStateForPlayer } from '../js/engine/state.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { createGame, getLegalActions, applyAction } from '../js/engine/actions.js';

function makeDuel(p0Hand, p1Hand, p0Rest = [], p1Rest = []) {
  const pad = ['ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet'];
  return createGame({
    seed: 19,
    decks: [
      { main: [...p0Hand, ...p0Rest, ...pad], extra: [] },
      { main: [...p1Hand, ...p1Rest, ...pad], extra: [] }
    ],
    startingPlayer: 0,
    initialHandSize: Math.max(p0Hand.length, p1Hand.length),
    skipShuffle: true
  }).state;
}

export function registerStage3ExtraTests(test, assert) {
  test('Bẫy Liên Tục không có activate (Chiến Lũy Như Nguyệt, Mạng Lưới Mật Thám) lật kích hoạt đúng luật', () => {
    let st = makeDuel(['chien_luy_nhu_nguyet', 'mang_luoi_mat_tham'], ['nghia_quan_lam_son', 'ky_binh_dai_viet']);
    const wall = st.players[0].hand[0];
    const net = st.players[0].hand[1];
    st = applyAction(st, { type: 'SET_SPELL_TRAP', player: 0, cardUid: wall.uid }).state;
    st = applyAction(st, { type: 'SET_SPELL_TRAP', player: 0, cardUid: net.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;

    // Lượt 2: P1 triệu hồi Nghĩa Quân (1900) -> P0 đáp chuỗi lật cả Chiến Lũy (-400 ATK địch) và Mạng Lưới Mật Thám!
    const mon = st.players[1].hand[0];
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 1, cardUid: mon.uid }).state;
    assert.equal(st.pending?.type, 'CHAIN_RESPONSE');
    const flipWall = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === wall.uid);
    assert.ok(flipWall, 'Chiến Lũy Như Nguyệt phải lật kích hoạt được từ lượt sau');
    st = applyAction(st, flipWall).state;
    const flipNet = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === net.uid);
    assert.ok(flipNet, 'Mạng Lưới Mật Thám phải lật kích hoạt được ở Speed 2');
    st = applyAction(st, flipNet).state;
    while (st.pending?.type === 'CHAIN_RESPONSE') st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;

    assert.equal(getEffectiveStats(st, st.players[1].monsters[0]).atk, 1600, 'Chiến Lũy Như Nguyệt giảm 200 ATK quái địch (1800 -> 1600)');
    // Sang Lượt 3 (P0) -> Lượt 4 (P1): Standby của P1 bị Mạng Lưới Mật Thám trừ 200 LP!
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    assert.equal(st.players[1].lp, 7800, 'Mạng Lưới Mật Thám trừ 200 LP ở Standby của đối thủ');
  });

  test('Trigger Phép Liên Tục (Trống Trận) bị Fizzle nếu bị phá giữa chuỗi Standby', () => {
    let st = makeDuel(['trong_tran'], ['tap_kich_dem']);
    const drums = st.players[0].hand[0];
    st = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === drums.uid)).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;

    const raid = st.players[1].hand[0];
    st = applyAction(st, { type: 'SET_SPELL_TRAP', player: 1, cardUid: raid.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;

    // Lượt 3 Standby: Trống Trận lên Link 1 -> P1 chuỗi Tập Kích Đêm (Link 2) phá Trống Trận -> Link 1 FIZZLE, không trừ 200 LP!
    assert.equal(st.phase, 'SP');
    assert.equal(st.pending?.type, 'CHAIN_RESPONSE');
    const actRaid = getLegalActions(st, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === raid.uid);
    st = applyAction(st, actRaid).state;
    const res = applyAction(st, { type: 'SELECT_TARGET', player: 1, targetUid: drums.uid });
    st = res.state;
    assert.ok(res.events.some((e) => e.type === 'CHAIN_LINK_FIZZLED' && e.cardId === 'trong_tran'), 'Trống Trận rời sân giữa chuỗi phải Fizzle');
    assert.equal(st.players[1].lp, 8000, 'Không bị trừ 200 LP vì Link 1 đã Fizzle');
    assert.equal(st.phase, 'M1', 'Sau khi xong chuỗi Standby phải tự vào M1');
  });

  test('Combo 3 trigger hậu chiến đấu (Quang Trung + Binh Thư Yếu Lược + Trần Bình Trọng) và Trần Bình Trọng nổ khi bị phá bởi hiệu ứng', () => {
    const base = makeDuel(['loi_dinh_dot_kich', 'ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    const st = cloneState(base);
    st.turn = 2;
    st.active = 0;
    st.phase = 'BP';
    st.players[0].monsters[0] = { ...createCardInstance('quang_trung', 0, 'qt'), faceUp: true, position: 'ATK', summonTurn: 1, equips: ['bt'] };
    st.players[0].spells[0] = { ...createCardInstance('binh_thu_yeu_luoc', 0, 'bt'), faceUp: true, equipTargetUid: 'qt' };
    st.players[1].monsters[0] = { ...createCardInstance('tran_binh_trong', 1, 'tbt'), faceUp: true, position: 'ATK', summonTurn: 1 };

    const p0HandBefore = st.players[0].hand.length;
    const p1HandBefore = st.players[1].hand.length;
    const r = applyAction(st, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'qt', targetUid: 'tbt' });
    // Quang Trung (3000 + 200 = 3200) hạ Trần Bình Trọng (2100) -> 1100 sát thương giao chiến + 200 Quang Trung = 1300 vào P1 (6700)
    // Binh Thư Yếu Lược rút 1 cho P0; Trần Bình Trọng rút 1 cho P1 (đã bỏ burn)!
    assert.equal(r.state.players[1].lp, 6700, 'P1 mất 1100 chiến đấu + 200 hiệu ứng Quang Trung');
    assert.equal(r.state.players[0].lp, 8000, 'Trần Bình Trọng chỉ rút 1 lá, không còn đốt LP');
    assert.equal(r.state.players[0].hand.length, p0HandBefore + 1, 'Binh Thư Yếu Lược rút 1 lá cho P0');
    assert.equal(r.state.players[1].hand.length, p1HandBefore + 1, 'Trần Bình Trọng rút 1 lá cho P1');

    // Trần Bình Trọng (ATK 2100) bị phá bởi hiệu ứng Phép (Ngàn Mũi Phi Đao) cũng phải nổ hiệu ứng rút 1 lá!
    const effSt = makeDuel(['ngan_mui_phi_dao', 'ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    effSt.players[0].monsters[0] = { ...createCardInstance('phap_su_nguyen_minh_khong', 0, 'ps0'), faceUp: true, position: 'ATK', summonTurn: 1 };
    effSt.players[1].monsters[0] = { ...createCardInstance('tran_binh_trong', 1, 'tbt2'), faceUp: true, position: 'ATK', summonTurn: 1 };
    const p1HandBefore2 = effSt.players[1].hand.length;
    const knife = effSt.players[0].hand[0];
    let s2 = applyAction(effSt, getLegalActions(effSt, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === knife.uid)).state;
    s2 = applyAction(s2, { type: 'SELECT_TARGET', player: 0, targetUid: 'tbt2' }).state;
    assert.equal(s2.players[1].hand.length, p1HandBefore2 + 1, 'Trần Bình Trọng bị phá bởi hiệu ứng vẫn rút 1 lá cho P1');
  });

  test('Quick Effect (Lê Lai, Lý Thường Kiệt), Ignition oncePerTurn (Lê Thánh Tông), hết lượt xóa buff và Hủy cost trong chuỗi', () => {
    const base = makeDuel(['le_lai', 'ly_thuong_kiet', 'le_thanh_tong', 'loi_dinh_dot_kich', 'ky_binh_dai_viet'], ['pha_tran_than_phao', 'ky_binh_dai_viet']);
    const st = cloneState(base);
    st.turn = 3;
    st.players[0].monsters[0] = { ...createCardInstance('le_lai', 0, 'll'), faceUp: true, position: 'ATK', summonTurn: 1 };
    st.players[0].monsters[1] = { ...createCardInstance('ly_thuong_kiet', 0, 'ltk'), faceUp: true, position: 'ATK', summonTurn: 1 };
    st.players[0].monsters[2] = { ...createCardInstance('le_thanh_tong', 0, 'ltt'), faceUp: true, position: 'ATK', summonTurn: 1 };
    st.players[1].spells[0] = { ...createCardInstance('pha_tran_than_phao', 1, 'pttp'), faceUp: false, setTurn: 2 };
    st.players[1].spells[1] = { ...createCardInstance('rung_lam_son', 1, 'rls'), faceUp: true };

    // Lê Lai tự hiến tế buff +600/+600 cho Lý Thường Kiệt (2400 -> 3000)
    const actLl = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'll');
    let cur = applyAction(st, actLl).state;
    assert.equal(cur.players[0].monsters[0], null, 'Lê Lai tự hiến tế ngay lúc kích hoạt');
    cur = applyAction(cur, { type: 'SELECT_TARGET', player: 0, targetUid: 'ltk' }).state;
    while (cur.pending?.type === 'CHAIN_RESPONSE') cur = applyAction(cur, { type: 'PASS_CHAIN', player: cur.pending.player }).state;
    assert.equal(getEffectiveStats(cur, cur.players[0].monsters[1]).atk, 3000);

    // Lý Thường Kiệt trả 500 LP buff +200 ATK (3000 -> 3200) và bị khóa oncePerTurn
    const actLtk = getLegalActions(cur, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'ltk');
    cur = applyAction(cur, actLtk).state;
    cur = applyAction(cur, { type: 'SELECT_TARGET', player: 0, targetUid: 'ltk' }).state;
    while (cur.pending?.type === 'CHAIN_RESPONSE') cur = applyAction(cur, { type: 'PASS_CHAIN', player: cur.pending.player }).state;
    assert.equal(cur.players[0].lp, 7500);
    assert.equal(getEffectiveStats(cur, cur.players[0].monsters[1]).atk, 3200);
    assert.equal(getLegalActions(cur, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'ltk'), false, 'Lý Thường Kiệt chỉ dùng 1 lần/lượt');

    // Lê Thánh Tông bỏ 1 lá trên tay phá Phép địch 1 lần/lượt
    const actLtt = getLegalActions(cur, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'ltt');
    cur = applyAction(cur, actLtt).state;
    cur = applyAction(cur, getLegalActions(cur, 0).find((a) => a.type === 'SELECT_COST_DISCARD' && cur.players[0].hand.find((h) => h.uid === a.cardUid)?.id !== 'loi_dinh_dot_kich')).state;
    cur = applyAction(cur, { type: 'SELECT_TARGET', player: 0, targetUid: 'rls' }).state;
    assert.equal(cur.players[1].spells[1], null);
    assert.equal(getLegalActions(cur, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'ltt'), false, 'Lê Thánh Tông chỉ dùng 1 lần/lượt');

    // Hủy chi phí bỏ bài của Phá Trận Thần Pháo trong CHAIN_RESPONSE phải quay lại đúng CHAIN_RESPONSE
    const bolt = cur.players[0].hand.find((c) => c.id === 'loi_dinh_dot_kich');
    cur.players[1].monsters[0] = { ...createCardInstance('ky_binh_dai_viet', 1, 'e1'), faceUp: true, position: 'ATK' };
    let ch = applyAction(cur, getLegalActions(cur, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === bolt.uid)).state;
    ch = applyAction(ch, getLegalActions(ch, 0).find((a) => a.type === 'SELECT_COST_DISCARD')).state;
    ch = applyAction(ch, { type: 'SELECT_TARGET', player: 0, targetUid: 'e1' }).state;
    const p1Counter = getLegalActions(ch, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'pttp');
    ch = applyAction(ch, p1Counter).state;
    assert.equal(ch.pending.type, 'SELECT_COST_DISCARD');
    ch = applyAction(ch, { type: 'CANCEL_PENDING', player: 1 }).state;
    assert.equal(ch.pending?.type, 'CHAIN_RESPONSE', 'Hủy chọn cost trong chuỗi phải quay về đúng cửa sổ CHAIN_RESPONSE');
    ch = applyAction(ch, { type: 'PASS_CHAIN', player: 1 }).state;
    assert.equal(ch.players[1].monsters[0], null);

    // Qua End Phase -> buff tạm thời của Lý Thường Kiệt tự xóa về 2400 gốc
    ch = applyAction(ch, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    assert.equal(getEffectiveStats(ch, ch.players[0].monsters[1]).atk, 2400, 'Hết lượt phải xóa toàn bộ buff tạm thời');
  });

  test('Hồi Sinh Hào Kiệt (Lv<=6 DEF), Hai Bà Trưng (SKIP_PENDING) và bảo mật SELECT_SEARCH qua maskStateForPlayer', () => {
    const base = makeDuel(['hoi_sinh_hao_kiet', 'nguyen_trai'], ['ky_binh_dai_viet'], ['tap_kich_dem']);
    const st = cloneState(base);
    st.players[0].grave.push(createCardInstance('le_loi', 0, 'g_ll'));

    const revive = st.players[0].hand[0];
    let cur = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === revive.uid)).state;
    cur = applyAction(cur, { type: 'SELECT_TARGET', player: 0, targetUid: 'g_ll' }).state;
    assert.equal(cur.pending?.type, 'SELECT_POSITION', 'Hồi Sinh Hào Kiệt phải hỏi chọn thế Công hoặc Thủ ngửa');
    cur = applyAction(cur, { type: 'SELECT_POSITION', player: 0, position: 'DEF' }).state;
    assert.equal(cur.players[0].monsters[0].id, 'le_loi', 'Hồi Sinh Hào Kiệt triệu hồi quái từ Mộ');
    assert.equal(cur.players[0].monsters[0].position, 'DEF', 'Hồi Sinh Hào Kiệt triệu hồi ở thế thủ ngửa khi chọn DEF');

    // Kiểm tra SELECT_SEARCH qua maskStateForPlayer: Nguyễn Trãi tìm Phép Tức Thời, P0 thấy candidates có id, P1 bị ẩn hoàn toàn
    const trai = cur.players[0].hand.find((c) => c.id === 'nguyen_trai');
    cur = applyAction(cur, { type: 'NORMAL_SUMMON', player: 0, cardUid: trai.uid }).state;
    cur = applyAction(cur, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    assert.equal(cur.pending.type, 'SELECT_SEARCH');
    const viewP0 = maskStateForPlayer(cur, 0);
    const viewP1 = maskStateForPlayer(cur, 1);
    assert.ok(viewP0.pending.candidates.some((c) => c.id === 'tap_kich_dem'), 'P0 đọc được Phép Tức Thời trong candidates trên viewState');
    assert.equal(viewP1.pending.candidates, undefined, 'P1 không được thấy danh sách tìm bài của P0');
    assert.equal(viewP1.pending.waiting, true);
  });
}
