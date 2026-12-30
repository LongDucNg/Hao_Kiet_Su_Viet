// Kiểm thử Mục E (Phần 1): 6 lá Long Cơ & 6 lá Thần Phù (đủ case hợp lệ và không hợp lệ)

import { getMaxCopiesForCard } from '../js/engine/deck_tools.js';
import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { createCardInstance } from '../js/engine/state.js';

const pad = () => Array(12).fill('ky_binh_dai_viet');
const duel = (p0H = [], p1H = [], p0Ex = [], p0D = []) => createGame({
  seed: 202609, skipShuffle: true, initialHandSize: Math.max(p0H.length, p1H.length, 1),
  decks: [{ main: [...p0H, ...p0D, ...pad()], extra: p0Ex }, { main: [...p1H, ...pad()], extra: [] }]
}).state;
const putM = (st, p, slot, id, uid, pos = 'ATK', faceUp = true) => (st.players[p].monsters[slot] = Object.assign(createCardInstance(id, p, uid), { faceUp, position: pos, summonTurn: 0, setTurn: faceUp ? null : 0, properlySummoned: true }));
const putST = (st, p, slot, id, uid, faceUp = false) => (st.players[p].spells[slot] = Object.assign(createCardInstance(id, p, uid), { faceUp, setTurn: faceUp ? null : 0 }));
const passAll = (st) => {
  let s = st, g = 0;
  while (s.pending?.type === 'CHAIN_RESPONSE' && g++ < 10) s = applyAction(s, { type: 'PASS_CHAIN', player: s.pending.player }).state;
  return s;
};

export function registerExpansionE1Tests(test, assert) {
  test('Mục E Long Cơ (6 lá): Lõi Hắc Cơ, Giản Lược Cơ Quan, Cơ Quan Tĩnh Lặng, Hoán Hồn Đoạt Xá, Vòng Lửa Diệt Vong & Hải Mã Cơ Quan', () => {
    // 1. Lõi Hắc Cơ: bỏ 1 lá trục xuất quái ngửa; thiếu bài bỏ bị chặn
    let s1 = duel(['loi_hac_co'], ['ky_binh_dai_viet']);
    putM(s1, 1, 0, 'le_loi', 'o1', 'ATK');
    assert.equal(getLegalActions(s1, 0).some((a) => a.type === 'ACTIVATE_EFFECT'), false, 'Lõi Hắc Cơ thiếu bài bỏ phải bị chặn');
    s1.players[0].hand.push(createCardInstance('ky_binh_dai_viet', 0, 'd1'));
    s1 = applyAction(s1, getLegalActions(s1, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    s1 = applyAction(s1, { type: 'SELECT_COST_DISCARD', player: 0, cardUid: 'd1' }).state;
    s1 = applyAction(s1, { type: 'SELECT_TARGET', player: 0, targetUid: 'o1' }).state;
    assert.equal(s1.players[1].banished.length, 1, 'Lõi Hắc Cơ trục xuất quái ngửa thành công');

    // 2. Giản Lược Cơ Quan: giảm 2 Cấp toàn bộ quái trên tay đến hết lượt (Lv5->3 gọi không cần hiến tế)
    let s2 = duel(['gian_luoc_co_quan', 'ky_binh_dai_viet', 'nguyen_xi', 'bach_long_giang'], ['ky_binh_dai_viet']);
    const [, disc2, nx] = s2.players[0].hand;
    assert.equal(getLegalActions(s2, 0).some((a) => a.type === 'NORMAL_SUMMON' && a.cardUid === nx.uid), false, 'Chưa giảm cấp: Lv5 cần 1 hiến tế');
    s2 = applyAction(s2, getLegalActions(s2, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    s2 = applyAction(s2, { type: 'SELECT_COST_DISCARD', player: 0, cardUid: disc2.uid }).state;
    assert.equal(getLegalActions(s2, 0).some((a) => a.type === 'NORMAL_SUMMON' && a.cardUid === nx.uid), true, 'Sau Giản Lược: Lv5->3 gọi không cần hiến tế');
    s2 = applyAction(s2, { type: 'NORMAL_SUMMON', player: 0, cardUid: nx.uid }).state;
    assert.ok(s2.players[0].monsters.some((m) => m?.id === 'nguyen_xi'));

    // 3. Cơ Quan Tĩnh Lặng: hồi sinh Quái Thường ở DEF và không thể tấn công; chặn Quái Hiệu Ứng
    let s3 = duel(['co_quan_tinh_lang'], ['ky_binh_dai_viet']);
    s3.players[0].grave.push(createCardInstance('le_loi', 0, 'eff_gy'));
    assert.equal(getLegalActions(s3, 0).some((a) => a.type === 'ACTIVATE_EFFECT'), false, 'Không hồi sinh được Quái Hiệu Ứng');
    s3.players[0].grave.push(createCardInstance('bach_long_giang', 0, 'norm_gy'));
    s3 = applyAction(s3, getLegalActions(s3, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    s3 = applyAction(s3, { type: 'SELECT_TARGET', player: 0, targetUid: 'norm_gy' }).state;
    assert.equal(s3.players[0].monsters[0].position, 'DEF');
    assert.equal(s3.players[0].monsters[0].cannotAttackForever, true, 'Quái hồi sinh bởi Cơ Quan Tĩnh Lặng không thể tấn công');

    // 4. Hoán Hồn Đoạt Xá: chọn quái địch -> khóa BP -> hiến tế quái địch gọi Lê Lợi!
    let s4 = duel(['hoan_hon_doat_xa', 'le_loi'], ['ky_binh_dai_viet']); s4.turn = 3;
    putM(s4, 1, 0, 'ky_binh_dai_viet', 'opp_sac', 'ATK');
    s4 = applyAction(s4, getLegalActions(s4, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    s4 = applyAction(s4, { type: 'SELECT_TARGET', player: 0, targetUid: 'opp_sac' }).state;
    assert.equal(getLegalActions(s4, 0).some((a) => a.type === 'CHANGE_PHASE' && a.phase === 'BP'), false, 'Hoán Hồn Đoạt Xá khóa Battle Phase');
    const ll = s4.players[0].hand.find((c) => c.id === 'le_loi');
    s4 = applyAction(s4, { type: 'NORMAL_SUMMON', player: 0, cardUid: ll.uid }).state;
    assert.deepEqual(getLegalActions(s4, 0).filter((a) => a.type === 'SELECT_TRIBUTE').map((a) => a.targetUid), ['opp_sac']);
    s4 = applyAction(s4, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 'opp_sac' }).state;
    assert.equal(s4.players[1].monsters[0], null); assert.ok(s4.players[0].monsters.some((m) => m?.id === 'le_loi'));

    // 5. Vòng Lửa Diệt Vong: maxCopies=1, chỉ lượt địch, ATK <= LP địch, trừ LP mình TRƯỚC rồi mới trừ địch!
    assert.equal(getMaxCopiesForCard('vong_lua_diet_vong'), 1);
    let s5 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']); s5.turn = 3;
    putST(s5, 0, 0, 'vong_lua_diet_vong', 'rod5', false); putM(s5, 1, 0, 'bach_long_giang', 'be5', 'ATK');
    assert.equal(getLegalActions(s5, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'rod5'), false, 'Không kích hoạt được Vòng Lửa trong lượt mình');
    s5.active = 1; s5.players[1].lp = 2500;
    s5 = applyAction(s5, { type: 'CHANGE_PHASE', player: 1, phase: 'BP' }).state;
    let s5Low = applyAction(s5, { type: 'DECLARE_ATTACK', player: 1, attackerUid: 'be5', targetUid: null }).state;
    assert.equal(s5Low.pending?.type === 'CHAIN_RESPONSE', false, 'ATK 3000 > LP địch 2500 -> không thể kích hoạt Vòng Lửa');

    s5.players[1].lp = 4000; s5.players[0].lp = 2000;
    let s5Self = applyAction(s5, { type: 'DECLARE_ATTACK', player: 1, attackerUid: 'be5', targetUid: null }).state;
    s5Self = applyAction(s5Self, getLegalActions(s5Self, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'rod5')).state;
    s5Self = passAll(applyAction(s5Self, { type: 'SELECT_TARGET', player: 0, targetUid: 'be5' }).state);
    assert.equal(s5Self.winner, 1, 'Mình nhận 3000 sát thương trước và về 0 LP -> thua trước khi địch nhận sát thương');
    assert.equal(s5Self.players[1].lp, 4000, 'Đối thủ không bị trừ LP vì người dùng đã thua trước');

    // 6. Hải Mã Cơ Quan: tính 2 vật hiến tế cho quái Hệ Kim, chỉ tính 1 cho hệ khác (Quang Trung = Hệ Hỏa)!
    let s6 = duel(['bach_long_giang', 'quang_trung'], ['ky_binh_dai_viet']);
    putM(s6, 0, 0, 'hai_ma_co_quan', 'ksh', 'ATK');
    const [blg, qt] = s6.players[0].hand;
    assert.equal(getLegalActions(s6, 0).some((a) => a.type === 'NORMAL_SUMMON' && a.cardUid === qt.uid), false, 'Hệ Hỏa (Quang Trung) vẫn cần 2 quái');
    assert.equal(getLegalActions(s6, 0).some((a) => a.type === 'NORMAL_SUMMON' && a.cardUid === blg.uid), true, 'Hệ Kim chỉ cần 1 Hải Mã Cơ Quan');
    s6 = applyAction(s6, { type: 'NORMAL_SUMMON', player: 0, cardUid: blg.uid }).state;
    s6 = applyAction(s6, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 'ksh' }).state;
    assert.ok(s6.players[0].monsters.some((m) => m?.id === 'bach_long_giang'));
  });

  test('Mục E Thần Phù (6 lá): Thiết Thuẫn, Thiên Kiếm Phong Trận, Song Ống, Linh Cầu, Bí Kíp & Hắc Phù Kỵ Sĩ', () => {
    // 1. Thiết Thuẫn Hộ Vệ: úp bị Phép chọn mục tiêu duy nhất (Ngàn Mũi Phi Đao) -> lật Thủ ngửa & vô hiệu Phép; bị đánh -> xoay sang Công!
    let s1 = duel(['ngan_mui_phi_dao'], ['ky_binh_dai_viet']); s1.turn = 3;
    putM(s1, 0, 0, 'phap_su_nguyen_minh_khong', 'nmk1', 'ATK');
    putM(s1, 1, 0, 'thiet_thuan_ho_ve', 'bsg', 'DEF', false);
    s1 = applyAction(s1, getLegalActions(s1, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    s1 = passAll(applyAction(s1, { type: 'SELECT_TARGET', player: 0, targetUid: 'bsg' }).state);
    assert.equal(s1.players[1].monsters[0]?.faceUp, true, 'Thiết Thuẫn lật ngửa khi vô hiệu Phép');
    assert.equal(s1.players[1].monsters[0]?.position, 'DEF', 'Phép bị vô hiệu nên Thiết Thuẫn sống sót ở thế Thủ ngửa');
    putM(s1, 0, 1, 'ky_binh_dai_viet', 'atk1', 'ATK');
    s1 = applyAction(s1, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s1 = applyAction(s1, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'atk1', targetUid: 'bsg' }).state;
    assert.equal(s1.players[0].lp, 6900, 'Phản 1100 sát thương (2600 - 1500)');
    assert.equal(s1.players[1].monsters[0].position, 'ATK', 'Thiết Thuẫn chuyển sang thế Công sau khi bị tấn công');

    // 2. Thiên Kiếm Phong Trận: maxCopies=1, lật ngửa quái địch, khóa công 3 lượt địch rồi tự hủy
    assert.equal(getMaxCopiesForCard('thien_kiem_phong_tran'), 1);
    let s2 = duel(['thien_kiem_phong_tran'], ['ky_binh_dai_viet']);
    putM(s2, 1, 0, 'ky_binh_dai_viet', 'opp_fd', 'DEF', false);
    s2 = applyAction(s2, getLegalActions(s2, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    assert.equal(s2.players[1].monsters[0].faceUp, true);
    for (let t = 1; t <= 3; t++) {
      s2 = applyAction(s2, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
      s2 = applyAction(s2, { type: 'CHANGE_PHASE', player: 1, phase: 'BP' }).state;
      assert.equal(getLegalActions(s2, 1).some((a) => a.type === 'DECLARE_ATTACK'), false, `Lượt địch thứ ${t}: bị khóa tấn công`);
      s2 = applyAction(s2, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    }
    assert.equal(s2.players[0].spells.some((s) => s?.id === 'thien_kiem_phong_tran'), false, 'Sau 3 lượt địch Thiên Kiếm tự hủy');

    // 3. Song Ống Phản Chú: maxCopies=1, hủy đòn đánh + gây sát thương bằng ATK quái công
    assert.equal(getMaxCopiesForCard('song_ong_phan_chu'), 1);
    let s3 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']); s3.turn = 3;
    putM(s3, 0, 0, 'bach_long_giang', 'be3', 'ATK'); putST(s3, 1, 0, 'song_ong_phan_chu', 'mc3', false);
    s3 = applyAction(s3, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s3 = applyAction(s3, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'be3', targetUid: null }).state;
    s3 = passAll(applyAction(s3, getLegalActions(s3, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'mc3')).state);
    assert.equal(s3.players[1].lp, 8000); assert.equal(s3.players[0].lp, 5000);

    // 4. Linh Cầu Bất Hoại: bất tử chiến đấu + úp bị đánh đốt 1000 LP (ngửa bị đánh không đốt)
    let s4 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']); s4.turn = 3;
    putM(s4, 0, 0, 'le_loi', 'll4a', 'ATK'); putM(s4, 0, 1, 'le_loi', 'll4b', 'ATK');
    putM(s4, 1, 0, 'linh_cau_bat_hoai', 'mm4', 'DEF', false);
    s4 = applyAction(s4, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s4 = applyAction(s4, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'll4a', targetUid: 'mm4' }).state;
    assert.ok(s4.players[1].monsters[0]?.uid === 'mm4' && s4.players[0].lp === 7000);
    s4 = applyAction(s4, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'll4b', targetUid: 'mm4' }).state;
    assert.ok(s4.players[1].monsters[0]?.uid === 'mm4' && s4.players[0].lp === 7000);

    // 5. Bí Kíp Thần Chú: chỉ trang bị Nguyễn Minh Không/Giáng Hương (+700 ATK), từ sân xuống Mộ hồi 1000 LP
    let s5 = duel(['bi_kip_than_chu'], ['tap_kich_dem']);
    putM(s5, 0, 0, 'ky_binh_dai_viet', 'not_sc', 'ATK');
    assert.equal(getLegalActions(s5, 0).some((a) => a.type === 'ACTIVATE_EFFECT'), false, 'Không gắn Bí Kíp cho Kỵ Binh');
    const nm = putM(s5, 0, 1, 'phap_su_nguyen_minh_khong', 'nmk5', 'ATK'); s5.players[0].lp = 6000;
    s5 = applyAction(s5, getLegalActions(s5, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    s5 = applyAction(s5, { type: 'SELECT_TARGET', player: 0, targetUid: 'nmk5' }).state;
    assert.equal(getEffectiveStats(s5, nm).atk, 3200);
    s5 = applyAction(s5, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    s5 = applyAction(s5, getLegalActions(s5, 1).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    s5 = passAll(applyAction(s5, { type: 'SELECT_TARGET', player: 1, targetUid: s5.players[0].spells[0].uid }).state);
    assert.equal(s5.players[0].lp, 7000, 'Bí Kíp Thần Chú rời sân xuống Mộ hồi 1000 LP');

    // 6. Hắc Phù Kỵ Sĩ: +500 ATK/Thần Thoại 2 bên sân+Mộ & bỏ 1 lá vô hiệu + phá Phép
    let s6 = duel(['chieu_hien_dai_si'], ['ky_binh_dai_viet']);
    const dp = putM(s6, 1, 0, 'hac_phu_ky_si', 'dp6', 'ATK');
    putM(s6, 0, 0, 'bach_long_giang', 'dr6a', 'ATK');
    s6.players[1].grave.push(createCardInstance('lac_long_quan', 1, 'dr6b'));
    assert.equal(getEffectiveStats(s6, dp).atk, 3900);
    s6 = applyAction(s6, getLegalActions(s6, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    const dpNeg = getLegalActions(s6, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'dp6');
    assert.ok(dpNeg);
    s6 = applyAction(s6, dpNeg).state;
    s6 = passAll(applyAction(s6, getLegalActions(s6, 1).find((a) => a.type === 'SELECT_COST_DISCARD')).state);
    assert.equal(s6.players[0].hand.length, 0, 'Chiêu Hiền Đãi Sĩ bị vô hiệu nên P0 không rút bài');
  });
}
