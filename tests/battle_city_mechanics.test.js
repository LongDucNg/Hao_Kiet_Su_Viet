// Kiểm thử GĐ3 & GĐ4 (Battle City): Contact Fusion, RNG xu/xúc xắc, Jinzo cấm Bẫy, Lava Golem, D-E-A-T-H & toàn bộ 4 archetype mới

import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { getMaxCopiesForCard, validateDeckRules } from '../js/engine/deck_tools.js';
import { createCardInstance } from '../js/engine/state.js';

function duel(p0Hand, p1Hand, p0Extra = [], p0Deck = [], seed = 777) {
  const pad = Array(12).fill('ky_binh_dai_viet');
  return createGame({
    seed,
    decks: [
      { main: [...p0Hand, ...p0Deck, ...pad], extra: p0Extra },
      { main: [...p1Hand, ...pad], extra: [] }
    ],
    startingPlayer: 0,
    initialHandSize: Math.max(p0Hand.length, p1Hand.length),
    skipShuffle: true
  }).state;
}

function putMon(st, p, slot, id, uid, pos = 'ATK', faceUp = true) {
  const m = createCardInstance(id, p, uid);
  m.faceUp = faceUp; m.position = pos; m.summonTurn = 0;
  st.players[p].monsters[slot] = m;
  return m;
}

function passAll(st) {
  let g = 0;
  while (st.pending?.type === 'CHAIN_RESPONSE' && g++ < 10) {
    st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;
  }
  return st;
}

export function registerBattleCityMechanicsTests(test, assert) {
  test('GĐ3-4 Thần Phù (Yugi): Giáng Hương, Thạch Sanh, Valkyrion hợp/tách, Cóc Tía & Vòng Kim Tỏa', () => {
    let st = duel(['tu_thach_hop_the', 'tu_thach_giap', 'tu_thach_at', 'tu_thach_binh', 'than_phu_cong_kich'], ['coc_tia_cau_mua', 'ky_binh_dai_viet']);
    const dmg = putMon(st, 0, 0, 'tien_nu_giang_huong', 'gh1');
    const bb = putMon(st, 0, 1, 'thach_sanh_tram_yeu', 'ts1');
    st.players[0].grave.push(createCardInstance('phap_su_nguyen_minh_khong', 0, 'dm_g1'));
    st.players[1].grave.push(createCardInstance('phap_su_nguyen_minh_khong', 1, 'dm_g2'));
    assert.equal(getEffectiveStats(st, dmg).atk, 2600, 'Giáng Hương +600 ATK từ 2 Nguyễn Minh Không trong Mộ 2 bên');
    putMon(st, 1, 0, 'bach_long_giang', 'opp_dr1');
    st.players[1].grave.push(createCardInstance('lac_long_quan', 1, 'opp_dr2'));
    assert.equal(getEffectiveStats(st, bb).atk, 3600, 'Thạch Sanh +1000 ATK từ 2 Thần Thoại địch trên sân & Mộ');

    // Valkyrion: hiến tế Giáp/Ất/Bính từ tay -> ra sân 3500/2800 -> tự hiến tế tách lại 3 con từ Mộ!
    const valkUid = st.players[0].hand.find((c) => c.id === 'tu_thach_hop_the').uid;
    st = passAll(applyAction(st, { type: 'SPECIAL_SUMMON_HAND', player: 0, cardUid: valkUid }).state);
    const valkOnField = st.players[0].monsters.find((m) => m && m.id === 'tu_thach_hop_the');
    assert.ok(valkOnField, 'Từ Thạch Hợp Thể phải lên sân');
    assert.equal(getEffectiveStats(st, valkOnField).atk, 3500);
    const splitAct = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === valkOnField.uid);
    assert.ok(splitAct, 'Đủ 3 Từ Thạch trong Mộ & đủ ô phải tách lại được');
    st = passAll(applyAction(st, splitAct).state);
    assert.ok(st.players[0].monsters.some((m) => m?.id === 'tu_thach_giap') && st.players[0].monsters.some((m) => m?.id === 'tu_thach_binh'), 'Tách Từ Thạch thành công');

    // Cóc Tía Cầu Mưa (Kuriboh): bỏ từ tay khi địch đánh trực tiếp -> 0 sát thương!
    let kSt = duel(['ky_binh_dai_viet'], ['coc_tia_cau_mua']);
    kSt.turn = 3;
    putMon(kSt, 0, 0, 'bach_long_giang', 'be1');
    kSt = applyAction(kSt, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    kSt = applyAction(kSt, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'be1', targetUid: null }).state;
    const kurAct = getLegalActions(kSt, 1).find((a) => a.type === 'ACTIVATE_EFFECT');
    assert.ok(kurAct, 'Cóc Tía trên tay phải phản ứng được khi địch tấn công');
    kSt = passAll(applyAction(kSt, kurAct).state);
    assert.equal(kSt.players[1].lp, 8000, 'Cóc Tía phải chặn toàn bộ 3000 sát thương đòn đánh');

    // Vòng Kim Tỏa (Spellbinding Circle): khóa tấn công & đổi thế
    let bSt = duel(['ky_binh_dai_viet'], ['vong_kim_toa']);
    bSt.turn = 3;
    const m0 = putMon(bSt, 0, 0, 'bach_long_giang', 'be_b');
    const trap = createCardInstance('vong_kim_toa', 1, 'vkt1'); trap.faceUp = false; trap.setTurn = 0;
    bSt.players[1].spells[0] = trap;
    bSt = applyAction(bSt, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    bSt = applyAction(bSt, { type: 'DECLARE_ATTACK', player: 0, attackerUid: m0.uid, targetUid: null }).state;
    const vktAct = getLegalActions(bSt, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'vkt1');
    bSt = applyAction(bSt, vktAct).state;
    bSt = passAll(applyAction(bSt, { type: 'SELECT_TARGET', player: 1, targetUid: m0.uid }).state);
    bSt = applyAction(bSt, { type: 'CHANGE_PHASE', player: 0, phase: 'M2' }).state;
    assert.equal(getLegalActions(bSt, 0).some((a) => a.type === 'CHANGE_POSITION' && a.cardUid === m0.uid), false, 'Quái bị Vòng Kim Tỏa khóa không được đổi thế');
  });

  test('GĐ3-4 Bạch Long Cơ Quan (Kaiba): Contact Fusion XYZ, Lord of D. + Sáo Gọi Rồng & Độc Trùng', () => {
    let st = duel(['ky_binh_dai_viet', 'sao_goi_rong', 'bach_long_giang'], ['ky_binh_dai_viet'], ['co_quan_xyz', 'co_quan_xy']);
    putMon(st, 0, 0, 'xa_co_than_no', 'mx');
    putMon(st, 0, 1, 'long_dau_co', 'my');
    putMon(st, 0, 2, 'thiet_giap_xa', 'mz');
    putMon(st, 1, 0, 'bach_long_giang', 'opp_be');
    // Contact Fusion XYZ không cần Phép Dung hợp
    const cfAct = getLegalActions(st, 0).find((a) => a.type === 'CONTACT_FUSION' && st.players[0].extra.find((e) => e.uid === a.fusionUid)?.id === 'co_quan_xyz');
    assert.ok(cfAct, 'Đủ X+Y+Z ngửa trên sân phải hiện CONTACT_FUSION XYZ');
    st = passAll(applyAction(st, cfAct).state);
    assert.equal(st.players[0].banished.length, 3, '3 nguyên liệu X/Y/Z phải bị trục xuất');
    const xyz = st.players[0].monsters.find((m) => m && m.id === 'co_quan_xyz');
    assert.ok(xyz && getEffectiveStats(st, xyz).atk === 2800);

    // Kích hoạt XYZ: bỏ 1 lá trên tay phá quái địch (anyField)
    const xyzAct = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === xyz.uid);
    assert.ok(xyzAct);
    st = applyAction(st, xyzAct).state;
    const disc = getLegalActions(st, 0).find((a) => a.type === 'SELECT_COST_DISCARD');
    st = applyAction(st, disc).state;
    st = passAll(applyAction(st, { type: 'SELECT_TARGET', player: 0, targetUid: 'opp_be' }).state);
    assert.equal(st.players[1].monsters.filter(Boolean).length, 0, 'XYZ phải phá được lá địch');

    // Chúa Tể Long Tộc chặn chọn mục tiêu Thần Thoại + Sáo Gọi Rồng triệu hồi Bạch Long từ tay
    putMon(st, 0, 1, 'chua_te_long_toc', 'lod');
    const fluteUid = st.players[0].hand.find((c) => c.id === 'sao_goi_rong').uid;
    st = applyAction(st, { type: 'ACTIVATE_EFFECT', player: 0, cardUid: fluteUid, zone: 'hand', slot: st.players[0].hand.findIndex((c) => c.uid === fluteUid), effectIndex: 0 }).state;
    st = passAll(st);
    assert.equal(st.pending?.type, 'SELECT_HAND_SUMMON');
    const beUid = st.players[0].hand.find((c) => c.id === 'bach_long_giang').uid;
    st = passAll(applyAction(st, { type: 'SELECT_HAND_SUMMON', player: 0, cardUid: beUid }).state);
    assert.ok(st.players[0].monsters.some((m) => m?.id === 'bach_long_giang'), 'Sáo Gọi Rồng phải triệu hồi được Bạch Long Giang từ tay');
  });

  test('GĐ3-4 Hảo Hán (Jounouchi): Jinzo cấm Bẫy, Ông Bụt Thời Gian & Xúc Xắc dùng RNG có seed', () => {
    let st = duel(['xuc_xac_may_man', 'ky_binh_dai_viet'], ['coc_bach_dang']);
    putMon(st, 0, 0, 'thach_nhan_pha_tran', 'jinzo');
    const trap = createCardInstance('xuc_xac_doat_menh', 1, 'opp_skull'); trap.faceUp = false; trap.setTurn = 0;
    st.players[1].spells[0] = trap;
    const gdUid = st.players[0].hand.find((c) => c.id === 'xuc_xac_may_man').uid;
    // Kích hoạt Xúc Xắc May Mắn: Jinzo đang ngửa -> đối thủ KHÔNG được mở Bẫy phản ứng, vào thẳng chờ tung xúc xắc!
    const r1 = applyAction(st, { type: 'ACTIVATE_EFFECT', player: 0, cardUid: gdUid, zone: 'hand', slot: 0, effectIndex: 0 });
    assert.equal(r1.state.pending?.type, 'ROLL_DICE', 'Jinzo ngửa khóa Bẫy đối thủ và mở cửa sổ tung xúc xắc tương tác');
    const r1Roll = applyAction(r1.state, { type: 'ROLL_DICE', player: 0 });
    assert.equal(r1Roll.state.pending, null, 'Tung xúc xắc xong giải quyết sạch chuỗi');
    const rollEv1 = r1Roll.events.find((e) => e.type === 'DICE_ROLLED');
    assert.ok(rollEv1 && rollEv1.roll >= 1 && rollEv1.roll <= 6);
    // Tất định cùng seed -> cùng kết quả xúc xắc!
    const r2 = applyAction(st, { type: 'ACTIVATE_EFFECT', player: 0, cardUid: gdUid, zone: 'hand', slot: 0, effectIndex: 0 });
    const r2Roll = applyAction(r2.state, { type: 'ROLL_DICE', player: 0 });
    assert.equal(r2Roll.events.find((e) => e.type === 'DICE_ROLLED').roll, rollEv1.roll, 'RNG xúc xắc phải tất định theo seed');

    // Ông Bụt Thời Gian (Time Wizard): mở chọn Sấp/Ngửa (CHOOSE_COIN) rồi kiểm tra cả đoán đúng (tiến hóa Rồng Con -> Thiên Niên Long) và đoán sai
    let sawHeads = false, sawTails = false;
    for (let seed = 1; seed <= 30 && (!sawHeads || !sawTails); seed++) {
      let tw = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['thien_nien_long'], [], seed);
      putMon(tw, 0, 0, 'ong_but_thoi_gian', 'tw1');
      putMon(tw, 0, 1, 'rong_con', 'bd1');
      putMon(tw, 1, 0, 'bach_long_giang', 'opp_m');
      const act = getLegalActions(tw, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'tw1');
      const opened = applyAction(tw, act);
      assert.equal(opened.state.pending?.type, 'CHOOSE_COIN', 'Ông Bụt Thời Gian phải mở cửa sổ chọn Sấp/Ngửa');
      const res = applyAction(opened.state, { type: 'FLIP_COIN', player: 0, call: 'HEADS' });
      const ev = res.events.find((e) => e.type === 'COIN_FLIPPED');
      if (ev?.won) {
        sawHeads = true;
        assert.equal(res.state.players[1].monsters.filter(Boolean).length, 0, 'Đoán đúng phá toàn bộ quái địch');
        assert.ok(res.state.players[0].monsters.some((m) => m?.id === 'thien_nien_long'), 'Đoán đúng tiến hóa Rồng Con -> Thiên Niên Long');
      } else if (ev && !ev.won) {
        sawTails = true;
        assert.equal(res.state.players[0].monsters.filter(Boolean).length, 0, 'Đoán sai phá toàn bộ quái mình');
        assert.ok(res.state.players[0].lp < 8000, 'Đoán sai trừ nửa tổng ATK quái mình');
      }
    }
    assert.ok(sawHeads && sawTails, 'Ông Bụt Thời Gian phải cho cả 2 nhánh đoán đúng/sai theo seed');
  });

  test('GĐ3-4 Âm Ty (Marik): Lava Golem, Xích Âm Hồn 0/3000, Dark Necrofear & đường thắng D-E-A-T-H', () => {
    // 1. Lava Golem: hiến tế 2 quái địch -> lên sân địch -> trừ 1000 LP ở Standby của địch!
    let lg = duel(['cu_linh_hoa_nguc'], ['ky_binh_dai_viet']);
    putMon(lg, 1, 0, 'ky_binh_dai_viet', 'om1');
    putMon(lg, 1, 1, 'ky_binh_dai_viet', 'om2');
    const lgUid = lg.players[0].hand[0].uid;
    lg = applyAction(lg, { type: 'SPECIAL_SUMMON_HAND', player: 0, cardUid: lgUid }).state;
    assert.equal(lg.pending?.type, 'SELECT_OPP_TRIBUTE');
    lg = applyAction(lg, { type: 'SELECT_OPP_TRIBUTE', player: 0, targetUid: 'om1' }).state;
    lg = passAll(applyAction(lg, { type: 'SELECT_OPP_TRIBUTE', player: 0, targetUid: 'om2' }).state);
    assert.ok(lg.players[1].monsters.some((m) => m?.id === 'cu_linh_hoa_nguc'), 'Cự Linh Hỏa Ngục phải nằm trên sân ĐỐI THỦ');
    // Chuyển lượt sang địch -> Standby Phase của địch trừ 1000 LP!
    lg = passAll(applyAction(lg, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state);
    assert.equal(lg.players[1].lp, 7000, 'Chủ sân Cự Linh Hỏa Ngục phải mất 1000 LP mỗi lượt');

    // 2. Xích Âm Hồn (Trap Monster Lv4 0/2000 DEF, không tấn công) & Dark Necrofear (trục xuất 3 Âm Ty trong Mộ)
    let nm = duel(['phan_quan_giu_so'], ['ky_binh_dai_viet']);
    for (let i = 0; i < 3; i++) nm.players[0].grave.push(createCardInstance('da_xoa_khoan_hon', 0, `amg_${i}`));
    const sl = createCardInstance('xich_am_hon', 0, 'xah1'); sl.faceUp = false; sl.setTurn = 0;
    nm.players[0].spells[0] = sl;
    nm.turn = 3;
    const xahAct = getLegalActions(nm, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'xah1');
    nm = passAll(applyAction(nm, xahAct).state);
    const xahMon = nm.players[0].monsters.find((m) => m?.id === 'xich_am_hon');
    assert.ok(xahMon && getEffectiveStats(nm, xahMon).def === 2000 && getEffectiveStats(nm, xahMon).atk === 0 && xahMon.trapMonsterStats?.level === 4, 'Xích Âm Hồn phải là quái Cấp 4 0/2000');
    const nfUid = nm.players[0].hand.find((c) => c.id === 'phan_quan_giu_so').uid;
    nm = passAll(applyAction(nm, { type: 'SPECIAL_SUMMON_HAND', player: 0, cardUid: nfUid }).state);
    assert.equal(nm.players[0].banished.length, 3, 'Phán Quan Giữ Sổ phải trục xuất 3 quái Âm Ty trong Mộ');
    assert.ok(nm.players[0].monsters.some((m) => m?.id === 'phan_quan_giu_so'));

    // 3. D-E-A-T-H (Destiny Board): maxCopies = 1, không tự đánh E/A/T/H, tự đặt cuối lượt địch & thắng đủ 5 chữ!
    for (const lid of ['tu_phu_e', 'tu_phu_a', 'tu_phu_t', 'tu_phu_h']) {
      assert.equal(getMaxCopiesForCard(lid), 1, `${lid} tối đa 1 bản`);
    }
    const badDeck = { main: ['tu_phu_e', 'tu_phu_e', ...Array(38).fill('ky_binh_dai_viet')], extra: [], side: [] };
    assert.equal(validateDeckRules(badDeck).valid, false, '2 bản Tử Phù E phải bị validateDeckRules chặn');

    let db = duel(['tu_phu_e', 'ky_binh_dai_viet'], ['ky_binh_dai_viet', 'tap_kich_dem'], [], ['tu_phu_a', 'tu_phu_t', 'tu_phu_h']);
    // E trên tay KHÔNG được tự kích hoạt hay tự úp!
    const eUid = db.players[0].hand.find((c) => c.id === 'tu_phu_e').uid;
    assert.equal(getLegalActions(db, 0).some((a) => a.cardUid === eUid), false, 'Tử Phù E không thể tự đánh ra');
    // Đặt D ngửa sẵn trên sân P0 -> qua 4 lượt kết thúc của P1 sẽ tự đặt E -> A -> T -> H và THẮNG NGAY!
    const dCard = createCardInstance('so_sinh_tu_d', 0, 'db_d'); dCard.faceUp = true;
    db.players[0].spells[0] = dCard;
    for (let step = 0; step < 4; step++) {
      db = applyAction(db, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state; // kết thúc lượt P0 -> lượt P1
      db = applyAction(db, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state; // kết thúc lượt P1 -> đặt 1 chữ!
      if (step < 3) assert.equal(db.winner, null, `Mới đặt ${step + 2} chữ chưa được thắng`);
    }
    assert.equal(db.winner, 0, 'Đủ 5 chữ D-E-A-T-H phải thắng ngay lập tức');
    assert.equal(db.winReason, 'DESTINY_BOARD');

    // 4. Một lá D-E-A-T-H rời sân -> toàn bộ các lá còn lại lập tức xuống Mộ!
    let db2 = duel(['ky_binh_dai_viet'], ['tap_kich_dem'], [], ['tu_phu_e', 'tu_phu_a', 'tu_phu_t', 'tu_phu_h']);
    const d2 = createCardInstance('so_sinh_tu_d', 0, 'db2_d'); d2.faceUp = true;
    const e2 = createCardInstance('tu_phu_e', 0, 'db2_e'); e2.faceUp = true;
    db2.players[0].spells[0] = d2; db2.players[0].spells[1] = e2;
    db2 = applyAction(db2, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    const mstUid = db2.players[1].hand.find((c) => c.id === 'tap_kich_dem').uid;
    db2 = applyAction(db2, { type: 'ACTIVATE_EFFECT', player: 1, cardUid: mstUid, zone: 'hand', slot: db2.players[1].hand.findIndex((c) => c.uid === mstUid), effectIndex: 0 }).state;
    db2 = passAll(applyAction(db2, { type: 'SELECT_TARGET', player: 1, targetUid: 'db2_e' }).state);
    assert.equal(db2.players[0].spells.filter(Boolean).length, 0, 'Phá chữ E phải kéo cả chữ D xuống Mộ ngay lập tức');
  });
}
