// Kiểm thử GĐ5 Firebase RTDB: Link mời ?mode=multi&room, #resume token, Oẳn tù tì 30s, Đồng hồ 90s+180s & Chat

import { PRESET_DECKS, STARTER_DECK } from '../js/data/decks.js';
const CO_LOA_DECK = PRESET_DECKS.co_loa;
import { createRandomSeed } from '../js/engine/rng.js';
import { createGame } from '../js/engine/actions.js';
import { createMemoryDatabase, formatFirebaseError } from '../js/net/room.js';
import { createOnlineGuestSession, createOnlineHostSession } from '../js/net/sync.js';
import {
  attachRoomExtras, buildInviteUrl, generateResumeToken, hashDeck,
  parseRoomUrlParams, resolveRpsRound
} from '../js/net/firebaseDuelSync.js';

export function registerRefactorStage5Tests(test, assert) {
  test('GĐ5 Link mời, #resume token & Oẳn tù tì (RPS): phân tích URL và luật thắng/thua/hòa chuẩn', () => {
    const url = buildInviteUrl('hksv99', 'https://imperialartcard.web.app/index.html');
    assert.ok(url.includes('?mode=multi&room=HKSV99'), `Link mời chưa chuẩn: ${url}`);

    const parsed = parseRoomUrlParams('https://imperialartcard.web.app/?mode=multi&room=HKSV99#resume=tok12345');
    assert.equal(parsed.mode, 'multi');
    assert.equal(parsed.roomCode, 'HKSV99');
    assert.equal(parsed.resumeToken, 'tok12345');

    assert.equal(generateResumeToken(77).length, 16);
    assert.ok(hashDeck(STARTER_DECK).startsWith('dk_'));

    assert.equal(resolveRpsRound('rock', 'scissors'), 0);
    assert.equal(resolveRpsRound('paper', 'rock'), 0);
    assert.equal(resolveRpsRound('scissors', 'paper'), 0);
    assert.equal(resolveRpsRound('rock', 'paper'), 1);
    assert.equal(resolveRpsRound('rock', 'rock'), 'DRAW');
  });

  test('GĐ5 Đồng bộ đầy đủ: RPS 30s (hòa -> đấu lại -> chọn lượt), Đồng hồ 90s/180s, Chat và bảo mật rpsChoices/p1', async () => {
    const db = createMemoryDatabase();
    const tHost = db.forUser('u_host_5');
    const tGuest = db.forUser('u_guest_5');
    let clockNow = 1_700_000_000_000;
    const nowFn = () => (clockNow += 100);

    let hostView = null, guestView = null, latestRps = null, latestClock = null, guestChat = [];
    let guestArrived = false;

    const host = await createOnlineHostSession({
      transport: tHost, code: 'VN2345', hostDeck: STARTER_DECK, deferStart: true, seed: 505, nowFn,
      onViewUpdate: (v) => { hostView = v; },
      onGuestJoined: () => { guestArrived = true; }
    });
    const hostExtras = attachRoomExtras({
      transport: tHost, code: host.code, role: 'host', playerName: 'Chủ phòng', deck: STARTER_DECK, nowFn,
      onRpsChange: (r) => { latestRps = r; }
    });

    const guest = await createOnlineGuestSession({
      transport: tGuest, code: 'VN2345', guestDeck: CO_LOA_DECK, nowFn,
      onViewUpdate: (v) => { guestView = v; }
    });
    const guestExtras = attachRoomExtras({
      transport: tGuest, code: guest.code, role: 'guest', playerName: 'Khách', deck: CO_LOA_DECK, nowFn,
      onClockChange: (c) => { latestClock = c; },
      onChatMessages: (m) => { guestChat = m; }
    });

    await new Promise((r) => setTimeout(r, 15));
    assert.ok(guestArrived, 'Host phải nhận sự kiện onGuestJoined khi deferStart = true');
    assert.equal(hostView, null, 'Chưa phát bài trước khi Oẳn tù tì chọn lượt xong');

    // Khởi tạo RPS vòng 1: hòa rock vs rock -> tự tăng lên vòng 2
    await hostExtras.initRps();
    await hostExtras.submitRpsChoice('rock', 1);

    // Bảo mật: Guest KHÔNG được đọc rpsChoices/p1 của Host trước khi kết thúc!
    let blockedRpsPeek = false;
    try { await tGuest.get('rooms/VN2345/rpsChoices/p1'); } catch { blockedRpsPeek = true; }
    assert.ok(blockedRpsPeek, 'Guest phải bị chặn nhìn trộm nước Oẳn tù tì của Host');

    await guestExtras.submitRpsChoice('rock', 1);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(latestRps?.round, 2, 'Hòa Oẳn tù tì phải tự chuyển sang vòng 2');
    assert.equal(latestRps?.winner, null);

    // Vòng 2: Host chọn paper, Guest chọn rock -> Host thắng (0) và chọn đi trước
    await hostExtras.submitRpsChoice('paper', 2);
    await guestExtras.submitRpsChoice('rock', 2);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(latestRps?.winner, 0, 'Host chọn Bao thắng Búa của Guest');

    await host.startGameWithStarter(0);
    await hostExtras.syncClock(0, true);
    await hostExtras.sendChat('Chúc bạn đấu vui!');
    await guestExtras.sendChat('Bắt đầu thôi!');
    await new Promise((r) => setTimeout(r, 15));

    assert.ok(hostView && guestView, 'Sau khi chọn lượt, cả 2 bên nhận góc nhìn ván đấu');
    assert.equal(latestClock?.players?.[0]?.turnRemainingSec, 180, 'Đồng hồ lượt đồng bộ 180s (3:00)');
    assert.equal(guestChat.length, 2, 'Chat trong trận đồng bộ đủ 2 tin nhắn');
    assert.equal(guestChat[0].isSelf, false);
    assert.equal(guestChat[1].isSelf, true);

    // Chuyển sang lượt Guest (seat 1) rồi kiểm tra claimTimeout(1) xử đúng Host thắng (winner === 0)
    const hostEp = hostView.legalActions.find((a) => a.type === 'CHANGE_PHASE' && a.phase === 'EP');
    await host.sendAction(hostEp);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(hostView.state.active, 1, 'Đã sang lượt Guest');
    await host.claimTimeout(1);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(hostView.state.winner, 0, 'Guest hết giờ phải xử Host (0) chiến thắng');
    assert.equal(hostView.state.winReason, 'TIMEOUT');

    hostExtras.destroy(); guestExtras.destroy(); host.destroy(); guest.destroy();
  });

  test('Online RTDB Hotfix: mô phỏng Firebase lọc khóa null/mảng rỗng (RPS + Chặn trùng tab + Đầu hàng Online)', async () => {
    const prevHref = typeof window !== 'undefined' && window.location ? (window.location.pathname + window.location.search + window.location.hash) : null;
    try {
    const db = createMemoryDatabase({ simulateRtdb: true });
    const tHost = db.forUser('u_rtdb_host');
    const tGuest = db.forUser('u_rtdb_guest');
    let clockNow = 1_700_100_000_000;
    const nowFn = () => (clockNow += 100);

    let hostView = null, guestView = null, rpsState = null;
    const host = await createOnlineHostSession({
      transport: tHost, code: 'RTDB26', hostDeck: STARTER_DECK, deferStart: true, nowFn,
      onViewUpdate: (v) => { hostView = v; }
    });
    const hostExtras = attachRoomExtras({
      transport: tHost, code: 'RTDB26', role: 'host', deck: STARTER_DECK, nowFn,
      onRpsChange: (r) => { rpsState = r; }
    });

    // Chặn lỗi trùng trình duyệt khi Host bấm Vào phòng bằng chính mã phòng đang chờ
    let blockedSameTab = false;
    try {
      await createOnlineGuestSession({ transport: tHost, code: 'RTDB26', guestDeck: CO_LOA_DECK, allowSelfReconnect: false, nowFn });
    } catch { blockedSameTab = true; }
    assert.ok(blockedSameTab, 'Phải cảnh báo khi cùng UID cố vào chính phòng đang chờ của mình');

    // Guest vào phòng với bộ bài có mảng extra/side rỗng (Firebase RTDB sẽ xóa 2 mảng rỗng này)
    const strippedDeck = { ...CO_LOA_DECK, extra: [], side: [] };
    const guest = await createOnlineGuestSession({
      transport: tGuest, code: 'RTDB26', guestDeck: strippedDeck, nowFn,
      onViewUpdate: (v) => { guestView = v; }
    });
    const guestExtras = attachRoomExtras({ transport: tGuest, code: 'RTDB26', role: 'guest', deck: strippedDeck, nowFn });

    // RPS phải hoạt động dù RTDB đã xóa trường winner: null -> undefined
    await hostExtras.initRps();
    assert.equal(rpsState?.winner, undefined, 'RTDB thật phải lược bỏ khóa winner: null thành undefined');
    await hostExtras.submitRpsChoice('rock', 1);
    await guestExtras.submitRpsChoice('paper', 1);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(rpsState?.winner, 1, 'Host phải chấm thắng cho Guest (1) ngay cả khi winner ban đầu là undefined');

    await host.startGameWithStarter(1);
    await new Promise((r) => setTimeout(r, 15));
    assert.ok(hostView && guestView, 'Cả 2 người chơi phải nhận ván đấu sau RPS trên RTDB thật');
    assert.equal(hostView.state.active, 1, 'Guest thắng RPS chọn đi trước phải là người đi lượt 1');

    // Guest đầu hàng -> cả 2 bên nhận kết quả SURRENDER đúng
    await guest.sendAction({ type: 'SURRENDER', player: 1 });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(hostView.state.winner, 0);
    assert.equal(guestView.state.winner, 0);
    assert.equal(guestView.state.winReason, 'SURRENDER');

    hostExtras.destroy(); guestExtras.destroy(); host.destroy(); guest.destroy();

    // Kết nối lại phòng đã xong (resetForNewGame: true) -> Host về phòng chờ ván mới (KHÔNG quay lại ván cũ)
    let hostView2 = null, hostStatus2 = null;
    const host2 = await createOnlineHostSession({
      transport: tHost, code: 'RTDB26', hostDeck: STARTER_DECK, deferStart: true, resetForNewGame: true, nowFn,
      onViewUpdate: (v) => { hostView2 = v; },
      onStatusChange: (s) => { hostStatus2 = s; }
    });
    assert.equal(hostStatus2?.status, 'waiting', 'Kết nối lại phòng đã xong phải đưa Chủ phòng vào phòng chờ ván mới');
    assert.equal(hostView2, null, 'Phòng chờ ván mới không được nạp lại trạng thái ván cũ');
    host2.destroy();
    } finally {
      if (prevHref !== null && typeof window !== 'undefined' && window.history?.replaceState) window.history.replaceState(null, '', prevHref);
      try { if (typeof localStorage !== 'undefined') { localStorage.removeItem('hksv_resume_RTDB26'); localStorage.removeItem('hksv_resume_VN2345'); } } catch { /* ignore */ }
    }
  });

  test('Xào lại bộ bài mỗi ván mới: createRandomSeed tạo hạt giống khác nhau và chia bài khác nhau', () => {
    const seeds = new Set(Array.from({ length: 8 }, () => createRandomSeed()));
    assert.ok(seeds.size >= 6, `createRandomSeed phải sinh hạt giống mới mỗi ván (nhận ${seeds.size}/8 duy nhất)`);
    const hands = new Set();
    for (const s of seeds) {
      const { state } = createGame({ seed: s, decks: [STARTER_DECK, CO_LOA_DECK], startingPlayer: 0 });
      hands.add(state.players[0].hand.map((c) => c.id).join(','));
    }
    assert.ok(hands.size >= 2, 'Các ván mới phải xào lại bộ bài cho tay khởi đầu khác nhau');
    assert.ok(formatFirebaseError({ code: 'auth/configuration-not-found' }).includes('Anonymous'), 'formatFirebaseError phải nhận diện lỗi auth/configuration-not-found');
  });
}
