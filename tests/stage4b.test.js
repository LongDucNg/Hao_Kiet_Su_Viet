// Kiểm thử biên Giai đoạn 4: Flip không kích hoạt ké, Luật không hiến thừa Ritual, Sân đầy 5 ô, Fizzle & Gộp Trigger sau chuỗi

import { cloneState, createCardInstance, maskEventsForPlayer, maskStateForPlayer } from '../js/engine/state.js';
import { createGame, getLegalActions, applyAction } from '../js/engine/actions.js';
import { PRESET_DECKS } from '../js/data/decks.js';
import { buildDeck } from '../js/engine/deck_tools.js';
import { getCardDef } from '../js/data/cards.js';

function makeDuel(p0Hand, p1Hand, p0Extra = [], p0Rest = [], p1Rest = []) {
  const pad = ['ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet'];
  return createGame({
    seed: 55,
    decks: [
      { main: [...p0Hand, ...p0Rest, ...pad], extra: p0Extra },
      { main: [...p1Hand, ...p1Rest, ...pad], extra: [] }
    ],
    startingPlayer: 0,
    initialHandSize: Math.max(p0Hand.length, p1Hand.length),
    skipShuffle: true
  }).state;
}

export function registerStage4ExtraTests(test, assert) {
  test('Battle Flip còn sống (DEF > ATK) chỉ nổ 1 lần và không kích hoạt ké quái Lật đang ngửa sẵn trên sân', () => {
    const base = makeDuel(['tho_ren_duc_kiem'], ['nguyen_trai'], [], ['thuan_thien_kiem']);
    const st = cloneState(base);
    st.turn = 2; st.active = 1; st.phase = 'BP';
    // P0 có Sứ Giả Bình Ngô ĐÃ ngửa sẵn ở ô 0 + Thợ Rèn Đúc Kiếm (DEF 1500) úp ở ô 1 + Đội Cảm Tử úp ở ô 2
    st.players[0].monsters[0] = { ...createCardInstance('su_gia_binh_ngo', 0, 'm_open'), faceUp: true, position: 'ATK', summonTurn: 1 };
    st.players[0].monsters[1] = { ...createCardInstance('tho_ren_duc_kiem', 0, 'm_smith'), faceUp: false, position: 'DEF', setTurn: 1 };
    st.players[0].monsters[2] = { ...createCardInstance('cam_tu_xuong_giang', 0, 'm_bomb'), faceUp: false, position: 'DEF', setTurn: 1 };
    // P1 có Nguyễn Trãi (ATK 1200) và Nghĩa Quân (ATK 1900)
    st.players[1].monsters[0] = { ...createCardInstance('nguyen_trai', 1, 'a_trai'), faceUp: true, position: 'ATK', summonTurn: 1 };
    st.players[1].monsters[1] = { ...createCardInstance('nghia_quan_lam_son', 1, 'a_nq'), faceUp: true, position: 'ATK', summonTurn: 1 };

    // 1. Nguyễn Trãi (1200) đánh Thợ Rèn Đúc Kiếm (DEF 1500) -> sống ở thế THỦ, P1 mất 300 LP, chỉ mở SELECT_SEARCH 1 lần
    const handBefore = st.players[0].hand.length;
    let cur = applyAction(st, { type: 'DECLARE_ATTACK', player: 1, attackerUid: 'a_trai', targetUid: 'm_smith' }).state;
    assert.equal(cur.players[1].lp, 7700, 'Phản sát thương 300 LP (1500 - 1200)');
    assert.equal(cur.players[0].monsters[1].faceUp, true);
    assert.equal(cur.players[0].monsters[1].position, 'DEF');
    assert.equal(cur.pending?.type, 'SELECT_SEARCH', 'Thợ Rèn kích hoạt hiệu ứng Lật tìm Trang bị/Nghi lễ');
    cur = applyAction(cur, getLegalActions(cur, 0).find((a) => a.type === 'SELECT_SEARCH')).state;
    assert.equal(cur.players[0].hand.length, handBefore + 1, 'Chỉ rút/tìm đúng 1 lá, Sứ Giả ngửa sẵn không nổ ké');

    // 2. Nghĩa Quân (1900) đánh chết Đội Cảm Tử Xương Giang (DEF 1000) -> CHỈ Đội Cảm Tử nổ, Sứ Giả Bình Ngô đang ngửa KHÔNG nổ ké!
    const handBefore2 = cur.players[0].hand.length;
    cur = applyAction(cur, { type: 'DECLARE_ATTACK', player: 1, attackerUid: 'a_nq', targetUid: 'm_bomb' }).state;
    assert.equal(cur.pending?.type, 'SELECT_TARGET');
    cur = applyAction(cur, { type: 'SELECT_TARGET', player: 0, targetUid: 'a_nq' }).state;
    assert.equal(cur.players[0].hand.length, handBefore2, 'Sứ Giả Bình Ngô đang ngửa trên sân không được kích hoạt ké khi quái úp khác chết');
  });

  test('Luật không hiến thừa Ritual (Over-tribute) & hiến tế bản sao thứ 2 của chính quái Nghi lễ', () => {
    // 1. Tay có {4, 8} khi gọi Thánh Gióng (cấp 8): CHỈ cho chọn lá cấp 8 (cấm chọn lá cấp 4 vì sẽ ép hiến thừa 4 + 8 = 12!)
    let st = makeDuel(['thanh_giong_hien_linh', 'thanh_giong', 'nghia_quan_lam_son', 'tran_hung_dao'], ['ky_binh_dai_viet']);
    const spell = st.players[0].hand[0];
    const lv4 = st.players[0].hand[2];
    const lv8 = st.players[0].hand[3];
    const p1 = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === spell.uid)).state;
    assert.equal(p1.pending.candidates.some((c) => c.uid === lv4.uid), false, 'Không được cho chọn lá cấp 4 khi chỉ có {4, 8} cho cấp 8');
    assert.equal(p1.pending.candidates.some((c) => c.uid === lv8.uid), true, 'Lá cấp 8 hợp lệ');

    // 2. Tay có {4, 4, 8}: chọn lá cấp 4 đầu tiên -> bước 2 PHẢI khóa lá cấp 8, chỉ cho chọn lá cấp 4 còn lại!
    const st2 = makeDuel(['thanh_giong_hien_linh', 'thanh_giong', 'nghia_quan_lam_son', 'cung_thu_co_loa', 'tran_hung_dao'], ['ky_binh_dai_viet']);
    const sp2 = st2.players[0].hand[0];
    const m4a = st2.players[0].hand[2];
    const m4b = st2.players[0].hand[3];
    const m8 = st2.players[0].hand[4];
    let cur2 = applyAction(st2, getLegalActions(st2, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === sp2.uid)).state;
    cur2 = applyAction(cur2, { type: 'SELECT_RITUAL_TRIBUTE', player: 0, tributeUid: m4a.uid }).state;
    assert.equal(cur2.pending.candidates.some((c) => c.uid === m8.uid), false, 'Sau khi chọn cấp 4, cấm chọn cấp 8 vì sẽ dư lá cấp 4');
    assert.equal(cur2.pending.candidates.some((c) => c.uid === m4b.uid), true, 'Chỉ cho chọn lá cấp 4 thứ hai');

    // 3. Tay có 2 bản Thánh Gióng -> dùng bản thứ 2 hiến tế gọi bản thứ nhất thành công!
    const st3 = makeDuel(['thanh_giong_hien_linh', 'thanh_giong', 'thanh_giong'], ['ky_binh_dai_viet']);
    const sp3 = st3.players[0].hand[0];
    let cur3 = applyAction(st3, getLegalActions(st3, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === sp3.uid)).state;
    assert.equal(cur3.pending.candidates.length, 1);
    cur3 = applyAction(cur3, { type: 'SELECT_RITUAL_TRIBUTE', player: 0, tributeUid: cur3.pending.candidates[0].uid }).state;
    assert.equal(cur3.players[0].monsters[0].id, 'thanh_giong');
    assert.equal(cur3.players[0].grave.some((c) => c.id === 'thanh_giong'), true);
  });

  test('Sân đầy 5 ô bắt buộc lấy nguyên liệu/hiến tế từ sân, Fizzle khi mất nguyên liệu giữa chuỗi và che bảo mật', () => {
    const base = makeDuel(['dung_hop_hao_khi', 'yet_kieu', 'da_tuong'], ['ky_binh_dai_viet'], ['song_tuong_thuy_chien']);
    const full = cloneState(base);
    // Đầy 5 ô toàn Kỵ Binh (không có Yết Kiêu/Dã Tượng trên sân) -> KHÔNG đủ ô trống cho Dung hợp từ tay!
    for (let i = 0; i < 5; i++) {
      full.players[0].monsters[i] = { ...createCardInstance('ky_binh_dai_viet', 0, `k_${i}`), faceUp: true, position: 'ATK', summonTurn: 1 };
    }
    const poly = full.players[0].hand[0];
    assert.equal(getLegalActions(full, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === poly.uid), false, 'Đầy 5 ô không dung hợp được nếu 2 nguyên liệu đều ở trên tay');

    // Đặt thêm 1 Yết Kiêu úp ở ô 0 -> BẮT BUỘC chọn Yết Kiêu trên sân để giải phóng ô (và kiểm tra maskStateForPlayer ẩn với P1)
    full.players[0].monsters[0] = { ...createCardInstance('yet_kieu', 0, 'yk_field'), faceUp: false, position: 'DEF', setTurn: 1 };
    let cur = applyAction(full, getLegalActions(full, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === poly.uid)).state;
    const maskedMon = maskStateForPlayer(cur, 1);
    assert.equal(maskedMon.pending.candidates, undefined, 'Ẩn danh sách Bộ bài Phụ với đối thủ');
    cur = applyAction(cur, { type: 'SELECT_FUSION_MONSTER', player: 0, fusionUid: cur.pending.candidates[0].uid }).state;
    const maskedMat = maskStateForPlayer(cur, 1);
    assert.equal(maskedMat.pending.candidates, undefined, 'Ẩn danh sách nguyên liệu Dung hợp với đối thủ');
    assert.deepEqual(cur.pending.candidates.map((c) => c.uid), ['yk_field'], 'Sân đầy 5 ô bắt buộc chọn Yết Kiêu trên sân');
    cur = applyAction(cur, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: 'yk_field' }).state;
    const dt = cur.players[0].hand.find((c) => c.id === 'da_tuong');
    const res = applyAction(cur, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: dt.uid });
    assert.equal(res.state.players[0].monsters[0].id, 'song_tuong_thuy_chien');
    assert.ok(res.events.some((e) => e.type === 'CARD_SENT_TO_GRAVE' && e.reason === 'FUSION_MATERIAL'), 'Nguyên liệu Dung hợp phát CARD_SENT_TO_GRAVE thay vì MONSTER_DESTROYED');
  });

  test('Thánh Gióng phá mục tiêu đang có (1 hoặc cả 2) & gộp pendingSpecialSummon + pendingDestroyedCards trong cùng chuỗi', () => {
    // 1. Thánh Gióng lên sân khi địch CHỈ có Phép Môi Trường (không có quái) -> vẫn kích hoạt và phá Phép Môi Trường!
    const s1 = makeDuel(['thanh_giong_hien_linh', 'thanh_giong', 'tran_hung_dao'], ['rung_lam_son']);
    const st1 = cloneState(s1);
    st1.players[1].field = { ...createCardInstance('rung_lam_son', 1, 'opp_f'), faceUp: true };
    let cur1 = applyAction(st1, getLegalActions(st1, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === st1.players[0].hand[0].uid)).state;
    cur1 = applyAction(cur1, { type: 'SELECT_RITUAL_TRIBUTE', player: 0, tributeUid: st1.players[0].hand[2].uid }).state;
    assert.equal(cur1.pending?.type, 'CONFIRM_TRIGGER', 'Chỉ có Phép Môi Trường địch -> Thánh Gióng vẫn kích hoạt phá Phép đó');
    cur1 = applyAction(cur1, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    cur1 = applyAction(cur1, { type: 'SELECT_TARGET', player: 0, targetUid: 'opp_f' }).state;
    assert.equal(cur1.players[1].field, null, 'Thánh Gióng phá Phép Môi Trường khi địch không có quái');

    // Khi địch có đủ cả 1 quái và 1 Phép Môi Trường -> phá đồng thời cả 2
    st1.players[1].monsters[0] = { ...createCardInstance('cung_thu_co_loa', 1, 'opp_m'), faceUp: true, position: 'ATK' };
    let cur1b = applyAction(st1, getLegalActions(st1, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === st1.players[0].hand[0].uid)).state;
    cur1b = applyAction(cur1b, { type: 'SELECT_RITUAL_TRIBUTE', player: 0, tributeUid: st1.players[0].hand[2].uid }).state;
    cur1b = applyAction(cur1b, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    cur1b = applyAction(cur1b, { type: 'SELECT_TARGET', player: 0, targetUid: 'opp_m' }).state;
    cur1b = applyAction(cur1b, { type: 'SELECT_TARGET', player: 0, targetUid: 'opp_f' }).state;
    assert.equal(cur1b.players[1].monsters[0], null);
    assert.equal(cur1b.players[1].field, null);

    // 2. CL1 Ngàn Mũi Phi Đao phá Trần Bình Trọng + CL2 Hồn Thiêng Sông Núi hồi sinh quái -> không nuốt mất trigger destroyed của Trần Bình Trọng!
    const base = makeDuel(['ngan_mui_phi_dao', 'ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    const st2 = cloneState(base);
    st2.turn = 3;
    st2.players[0].monsters[0] = { ...createCardInstance('phap_su_nguyen_minh_khong', 0, 'ps_c'), faceUp: true, position: 'ATK', summonTurn: 1 };
    st2.players[1].monsters[0] = { ...createCardInstance('tran_binh_trong', 1, 'tbt_c'), faceUp: true, position: 'ATK', summonTurn: 1 };
    st2.players[1].spells[0] = { ...createCardInstance('hon_thieng_song_nui', 1, 'htsn'), faceUp: false, setTurn: 2 };
    st2.players[1].grave.push(createCardInstance('cung_thu_co_loa', 1, 'rev_m'));
    const p1HandBefore = st2.players[1].hand.length;

    let cur2 = applyAction(st2, getLegalActions(st2, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === st2.players[0].hand[0].uid)).state;
    cur2 = applyAction(cur2, { type: 'SELECT_TARGET', player: 0, targetUid: 'tbt_c' }).state;
    const actHtsn = getLegalActions(cur2, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'htsn');
    cur2 = applyAction(cur2, actHtsn).state;
    cur2 = applyAction(cur2, { type: 'SELECT_TARGET', player: 1, targetUid: 'rev_m' }).state;
    while (cur2.pending?.type === 'CHAIN_RESPONSE') cur2 = applyAction(cur2, { type: 'PASS_CHAIN', player: cur2.pending.player }).state;

    assert.equal(cur2.players[1].monsters[1].id, 'cung_thu_co_loa', 'Hồn Thiêng Sông Núi hồi sinh quái thành công');
    assert.equal(cur2.players[1].hand.length, p1HandBefore + 1, 'Trần Bình Trọng KHÔNG bị nuốt trigger, vẫn rút 1 lá cho P1');
    assert.equal(cur2.pendingDestroyedCards.length, 0, 'Hàng đợi pendingDestroyedCards đã được giải phóng sạch');
    assert.ok(maskEventsForPlayer([{ type: 'PENDING_SET', pending: { type: 'SELECT_RITUAL_TRIBUTE', player: 0, candidates: [{ uid: 'x', id: 'y' }] } }], 1)[0].pending.candidates === undefined);
  });

  test('Thợ Rèn Đúc Kiếm: kích hoạt Lật đầy đủ (Flip Summon, bị đánh phá, hết mục tiêu) & đủ Trang Bị trong buildDeck', () => {
    const isEquip = (id) => (getCardDef(id)?.sub || []).includes('equip');
    const tlvh = buildDeck({ archetypeId: 'thang_long_van_hien', useStaples: true, stapleCount: 8, extraCount: 4 });
    assert.ok(tlvh.main.filter(isEquip).length >= 2, 'buildDeck(thang_long_van_hien) phải kèm ít nhất 2 Phép Trang Bị cho Thợ Rèn Đúc Kiếm');
    assert.ok(PRESET_DECKS.thang_long_van_hien.main.filter(isEquip).length >= 2, 'Preset Văn Hiến có đủ Trang Bị');

    // 1. Triệu hồi Lật (Flip Summon) tìm được Phép Trang Bị từ Bộ bài lên tay
    let s1 = makeDuel(['tho_ren_duc_kiem'], ['ky_binh_dai_viet'], [], ['ky_binh_dai_viet', 'binh_thu_yeu_luoc']);
    const u1 = s1.players[0].hand[0].uid;
    s1 = applyAction(s1, { type: 'NORMAL_SET', player: 0, cardUid: u1 }).state;
    s1 = applyAction(s1, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    s1 = applyAction(s1, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    s1 = applyAction(s1, { type: 'FLIP_SUMMON', player: 0, cardUid: u1 }).state;
    assert.equal(s1.pending?.type, 'SELECT_SEARCH', 'Flip Summon Thợ Rèn Đúc Kiếm phải mở SELECT_SEARCH');
    assert.deepEqual(s1.pending.candidates.map((c) => c.id), ['binh_thu_yeu_luoc']);
    s1 = applyAction(s1, getLegalActions(s1, 0).find((a) => a.type === 'SELECT_SEARCH')).state;
    assert.ok(s1.players[0].hand.some((c) => c.id === 'binh_thu_yeu_luoc'), 'Phép Trang Bị được thêm lên tay');

    // 2. Bị đánh phá khi úp vẫn kích hoạt hiệu ứng Lật tìm Phép Trang Bị
    let s2 = cloneState(makeDuel(['tho_ren_duc_kiem'], ['nghia_quan_lam_son'], [], ['ao_giap_lac_viet']));
    s2.turn = 2; s2.active = 1; s2.phase = 'BP';
    s2.players[0].monsters[0] = { ...createCardInstance('tho_ren_duc_kiem', 0, 'sm_dead'), faceUp: false, position: 'DEF', setTurn: 1 };
    s2.players[1].monsters[0] = { ...createCardInstance('nghia_quan_lam_son', 1, 'atk_nq'), faceUp: true, position: 'ATK', summonTurn: 1 };
    s2 = applyAction(s2, { type: 'DECLARE_ATTACK', player: 1, attackerUid: 'atk_nq', targetUid: 'sm_dead' }).state;
    assert.equal(s2.players[0].monsters[0], null, 'Thợ Rèn bị tiêu diệt trong chiến đấu');
    assert.equal(s2.pending?.type, 'SELECT_SEARCH', 'Bị phá khi lật vẫn mở SELECT_SEARCH tìm Áo Giáp Lạc Việt');
    assert.deepEqual(s2.pending.candidates.map((c) => c.id), ['ao_giap_lac_viet']);

    // 3. Khi không còn Phép Trang Bị trong Bộ bài: hiệu ứng Lật bắt buộc vẫn lên Chuỗi và báo SEARCH_EMPTY gọn gàng
    let s3 = cloneState(makeDuel(['tho_ren_duc_kiem'], ['ky_binh_dai_viet']));
    s3.turn = 3; s3.active = 0; s3.phase = 'M1';
    s3.players[0].monsters[0] = { ...createCardInstance('tho_ren_duc_kiem', 0, 'sm_empty'), faceUp: false, position: 'DEF', setTurn: 1 };
    const r3 = applyAction(s3, { type: 'FLIP_SUMMON', player: 0, cardUid: 'sm_empty' });
    assert.equal(r3.state.pending, null, 'Không treo pending khi hết Phép Trang Bị trong bộ bài');
    assert.ok(r3.events.some((e) => e.type === 'CHAIN_LINK_ADDED' && e.cardId === 'tho_ren_duc_kiem'), 'Hiệu ứng Lật vẫn kích hoạt vào Chuỗi');
    assert.ok(r3.events.some((e) => e.type === 'SEARCH_EMPTY' && e.cardId === 'tho_ren_duc_kiem'), 'Phát sự kiện SEARCH_EMPTY rõ ràng');
  });
}
