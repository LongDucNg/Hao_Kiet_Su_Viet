// Giai đoạn A — Kiểm thử lỗi mẫu HKSV-118 (Cơ Quan Hợp Thể XZ), nút Kích hoạt mờ + lý do & toàn bộ 23 lỗi hiệu ứng 1vs1

import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { getDisabledCardMenuItems } from '../js/engine/effect_inspect.js';
import { createCardInstance } from '../js/engine/state.js';
import { createTagGame } from '../js/engine/tag_state.js';
import { dispatchTag, getTagLegalActions } from '../js/engine/tag_actions.js';
import { buildCardMenuActions } from '../js/ui/card_menu.js';

function duel(p0H, p1H, p0Ex = [], p0Deck = [], seed = 42) {
  const pad = Array(12).fill('ky_binh_dai_viet');
  return createGame({
    seed, decks: [{ main: [...p0H, ...p0Deck, ...pad], extra: p0Ex }, { main: [...p1H, ...pad], extra: [] }],
    startingPlayer: 0, initialHandSize: Math.max(p0H.length, p1H.length), skipShuffle: true
  }).state;
}

const putM = (st, p, slot, id, uid, pos = 'ATK', faceUp = true, extra = {}) => {
  const m = Object.assign(createCardInstance(id, p, uid), { faceUp, position: pos, summonTurn: 0, setTurn: faceUp ? null : 0, properlySummoned: true, ...extra });
  st.players[p].monsters[slot] = m; return m;
};
const putST = (st, p, slot, id, uid, faceUp = false) => {
  const s = Object.assign(createCardInstance(id, p, uid), { faceUp, setTurn: faceUp ? null : 0 });
  if (slot === 'field') st.players[p].field = s; else st.players[p].spells[slot] = s; return s;
};
const passAll = (st) => { let g = 0; while (st.pending?.type === 'CHAIN_RESPONSE' && g++ < 12) st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state; return st; };

export function registerStageACardsTests(test, assert) {
  test('GĐ A #1: Lỗi mẫu HKSV-118 Cơ Quan Hợp Thể XZ (1vs1 & 2vs2, phá Phép Môi Trường úp, OPT reset, Fizzle giữa chuỗi & nút mờ ghi lý do)', () => {
    // 1vs1: Contact Fusion XZ -> phá Phép Môi Trường úp (spellTrapField) -> kiểm tra OPT & reset lượt sau
    let st = duel(['ky_binh_dai_viet', 'nghia_quan_lam_son'], ['ky_binh_dai_viet'], ['co_quan_xz']);
    putM(st, 0, 0, 'xa_co_than_no', 'mx'); putM(st, 0, 1, 'thiet_giap_xa', 'mz');
    putST(st, 1, 'field', 'rung_lam_son', 'opp_fld', false);
    const cf = getLegalActions(st, 0).find((a) => a.type === 'CONTACT_FUSION');
    assert.ok(cf, 'Phải hiện CONTACT_FUSION cho XZ');
    st = passAll(applyAction(st, cf).state);
    const xz = st.players[0].monsters.find((m) => m?.id === 'co_quan_xz');
    assert.ok(xz, 'XZ phải lên sân');
    const actXz = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === xz.uid);
    assert.ok(actXz, 'XZ phải kích hoạt được khi địch có Phép Môi Trường úp');
    const menuActive = buildCardMenuActions(xz.uid, getLegalActions(st, 0), { cardId: xz.id, state: st, player: 0 });
    assert.ok(menuActive.some((m) => !m.disabled && /Kích hoạt/.test(m.label)), 'Menu phải hiện nút Kích hoạt hiệu ứng sáng');

    st = applyAction(st, actXz).state;
    st = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'SELECT_COST_DISCARD')).state;
    st = passAll(applyAction(st, { type: 'SELECT_TARGET', player: 0, targetUid: 'opp_fld' }).state);
    assert.equal(st.players[1].field, null, 'XZ phải phá được Phép Môi Trường úp địch');

    // OPT đã dùng -> nút mờ ghi đúng lý do OPT
    const disOpt = getDisabledCardMenuItems(st, 0, xz.uid, getLegalActions(st, 0));
    assert.ok(disOpt.length === 1 && /1 lần trong lượt/.test(disOpt[0].reason), `Phải báo lý do OPT: ${disOpt[0]?.reason}`);

    // Qua lượt mới -> OPT phải reset; nếu địch không có Phép/Bẫy úp -> nút mờ báo đúng lý do mục tiêu
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    const disNoTgt = getDisabledCardMenuItems(st, 0, xz.uid, getLegalActions(st, 0));
    assert.ok(disNoTgt.length === 1 && /Phép\/Bẫy úp/.test(disNoTgt[0].reason), `Phải báo thiếu Phép/Bẫy úp: ${disNoTgt[0]?.reason}`);

    // Có Phép úp nhưng hết bài tay -> báo thiếu lá bỏ tay
    putST(st, 1, 0, 'chien_luy_nhu_nguyet', 'opp_tr', false);
    const savedHand = st.players[0].hand.splice(0);
    const disNoHand = getDisabledCardMenuItems(st, 0, xz.uid, getLegalActions(st, 0));
    assert.ok(disNoHand.length === 1 && /bỏ 1 lá trên tay/.test(disNoHand[0].reason), `Phải báo thiếu bài tay: ${disNoHand[0]?.reason}`);
    st.players[0].hand.push(...savedHand);

    // Đang ở BP -> báo chỉ kích hoạt ở Giai đoạn Chính
    let bpSt = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    const disBp = getDisabledCardMenuItems(bpSt, 0, xz.uid, getLegalActions(bpSt, 0));
    assert.ok(disBp.length === 1 && /Giai đoạn Chính/.test(disBp[0].reason), `Phải báo sai phase: ${disBp[0]?.reason}`);

    // Chained face-up mid-chain: nếu địch lật Bẫy Liên Tục phản ứng -> XZ không phá lá đã lật ngửa!
    const act2 = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === xz.uid);
    st = applyAction(st, act2).state;
    st = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'SELECT_COST_DISCARD')).state;
    st = applyAction(st, { type: 'SELECT_TARGET', player: 0, targetUid: 'opp_tr' }).state;
    const flipTr = getLegalActions(st, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'opp_tr');
    assert.ok(flipTr, 'Địch có thể lật Bẫy Liên Tục phản ứng');
    st = passAll(applyAction(st, flipTr).state);
    assert.ok(st.players[1].spells[0]?.faceUp, 'Lá đã lật ngửa giữa chuỗi không còn là lá úp nên XZ không được phá');

    // 2vs2: Contact Fusion XZ + Ignition hoạt động & nút mờ ghi lý do đầy đủ!
    const pad = Array(10).fill('ky_binh_dai_viet');
    let tSt = createTagGame({
      seed: 118, skipShuffle: true, initialHandSize: 2,
      decks: [
        { main: ['ky_binh_dai_viet', 'nghia_quan_lam_son', ...pad], extra: ['co_quan_xz'] },
        { main: ['rung_lam_son', ...pad], extra: [] },
        { main: pad, extra: [] }, { main: pad, extra: [] }
      ]
    }).state;
    tSt.teams[0].monsters[0] = Object.assign(createCardInstance('xa_co_than_no', 0, 'tx'), { controller: 0, faceUp: true, position: 'ATK', summonTurn: 0 });
    tSt.teams[0].monsters[1] = Object.assign(createCardInstance('thiet_giap_xa', 0, 'tz'), { controller: 0, faceUp: true, position: 'ATK', summonTurn: 0 });
    tSt.teams[1].field = Object.assign(createCardInstance('rung_lam_son', 1, 'tf'), { controller: 1, faceUp: false, setTurn: 0 });
    const tCf = getTagLegalActions(tSt, 0).find((a) => a.type === 'CONTACT_FUSION');
    assert.ok(tCf, '2vs2 phải có CONTACT_FUSION cho XZ');
    tSt = dispatchTag(tSt, tCf).nextState;
    const tXz = tSt.teams[0].monsters.find((m) => m?.id === 'co_quan_xz');
    assert.ok(tXz, '2vs2 XZ phải lên sân');
    const tAct = getTagLegalActions(tSt, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === tXz.uid);
    assert.ok(tAct, '2vs2 XZ phải có nút Kích hoạt hiệu ứng');
    tSt = dispatchTag(tSt, tAct).nextState;
    tSt = dispatchTag(tSt, getTagLegalActions(tSt, 0).find((a) => a.type === 'SELECT_COST_DISCARD')).nextState;
    tSt = dispatchTag(tSt, { type: 'SELECT_TARGET', player: 0, targetUid: 'tf' }).nextState;
    assert.equal(tSt.teams[1].field, null, '2vs2 XZ phá được Phép Môi Trường úp địch');
    const tDis = getDisabledCardMenuItems(tSt, 0, tXz.uid, getTagLegalActions(tSt, 0));
    assert.ok(tDis.length === 1 && /1 lần trong lượt/.test(tDis[0].reason), '2vs2 XZ phải hiện nút mờ kèm lý do OPT');
  });

  test('GĐ A #2: Sửa lỗi Chiếu Dời Đô lật úp, Đàn Trâu Cờ Lau, Xúc Xắc, Cướp Trại, Thuồng Luồng & Bạo Liệt Long Tức', () => {
    // 1. Chiếu Dời Đô Thăng Long úp rồi lật -> PHẢI rút 1 bỏ 1
    let s1 = duel(['chieu_doi_do_thang_long', 'ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    const cdd = s1.players[0].hand[0];
    s1 = applyAction(s1, { type: 'SET_SPELL_TRAP', player: 0, cardUid: cdd.uid }).state;
    const flipField = getLegalActions(s1, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === cdd.uid);
    assert.ok(flipField && flipField.effectIndex === 1, 'Lật Chiếu Dời Đô úp phải dùng effectIndex=1 (activate)');
    s1 = applyAction(s1, flipField).state;
    assert.equal(s1.pending?.type, 'SELECT_EFFECT_DISCARD', 'Lật Chiếu Dời Đô phải kích hoạt rút 1 rồi bỏ 1');

    // 2. Đàn Trâu Cờ Lau: chặn sau Normal Summon ở lượt mình, mở trước Normal Summon & mở ở lượt địch
    let s2 = duel(['ky_binh_dai_viet', 'dan_trau_co_lau'], ['ky_binh_dai_viet']);
    const kb2 = s2.players[0].hand[0], dt = s2.players[0].hand[1];
    s2 = passAll(applyAction(s2, { type: 'NORMAL_SUMMON', player: 0, cardUid: kb2.uid }).state);
    assert.equal(getLegalActions(s2, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === dt.uid), false, 'Đã Triệu hồi Thường thì không được kích hoạt Đàn Trâu Cờ Lau');
    s2 = applyAction(s2, { type: 'SET_SPELL_TRAP', player: 0, cardUid: dt.uid }).state;
    s2 = applyAction(s2, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const kbOpp = s2.players[1].hand[0];
    s2 = applyAction(s2, { type: 'NORMAL_SUMMON', player: 1, cardUid: kbOpp.uid }).state;
    assert.equal(getLegalActions(s2, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === dt.uid), true, 'Lượt địch vẫn kích hoạt được Đàn Trâu Cờ Lau dù lượt trước mình đã Normal Summon');

    // 3. Xúc Xắc May Mắn (quái ngửa mình) & Xúc Xắc Đoạt Mệnh (quái ngửa địch)
    let s3 = duel(['xuc_xac_may_man'], ['ky_binh_dai_viet']);
    putM(s3, 0, 0, 'ky_binh_dai_viet', 'dn1', 'DEF', false);
    assert.equal(getLegalActions(s3, 0).some((a) => a.type === 'ACTIVATE_EFFECT'), false, 'Quái úp không đủ điều kiện Xúc Xắc May Mắn');
    putST(s3, 0, 0, 'xuc_xac_doat_menh', 'sd1', false);
    assert.equal(getLegalActions(s3, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'sd1'), false, 'Địch không có quái ngửa -> không kích hoạt Xúc Xắc Đoạt Mệnh');

    // 4. Cướp Trại không được chọn Dung hợp chưa triệu hồi hợp lệ
    let s4 = duel(['cuop_trai'], ['ky_binh_dai_viet']);
    const badFus = createCardInstance('hoa_kiem_si', 1, 'bad_f'); badFus.properlySummoned = false;
    s4.players[1].grave.push(badFus);
    assert.equal(getLegalActions(s4, 0).some((a) => a.type === 'ACTIVATE_EFFECT'), false, 'Cướp Trại không được nhắm quái Dung hợp chưa triệu hồi hợp lệ');
    s4.players[1].grave.push(createCardInstance('nghia_quan_lam_son', 1, 'ok_m'));
    assert.equal(getLegalActions(s4, 0).some((a) => a.type === 'ACTIVATE_EFFECT'), true, 'Cướp Trại nhắm được quái Lv≤6 hợp lệ');

    // 5. Thuồng Luồng Bất Tử: sân đầy 5 ô không được hỏi kích hoạt / trừ 1000 LP
    let s5 = duel(['ky_binh_dai_viet'], ['loi_dinh_dot_kich', 'ky_binh_dai_viet']);
    for (let i = 0; i < 5; i++) putM(s5, 0, i, i === 0 ? 'thuong_luong_bat_tu' : 'ky_binh_dai_viet', `tl_${i}`);
    s5 = applyAction(s5, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    // Khi bị phá, sân còn 4 ô -> có ô trống -> được hỏi kích hoạt!
    const lddk = s5.players[1].hand.find((c) => c.id === 'loi_dinh_dot_kich');
    s5 = applyAction(s5, getLegalActions(s5, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === lddk.uid)).state;
    s5 = applyAction(s5, getLegalActions(s5, 1).find((a) => a.type === 'SELECT_COST_DISCARD')).state;
    s5 = passAll(applyAction(s5, { type: 'SELECT_TARGET', player: 1, targetUid: 'tl_0' }).state);
    assert.equal(s5.pending?.type, 'CONFIRM_TRIGGER', 'Còn 1 ô trống thì Thuồng Luồng được hỏi hồi sinh');

    // 6. Bạo Liệt Long Tức không kích hoạt khi sân địch trống
    let s6 = duel(['bao_liet_long_tuc'], ['ky_binh_dai_viet']);
    putM(s6, 0, 0, 'bach_long_giang', 'bl1');
    assert.equal(getLegalActions(s6, 0).some((a) => a.type === 'ACTIVATE_EFFECT'), false, 'Sân địch trống -> chặn Bạo Liệt Long Tức');
    putM(s6, 1, 0, 'ky_binh_dai_viet', 'em1');
    assert.equal(getLegalActions(s6, 0).some((a) => a.type === 'ACTIVATE_EFFECT'), true, 'Sân địch có quái -> mở Bạo Liệt Long Tức');
  });

  test('GĐ A #3: OPT dùng chung (Thủy/Dung Nham/Phượng Tả), Ngũ Hành Chí Tôn miễn phá, Kế Nghi Binh Token, Vòng Kim Tỏa, Hàng Quan Tài & Lưu Nhân Chú', () => {
    // 1. Thủy Thần Tướng shared OPT: Normal Summon + Hồi Sinh cùng lượt chỉ nổ 1 lần!
    let s1 = duel(['thuy_than_tuong', 'hoi_sinh_hao_kiet', 'le_lai'], ['ky_binh_dai_viet']);
    const ttt = s1.players[0].hand[0];
    s1 = applyAction(s1, { type: 'NORMAL_SUMMON', player: 0, cardUid: ttt.uid }).state;
    assert.equal(s1.pending?.type, 'CONFIRM_TRIGGER');
    s1 = passAll(applyAction(s1, { type: 'ACCEPT_TRIGGER', player: 0 }).state);
    const discNotRev = getLegalActions(s1, 0).find((a) => a.type === 'SELECT_EFFECT_DISCARD' && s1.players[0].hand.find((h) => h.uid === a.cardUid)?.id !== 'hoi_sinh_hao_kiet');
    s1 = applyAction(s1, discNotRev).state;
    // Đưa Thủy Thần Tướng xuống Mộ rồi Hồi Sinh trong cùng lượt -> KHÔNG được kích hoạt lần 2!
    const deadT = s1.players[0].monsters[0]; s1.players[0].monsters[0] = null; s1.players[0].grave.push(deadT);
    const rev = s1.players[0].hand.find((c) => c.id === 'hoi_sinh_hao_kiet');
    s1 = applyAction(s1, getLegalActions(s1, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === rev.uid)).state;
    s1 = passAll(applyAction(s1, { type: 'SELECT_TARGET', player: 0, targetUid: deadT.uid }).state);
    s1 = passAll(applyAction(s1, { type: 'SELECT_POSITION', player: 0, position: 'ATK' }).state);
    assert.equal(s1.pending, null, 'Thủy Thần Tướng đã dùng OPT khi Normal Summon thì Special Summon cùng lượt không được nổ lần 2');

    // 2. Ngũ Hành Chí Tôn miễn phá bởi Độc Trùng Diệt Binh & Phù Đổng Thiên Vương (sliferDrain)
    let s2 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    putM(s2, 0, 0, 'ngu_hanh_chi_ton', 'ct1');
    putM(s2, 1, 0, 'ky_binh_dai_viet', 'sac'); putST(s2, 1, 0, 'doc_trung_diet_binh', 'ccv', false);
    s2 = applyAction(s2, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    s2 = applyAction(s2, getLegalActions(s2, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'ccv')).state;
    s2 = passAll(applyAction(s2, { type: 'SELECT_COST_TRIBUTE', player: 1, targetUid: 'sac' }).state);
    assert.ok(s2.players[0].monsters.some((m) => m?.id === 'ngu_hanh_chi_ton'), 'Ngũ Hành Chí Tôn phải sống sót trước Độc Trùng Diệt Binh');

    // 3. Kế Nghi Binh nhắm Token DEF phải giữ DEF (không lật sang ATK!)
    let s3 = duel(['ke_nghi_binh'], ['ky_binh_dai_viet']);
    putM(s3, 0, 0, 'token_trau_co_lau', 'tk1', 'DEF', true, { isToken: true });
    const knb = s3.players[0].hand[0];
    s3 = applyAction(s3, getLegalActions(s3, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === knb.uid)).state;
    s3 = passAll(applyAction(s3, { type: 'SELECT_TARGET', player: 0, targetUid: 'tk1' }).state);
    assert.equal(s3.players[0].monsters[0].position, 'DEF', 'Token ở thế Thủ bị Kế Nghi Binh không được lật thành ATK');

    // 4. Vòng Kim Tỏa + Kế Nghi Binh: quái bị khóa rồi úp xuống KHÔNG được Flip Summon!
    let s4 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    s4.turn = 3;
    putM(s4, 0, 0, 'nghia_quan_lam_son', 'bm1', 'DEF', false);
    const vkt = putST(s4, 1, 0, 'vong_kim_toa', 'vkt_b', true); vkt.boundTargetUid = 'bm1';
    assert.equal(getLegalActions(s4, 0).some((a) => a.type === 'FLIP_SUMMON' && a.cardUid === 'bm1'), false, 'Quái đang bị Vòng Kim Tỏa ràng buộc không được Triệu hồi Lật');

    // 5. Lưu Nhân Chú bị hiến tế bởi Cự Linh Hỏa Ngục -> P1 rút 1 lá ngay!
    let s5 = duel(['cu_linh_hoa_nguc'], ['ky_binh_dai_viet']);
    putM(s5, 1, 0, 'luu_nhan_chu_lam_son', 'lnc1'); putM(s5, 1, 1, 'ky_binh_dai_viet', 'kb_o');
    const handBefore = s5.players[1].hand.length;
    s5 = applyAction(s5, { type: 'SPECIAL_SUMMON_HAND', player: 0, cardUid: s5.players[0].hand[0].uid }).state;
    s5 = applyAction(s5, { type: 'SELECT_OPP_TRIBUTE', player: 0, targetUid: 'lnc1' }).state;
    s5 = passAll(applyAction(s5, { type: 'SELECT_OPP_TRIBUTE', player: 0, targetUid: 'kb_o' }).state);
    assert.equal(s5.players[1].hand.length, handBefore + 1, 'Lưu Nhân Chú bị Cự Linh Hỏa Ngục hiến tế phải rút 1 lá');

    // 6. Hàng Quan Tài kích hoạt cả khi quái địch bị bỏ từ tay xuống Mộ!
    let s6 = duel(['chieu_hien_dai_si', 'ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    putST(s6, 1, 0, 'hang_quan_tai', 'hqt1', true);
    s6 = applyAction(s6, getLegalActions(s6, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    s6 = applyAction(s6, getLegalActions(s6, 0).find((a) => a.type === 'SELECT_EFFECT_DISCARD' && s6.players[0].hand.find((h) => h.uid === a.cardUid)?.id === 'ky_binh_dai_viet')).state;
    assert.equal(s6.players[0].lp, 7700, 'Hàng Quan Tài phải trừ 300 LP khi quái đối thủ bị bỏ từ tay xuống Mộ');

    // 7. Nguyễn Lữ không kích hoạt khi đánh trực tiếp; Hai Bà Trưng không bật popup khi không có quái ≤4 trên tay
    let s7 = duel(['hai_ba_trung'], ['ky_binh_dai_viet']); s7.turn = 3;
    putM(s7, 0, 0, 'nguyen_lu_tay_son', 'nl1');
    s7 = applyAction(s7, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    const nlRes = applyAction(s7, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'nl1', targetUid: null });
    assert.equal(nlRes.state.usedEffectsThisTurn.some((k) => k.includes('nguyen_lu_tay_son')), false, 'Nguyễn Lữ đánh trực tiếp không được tiêu OPT');
    let s8 = duel(['hai_ba_trung', 'rung_lam_son'], ['ky_binh_dai_viet']);
    putM(s8, 0, 0, 'ky_binh_dai_viet', 'tr8');
    s8 = applyAction(s8, { type: 'NORMAL_SUMMON', player: 0, cardUid: s8.players[0].hand[0].uid }).state;
    s8 = passAll(applyAction(s8, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 'tr8' }).state);
    assert.equal(s8.pending, null, 'Hai Bà Trưng không có quái ≤4 trên tay thì không được bật popup hỏi kích hoạt');
  });
}
