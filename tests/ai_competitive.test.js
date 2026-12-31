// Kiểm thử AI nâng cao (Phase 3 → Phase 12): Reaction Timing, Attack Order, Anti-Overextension, Resource Sequencing, Lethal, Belief, Fairness & Tag 2vs2 AI

import { PRESET_DECKS } from '../js/data/decks.js';
import { createCardInstance, maskStateForPlayer } from '../js/engine/state.js';
import { createGame, dispatch, getLegalActions } from '../js/engine/actions.js';
import { createTagGame, maskTagStateForPlayer } from '../js/engine/tag_state.js';
import { dispatchTag } from '../js/engine/tag_actions.js';
import { chooseAiAction, createDuelAI } from '../js/ai/ai.js';
import { buildBeliefSimState } from '../js/ai/belief.js';
import { computeBeliefWeights } from '../js/ai/memory.js';
import { chooseTagAiAction } from '../js/ai/tag_ai.js';

function makeState(turn = 4, active = 1, phase = 'M1') {
  const { state } = createGame({ seed: 202699, decks: [PRESET_DECKS.lam_son, PRESET_DECKS.dong_a], startingPlayer: 0 });
  state.turn = turn; state.active = active; state.phase = phase;
  for (let p = 0; p < 2; p++) {
    state.players[p].hand = []; state.players[p].grave = []; state.players[p].banished = [];
    state.players[p].monsters = [null, null, null, null, null];
    state.players[p].spells = [null, null, null, null, null];
    state.players[p].field = null; state.players[p].normalSummonUsed = false;
  }
  state.usedEffectsThisTurn = [];
  return state;
}
const putM = (s, p, slot, id, o = {}) => { const c = createCardInstance(id, p, o.uid || `m_${p}_${slot}_${id}`); c.faceUp = o.faceUp ?? true; c.position = o.position || 'ATK'; c.summonTurn = 1; c.attacked = false; s.players[p].monsters[slot] = c; return c; };
const putST = (s, p, slot, id, o = {}) => { const c = createCardInstance(id, p, o.uid || `st_${p}_${slot}_${id}`); c.faceUp = o.faceUp ?? false; c.setTurn = o.setTurn ?? 1; s.players[p].spells[slot] = c; return c; };
const putH = (s, p, id, uid) => { const c = createCardInstance(id, p, uid || `h_${p}_${s.players[p].hand.length}_${id}`); s.players[p].hand.push(c); return c; };

export function registerAiCompetitiveTests(test, assert) {
  test('AI Phase 3 (Reaction Timing): chặn đòn kết liễu bất chấp LP cost, giữ bẫy trước đe dọa lớn hơn & Úp Đàn Trâu Cờ Lau chờ lượt địch', () => {
    // 1) LP = 1200, địch đánh 1200 ATK direct -> PHẢI trả 800 LP kích hoạt Lưu Đày Ngoại Xâm để sống sót!
    const sCrit = makeState(4, 0, 'BP'); sCrit.players[1].lp = 1200;
    const wAtk = putM(sCrit, 0, 0, 'rong_con', { uid: 'o_w' });
    putST(sCrit, 1, 0, 'luu_day_ngoai_xam', { uid: 't_ld' });
    const afterCrit = dispatch(sCrit, { type: 'DECLARE_ATTACK', player: 0, attackerUid: wAtk.uid, targetUid: null }).nextState;
    const actCrit = chooseAiAction(afterCrit, 1, 'challenge');
    assert.equal(actCrit?.type, 'ACTIVATE_EFFECT', 'Phải lật Lưu Đày Ngoại Xâm chặn đòn kết liễu ở 1200 LP');
    assert.equal(actCrit.cardUid, 't_ld');

    // 2) LP = 1800, địch Hồi Sinh Lê Lợi 2300 ATK -> PHẢI trả 1500 LP kích hoạt Chặn Đứng Tiến Quân!
    const sCtr = makeState(4, 0, 'M1'); sCtr.players[1].lp = 1800;
    sCtr.players[0].grave.push(createCardInstance('le_loi', 0, 'g_ll'));
    const rev = putH(sCtr, 0, 'hoi_sinh_hao_kiet', 'sp_rev');
    putST(sCtr, 1, 0, 'chan_dung_tien_quan', { uid: 'ct_1' });
    let sCtr2 = dispatch(sCtr, getLegalActions(sCtr, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === rev.uid)).nextState;
    while (sCtr2.pending && sCtr2.pending.player === 0) sCtr2 = dispatch(sCtr2, getLegalActions(sCtr2, 0)[0]).nextState;
    assert.equal(chooseAiAction(sCtr2, 1, 'challenge')?.cardUid, 'ct_1', 'Phải dùng Counter Trap ngăn Hồi Sinh kết liễu');

    // 3) Giữ Lưu Đày trước đòn 1200 ATK khi địch còn quái 2300 ATK chưa đánh ở 8000 LP
    const sHold = makeState(4, 0, 'BP');
    const w2 = putM(sHold, 0, 0, 'rong_con', { uid: 'o_w2' });
    putM(sHold, 0, 1, 'le_loi', { uid: 'o_big' });
    putST(sHold, 1, 0, 'luu_day_ngoai_xam', { uid: 't_ld2' });
    const afterHold = dispatch(sHold, { type: 'DECLARE_ATTACK', player: 0, attackerUid: w2.uid, targetUid: null }).nextState;
    assert.equal(chooseAiAction(afterHold, 1, 'challenge')?.type, 'PASS_CHAIN', 'Phải giữ bẫy đơn mục tiêu cho quái 2300 ATK');

    // 4) Đàn Trâu Cờ Lau trên M1 của mình -> Úp xuống thay vì tự khóa Triệu hồi; chỉ lật khi địch tấn công!
    const sSg = makeState(3, 1, 'M1');
    putH(sSg, 1, 'dan_trau_co_lau', 'h_sg');
    assert.equal(chooseAiAction(sSg, 1, 'challenge')?.type, 'SET_SPELL_TRAP', 'Phải Úp Đàn Trâu Cờ Lau trên M1');
  });

  test('AI Phase 4–7 (Attack Order, Anti-Overextension, Resource Conservation & Shield-Break Lethal)', () => {
    // 1) Phá khiên battleDestroyImmuneOpt bằng 1800 rồi để Hỏa Thần Tướng (1700 + 300 burn) kết liễu 2150 LP
    const sBurn = makeState(4, 1, 'BP'); sBurn.players[0].lp = 2150;
    const tho = putM(sBurn, 0, 0, 'tho_than_tuong', { uid: 'o_tho' });
    putM(sBurn, 1, 0, 'hoa_than_tuong', { uid: 'm_hoa' });
    const m18 = putM(sBurn, 1, 1, 'pham_ngu_lao', { uid: 'm_18' });
    const aOrd = chooseAiAction(sBurn, 1, 'challenge');
    assert.equal(aOrd?.attackerUid, m18.uid, 'Phải dùng quái 1800 phá khiên trước để Hỏa Thần Tướng hưởng 300 burn kết liễu');
    assert.equal(aOrd?.targetUid, tho.uid);

    // 2) Anti-overextension: 2 quái mạnh vs sân trống + 2 bẫy úp (8000 LP) -> KHÔNG gọi quái thứ 3 ở M1; nhưng NẾU lethal hoặc có trapLock -> VẪN gọi!
    const sOver = makeState(4, 1, 'M1');
    putST(sOver, 0, 0, 'phan_kich_than_toc', { uid: 'o_s0' });
    putST(sOver, 0, 1, 'luu_day_ngoai_xam', { uid: 'o_s1' });
    putM(sOver, 1, 0, 'le_loi', { uid: 'm1' });
    putM(sOver, 1, 1, 'pham_ngu_lao', { uid: 'm2' });
    putH(sOver, 1, 'nghia_quan_lam_son', 'h3');
    assert.ok(chooseAiAction(sOver, 1, 'challenge')?.type !== 'NORMAL_SUMMON', 'Không được overextend gọi quái Công thứ 3 vào 2 bẫy úp');

    const sLeth = makeState(4, 1, 'M1'); sLeth.players[0].lp = 5500;
    putM(sLeth, 1, 0, 'le_loi', { uid: 'm1' }); putM(sLeth, 1, 1, 'pham_ngu_lao', { uid: 'm2' }); putH(sLeth, 1, 'nghia_quan_lam_son', 'h3');
    assert.equal(chooseAiAction(sLeth, 1, 'challenge')?.type, 'NORMAL_SUMMON', 'Đủ lethal thì phải gọi quái thứ 3 kết liễu');

    // 3) Không lãng phí Hồi Sinh Hào Kiệt lên quái 1200 ATK khi đã áp đảo sân trống (chưa lethal)
    const sRes = makeState(4, 1, 'M1');
    putM(sRes, 1, 0, 'le_loi', { uid: 'm1' });
    sRes.players[1].grave.push(createCardInstance('rong_con', 1, 'g_wk'));
    putH(sRes, 1, 'hoi_sinh_hao_kiet', 'h_rb');
    assert.ok(chooseAiAction(sRes, 1, 'challenge')?.cardUid !== 'h_rb', 'Phải giữ Hồi Sinh Hào Kiệt thay vì hồi sinh quái 1200 ATK');
  });

  test('AI Phase 8–9 (Opponent Modeling, Belief Copy Limits & Strict Fairness Audit)', () => {
    const ai = createDuelAI('challenge');
    const s = makeState(5, 1, 'BP');
    putST(s, 0, 0, 'chan_dung_tien_quan', { uid: 'o_s0', setTurn: 1 });
    for (let k = 0; k < 3; k++) s.players[0].grave.push(createCardInstance('phan_kich_than_toc', 0, `g_mf_${k}`));
    const masked = maskStateForPlayer(s, 1);
    ai.observe(masked, 1, [{ type: 'BATTLE_RESOLVED', player: 1, direct: true, damage: 2300 }]);
    assert.ok(ai.getMemory().oppPassedBattleTraps >= 1, 'Phải ghi nhận bằng chứng địch cho qua đòn tấn công lớn dù có bẫy úp');
    const weights = computeBeliefWeights(masked, 1, ai.getMemory(), 3);
    assert.equal(weights[2], 0, 'Khi 3 bản Phản Kích Thần Tốc đã lộ trong Mộ, xác suất AOE phải bằng 0');
    const w2 = buildBeliefSimState(masked, 1, ai.getMemory(), 2);
    assert.equal(w2.players[0].spells.some((x) => x?.id === 'phan_kich_than_toc'), false, 'Determinization không được vượt giới hạn bản sao');
  });

  test('AI Phase 11 (Tag Duel 2vs2): giữ Phản Kích Thần Tốc trước đòn lẻ, chọn ghế kết liễu & công bằng tuyệt đối 100%', () => {
    // 1) Giữ Phản Kích Thần Tốc trước đòn lẻ 1200 ATK ở 8000 LP
    const ts = createTagGame({ seed: 992, decks: [PRESET_DECKS.lam_son, PRESET_DECKS.dong_a, PRESET_DECKS.tay_son, PRESET_DECKS.co_loa], startingPlayer: 1 }).state;
    ts.turn = 5; ts.active = 1; ts.phase = 'BP'; ts.pending = null;
    ts.teams[0].monsters = [null, null, null, null, null, null]; ts.teams[1].monsters = [null, null, null, null, null, null];
    ts.teams[0].spells = [null, null, null, null, null, null]; ts.teams[1].spells = [null, null, null, null, null, null];
    const o1 = createCardInstance('rong_con', 1, 'to_1'); o1.controller = 1; o1.faceUp = true; o1.position = 'ATK'; o1.summonTurn = 1;
    const tr = createCardInstance('phan_kich_than_toc', 0, 'tt_0'); tr.controller = 0; tr.faceUp = false; tr.setTurn = 1;
    ts.teams[1].monsters[0] = o1; ts.teams[0].spells[0] = tr;
    const sAtk = dispatchTag(ts, { type: 'DECLARE_ATTACK', player: 1, attackerUid: o1.uid, targetUid: null, targetPlayer: 0 }).nextState;
    assert.equal(chooseTagAiAction(sAtk, 0, 'challenge')?.type, 'PASS_CHAIN', '2vs2 Challenge phải giữ Phản Kích Thần Tốc trước đòn lẻ 1200 ATK');

    // 2) Fairness Audit 2vs2: thay đổi bài úp/tay của đội địch KHÔNG làm đổi nước đi Tag AI
    const makePair = (oppTrapId, oppHandId) => {
      const g = createTagGame({ seed: 993, decks: [PRESET_DECKS.lam_son, PRESET_DECKS.dong_a, PRESET_DECKS.tay_son, PRESET_DECKS.co_loa], startingPlayer: 0 }).state;
      g.turn = 4; g.active = 0; g.phase = 'M1'; g.pending = null;
      g.teams[1].spells[0] = Object.assign(createCardInstance(oppTrapId, 1, 'hid_st'), { controller: 1, faceUp: false, setTurn: 1 });
      g.players[1].hand = [createCardInstance(oppHandId, 1, 'hid_h')];
      return g;
    };
    const gA = makePair('phan_kich_than_toc', 'tran_hung_dao');
    const gB = makePair('xuc_xac_may_man', 'rong_con');
    assert.deepEqual(maskTagStateForPlayer(gA, 0), maskTagStateForPlayer(gB, 0));
    for (const tier of ['easy', 'medium', 'hard', 'challenge']) {
      assert.deepEqual(chooseTagAiAction(gA, 0, tier), chooseTagAiAction(gB, 0, tier), `Tag AI tầng ${tier} phải công bằng tuyệt đối`);
    }
  });
}
