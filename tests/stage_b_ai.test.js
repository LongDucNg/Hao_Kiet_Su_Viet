// Kiểm thử GĐ B: AI chiến thuật chuẩn Yu-Gi-Oh (Lethal đa đòn, Giữ Bẫy, Nhử/Né Bẫy, BO3 Memory, Công bằng 100% & Web Worker)

import { PRESET_DECKS, validateDeck } from '../js/data/decks.js';
import { createCardInstance, maskStateForPlayer } from '../js/engine/state.js';
import { createGame, dispatch, getLegalActions } from '../js/engine/actions.js';
import { chooseAiAction, createDuelAI, buildAIDeckByDifficulty } from '../js/ai/ai.js';
import { createAiWorkerClient } from '../js/ai/ai_client.js';
import { applyAiSideSwap } from '../js/ai/match.js';

function makeBaseState(turn = 3, active = 1, phase = 'M1') {
  const { state } = createGame({ seed: 202607, decks: [PRESET_DECKS.lam_son, PRESET_DECKS.dong_a], startingPlayer: 0 });
  state.turn = turn;
  state.active = active;
  state.phase = phase;
  state.players[0].hand = [];
  state.players[1].hand = [];
  state.players[0].monsters = [null, null, null, null, null];
  state.players[1].monsters = [null, null, null, null, null];
  state.players[0].spells = [null, null, null, null, null];
  state.players[1].spells = [null, null, null, null, null];
  state.players[0].normalSummonUsed = false;
  state.players[1].normalSummonUsed = false;
  state.usedEffectsThisTurn = [];
  return state;
}

function putMon(state, p, slot, id, { faceUp = true, position = 'ATK', summonedTurn = 1, uid } = {}) {
  const c = createCardInstance(id, p, uid || `m_${p}_${slot}_${id}`);
  c.faceUp = faceUp;
  c.position = position;
  c.summonedTurn = summonedTurn;
  c.attacked = false;
  state.players[p].monsters[slot] = c;
  return c;
}

function putST(state, p, slot, id, { faceUp = false, setTurn = 1, uid } = {}) {
  const c = createCardInstance(id, p, uid || `st_${p}_${slot}_${id}`);
  c.faceUp = faceUp;
  c.setTurn = setTurn;
  state.players[p].spells[slot] = c;
  return c;
}

function putHand(state, p, id, uid) {
  const c = createCardInstance(id, p, uid || `h_${p}_${state.players[p].hand.length}_${id}`);
  state.players[p].hand.push(c);
  return c;
}

export function registerStageBAiTests(test, assert) {
  test('GĐ B #1: Tính toán Lethal đa đòn (dọn blocker + đánh trực tiếp) & đốt LP kết liễu', () => {
    // Case 1A: Multi-attacker lethal (1800 giết blocker 1500 -> 300 dmg + 2300 đánh thẳng = 2600 >= 2500 LP)
    const s1 = makeBaseState(4, 1, 'BP');
    s1.players[0].lp = 2500;
    const blocker = putMon(s1, 0, 0, 'le_lai', { faceUp: true, position: 'ATK' }); // 1500 ATK
    const m1 = putMon(s1, 1, 0, 'pham_ngu_lao', { faceUp: true, position: 'ATK' }); // 1800 ATK
    const m2 = putMon(s1, 1, 1, 'le_loi', { faceUp: true, position: 'ATK' }); // 2300 ATK
    const act1 = chooseAiAction(s1, 1, 'challenge');
    assert.equal(act1?.type, 'DECLARE_ATTACK', 'Challenge phải tấn công kết liễu ngay');
    assert.equal(act1.attackerUid, m1.uid, 'Phải dùng quái 1800 dọn blocker trước để chừa 2300 đánh trực tiếp');
    assert.equal(act1.targetUid, blocker.uid, 'Mục tiêu đòn đầu phải là blocker');

    // Sau đòn 1, đòn 2 đánh trực tiếp kết liễu
    let s1b = dispatch(s1, act1).nextState;
    while (s1b.pending && s1b.winner === null) {
      const p = s1b.pending.player;
      const la = getLegalActions(s1b, p);
      s1b = dispatch(s1b, la.find((a) => a.type === 'PASS_CHAIN' || a.type === 'DECLINE_TRIGGER') || la[0]).nextState;
    }
    const act2 = chooseAiAction(s1b, 1, 'challenge');
    assert.equal(act2?.type, 'DECLARE_ATTACK');
    assert.equal(act2.attackerUid, m2.uid);
    assert.equal(act2.targetUid, null, 'Đòn 2 phải đánh trực tiếp kết liễu');

    // Case 1B: Burn lethal ngay trong M1 (địch còn 100 LP, tay có Hỏa Công Phá Trại)
    const s2 = makeBaseState(4, 1, 'M1');
    s2.players[0].lp = 100;
    putST(s2, 0, 0, 'trong_tran', { faceUp: true });
    const burnCard = putHand(s2, 1, 'hoa_cong_pha_trai');
    putHand(s2, 1, 'pham_ngu_lao');
    const actBurn = chooseAiAction(s2, 1, 'challenge');
    assert.equal(actBurn?.type, 'ACTIVATE_EFFECT', 'Phải kích hoạt Hỏa Công Phá Trại kết liễu 100 LP ngay');
    assert.equal(actBurn.cardUid, burnCard.uid);
  });

  test('GĐ B #2: Giữ Bẫy cho mục tiêu đe dọa cao (Challenge/Hard nhịn bẫy; Easy xả sớm)', () => {
    // 2A: Địch tấn công lẻ 1 quái 1200 ATK khi AI còn 8000 LP và úp Phản Kích Thần Tốc
    const sLow = makeBaseState(3, 0, 'BP');
    const weak = putMon(sLow, 0, 0, 'rong_con', { faceUp: true, position: 'ATK' }); // 1200 ATK
    putST(sLow, 1, 0, 'phan_kich_than_toc', { faceUp: false, setTurn: 1 });
    const afterLowAtk = dispatch(sLow, { type: 'DECLARE_ATTACK', player: 0, attackerUid: weak.uid, targetUid: null }).nextState;
    assert.equal(afterLowAtk.pending?.type, 'CHAIN_RESPONSE');
    assert.equal(afterLowAtk.pending?.player, 1);

    const easyAct = chooseAiAction(afterLowAtk, 1, 'easy');
    const chalAct = chooseAiAction(afterLowAtk, 1, 'challenge');
    assert.equal(easyAct?.type, 'ACTIVATE_EFFECT', 'Easy phải xả Phản Kích Thần Tốc sớm vào 1200 ATK');
    assert.equal(chalAct?.type, 'PASS_CHAIN', 'Challenge phải giữ Phản Kích Thần Tốc trước đòn lẻ 1200 ATK ở 8000 LP');

    // 2B: Địch có 2 quái Công tấn công -> Challenge lập tức lật Phản Kích Thần Tốc quét sạch!
    const sMulti = makeBaseState(3, 0, 'BP');
    const a1 = putMon(sMulti, 0, 0, 'pham_ngu_lao', { faceUp: true, position: 'ATK' });
    putMon(sMulti, 0, 1, 'le_loi', { faceUp: true, position: 'ATK' });
    putST(sMulti, 1, 0, 'phan_kich_than_toc', { faceUp: false, setTurn: 1 });
    const afterMulti = dispatch(sMulti, { type: 'DECLARE_ATTACK', player: 0, attackerUid: a1.uid, targetUid: null }).nextState;
    const chalMulti = chooseAiAction(afterMulti, 1, 'challenge');
    assert.equal(chalMulti?.type, 'ACTIVATE_EFFECT', 'Challenge phải kích hoạt Phản Kích Thần Tốc khi địch có ≥2 quái ATK');

    // 2C: Counter Trap (Chặn Đứng Tiến Quân): giữ trước Phép nhẹ (+ATK nhỏ), chặn Hồi Sinh Hào Kiệt
    const sLowSpell = makeBaseState(3, 0, 'M1');
    putMon(sLowSpell, 0, 0, 'rong_con', { faceUp: true, position: 'ATK' });
    const lowSp = putHand(sLowSpell, 0, 'hanh_quan_than_toc');
    putST(sLowSpell, 1, 0, 'chan_dung_tien_quan', { faceUp: false, setTurn: 1 });
    let stLowC = dispatch(sLowSpell, getLegalActions(sLowSpell, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === lowSp.uid)).nextState;
    while (stLowC.pending && stLowC.pending.player === 0) stLowC = dispatch(stLowC, getLegalActions(stLowC, 0)[0]).nextState;
    assert.equal(stLowC.pending?.type, 'CHAIN_RESPONSE');
    assert.equal(chooseAiAction(stLowC, 1, 'challenge')?.type, 'PASS_CHAIN', 'Challenge phải giữ Counter Trap trước Phép buff nhỏ');

    const sHiSpell = makeBaseState(3, 0, 'M1');
    const revive = putHand(sHiSpell, 0, 'hoi_sinh_hao_kiet');
    sHiSpell.players[0].grave.push(createCardInstance('le_loi', 0, 'g_ll'));
    putST(sHiSpell, 1, 0, 'chan_dung_tien_quan', { faceUp: false, setTurn: 1 });
    let stC = dispatch(sHiSpell, getLegalActions(sHiSpell, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === revive.uid)).nextState;
    while (stC.pending && stC.pending.player === 0) stC = dispatch(stC, getLegalActions(stC, 0)[0]).nextState;
    assert.equal(stC.pending?.type, 'CHAIN_RESPONSE');
    assert.equal(stC.pending?.player, 1);
    const counterAct = chooseAiAction(stC, 1, 'challenge');
    assert.equal(counterAct?.type, 'ACTIVATE_EFFECT', 'Challenge phải dùng Counter Trap chặn Hồi Sinh Hào Kiệt');
  });

  test('GĐ B #3: Thăm dò bẫy úp bằng quái nhỏ trước, né Lôi Đình bằng Kế Nghi Binh & rút bài trước khi gọi quái', () => {
    // 3A: Địch có 1 bài úp hàng sau, sân trống -> Challenge đánh bằng quái yếu hơn trước để thăm dò!
    const sBait = makeBaseState(4, 1, 'BP');
    const scout = putMon(sBait, 1, 0, 'nghia_quan_lam_son', { faceUp: true, position: 'ATK' }); // 1800? Wait check ATK
    const boss = putMon(sBait, 1, 1, 'tran_hung_dao', { faceUp: true, position: 'ATK' }); // 2600 ATK
    putST(sBait, 0, 0, 'phan_kich_than_toc', { faceUp: false, setTurn: 1 });
    const baitAct = chooseAiAction(sBait, 1, 'challenge');
    assert.equal(baitAct?.type, 'DECLARE_ATTACK');
    assert.equal(baitAct.attackerUid, scout.uid, 'Challenge phải đưa quái ATK thấp hơn thăm dò trước khi có Bẫy úp địch');
    assert.ok(baitAct.attackerUid !== boss.uid);

    // 3B: Pro sequencing M1: rút bài (Chiêu Hiền Đãi Sĩ) TRƯỚC khi triệu hồi thường
    const sSeq = makeBaseState(3, 1, 'M1');
    const drawSpell = putHand(sSeq, 1, 'chieu_hien_dai_si');
    putHand(sSeq, 1, 'pham_ngu_lao');
    const seqAct = chooseAiAction(sSeq, 1, 'challenge');
    assert.equal(seqAct?.type, 'ACTIVATE_EFFECT', 'Challenge phải kích hoạt Chiêu Hiền Đãi Sĩ trước khi Triệu hồi Thường');
    assert.equal(seqAct.cardUid, drawSpell.uid);

    // 3C: Nối chuỗi Kế Nghi Binh né Lôi Đình Đột Kích nhắm vào quái 1800 ATK (≤ 1900) của mình
    const sDodge = makeBaseState(3, 0, 'M1');
    const spell = putHand(sDodge, 0, 'loi_dinh_dot_kich');
    putHand(sDodge, 0, 'rong_con'); // Lá bỏ trả chi phí Lôi Đình Đột Kích
    const myBoss = putMon(sDodge, 1, 0, 'nghia_quan_lam_son', { faceUp: true, position: 'ATK' }); // 1800 ATK <= 1900
    const book = putST(sDodge, 1, 0, 'ke_nghi_binh', { faceUp: false, setTurn: 1 });
    let stD = dispatch(sDodge, getLegalActions(sDodge, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === spell.uid)).nextState;
    while (stD.pending && stD.pending.player === 0) {
      const la = getLegalActions(stD, 0);
      stD = dispatch(stD, la.find((a) => a.targetUid === myBoss.uid) || la[0]).nextState;
    }
    assert.equal(stD.pending?.type, 'CHAIN_RESPONSE');
    assert.equal(stD.pending?.player, 1);
    const dodgeAct = chooseAiAction(stD, 1, 'challenge');
    assert.equal(dodgeAct?.type, 'ACTIVATE_EFFECT', 'Challenge phải nối chuỗi Kế Nghi Binh bảo vệ Boss');
    assert.equal(dodgeAct.cardUid, book.uid);
  });

  test('GĐ B #4: Công bằng tuyệt đối 100% — đổi bài ẩn/tay/bộ bài đối thủ KHÔNG làm đổi nước đi AI', () => {
    const buildPair = (oppHiddenTrap, oppHiddenHandA, oppHiddenHandB, oppDeckTop) => {
      const s = makeBaseState(4, 1, 'M1');
      putMon(s, 0, 0, 'nghia_quan_lam_son', { faceUp: true, position: 'ATK' });
      putST(s, 0, 0, oppHiddenTrap, { faceUp: false, setTurn: 1, uid: 'opp_hid_st' });
      putHand(s, 0, oppHiddenHandA, 'opp_hid_h0');
      putHand(s, 0, oppHiddenHandB, 'opp_hid_h1');
      s.players[0].deck[0] = createCardInstance(oppDeckTop, 0, 'opp_hid_d0');
      putMon(s, 1, 0, 'pham_ngu_lao', { faceUp: true, position: 'ATK' });
      putHand(s, 1, 'tap_kich_dem');
      putHand(s, 1, 'le_loi');
      putHand(s, 1, 'phan_kich_than_toc');
      return s;
    };

    const sA = buildPair('phan_kich_than_toc', 'hoi_sinh_hao_kiet', 'tran_hung_dao', 'binh_ngo_dai_cao');
    const sB = buildPair('xuc_xac_may_man', 'rong_con', 'tho_ren_duc_kiem', 'trinh_sat_bien_ai');
    assert.deepEqual(maskStateForPlayer(sA, 1), maskStateForPlayer(sB, 1), 'Trạng thái đã che phải giống hệt nhau');

    for (const tier of ['easy', 'medium', 'hard', 'challenge']) {
      const a1 = chooseAiAction(sA, 1, tier);
      const a2 = chooseAiAction(sB, 1, tier);
      assert.deepEqual(a1, a2, `AI tầng ${tier} bị rò rỉ thông tin ẩn khi quyết định khác nhau!`);
    }
  });

  test('GĐ B #5: Bộ nhớ BO3 (CARD_ACTIVATED / CHAIN_LINK_NEGATED), Side-deck thích ứng & Web Worker Client', async () => {
    const ai = createDuelAI('challenge');
    const s = makeBaseState(3, 1, 'M1');
    putMon(s, 0, 0, 'le_loi', { faceUp: true, position: 'ATK' });
    putMon(s, 0, 1, 'nguyen_trai', { faceUp: true, position: 'ATK' });
    ai.observe(maskStateForPlayer(s, 1), 1, [
      { type: 'CARD_ACTIVATED', player: 0, cardId: 'hoi_sinh_hao_kiet', cardUid: 'ev_1' },
      { type: 'CHAIN_LINK_NEGATED', player: 0, cardId: 'hoi_sinh_hao_kiet' },
      { type: 'CARD_SET', player: 0, zone: 'spells' },
      { type: 'CARD_SET', player: 0, zone: 'spells' }
    ]);
    const mem = ai.getMemory();
    assert.ok(mem.negatedIds.includes('hoi_sinh_hao_kiet'), 'Phải ghi nhớ lá bị negate qua CHAIN_LINK_NEGATED');
    assert.equal(mem.inferredOppArchetype, 'lam_son', 'Phải nhận diện đúng archetype lam_son từ bài công khai');
    assert.equal(mem.oppSignals.graveRevives, 1);

    const deck = buildAIDeckByDifficulty('challenge', 777);
    const swapped = applyAiSideSwap(deck, 'challenge', ai.getOppSignals());
    assert.equal(validateDeck(swapped).valid, true, 'Deck sau khi AI đổi Side Deck BO3 phải hợp lệ 100%');

    // Web Worker Client: chạy tốt ở chế độ fallback Node, hủy an toàn và trả về nước đi hợp lệ
    const client = createAiWorkerClient();
    const sW = makeBaseState(4, 1, 'M1');
    putHand(sW, 1, 'pham_ngu_lao');
    const picked = await client.chooseActionAsync(ai, sW, 1, { timeoutMs: 1500 });
    assert.ok(picked && picked.type === 'NORMAL_SUMMON', 'Worker Client phải trả về nước đi hợp lệ');
    client.cancel();
    client.dispose();
  });
}
