// Kiểm thử 20 lá mới nhánh Hắc Long Dạ Trạch (Phần 2: Phép #9–#13, Bẫy #14–#17, Dung hợp #18–#20, 2vs2 & AI)

import { PRESET_DECKS, STARTER_DECK } from '../js/data/decks.js';
import { createCardInstance } from '../js/engine/state.js';
import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { createTagGame } from '../js/engine/tag_state.js';
import { dispatchTag, getTagLegalActions } from '../js/engine/tag_actions.js';
import { chooseAiAction } from '../js/ai/ai.js';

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

export function registerHacLong20BTests(test, assert) {
  test('Hắc Long #9-17: 5 Phép (Linh Thị, Long Vương, Hồng Ngọc, Nhất Đổi Nhất, Long Trảo) & 4 Bẫy (Long Hồn, Trở Lại, Xích Long Tỏa, Phong Ấn)', () => {
    let s9 = duel(['hac_long_linh_thi'], ['ky_binh_dai_viet'], ['hac_long_da_trach', 'long_hon_troi_day', 'hac_long_linh_thi']);
    s9 = passAll(applyAction(s9, getLegalActions(s9, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state);
    assert.equal(s9.pending?.searchMode, 'sendToGrave');
    s9 = applyAction(s9, getLegalActions(s9, 0).find((a) => a.type === 'SELECT_SEARCH')).state;
    assert.equal(s9.pending?.searchMode, 'hand');
    assert.equal(s9.pending.candidates.some((c) => c.id === 'hac_long_linh_thi'), false);
    s9 = passAll(applyAction(s9, getLegalActions(s9, 0).find((a) => a.type === 'SELECT_SEARCH')).state);
    assert.ok(s9.players[0].grave.some((g) => g.id === 'hac_long_da_trach') && s9.players[0].hand.some((c) => c.id === 'long_hon_troi_day'));

    let s10 = duel(['long_vuong_hoi_trieu'], ['loi_dinh_dot_kich']);
    s10.turn = 3; s10.players[0].grave.push(createCardInstance('hac_long_da_trach', 0, 'g_lv7'));
    s10 = applyAction(s10, getLegalActions(s10, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    s10 = passAll(applyAction(s10, { type: 'SELECT_TARGET', player: 0, targetUid: 'g_lv7' }).state);
    assert.ok(s10.players[0].monsters.some((m) => m?.uid === 'g_lv7'));
    putM(s10, 1, 0, 'bach_long_giang', 'be10');
    s10 = applyAction(s10, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s10 = passAll(applyAction(s10, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'g_lv7', targetUid: 'be10' }).state);
    assert.ok(s10.players[0].monsters.some((m) => m?.uid === 'g_lv7') && s10.players[0].banished.some((b) => b.id === 'long_vuong_hoi_trieu'));

    let s11 = duel(['hong_ngoc_phu', 'hac_long_da_trach', 'mot_doi_mot', 'quy_loi_vuong'], ['ky_binh_dai_viet'], ['trung_rong_da_trach', 'rong_con', 'ky_binh_dai_viet']);
    const hnpUid = s11.players[0].hand.find((c) => c.id === 'hong_ngoc_phu').uid;
    s11 = applyAction(s11, getLegalActions(s11, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === hnpUid)).state;
    const hnpDiscs = getLegalActions(s11, 0).filter((a) => a.type === 'SELECT_COST_DISCARD');
    assert.equal(hnpDiscs.length, 1, 'Hồng Ngọc Phù chỉ cho bỏ quái [HL] cấp 7');
    s11 = passAll(applyAction(s11, hnpDiscs[0]).state);
    assert.equal(s11.players[0].hand.length, 4);
    const mdmUid = s11.players[0].hand.find((c) => c.id === 'mot_doi_mot').uid;
    s11 = applyAction(s11, getLegalActions(s11, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === mdmUid)).state;
    s11 = passAll(applyAction(s11, { type: 'SELECT_COST_DISCARD', player: 0, cardUid: s11.players[0].hand.find((c) => c.id === 'quy_loi_vuong').uid }).state);
    s11 = passAll(applyAction(s11, getLegalActions(s11, 0).find((a) => a.type === 'SELECT_SEARCH')).state);
    assert.ok(s11.players[0].monsters.some((m) => m?.id === 'trung_rong_da_trach'));

    let s13 = duel(['long_trao'], ['ky_binh_dai_viet']);
    putM(s13, 0, 0, 'hac_long_da_trach', 'hl13');
    s13 = applyAction(s13, getLegalActions(s13, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    s13 = passAll(applyAction(s13, { type: 'SELECT_TARGET', player: 0, targetUid: 'hl13' }).state);
    assert.equal(getEffectiveStats(s13, s13.players[0].monsters[0]).atk, 3000);
    putST(s13, 1, 0, 'phan_kich_than_toc', 'mf13', false); s13.turn = 3;
    s13 = applyAction(s13, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s13 = applyAction(s13, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'hl13', targetUid: null }).state;
    s13 = passAll(applyAction(s13, getLegalActions(s13, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'mf13')).state);
    assert.ok(s13.players[0].monsters.some((m) => m?.uid === 'hl13'), 'Long Trảo bảo vệ khỏi hiệu ứng phá địch');

    let s17 = duel(['phong_an_than_luc'], ['ky_binh_dai_viet']);
    putM(s17, 1, 0, 'chua_te_long_toc', 'lod17');
    const patlAct = getLegalActions(s17, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.zone === 'hand');
    assert.ok(patlAct, 'Phong Ấn Thần Lực dùng được từ tay khi sân trống');
    s17 = applyAction(s17, patlAct).state;
    s17 = passAll(applyAction(s17, { type: 'SELECT_TARGET', player: 0, targetUid: 'lod17' }).state);
    assert.equal(s17.players[1].monsters[0].effectsNegatedUntilEndOfTurn, true);

    let s16 = duel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    s16.turn = 3; putM(s16, 0, 0, 'hac_long_da_trach', 'hl16');
    s16.players[0].grave.push(createCardInstance('quy_loi_vuong', 0, 'g_norm16'), createCardInstance('xich_diem_long', 0, 'g_hl16'));
    putST(s16, 0, 0, 'long_hon_troi_day', 'lhtd16', false);
    putST(s16, 0, 1, 'hac_long_tro_lai', 'hltl16', false);
    putST(s16, 0, 2, 'xich_long_toa', 'xlt16', false);
    putM(s16, 1, 0, 'ky_binh_dai_viet', 'e16a'); putM(s16, 1, 1, 'ky_binh_dai_viet', 'e16b');
    s16 = applyAction(s16, getLegalActions(s16, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'lhtd16')).state;
    s16 = passAll(applyAction(s16, { type: 'SELECT_TARGET', player: 0, targetUid: 'g_hl16' }).state);
    assert.ok(s16.players[0].monsters.some((m) => m?.uid === 'g_hl16'));
    s16 = applyAction(s16, getLegalActions(s16, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'hltl16')).state;
    s16 = passAll(applyAction(s16, { type: 'SELECT_TARGET', player: 0, targetUid: 'g_norm16' }).state);
    assert.ok(s16.players[0].monsters.some((m) => m?.uid === 'g_norm16') && s16.players[0].spells.some((sp) => sp?.uid === 'hltl16'));
    s16 = applyAction(s16, getLegalActions(s16, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'xlt16')).state;
    s16 = passAll(applyAction(s16, { type: 'SELECT_TARGET', player: 0, targetUid: 'hl16' }).state);
    assert.ok(s16.players[0].spells.some((sp) => sp?.uid === 'xlt16' && sp.equipTargetUid === 'hl16'));
    s16 = applyAction(s16, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s16 = passAll(applyAction(s16, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'hl16', targetUid: 'e16a' }).state);
    const atk2 = getLegalActions(s16, 0).find((a) => a.type === 'DECLARE_ATTACK' && a.attackerUid === 'hl16' && a.targetUid === 'e16b');
    assert.ok(atk2, 'Xích Long Tỏa cho đánh quái lần thứ 2');
    s16 = passAll(applyAction(s16, atk2).state);
    assert.equal(s16.players[1].monsters.filter(Boolean).length, 0);
  });

  test('Hắc Long #18-20: 3 Dung Hợp qua dung_hop_hao_khi (Sao Băng đốt + hồi sinh Thường, Kiếm Khách vô hiệu target, Quỷ Long khóa BP)', () => {
    let s18 = duel(['dung_hop_hao_khi', 'hac_viem_long', 'xich_diem_long'], ['ky_binh_dai_viet'], ['hac_long_da_trach'], [], ['hac_long_sao_bang']);
    s18 = passAll(applyAction(s18, getLegalActions(s18, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state);
    s18 = applyAction(s18, getLegalActions(s18, 0).find((a) => a.type === 'SELECT_FUSION_MONSTER')).state;
    s18 = applyAction(s18, getLegalActions(s18, 0).find((a) => a.type === 'SELECT_FUSION_MATERIAL')).state;
    s18 = applyAction(s18, getLegalActions(s18, 0).find((a) => a.type === 'SELECT_FUSION_MATERIAL')).state;
    s18 = passAll(applyAction(s18, { type: 'ACCEPT_TRIGGER', player: 0 }).state);
    const sendHL = getLegalActions(s18, 0).find((a) => a.type === 'SELECT_SEARCH' && s18.pending.candidates.some((c) => c.uid === a.cardUid && c.id === 'hac_long_da_trach'));
    s18 = passAll(applyAction(s18, sendHL).state);
    assert.equal(s18.players[1].lp, 6800, 'Sao Băng đốt đúng trần tối đa 1200');
    const sbMon = s18.players[0].monsters.find((m) => m?.id === 'hac_long_sao_bang');
    putM(s18, 1, 0, 'tam_dau_bach_long', 'beud18'); s18.turn = 3;
    s18 = applyAction(s18, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s18 = passAll(applyAction(s18, { type: 'DECLARE_ATTACK', player: 0, attackerUid: sbMon.uid, targetUid: 'beud18' }).state);
    s18 = applyAction(s18, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    s18 = passAll(applyAction(s18, getLegalActions(s18, 0).find((a) => a.type === 'SELECT_TARGET')).state);
    assert.ok(s18.players[0].monsters.some((m) => m?.id === 'hac_long_da_trach'), 'Sao Băng rời sân vào Mộ hồi sinh Quái Thường');

    let s19 = duel(['dung_hop_hao_khi', 'hac_long_da_trach', 'thiet_si_hac_long'], ['tap_kich_dem'], [], [], ['hac_long_kiem_khach']);
    s19 = passAll(applyAction(s19, getLegalActions(s19, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state);
    s19 = applyAction(s19, getLegalActions(s19, 0).find((a) => a.type === 'SELECT_FUSION_MONSTER')).state;
    s19 = applyAction(s19, getLegalActions(s19, 0).find((a) => a.type === 'SELECT_FUSION_MATERIAL')).state;
    s19 = passAll(applyAction(s19, getLegalActions(s19, 0).find((a) => a.type === 'SELECT_FUSION_MATERIAL')).state);
    const kkMon = s19.players[0].monsters.find((m) => m?.id === 'hac_long_kiem_khach');
    const eq19 = Object.assign(createCardInstance('long_trao', 0, 'eq19'), { faceUp: true, equipTargetUid: kkMon.uid });
    s19.players[0].spells[0] = eq19; kkMon.equips.push('eq19');
    putST(s19, 0, 1, 'rung_lam_son', 'rls19', true);
    s19 = applyAction(s19, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    s19 = applyAction(s19, getLegalActions(s19, 1).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    s19 = applyAction(s19, { type: 'SELECT_TARGET', player: 1, targetUid: 'rls19' }).state;
    s19 = applyAction(s19, getLegalActions(s19, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === kkMon.uid)).state;
    s19 = passAll(applyAction(s19, { type: 'SELECT_COST_FIELD_GRAVE', player: 0, targetUid: 'eq19' }).state);
    assert.ok(s19.players[0].spells[1]?.uid === 'rls19', 'Kiếm Khách vô hiệu Tập Kích Đêm nhắm vào lá mình');

    let s20 = duel(['dung_hop_hao_khi', 'quy_loi_vuong', 'hac_long_da_trach'], ['coc_tia_cau_mua'], [], [], ['quy_long_hac_cot']);
    s20.turn = 3; putST(s20, 1, 0, 'phan_kich_than_toc', 'mf20', false);
    s20 = passAll(applyAction(s20, getLegalActions(s20, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state);
    s20 = applyAction(s20, getLegalActions(s20, 0).find((a) => a.type === 'SELECT_FUSION_MONSTER')).state;
    s20 = applyAction(s20, getLegalActions(s20, 0).find((a) => a.type === 'SELECT_FUSION_MATERIAL')).state;
    s20 = passAll(applyAction(s20, getLegalActions(s20, 0).find((a) => a.type === 'SELECT_FUSION_MATERIAL')).state);
    const qlMon = s20.players[0].monsters.find((m) => m?.id === 'quy_long_hac_cot');
    s20 = applyAction(s20, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
    s20 = applyAction(s20, { type: 'DECLARE_ATTACK', player: 0, attackerUid: qlMon.uid, targetUid: null }).state;
    assert.equal(s20.pending, null, 'Quỷ Long Hắc Cốt khóa hoàn toàn kích hoạt của địch đến hết Damage Step');
    assert.equal(s20.players[1].lp, 4800);
  });

  test('Hắc Long 2vs2 + AI: Hoạt động chuẩn trong Tag Duel 2vs2 & AI đánh trọn vẹn bộ hao_han mới (0 lỗi)', () => {
    let t = createTagGame({
      seed: 2027, skipShuffle: true, initialHandSize: 3,
      decks: [
        { main: ['dung_hop_hao_khi', 'hac_long_da_trach', 'xich_diem_long', 'hac_viem_long', ...pad12()], extra: ['hac_long_sao_bang'] },
        { main: ['phong_an_than_luc', ...pad12()], extra: [] },
        { main: pad12(), extra: [] }, { main: pad12(), extra: [] }
      ]
    }).state;
    t = dispatchTag(t, getTagLegalActions(t, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).nextState;
    while (t.pending?.type === 'CHAIN_RESPONSE') t = dispatchTag(t, { type: 'PASS_CHAIN', player: t.pending.respondingTeam }).nextState;
    t = dispatchTag(t, getTagLegalActions(t, 0).find((a) => a.type === 'SELECT_FUSION_MONSTER')).nextState;
    t = dispatchTag(t, getTagLegalActions(t, 0).find((a) => a.type === 'SELECT_FUSION_MATERIAL')).nextState;
    t = dispatchTag(t, getTagLegalActions(t, 0).find((a) => a.type === 'SELECT_FUSION_MATERIAL')).nextState;
    assert.ok(t.teams[0].monsters.some((m) => m?.id === 'hac_long_sao_bang'));
    t = dispatchTag(t, { type: 'ACCEPT_TRIGGER', player: 0 }).nextState;
    while (t.pending?.type === 'CHAIN_RESPONSE') t = dispatchTag(t, { type: 'PASS_CHAIN', player: t.pending.respondingTeam }).nextState;
    t = dispatchTag(t, getTagLegalActions(t, 0).find((a) => a.type === 'SELECT_SEARCH')).nextState;
    if (t.pending?.type === 'SELECT_OPPONENT') t = dispatchTag(t, { type: 'SELECT_OPPONENT', player: 0, targetPlayer: 1 }).nextState;
    assert.equal(t.players[1].lp, 6800, '2vs2 Sao Băng đốt 1200 LP chính xác');

    let aiSt = createGame({ seed: 4242, decks: [PRESET_DECKS.hao_han, STARTER_DECK], startingPlayer: 0 }).state;
    let steps = 0;
    while (aiSt.winner === null && steps < 120) {
      const actor = aiSt.pending?.player ?? aiSt.active;
      const act = chooseAiAction(aiSt, actor, 'hard');
      assert.ok(act, `AI step ${steps} hợp lệ`);
      aiSt = applyAction(aiSt, act).state;
      steps += 1;
    }
    assert.ok(steps >= 10, `Trận AI hao_han mới tiến triển mượt (${steps} bước)`);
  });
}
