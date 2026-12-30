// Kiểm thử Đợt A: Toàn bộ 10 lá bài sửa/thêm, SELECT_POSITION, properlySummoned & AI smoke

import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { createCardInstance, maskEventsForPlayer } from '../js/engine/state.js';
import { createDuelAI } from '../js/ai/ai.js';

function duel(p0Hand, p1Hand, p0Extra = [], seed = 42) {
  const pad = Array(10).fill('ky_binh_dai_viet');
  return createGame({
    seed,
    decks: [
      { main: [...p0Hand, ...pad], extra: p0Extra },
      { main: [...p1Hand, ...pad], extra: [] }
    ],
    startingPlayer: 0,
    initialHandSize: Math.max(p0Hand.length, p1Hand.length),
    skipShuffle: true
  }).state;
}

function putMon(st, p, slot, id, uid, pos = 'ATK', faceUp = true, extra = {}) {
  const m = Object.assign(createCardInstance(id, p, uid), { faceUp, position: pos, summonTurn: 0, ...extra });
  st.players[p].monsters[slot] = m;
  return m;
}

function putST(st, p, slot, id, uid, faceUp = false) {
  const s = Object.assign(createCardInstance(id, p, uid), { faceUp, setTurn: 0 });
  st.players[p].spells[slot] = s;
  return s;
}

function passChain(st) {
  let guard = 0;
  while (st.pending?.type === 'CHAIN_RESPONSE' && guard++ < 12) {
    st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;
  }
  return st;
}

export function registerBatchATests(test, assert) {
  test('Đợt A #1: Hồi Sinh Hào Kiệt (Monster Reborn: mộ 2 bên, chọn ATK/DEF, OPT 1 lần/lượt, check properlySummoned & chặn Thần)', () => {
    let st = duel(['hoi_sinh_hao_kiet', 'hoi_sinh_hao_kiet', 'dung_hop_hao_khi', 'le_loi', 'nguyen_trai'], ['ky_binh_dai_viet'], ['binh_ngo_kiem_thanh']);
    st.players[1].grave.push(createCardInstance('tran_hung_dao', 1, 'opp_thd'));
    st.players[0].grave.push(createCardInstance('binh_ngo_kiem_thanh', 0, 'bad_fus'));
    st.players[0].grave.push(createCardInstance('tan_vien_son_thanh', 0, 'div_gy'));
    st.players[0].grave.push(createCardInstance('nghia_quan_lam_son', 0, 'self_nq'));

    // Kích hoạt lá #1: chọn quái từ Mộ ĐỐI THỦ, Fusion chưa triệu hồi hợp lệ & Thần Minh phải bị loại khỏi validTargetUids
    const [r1, r2] = st.players[0].hand;
    st = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === r1.uid)).state;
    assert.equal(st.pending.type, 'SELECT_TARGET');
    assert.equal(st.pending.validTargetUids.includes('opp_thd'), true, 'Phải chọn được quái trong Mộ đối thủ');
    assert.equal(st.pending.validTargetUids.includes('bad_fus'), false, 'Cấm hồi sinh Dung hợp chưa từng triệu hồi hợp lệ');
    assert.equal(st.pending.validTargetUids.includes('div_gy'), false, 'Cấm hồi sinh Thần Minh từ Mộ');

    st = applyAction(st, { type: 'SELECT_TARGET', player: 0, targetUid: 'opp_thd' }).state;
    assert.equal(st.pending.type, 'SELECT_POSITION');
    assert.deepEqual(st.pending.choices, ['ATK', 'DEF']);
    st = passChain(applyAction(st, { type: 'SELECT_POSITION', player: 0, position: 'ATK' }).state);
    assert.equal(st.players[0].monsters[0].id, 'tran_hung_dao', 'Hồi sinh quái từ Mộ địch về sân mình');
    assert.equal(st.players[0].monsters[0].position, 'ATK');

    // Giới hạn OPT: lá #2 bị chặn cùng lượt, sang lượt sau mới kích hoạt được ở thế DEF!
    assert.equal(getLegalActions(st, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === r2.uid), false, 'OPT: không được dùng lá Hồi Sinh Hào Kiệt thứ 2 trong cùng lượt');
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    const act2 = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === r2.uid);
    assert.ok(act2, 'Sang lượt kế tiếp được dùng lá Hồi Sinh Hào Kiệt thứ 2');
    st = applyAction(st, act2).state;
    st = applyAction(st, { type: 'SELECT_TARGET', player: 0, targetUid: 'self_nq' }).state;
    st = passChain(applyAction(st, { type: 'SELECT_POSITION', player: 0, position: 'DEF' }).state);
    assert.equal(st.players[0].monsters[1].id, 'nghia_quan_lam_son');
    assert.equal(st.players[0].monsters[1].position, 'DEF');

    // Triệu hồi Dung hợp hợp lệ -> xuống Mộ -> hồi sinh lại ĐƯỢC!
    let fs = duel(['dung_hop_hao_khi', 'le_loi', 'nguyen_trai', 'hoi_sinh_hao_kiet'], ['ky_binh_dai_viet'], ['binh_ngo_kiem_thanh']);
    const poly = fs.players[0].hand.find((c) => c.id === 'dung_hop_hao_khi');
    fs = applyAction(fs, getLegalActions(fs, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === poly.uid)).state;
    const fusUid = fs.pending.candidates[0].uid;
    fs = applyAction(fs, { type: 'SELECT_FUSION_MONSTER', player: 0, fusionUid: fusUid }).state;
    fs = applyAction(fs, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: fs.players[0].hand.find((c) => c.id === 'le_loi').uid }).state;
    fs = passChain(applyAction(fs, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: fs.players[0].hand.find((c) => c.id === 'nguyen_trai').uid }).state);
    const summonedFus = fs.players[0].monsters.find((m) => m?.id === 'binh_ngo_kiem_thanh');
    assert.equal(summonedFus.properlySummoned, true, 'Dung hợp hợp lệ phải gắn cờ properlySummoned = true');

    // Chuyển vào Mộ giữ nguyên properlySummoned -> Hồi Sinh Hào Kiệt hồi sinh được!
    const fSlot = fs.players[0].monsters.findIndex((m) => m?.uid === summonedFus.uid);
    fs.players[0].monsters[fSlot] = null;
    fs.players[0].grave.push(summonedFus);
    const rev = fs.players[0].hand.find((c) => c.id === 'hoi_sinh_hao_kiet');
    fs = applyAction(fs, getLegalActions(fs, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === rev.uid)).state;
    assert.equal(fs.pending.validTargetUids.includes(summonedFus.uid), true, 'Dung hợp đã triệu hồi hợp lệ phải hồi sinh được');
    fs = applyAction(fs, { type: 'SELECT_TARGET', player: 0, targetUid: summonedFus.uid }).state;
    fs = passChain(applyAction(fs, { type: 'SELECT_POSITION', player: 0, position: 'ATK' }).state);
    assert.ok(fs.players[0].monsters.some((m) => m?.uid === summonedFus.uid), 'Hồi sinh Dung hợp hợp lệ thành công');
  });

  test('Đợt A #2 & #3: Phản Kích Thần Tốc (Mirror Force) & Chặn Đứng Tiến Quân (cost 1500 LP)', () => {
    // Mirror Force: phá toàn bộ quái thế Công địch, tha quái Thủ & Thần Minh, hủy đòn đánh
    let st = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    st.turn = 3;
    putMon(st, 0, 0, 'nghia_quan_lam_son', 'a1', 'ATK');
    putMon(st, 0, 1, 'hao_kiet_hoa_lu', 'a2', 'ATK');
    putMon(st, 0, 2, 'cung_thu_co_loa', 'd1', 'DEF');
    putMon(st, 0, 3, 'tan_vien_son_thanh', 'god_atk', 'ATK');
    putST(st, 1, 0, 'phan_kich_than_toc', 'mf1', false);

    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    st = applyAction(st, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'a1', targetUid: null }).state;
    const mfAct = getLegalActions(st, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'mf1');
    assert.ok(mfAct, 'Phản Kích Thần Tốc phải kích hoạt được khi địch tấn công');
    st = passChain(applyAction(st, mfAct).state);
    assert.equal(st.players[0].monsters[0], null, 'Quái tấn công (ATK) bị phá hủy');
    assert.equal(st.players[0].monsters[1], null, 'Quái ATK khác của địch cũng bị phá hủy');
    assert.equal(st.players[0].monsters[2]?.uid, 'd1', 'Quái ở thế Thủ phải sống sót');
    assert.equal(st.players[0].monsters[3]?.uid, 'god_atk', 'Thần Minh miễn nhiễm Bẫy phải sống sót');
    assert.equal(st.players[1].lp, 8000, 'Đòn tấn công bị hủy, LP không giảm');

    // Chặn Đứng Tiến Quân: 1600 LP kích hoạt được (còn 100 LP), 1500 LP bị chặn
    let s3 = duel(['chieu_hien_dai_si'], ['ky_binh_dai_viet']);
    s3.turn = 3; s3.players[1].lp = 1500;
    putST(s3, 1, 0, 'chan_dung_tien_quan', 'ct1', false);
    const chieu = s3.players[0].hand[0];
    const low = applyAction(s3, getLegalActions(s3, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === chieu.uid)).state;
    assert.equal(low.pending?.type === 'CHAIN_RESPONSE', false, '1500 LP không đủ trả cost 1500 LP nên không mở CHAIN_RESPONSE');
    assert.equal(low.pending?.type, 'SELECT_EFFECT_DISCARD', 'Phép giải quyết thẳng sang bước chọn bỏ 1 lá');

    s3.players[1].lp = 1600;
    let ok = applyAction(s3, getLegalActions(s3, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === chieu.uid)).state;
    const ctAct = getLegalActions(ok, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'ct1');
    assert.ok(ctAct, '1600 LP phải kích hoạt được Chặn Đứng Tiến Quân');
    ok = passChain(applyAction(ok, ctAct).state);
    assert.equal(ok.players[1].lp, 100, 'Trả đúng 1500 LP (1600 -> 100)');
  });

  test('Đợt A #4, #5, #6, #7: Hào Sâu (+200 DEF vĩnh viễn), Hịch Tướng Sĩ (+200 ATK vĩnh viễn), Kế Nghi Binh (DEF/SET), Cọc Bạch Đằng (1500)', () => {
    // #4 Hào Sâu Thành Cao: +200 DEF vĩnh viễn (qua hết lượt vẫn giữ) cho toàn bộ quái ngửa mình, không hồi LP
    let s4 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    s4.turn = 3;
    putMon(s4, 0, 0, 'nghia_quan_lam_son', 'att4', 'ATK');
    putST(s4, 1, 0, 'hao_sau_thanh_cao', 'hs4', false);
    s4.players[1].grave.push(createCardInstance('cung_thu_co_loa', 1, 'rev4')); // DEF 1300
    s4 = applyAction(s4, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s4 = applyAction(s4, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'att4', targetUid: null }).state;
    s4 = applyAction(s4, getLegalActions(s4, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'hs4')).state;
    s4 = passChain(applyAction(s4, { type: 'SELECT_TARGET', player: 1, targetUid: 'rev4' }).state);
    s4 = applyAction(s4, { type: 'CANCEL_ATTACK', player: 0 }).state;
    assert.equal(s4.players[1].lp, 8000, 'Không hồi LP');
    assert.equal(getEffectiveStats(s4, s4.players[1].monsters[0]).def, 1500, '1300 + 200 DEF');
    s4 = applyAction(s4, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    assert.equal(getEffectiveStats(s4, s4.players[1].monsters[0]).def, 1500, 'Buff +200 DEF giữ vĩnh viễn qua End Phase');

    // #5 Hịch Tướng Sĩ: +200 ATK vĩnh viễn, không cộng dồn trên cùng 1 quái, nhưng buff được quái khác ở lượt sau
    let s5 = duel(['hich_tuong_si'], ['ky_binh_dai_viet']);
    putMon(s5, 0, 0, 'nghia_quan_lam_son', 'h5_a', 'ATK'); // 1800
    putMon(s5, 0, 1, 'ky_binh_dai_viet', 'h5_b', 'ATK'); // 1500
    const hts = s5.players[0].hand[0];
    s5 = passChain(applyAction(s5, getLegalActions(s5, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === hts.uid)).state);
    s5 = applyAction(s5, getLegalActions(s5, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === hts.uid)).state;
    s5 = passChain(applyAction(s5, { type: 'SELECT_TARGET', player: 0, targetUid: 'h5_a' }).state);
    assert.equal(getEffectiveStats(s5, s5.players[0].monsters[0]).atk, 2000);
    s5 = applyAction(s5, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    s5 = applyAction(s5, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    assert.equal(getEffectiveStats(s5, s5.players[0].monsters[0]).atk, 2000, 'Hịch Tướng Sĩ giữ vĩnh viễn sang lượt mới');
    s5 = applyAction(s5, getLegalActions(s5, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === hts.uid)).state;
    assert.deepEqual(s5.pending.validTargetUids, ['h5_b'], 'Không cho buff chồng lên quái đã nhận Hịch Tướng Sĩ');
    s5 = passChain(applyAction(s5, { type: 'SELECT_TARGET', player: 0, targetUid: 'h5_b' }).state);
    assert.equal(getEffectiveStats(s5, s5.players[0].monsters[1]).atk, 1700);

    // #6 Kế Nghi Binh: chọn DEF hoặc SET (SET úp xuống & hủy Trang Bị đi kèm)
    let s6 = duel(['ke_nghi_binh', 'ke_nghi_binh'], ['ky_binh_dai_viet']);
    const eqMon = putMon(s6, 1, 0, 'nghia_quan_lam_son', 'k6_m', 'ATK');
    putST(s6, 1, 0, 'thuan_thien_kiem', 'k6_sw', true).equipTargetUid = 'k6_m';
    eqMon.equips = ['k6_sw'];
    const knb1 = s6.players[0].hand[0];
    s6 = applyAction(s6, getLegalActions(s6, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === knb1.uid)).state;
    s6 = passChain(applyAction(s6, { type: 'SELECT_TARGET', player: 0, targetUid: 'k6_m' }).state);
    assert.equal(s6.pending.type, 'SELECT_POSITION');
    assert.deepEqual(s6.pending.choices, ['DEF', 'SET']);
    s6 = passChain(applyAction(s6, { type: 'SELECT_POSITION', player: 0, position: 'SET' }).state);
    assert.equal(s6.players[1].monsters[0].faceUp, false, 'Kế Nghi Binh chọn SET phải úp quái xuống');
    assert.equal(s6.players[1].monsters[0].position, 'DEF');
    assert.equal(s6.players[1].spells[0], null, 'Úp quái xuống phải gỡ & phá Trang Bị đang gắn');

    // #7 Cọc Bạch Đằng: kích hoạt ở 1500 ATK, KHÔNG kích hoạt ở 1400 ATK
    let s7 = duel(['hoi_sinh_hao_kiet', 'hoi_sinh_hao_kiet'], ['ky_binh_dai_viet']);
    s7.turn = 3;
    putST(s7, 1, 0, 'coc_bach_dang', 'cbd7', false);
    s7.players[0].grave.push(createCardInstance('nguyen_trai', 0, 'g_1200')); // 1200 ATK
    s7.players[0].grave.push(createCardInstance('ky_binh_dai_viet', 0, 'g_1500')); // 1500 ATK
    const [rvA, rvB] = s7.players[0].hand;
    let low7 = applyAction(s7, getLegalActions(s7, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === rvA.uid)).state;
    low7 = applyAction(low7, { type: 'SELECT_TARGET', player: 0, targetUid: 'g_1200' }).state;
    low7 = applyAction(low7, { type: 'SELECT_POSITION', player: 0, position: 'ATK' }).state;
    assert.equal(low7.pending, null, '1200 ATK (< 1500) không kích hoạt Cọc Bạch Đằng');

    // Chuyển qua lượt tiếp theo (vì Hồi Sinh Hào Kiệt có OPT 1 lần/lượt)
    low7 = applyAction(low7, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    low7 = applyAction(low7, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    let hit7 = applyAction(low7, getLegalActions(low7, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === rvB.uid)).state;
    hit7 = applyAction(hit7, { type: 'SELECT_TARGET', player: 0, targetUid: 'g_1500' }).state;
    hit7 = applyAction(hit7, { type: 'SELECT_POSITION', player: 0, position: 'ATK' }).state;
    const fire7 = getLegalActions(hit7, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'cbd7');
    assert.ok(fire7, '1500 ATK (đúng ngưỡng 1500) phải kích hoạt được Cọc Bạch Đằng');
    hit7 = passChain(applyAction(hit7, fire7).state);
    assert.equal(hit7.players[0].monsters[1], null, 'Quái 1500 ATK bị Cọc Bạch Đằng phá hủy');
  });

  test('Đợt A #8, #9, #10 & AI smoke: Bình Ngô Kiếm Thánh (+200 vĩnh viễn), Từ Thạch 3500, Hai Bà Trưng (ATK/DEF/SET, bỏ heal)', () => {
    // #8 Bình Ngô Kiếm Thánh: gắn Thuận Thiên Kiếm = 3000 + 400 + 200 = 3600; phá kiếm (lần 1 bảo vệ, lần 2 phá) -> còn 3200; gắn kiếm thứ 2 -> vẫn 3600 (không cộng dồn)
    let s8 = duel(['thuan_thien_kiem', 'thuan_thien_kiem'], ['tap_kich_dem', 'tap_kich_dem']);
    putMon(s8, 0, 0, 'binh_ngo_kiem_thanh', 'bnkt', 'ATK');
    const [sw1, sw2] = s8.players[0].hand;
    s8 = applyAction(s8, getLegalActions(s8, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === sw1.uid)).state;
    s8 = passChain(applyAction(s8, { type: 'SELECT_TARGET', player: 0, targetUid: 'bnkt' }).state);
    assert.equal(getEffectiveStats(s8, s8.players[0].monsters[0]).atk, 3600, '3000 + 400 (kiếm) + 200 (vĩnh viễn) = 3600');

    // Sang lượt P1 phá kiếm 2 lần (lần 1 được bảo vệ, lần 2 phá) -> ATK còn 3200 vĩnh viễn!
    s8 = applyAction(s8, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const [tk1, tk2] = s8.players[1].hand;
    s8 = applyAction(s8, getLegalActions(s8, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === tk1.uid)).state;
    s8 = passChain(applyAction(s8, { type: 'SELECT_TARGET', player: 1, targetUid: sw1.uid }).state);
    assert.ok(s8.players[0].spells[0], 'Lần 1 Thuận Thiên Kiếm được Bình Ngô Kiếm Thánh bảo vệ');
    s8 = applyAction(s8, getLegalActions(s8, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === tk2.uid)).state;
    s8 = passChain(applyAction(s8, { type: 'SELECT_TARGET', player: 1, targetUid: sw1.uid }).state);
    assert.equal(s8.players[0].spells[0], null, 'Lần 2 Thuận Thiên Kiếm bị phá hủy');
    assert.equal(getEffectiveStats(s8, s8.players[0].monsters[0]).atk, 3200, 'Mất kiếm vẫn giữ vĩnh viễn +200 ATK (3200)');

    // Về lượt P0 gắn kiếm #2 -> không cộng dồn thêm +200 (3600, không phải 3800)
    s8 = applyAction(s8, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    s8 = applyAction(s8, getLegalActions(s8, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === sw2.uid)).state;
    s8 = passChain(applyAction(s8, { type: 'SELECT_TARGET', player: 0, targetUid: 'bnkt' }).state);
    assert.equal(getEffectiveStats(s8, s8.players[0].monsters[0]).atk, 3600, 'Không cộng dồn khi gắn lại Thuận Thiên Kiếm');

    // #9 Từ Thạch Hợp Thể: 3500 / 2800
    const valk = createCardInstance('tu_thach_hop_the', 0, 'v9');
    assert.equal(getEffectiveStats(null, valk).atk, 3500, 'Từ Thạch Hợp Thể ATK 3500');
    assert.equal(getEffectiveStats(null, valk).def, 2800, 'Từ Thạch Hợp Thể DEF 2800');

    // #10 Hai Bà Trưng: bỏ hồi 300 LP, Triệu hồi Đặc biệt Lv<=4 từ tay ở ATK/DEF/SET (SET bị che trong maskEventsForPlayer & không kích hoạt Cọc Bạch Đằng)
    let s10 = duel(['hai_ba_trung', 'ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    s10.turn = 3;
    putMon(s10, 0, 0, 'cung_thu_co_loa', 'fod10', 'ATK');
    putST(s10, 1, 0, 'coc_bach_dang', 'cbd10', false);
    const hbt = s10.players[0].hand.find((c) => c.id === 'hai_ba_trung');
    const kb = s10.players[0].hand.find((c) => c.id === 'ky_binh_dai_viet');
    s10 = applyAction(s10, { type: 'NORMAL_SUMMON', player: 0, cardUid: hbt.uid }).state;
    s10 = applyAction(s10, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 'fod10' }).state;
    assert.equal(s10.pending?.type, 'CONFIRM_TRIGGER');
    s10 = applyAction(s10, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    s10 = passChain(s10);
    assert.equal(s10.players[0].lp, 8000, 'Hai Bà Trưng đã bỏ hồi 300 LP');
    assert.equal(s10.pending?.type, 'SELECT_HAND_SUMMON');
    s10 = applyAction(s10, { type: 'SELECT_HAND_SUMMON', player: 0, cardUid: kb.uid }).state;
    assert.equal(s10.pending?.type, 'SELECT_POSITION');
    assert.deepEqual(s10.pending.choices, ['ATK', 'DEF', 'SET']);
    const setRes = applyAction(s10, { type: 'SELECT_POSITION', player: 0, position: 'SET' });
    assert.equal(setRes.state.players[0].monsters[1].faceUp, false, 'Hai Bà Trưng triệu hồi úp (SET) thành công');
    assert.equal(setRes.state.pending, null, 'Triệu hồi úp không kích hoạt Cọc Bạch Đằng');
    const oppMasked = maskEventsForPlayer(setRes.events, 1).find((e) => e.type === 'MONSTER_SUMMONED');
    assert.equal(oppMasked?.cardId, undefined, 'Triệu hồi úp phải giấu cardId khỏi sự kiện gửi đối thủ');

    // AI smoke test: AI giải quyết SELECT_POSITION hợp lệ không bị kẹt
    const ai = createDuelAI('hard');
    const pick = ai.chooseAction(s10, 0);
    assert.equal(pick.type, 'SELECT_POSITION', 'AI phải chọn SELECT_POSITION hợp lệ');
    assert.ok(['ATK', 'DEF', 'SET'].includes(pick.position));
  });
}
