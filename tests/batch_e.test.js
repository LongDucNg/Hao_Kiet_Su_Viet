// Kiểm thử Đợt E: Đủ 13 lá "Ngũ Hành Thần Tướng", bộ lọc archetype kèm lá liên quan "Dung Hợp Hào Khí", preset deck & AI dung hợp

import { CARDS_BY_ID } from '../js/data/cards.js';
import { PRESET_DECKS, validateDeck } from '../js/data/decks.js';
import { filterAndSortCards } from '../js/data/deck_tools.js';
import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { createCardInstance } from '../js/engine/state.js';
import { createDuelAI } from '../js/ai/ai.js';

function duel(p0Hand, p1Hand, p0Extra = [], p0Deck = []) {
  const pad = Array(10).fill('ky_binh_dai_viet');
  return createGame({
    seed: 555,
    decks: [
      { main: [...p0Hand, ...p0Deck, ...pad], extra: p0Extra },
      { main: [...p1Hand, ...pad], extra: [] }
    ],
    startingPlayer: 0, initialHandSize: Math.max(p0Hand.length, p1Hand.length), skipShuffle: true
  }).state;
}

function putMon(st, p, slot, id, uid, pos = 'ATK', faceUp = true) {
  const m = Object.assign(createCardInstance(id, p, uid), { faceUp, position: pos, summonTurn: 0 });
  st.players[p].monsters[slot] = m;
  return m;
}

function passAll(st) {
  let g = 0;
  while (st.pending?.type === 'CHAIN_RESPONSE' && g++ < 10) st = applyAction(st, { type: 'PASS_CHAIN', player: st.pending.player }).state;
  return st;
}

export function registerBatchETests(test, assert) {
  test('Đợt E #1: 5 quái nền Ngũ Hành (Kim tìm Dung Hợp, Mộc gọi tay, Thủy rút 1 bỏ 1, Hỏa đốt 300, Thổ bất tử 1 lần/lượt)', () => {
    // 1. Kim Thần Tướng (1600/1400): Normal Summon tìm Dung Hợp Hào Khí
    let s1 = duel(['kim_than_tuong'], ['ky_binh_dai_viet'], [], ['dung_hop_hao_khi']);
    s1 = applyAction(s1, { type: 'NORMAL_SUMMON', player: 0, cardUid: s1.players[0].hand[0].uid }).state;
    s1 = applyAction(s1, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    s1 = applyAction(s1, getLegalActions(s1, 0).find((a) => a.type === 'SELECT_SEARCH')).state;
    assert.ok(s1.players[0].hand.some((c) => c.id === 'dung_hop_hao_khi'), 'Kim Thần Tướng tìm Dung Hợp Hào Khí');

    // 2. Thủy Thần Tướng (800/1200): rút 1 bỏ 1
    let s2 = duel(['thuy_than_tuong', 'hoa_than_tuong'], ['ky_binh_dai_viet'], [], ['kim_than_tuong']);
    s2 = applyAction(s2, { type: 'NORMAL_SUMMON', player: 0, cardUid: s2.players[0].hand[0].uid }).state;
    s2 = applyAction(s2, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    assert.equal(s2.pending?.type, 'SELECT_EFFECT_DISCARD', 'Thủy Thần Tướng rút 1 rồi chọn bỏ 1');
    s2 = applyAction(s2, getLegalActions(s2, 0).find((a) => a.type === 'SELECT_EFFECT_DISCARD')).state;
    assert.equal(s2.players[0].grave.length, 1);

    // 3. Hỏa Thần Tướng (1800/1000) hạ quái đốt 300 + Mộc Thần Tướng bị phá gọi Thần Tướng Lv<=4 từ tay + Thổ bất tử chiến đấu 1 lần/lượt
    let s3 = duel(['ky_binh_dai_viet'], ['kim_than_tuong']);
    s3.turn = 3;
    putMon(s3, 0, 0, 'hoa_than_tuong', 'fire1', 'ATK');
    putMon(s3, 0, 1, 'hoa_than_tuong', 'fire2', 'ATK');
    putMon(s3, 1, 0, 'moc_than_tuong', 'wood1', 'ATK'); // 1200 ATK
    putMon(s3, 1, 1, 'tho_than_tuong', 'earth1', 'ATK'); // 800 ATK, battle immune 1/turn
    s3 = applyAction(s3, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    // Hỏa đánh Mộc (1800 vs 1200 = 600 battle + 300 burn = 900 dmg -> 7100 LP), Mộc kích hoạt gọi Kim từ tay!
    s3 = applyAction(s3, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'fire1', targetUid: 'wood1' }).state;
    assert.equal(s3.players[1].lp, 8000 - 600, 'Sát thương giao chiến trước khi chuỗi trigger chạy');
    if (s3.pending?.type === 'CONFIRM_TRIGGER') s3 = applyAction(s3, { type: 'ACCEPT_TRIGGER', player: 1 }).state;
    s3 = passAll(s3);
    if (s3.pending?.type === 'SELECT_HAND_SUMMON') {
      s3 = applyAction(s3, { type: 'SELECT_HAND_SUMMON', player: 1, cardUid: s3.players[1].hand.find((c) => c.id === 'kim_than_tuong').uid }).state;
    }
    assert.equal(s3.players[1].lp, 8000 - 900, 'Hỏa Thần Tướng đốt thêm 300 LP');
    assert.ok(s3.players[1].monsters.some((m) => m?.id === 'kim_than_tuong'), 'Mộc Thần Tướng gọi Kim Thần Tướng từ tay khi bị phá');

    // Hỏa #2 đánh Thổ (1800 vs 800): Thổ sống sót lần 1 trong lượt!
    s3 = applyAction(s3, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'fire2', targetUid: 'earth1' }).state;
    assert.ok(s3.players[1].monsters.some((m) => m?.uid === 'earth1'), 'Thổ Thần Tướng không bị phá hủy trong chiến đấu 1 lần mỗi lượt');
  });

  test('Đợt E #2: 5 Dung hợp Ngũ Hành (Lôi Kiếm +300/quái 2 bên, Sâm Lâm +300 LP, Dung Nham phá Thủ, Hỏa Dực đốt ATK gốc, Chí Tôn miễn phá hiệu ứng) & 3 lá hỗ trợ', () => {
    // 1. Lôi Kiếm (+300 cho mỗi quái Ngũ Hành KHÁC ở cả 2 bên) & Ngũ Hành Trận (+500 khi đánh quái ATK cao hơn) & Hỏa Dực (đốt ATK gốc!)
    let st = duel(['hieu_trieu_than_tuong', 'loi_dinh_dot_kich'], ['ho_tuong'], ['dung_nham_than_tuong'], ['kim_than_tuong']);
    st.turn = 3;
    const lk = putMon(st, 0, 0, 'loi_kiem_than_tuong', 'lk1', 'ATK'); // 2400
    putMon(st, 0, 1, 'hoa_duc_than_tuong', 'hd1', 'ATK'); // 2100
    putMon(st, 1, 0, 'moc_than_tuong', 'opp_m1', 'ATK'); // Ngũ Hành địch! -> Lôi Kiếm +300 x 2 (hd1 + opp_m1) = 3000!
    assert.equal(getEffectiveStats(st, lk).atk, 3000, 'Lôi Kiếm cộng +300 cho mỗi quái Ngũ Hành khác trên cả 2 sân (2400 + 600)');
    assert.equal(getEffectiveStats(st, lk).piercing, true, 'Lôi Kiếm có Xuyên phá');

    // Ngũ Hành Trận (+500 khi Hỏa Dực 2100 đánh quái 2300 -> 2600 > 2300 = 300 battle + 2300 đốt ATK gốc = 2600 tổng sát thương!)
    st.players[0].field = Object.assign(createCardInstance('ngu_hanh_tran', 0, 'nht1'), { faceUp: true });
    putMon(st, 1, 1, 'le_loi', 'opp_ll', 'ATK'); // ATK gốc 2300
    st = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    st = applyAction(st, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'hd1', targetUid: 'opp_ll' }).state;
    assert.equal(st.players[1].lp, 8000 - 300 - 2300, 'Ngũ Hành Trận +500 ATK giúp Hỏa Dực hạ Lê Lợi (2300) và đốt thêm 2300 ATK gốc!');

    // 2. Sâm Lâm Thần Tướng: đầu lượt chủ lá hồi 300 LP
    let sl = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    putMon(sl, 0, 0, 'sam_lam_than_tuong', 'sl1', 'DEF');
    sl = applyAction(sl, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    sl = applyAction(sl, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    assert.equal(sl.players[0].lp, 8300, 'Sâm Lâm Thần Tướng hồi 300 LP ở đầu lượt chủ lá');

    // 3. Dung Nham phá quái Thủ địch + Ngũ Hành Chí Tôn không bị hiệu ứng đối thủ phá + Hộ Tướng hủy đòn đánh vào Thần Tướng
    let dn = duel(['dung_hop_hao_khi', 'hoa_than_tuong', 'tho_than_tuong'], ['phan_kich_than_toc', 'ho_tuong'], ['dung_nham_than_tuong']);
    dn.turn = 3;
    putMon(dn, 1, 0, 'cung_thu_co_loa', 'opp_def', 'DEF');
    putMon(dn, 0, 0, 'ngu_hanh_chi_ton', 'ct1', 'ATK');
    dn.players[1].spells[0] = Object.assign(createCardInstance('phan_kich_than_toc', 1, 'mf_e'), { faceUp: false, setTurn: 0 });
    dn.players[1].spells[1] = Object.assign(createCardInstance('ho_tuong', 1, 'ht_e'), { faceUp: false, setTurn: 0 });
    // Dung hợp Dung Nham -> phá opp_def
    const poly = dn.players[0].hand[0];
    dn = applyAction(dn, getLegalActions(dn, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === poly.uid)).state;
    dn = applyAction(dn, { type: 'SELECT_FUSION_MONSTER', player: 0, fusionUid: dn.pending.candidates[0].uid }).state;
    dn = applyAction(dn, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: dn.players[0].hand.find((c) => c.id === 'hoa_than_tuong').uid }).state;
    dn = applyAction(dn, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: dn.players[0].hand.find((c) => c.id === 'tho_than_tuong').uid }).state;
    dn = applyAction(dn, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    dn = passAll(applyAction(dn, { type: 'SELECT_TARGET', player: 0, targetUid: 'opp_def' }).state);
    assert.equal(dn.players[1].monsters[0], null, 'Dung Nham Thần Tướng phá 1 quái Thủ địch khi triệu hồi');

    // Ngũ Hành Chí Tôn tấn công -> địch bật Phản Kích Thần Tốc -> Dung Nham chết nhưng Ngũ Hành Chí Tôn SỐNG SÓT!
    dn = applyAction(dn, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    dn = applyAction(dn, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'ct1', targetUid: null }).state;
    dn = passAll(applyAction(dn, getLegalActions(dn, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'mf_e')).state);
    assert.ok(dn.players[0].monsters.some((m) => m?.uid === 'ct1'), 'Ngũ Hành Chí Tôn miễn nhiễm phá hủy bởi hiệu ứng đối thủ');
    assert.equal(dn.players[0].monsters.some((m) => m?.id === 'dung_nham_than_tuong'), false, 'Quái thường khác vẫn bị Phản Kích Thần Tốc phá');

    // Hộ Tướng: chặn đòn đánh nhắm vào quái Ngũ Hành Thần Tướng
    let ht = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    ht.turn = 3;
    putMon(ht, 0, 0, 'tran_hung_dao', 'att_thd', 'ATK');
    putMon(ht, 1, 0, 'kim_than_tuong', 'def_kim', 'ATK');
    ht.players[1].spells[0] = Object.assign(createCardInstance('ho_tuong', 1, 'ht_trap'), { faceUp: false, setTurn: 0 });
    ht = applyAction(ht, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    ht = applyAction(ht, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'att_thd', targetUid: 'def_kim' }).state;
    const fireHt = getLegalActions(ht, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'ht_trap');
    assert.ok(fireHt, 'Hộ Tướng kích hoạt khi Ngũ Hành Thần Tướng bị chọn tấn công');
    ht = passAll(applyAction(ht, fireHt).state);
    assert.ok(ht.players[1].monsters[0]?.uid === 'def_kim' && ht.players[1].lp === 8000, 'Hộ Tướng hủy đòn đánh hoàn toàn');
  });

  test('Đợt E #3: Bộ lọc archetype "Ngũ Hành Thần Tướng" kèm "Dung Hợp Hào Khí", Preset Deck 40/5 hợp lệ & AI chủ động Dung hợp', () => {
    const filtered = filterAndSortCards({ archetype: 'ngu_hanh_than_tuong' });
    assert.equal(filtered.length, 14, '13 lá Ngũ Hành + 1 lá liên quan Dung Hợp Hào Khí = 14 lá');
    assert.ok(filtered.some((c) => c.id === 'dung_hop_hao_khi'), 'Kết quả lọc Ngũ Hành phải kèm Dung Hợp Hào Khí');
    assert.equal(filterAndSortCards({ archetype: 'ngu_hanh_than_tuong', kind: 'spell' }).length, 3, 'Kết hợp bộ lọc loại Phép: Hiệu Triệu + Ngũ Hành Trận + Dung Hợp Hào Khí');

    const preset = PRESET_DECKS.ngu_hanh_than_tuong;
    assert.ok(preset && validateDeck(preset).valid, 'Bộ mẫu Ngũ Hành Thần Tướng phải hợp lệ');
    assert.equal(preset.extra.length, 5, 'Bộ mẫu phải đủ cả 5 quái Dung hợp Ngũ Hành');
    assert.ok(CARDS_BY_ID.ngu_hanh_chi_ton && CARDS_BY_ID.hieu_trieu_than_tuong);

    // Dạy AI chủ động triệu hồi Dung Hợp Hào Khí trong Main Phase khi có Kim + Hỏa trên tay
    let aiState = duel(['dung_hop_hao_khi', 'kim_than_tuong', 'hoa_than_tuong'], ['ky_binh_dai_viet'], ['loi_kiem_than_tuong']);
    const ai = createDuelAI('hard');
    for (let step = 0; step < 12 && aiState.phase === 'M1' && !aiState.players[0].monsters.some((m) => m?.id === 'loi_kiem_than_tuong'); step++) {
      const act = ai.chooseAction(aiState, 0);
      if (!act || act.type === 'CHANGE_PHASE') break;
      aiState = applyAction(aiState, act).state;
    }
    assert.ok(aiState.players[0].monsters.some((m) => m?.id === 'loi_kiem_than_tuong'), 'AI cầm Dung Hợp Hào Khí + Kim + Hỏa phải chủ động Dung hợp Lôi Kiếm Thần Tướng lên sân');
  });
}
