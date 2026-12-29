// Bộ kiểm thử Giai đoạn 2: Triệu hồi, hiến tế tự chọn, đổi thế và chiến đấu

import { cloneState, createCardInstance, maskEventsForPlayer, maskStateForPlayer } from '../js/engine/state.js';
import { createGame, getLegalActions, applyAction } from '../js/engine/actions.js';

function makeTestGame(p0Cards, p1Cards, startingPlayer = 0) {
  const fill = (arr) => [...arr, 'ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet'];
  return createGame({
    seed: 1,
    decks: [{ main: fill(p0Cards), extra: [] }, { main: fill(p1Cards), extra: [] }],
    startingPlayer,
    initialHandSize: Math.max(p0Cards.length, p1Cards.length),
    skipShuffle: true
  }).state;
}

export function registerStage2Tests(test, assert) {
  test('Triệu hồi Thường và Úp Thường cấp 1–4: giới hạn 1 lần/lượt, cấm Nghi lễ/Dung hợp và che bí mật', () => {
    const s0 = makeTestGame(['nghia_quan_lam_son', 'cung_thu_co_loa', 'thanh_giong', 'song_tuong_thuy_chien'], ['ky_binh_dai_viet']);
    const legal0 = getLegalActions(s0, 0);

    const giong = s0.players[0].hand.find((c) => c.id === 'thanh_giong');
    const fusion = s0.players[0].hand.find((c) => c.id === 'song_tuong_thuy_chien');
    assert.equal(legal0.some((a) => a.cardUid === giong.uid), false, 'Quái Nghi lễ không được Triệu hồi Thường');
    assert.equal(legal0.some((a) => a.cardUid === fusion.uid), false, 'Quái Dung hợp không được Triệu hồi Thường');

    const m1 = s0.players[0].hand[0];
    const r1 = applyAction(s0, { type: 'NORMAL_SUMMON', player: 0, cardUid: m1.uid });
    assert.equal(r1.state.players[0].normalSummonUsed, true);
    assert.equal(r1.state.players[0].monsters[0].id, 'nghia_quan_lam_son');
    assert.equal(r1.state.players[0].monsters[0].faceUp, true);
    assert.equal(r1.state.players[0].monsters[0].position, 'ATK');
    assert.equal(getLegalActions(r1.state, 0).some((a) => a.type === 'NORMAL_SUMMON' || a.type === 'NORMAL_SET'), false);

    // Lượt 2: P1 Úp Thường -> kiểm tra che thông tin bí mật với P0
    const r2 = applyAction(r1.state, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' });
    const p1Card = r2.state.players[1].hand[0];
    const r3 = applyAction(r2.state, { type: 'NORMAL_SET', player: 1, cardUid: p1Card.uid });
    assert.equal(r3.state.players[1].monsters[0].faceUp, false);
    assert.equal(r3.state.players[1].monsters[0].position, 'DEF');

    const maskedForP0 = maskStateForPlayer(r3.state, 0);
    assert.equal(maskedForP0.players[1].monsters[0].hidden, true);
    assert.equal(maskedForP0.players[1].monsters[0].id, undefined);
    const setEvForP0 = maskEventsForPlayer(r3.events, 0).find((e) => e.type === 'CARD_SET');
    assert.equal(setEvForP0.cardId, undefined, 'Sự kiện CARD_SET của địch không được lộ cardId');
  });

  test('Hiến tế cấp 5–6 (1 quái), cấp 7–8 (2 quái), Úp Hiến tế, hủy hiến tế và khi sân đầy 5 ô', () => {
    const s0 = makeTestGame(
      ['ky_binh_dai_viet', 'giao_binh_giao_chi', 'nguyen_xi', 'tran_hung_dao'],
      ['ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet']
    );
    const xi = s0.players[0].hand.find((c) => c.id === 'nguyen_xi');
    const thd = s0.players[0].hand.find((c) => c.id === 'tran_hung_dao');
    assert.equal(getLegalActions(s0, 0).some((a) => a.cardUid === xi.uid), false);
    assert.equal(getLegalActions(s0, 0).some((a) => a.cardUid === thd.uid), false);

    // L1: úp 1 quái -> L3: có 1 quái trên sân -> thử Triệu hồi cấp 5 rồi HỦY, rồi thử ÚP Hiến tế cấp 5
    let st = applyAction(s0, { type: 'NORMAL_SET', player: 0, cardUid: s0.players[0].hand[0].uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;

    const pend1 = applyAction(st, { type: 'NORMAL_SUMMON', player: 0, cardUid: xi.uid }).state;
    assert.equal(pend1.pending.type, 'SELECT_TRIBUTE');
    assert.equal(maskStateForPlayer(pend1, 1).pending.cardUid, undefined, 'Ẩn chi tiết SELECT_TRIBUTE với đối thủ');
    const cancelled = applyAction(pend1, { type: 'CANCEL_PENDING', player: 0 }).state;
    assert.equal(cancelled.pending, null);
    assert.equal(cancelled.players[0].normalSummonUsed, false);

    // Úp Hiến tế cấp 5 (Nguyễn Xí)
    const setPend = applyAction(cancelled, { type: 'NORMAL_SET', player: 0, cardUid: xi.uid }).state;
    const setTrib = getLegalActions(setPend, 0).find((a) => a.type === 'SELECT_TRIBUTE');
    const setDone = applyAction(setPend, setTrib).state;
    assert.equal(setDone.players[0].monsters[0].id, 'nguyen_xi');
    assert.equal(setDone.players[0].monsters[0].faceUp, false);
    assert.equal(setDone.players[0].monsters[0].position, 'DEF');

    // Khi sân đầy đủ 5 ô quái: chặn cấp 1–4, nhưng vẫn cho Triệu hồi Hiến tế 2 quái gọi Trần Hưng Đạo (cấp 8)
    const full = cloneState(cancelled);
    for (let i = 0; i < 5; i++) {
      if (!full.players[0].monsters[i]) {
        full.players[0].monsters[i] = { ...createCardInstance('ky_binh_dai_viet', 0, `f_${i}`), faceUp: true, position: 'ATK', summonTurn: 1 };
      }
    }
    const lowCard = full.players[0].hand.find((c) => c.id === 'giao_binh_giao_chi');
    assert.equal(getLegalActions(full, 0).some((a) => a.cardUid === lowCard.uid), false, 'Sân đầy 5 ô không triệu hồi được cấp ≤ 4');
    const p2Start = applyAction(full, { type: 'NORMAL_SUMMON', player: 0, cardUid: thd.uid }).state;
    assert.equal(p2Start.pending.required, 2);
    const t1 = getLegalActions(p2Start, 0).filter((a) => a.type === 'SELECT_TRIBUTE');
    const p2Mid = applyAction(p2Start, t1[0]).state;
    const t2 = getLegalActions(p2Mid, 0).filter((a) => a.type === 'SELECT_TRIBUTE');
    const p2Done = applyAction(p2Mid, t2[0]).state;
    assert.equal(p2Done.pending, null);
    assert.equal(p2Done.players[0].grave.length, 2, '2 quái hiến tế phải vào Mộ');
    assert.equal(p2Done.players[0].monsters.filter(Boolean).length, 4, '5 - 2 + 1 = 4 quái trên sân');
    assert.ok(p2Done.players[0].monsters.some((m) => m && m.id === 'tran_hung_dao'));
  });

  test('Đổi thế: mỗi quái 1 lần/lượt, cấm lượt vừa ra sân và cấm sau khi đã tấn công', () => {
    let st = makeTestGame(['nghia_quan_lam_son', 'ky_binh_dai_viet'], ['ky_binh_dai_viet', 'ky_binh_dai_viet']);
    const m = st.players[0].hand[0];

    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 0, cardUid: m.uid }).state;
    assert.equal(getLegalActions(st, 0).some((a) => a.type === 'CHANGE_POSITION'), false);

    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    st = applyAction(st, { type: 'CHANGE_POSITION', player: 0, cardUid: m.uid }).state;
    assert.equal(st.players[0].monsters[0].position, 'DEF');
    assert.equal(getLegalActions(st, 0).some((a) => a.type === 'CHANGE_POSITION'), false);

    // Ở BP, quái thế THỦ không được tấn công
    const inBpDef = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    assert.equal(getLegalActions(inBpDef, 0).some((a) => a.type === 'DECLARE_ATTACK'), false, 'Quái thế THỦ không được tấn công');

    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    st = applyAction(st, { type: 'CHANGE_POSITION', player: 0, cardUid: m.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    st = applyAction(st, { type: 'DECLARE_ATTACK', player: 0, attackerUid: m.uid, targetUid: null }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'M2' }).state;
    assert.equal(getLegalActions(st, 0).some((a) => a.type === 'CHANGE_POSITION'), false, 'Không đổi thế sau khi đã tấn công');
  });

  test('Chiến đấu Công-Công (hơn, kém, bằng), Đánh trực tiếp, chặn đánh sai và Kết liễu LP = 0', () => {
    let st = makeTestGame(
      ['nghia_quan_lam_son', 'ky_binh_dai_viet', 'giao_binh_giao_chi'],
      ['ky_binh_dai_viet', 'nghia_quan_lam_son', 'hao_kiet_hoa_lu']
    );
    const p0a = st.players[0].hand[0]; // 1900
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 0, cardUid: p0a.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;

    // L2: P1 gọi 1500 -> trong BP không được đánh trực tiếp vì P0 có quái -> đánh 1800 bị phá và mất 300 LP
    const p1a = st.players[1].hand[0];
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 1, cardUid: p1a.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'BP' }).state;
    assert.equal(getLegalActions(st, 1).some((a) => a.type === 'DECLARE_ATTACK' && a.targetUid === null), false, 'Địch có quái cấm đánh trực tiếp');
    st = applyAction(st, { type: 'DECLARE_ATTACK', player: 1, attackerUid: p1a.uid, targetUid: p0a.uid }).state;
    assert.equal(st.players[1].monsters[0], null);
    assert.equal(st.players[1].lp, 7700);

    // L3: P0 đánh trực tiếp 1800 -> P1 còn 5900 LP, không đánh lần 2
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    st = applyAction(st, { type: 'DECLARE_ATTACK', player: 0, attackerUid: p0a.uid, targetUid: null }).state;
    assert.equal(st.players[1].lp, 5900);
    assert.equal(getLegalActions(st, 0).some((a) => a.type === 'DECLARE_ATTACK'), false);

    // L4: P1 gọi 1500 -> L5: P0 (1800) đánh 1500 (ATK > ATK) -> phá quái địch và trừ 300 LP vào P1!
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const p1Mid = st.players[1].hand.find((c) => c.id === 'ky_binh_dai_viet');
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 1, cardUid: p1Mid.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    st = applyAction(st, { type: 'DECLARE_ATTACK', player: 0, attackerUid: p0a.uid, targetUid: p1Mid.uid }).state;
    assert.equal(st.players[1].monsters[0], null, 'ATK công > ATK thủ: quái địch bị phá');
    assert.equal(st.players[1].lp, 5600, 'Địch mất phần chênh 300 LP');

    // L6: P1 gọi 1800 đánh 1800 -> Bằng công: cả hai bị phá, không trừ LP
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const p1Eq = st.players[1].hand.find((c) => c.id === 'nghia_quan_lam_son');
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 1, cardUid: p1Eq.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'BP' }).state;
    st = applyAction(st, { type: 'DECLARE_ATTACK', player: 1, attackerUid: p1Eq.uid, targetUid: p0a.uid }).state;
    assert.equal(st.players[0].monsters[0], null);
    assert.equal(st.players[1].monsters[0], null);
    assert.equal(st.players[0].lp, 8000);
    assert.equal(st.players[1].lp, 5600);

    // Kết liễu LP về 0 trong chiến đấu -> thắng ngay lập tức và hết hành động hợp lệ
    const lethal = cloneState(st);
    lethal.phase = 'BP';
    lethal.active = 0;
    lethal.turn = 7;
    lethal.players[1].lp = 1000;
    lethal.players[0].monsters[0] = { ...createCardInstance('nghia_quan_lam_son', 0, 'k_1'), faceUp: true, position: 'ATK', summonTurn: 1 };
    lethal.players[0].monsters[1] = { ...createCardInstance('ky_binh_dai_viet', 0, 'k_2'), faceUp: true, position: 'ATK', summonTurn: 1 };
    const endRes = applyAction(lethal, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'k_1', targetUid: null });
    assert.equal(endRes.state.players[1].lp, 0);
    assert.equal(endRes.state.winner, 0);
    assert.equal(endRes.state.winReason, 'LP_ZERO');
    assert.equal(getLegalActions(endRes.state, 0).length, 0, 'Thắng rồi không còn nước đi dù còn quái chưa đánh');
  });

  test('Chiến đấu Công-Thủ (lật úp, phản đòn, xuyên phá, bằng thủ, thường) và Tự hủy Trang bị đúng thứ tự', () => {
    let st = makeTestGame(
      ['thuan_binh_dai_co_viet', 'hao_kiet_hoa_lu', 'cam_quan_thang_long'],
      ['nghia_quan_lam_son', 'trieu_thi_trinh', 'giao_binh_giao_chi']
    );

    // L1: P0 úp Thuẫn Binh (DEF 2000) -> L2: P1 (1800) đánh vào -> lật ngửa & P1 mất 200 LP phản sát thương
    const wall = st.players[0].hand[0];
    st = applyAction(st, { type: 'NORMAL_SET', player: 0, cardUid: wall.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const nq = st.players[1].hand[0];
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 1, cardUid: nq.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'BP' }).state;
    const atk1 = applyAction(st, { type: 'DECLARE_ATTACK', player: 1, attackerUid: nq.uid, targetUid: wall.uid });
    st = atk1.state;
    assert.ok(atk1.events.some((e) => e.type === 'MONSTER_FLIPPED' && e.cardUid === wall.uid));
    assert.equal(st.players[0].monsters[0].faceUp, true);
    assert.equal(st.players[1].lp, 7800);

    // L3: P0 úp DEF 1100 -> L4: Triệu Thị Trinh (1800, Xuyên phá) phá quái & trừ 700 LP xuyên phá
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    const defLow = st.players[0].hand[0];
    st = applyAction(st, { type: 'NORMAL_SET', player: 0, cardUid: defLow.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const ttt = st.players[1].hand.find((c) => c.id === 'trieu_thi_trinh');
    st = applyAction(st, { type: 'NORMAL_SUMMON', player: 1, cardUid: ttt.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'BP' }).state;
    st = applyAction(st, { type: 'DECLARE_ATTACK', player: 1, attackerUid: ttt.uid, targetUid: defLow.uid }).state;
    assert.equal(st.players[0].monsters[1], null);
    assert.equal(st.players[0].lp, 7300);

    // L5 -> L6: Phản thủ (1800 vs DEF 1900) -> P1 mất 100 LP phản sát thương, quái thủ còn nguyên
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    const defEq = st.players[0].hand[0];
    st = applyAction(st, { type: 'NORMAL_SET', player: 0, cardUid: defEq.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'BP' }).state;
    st = applyAction(st, { type: 'DECLARE_ATTACK', player: 1, attackerUid: nq.uid, targetUid: defEq.uid }).state;
    assert.equal(st.players[0].monsters[1].id, 'cam_quan_thang_long');
    assert.equal(st.players[0].lp, 7300);
    assert.equal(st.players[1].lp, 7700);

    // L7 -> L8: Phá quái thủ DEF 1200 không xuyên phá (không trừ LP) + gắn giả lập Equip kiểm tra tự hủy đúng thứ tự
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    const def1200 = st.players[0].hand[0];
    st = applyAction(st, { type: 'NORMAL_SET', player: 0, cardUid: def1200.uid }).state;
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const withEq = cloneState(st);
    const eqCard = { ...createCardInstance('thuan_thien_kiem', 0, 'eq_test'), faceUp: true };
    withEq.players[0].spells[0] = eqCard;
    withEq.players[0].monsters[2].equips = ['eq_test'];
    const inBpEq = applyAction(withEq, { type: 'CHANGE_PHASE', player: 1, phase: 'BP' }).state;
    const eqRes = applyAction(inBpEq, { type: 'DECLARE_ATTACK', player: 1, attackerUid: nq.uid, targetUid: def1200.uid });
    assert.equal(eqRes.state.players[0].monsters[2], null);
    assert.equal(eqRes.state.players[0].lp, 7300, 'Không xuyên phá không trừ LP');
    assert.equal(eqRes.state.players[0].spells[0], null, 'Lá Trang bị phải rời sân khi quái rời sân');
    assert.ok(eqRes.state.players[0].grave.some((c) => c.uid === 'eq_test'), 'Trang bị phải vào Mộ chủ sở hữu');
    const idxMon = eqRes.events.findIndex((e) => e.type === 'MONSTER_DESTROYED');
    const idxEq = eqRes.events.findIndex((e) => e.type === 'EQUIP_DESTROYED');
    assert.ok(idxMon !== -1 && idxEq > idxMon, 'EQUIP_DESTROYED phải phát sau MONSTER_DESTROYED');
  });
}
