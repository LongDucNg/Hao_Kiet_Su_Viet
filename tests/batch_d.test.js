// Kiểm thử Đợt D + Nâng cấp VFX dùng chung + Sửa 3 lỗi 2vs2 + Phòng 2vs2 Firebase & Rules

import { STARTER_DECK } from '../js/data/decks.js';
import { createCardInstance } from '../js/engine/state.js';
import { createTagGame, eliminateTagPlayer, maskTagEventsForPlayer, maskTagStateForPlayer, TAG_MONSTER_SLOTS, TAG_SPELL_SLOTS } from '../js/engine/tag_state.js';
import { inspectTagSetCardUsability, specialSummonTagCard } from '../js/engine/tag_effects.js';
import { dispatchTag, getTagLegalActions, getTagSimultaneousOrder, validateTagAction } from '../js/engine/tag_actions.js';
import { chooseTagAiAction, shouldAiYieldToHumanTeammate } from '../js/ai/tag_ai.js';
import { buildAIDeckByDifficulty } from '../js/ai/deck_builder.js';
import {
  TAG_ROOM_CODE_LENGTH, TAG_ROOM_PREFIX, createMemoryTagDb, createTagRoom, isValidTagRoomCode,
  joinTagRoom, leaveTagRoom, normalizeTagRoomCode, parseTagUrlParams, startTagRoomMatch, stepHostTagAi
} from '../js/net/tag_sync.js';
import { createTagOnlineSession } from '../js/net/tag_session.js';
import { ANIM_SPEEDS, classifyAnimationSteps, nextAnimSpeed } from '../js/ui/animationQueue.js';
import { mapEventsToSounds } from '../js/ui/audio.js';

function makeTag(hands, extras = [[], [], [], []], seed = 2026) {
  const pad = Array(15).fill('ky_binh_dai_viet');
  const decks = hands.map((h, i) => ({ main: [...h, ...pad], extra: extras[i] || [] }));
  return createTagGame({
    seed, decks, startingPlayer: 0,
    initialHandSize: Math.max(...hands.map((h) => h.length), 1),
    skipShuffle: true, seatTypes: ['human', 'ai', 'human', 'ai']
  }).state;
}

export function registerBatchDTests(test, assert) {
  test('Đợt D #1: Sân 6 ô, 4 LP 8000, thứ tự 1A→2A→1B→2B, khóa BP 3 lượt đầu, cùng phe thấy tay nhau & khóa chặt bài đối thủ', () => {
    let st = makeTag([['nghia_quan_lam_son'], ['ky_binh_dai_viet'], ['hao_kiet_hoa_lu'], ['cung_thu_co_loa']]);
    assert.equal(st.teams[0].monsters.length, TAG_MONSTER_SLOTS);
    assert.equal(st.teams[0].spells.length, TAG_SPELL_SLOTS);
    assert.equal(st.players.length, 4);
    assert.ok(st.players.every((p) => p.lp === 8000));

    // Cùng phe (1A & 1B) xem trực tiếp tay bài của nhau theo lượt; đối thủ (2A, 2B) luôn bị khóa hoàn toàn!
    const view0 = maskTagStateForPlayer(st, 0);
    assert.equal(Boolean(view0.players[0].hand[0].id), true, 'Thấy tay của chính mình (1A)');
    assert.equal(Boolean(view0.players[2].hand[0].id), true, 'Cùng phe (1A ↔ 1B) thấy trực tiếp bài trên tay nhau');
    assert.equal(view0.players[2].hand[0].hidden, undefined, 'Bài tay đồng đội không bị ẩn');
    assert.equal(view0.players[1].hand[0].hidden, true, 'Che tay đối thủ 2A');
    assert.equal(view0.players[1].hand[0].id, undefined, 'Không lộ cardId bài tay đối thủ 2A');
    assert.equal(view0.players[3].hand[0].hidden, true, 'Che tay đối thủ 2B');
    assert.equal(view0.players[3].hand[0].id, undefined, 'Không lộ cardId bài tay đối thủ 2B');

    const maskedDraws = maskTagEventsForPlayer([
      { type: 'CARD_DRAWN', player: 2, cardId: 'le_loi' },
      { type: 'CARD_DRAWN', player: 1, cardId: 'quang_trung' }
    ], 0);
    assert.equal(maskedDraws[0].cardId, 'le_loi', 'Cùng phe thấy bài rút của đồng đội 1B');
    assert.equal(maskedDraws[1].cardId, undefined, 'Sự kiện rút bài của đối thủ 2A tuyệt đối không lộ cardId');

    const order = [];
    for (let t = 1; t <= 4; t++) {
      order.push(st.active);
      const canBp = getTagLegalActions(st, st.active).some((a) => a.type === 'CHANGE_PHASE' && a.phase === 'BP');
      assert.equal(canBp, t >= 4, `Lượt ${t}: BP phải là ${t >= 4}`);
      if (t < 4) st = dispatchTag(st, { type: 'CHANGE_PHASE', player: st.active, phase: 'EP' }).nextState;
    }
    assert.deepEqual(order, [0, 1, 2, 3]);
    assert.deepEqual(getTagSimultaneousOrder(st), [3, 1, 0, 2]);
  });

  test('Đợt D #2: Bài úp đồng đội dùng chung, Dung hợp sân chung, kiểm tra controller vs owner (sửa lỗi 1B ở sân đội 2) & sát thương đúng phe', () => {
    let st = makeTag([['phan_kich_than_toc', 'yet_kieu'], ['nghia_quan_lam_son'], ['dung_hop_hao_khi', 'da_tuong'], ['ky_binh_dai_viet']], [[], [], ['song_tuong_thuy_chien'], []]);
    const mf = st.players[0].hand[0], yk = st.players[0].hand[1];
    st = dispatchTag(st, { type: 'SET_SPELL_TRAP', player: 0, cardUid: mf.uid }).nextState;
    st = dispatchTag(st, { type: 'NORMAL_SUMMON', player: 0, cardUid: yk.uid }).nextState;

    const chkSameTurn = inspectTagSetCardUsability(st, 2, st.teams[0].spells[0], { inChain: true, event: 'ATTACK' });
    assert.equal(chkSameTurn.usable, false);
    assert.ok(chkSameTurn.reason.length > 5);

    st = dispatchTag(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).nextState;
    st = dispatchTag(st, { type: 'NORMAL_SUMMON', player: 1, cardUid: st.players[1].hand[0].uid }).nextState;
    st = dispatchTag(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).nextState;
    const poly = st.players[2].hand.find((c) => c.id === 'dung_hop_hao_khi');
    st = dispatchTag(st, getTagLegalActions(st, 2).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === poly.uid)).nextState;
    st = dispatchTag(st, { type: 'SELECT_FUSION_MONSTER', player: 2, fusionUid: st.pending.candidates[0].uid }).nextState;
    st = dispatchTag(st, { type: 'SELECT_FUSION_MATERIAL', player: 2, materialUid: yk.uid }).nextState;
    st = dispatchTag(st, { type: 'SELECT_FUSION_MATERIAL', player: 2, materialUid: st.players[2].hand.find((c) => c.id === 'da_tuong').uid }).nextState;
    assert.ok(st.players[0].grave.some((c) => c.uid === yk.uid), 'Yết Kiêu về đúng Mộ 1A');
    assert.ok(st.players[2].grave.some((c) => c.uid === 'da_tuong' || c.id === 'da_tuong'), 'Dã Tượng về đúng Mộ 1B');
    // Sau khi Song Tướng Thủy Chiến lên sân, hiệu ứng Tức Thời (Speed 2) của nó mở cửa sổ phản đòn hợp lệ
    while (st.pending?.type === 'CHAIN_RESPONSE') {
      const rSeat = [st.pending.respondingTeam, st.pending.respondingTeam + 2].find((s) => !st.players[s].eliminated);
      st = dispatchTag(st, { type: 'PASS_CHAIN', player: rSeat }).nextState;
    }

    // Kiểm tra sửa lỗi 1B ở sân đội 2: khi 2A (seat 1) hồi sinh quái của 1B (seat 2) từ Mộ lên sân đội 2, controller phải là 1 (2A), và khi đội 1 đánh nó -> trừ LP của 2A chứ KHÔNG trừ 1B!
    const stolenCard = st.players[2].grave.shift();
    const evsRev = [];
    specialSummonTagCard(st, 1, stolenCard, 'grave', 'ATK', evsRev);
    assert.equal(stolenCard.controller, 1, 'Quái do 2A triệu hồi lên sân đội 2 phải có controller=1 (2A)');
    assert.equal(stolenCard.owner, 2, 'Chủ sở hữu gốc vẫn là 1B để về đúng Mộ khi bị phá');

    st = dispatchTag(st, { type: 'CHANGE_PHASE', player: 2, phase: 'EP' }).nextState;
    st = dispatchTag(st, { type: 'CHANGE_PHASE', player: 3, phase: 'EP' }).nextState;
    st = dispatchTag(st, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).nextState;
    const fusMon = st.teams[0].monsters.find(Boolean);
    const atkStolen = getTagLegalActions(st, 0).find((a) => a.type === 'DECLARE_ATTACK' && a.attackerUid === fusMon.uid && a.targetUid === stolenCard.uid);
    assert.equal(atkStolen.targetPlayer, 1, 'Tấn công quái đang do 2A điều khiển phải nhắm vào targetPlayer=1 (2A), không phải 1B');
    const atkRes = dispatchTag(st, atkStolen);
    st = atkRes.nextState;
    while (st.pending?.type === 'CHAIN_RESPONSE') {
      const rSeat = [st.pending.respondingTeam, st.pending.respondingTeam + 2].find((s) => !st.players[s].eliminated);
      st = dispatchTag(st, { type: 'PASS_CHAIN', player: rSeat }).nextState;
    }
    assert.ok(st.players[1].lp < 8000, 'Sát thương giao chiến phải trừ vào LP của 2A (người điều khiển)');
    assert.equal(st.players[2].lp, 8000, 'Đồng đội 1B không bị trừ LP oan');
    assert.ok(st.players[2].grave.some((c) => c.uid === stolenCard.uid), 'Khi bị phá, quái bay về đúng Mộ của chủ gốc 1B');
  });

  test('Đợt D #3: VFX dùng chung 1vs1/2vs2 (tốc độ x1/x2/x4, banner 1A/1B/2A/2B, âm thanh, SELECT_OPPONENT & loại kỳ thủ)', () => {
    assert.deepEqual(ANIM_SPEEDS, [1, 2, 4]);
    assert.equal(nextAnimSpeed(1), 2);
    assert.equal(nextAnimSpeed(2), 4);
    assert.equal(nextAnimSpeed(4), 1);

    const steps2v2 = classifyAnimationSteps([
      { type: 'TURN_START', turn: 3, active: 2 },
      { type: 'PHASE_CHANGE', phase: 'BP', active: 1 },
      { type: 'CARD_DRAWN', player: 2 },
      { type: 'MONSTER_SUMMONED', player: 2, team: 0, slot: 5, cardUid: 'tc_9', cardId: 'le_loi', position: 'ATK', faceUp: true },
      { type: 'MONSTER_DESTROYED', player: 1, owner: 2, team: 1, slot: 0, cardUid: 'tc_8', cardId: 'da_tuong' },
      { type: 'LP_CHANGED', player: 3, before: 8000, lp: 5500, delta: -2500 },
      { type: 'PLAYER_ELIMINATED', player: 3, reason: 'LP_ZERO' },
      { type: 'GAME_OVER', winner: 0, reason: 'LP_ZERO' }
    ], 0, { is2v2: true });
    assert.equal(steps2v2.find((s) => s.kind === 'TURN_BANNER')?.seat, '1B');
    assert.equal(steps2v2.find((s) => s.kind === 'TURN_BANNER')?.isAlly, true, 'Lượt đồng đội 1B màu đội mình (xanh)');
    assert.equal(steps2v2.find((s) => s.kind === 'PHASE_BANNER')?.isAlly, false, 'Pha của 2A màu đối thủ (đỏ)');
    assert.equal(steps2v2.find((s) => s.kind === 'DESTROY')?.owner, 2, 'Quái bị phá giữ đúng owner=2 (1B) để bay về Mộ 1B');
    assert.equal(steps2v2.find((s) => s.kind === 'GAME_OVER')?.isWin, true);
    assert.ok(mapEventsToSounds([{ type: 'GAME_OVER', winner: 0 }], 2, true).includes('win'), 'Đồng đội seat 2 (Team 0) nghe nhạc thắng khi Team 0 thắng');

    // SELECT_OPPONENT & Loại kỳ thủ
    let st = makeTag([['hoa_cong_pha_trai'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet']]);
    st.teams[1].field = Object.assign(createCardInstance('rung_lam_son', 1, 'opp_f1'), { faceUp: true, controller: 1 });
    st = dispatchTag(st, getTagLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === st.players[0].hand[0].uid)).nextState;
    st = dispatchTag(st, { type: 'SELECT_TARGET', player: 0, targetUid: 'opp_f1' }).nextState;
    assert.equal(st.pending?.type, 'SELECT_OPPONENT');
    st = dispatchTag(st, { type: 'SELECT_OPPONENT', player: 0, targetPlayer: 3 }).nextState;
    assert.equal(st.players[3].lp, 7900);

    const evs = [];
    eliminateTagPlayer(st, 1, evs, 'LP_ZERO');
    assert.equal(st.players[1].eliminated, true);
    assert.equal(st.winner, null);
    eliminateTagPlayer(st, 3, evs, 'LP_ZERO');
    assert.equal(st.winner, 0);

    const stYield = makeTag([['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet']]);
    stYield.players[0].seatType = 'human'; stYield.players[2].seatType = 'ai';
    stYield.pending = { type: 'CHAIN_RESPONSE', respondingTeam: 0 };
    assert.equal(shouldAiYieldToHumanTeammate(stYield, 2), true);
  });

  test('Đợt D #4: Phòng 2vs2 Firebase (mã chuẩn TAGxxxxx, phân quyền views/$uid, báo lỗi thật, Co-op/PvP sync & 4 AI không treo)', async () => {
    assert.equal(normalizeTagRoomCode('  tag7k4m9 '), 'TAG7K4M9');
    assert.equal(normalizeTagRoomCode('7k4m9'), 'TAG7K4M9');
    assert.equal(isValidTagRoomCode('TAG7K4M9'), true);
    assert.equal(isValidTagRoomCode('TAG0O1I9'), false, 'Cấm ký tự dễ nhầm 0/O/1/I');

    const db = createMemoryTagDb({ enforceRules: true });
    const hostClient = db.forUser('uid_host');
    const mateClient = db.forUser('uid_mate');
    const created = await createTagRoom(hostClient, { subMode: 'tag_coop', hostName: 'Long', hostDeck: STARTER_DECK, aiDifficulty: 'medium', startingPlayer: 0 });
    assert.equal(created.roomId.length, TAG_ROOM_CODE_LENGTH);
    assert.ok(created.roomId.startsWith(TAG_ROOM_PREFIX));

    const parsed = parseTagUrlParams(`${created.inviteUrl}#resume=${created.resumeToken}`);
    assert.equal(parsed.roomId, created.roomId);
    assert.equal(parsed.valid, true);
    assert.equal(parsed.resumeToken, created.resumeToken);

    // Không tìm thấy phòng phải báo đúng mã; lỗi permission-denied KHÔNG được gộp thành "không tìm thấy"
    let errNotFound = '';
    try { await joinTagRoom(mateClient, { roomId: 'TAG99999', playerName: 'Ban', playerDeck: STARTER_DECK }); }
    catch (e) { errNotFound = e.message; }
    assert.ok(errNotFound.includes('TAG99999'), 'Phải báo không tìm thấy đúng mã');

    let errPerm = '';
    const brokenDb = { getUid: () => 'u', async get() { throw new Error('PERMISSION_DENIED'); } };
    try { await joinTagRoom(brokenDb, { roomId: created.roomId, playerName: 'Ban', playerDeck: STARTER_DECK }); }
    catch (e) { errPerm = e.message; }
    assert.ok(/từ chối quyền|permission/i.test(errPerm), 'Lỗi PERMISSION_DENIED phải hiện rõ, không gộp thành không tìm thấy');

    // Đồng đội vào ghế 2 (1B) & thử đọc view của host -> PHẢI bị chặn PERMISSION_DENIED!
    const mate = await joinTagRoom(mateClient, { roomId: created.roomId, playerName: 'BanCoop', playerDeck: STARTER_DECK });
    assert.equal(mate.seat, 2);
    const recon = await joinTagRoom(mateClient, { roomId: created.roomId, resumeToken: mate.resumeToken });
    assert.equal(recon.reconnected, true);

    // Chạy phiên sync online Host + Guest nhận cùng seq & masked views!
    const hostViews = [], mateViews = [];
    const hostSess = createTagOnlineSession({ transport: hostClient, roomId: created.roomId, seat: 0, role: 'host', onViewUpdate: (v) => hostViews.push(v) });
    const mateSess = createTagOnlineSession({ transport: mateClient, roomId: created.roomId, seat: 2, role: 'guest', onViewUpdate: (v) => mateViews.push(v) });
    await hostSess.startMatch();
    assert.equal(hostViews.length, 1);
    assert.equal(mateViews.length, 1);
    assert.equal(Boolean(hostViews[0].state.players[2].hand[0].id), true, 'View Host thấy trực tiếp tay đồng đội 1B');
    assert.equal(Boolean(mateViews[0].state.players[0].hand[0].id), true, 'View đồng đội thấy trực tiếp tay Host 1A');
    assert.equal(hostViews[0].state.players[1].hand[0].hidden, true, 'View Host ẩn tay đối thủ 2A');
    assert.equal(mateViews[0].state.players[3].hand[0].hidden, true, 'View đồng đội ẩn tay đối thủ 2B');

    let blockedCrossRead = false;
    try { await mateClient.get(`tagRooms/${created.roomId}/views/uid_host`); } catch { blockedCrossRead = true; }
    assert.equal(blockedCrossRead, true, 'Guest không được đọc views/$uid của người chơi khác');

    await hostSess.sendAction({ type: 'CHANGE_PHASE', player: 0, phase: 'EP' });
    assert.equal(mateViews.length, 2, 'Guest nhận đồng bộ ngay sau hành động Host');
    hostSess.destroy(); mateSess.destroy();

    // Mô phỏng 4 AI tự đấu 2vs2 không treo
    const decks = [0, 1, 2, 3].map((i) => buildAIDeckByDifficulty('medium', 900 + i * 17));
    let sim = createTagGame({ seed: 901, decks, startingPlayer: 0, seatTypes: ['ai', 'ai', 'ai', 'ai'] }).state;
    for (let step = 0; step < 40 && sim.winner === null; step++) {
      let actor = sim.pending?.type === 'CHAIN_RESPONSE'
        ? [sim.pending.respondingTeam, sim.pending.respondingTeam + 2].find((s) => !sim.players[s].eliminated)
        : (sim.pending?.player ?? sim.active);
      const act = chooseTagAiAction(sim, actor, 'medium');
      assert.ok(act && validateTagAction(sim, act).valid);
      sim = dispatchTag(sim, act).nextState;
    }
    assert.ok(sim.turn >= 4);
    assert.equal(await stepHostTagAi(hostClient, created.roomId, hostSess.getFullState(), 'medium', 3), null, 'Chưa tới lượt AI ghế 3 phải trả null');
    const aiStep1 = await stepHostTagAi(hostClient, created.roomId, hostSess.getFullState(), 'medium', 1);
    assert.equal(aiStep1?.ok, true, 'Tới lượt AI ghế 1 trong Co-op thì Host tự chạy được nước đi hợp lệ');
  });

  test('Phần 1 #5: Phòng 2vs2 PvP 4 Người (không tự điền AI), Co-op 2P vs 2AI, lỗi lưu phòng, rời/hủy phòng & dán link mời', async () => {
    assert.equal(normalizeTagRoomCode('https://imperialartcard.web.app/?mode=tag&room=tag7k4m9'), 'TAG7K4M9');
    const db = createMemoryTagDb({ enforceRules: true });
    const h = db.forUser('pvp_host'), g1 = db.forUser('pvp_g1'), g2 = db.forUser('pvp_g2'), g3 = db.forUser('pvp_g3'), g4 = db.forUser('pvp_g4');

    // PvP 4 người: tạo phòng CHỈ có ghế 0, 3 ghế còn lại trống (tuyệt đối KHÔNG tự điền AI)
    const pvp = await createTagRoom(h, { subMode: 'tag_pvp', hostName: 'Host1A', hostDeck: STARTER_DECK });
    const seatsInit = await h.get(`tagRooms/${pvp.roomId}/seats`);
    assert.equal(Object.keys(seatsInit).length, 1, 'PvP 4P chỉ có ghế 0 ban đầu');
    assert.equal(seatsInit[1], undefined); assert.equal(seatsInit[2], undefined); assert.equal(seatsInit[3], undefined);
    let errNotEnough = '';
    try { await startTagRoomMatch(h, pvp.roomId); } catch (e) { errNotEnough = e.message; }
    assert.ok(/Chưa đủ người chơi/i.test(errNotEnough), 'Không cho bắt đầu PvP khi thiếu người thật');

    // 3 người thật lần lượt vào ghế 2 (1B), 1 (2A), 3 (2B); người thứ 5 bị từ chối đủ chỗ
    assert.equal((await joinTagRoom(g1, { roomId: pvp.roomId, playerName: 'P1B', playerDeck: STARTER_DECK })).seat, 2);
    assert.equal((await joinTagRoom(g2, { roomId: pvp.roomId, playerName: 'P2A', playerDeck: STARTER_DECK })).seat, 1);
    assert.equal((await joinTagRoom(g3, { roomId: pvp.roomId, playerName: 'P2B', playerDeck: STARTER_DECK })).seat, 3);
    let errFull = '';
    try { await joinTagRoom(g4, { roomId: pvp.roomId, playerName: 'Extra', playerDeck: STARTER_DECK }); } catch (e) { errFull = e.message; }
    assert.ok(/đã đủ người chơi/i.test(errFull));

    // Khách rời ghế 3 -> ghế 3 trống trở lại -> g4 vào thế chỗ -> bắt đầu thành công với đủ 4 người thật
    await leaveTagRoom(g3, pvp.roomId, 3, false);
    assert.equal((await joinTagRoom(g4, { roomId: pvp.roomId, playerName: 'P2B_New', playerDeck: STARTER_DECK })).seat, 3);
    const started = await startTagRoomMatch(h, pvp.roomId);
    assert.deepEqual(started.state.players.map((p) => p.seatType), ['human', 'human', 'human', 'human']);

    // Sau khi trận đã playing -> khách mới không được vào & rules chặn ghi ghế mới
    let errStarted = '';
    try { await joinTagRoom(g3, { roomId: pvp.roomId, playerName: 'Late', playerDeck: STARTER_DECK }); } catch (e) { errStarted = e.message; }
    assert.ok(/đã bắt đầu/i.test(errStarted));

    // Co-op: tạo phòng có ghế 0 (human) + ghế 1, 3 (AI) + ghế 2 trống; lỗi ghi Firebase phải ném lỗi thật (không trả mã)
    const coop = await createTagRoom(h, { subMode: 'tag_coop', hostName: 'CoopHost', hostDeck: STARTER_DECK });
    const coopSeats = await h.get(`tagRooms/${coop.roomId}/seats`);
    assert.equal(coopSeats[0].seatType, 'human');
    assert.equal(coopSeats[1].seatType, 'ai'); assert.equal(coopSeats[3].seatType, 'ai');
    assert.equal(coopSeats[2], undefined, 'Ghế 1B phải trống chờ đồng đội thật');
    await leaveTagRoom(h, coop.roomId, 0, true);
    let errClosed = '';
    try { await joinTagRoom(g1, { roomId: coop.roomId, playerName: 'LateAlly', playerDeck: STARTER_DECK }); } catch (e) { errClosed = e.message; }
    assert.ok(/đã bị chủ phòng hủy/i.test(errClosed));

    const failWriteDb = { getUid: () => 'u1', async set() { throw new Error('PERMISSION_DENIED'); }, async get() { return null; } };
    let errWrite = '';
    try { await createTagRoom(failWriteDb, { subMode: 'tag_pvp', hostName: 'X', hostDeck: STARTER_DECK }); } catch (e) { errWrite = e.message; }
    assert.ok(/từ chối quyền|permission/i.test(errWrite), 'Lỗi ghi khi tạo phòng phải hiện rõ và không trả mã phòng');
  });
}
