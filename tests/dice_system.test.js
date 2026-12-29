// Bộ kiểm thử toàn diện hệ thống Xúc Xắc tương tác: đủ 6 mặt, vô hiệu hóa, sân trống, hết lượt, 1vs1, 2vs2, Online 2 máy, AI & rollDice()

import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { createCardInstance } from '../js/engine/state.js';
import { createTagGame } from '../js/engine/tag_state.js';
import { dispatchTag, getTagLegalActions } from '../js/engine/tag_actions.js';
import { getTagEffectiveStats } from '../js/engine/tag_effects.js';
import { createDuelAI } from '../js/ai/ai.js';
import { chooseTagAiAction } from '../js/ai/tag_ai.js';
import { createMemoryDatabase } from '../js/net/room.js';
import { createOnlineGuestSession, createOnlineHostSession } from '../js/net/sync.js';
import { createMemoryTagDb, createTagRoom, joinTagRoom } from '../js/net/tag_sync.js';
import { createTagOnlineSession } from '../js/net/tag_session.js';
import { PRESET_DECKS, STARTER_DECK } from '../js/data/decks.js';
import { getCardDef } from '../js/data/cards.js';
import { DICE_FACE_TRANSFORMS, rollDice } from '../js/ui/dice_roller.js';
import { classifyAnimationSteps } from '../js/ui/animationQueue.js';
import { formatEvent } from '../js/ui/log.js';
import { renderDivinePreviewView } from '../js/ui/divine_preview.js';

const pad40 = (arr) => { const d = arr.slice(); while (d.length < 40) d.push('ky_binh_dai_viet'); return { main: d, extra: [], side: [] }; };
const mkDuel = (p0, p1, seed = 1, turn = 2) => {
  const { state } = createGame({ seed, decks: [pad40(p0), pad40(p1)], startingPlayer: 0, skipShuffle: true });
  state.turn = turn; state.active = 0; state.phase = 'M1'; state.pending = null; return state;
};
const putMon = (st, p, slot, id, uid, pos = 'ATK', faceUp = true) => {
  const m = createCardInstance(id, p, uid);
  Object.assign(m, { faceUp, position: pos, summonTurn: 0, setTurn: faceUp ? null : 0 });
  st.players[p].monsters[slot] = m; return m;
};
const putST = (st, p, slot, id, uid, faceUp = false) => {
  const s = createCardInstance(id, p, uid);
  Object.assign(s, { faceUp, setTurn: 0 }); st.players[p].spells[slot] = s; return s;
};
const passChains = (st) => {
  let cur = st;
  for (let i = 0; i < 8 && cur.pending?.type === 'CHAIN_RESPONSE'; i++) cur = applyAction(cur, { type: 'PASS_CHAIN', player: cur.pending.player }).state;
  return cur;
};
const mkTag = (hands, seed = 1) => {
  const res = createTagGame({ seed, decks: hands.map(pad40), startingPlayer: 0, seatTypes: ['human', 'human', 'human', 'human'], skipShuffle: true });
  res.state.turn = 4; res.state.active = 0; res.state.phase = 'M1'; res.state.pending = null; return res.state;
};
const tick = (ms = 25) => new Promise((r) => setTimeout(r, ms));

export function registerDiceSystemTests(test, assert) {
  test('Xúc Xắc #1: HKSV-134 & HKSV-135 chạy đúng đủ cả 6 mặt (1–6), chỉ tác động quái ngửa, sàn 0 và hết lượt hoàn nguyên', () => {
    const seen134 = new Set(), seen135 = new Set();
    for (let seed = 1; seed <= 80 && seen134.size < 6; seed++) {
      let st = mkDuel(['xuc_xac_may_man', 'rong_con'], ['ky_binh_dai_viet'], seed, 2);
      putMon(st, 0, 0, 'ky_binh_dai_viet', 'u1', 'ATK', true);  // 1500/1200
      putMon(st, 0, 1, 'rong_con', 'u2', 'DEF', true);          // 1200/700
      putMon(st, 0, 2, 'ky_binh_dai_viet', 'd1', 'DEF', false); // úp -> không tác động
      const gd = st.players[0].hand.find((c) => c.id === 'xuc_xac_may_man');
      st = passChains(applyAction(st, { type: 'ACTIVATE_EFFECT', player: 0, cardUid: gd.uid, zone: 'hand', slot: 0, effectIndex: 0 }).state);
      assert.equal(st.pending?.type, 'ROLL_DICE', 'Phải dừng chờ bấm Tung trước khi áp dụng hiệu ứng');
      assert.equal(getEffectiveStats(st, st.players[0].monsters[0]).atk, 1500, 'Chỉ số CHƯA đổi trước khi tung');

      const rolled = applyAction(st, { type: 'ROLL_DICE', player: 0 });
      const ev = rolled.events.find((e) => e.type === 'DICE_ROLLED');
      assert.ok(ev && ev.roll >= 1 && ev.roll <= 6); seen134.add(ev.roll);
      const gain = ev.roll * 100; assert.equal(ev.delta, gain);
      assert.equal(getEffectiveStats(rolled.state, rolled.state.players[0].monsters[0]).atk, 1500 + gain);
      assert.equal(getEffectiveStats(rolled.state, rolled.state.players[0].monsters[0]).def, 1200 + gain);
      assert.equal(getEffectiveStats(rolled.state, rolled.state.players[0].monsters[1]).atk, 1200 + gain);
      assert.equal(getEffectiveStats(rolled.state, rolled.state.players[0].monsters[1]).def, 700 + gain);
      assert.equal(rolled.state.players[0].monsters[2].modifiers.length, 0, 'Quái úp không nhận buff');

      const extraHand = rolled.state.players[0].hand.find((c) => c.id === 'rong_con');
      const afterSum = passChains(applyAction(rolled.state, { type: 'NORMAL_SUMMON', player: 0, cardUid: extraHand.uid }).state);
      assert.equal(getEffectiveStats(afterSum, afterSum.players[0].monsters[3]).atk, 1200, 'Quái gọi sau không được cộng');
      const nextTurn = applyAction(afterSum, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
      assert.equal(getEffectiveStats(nextTurn, nextTurn.players[0].monsters[0]).atk, 1500, 'Hết lượt ATK về gốc');
      assert.equal(getEffectiveStats(nextTurn, nextTurn.players[0].monsters[0]).def, 1200, 'Hết lượt DEF về gốc');
    }
    assert.equal(seen134.size, 6, 'Phải kiểm chứng đủ 6 mặt 1–6 cho HKSV-134');

    for (let seed = 1; seed <= 80 && seen135.size < 6; seed++) {
      let st = mkDuel(['ky_binh_dai_viet'], ['ky_binh_dai_viet'], seed, 2);
      putST(st, 0, 0, 'xuc_xac_doat_menh', 'sd0', false);
      putMon(st, 1, 0, 'ky_binh_dai_viet', 'o1', 'ATK', true);   // 1500/1200
      putMon(st, 1, 1, 'ong_but_thoi_gian', 'o2', 'ATK', true);  // 500/400 -> thử sàn 0!
      putMon(st, 1, 2, 'rong_con', 'o3', 'DEF', false);
      st = passChains(applyAction(st, { type: 'ACTIVATE_EFFECT', player: 0, cardUid: 'sd0', zone: 'spells', slot: 0, effectIndex: 0 }).state);
      assert.equal(st.pending?.type, 'ROLL_DICE');
      const rolled = applyAction(st, { type: 'ROLL_DICE', player: 0 });
      const ev = rolled.events.find((e) => e.type === 'DICE_ROLLED'); seen135.add(ev.roll);
      const loss = ev.roll * 100; assert.equal(ev.delta, -loss);
      assert.equal(getEffectiveStats(rolled.state, rolled.state.players[1].monsters[0]).atk, 1500 - loss);
      assert.equal(getEffectiveStats(rolled.state, rolled.state.players[1].monsters[1]).atk, Math.max(0, 500 - loss), 'ATK không xuống dưới 0');
      assert.equal(getEffectiveStats(rolled.state, rolled.state.players[1].monsters[1]).def, Math.max(0, 400 - loss), 'DEF không xuống dưới 0');
      assert.equal(rolled.state.players[1].monsters[2].modifiers.length, 0, 'Quái úp địch không bị giảm');
      const nextTurn = applyAction(rolled.state, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
      assert.equal(getEffectiveStats(nextTurn, nextTurn.players[1].monsters[1]).atk, 500);
      assert.equal(getEffectiveStats(nextTurn, nextTurn.players[1].monsters[1]).def, 400);
    }
    assert.equal(seen135.size, 6, 'Phải kiểm chứng đủ 6 mặt 1–6 cho HKSV-135');
  });

  test('Xúc Xắc #2: Bị vô hiệu thì KHÔNG tung, sân trống khi giải quyết không lỗi & 2 lá xúc xắc cùng chuỗi theo LIFO', () => {
    let negSp = mkDuel(['xuc_xac_may_man'], ['ky_binh_dai_viet', 'rong_con'], 5, 2);
    putMon(negSp, 0, 0, 'ky_binh_dai_viet', 'sm1', 'ATK', true);
    putST(negSp, 1, 0, 'pha_tran_than_phao', 'cnt_sp', false);
    const spCard = negSp.players[0].hand.find((c) => c.id === 'xuc_xac_may_man');
    negSp = applyAction(negSp, { type: 'ACTIVATE_EFFECT', player: 0, cardUid: spCard.uid, zone: 'hand', slot: 0, effectIndex: 0 }).state;
    negSp = applyAction(negSp, getLegalActions(negSp, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'cnt_sp')).state;
    const negSpRes = applyAction(negSp, getLegalActions(negSp, 1).find((a) => a.type === 'SELECT_COST_DISCARD'));
    const finalNegSp = passChains(negSpRes.state);
    assert.equal(finalNegSp.pending, null, 'HKSV-134 bị vô hiệu -> không mở cửa sổ tung');
    assert.equal(getEffectiveStats(finalNegSp, finalNegSp.players[0].monsters[0]).atk, 1500);

    let neg = mkDuel(['ky_binh_dai_viet'], ['ky_binh_dai_viet'], 7, 2);
    putST(neg, 0, 0, 'xuc_xac_doat_menh', 'sd_neg', false);
    putMon(neg, 1, 0, 'ky_binh_dai_viet', 'om1', 'ATK', true);
    putST(neg, 1, 0, 'thien_menh_chieu', 'cnt1', false);
    neg = applyAction(neg, { type: 'ACTIVATE_EFFECT', player: 0, cardUid: 'sd_neg', zone: 'spells', slot: 0, effectIndex: 0 }).state;
    assert.equal(neg.pending?.type, 'CHAIN_RESPONSE');
    const negRes = applyAction(neg, getLegalActions(neg, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'cnt1'));
    const finalNeg = passChains(negRes.state);
    assert.equal(finalNeg.pending, null, 'HKSV-135 bị vô hiệu -> không tung');
    assert.equal(negRes.events.some((e) => e.type === 'DICE_ROLLED'), false);
    assert.equal(getEffectiveStats(finalNeg, finalNeg.players[1].monsters[0]).atk, 1500);

    let emp = mkDuel(['xuc_xac_may_man'], ['ky_binh_dai_viet'], 9, 2);
    putMon(emp, 0, 0, 'rong_con', 'only_m', 'ATK', true);
    putST(emp, 1, 0, 'ke_nghi_binh', 'flip_dn', false);
    const gd = emp.players[0].hand.find((c) => c.id === 'xuc_xac_may_man');
    emp = applyAction(emp, { type: 'ACTIVATE_EFFECT', player: 0, cardUid: gd.uid, zone: 'hand', slot: 0, effectIndex: 0 }).state;
    emp = applyAction(emp, getLegalActions(emp, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'flip_dn')).state;
    emp = passChains(applyAction(emp, { type: 'SELECT_TARGET', player: 1, targetUid: 'only_m' }).state);
    if (emp.pending?.type === 'SELECT_POSITION') emp = passChains(applyAction(emp, { type: 'SELECT_POSITION', player: 1, position: 'SET' }).state);
    assert.equal(emp.players[0].monsters.filter((m) => m && m.faceUp).length, 0);
    assert.equal(emp.pending?.type, 'ROLL_DICE');
    const empRoll = applyAction(emp, { type: 'ROLL_DICE', player: 0 });
    assert.equal(empRoll.events.find((e) => e.type === 'DICE_ROLLED').affectedCount, 0, 'Sân không có quái ngửa -> 0 tác động, không lỗi');
    assert.equal(empRoll.state.pending, null);

    let two = mkDuel(['xuc_xac_may_man'], ['ky_binh_dai_viet'], 11, 2);
    putMon(two, 0, 0, 'ky_binh_dai_viet', 'm0', 'ATK', true); putMon(two, 1, 0, 'ky_binh_dai_viet', 'm1', 'ATK', true);
    putST(two, 1, 0, 'xuc_xac_doat_menh', 'sd2', false);
    const gd2 = two.players[0].hand.find((c) => c.id === 'xuc_xac_may_man');
    two = applyAction(two, { type: 'ACTIVATE_EFFECT', player: 0, cardUid: gd2.uid, zone: 'hand', slot: 0, effectIndex: 0 }).state;
    two = passChains(applyAction(two, getLegalActions(two, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'sd2')).state);
    assert.equal(two.pending?.type, 'ROLL_DICE'); assert.equal(two.pending.player, 1, 'LIFO: Link 2 tung trước');
    const step1 = applyAction(two, { type: 'ROLL_DICE', player: 1 });
    assert.equal(step1.state.pending?.type, 'ROLL_DICE'); assert.equal(step1.state.pending.player, 0, 'Sau đó tới Link 1');
    assert.equal(applyAction(step1.state, { type: 'ROLL_DICE', player: 0 }).state.pending, null);

    // 4. Lật kèo giao chiến trong Battle Phase: Rồng Con (1200) đánh Kỵ Binh (1500) -> nối HKSV-134 -> tung ra >=4 hạ gục địch!
    let swung = false;
    for (let sd = 1; sd <= 30 && !swung; sd++) {
      let bt = mkDuel(['xuc_xac_may_man'], ['ky_binh_dai_viet'], sd, 2);
      putMon(bt, 0, 0, 'rong_con', 'atk_rc', 'ATK', true);
      putMon(bt, 1, 0, 'ky_binh_dai_viet', 'def_kb', 'ATK', true);
      bt = applyAction(bt, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
      bt = applyAction(bt, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'atk_rc', targetUid: 'def_kb' }).state;
      const bAct = getLegalActions(bt, 0).find((a) => a.type === 'ACTIVATE_EFFECT');
      bt = passChains(applyAction(bt, bAct).state);
      assert.equal(bt.pending?.type, 'ROLL_DICE', 'Giao chiến phải tạm dừng chờ tung xúc xắc trước khi tính sát thương');
      const bRes = applyAction(bt, { type: 'ROLL_DICE', player: 0 });
      const bRoll = bRes.events.find((e) => e.type === 'DICE_ROLLED').roll;
      if (bRoll >= 4) { swung = true; assert.equal(bRes.state.players[1].monsters[0], null, 'ATK sau xúc xắc thắng giao chiến, hạ quái địch'); assert.ok(bRes.state.players[1].lp < 8000, 'Gây sát thương chênh lệch LP'); }
    }
    assert.ok(swung, 'Kiểm chứng lật kèo giao chiến bằng xúc xắc thành công');
  });

  test('Xúc Xắc #3: 2vs2 Tag Duel tác động sân chung 6 ô của cả đội, sàn 0 và hết lượt hoàn nguyên', () => {
    let st = mkTag([['xuc_xac_may_man'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet']], 15);
    st.teams[0].monsters[0] = Object.assign(createCardInstance('ky_binh_dai_viet', 0, 't0_a'), { controller: 0, faceUp: true, position: 'ATK', summonTurn: 1 });
    st.teams[0].monsters[1] = Object.assign(createCardInstance('rong_con', 2, 't0_b'), { controller: 2, faceUp: true, position: 'ATK', summonTurn: 2 });
    st.teams[0].monsters[2] = Object.assign(createCardInstance('rong_con', 0, 't0_dn'), { controller: 0, faceUp: false, position: 'DEF', setTurn: 1 });
    st.teams[1].monsters[0] = Object.assign(createCardInstance('ong_but_thoi_gian', 1, 't1_a'), { controller: 1, faceUp: true, position: 'ATK', summonTurn: 1 });
    st.teams[0].spells[0] = Object.assign(createCardInstance('xuc_xac_doat_menh', 0, 't_sd'), { controller: 0, faceUp: false, setTurn: 1 });

    const gd = st.players[0].hand.find((c) => c.id === 'xuc_xac_may_man');
    st = dispatchTag(st, getTagLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === gd.uid)).nextState;
    while (st.pending?.type === 'CHAIN_RESPONSE') st = dispatchTag(st, { type: 'PASS_CHAIN', player: st.pending.respondingTeam }).nextState;
    assert.equal(st.pending?.type, 'ROLL_DICE');
    const r1 = dispatchTag(st, { type: 'ROLL_DICE', player: 0 });
    const roll1 = r1.events.find((e) => e.type === 'DICE_ROLLED').roll;
    assert.equal(getTagEffectiveStats(r1.nextState, r1.nextState.teams[0].monsters[0]).atk, 1500 + roll1 * 100);
    assert.equal(getTagEffectiveStats(r1.nextState, r1.nextState.teams[0].monsters[1]).atk, 1200 + roll1 * 100);
    assert.equal(r1.nextState.teams[0].monsters[2].modifiers.length, 0);

    let s2 = dispatchTag(r1.nextState, getTagLegalActions(r1.nextState, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 't_sd')).nextState;
    while (s2.pending?.type === 'CHAIN_RESPONSE') s2 = dispatchTag(s2, { type: 'PASS_CHAIN', player: s2.pending.respondingTeam }).nextState;
    const r2 = dispatchTag(s2, { type: 'ROLL_DICE', player: 0 });
    const roll2 = r2.events.find((e) => e.type === 'DICE_ROLLED').roll;
    assert.equal(getTagEffectiveStats(r2.nextState, r2.nextState.teams[1].monsters[0]).atk, Math.max(0, 500 - roll2 * 100));
    const afterEp = dispatchTag(r2.nextState, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).nextState;
    assert.equal(getTagEffectiveStats(afterEp, afterEp.teams[0].monsters[0]).atk, 1500);
    assert.equal(getTagEffectiveStats(afterEp, afterEp.teams[1].monsters[0]).atk, 500);
  });

  test('Xúc Xắc #4: Online 2 máy (1vs1 & 2vs2) — sinh số ĐÚNG 1 LẦN ở Host, mọi máy thấy cùng kết quả', async () => {
    const diceDeck = PRESET_DECKS.hao_han;
    let goodSeed = 1;
    for (let s = 1; s <= 100; s++) {
      const h = createGame({ seed: s, decks: [diceDeck, STARTER_DECK], startingPlayer: 0 }).state.players[0].hand;
      if (h.some((c) => c.id === 'xuc_xac_may_man') && h.some((c) => { const d = getCardDef(c.id); return d?.kind === 'monster' && d.level <= 4 && !d.specialSummonOnly; })) { goodSeed = s; break; }
    }
    const db = createMemoryDatabase();
    let hv = null, gv = null;
    const host = await createOnlineHostSession({ transport: db.forUser('u_host'), hostDeck: diceDeck, startingPlayer: 0, seed: goodSeed, onViewUpdate: (v) => { hv = v; } });
    const guest = await createOnlineGuestSession({ transport: db.forUser('u_guest'), code: host.code, guestDeck: STARTER_DECK, onViewUpdate: (v) => { gv = v; } });
    await tick(40);
    const passOnline = async () => {
      while (hv.state.pending?.type === 'CHAIN_RESPONSE' || gv.state.pending?.type === 'CHAIN_RESPONSE') {
        if (gv.legalActions.some((a) => a.type === 'PASS_CHAIN')) await guest.sendAction({ type: 'PASS_CHAIN', player: 1 });
        else if (hv.legalActions.some((a) => a.type === 'PASS_CHAIN')) await host.sendAction({ type: 'PASS_CHAIN', player: 0 });
        await tick(20);
      }
    };
    await host.sendAction(hv.legalActions.find((a) => a.type === 'NORMAL_SUMMON')); await tick(25); await passOnline();
    const actDice = hv.legalActions.find((a) => a.type === 'ACTIVATE_EFFECT' && hv.state.players[0].hand.some((c) => c.uid === a.cardUid && c.id === 'xuc_xac_may_man'));
    assert.ok(actDice, 'Host có Xúc Xắc May Mắn để kích hoạt online');
    await host.sendAction(actDice); await tick(25); await passOnline();
    assert.equal(hv.state.pending?.type, 'ROLL_DICE'); assert.equal(gv.state.pending?.type, 'ROLL_DICE');
    assert.equal(gv.state.pending.waiting, true); assert.equal(gv.state.pending.cardId, 'xuc_xac_may_man');
    await host.sendAction({ type: 'ROLL_DICE', player: 0 }); await tick(35);
    const hEv = hv.recentEvents.find((e) => e.type === 'DICE_ROLLED'), gEv = gv.recentEvents.find((e) => e.type === 'DICE_ROLLED');
    assert.ok(hEv && gEv && hEv.roll === gEv.roll && hEv.delta === gEv.delta, 'Online 1vs1: Host & Guest cùng 1 kết quả');
    assert.equal(getEffectiveStats(hv.state, hv.state.players[0].monsters[0]).atk, getEffectiveStats(gv.state, gv.state.players[0].monsters[0]).atk);
    host.destroy(); guest.destroy();

    const tdb = createMemoryTagDb(), hostClient = tdb.forUser('tag_h'), guestClient = tdb.forUser('tag_g');
    const created = await createTagRoom(hostClient, { subMode: 'tag_coop', hostUid: 'tag_h', hostName: 'Host1A', hostDeck: diceDeck });
    await hostClient.update(`tagRooms/${created.roomId}/meta`, { seed: goodSeed });
    const joined = await joinTagRoom(guestClient, { roomId: created.roomId, uid: 'tag_g', playerName: 'Guest1B', playerDeck: STARTER_DECK });
    let hv2 = null, gv2 = null;
    const sHost = createTagOnlineSession({ transport: hostClient, roomId: created.roomId, seat: 0, role: 'host', onViewUpdate: (v) => { hv2 = v; } });
    const sGuest = createTagOnlineSession({ transport: guestClient, roomId: created.roomId, seat: joined.seat, role: 'guest', onViewUpdate: (v) => { gv2 = v; } });
    await sHost.startMatch(); await tick(30);
    const m2 = hv2.legalActions.find((a) => a.type === 'NORMAL_SUMMON');
    if (m2) { await sHost.sendAction(m2); await tick(25); }
    const d2 = hv2.legalActions.find((a) => a.type === 'ACTIVATE_EFFECT' && hv2.state.players[0].hand.some((c) => c.uid === a.cardUid && c.id === 'xuc_xac_may_man'));
    assert.ok(d2, 'Host 1A có Xúc Xắc May Mắn online 2vs2');
    await sHost.sendAction(d2); await tick(25);
    while (hv2.state.pending?.type === 'CHAIN_RESPONSE' || gv2.state.pending?.type === 'CHAIN_RESPONSE') {
      if (hv2.legalActions.some((a) => a.type === 'PASS_CHAIN')) await sHost.sendAction({ type: 'PASS_CHAIN', player: 0 });
      else if (gv2.legalActions.some((a) => a.type === 'PASS_CHAIN')) await sGuest.sendAction({ type: 'PASS_CHAIN', player: joined.seat });
      await tick(20);
    }
    assert.equal(hv2.state.pending?.type, 'ROLL_DICE'); assert.equal(gv2.state.pending?.type, 'ROLL_DICE');
    await sHost.sendAction({ type: 'ROLL_DICE', player: 0 }); await tick(35);
    const h2Ev = hv2.recentEvents.find((e) => e.type === 'DICE_ROLLED'), g2Ev = gv2.recentEvents.find((e) => e.type === 'DICE_ROLLED');
    assert.ok(h2Ev && g2Ev && h2Ev.roll === g2Ev.roll && h2Ev.delta === g2Ev.delta, 'Online 2vs2: Host 1A & Guest 1B cùng 1 kết quả');
    sHost.destroy(); sGuest.destroy();
  });

  test('Xúc Xắc #5: AI biết tính thời điểm dùng bài & tự tung; rollDice(), công thức, log & Xem thử hoạt động đồng bộ', async () => {
    const ai = createDuelAI('hard');
    const t1 = mkDuel(['ky_binh_dai_viet'], ['xuc_xac_may_man', 'ky_binh_dai_viet'], 21, 1);
    t1.active = 1; putMon(t1, 1, 0, 'rong_con', 'ai_m1', 'ATK', true);
    const actT1 = ai.chooseAction(t1, 1);
    assert.ok(actT1 && !(actT1.type === 'ACTIVATE_EFFECT' && t1.players[1].hand.some((c) => c.uid === actT1.cardUid && c.id === 'xuc_xac_may_man')), 'AI không phí HKSV-134 ở lượt 1');

    let pRoll = mkDuel(['ky_binh_dai_viet'], ['xuc_xac_may_man'], 23, 2);
    pRoll.active = 1; putMon(pRoll, 1, 0, 'rong_con', 'ai_m2', 'ATK', true);
    const aiGd = pRoll.players[1].hand.find((c) => c.id === 'xuc_xac_may_man');
    pRoll = passChains(applyAction(pRoll, { type: 'ACTIVATE_EFFECT', player: 1, cardUid: aiGd.uid, zone: 'hand', slot: 0, effectIndex: 0 }).state);
    assert.equal(ai.chooseAction(pRoll, 1)?.type, 'ROLL_DICE', 'AI 1vs1 tự động chọn ROLL_DICE');

    let tRoll = mkTag([['ky_binh_dai_viet'], ['xuc_xac_may_man'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet']], 25);
    tRoll.active = 1; tRoll.teams[1].monsters[0] = Object.assign(createCardInstance('rong_con', 1, 'tm_ai'), { controller: 1, faceUp: true, position: 'ATK', summonTurn: 1 });
    const tGd = tRoll.players[1].hand.find((c) => c.id === 'xuc_xac_may_man');
    tRoll = dispatchTag(tRoll, getTagLegalActions(tRoll, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === tGd.uid)).nextState;
    while (tRoll.pending?.type === 'CHAIN_RESPONSE') tRoll = dispatchTag(tRoll, { type: 'PASS_CHAIN', player: tRoll.pending.respondingTeam }).nextState;
    assert.equal(chooseTagAiAction(tRoll, 1, 'hard')?.type, 'ROLL_DICE', 'AI 2vs2 tự động chọn ROLL_DICE');

    assert.equal(new Set(Object.values(DICE_FACE_TRANSFORMS)).size, 6, '6 mặt xúc xắc 3D phải có 6 góc xoay riêng biệt');
    for (let f = 1; f <= 6; f++) {
      assert.equal((await rollDice({ cardId: 'xuc_xac_may_man', interactive: false, result: f, perPip: 100, sign: 1 })).formula, `${f} × 100 = +${f * 100} ATK/DEF`);
      assert.equal((await rollDice({ cardId: 'xuc_xac_doat_menh', interactive: false, result: f, perPip: 100, sign: -1 })).formula, `${f} × 100 = -${f * 100} ATK/DEF`);
    }
    const logTxt = formatEvent({ type: 'DICE_ROLLED', player: 0, cardId: 'xuc_xac_may_man', roll: 4, perPip: 100, delta: 400 });
    assert.ok(logTxt.includes('4') && logTxt.includes('+400') && logTxt.includes('Xúc Xắc May Mắn'));
    const steps = classifyAnimationSteps([
      { type: 'DICE_ROLLED', player: 0, cardId: 'xuc_xac_may_man', roll: 4, perPip: 100, sign: 1, delta: 400 },
      { type: 'STAT_MODIFIED', player: 0, cardUid: 'u1', cardId: 'ky_binh_dai_viet', atk: 400, def: 400, beforeAtk: 1500, beforeDef: 1200, afterAtk: 1900, afterDef: 1600 }
    ], 0);
    assert.equal(steps[0].kind, 'DICE'); assert.equal(steps[1].kind, 'STAT_MOD');

    const prevHost = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
    renderDivinePreviewView(prevHost, { audio: {} }, {});
    assert.ok(prevHost.innerHTML.includes('data-dice-play="xuc_xac_may_man"') && prevHost.innerHTML.includes('data-dice-play="xuc_xac_doat_menh"'));
  });
}
