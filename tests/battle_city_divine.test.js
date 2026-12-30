// Kiểm thử Giai đoạn 2 (Battle City): 4 lá Thần Minh, luật 3 hiến tế, miễn nhiễm Phép/Bẫy, VFX & mục Thử hiệu ứng

import { DIVINE_CARDS, getCardDef } from '../js/data/cards.js';
import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { getRequiredTributes } from '../js/engine/summon.js';
import { cloneState, createCardInstance } from '../js/engine/state.js';
import { classifyAnimationSteps } from '../js/ui/animationQueue.js';
import { DIVINE_FX_IDS, isDivineFxCard, playDivineSummonFx, stopActiveDivineFx } from '../js/ui/divine_fx.js';
import { SHOW_FX_PREVIEW, cleanupDivinePreview } from '../js/ui/divine_preview.js';
import { formatCardTribeBracket, renderFullTcgCardHtml } from '../js/ui/card_frame.js';

function makeState(p0Hand, p1Hand) {
  const pad = Array(10).fill('ky_binh_dai_viet');
  return createGame({
    seed: 902,
    decks: [{ main: [...p0Hand, ...pad], extra: [] }, { main: [...p1Hand, ...pad], extra: [] }],
    startingPlayer: 0,
    initialHandSize: Math.max(p0Hand.length, p1Hand.length),
    skipShuffle: true
  }).state;
}

function putMonster(state, pIdx, slot, id, uid, pos = 'ATK', faceUp = true) {
  const m = createCardInstance(id, pIdx, uid);
  m.faceUp = faceUp; m.position = pos; m.summonTurn = 0;
  state.players[pIdx].monsters[slot] = m;
  return m;
}

export function registerBattleCityDivineTests(test, assert) {
  test('GĐ2 Thần Minh: 3 hiến tế cho Tản Viên/Phù Đổng/Chử Đồng Tử & miễn nhiễm Phép/Bẫy', () => {
    for (const id of ['tan_vien_son_thanh', 'phu_dong_thien_vuong', 'chu_dong_tu_dao_hanh']) {
      assert.equal(getRequiredTributes(getCardDef(id)), 3, `${id} phải cần đúng 3 hiến tế`);
    }
    let st = makeState(['tan_vien_son_thanh', 'ke_nghi_binh', 'loi_dinh_dot_kich'], ['coc_bach_dang', 'ky_binh_dai_viet']);
    putMonster(st, 0, 0, 'ky_binh_dai_viet', 't1');
    putMonster(st, 0, 1, 'ky_binh_dai_viet', 't2');
    // Chỉ có 2 quái -> KHÔNG thể Triệu hồi Thường Thần Minh
    const godUid = st.players[0].hand[0].uid;
    assert.equal(getLegalActions(st, 0).some((a) => a.type === 'NORMAL_SUMMON' && a.cardUid === godUid), false, '2 quái không đủ hiến tế Thần');

    // Thêm quái thứ 3 -> đủ 3 hiến tế, và úp Cọc Bạch Đằng ở phe địch
    putMonster(st, 0, 2, 'ky_binh_dai_viet', 't3');
    const trap = createCardInstance('coc_bach_dang', 1, 'opp_coc');
    trap.faceUp = false; trap.setTurn = 0;
    st.players[1].spells[0] = trap;

    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 0, cardUid: godUid }).state;
    assert.equal(st.pending?.type, 'SELECT_TRIBUTE');
    assert.equal(st.pending.required, 3);
    for (const u of ['t1', 't2', 't3']) st = applyAction(st, { type: 'SELECT_TRIBUTE', player: 0, targetUid: u }).state;

    // Nếu địch lật Cọc Bạch Đằng phản ứng, Thần Minh KHÔNG bị phá bởi Bẫy
    if (st.pending?.type === 'CHAIN_RESPONSE' && st.pending.player === 1) {
      const act = getLegalActions(st, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'opp_coc');
      if (act) {
        st = applyAction(st, act).state;
        while (st.pending?.type === 'CHAIN_RESPONSE') st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;
      }
    }
    const godOnField = st.players[0].monsters.find((m) => m && m.id === 'tan_vien_son_thanh');
    assert.ok(godOnField, 'Tản Viên Sơn Thánh phải sống sót trước Bẫy Cọc Bạch Đằng');
    assert.equal(getEffectiveStats(st, godOnField).atk, 4000);
    assert.equal(getEffectiveStats(st, godOnField).def, 4000);

    // Kẻ Nghi Binh (chọn mục tiêu Phép) không thể chọn Thần Minh làm mục tiêu
    const keUid = st.players[0].hand.find((c) => c.id === 'ke_nghi_binh').uid;
    assert.equal(getLegalActions(st, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === keUid), false, 'Phép chọn mục tiêu không thể nhắm Thần Minh');
  });

  test('GĐ2 Tản Viên (Obelisk): hiến 2 quái KHÁC, phá toàn bộ quái địch (không đốt 4000 LP) & cấm đánh lượt đó', () => {
    let st = makeState(['ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    st.turn = 3;
    const ob = putMonster(st, 0, 0, 'tan_vien_son_thanh', 'ob_1');
    putMonster(st, 0, 1, 'ky_binh_dai_viet', 'm_a');
    putMonster(st, 1, 0, 'ky_binh_dai_viet', 'opp_up', 'ATK', true);
    putMonster(st, 1, 1, 'ky_binh_dai_viet', 'opp_dn', 'DEF', false);

    // Chỉ có 1 quái khác + Obelisk -> KHÔNG được phép tự hiến tế chính mình
    assert.equal(getLegalActions(st, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === ob.uid), false, 'Cần 2 quái KHÁC ngoài Tản Viên');

    putMonster(st, 0, 2, 'ky_binh_dai_viet', 'm_b');
    const act = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === ob.uid);
    assert.ok(act, 'Đủ 2 quái khác phải kích hoạt được Tản Viên');
    st = applyAction(st, act).state;
    // Kiểm tra SELECT_COST_TRIBUTE không bao gồm chính Tản Viên
    const tribActs = getLegalActions(st, 0).filter((a) => a.type === 'SELECT_COST_TRIBUTE');
    assert.equal(tribActs.some((a) => a.targetUid === ob.uid), false, 'Không được tự hiến tế Tản Viên');
    st = applyAction(st, { type: 'SELECT_COST_TRIBUTE', player: 0, targetUid: 'm_a' }).state;
    st = applyAction(st, { type: 'SELECT_COST_TRIBUTE', player: 0, targetUid: 'm_b' }).state;
    while (st.pending?.type === 'CHAIN_RESPONSE') st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;

    assert.equal(st.players[1].monsters.filter(Boolean).length, 0, 'Phải phá toàn bộ quái địch (cả ngửa lẫn úp)');
    assert.equal(st.players[1].lp, 8000, 'Tản Viên đã bỏ đốt 4000 LP theo cân bằng mới');
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    assert.equal(getLegalActions(st, 0).some((a) => a.type === 'DECLARE_ATTACK' && a.attackerUid === ob.uid), false, 'Tản Viên không được tấn công lượt đó');
  });

  test('GĐ2 Phù Đổng (Slifer): ATK/DEF = tay × 1000 & trừ 2000 ATK/DEF quái địch triệu hồi (về 0 thì phá)', () => {
    let st = makeState(['ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet'], ['nghia_quan_lam_son', 'le_loi']);
    const slifer = putMonster(st, 0, 0, 'phu_dong_thien_vuong', 'sl_1');
    assert.equal(getEffectiveStats(st, slifer).atk, 3000, '3 lá trên tay -> 3000 ATK');
    assert.equal(getEffectiveStats(st, slifer).def, 3000, '3 lá trên tay -> 3000 DEF');

    // Chuyển lượt sang P1 -> P1 rút 1 lá rồi triệu hồi Nghĩa Quân Lam Sơn (1800 ATK <= 2000 -> về 0 bị phá ngay!)
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const nq = st.players[1].hand.find((c) => c.id === 'nghia_quan_lam_son');
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 1, cardUid: nq.uid }).state;
    while (st.pending?.type === 'CHAIN_RESPONSE') st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;
    assert.equal(st.players[1].monsters.filter(Boolean).length, 0, 'Nghĩa Quân (1800 ATK) bị trừ 2000 về 0 phải bị phá');

    // Test thêm với quái 2300 ATK (Lê Lợi): sống sót còn 300 ATK!
    st.players[1].normalSummonUsed = false;
    putMonster(st, 1, 0, 'ky_binh_dai_viet', 'sac1');
    const ll = st.players[1].hand.find((c) => c.id === 'le_loi');
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 1, cardUid: ll.uid }).state;
    st = applyAction(st, { type: 'SELECT_TRIBUTE', player: 1, targetUid: 'sac1' }).state;
    while (st.pending?.type === 'CHAIN_RESPONSE') st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;
    const llOnField = st.players[1].monsters.find((m) => m && m.id === 'le_loi');
    assert.ok(llOnField, 'Lê Lợi 2300 ATK sau khi trừ 2000 phải còn sống');
    assert.equal(getEffectiveStats(st, llOnField).atk, 300, 'Lê Lợi phải còn đúng 300 ATK');
  });

  test('GĐ2 Chử Đồng Tử (Ra): trả LP còn 100 cộng ATK/DEF & trả 1000 LP phá 1 quái địch', () => {
    let st = makeState(['chu_dong_tu_dao_hanh'], ['ky_binh_dai_viet']);
    putMonster(st, 0, 0, 'ky_binh_dai_viet', 'r1');
    putMonster(st, 0, 1, 'ky_binh_dai_viet', 'r2');
    putMonster(st, 0, 2, 'ky_binh_dai_viet', 'r3');
    putMonster(st, 1, 0, 'le_loi', 'opp_ll');

    const raUid = st.players[0].hand[0].uid;
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 0, cardUid: raUid }).state;
    for (const u of ['r1', 'r2', 'r3']) st = applyAction(st, { type: 'SELECT_TRIBUTE', player: 0, targetUid: u }).state;
    assert.equal(st.pending?.type, 'CONFIRM_TRIGGER', 'Phải hỏi kích hoạt trả LP còn 100 của Chử Đồng Tử');
    st = applyAction(st, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    while (st.pending?.type === 'CHAIN_RESPONSE') st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;

    assert.equal(st.players[0].lp, 100, 'LP sau khi trả phải còn đúng 100');
    const raOnField = st.players[0].monsters.find((m) => m && m.id === 'chu_dong_tu_dao_hanh');
    assert.equal(getEffectiveStats(st, raOnField).atk, 7900, 'ATK phải bằng đúng lượng LP đã trả (7900)');
    assert.equal(getEffectiveStats(st, raOnField).def, 7900, 'DEF phải bằng đúng lượng LP đã trả (7900)');

    // Hồi LP lên 2100 để kiểm tra kỹ năng trả 1000 LP phá 1 quái địch
    st = cloneState(st);
    st.players[0].lp = 2100;
    const desAct = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === raOnField.uid);
    assert.ok(desAct, 'Có > 1000 LP phải kích hoạt được kỹ năng phá quái của Chử Đồng Tử');
    st = applyAction(st, desAct).state;
    st = applyAction(st, { type: 'SELECT_TARGET', player: 0, targetUid: 'opp_ll' }).state;
    while (st.pending?.type === 'CHAIN_RESPONSE') st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;
    assert.equal(st.players[0].lp, 1100);
    assert.equal(st.players[1].monsters.filter(Boolean).length, 0, 'Quái địch phải bị phá bởi Chử Đồng Tử');
  });

  test('GĐ2 Liễu Hạnh (Holactie): hiển thị ?/?, thắng tức thì không thể vô hiệu & module VFX chung', async () => {
    const lhDef = getCardDef('lieu_hanh_thanh_mau');
    assert.equal(lhDef.questionStats, true);
    assert.equal(lhDef.alwaysQuestionStats, true);
    const html = renderFullTcgCardHtml(lhDef, '', 'kind-divine', {});
    assert.ok(html.includes('ATK/?') && html.includes('DEF/?'), 'Khung bài Liễu Hạnh phải hiển thị ATK/? DEF/?');
    assert.equal(formatCardTribeBracket(lhDef), '[Thần Minh / Hiệu Ứng]', 'Không lặp chữ Thần Minh');

    let st = makeState(['lieu_hanh_thanh_mau'], ['chan_dung_tien_quan']);
    putMonster(st, 0, 0, 'tan_vien_son_thanh', 'g1');
    putMonster(st, 0, 1, 'phu_dong_thien_vuong', 'g2');
    putMonster(st, 0, 2, 'chu_dong_tu_dao_hanh', 'g3');
    const ct = createCardInstance('chan_dung_tien_quan', 1, 'opp_counter');
    ct.faceUp = false; ct.setTurn = 0;
    st.players[1].spells[0] = ct;

    const lhUid = st.players[0].hand[0].uid;
    const res = applyAction(st, { type: 'SPECIAL_SUMMON_DIVINE', player: 0, cardUid: lhUid });
    assert.equal(res.state.winner, 0, 'Triệu hồi Liễu Hạnh phải thắng ngay lập tức');
    assert.equal(res.state.winReason, 'DIVINE_VICTORY');
    assert.equal(res.state.pending, null, 'Không mở cửa sổ phản công — không thể bị vô hiệu');

    // Kiểm tra thứ tự VFX: DIVINE_SUMMON luôn chạy TRƯỚC GAME_OVER
    const steps = classifyAnimationSteps(res.events, 0);
    const divIdx = steps.findIndex((s) => s.kind === 'DIVINE_SUMMON' && s.cardId === 'lieu_hanh_thanh_mau');
    const overIdx = steps.findIndex((s) => s.kind === 'GAME_OVER');
    assert.ok(divIdx !== -1 && overIdx > divIdx, 'Hiệu ứng Liễu Hạnh giáng thế phải chạy trước màn thắng trận');
    assert.equal(DIVINE_FX_IDS.length, 4);
    assert.equal(DIVINE_CARDS.every((c) => isDivineFxCard(c.id)), true);
    assert.equal(SHOW_FX_PREVIEW, true);
    if (typeof document === 'undefined') {
      const fxRes = await playDivineSummonFx('tan_vien_son_thanh', {});
      assert.equal(Boolean(fxRes?.headless || fxRes?.skipped), true, 'Chạy test headless phải bỏ qua VFX tức thì');
    } else {
      const fxHost = document.createElement('div');
      const fxPromise = playDivineSummonFx('tan_vien_son_thanh', { container: fxHost, reducedMotion: true, audioSettings: { muted: true } });
      assert.ok(fxHost.querySelector('.divine-fx-overlay'), 'Trình duyệt phải dựng overlay VFX Thần Minh');
      stopActiveDivineFx();
      const fxRes = await fxPromise;
      assert.equal(Boolean(fxRes?.cancelled || fxRes?.skipped), true, 'Dừng VFX chủ động phải dọn sạch overlay tức thì');
    }
    stopActiveDivineFx();
    cleanupDivinePreview();
  });
}
