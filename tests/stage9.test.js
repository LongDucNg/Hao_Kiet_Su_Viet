// Bộ kiểm thử Giai đoạn 9: Phòng Online 6 ký tự, hạn 24h, đồng bộ Host-Guest, chống gian lận & Reconnect

import { PRESET_DECKS, STARTER_DECK } from '../js/data/decks.js';
import { createCardInstance } from '../js/engine/state.js';
import { createInitialState } from '../js/engine/actions.js';
import { executeEffectOp } from '../js/engine/effects.js';
import { createMemoryStorage, getUnlockedSummary, loadProfile, saveProfile } from '../js/storage.js';
import {
  ROOM_CODE_LENGTH, ROOM_TTL_MS, createMemoryDatabase,
  generateRoomCode, isRoomExpired, isValidRoomCode, validateJoinRoom
} from '../js/net/room.js';
import { createOnlineGuestSession, createOnlineHostSession } from '../js/net/sync.js';

export function registerStage9Tests(test, assert) {
  test('Online Room: mã phòng 6 ký tự hợp lệ, hết hạn sau 24 giờ và từ chối người thứ 3', () => {
    const code = generateRoomCode(2026);
    assert.equal(code.length, ROOM_CODE_LENGTH, 'Mã phòng phải đúng 6 ký tự');
    assert.ok(isValidRoomCode(code), 'Mã sinh ra phải hợp lệ');
    assert.equal(isValidRoomCode('ABC'), false, 'Từ chối mã quá ngắn');
    assert.equal(isValidRoomCode('000OOO'), false, 'Từ chối ký tự dễ nhầm 0/O');

    const t0 = 1_700_000_000_000;
    const meta = { hostUid: 'u_host', guestUid: 'u_guest', createdAt: t0, expiresAt: t0 + ROOM_TTL_MS };
    assert.equal(isRoomExpired(meta, t0 + ROOM_TTL_MS - 1000), false, 'Chưa hết hạn trước 24h');
    assert.equal(isRoomExpired(meta, t0 + ROOM_TTL_MS + 1), true, 'Phải hết hạn sau 24h');
    assert.equal(validateJoinRoom(meta, 'u_other', t0 + 1000).ok, false, 'Từ chối người thứ 3');
    assert.equal(validateJoinRoom(meta, 'u_guest', t0 + 1000).reconnect, true, 'Guest cũ được kết nối lại');
    assert.equal(validateJoinRoom(meta, 'u_guest', t0 + ROOM_TTL_MS + 10).ok, false, 'Không vào được phòng quá hạn 24h');
  });

  test('Online Sync & Bảo mật: Host chạy Engine, Guest không đọc được tay/úp của Host, chống giả mạo lượt và Reconnect', async () => {
    const db = createMemoryDatabase();
    const hostTransport = db.forUser('uid_host_01');
    const guestTransport = db.forUser('uid_guest_02');

    let hostView = null;
    let guestView = null;
    let clock = 1_700_000_000_000;
    const nowFn = () => (clock += 50);

    const host = await createOnlineHostSession({
      transport: hostTransport,
      code: 'HKSV26',
      hostDeck: STARTER_DECK,
      startingPlayer: 0,
      seed: 4242,
      nowFn,
      onViewUpdate: (v) => { hostView = v; }
    });

    const guest = await createOnlineGuestSession({
      transport: guestTransport,
      code: 'hksv26',
      guestDeck: PRESET_DECKS.co_loa,
      nowFn,
      onViewUpdate: (v) => { guestView = v; }
    });

    // Đợi microtask đồng bộ
    await new Promise((r) => setTimeout(r, 15));

    assert.ok(hostView && guestView, 'Cả Host và Guest đều phải nhận được view sau khi vào phòng');
    assert.equal(hostView.seat, 0);
    assert.equal(guestView.seat, 1);

    // KIỂM TRA BẢO MẬT TRANG 5: Guest tuyệt đối không đọc được bài tay Host, deck Host, hostState hay views của Host!
    assert.ok(guestView.state.players[0].hand.every((c) => c.hidden === true && !c.id), 'Guest KHÔNG được thấy id bài tay Host');
    assert.ok(guestView.state.players[0].deck.every((c) => c.hidden === true && !c.id), 'Guest KHÔNG được thấy bộ bài Host');
    assert.ok(guestView.state.players[1].hand.every((c) => !c.hidden && Boolean(c.id)), 'Guest thấy rõ bài tay của chính mình');

    let blockedHostState = false;
    try { await guestTransport.get('rooms/HKSV26/hostState'); } catch { blockedHostState = true; }
    assert.ok(blockedHostState, 'Guest phải bị chặn đọc rooms/{code}/hostState');

    let blockedHostView = false;
    try { await guestTransport.get('rooms/HKSV26/views/uid_host_01'); } catch { blockedHostView = true; }
    assert.ok(blockedHostView, 'Guest phải bị chặn đọc views của Host');

    const metaSeenByGuest = await guestTransport.get('rooms/HKSV26/meta');
    assert.equal(metaSeenByGuest.hostDeck, undefined, 'meta KHÔNG được lộ danh sách hostDeck cho Guest');

    let blockedTamper = false;
    try { await guestTransport.update('rooms/HKSV26/meta', { startingPlayer: 1 }); } catch { blockedTamper = true; }
    assert.ok(blockedTamper, 'Guest phải bị chặn sửa meta.startingPlayer');

    // Guest cố giả mạo gửi hành động với player: 0 ở lượt của Host -> phải bị Host từ chối, trạng thái không đổi
    const seqBeforeSpoof = hostView.seq;
    await guest.sendAction({ type: 'CHANGE_PHASE', player: 0, phase: 'EP' });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(hostView.seq, seqBeforeSpoof, 'Hành động sai lượt/giả mạo của Guest phải bị từ chối');

    // Host thực hiện úp 1 quái hoặc kết thúc lượt hợp lệ -> Guest nhận view mới nhưng bài úp của Host vẫn bị che
    const setAct = hostView.legalActions.find((a) => a.type === 'NORMAL_SET');
    if (setAct) {
      await host.sendAction(setAct);
      await new Promise((r) => setTimeout(r, 15));
      const hostMonsterSeenByGuest = guestView.state.players[0].monsters.find(Boolean);
      assert.ok(hostMonsterSeenByGuest && hostMonsterSeenByGuest.hidden === true && !hostMonsterSeenByGuest.id,
        'Quái úp của Host phải bị che kín trong view của Guest');
    }

    const epAct = hostView.legalActions.find((a) => a.type === 'CHANGE_PHASE' && a.phase === 'EP');
    await host.sendAction(epAct);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(guestView.state.active, 1, 'Sang lượt Guest (seat 1) đồng bộ sang cả 2 phía');

    // Reconnect: Guest ngắt kết nối và vào lại đúng mã phòng HKSV26 -> nhận lại đúng trạng thái hiện tại!
    guest.destroy();
    let reconnectedView = null;
    const guest2 = await createOnlineGuestSession({
      transport: guestTransport,
      code: 'HKSV26',
      guestDeck: PRESET_DECKS.co_loa,
      nowFn,
      onViewUpdate: (v) => { reconnectedView = v; }
    });
    await new Promise((r) => setTimeout(r, 15));
    assert.ok(reconnectedView, 'Guest reconnect phải nhận ngay view hiện tại');
    assert.equal(reconnectedView.state.active, 1, 'Trạng thái sau reconnect khớp nguyên vẹn');

    // Guest thực hiện hành động hợp lệ sau reconnect
    const guestEp = reconnectedView.legalActions.find((a) => a.type === 'CHANGE_PHASE' && a.phase === 'EP');
    await guest2.sendAction(guestEp);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(hostView.state.turn, 3, 'Host nhận & xử lý hành động của Guest sau reconnect');

    host.destroy();
    guest2.destroy();
  });

  test('Nghiệm thu Trang 5 & Bảo toàn tiến trình: Equip tự hủy khi quái úp xuống và Online Deck không mở khóa lậu bài Offline', () => {
    // 1. Equip tự rời sân vào Mộ khi quái mang trang bị bị úp xuống (changePosition to: SET)
    const state = createInitialState({ seed: 999, decks: [STARTER_DECK, PRESET_DECKS.co_loa], startingPlayer: 0 });
    const mon = createCardInstance('nghia_quan_lam_son', 0, 'eq_test_m1');
    mon.faceUp = true; mon.position = 'ATK';
    const eq = createCardInstance('thuan_thien_kiem', 0, 'eq_test_s1');
    eq.faceUp = true; eq.equipTargetUid = mon.uid;
    mon.equips = [eq.uid];
    state.players[0].monsters[0] = mon;
    state.players[0].spells[0] = eq;

    const events = [];
    executeEffectOp(state, { player: 1, cardUid: 'src', targets: [mon.uid] }, { op: 'changePosition', to: 'SET' }, events);
    assert.equal(state.players[0].monsters[0].faceUp, false, 'Quái phải chuyển sang trạng thái úp');
    assert.equal(state.players[0].spells[0], null, 'Trang bị phải rời ô Phép khi quái bị úp xuống');
    assert.ok(state.players[0].grave.some((c) => c.uid === eq.uid), 'Trang bị phải vào Mộ');
    assert.ok(events.some((e) => e.type === 'EQUIP_DESTROYED'), 'Phải phát sự kiện EQUIP_DESTROYED');

    // 2. Lưu onlineDeck chứa bài chưa mở khóa (PRESET_DECKS.tay_son) không làm tăng ownedCounts Offline
    const store = createMemoryStorage();
    const prof = loadProfile(store);
    const beforeUnlocked = getUnlockedSummary(prof).totalCopies;
    saveProfile({ ...prof, onlineDeck: PRESET_DECKS.tay_son }, store);
    const afterProf = loadProfile(store);
    assert.equal(getUnlockedSummary(afterProf).totalCopies, beforeUnlocked, 'Lưu bộ Online 166 lá không được tự mở khóa bài Offline');
    assert.equal(afterProf.onlineDeck.id, PRESET_DECKS.tay_son.id, 'Bộ bài Online vẫn được lưu riêng đầy đủ');
  });
}
