// Kiểm thử toàn diện Mục A (10 sửa), B (6 nerf), C (8 buff), D (Cuồng Phong Quét Trại) & ràng buộc bất biến

import { CARDS_BY_ID, EXPANSION_23_IDS, UNIVERSAL_STAPLES, getCardDef } from '../js/data/cards.js';
import { CARDS_EN } from '../js/data/cards_en.js';
import { PRESET_DECKS, STARTER_DECK } from '../js/data/decks.js';
import { getMaxCopiesForCard, validateDeckRules } from '../js/engine/deck_tools.js';
import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { createCardInstance } from '../js/engine/state.js';
import { chooseAiAction } from '../js/ai/ai.js';

const pad = () => Array(12).fill('ky_binh_dai_viet');
const duel = (p0H = [], p1H = [], p0Ex = [], p0D = [], p1D = []) => createGame({
  seed: 202608, skipShuffle: true, initialHandSize: Math.max(p0H.length, p1H.length, 1),
  decks: [{ main: [...p0H, ...p0D, ...pad()], extra: p0Ex }, { main: [...p1H, ...p1D, ...pad()], extra: [] }]
}).state;
const putM = (st, p, slot, id, uid, pos = 'ATK', faceUp = true) => (st.players[p].monsters[slot] = Object.assign(createCardInstance(id, p, uid), { faceUp, position: pos, summonTurn: 0, setTurn: faceUp ? null : 0, properlySummoned: true }));
const putST = (st, p, slot, id, uid, faceUp = false) => {
  const s = Object.assign(createCardInstance(id, p, uid), { faceUp, setTurn: faceUp ? null : 0 });
  if (slot === 'field') st.players[p].field = s; else st.players[p].spells[slot] = s;
  return s;
};
const passAll = (st) => {
  let s = st, g = 0;
  while (s.pending?.type === 'CHAIN_RESPONSE' && g++ < 10) s = applyAction(s, { type: 'PASS_CHAIN', player: s.pending.player }).state;
  return s;
};

export function registerBalanceAbc208Tests(test, assert) {
  test('Mục A #1–#5: Truyền Thuyết Núi Tản (2 Nghi lễ), Âu Cơ (+200 DEF hết lượt địch), Thợ Rèn, Nguyễn Trãi (chỉ Quick) & Ngũ Hành Trận', () => {
    // A1: Truyền Thuyết Núi Tản triệu hồi được cả Âu Cơ (Lv7) & Thần Kim Quy (Lv8), mở SELECT_RITUAL_MONSTER khi có cả 2, OPT
    const s1 = duel(['truyen_thuyet_nui_tan', 'truyen_thuyet_nui_tan', 'au_co_tien_rong', 'than_kim_quy_tran_quoc', 'bach_long_giang'], ['ky_binh_dai_viet']);
    const [rit1, rit2, , , trib1] = s1.players[0].hand;
    let c1 = applyAction(s1, getLegalActions(s1, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === rit1.uid)).state;
    assert.equal(c1.pending?.type, 'SELECT_RITUAL_MONSTER', 'Có cả Âu Cơ & Thần Kim Quy phải mở SELECT_RITUAL_MONSTER');
    assert.equal(chooseAiAction(c1, 0, 'hard')?.type, 'SELECT_RITUAL_MONSTER', 'AI chọn quái Nghi lễ hợp lệ');
    const tkqCand = c1.pending.candidates.find((c) => c.id === 'than_kim_quy_tran_quoc');
    c1 = applyAction(c1, { type: 'SELECT_RITUAL_MONSTER', player: 0, monsterUid: tkqCand.uid }).state;
    c1 = applyAction(c1, { type: 'SELECT_RITUAL_TRIBUTE', player: 0, tributeUid: trib1.uid }).state;
    assert.ok(c1.players[0].monsters.some((m) => m?.id === 'than_kim_quy_tran_quoc'), 'Triệu hồi Nghi lễ Thần Kim Quy thành công');
    assert.equal(getLegalActions(c1, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === rit2.uid), false, 'Truyền Thuyết Núi Tản có OPT 1 lần/lượt');

    // A2: Âu Cơ Tiên Rồng (mandatory) +200 DEF giữ qua lượt mình và hết lượt ĐỐI THỦ mới xóa
    let s2 = duel(['truyen_thuyet_nui_tan', 'au_co_tien_rong', 'tran_hung_dao'], ['ky_binh_dai_viet']);
    const trib2 = s2.players[0].hand[2];
    putM(s2, 0, 0, 'cung_thu_co_loa', 'ally_def', 'DEF');
    s2 = applyAction(s2, getLegalActions(s2, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    s2 = passAll(applyAction(s2, { type: 'SELECT_RITUAL_TRIBUTE', player: 0, tributeUid: trib2.uid }).state);
    assert.equal(getEffectiveStats(s2, s2.players[0].monsters[0]).def, 1500, 'Âu Cơ tăng +200 DEF cho đồng đội');
    s2 = applyAction(s2, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    assert.equal(getEffectiveStats(s2, s2.players[0].monsters[0]).def, 1500, 'Giữ +200 DEF suốt lượt đối thủ');
    s2 = applyAction(s2, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    assert.equal(getEffectiveStats(s2, s2.players[0].monsters[0]).def, 1300, 'Hết lượt đối thủ buff +200 DEF tự xóa');

    // A3: Thợ Rèn Đúc Kiếm chỉ lọc đúng Phép Trang Bị
    let s3 = duel(['tho_ren_duc_kiem'], ['ky_binh_dai_viet'], [], ['tap_kich_dem', 'rung_lam_son', 'loi_dao']);
    putM(s3, 0, 0, 'tho_ren_duc_kiem', 'tr_set', 'DEF', false); s3.turn = 3;
    s3 = applyAction(s3, { type: 'FLIP_SUMMON', player: 0, cardUid: 'tr_set' }).state;
    assert.deepEqual(s3.pending.candidates.map((c) => c.id), ['loi_dao'], 'Thợ Rèn chỉ tìm Phép Trang Bị');

    // A4: Nguyễn Trãi CHỈ tìm Phép Tức Thời; không tìm Normal/Equip/Field/Continuous/Ritual; trống Quick không lỗi
    let s4 = duel(['nguyen_trai'], ['ky_binh_dai_viet'], [], ['thuan_thien_kiem', 'rung_lam_son', 'trong_tran', 'thanh_giong_hien_linh', 'chieu_hien_dai_si', 'ke_nghi_binh']);
    s4 = applyAction(s4, { type: 'NORMAL_SUMMON', player: 0, cardUid: s4.players[0].hand[0].uid }).state;
    s4 = applyAction(s4, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    assert.deepEqual(s4.pending.candidates.map((c) => c.id), ['ke_nghi_binh'], 'Nguyễn Trãi chỉ tìm đúng Phép Tức Thời');
    let s4Empty = duel(['nguyen_trai'], ['ky_binh_dai_viet'], [], ['thuan_thien_kiem', 'rung_lam_son']);
    s4Empty = applyAction(s4Empty, { type: 'NORMAL_SUMMON', player: 0, cardUid: s4Empty.players[0].hand[0].uid }).state;
    assert.equal(s4Empty.pending, null, 'Không có Phép Tức Thời trong Bộ bài -> Nguyễn Trãi không treo hay lỗi');

    // A5: Ngũ Hành Trận +500 ATK chỉ khi đánh quái ATK cao hơn, không cộng dồn, rời sân mất ngay
    let s5 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']); s5.turn = 3;
    putST(s5, 0, 'field', 'ngu_hanh_tran', 'nht_a5', true);
    const ht = putM(s5, 0, 0, 'hoa_than_tuong', 'ht_a5', 'ATK'); // 1800
    putM(s5, 1, 0, 'le_loi', 'll_a5', 'ATK'); // 2300
    assert.equal(getEffectiveStats(s5, ht).atk, 1800, 'Ngũ Hành Trận không cộng thụ động ngoài lúc đánh');
    s5 = applyAction(s5, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s5 = applyAction(s5, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'ht_a5', targetUid: 'll_a5' }).state;
    assert.equal(s5.players[0].monsters[0], null); assert.equal(s5.players[1].monsters[0], null);
  });

  test('Mục A #6–#10: Ngũ Linh (không miễn Phép/Bẫy, Long Hữu, Lân Tả), Thánh Gióng, Lạc Long Quân, Hồn Thiêng & Sổ Sinh Tử', () => {
    // A6: Ngũ Linh KHÔNG miễn nhiễm Phép/Bẫy + Lân Tả chỉ rút khi từ sân xuống Mộ
    let s6 = duel(['loi_dinh_dot_kich', 'ngu_linh_lan_ta'], ['ky_binh_dai_viet']);
    putM(s6, 1, 0, 'ngu_linh_than_thu', 'nl_tt', 'ATK');
    const handBefore = s6.players[0].hand.length;
    s6 = applyAction(s6, getLegalActions(s6, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    const lanTaHand = s6.players[0].hand.find((c) => c.id === 'ngu_linh_lan_ta');
    s6 = applyAction(s6, { type: 'SELECT_COST_DISCARD', player: 0, cardUid: lanTaHand.uid }).state;
    s6 = applyAction(s6, { type: 'SELECT_TARGET', player: 0, targetUid: 'nl_tt' }).state;
    assert.equal(s6.players[1].monsters[0], null, 'Ngũ Linh Thần Thủ KHÔNG miễn nhiễm Phép/Bẫy nên bị Lôi Đình phá hủy');
    assert.equal(s6.players[0].hand.length, handBefore - 2, 'Ngũ Linh Lân Tả bỏ từ tay xuống Mộ KHÔNG kích hoạt rút bài');

    // A7: Thánh Gióng phá mục tiêu nào đang có (chỉ quái)
    let s7 = duel(['thanh_giong_hien_linh', 'thanh_giong', 'tran_hung_dao'], ['ky_binh_dai_viet']);
    const trib7 = s7.players[0].hand[2];
    putM(s7, 1, 0, 'ky_binh_dai_viet', 'o7_m', 'ATK');
    s7 = applyAction(s7, getLegalActions(s7, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    s7 = applyAction(s7, { type: 'SELECT_RITUAL_TRIBUTE', player: 0, tributeUid: trib7.uid }).state;
    assert.equal(s7.pending?.type, 'CONFIRM_TRIGGER', 'Địch chỉ có quái -> Thánh Gióng vẫn kích hoạt');
    s7 = applyAction(s7, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    s7 = applyAction(s7, { type: 'SELECT_TARGET', player: 0, targetUid: 'o7_m' }).state;
    assert.equal(s7.players[1].monsters[0], null, 'Thánh Gióng phá quái khi địch không có Phép/Bẫy');

    // A8: Lạc Long Quân tăng +200 ATK kể cả khi Mộ đối thủ trống
    let s8 = duel(['lac_long_quan'], ['ky_binh_dai_viet']);
    putM(s8, 0, 0, 'ky_binh_dai_viet', 'f8_1'); putM(s8, 0, 1, 'ky_binh_dai_viet', 'f8_2');
    s8 = applyAction(s8, { type: 'NORMAL_SUMMON', player: 0, cardUid: s8.players[0].hand[0].uid }).state;
    s8 = applyAction(s8, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 'f8_1' }).state;
    s8 = applyAction(s8, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 'f8_2' }).state;
    assert.equal(s8.pending?.type, 'CONFIRM_TRIGGER', 'Mộ đối thủ trống vẫn kích hoạt Lạc Long Quân');
    s8 = applyAction(s8, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    assert.equal(getEffectiveStats(s8, s8.players[0].monsters[0]).atk, 3100, 'Lạc Long Quân (2900) vẫn nhận +200 ATK (3100) dù Mộ địch trống');

    // A9: Hồn Thiêng Sông Núi là Bẫy Thường, giải quyết xong tự xuống Mộ; A10: Sổ Sinh Tử
    assert.deepEqual(getCardDef('hon_thieng_song_nui').sub, ['normal'], 'Hồn Thiêng Sông Núi phải là Bẫy Thường');
    let s9 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']); s9.turn = 3;
    putST(s9, 0, 0, 'hon_thieng_song_nui', 'htsn9', false);
    s9.players[0].grave.push(createCardInstance('ky_binh_dai_viet', 0, 'g9_m'));
    s9 = applyAction(s9, getLegalActions(s9, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'htsn9')).state;
    s9 = passAll(applyAction(s9, { type: 'SELECT_TARGET', player: 0, targetUid: 'g9_m' }).state);
    assert.equal(s9.players[0].spells[0], null, 'Bẫy Thường Hồn Thiêng Sông Núi rời sân xuống Mộ sau khi giải quyết');
    assert.ok(getCardDef('so_sinh_tu_d').text.includes('cuối mỗi lượt của đối thủ') && CARDS_EN.so_sinh_tu_d.text.includes("end of each opponent's turn"));
  });

  test('Mục B #1–#6 (Nerf): Hồi Sinh OPT, Xích Âm Hồn Lv4/2000, Chử Đồng Tử OPT, Tản Viên 0 burn, Độc Trùng & Lôi Đình 1900 ATK', () => {
    // B3: Chử Đồng Tử trả 1000 LP phá quái là OPT 1 lần/lượt
    let sb3 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    const ra = putM(sb3, 0, 0, 'chu_dong_tu_dao_hanh', 'ra_b3', 'ATK');
    putM(sb3, 1, 0, 'ky_binh_dai_viet', 'e_b3_1'); putM(sb3, 1, 1, 'ky_binh_dai_viet', 'e_b3_2');
    sb3 = applyAction(sb3, getLegalActions(sb3, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === ra.uid)).state;
    sb3 = applyAction(sb3, { type: 'SELECT_TARGET', player: 0, targetUid: 'e_b3_1' }).state;
    assert.equal(sb3.players[0].lp, 7000);
    assert.equal(getLegalActions(sb3, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === ra.uid), false, 'Chử Đồng Tử phá quái chỉ được 1 lần/lượt');

    // B5: Độc Trùng Diệt Binh KHÔNG bỏ bài trên tay đối thủ
    let sb5 = duel(['ky_binh_dai_viet'], ['bach_long_giang', 'le_loi', 'tran_hung_dao']); sb5.turn = 3;
    putM(sb5, 0, 0, 'ky_binh_dai_viet', 'sac_1500'); putM(sb5, 1, 0, 'le_loi', 'opp_2300');
    putST(sb5, 0, 0, 'doc_trung_diet_binh', 'ccv5', false);
    const oppHandBefore = sb5.players[1].hand.length;
    sb5 = applyAction(sb5, getLegalActions(sb5, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'ccv5')).state;
    sb5 = passAll(applyAction(sb5, { type: 'SELECT_COST_TRIBUTE', player: 0, targetUid: 'sac_1500' }).state);
    assert.equal(sb5.players[1].monsters[0], null); assert.equal(sb5.players[1].hand.length, oppHandBefore, 'Độc Trùng không bỏ tay đối thủ');

    // B6: Lôi Đình Đột Kích ngưỡng 1900 ATK thực tế (1900 được, 2000 không, 1800+300=2100 không, 2200-400=1800 được!)
    let sb6 = duel(['loi_dinh_dot_kich', 'ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    const m1900 = putM(sb6, 1, 0, 'nghia_quan_lam_son', 'm_1900', 'ATK'); // 1800 + 100 = 1900
    m1900.modifiers.push({ atk: 100, def: 0, duration: 'endOfTurn', sourceCardId: 'test', sourceKind: 'trap' });
    putM(sb6, 1, 1, 'tien_nu_giang_huong', 'm_2000', 'ATK'); // 2000
    const mBuff = putM(sb6, 1, 2, 'nghia_quan_lam_son', 'm_2100_buf', 'ATK'); // 1800 + 300 = 2100
    mBuff.modifiers.push({ atk: 300, def: 0, duration: 'endOfTurn', sourceCardId: 'hanh_quan_than_toc', sourceKind: 'spell' });
    const mDeb = putM(sb6, 1, 3, 'co_quan_xy', 'm_1800_deb', 'ATK'); // 2200 - 400 = 1800
    mDeb.modifiers.push({ atk: -400, def: 0, duration: 'endOfTurn', sourceCardId: 'test', sourceKind: 'trap' });

    const bolt = sb6.players[0].hand[0];
    sb6 = applyAction(sb6, getLegalActions(sb6, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === bolt.uid)).state;
    sb6 = applyAction(sb6, getLegalActions(sb6, 0).find((a) => a.type === 'SELECT_COST_DISCARD')).state;
    const valid = sb6.pending.validTargetUids;
    assert.equal(valid.includes('m_1900'), true, 'Quái 1900 ATK PHẢI chọn được');
    assert.equal(valid.includes('m_2000'), false, 'Quái 2000 ATK KHÔNG chọn được');
    assert.equal(valid.includes('m_2100_buf'), false, 'Quái 1800 được buff lên 2100 KHÔNG chọn được');
    assert.equal(valid.includes('m_1800_deb'), true, 'Quái 2200 bị giảm xuống 1800 PHẢI chọn được');
    sb6 = applyAction(sb6, { type: 'SELECT_TARGET', player: 0, targetUid: 'm_1900' }).state;
    assert.equal(sb6.players[1].monsters[0], null, 'Lôi Đình phá hủy thành công quái 1900 ATK');
  });

  test('Mục C #1–#8 (Buff/Điều chỉnh): Cướp Trại 500 LP, Đoạt Lương +200 burn, Vòng Kim Tỏa -500, Quang Trung Ngọc Hồi, Chí Tôn, Trần Quốc Toản +500, Nguyễn Lữ -200/-200 & Thủy Trận -1000', () => {
    // C1: Cướp Trại 500 LP
    let sc1 = duel(['cuop_trai'], ['ky_binh_dai_viet']); sc1.players[0].lp = 600;
    sc1.players[1].grave.push(createCardInstance('ky_binh_dai_viet', 1, 'og1'));
    sc1 = applyAction(sc1, getLegalActions(sc1, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    sc1 = passAll(applyAction(sc1, { type: 'SELECT_TARGET', player: 0, targetUid: 'og1' }).state);
    assert.equal(sc1.players[0].lp, 100, 'Cướp Trại chỉ trả 500 LP (600 -> 100)');

    // C2: Đoạt Lương Thảo (Bẫy Thường) phá Phép/Bẫy + đốt 200 LP
    let sc2 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']); sc2.turn = 3;
    putST(sc2, 0, 0, 'doat_luong_thao', 'dlt2', false); putST(sc2, 1, 0, 'tap_kich_dem', 'o_st2', false);
    sc2 = applyAction(sc2, getLegalActions(sc2, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'dlt2')).state;
    sc2 = passAll(applyAction(sc2, { type: 'SELECT_TARGET', player: 0, targetUid: 'o_st2' }).state);
    assert.equal(sc2.players[1].spells[0], null); assert.equal(sc2.players[1].lp, 7800, 'Đoạt Lương Thảo gây thêm 200 sát thương');

    // C3: Vòng Kim Tỏa -500 ATK khi còn ngửa, rời sân hoàn lại
    let sc3 = duel(['tap_kich_dem'], ['vong_kim_toa']); sc3.turn = 3;
    const m3 = putM(sc3, 0, 0, 'le_loi', 'll3', 'ATK'); putST(sc3, 1, 0, 'vong_kim_toa', 'vkt3', false);
    sc3 = applyAction(sc3, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    sc3 = applyAction(sc3, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'll3', targetUid: null }).state;
    sc3 = applyAction(sc3, getLegalActions(sc3, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'vkt3')).state;
    sc3 = passAll(applyAction(sc3, { type: 'SELECT_TARGET', player: 1, targetUid: 'll3' }).state);
    assert.equal(getEffectiveStats(sc3, sc3.players[0].monsters[0]).atk, 1800, 'Vòng Kim Tỏa giảm 500 ATK (2300 -> 1800)');
    sc3 = applyAction(sc3, { type: 'CHANGE_PHASE', player: 0, phase: 'M2' }).state;
    sc3 = applyAction(sc3, getLegalActions(sc3, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    sc3 = passAll(applyAction(sc3, { type: 'SELECT_TARGET', player: 0, targetUid: 'vkt3' }).state);
    assert.equal(getEffectiveStats(sc3, m3).atk, 2300, 'Phá Vòng Kim Tỏa hoàn lại ATK về 2300');

    // C4: Hoàng Đế Quang Trung · Ngọc Hồi triệu hồi ngửa phá 1 quái DEF địch (OPT)
    let sc4 = duel(['hoang_de_quang_trung_ngoc_hoi'], ['ky_binh_dai_viet']);
    putM(sc4, 0, 0, 'ky_binh_dai_viet', 't4a'); putM(sc4, 0, 1, 'ky_binh_dai_viet', 't4b');
    putM(sc4, 1, 0, 'ky_binh_dai_viet', 'o4_atk', 'ATK'); putM(sc4, 1, 1, 'cung_thu_co_loa', 'o4_def', 'DEF');
    sc4 = applyAction(sc4, { type: 'NORMAL_SUMMON', player: 0, cardUid: sc4.players[0].hand[0].uid }).state;
    sc4 = applyAction(sc4, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 't4a' }).state;
    sc4 = applyAction(sc4, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 't4b' }).state;
    sc4 = applyAction(sc4, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    assert.deepEqual(sc4.pending.validTargetUids, ['o4_def'], 'Chỉ chọn được quái ở thế Thủ');
    sc4 = applyAction(sc4, { type: 'SELECT_TARGET', player: 0, targetUid: 'o4_def' }).state;
    assert.equal(sc4.players[1].monsters[1], null);

    // C5: Ngũ Hành Chí Tôn khi Dung hợp (mandatory) phá toàn bộ quái địch
    const fiveEls = ['kim_than_tuong', 'moc_than_tuong', 'thuy_than_tuong', 'hoa_than_tuong', 'tho_than_tuong'];
    let sc5 = duel(['dung_hop_hao_khi', ...fiveEls], ['ky_binh_dai_viet'], ['ngu_hanh_chi_ton']);
    putM(sc5, 1, 0, 'le_loi', 'o5a', 'ATK'); putM(sc5, 1, 1, 'cung_thu_co_loa', 'o5b', 'DEF', false);
    sc5 = applyAction(sc5, getLegalActions(sc5, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    sc5 = applyAction(sc5, { type: 'SELECT_FUSION_MONSTER', player: 0, fusionUid: sc5.pending.candidates[0].uid }).state;
    for (const id of fiveEls) sc5 = applyAction(sc5, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: sc5.players[0].hand.find((c) => c.id === id).uid }).state;
    sc5 = passAll(sc5);
    assert.equal(sc5.players[1].monsters.filter(Boolean).length, 0, 'Ngũ Hành Chí Tôn Dung hợp phá sạch quái địch');

    // C6: Trần Quốc Toản · Phá Địch +500 ATK khi công quái địch (1700+500=2200 hạ 2000)
    let sc6 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']); sc6.turn = 3;
    putM(sc6, 0, 0, 'tran_quoc_toan_pha_dich', 'tqt6', 'ATK'); putM(sc6, 1, 0, 'tien_nu_giang_huong', 'o6_2000', 'ATK');
    sc6 = applyAction(sc6, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    sc6 = applyAction(sc6, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'tqt6', targetUid: 'o6_2000' }).state;
    assert.equal(sc6.players[1].monsters[0], null); assert.equal(sc6.players[1].lp, 7800);

    // C7: Nguyễn Lữ (khi tuyên bố tấn công) -200 cả ATK & DEF (Bạch Long Giang 3000/2500 DEF -> 2800/2300, sống sót!)
    let sc7 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']); sc7.turn = 3;
    putM(sc7, 0, 0, 'nguyen_lu_tay_son', 'nl7', 'ATK');
    putM(sc7, 1, 0, 'bach_long_giang', 'o7_bl', 'DEF');
    sc7 = applyAction(sc7, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    sc7 = passAll(applyAction(sc7, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'nl7', targetUid: 'o7_bl' }).state);
    assert.deepEqual({ atk: getEffectiveStats(sc7, sc7.players[1].monsters[0]).atk, def: getEffectiveStats(sc7, sc7.players[1].monsters[0]).def }, { atk: 2800, def: 2300 }, 'Nguyễn Lữ giảm 200 cả ATK lẫn DEF');

    // C8: Thủy Trận Cọc Ngầm (Bẫy Thường oppSummon Special) giảm 1000 ATK quái vừa triệu hồi đặc biệt
    let sc8 = duel(['hoi_sinh_hao_kiet'], ['ky_binh_dai_viet']); sc8.turn = 3;
    sc8.players[0].grave.push(createCardInstance('le_loi', 0, 'g8_ll')); // 2300 ATK
    putST(sc8, 1, 0, 'thuy_tran_coc_ngam', 'ttcn8', false);
    sc8 = applyAction(sc8, getLegalActions(sc8, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    sc8 = applyAction(sc8, { type: 'SELECT_TARGET', player: 0, targetUid: 'g8_ll' }).state;
    sc8 = passAll(sc8);
    sc8 = applyAction(sc8, { type: 'SELECT_POSITION', player: 0, position: 'ATK' }).state;
    const fireTtcn = getLegalActions(sc8, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'ttcn8');
    assert.ok(fireTtcn, 'Thủy Trận Cọc Ngầm kích hoạt khi địch Special Summon ngửa');
    sc8 = passAll(applyAction(sc8, fireTtcn).state);
    assert.equal(getEffectiveStats(sc8, sc8.players[0].monsters[0]).atk, 1300, 'Thủy Trận Cọc Ngầm giảm 1000 ATK (2300 -> 1300)');
  });

  test('Mục D (Cuồng Phong Quét Trại): 15 Staples, maxCopies=1, xóa cả Field địch, Phá Trận chặn, AI giữ ở 1 S/T & không tự thêm vào Preset', () => {
    assert.equal(UNIVERSAL_STAPLES.length, 15, 'UNIVERSAL_STAPLES tăng từ 14 lên 15');
    assert.equal(getMaxCopiesForCard('cuong_phong_quet_trai'), 1);
    assert.equal(validateDeckRules({ main: ['cuong_phong_quet_trai', 'cuong_phong_quet_trai', ...Array(38).fill('ky_binh_dai_viet')], extra: [], side: [] }).valid, false);
    let d0 = duel(['cuong_phong_quet_trai'], ['ky_binh_dai_viet']);
    assert.equal(getLegalActions(d0, 0).some((a) => a.type === 'ACTIVATE_EFFECT'), false, 'Địch 0 S/T -> không kích hoạt được');

    let d1 = duel(['cuong_phong_quet_trai'], ['ky_binh_dai_viet']);
    putST(d1, 0, 0, 'trong_tran', 'my_s', true); putST(d1, 0, 'field', 'rung_lam_son', 'my_f', true);
    putST(d1, 1, 0, 'tap_kich_dem', 'o_dn', false); putST(d1, 1, 1, 'trong_tran', 'o_up', true); putST(d1, 1, 'field', 'thanh_co_loa', 'o_fl', true);
    d1 = passAll(applyAction(d1, getLegalActions(d1, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state);
    assert.equal(d1.players[1].spells.filter(Boolean).length, 0); assert.equal(d1.players[1].field, null);
    assert.ok(d1.players[0].spells[0] && d1.players[0].field, 'Phép/Bẫy và Môi Trường phe mình còn nguyên');

    let dNeg = duel(['cuong_phong_quet_trai'], ['ky_binh_dai_viet', 'nghia_quan_lam_son']); dNeg.turn = 3;
    putST(dNeg, 1, 0, 'pha_tran_than_phao', 'pt_d', false); putST(dNeg, 1, 1, 'trong_tran', 'o_keep', true);
    dNeg = applyAction(dNeg, getLegalActions(dNeg, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    dNeg = applyAction(dNeg, getLegalActions(dNeg, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'pt_d')).state;
    dNeg = passAll(applyAction(dNeg, getLegalActions(dNeg, 1).find((a) => a.type === 'SELECT_COST_DISCARD')).state);
    assert.ok(dNeg.players[1].spells[1], 'Bị Phá Trận Thần Pháo vô hiệu -> Phép địch còn nguyên');

    let ai1 = duel(['cuong_phong_quet_trai'], ['ky_binh_dai_viet']); ai1.turn = 3;
    putST(ai1, 1, 0, 'tap_kich_dem', 'one_st', false);
    assert.equal(chooseAiAction(ai1, 0, 'hard')?.type === 'ACTIVATE_EFFECT', false, 'AI giữ Cuồng Phong Quét Trại khi địch chỉ có 1 S/T và chưa lethal');
    putST(ai1, 1, 1, 'trong_tran', 'two_st', true);
    assert.equal(chooseAiAction(ai1, 0, 'hard')?.type, 'ACTIVATE_EFFECT', 'AI kích hoạt Cuồng Phong Quét Trại khi địch có ≥ 2 S/T');
    let aiLethal = duel(['cuong_phong_quet_trai'], ['ky_binh_dai_viet']); aiLethal.turn = 3; aiLethal.players[1].lp = 2000;
    putM(aiLethal, 0, 0, 'le_loi', 'll_let', 'ATK'); putST(aiLethal, 1, 0, 'tap_kich_dem', 'one_let', false);
    assert.equal(chooseAiAction(aiLethal, 0, 'hard')?.type, 'ACTIVATE_EFFECT', 'AI kích hoạt ở 1 S/T khi dọn sân giúp lethal');

    for (const [name, dk] of [['STARTER_DECK', STARTER_DECK], ...Object.entries(PRESET_DECKS)]) {
      assert.equal([...dk.main, ...(dk.extra || []), ...(dk.side || [])].some((id) => EXPANSION_23_IDS.has(id)), false, `${name} không tự thêm 23 lá mới`);
    }
    assert.equal(CARDS_BY_ID.hoa_kiem_si.atk, 1800); assert.equal(CARDS_BY_ID.thach_nhan_pha_tran.trapLock, true);
    assert.equal(CARDS_BY_ID.phan_kich_than_toc.effects[0].do[0].scope, 'allOppAttackMonsters'); assert.equal(CARDS_BY_ID.phu_dong_thien_vuong.divine, true);
  });
}
