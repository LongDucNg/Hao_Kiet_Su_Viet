// Kiểm thử: (1) Đồng hồ 1 ô duy nhất & luật hết giờ Yu-Gi-Oh, (2) 2 lá Xúc Xắc May Mắn cộng dồn ATK/DEF,
// (3) Đàn Trâu Cờ Lau chuẩn y hệt Scapegoat + hoạt ảnh triệu hồi đồng loạt mượt mà

import { STARTER_DECK } from '../js/data/decks.js';
import { createGame, dispatch, getLegalActions } from '../js/engine/actions.js';
import { cloneState, createCardInstance } from '../js/engine/state.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { createTagGame } from '../js/engine/tag_state.js';
import { dispatchTag, getTagLegalActions } from '../js/engine/tag_actions.js';
import { getTagEffectiveStats } from '../js/engine/tag_effects.js';
import {
  COMBO_BONUS_SEC, DEFAULT_MATCH_SEC, DEFAULT_TURN_SEC, MAX_TURN_SEC,
  applyTurnTimeoutRule, createTurnClock, extendComboTimer, pickAutoTimeoutAction, tickTurnClock
} from '../js/engine/clock.js';
import { renderSeatHudCard } from '../js/ui/tag_slots.js';
import { classifyAnimationSteps } from '../js/ui/animationQueue.js';

function passAll1v1(st) {
  let cur = st;
  for (let i = 0; i < 8 && cur.pending && (cur.pending.type === 'CHAIN_RESPONSE' || cur.pending.type === 'CONFIRM_TRIGGER'); i++) {
    const acts = getLegalActions(cur, cur.pending.player);
    const pass = acts.find((a) => a.type === 'PASS_CHAIN' || a.type === 'DECLINE_TRIGGER');
    if (!pass) break;
    cur = dispatch(cur, pass).nextState;
  }
  return cur;
}

export function registerClockDiceScapegoatTests(test, assert) {
  test('Đồng hồ 1 ô chuẩn Yu-Gi-Oh: 3:00/lượt + nới combo tối đa 5:00, cảnh cáo 1/2 -> xử thua 2/2 & hết trận 50:00 xét LP', () => {
    let clk = createTurnClock();
    assert.equal(clk.turnLimitSec, DEFAULT_TURN_SEC);
    assert.equal(clk.maxTurnSec, MAX_TURN_SEC);
    assert.equal(clk.matchRemainingSec, DEFAULT_MATCH_SEC);
    assert.equal(clk.players[0].reserveRemainingSec, 0, 'Mặc định không còn quỹ R riêng biệt');

    // Combo nới thêm +15s mỗi thao tác, tối đa 5:00 (300s)
    clk = tickTurnClock(clk, 0, 50).clock; // còn 130s
    clk = extendComboTimer(clk, 0, 'ACTIVATE_EFFECT');
    assert.equal(clk.players[0].turnRemainingSec, 130 + COMBO_BONUS_SEC, 'Combo phải nới thêm +15s');
    for (let i = 0; i < 20; i++) clk = extendComboTimer(clk, 0, 'NORMAL_SUMMON');
    assert.equal(clk.players[0].turnRemainingSec, MAX_TURN_SEC, 'Nới combo không vượt trần 5:00 (300s)');

    // Hết giờ lượt lần 1 -> Cảnh cáo câu giờ (1/2) + tự kết thúc lượt, KHÔNG xử thua cứng ngay lập tức
    const t1 = tickTurnClock(clk, 0, MAX_TURN_SEC);
    assert.equal(t1.timedOut, true);
    const rule1 = applyTurnTimeoutRule(t1.clock, 0);
    assert.equal(rule1.penalty, 'WARNING_AUTO_END');
    assert.equal(rule1.warnings, 1);
    assert.equal(rule1.clock.players[0].turnRemainingSec, DEFAULT_TURN_SEC, 'Sau cảnh cáo 1/2, hồi lại đồng hồ lượt mới');
    assert.equal(pickAutoTimeoutAction([{ type: 'CHANGE_PHASE', player: 0, phase: 'EP' }, { type: 'SURRENDER', player: 0 }])?.phase, 'EP');

    // Hết giờ lượt lần 2 (cố tình câu giờ) -> Phạt xử thua GAME_LOSS
    const t2 = tickTurnClock(rule1.clock, 0, DEFAULT_TURN_SEC);
    const rule2 = applyTurnTimeoutRule(t2.clock, 0);
    assert.equal(rule2.penalty, 'GAME_LOSS');
    assert.equal(rule2.warnings, 2);

    // Hết giờ trận 50:00 -> xét điểm LP (cao hơn thắng, bằng nhau hòa) trong cả 1vs1 và 2vs2
    const mTick = tickTurnClock(createTurnClock(), 0, DEFAULT_MATCH_SEC);
    assert.equal(mTick.matchTimeOver, true, 'Hết 50:00 phải bật cờ matchTimeOver');
    const s1 = cloneState(createGame({ seed: 801, decks: [STARTER_DECK, STARTER_DECK], startingPlayer: 0, skipShuffle: true }).state);
    s1.players[0].lp = 6200; s1.players[1].lp = 4800;
    const rLp = dispatch(s1, { type: 'MATCH_TIME_OVER', player: 0 });
    assert.equal(rLp.nextState.winner, 0, 'Hết giờ trận 50p -> bên LP cao hơn thắng');
    assert.equal(rLp.nextState.winReason, 'TIME_LIMIT_LP');
    const sTie = cloneState(s1); sTie.players[1].lp = 6200;
    assert.equal(dispatch(sTie, { type: 'MATCH_TIME_OVER', player: 0 }).nextState.winner, 'DRAW', 'LP bằng nhau khi hết giờ trận -> Hòa');

    const tTag = cloneState(createTagGame({ seed: 802, decks: [STARTER_DECK, STARTER_DECK, STARTER_DECK, STARTER_DECK], startingPlayer: 0 }).state);
    tTag.players[0].lp = 5000; tTag.players[2].lp = 4000; tTag.players[1].lp = 7000; tTag.players[3].lp = 5000;
    const rTagLp = dispatchTag(tTag, { type: 'MATCH_TIME_OVER', player: 0 });
    assert.equal(rTagLp.nextState.winner, 1, '2vs2 hết giờ trận -> đội tổng LP cao hơn (12000 > 9000) thắng');
    assert.equal(rTagLp.nextState.winReason, 'TIME_LIMIT_LP');

    // UI khung thời gian 2vs2 chỉ có đúng 1 ô đồng hồ (không còn ô R dự phòng)
    const hudHtml = renderSeatHudCard(tTag.players[0], { isActive: true, isViewer: true, isPartner: false, clockSlot: createTurnClock({ playerCount: 4 }).players[0], isClockRunning: true });
    assert.ok(hudHtml.includes('⏱ 3:00'), 'Khung thời gian phải hiển thị ⏱ 3:00');
    assert.equal(hudHtml.includes('clock-pill reserve'), false, 'Không được hiển thị ô R dự phòng thứ 2');
  });

  test('Xúc Xắc May Mắn: kích hoạt 2 lá liên tiếp trong cùng lượt phải cộng dồn đầy đủ ATK/DEF (1vs1 & 2vs2)', () => {
    const base = cloneState(createGame({ seed: 803, decks: [STARTER_DECK, STARTER_DECK], startingPlayer: 0, skipShuffle: true }).state);
    base.phase = 'M1'; base.active = 0; base.pending = null;
    base.players[0].monsters[0] = { ...createCardInstance('nghia_quan_lam_son', 0, 'm_gd'), faceUp: true, position: 'ATK', summonTurn: 1, equips: [], modifiers: [] };
    base.players[0].hand = [
      createCardInstance('xuc_xac_may_man', 0, 'gd_1'),
      createCardInstance('xuc_xac_may_man', 0, 'gd_2')
    ];
    const baseAtk = getEffectiveStats(base, base.players[0].monsters[0]).atk;
    const baseDef = getEffectiveStats(base, base.players[0].monsters[0]).def;

    // Kích hoạt lá Xúc Xắc May Mắn #1
    const act1 = getLegalActions(base, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'gd_1');
    let st = passAll1v1(dispatch(base, act1).nextState);
    assert.equal(st.pending?.type, 'ROLL_DICE');
    const roll1Res = dispatch(st, { type: 'ROLL_DICE', player: 0 });
    const r1 = roll1Res.events.find((e) => e.type === 'DICE_ROLLED').roll;
    st = passAll1v1(roll1Res.nextState);
    assert.equal(getEffectiveStats(st, st.players[0].monsters[0]).atk, baseAtk + r1 * 100);

    // Kích hoạt lá Xúc Xắc May Mắn #2 -> phải CỘNG THÊM r2*100 vào ATK và DEF!
    const act2 = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'gd_2');
    assert.ok(act2, 'Phải kích hoạt được lá Xúc Xắc May Mắn thứ 2');
    st = passAll1v1(dispatch(st, act2).nextState);
    assert.equal(st.pending?.type, 'ROLL_DICE');
    const roll2Res = dispatch(st, { type: 'ROLL_DICE', player: 0 });
    const r2 = roll2Res.events.find((e) => e.type === 'DICE_ROLLED').roll;
    st = passAll1v1(roll2Res.nextState);
    assert.equal(getEffectiveStats(st, st.players[0].monsters[0]).atk, baseAtk + (r1 + r2) * 100, `2 lá Xúc Xắc May Mắn phải cộng dồn (${r1}+${r2})×100 ATK`);
    assert.equal(getEffectiveStats(st, st.players[0].monsters[0]).def, baseDef + (r1 + r2) * 100, `2 lá Xúc Xắc May Mắn phải cộng dồn (${r1}+${r2})×100 DEF`);

    // Sang lượt sau (End Phase) -> cả 2 buff đều hoàn nguyên về chỉ số gốc
    st = dispatch(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).nextState;
    assert.equal(getEffectiveStats(st, st.players[0].monsters[0]).atk, baseAtk, 'Hết lượt phải hoàn nguyên ATK gốc');

    // Kiểm chứng tương tự trong 2vs2 Tag Duel (pass cửa sổ chain để giải quyết từng lá tuần tự)
    const passTag = (s) => {
      let c = s;
      for (let i = 0; i < 6 && c.pending?.type === 'CHAIN_RESPONSE'; i++) {
        const seat = c.pending.respondingTeam;
        c = dispatchTag(c, { type: 'PASS_CHAIN', player: seat }).nextState;
      }
      return c;
    };
    const t0 = cloneState(createTagGame({ seed: 804, decks: [STARTER_DECK, STARTER_DECK, STARTER_DECK, STARTER_DECK], startingPlayer: 0 }).state);
    t0.teams[0].monsters[0] = { ...createCardInstance('nghia_quan_lam_son', 0, 'tm_gd'), controller: 0, faceUp: true, position: 'ATK', summonTurn: 1, equips: [], modifiers: [] };
    t0.players[0].hand = [createCardInstance('xuc_xac_may_man', 0, 'tgd_1'), createCardInstance('xuc_xac_may_man', 0, 'tgd_2')];
    const tAct1 = getTagLegalActions(t0, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'tgd_1');
    let ts = passTag(dispatchTag(t0, tAct1).nextState);
    assert.equal(ts.pending?.type, 'ROLL_DICE');
    const tr1Res = dispatchTag(ts, { type: 'ROLL_DICE', player: 0 });
    const tr1 = tr1Res.events.find((e) => e.type === 'DICE_ROLLED').roll;
    ts = passTag(tr1Res.nextState);
    const tAct2 = getTagLegalActions(ts, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'tgd_2');
    ts = passTag(dispatchTag(ts, tAct2).nextState);
    assert.equal(ts.pending?.type, 'ROLL_DICE');
    const tr2Res = dispatchTag(ts, { type: 'ROLL_DICE', player: 0 });
    const tr2 = tr2Res.events.find((e) => e.type === 'DICE_ROLLED').roll;
    ts = passTag(tr2Res.nextState);
    assert.equal(getTagEffectiveStats(ts, ts.teams[0].monsters[0]).atk, baseAtk + (tr1 + tr2) * 100, '2vs2 2 lá Xúc Xắc May Mắn phải cộng dồn đầy đủ');
  });

  test('Đàn Trâu Cờ Lau chuẩn Scapegoat: cần 4 ô trống, cấm mọi Triệu hồi khác nhưng vẫn cho Úp Thường, Token không hiến tế & VFX gộp 1 nhịp', () => {
    const base = cloneState(createGame({ seed: 805, decks: [STARTER_DECK, STARTER_DECK], startingPlayer: 0, skipShuffle: true }).state);
    base.phase = 'M1'; base.active = 0; base.pending = null;
    base.players[0].hand = [
      createCardInstance('dan_trau_co_lau', 0, 'sg_1'),
      createCardInstance('nghia_quan_lam_son', 0, 'm_hand'),
      createCardInstance('le_loi', 0, 'm_trib'),
      createCardInstance('hoi_sinh_hao_kiet', 0, 'sp_rev')
    ];
    base.players[0].grave.push(createCardInstance('ky_binh_dai_viet', 0, 'g_mon'));

    // 1. Chỉ còn 3 ô trống (đã có 2 quái) -> KHÔNG kích hoạt được Đàn Trâu Cờ Lau (Scapegoat bắt buộc đủ 4 ô trống!)
    const s3Empty = cloneState(base);
    s3Empty.players[0].monsters[0] = { ...createCardInstance('ky_binh_dai_viet', 0, 'occ1'), faceUp: true, position: 'ATK', summonTurn: 0 };
    s3Empty.players[0].monsters[1] = { ...createCardInstance('ky_binh_dai_viet', 0, 'occ2'), faceUp: true, position: 'ATK', summonTurn: 0 };
    assert.equal(getLegalActions(s3Empty, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'sg_1'), false, 'Thiếu 4 ô trống không được kích hoạt Scapegoat');

    // 2. Sau khi Úp Thường (Normal Set) 1 quái (còn 4 ô trống) -> VẪN kích hoạt được Đàn Trâu Cờ Lau (chuẩn Scapegoat!)
    const afterSet = dispatch(cloneState(base), { type: 'NORMAL_SET', player: 0, cardUid: 'm_hand' }).nextState;
    assert.equal(getLegalActions(afterSet, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'sg_1'), true, 'Úp Thường không phải Triệu hồi -> vẫn kích hoạt được Đàn Trâu Cờ Lau');

    // 3. Kích hoạt Đàn Trâu Cờ Lau trên sân trống -> gọi đúng 4 Trâu Cờ Lau Ảo Ảnh (0/0, DEF, không hiến tế) + VFX xếp loại TOKEN_SUMMON
    const actSg = getLegalActions(base, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'sg_1');
    const sgRes = dispatch(base, actSg);
    const stAfter = passAll1v1(sgRes.nextState);
    const tokens = stAfter.players[0].monsters.filter((m) => m && m.id === 'token_trau_co_lau');
    assert.equal(tokens.length, 4, 'Phải triệu hồi đúng 4 Trâu Cờ Lau Ảo Ảnh');
    assert.ok(tokens.every((t) => t.faceUp && t.position === 'DEF' && t.isToken && t.cannotTributeForSummon), '4 Token đều ở thế Thủ ngửa và không thể hiến tế');
    const steps = classifyAnimationSteps(sgRes.events, 0);
    assert.equal(steps.filter((s) => s.kind === 'TOKEN_SUMMON').length, 4, '4 Token phải dùng bước TOKEN_SUMMON gộp mượt thay vì 4 lần zoom chậm');

    // 4. Trong lượt đã bật Đàn Trâu Cờ Lau: cấm Triệu hồi Thường & cấm Hồi Sinh (Special Summon), NHƯNG VẪN CHO Úp Thường (Normal Set) vào ô thứ 5!
    const legalAfter = getLegalActions(stAfter, 0);
    assert.equal(legalAfter.some((a) => a.type === 'NORMAL_SUMMON' && a.cardUid === 'm_hand'), false, 'Cấm Triệu hồi Thường sau Đàn Trâu Cờ Lau');
    assert.equal(legalAfter.some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'sp_rev'), false, 'Cấm Phép Triệu hồi Đặc biệt (Hồi Sinh) sau Đàn Trâu Cờ Lau');
    assert.equal(legalAfter.some((a) => a.type === 'NORMAL_SET' && a.cardUid === 'm_hand'), true, 'Vẫn cho phép Úp Thường (Normal Set) đúng luật Scapegoat');
    assert.equal(legalAfter.some((a) => a.type === 'NORMAL_SET' && a.cardUid === 'm_trib'), false, 'Token không được làm Hiến tế cho Lê Lợi');

    // 5. Nếu đã Special Summon (Hồi Sinh) trước trong lượt -> không được bật Đàn Trâu Cờ Lau
    const actRev = getLegalActions(base, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'sp_rev');
    let sRev = dispatch(base, actRev).nextState;
    sRev = passAll1v1(dispatch(sRev, { type: 'SELECT_TARGET', player: 0, targetUid: 'g_mon' }).nextState);
    if (sRev.pending?.type === 'SELECT_POSITION') sRev = passAll1v1(dispatch(sRev, { type: 'SELECT_POSITION', player: 0, position: 'ATK' }).nextState);
    assert.equal(getLegalActions(sRev, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'sg_1'), false, 'Đã Triệu hồi Đặc biệt trong lượt thì không được bật Đàn Trâu Cờ Lau');
  });
}
