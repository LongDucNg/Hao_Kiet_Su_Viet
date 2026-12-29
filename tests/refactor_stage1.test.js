// Kiểm thử Tái cấu trúc GĐ1: validateAction, dispatch -> {nextState, events}, đồng hồ 90s+180s, Mộ phát sáng & bảo toàn mảng RTDB

import { PRESET_DECKS, STARTER_DECK } from '../js/data/decks.js';
const CO_LOA_DECK = PRESET_DECKS.co_loa;
import { createCardInstance } from '../js/engine/state.js';
import { createGame, dispatch, getLegalActions, hasActivatableGraveCard, validateAction } from '../js/engine/actions.js';
import { DEFAULT_RESERVE_SEC, DEFAULT_TURN_SEC, createTurnClock, formatClockSeconds, resetTurnTimer, tickTurnClock } from '../js/engine/clock.js';
import { createMemoryDatabase, formatFirebaseError } from '../js/net/room.js';
import { createOnlineGuestSession, createOnlineHostSession } from '../js/net/sync.js';

export function registerRefactorStage1Tests(test, assert) {
  test('GĐ1 Engine: validateAction & dispatch(state, action) -> { nextState, events } và thắng do hết giờ', () => {
    const { state } = createGame({ seed: 111, decks: [STARTER_DECK, CO_LOA_DECK], startingPlayer: 0 });
    assert.equal(validateAction(state, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).valid, false, 'Sai lượt phải bị từ chối');
    assert.equal(validateAction(state, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).valid, true, 'Nước hợp lệ phải đạt');

    const { nextState, events } = dispatch(state, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' });
    assert.equal(nextState.active, 1, 'dispatch phải trả về nextState sang lượt 2');
    assert.ok(Array.isArray(events) && events.length > 0, 'dispatch phải trả về danh sách events');

    const timeoutRes = dispatch(nextState, { type: 'TIMEOUT_LOSS', player: 1 });
    assert.equal(timeoutRes.nextState.winner, 0, 'Hết giờ của P1 giúp P0 thắng');
    assert.equal(timeoutRes.nextState.winReason, 'TIMEOUT');
    assert.equal(validateAction(timeoutRes.nextState, { type: 'SURRENDER', player: 0 }).reason, 'GAME_OVER');
  });

  test('GĐ1 Đồng hồ lượt: 90s mỗi lượt + 180s dự phòng R, reset đúng khi đổi lượt và hết giờ khi cả hai về 0', () => {
    let clock = createTurnClock();
    assert.equal(clock.players[0].turnRemainingSec, DEFAULT_TURN_SEC);
    assert.equal(clock.players[0].reserveRemainingSec, DEFAULT_RESERVE_SEC);
    assert.equal(formatClockSeconds(90), '1:30');

    // Hết 90s lượt + trừ lấn 30s vào dự phòng R (còn 150s)
    let tick = tickTurnClock(clock, 0, 120);
    assert.equal(tick.timedOut, false);
    assert.equal(tick.clock.players[0].turnRemainingSec, 0);
    assert.equal(tick.clock.players[0].reserveRemainingSec, 150);

    // Đổi lượt: hồi 90s lượt mới nhưng giữ nguyên 150s dự phòng R
    clock = resetTurnTimer(tick.clock, 0);
    assert.equal(clock.players[0].turnRemainingSec, 90);
    assert.equal(clock.players[0].reserveRemainingSec, 150);

    // Chạy hết 90 + 150 = 240s -> hết giờ
    const endTick = tickTurnClock(clock, 0, 240);
    assert.equal(endTick.timedOut, true);
    assert.equal(endTick.clock.players[0].reserveRemainingSec, 0);
  });

  test('GĐ1 Mộ phát sáng: hasActivatableGraveCard bật sáng khi có mục tiêu Mộ hợp lệ', () => {
    const { state } = createGame({ seed: 222, decks: [STARTER_DECK, CO_LOA_DECK], startingPlayer: 0 });
    const deadHero = createCardInstance('nghia_quan_lam_son', 0, 'g1_dead');
    state.players[0].grave.push(deadHero);
    state.players[0].hand = [createCardInstance('hoi_sinh_hao_kiet', 0, 'g1_revive')];

    const actsBefore = getLegalActions(state, 0);
    assert.equal(hasActivatableGraveCard(state, actsBefore, 0), false, 'Chưa vào cửa sổ chọn mục tiêu Mộ');

    const activateRevive = actsBefore.find((a) => a.type === 'ACTIVATE_EFFECT');
    const { nextState } = dispatch(state, activateRevive);
    const actsTarget = getLegalActions(nextState, 0);
    assert.equal(hasActivatableGraveCard(nextState, actsTarget, 0), true, 'Phải phát sáng Mộ khi đang chọn mục tiêu trong Mộ');
  });

  test('Hotfix Firebase RTDB: bảo toàn cấu trúc mảng 5 ô chứa null & action targetUid: null qua JSON packing', async () => {
    const db = createMemoryDatabase();
    let hostView = null, guestView = null;
    const host = await createOnlineHostSession({
      transport: db.forUser('u_h'), hostDeck: STARTER_DECK, seed: 555, onViewUpdate: (v) => { hostView = v; }
    });
    assert.equal(host.code.length, 6, 'Tạo phòng mới không cần get() vẫn sinh mã 6 ký tự');

    const guest = await createOnlineGuestSession({
      transport: db.forUser('u_g'), code: host.code, guestDeck: CO_LOA_DECK, onViewUpdate: (v) => { guestView = v; }
    });
    await new Promise((r) => setTimeout(r, 15));
    assert.ok(hostView && guestView);
    assert.equal(guestView.state.players[0].monsters.length, 5, 'Mảng 5 ô quái chứa null phải nguyên vẹn');
    assert.ok(Array.isArray(guestView.state.players[0].grave), 'Mảng rỗng grave[] phải nguyên vẹn');
    assert.ok(formatFirebaseError({ code: 'auth/operation-not-allowed' }).includes('Anonymous'));
    host.destroy();
    guest.destroy();
  });
}
