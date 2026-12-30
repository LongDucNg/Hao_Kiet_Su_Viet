// Kiểm thử Mục E (Phần 2): 9 lá Ngũ Hành Thần Tướng, Lôi Đao, Ông Bụt Thời Gian chọn Sấp/Ngửa tất định & đồng bộ 2vs2

import { getCardDef } from '../js/data/cards.js';
import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { createCardInstance } from '../js/engine/state.js';
import { createTagGame } from '../js/engine/tag_state.js';
import { dispatchTag, getTagLegalActions } from '../js/engine/tag_actions.js';
import { chooseAiAction } from '../js/ai/ai.js';
import { chooseTagAiAction } from '../js/ai/tag_ai.js';

const pad = () => Array(12).fill('ky_binh_dai_viet');
const duel = (p0H = [], p1H = [], p0Ex = [], p0D = []) => createGame({
  seed: 202610, skipShuffle: true, initialHandSize: Math.max(p0H.length, p1H.length, 1),
  decks: [{ main: [...p0H, ...p0D, ...pad()], extra: p0Ex }, { main: [...p1H, ...pad()], extra: [] }]
}).state;
const putM = (st, p, slot, id, uid, pos = 'ATK', faceUp = true) => (st.players[p].monsters[slot] = Object.assign(createCardInstance(id, p, uid), { faceUp, position: pos, summonTurn: 0, setTurn: faceUp ? null : 0, properlySummoned: true }));
const putST = (st, p, slot, id, uid, faceUp = false) => (st.players[p].spells[slot] = Object.assign(createCardInstance(id, p, uid), { faceUp, setTurn: faceUp ? null : 0 }));
const passAll = (st) => {
  let s = st, g = 0;
  while (s.pending?.type === 'CHAIN_RESPONSE' && g++ < 10) s = applyAction(s, { type: 'PASS_CHAIN', player: s.pending.player }).state;
  return s;
};

export function registerExpansionE2Tests(test, assert) {
  test('Mục E Ngũ Hành Thần Tướng (9 lá): Dã Tâm, Đao Phong, Quang Dực, Cuồng Phong, Kim Lôi, Dã Đao, Lôi Thạch, Hồi Khí & Kỳ Tích', () => {
    // 1. Dã Tâm miễn nhiễm Bẫy + Đao Phong (2600) xuyên phá + Quang Dực (+300/Mộ Ngũ Hành + đốt ATK gốc)
    let s1 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']); s1.turn = 3;
    putM(s1, 0, 0, 'da_tam_than_tuong', 'wh1', 'ATK');
    putM(s1, 0, 1, 'dao_phong_than_tuong', 'bm1', 'ATK');
    const qd = putM(s1, 0, 2, 'quang_duc_than_tuong', 'sf1', 'ATK');
    s1.players[0].grave.push(createCardInstance('kim_than_tuong', 0, 'g_nh1'), createCardInstance('hoa_than_tuong', 0, 'g_nh2'));
    assert.equal(getEffectiveStats(s1, qd).atk, 3100, 'Quang Dực +600 ATK từ 2 quái Ngũ Hành trong Mộ');
    putM(s1, 1, 0, 'cung_thu_co_loa', 'o_def1', 'DEF'); putM(s1, 1, 1, 'le_loi', 'o_ll1', 'ATK');
    putST(s1, 1, 0, 'phan_kich_than_toc', 'mf1', false);

    s1 = applyAction(s1, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s1 = applyAction(s1, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'bm1', targetUid: 'o_def1' }).state;
    s1 = passAll(applyAction(s1, getLegalActions(s1, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'mf1')).state);
    assert.ok(s1.players[0].monsters.some((m) => m?.uid === 'wh1'), 'Dã Tâm Thần Tướng miễn nhiễm Phản Kích Thần Tốc');

    let s1b = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']); s1b.turn = 3;
    putM(s1b, 0, 0, 'dao_phong_than_tuong', 'bm2', 'ATK'); // 2600 piercing
    putM(s1b, 0, 1, 'quang_duc_than_tuong', 'sf2', 'ATK'); // 2500
    putM(s1b, 1, 0, 'cung_thu_co_loa', 'od2', 'DEF'); // 1300 DEF -> 2600 - 1300 = 1300 pierce -> 6700 LP
    putM(s1b, 1, 1, 'le_loi', 'ol2', 'ATK'); // 2300 ATK -> 200 battle + 2300 burn = 2500 -> 4200 LP
    s1b = applyAction(s1b, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s1b = applyAction(s1b, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'bm2', targetUid: 'od2' }).state;
    assert.equal(s1b.players[1].lp, 6700, 'Đao Phong xuyên phá 2600 - 1300 = 1300');
    s1b = applyAction(s1b, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'sf2', targetUid: 'ol2' }).state;
    assert.equal(s1b.players[1].lp, 6700 - 200 - 2300, 'Quang Dực gây 200 giao chiến + đốt 2300 ATK gốc');

    // 2. Cuồng Phong bảo hộ chiến đấu + Kìm Lôi (phá quái ATK, không phá DEF) + Lôi Thạch (ATK gốc < 2400) + Dã Đao đánh toàn bộ quái địch
    let s2 = duel(['ky_binh_dai_viet', 'nghia_quan_lam_son'], ['ky_binh_dai_viet']); s2.turn = 3;
    putM(s2, 0, 0, 'cuong_phong_than_tuong', 'tmp2', 'ATK'); putM(s2, 0, 1, 'kim_loi_than_tuong', 'pl2', 'ATK');
    putM(s2, 0, 2, 'loi_thach_cu_than', 'tg2', 'ATK'); putM(s2, 0, 3, 'da_dao_than_tuong', 'we2', 'ATK');
    putST(s2, 0, 0, 'trong_tran', 'cost_st2', true);
    putM(s2, 1, 0, 'tran_hung_dao', 'o_3000', 'ATK');
    putM(s2, 1, 1, 'ky_binh_dai_viet', 'o_1500a', 'ATK'); putM(s2, 1, 2, 'ky_binh_dai_viet', 'o_1500b', 'DEF');
    putM(s2, 1, 3, 'ky_binh_dai_viet', 'o_1500c', 'ATK');

    s2 = applyAction(s2, getLegalActions(s2, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'tmp2')).state;
    s2 = applyAction(s2, { type: 'SELECT_COST_FIELD_GRAVE', player: 0, targetUid: 'cost_st2' }).state;
    s2 = applyAction(s2, { type: 'SELECT_TARGET', player: 0, targetUid: 'we2' }).state;
    assert.ok(s2.players[0].monsters[3].battleProtectedByUids.includes('tmp2'), 'Cuồng Phong gắn bảo hộ chiến đấu');

    // Lôi Thạch Cự Thần (2400 ATK): phá quái ATK gốc < 2400 (KHÔNG phá được Trần Hưng Đạo 3000!)
    s2 = applyAction(s2, getLegalActions(s2, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'tg2')).state;
    s2 = applyAction(s2, getLegalActions(s2, 0).find((a) => a.type === 'SELECT_COST_DISCARD')).state;
    assert.equal(s2.pending.validTargetUids.includes('o_3000'), false, 'Lôi Thạch không phá được quái ATK gốc 3000 (>= 2400)');
    assert.equal(s2.pending.validTargetUids.includes('o_1500c'), true, 'Lôi Thạch chọn được quái ATK gốc 1500 (< 2400)');
    s2 = applyAction(s2, { type: 'SELECT_TARGET', player: 0, targetUid: 'o_1500c' }).state;
    assert.equal(s2.players[1].monsters[3], null);

    // Kìm Lôi Thần Tướng: chỉ phá quái thế Công (chọn được Trần Hưng Đạo 3000 ATK, KHÔNG chọn được o_1500b ở thế Thủ!)
    s2 = applyAction(s2, getLegalActions(s2, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'pl2')).state;
    s2 = applyAction(s2, getLegalActions(s2, 0).find((a) => a.type === 'SELECT_COST_DISCARD')).state;
    assert.equal(s2.pending.validTargetUids.includes('o_3000'), true, 'Kìm Lôi phá được quái thế Công 3000 ATK');
    assert.equal(s2.pending.validTargetUids.includes('o_1500b'), false, 'Kìm Lôi không chọn được quái thế Thủ');
    s2 = applyAction(s2, { type: 'SELECT_TARGET', player: 0, targetUid: 'o_3000' }).state;
    assert.equal(s2.players[1].monsters[0], null);

    s2 = applyAction(s2, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s2 = applyAction(s2, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'we2', targetUid: 'o_1500a' }).state;
    const secondAtk = getLegalActions(s2, 0).find((a) => a.type === 'DECLARE_ATTACK' && a.attackerUid === 'we2' && a.targetUid === 'o_1500b');
    assert.ok(secondAtk, 'Dã Đao Thần Tướng được đánh tiếp quái địch thứ 2');
    s2 = applyAction(s2, secondAtk).state;
    assert.equal(s2.players[1].monsters.filter(Boolean).length, 0);
    assert.equal(getLegalActions(s2, 0).some((a) => a.type === 'DECLARE_ATTACK' && a.attackerUid === 'we2'), false, 'Không đánh trực tiếp sau khi đã đánh quái');

    // 3. Hồi Khí Dung Hợp & Kỳ Tích Dung Hợp (Miracle Fusion từ Mộ!)
    let s3 = duel(['dung_hop_hao_khi', 'kim_than_tuong', 'hoa_than_tuong', 'hoi_khi_dung_hop', 'ky_tich_dung_hop'], ['ky_binh_dai_viet'], ['loi_kiem_than_tuong', 'loi_kiem_than_tuong']);
    const poly = s3.players[0].hand[0];
    s3 = applyAction(s3, getLegalActions(s3, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === poly.uid)).state;
    s3 = applyAction(s3, { type: 'SELECT_FUSION_MONSTER', player: 0, fusionUid: s3.pending.candidates[0].uid }).state;
    s3 = applyAction(s3, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: s3.players[0].hand.find((c) => c.id === 'kim_than_tuong').uid }).state;
    s3 = applyAction(s3, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: s3.players[0].hand.find((c) => c.id === 'hoa_than_tuong').uid }).state;
    const hkd = s3.players[0].hand.find((c) => c.id === 'hoi_khi_dung_hop');
    s3 = applyAction(s3, getLegalActions(s3, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === hkd.uid)).state;
    s3 = applyAction(s3, { type: 'SELECT_TARGET', player: 0, targetUid: s3.pending.validTargetUids[0] }).state;
    s3 = applyAction(s3, { type: 'SELECT_TARGET', player: 0, targetUid: s3.pending.validTargetUids[0] }).state;
    assert.ok(s3.players[0].hand.some((c) => c.id === 'dung_hop_hao_khi'), 'Hồi Khí lấy lại Dung Hợp Hào Khí');

    s3.players[0].grave.push(createCardInstance('kim_than_tuong', 0, 'mf_k'), createCardInstance('hoa_than_tuong', 0, 'mf_h'));
    const mf = s3.players[0].hand.find((c) => c.id === 'ky_tich_dung_hop');
    s3 = applyAction(s3, getLegalActions(s3, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === mf.uid)).state;
    s3 = applyAction(s3, { type: 'SELECT_FUSION_MONSTER', player: 0, fusionUid: s3.pending.candidates[0].uid }).state;
    s3 = applyAction(s3, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: 'mf_k' }).state;
    s3 = applyAction(s3, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: 'mf_h' }).state;
    assert.equal(s3.players[0].monsters.filter((m) => m?.id === 'loi_kiem_than_tuong').length, 2, 'Kỳ Tích Dung Hợp triệu hồi từ Mộ thành công');
    assert.equal(s3.players[0].banished.length, 2, 'Nguyên liệu Kỳ Tích Dung Hợp bị trục xuất khỏi trận');
  });

  test('Mục E Hào Hán (Lôi Đao) + Ông Bụt Thời Gian chọn Sấp/Ngửa tất định & đồng bộ 2vs2', () => {
    // 1. Lôi Đao: chỉ trang bị cho tộc chiến binh (+800 ATK), mọi quái Hệ Thủy cả 2 sân -500 ATK
    let s1 = duel(['loi_dao'], ['ky_binh_dai_viet']);
    putM(s1, 0, 0, 'nguyen_trai', 'uusi1', 'ATK');
    assert.equal(getLegalActions(s1, 0).some((a) => a.type === 'ACTIVATE_EFFECT'), false, 'Lôi Đao không trang bị được cho Ưu Sĩ');
    const war = putM(s1, 0, 1, 'hoa_kiem_si', 'hks1', 'ATK'); // 1800
    const waterSelf = putM(s1, 0, 2, 'yet_kieu', 'yk_s', 'ATK'); // 1700 Hệ Thủy -> 1200
    const waterOpp = putM(s1, 1, 0, 'ngo_quyen', 'nq_o', 'ATK'); // 2500 Hệ Thủy -> 2000
    s1 = applyAction(s1, getLegalActions(s1, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    s1 = applyAction(s1, { type: 'SELECT_TARGET', player: 0, targetUid: 'hks1' }).state;
    assert.equal(getEffectiveStats(s1, war).atk, 2600, 'Lôi Đao +800 ATK cho Hỏa Kiếm Sĩ');
    assert.equal(getEffectiveStats(s1, waterSelf).atk, 1200, 'Quái Hệ Thủy sân mình giảm 500 ATK (1700 -> 1200)');
    assert.equal(getEffectiveStats(s1, waterOpp).atk, 2000, 'Quái Hệ Thủy sân địch giảm 500 ATK (2500 -> 2000)');

    // 2. Ông Bụt Thời Gian tất định (forcedCoinResult): Đoán Đúng (HEADS/TAILS) & Đoán Sai + AI chọn ngay
    let sWin = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['thien_nien_long']);
    putM(sWin, 0, 0, 'ong_but_thoi_gian', 'tw_w'); putM(sWin, 0, 1, 'rong_con', 'rc_w');
    putM(sWin, 1, 0, 'bach_long_giang', 'opp_w');
    sWin = applyAction(sWin, getLegalActions(sWin, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'tw_w')).state;
    assert.equal(sWin.pending?.type, 'CHOOSE_COIN', 'Phải chờ chọn Sấp hoặc Ngửa');
    assert.equal(chooseAiAction(sWin, 0, 'challenge')?.type, 'FLIP_COIN', 'AI chọn FLIP_COIN ngay lập tức');
    sWin.forcedCoinResult = 'TAILS';
    const rWin = applyAction(sWin, { type: 'FLIP_COIN', player: 0, call: 'TAILS' });
    const evW = rWin.events.find((e) => e.type === 'COIN_FLIPPED');
    assert.equal(evW.call, 'TAILS'); assert.equal(evW.result, 'TAILS'); assert.equal(evW.won, true);
    assert.equal(rWin.state.players[1].monsters.filter(Boolean).length, 0);
    assert.ok(rWin.state.players[0].monsters.some((m) => m?.id === 'thien_nien_long'));

    let sLose = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    putM(sLose, 0, 0, 'ong_but_thoi_gian', 'tw_l'); putM(sLose, 0, 1, 'le_loi', 'll_l');
    sLose = applyAction(sLose, getLegalActions(sLose, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'tw_l')).state;
    sLose.forcedCoinResult = 'TAILS';
    const rLose = applyAction(sLose, { type: 'FLIP_COIN', player: 0, call: 'HEADS' });
    assert.equal(rLose.events.find((e) => e.type === 'COIN_FLIPPED').won, false);
    assert.equal(rLose.state.players[0].monsters.filter(Boolean).length, 0);
    assert.equal(rLose.state.players[0].lp, 8000 - 1400, 'Nhận đúng nửa tổng ATK quái phe mình (1400 LP)');

    // 3. Đồng bộ 2vs2: Ông Bụt Thời Gian tung xu + Cuồng Phong Quét Trại + AI 2vs2 không kẹt
    let tag = createTagGame({
      seed: 88, skipShuffle: true, initialHandSize: 2,
      decks: [
        { main: ['cuong_phong_quet_trai', 'ky_binh_dai_viet', ...pad()], extra: [] },
        { main: ['ky_binh_dai_viet', 'ky_binh_dai_viet', ...pad()], extra: [] },
        { main: ['ky_binh_dai_viet', 'ky_binh_dai_viet', ...pad()], extra: [] },
        { main: ['ky_binh_dai_viet', 'ky_binh_dai_viet', ...pad()], extra: [] }
      ]
    }).state;
    tag.teams[0].monsters[0] = Object.assign(createCardInstance('ong_but_thoi_gian', 0, 't_tw'), { controller: 0, faceUp: true, position: 'ATK', summonTurn: 0 });
    tag.teams[1].monsters[0] = Object.assign(createCardInstance('le_loi', 1, 't_oll'), { controller: 1, faceUp: true, position: 'ATK', summonTurn: 0 });
    tag.teams[1].spells[0] = Object.assign(createCardInstance('tap_kich_dem', 1, 't_os1'), { controller: 1, faceUp: false, setTurn: 0 });
    tag.teams[1].field = Object.assign(createCardInstance('rung_lam_son', 1, 't_of1'), { controller: 1, faceUp: true });

    tag = dispatchTag(tag, getTagLegalActions(tag, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.zone === 'hand')).nextState;
    while (tag.pending?.type === 'CHAIN_RESPONSE') tag = dispatchTag(tag, { type: 'PASS_CHAIN', player: tag.pending.respondingTeam }).nextState;
    assert.equal(tag.teams[1].spells.filter(Boolean).length, 0); assert.equal(tag.teams[1].field, null);
    tag = dispatchTag(tag, getTagLegalActions(tag, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 't_tw')).nextState;
    assert.equal(tag.pending?.type, 'CHOOSE_COIN');
    assert.equal(chooseTagAiAction(tag, 0, 'hard')?.type, 'FLIP_COIN');
    tag.forcedCoinResult = 'HEADS';
    tag = dispatchTag(tag, { type: 'FLIP_COIN', player: 0, call: 'HEADS' }).nextState;
    assert.equal(tag.teams[1].monsters.filter(Boolean).length, 0, '2vs2 Ông Bụt Thời Gian đoán đúng phá sạch quái đội địch');
    assert.ok(getCardDef('cuong_phong_quet_trai').staple === true);
  });
}
