// Kiểm thử 20 lá mới nhánh Hắc Long Dạ Trạch (Phần 1: Dữ liệu 228 lá, Quái #1–#8, Deck Builder & Preset 40 lá)

import { CARDS, CARDS_BY_ID, getCardDef } from '../js/data/cards.js';
import { CARDS_EN } from '../js/data/cards_en.js';
import { PRESET_DECKS, validateDeck } from '../js/data/decks.js';
import { filterAndSortCards } from '../js/data/deck_tools.js';
import { createCardInstance } from '../js/engine/state.js';
import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { getEffectiveStats } from '../js/engine/effects.js';

const pad12 = () => Array(12).fill('ky_binh_dai_viet');
const duel = (h0, h1, d0 = [], d1 = [], ex0 = [], ex1 = []) => createGame({
  seed: 2027, skipShuffle: true, initialHandSize: Math.max(h0.length, h1.length, 1),
  decks: [{ main: [...h0, ...d0, ...pad12()], extra: ex0 }, { main: [...h1, ...d1, ...pad12()], extra: ex1 }]
}).state;
const putM = (s, p, sl, id, uid, pos = 'ATK', faceUp = true) => {
  const m = Object.assign(createCardInstance(id, p, uid), { faceUp, position: pos, summonTurn: 0, setTurn: faceUp ? null : 0, properlySummoned: true });
  s.players[p].monsters[sl] = m; return m;
};
const putST = (s, p, sl, id, uid, faceUp = false) => {
  const c = Object.assign(createCardInstance(id, p, uid), { faceUp, setTurn: faceUp ? null : 0 });
  if (sl === 'field') s.players[p].field = c; else s.players[p].spells[sl] = c; return c;
};
const passAll = (s) => { let g = 0; while (s.pending?.type === 'CHAIN_RESPONSE' && g++ < 10) s = applyAction(s, { type: 'PASS_CHAIN', player: s.pending.player }).state; return s; };

const NEW_20_IDS = [
  'trung_rong_da_trach', 'xich_diem_long', 'hac_long_dien_anh', 'thiet_si_hac_long',
  'hac_thiet_long', 'au_long_lua', 'hac_viem_long', 'quy_loi_vuong',
  'hac_long_linh_thi', 'long_vuong_hoi_trieu', 'hong_ngoc_phu', 'mot_doi_mot', 'long_trao',
  'long_hon_troi_day', 'hac_long_tro_lai', 'xich_long_toa', 'phong_an_than_luc',
  'hac_long_sao_bang', 'hac_long_kiem_khach', 'quy_long_hac_cot'
];

export function registerHacLong20Tests(test, assert) {
  test('Hắc Long #0: Đủ 228 lá, hac_long_da_trach giữ nguyên chỉ số Quái Thường + series hac_long, EN 1-1, bộ lọc Deck Builder & bộ mẫu 40 Chính', () => {
    assert.equal(CARDS.length, 228);
    const orig = CARDS_BY_ID.hac_long_da_trach;
    assert.equal(orig.atk, 2400); assert.equal(orig.def, 2000); assert.equal(orig.level, 7);
    assert.deepEqual(orig.sub, ['normal']); assert.equal(orig.series, 'hac_long');
    for (const id of NEW_20_IDS) {
      const d = getCardDef(id);
      assert.ok(d && d.archetype === 'hao_han', `Thiếu hoặc sai archetype ở ${id}`);
      assert.ok(CARDS_EN[id]?.name && CARDS_EN[id]?.text, `Thiếu bản dịch EN ở ${id}`);
      if (d.kind === 'monster') assert.equal(d.element, 'hoa', `${id} phải hệ Hỏa`);
    }
    assert.deepEqual(CARDS_BY_ID.thiet_si_hac_long.tribe, ['xung_kich']);
    assert.deepEqual(CARDS_BY_ID.quy_loi_vuong.tribe, ['uu_si']);
    assert.deepEqual(CARDS_BY_ID.quy_loi_vuong.sub, ['normal']);
    assert.equal(CARDS_BY_ID.quy_loi_vuong.series, undefined);
    const hlFiltered = filterAndSortCards({ archetype: 'series:hac_long' });
    assert.equal(hlFiltered.length, 16, 'Bộ lọc series:hac_long phải ra đúng 16 lá nhóm Hắc Long');
    assert.ok(hlFiltered.some((c) => c.id === 'hac_long_da_trach') && !hlFiltered.some((c) => c.id === 'quy_loi_vuong'));
    const hhDeck = PRESET_DECKS.hao_han;
    assert.equal(hhDeck.main.length, 40, 'Bộ bài mẫu hao_han phải đúng 40 lá Chính');
    assert.equal(validateDeck(hhDeck).valid, true, 'Bộ bài mẫu hao_han phải hợp lệ 100%');
  });

  test('Hắc Long #1-3: Trứng Rồng Dạ Trạch (2 hiệu ứng dùng chung 1/lượt), Xích Diệm Long (0 hiến tế khi có Rồng Con) & Hắc Long Điện Ảnh', () => {
    let s1 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['hac_long_da_trach', 'rong_con']);
    s1.turn = 3; putM(s1, 0, 0, 'trung_rong_da_trach', 'egg1');
    s1.players[0].grave.push(createCardInstance('xich_diem_long', 0, 'g_xdl'));
    s1 = passAll(applyAction(s1, getLegalActions(s1, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'egg1')).state);
    assert.equal(s1.pending?.type, 'SELECT_SEARCH'); assert.equal(s1.pending.searchMode, 'deckSummon');
    const pickHL = getLegalActions(s1, 0).find((a) => a.type === 'SELECT_SEARCH' && s1.pending.candidates.some((c) => c.uid === a.cardUid && c.id === 'hac_long_da_trach'));
    s1 = passAll(applyAction(s1, pickHL).state);
    const sumHL = s1.players[0].monsters.find((m) => m?.id === 'hac_long_da_trach');
    assert.ok(sumHL && sumHL.cannotAttackThisTurn, 'Quái gọi từ Trứng Rồng không được tấn công lượt này');
    assert.equal(getLegalActions(s1, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.zone === 'grave' && a.cardUid === 'egg1'), false, 'Chỉ dùng 1 trong 2 hiệu ứng mỗi lượt');
    s1.usedEffectsThisTurn = [];
    const gyAct = getLegalActions(s1, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.zone === 'grave' && a.cardUid === 'egg1');
    assert.ok(gyAct, 'Ở Mộ kích hoạt được Eff 2 Trứng Rồng Dạ Trạch');
    s1 = applyAction(s1, gyAct).state;
    s1 = passAll(applyAction(s1, { type: 'SELECT_TARGET', player: 0, targetUid: 'g_xdl' }).state);
    assert.ok(s1.players[0].hand.some((c) => c.uid === 'egg1') && s1.players[0].deck.some((c) => c.uid === 'g_xdl'));

    let s2 = duel(['xich_diem_long'], ['ky_binh_dai_viet']);
    putM(s2, 0, 0, 'rong_con', 'rc1');
    s2 = passAll(applyAction(s2, { type: 'NORMAL_SUMMON', player: 0, cardUid: s2.players[0].hand[0].uid }).state);
    assert.ok(s2.players[0].monsters.some((m) => m?.id === 'xich_diem_long') && s2.players[0].monsters.some((m) => m?.uid === 'rc1'));

    let s3 = duel(['hac_long_dien_anh', 'hac_long_dien_anh'], ['loi_dinh_dot_kich']);
    s3.turn = 3; putM(s3, 0, 0, 'au_long_lua', 'all1');
    s3.players[0].grave.push(createCardInstance('hac_long_da_trach', 0, 'g_hldt'));
    s3 = applyAction(s3, { type: 'SPECIAL_SUMMON_HAND', player: 0, cardUid: s3.players[0].hand[0].uid }).state;
    s3 = passAll(applyAction(s3, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 'all1' }).state);
    const daMon = s3.players[0].monsters.find((m) => m?.id === 'hac_long_dien_anh');
    assert.ok(daMon && getEffectiveStats(s3, daMon).atk === 2400, 'ATK giữ đúng 2400, không gấp đôi');
    assert.equal(getLegalActions(s3, 0).some((a) => a.type === 'SPECIAL_SUMMON_HAND'), false, 'Hắc Long Điện Ảnh chỉ THĐB 1 lần/lượt');
    putM(s3, 1, 0, 'bach_long_giang', 'be3');
    s3 = applyAction(s3, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s3 = passAll(applyAction(s3, { type: 'DECLARE_ATTACK', player: 0, attackerUid: daMon.uid, targetUid: 'be3' }).state);
    assert.equal(s3.pending?.type, 'CONFIRM_TRIGGER');
    s3 = applyAction(s3, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    assert.equal(s3.pending.validTargetUids.includes(daMon.uid), false, 'Không được tự hồi sinh chính Hắc Long Điện Ảnh');
    s3 = passAll(applyAction(s3, { type: 'SELECT_TARGET', player: 0, targetUid: 'g_hldt' }).state);
    assert.ok(s3.players[0].monsters.some((m) => m?.uid === 'g_hldt'));
  });

  test('Hắc Long #4-8: Thiết Sĩ (cả 2 nhánh hồi sinh & phá P/B), Hắc Thiết Long (gắn tay/sân & tìm bài), Ấu Long Lửa, Hắc Viêm Long & Quỷ Lôi Vương', () => {
    let s = duel(['hac_thiet_long'], ['ky_binh_dai_viet'], ['long_trao', 'hac_long_linh_thi']);
    putM(s, 0, 0, 'thiet_si_hac_long', 'ts1');
    s.players[0].grave.push(createCardInstance('hac_long_da_trach', 0, 'g_hl4'));
    putST(s, 1, 0, 'tap_kich_dem', 'opp_st', false);
    const htlUid = s.players[0].hand[0].uid;
    s = applyAction(s, getLegalActions(s, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === htlUid)).state;
    s = passAll(applyAction(s, { type: 'SELECT_TARGET', player: 0, targetUid: 'ts1' }).state);
    assert.equal(getEffectiveStats(s, s.players[0].monsters[0]).atk, 2400, 'Thiết Sĩ 1800 + 600 = 2400 ATK');
    const tsActs = getLegalActions(s, 0).filter((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'ts1');
    assert.equal(tsActs.length, 2, 'Thiết Sĩ có đủ 2 nhánh hiệu ứng');
    s = applyAction(s, tsActs.find((a) => a.effectIndex === 0)).state;
    s = applyAction(s, { type: 'SELECT_COST_FIELD_GRAVE', player: 0, targetUid: htlUid }).state;
    s = passAll(applyAction(s, { type: 'SELECT_TARGET', player: 0, targetUid: 'g_hl4' }).state);
    assert.ok(s.players[0].monsters.some((m) => m?.uid === 'g_hl4'));
    assert.equal(s.pending?.type, 'CONFIRM_TRIGGER', 'Hắc Thiết Long rời sân vào Mộ phải trigger tìm bài');
    s = passAll(applyAction(s, { type: 'ACCEPT_TRIGGER', player: 0 }).state);
    s = passAll(applyAction(s, getLegalActions(s, 0).find((a) => a.type === 'SELECT_SEARCH')).state);
    assert.ok(s.players[0].hand.some((c) => getCardDef(c.id)?.series === 'hac_long'));
    assert.equal(getLegalActions(s, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'ts1'), false);

    // Hắc Thiết Long gắn từ SÂN lên Thiết Sĩ + Thiết Sĩ nhánh 2 (effectIndex 1): phá 1 Phép/Bẫy địch
    let s4b = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['long_trao']);
    putM(s4b, 0, 0, 'thiet_si_hac_long', 'ts4b'); putM(s4b, 0, 1, 'hac_thiet_long', 'htl_fld');
    putST(s4b, 1, 0, 'tap_kich_dem', 'opp_st4b', false);
    s4b = applyAction(s4b, getLegalActions(s4b, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'htl_fld')).state;
    s4b = passAll(applyAction(s4b, { type: 'SELECT_TARGET', player: 0, targetUid: 'ts4b' }).state);
    assert.equal(getEffectiveStats(s4b, s4b.players[0].monsters[0]).atk, 2400, 'Hắc Thiết Long gắn từ sân vẫn +600 ATK');
    s4b = applyAction(s4b, getLegalActions(s4b, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'ts4b' && a.effectIndex === 1)).state;
    s4b = applyAction(s4b, { type: 'SELECT_COST_FIELD_GRAVE', player: 0, targetUid: 'htl_fld' }).state;
    s4b = passAll(applyAction(s4b, { type: 'SELECT_TARGET', player: 0, targetUid: 'opp_st4b' }).state);
    assert.equal(s4b.players[1].spells.filter(Boolean).length, 0, 'Thiết Sĩ nhánh 2 phá sạch Phép/Bẫy địch');

    let s6 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['hac_long_da_trach']);
    s6.turn = 3; putM(s6, 0, 0, 'au_long_lua', 'all6'); putM(s6, 1, 0, 'quy_loi_vuong', 'qlv6');
    s6 = applyAction(s6, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s6 = passAll(applyAction(s6, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'all6', targetUid: 'qlv6' }).state);
    s6 = passAll(applyAction(s6, { type: 'ACCEPT_TRIGGER', player: 0 }).state);
    s6 = passAll(applyAction(s6, getLegalActions(s6, 0).find((a) => a.type === 'SELECT_SEARCH')).state);
    assert.equal(getEffectiveStats(s6, s6.players[0].monsters.find((m) => m?.id === 'hac_long_da_trach')).atk, 2700, 'Ấu Long Lửa gọi & gắn +300 = 2700 ATK');

    let s7 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    s7.turn = 3; putM(s7, 0, 0, 'hac_viem_long', 'hvl7');
    s7 = applyAction(s7, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s7 = passAll(applyAction(s7, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'hvl7', targetUid: null }).state);
    s7 = applyAction(s7, { type: 'CHANGE_PHASE', player: 0, phase: 'M2' }).state;
    assert.equal(s7.pending?.type, 'CONFIRM_TRIGGER', 'Hắc Viêm Long trigger cuối BP');
    s7 = passAll(applyAction(s7, { type: 'ACCEPT_TRIGGER', player: 0 }).state);
    assert.equal(s7.players[1].lp, 4400, 'Gây thêm 1200 sát thương cuối BP');
    assert.equal(s7.phase, 'M2');
  });
}
