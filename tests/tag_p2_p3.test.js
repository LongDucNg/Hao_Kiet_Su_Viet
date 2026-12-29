// Kiểm thử Phần 2 & Phần 3 của 2vs2 Tag Duel: Chain ON/OFF, Đồng hồ 4P, Chat/Clock Online, Hàng đợi sự kiện tuần tự & VFX chuẩn 1vs1

import { STARTER_DECK } from '../js/data/decks.js';
import { getCardDef } from '../js/data/cards.js';
import { createTurnClock, resetTurnTimer, tickTurnClock } from '../js/engine/clock.js';
import { createTagGame, maskTagEventsForPlayer } from '../js/engine/tag_state.js';
import { dispatchTag, getTagLegalActions } from '../js/engine/tag_actions.js';
import { createMemoryTagDb, createTagRoom, joinTagRoom } from '../js/net/tag_sync.js';
import { createTagOnlineSession } from '../js/net/tag_session.js';
import { classifyAnimationSteps } from '../js/ui/animationQueue.js';
import { buildActivateCinemaHtml } from '../js/ui/cinema_vfx.js';
import { buildBossCutinHtml } from '../js/ui/vfx.js';
import { buildCardMenuActions } from '../js/ui/card_menu.js';
import { formatTagLiveAction, isTagViewerInControl } from '../js/ui/tag_slots.js';
import { collectGraveTargetGroups } from '../js/ui/grave_picker.js';
import { primePreAnimationVisuals } from '../js/ui/anim_sync.js';
import { createCardInstance } from '../js/engine/state.js';
import { buildAIDeckByDifficulty } from '../js/ai/deck_builder.js';
import { resolveTagPlayerDeck } from '../js/ui/tag_lobby_modal.js';
import {
  clearActiveDuel, clearActiveTagDuel, createMemoryStorage, loadActiveDuel, loadActiveTagDuel,
  saveActiveDuel, saveActiveTagDuel, setActiveDuelAutoResume, setActiveTagDuelAutoResume
} from '../js/storage.js';
import { validateDeckRules } from '../js/engine/deck_tools.js';

function makeTag(hands, seed = 4040) {
  const pad = Array(15).fill('ky_binh_dai_viet');
  return createTagGame({
    seed, decks: hands.map((h) => ({ main: [...h, ...pad], extra: [] })),
    startingPlayer: 0, initialHandSize: Math.max(...hands.map((h) => h.length), 1),
    skipShuffle: true, seatTypes: ['human', 'human', 'human', 'human']
  }).state;
}

export function registerTagP2P3Tests(test, assert) {
  test('Phần 2 #1: Phản đòn ON/OFF (chainToggle) hoạt động thật trong 2vs2 & Đồng hồ 4 kỳ thủ 90s + R 180s', () => {
    let st = makeTag([['ky_binh_dai_viet'], ['phan_kich_than_toc'], ['nghia_quan_lam_son'], ['cung_thu_co_loa']]);
    // 1A triệu hồi -> sang 2A úp Phản Kích Thần Tốc -> sang 1B -> sang 2B -> về 1A (lượt 5, mở BP)
    st = dispatchTag(st, { type: 'NORMAL_SUMMON', player: 0, cardUid: st.players[0].hand[0].uid }).nextState;
    st = dispatchTag(st, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).nextState;
    st = dispatchTag(st, { type: 'SET_SPELL_TRAP', player: 1, cardUid: st.players[1].hand[0].uid }).nextState;
    st = dispatchTag(st, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).nextState;
    st = dispatchTag(st, { type: 'CHANGE_PHASE', player: 2, phase: 'EP' }).nextState;
    st = dispatchTag(st, { type: 'CHANGE_PHASE', player: 3, phase: 'EP' }).nextState;
    st = dispatchTag(st, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).nextState;

    // Kiểm tra menu đánh trực tiếp 2vs2 hiển thị đủ 2 mục tiêu 2A và 2B
    const mon = st.teams[0].monsters.find(Boolean);
    const menuItems = buildCardMenuActions(mon.uid, getTagLegalActions(st, 0), { cardId: mon.id, is2v2: true });
    assert.ok(menuItems.some((m) => m.label.includes('2A')) && menuItems.some((m) => m.label.includes('2B')), 'Đánh trực tiếp phải chọn được 2A hoặc 2B');

    // Khi Đội 2 (2A & 2B) cùng tắt Phản đòn OFF -> tấn công tự bỏ qua cửa sổ Chain, đánh trúng luôn
    let stOff = dispatchTag(st, { type: 'SET_CHAIN_TOGGLE', player: 1, enabled: false }).nextState;
    stOff = dispatchTag(stOff, { type: 'SET_CHAIN_TOGGLE', player: 3, enabled: false }).nextState;
    const atkAct = getTagLegalActions(stOff, 0).find((a) => a.type === 'DECLARE_ATTACK' && a.targetPlayer === 1);
    const resOff = dispatchTag(stOff, atkAct);
    assert.equal(resOff.nextState.pending, null, 'Chain OFF phải bỏ qua cửa sổ hỏi phản đòn');
    assert.ok(resOff.nextState.players[1].lp < 8000, 'Đòn đánh giải quyết ngay khi Chain OFF');

    // Khi Đội 2 để Chain ON -> tấn công phải mở pending CHAIN_RESPONSE hỏi kích hoạt Phản Kích Thần Tốc
    const resOn = dispatchTag(st, atkAct);
    assert.equal(resOn.nextState.pending?.type, 'CHAIN_RESPONSE', 'Chain ON phải mở cửa sổ phản đòn');

    // Đồng hồ 4 kỳ thủ độc lập
    let clk = createTurnClock({ turnSec: 90, reserveSec: 180, playerCount: 4 });
    assert.equal(clk.players.length, 4);
    clk = tickTurnClock(clk, 2, 30).clock;
    assert.equal(clk.players[2].turnRemainingSec, 60);
    assert.equal(clk.players[0].turnRemainingSec, 90);
    clk = resetTurnTimer(clk, 2);
    assert.equal(clk.players[2].turnRemainingSec, 90);
    const out = tickTurnClock(clk, 3, 270);
    assert.equal(out.timedOut, true, 'Hết 90s lượt + 180s dự phòng phải báo hết giờ');
  });

  test('Phần 2 & 3 #2: 2vs2 Online đồng bộ Chat, Clock, chuỗi sự kiện đúng thứ tự (batchesJson) & không lộ bài úp đối thủ', async () => {
    const db = createMemoryTagDb({ enforceRules: true });
    const h = db.forUser('u_1a'), g1 = db.forUser('u_1b'), g2 = db.forUser('u_2a'), g3 = db.forUser('u_2b'), outsider = db.forUser('u_stranger');
    const room = await createTagRoom(h, { subMode: 'tag_pvp', hostName: '1A', hostDeck: STARTER_DECK });
    await joinTagRoom(g1, { roomId: room.roomId, playerName: '1B', playerDeck: STARTER_DECK });
    await joinTagRoom(g2, { roomId: room.roomId, playerName: '2A', playerDeck: STARTER_DECK });
    await joinTagRoom(g3, { roomId: room.roomId, playerName: '2B', playerDeck: STARTER_DECK });

    const chats2A = [], clocks2A = [], views1A = [], views2A = [];
    const sHost = createTagOnlineSession({ transport: h, roomId: room.roomId, seat: 0, role: 'host', onViewUpdate: (v) => views1A.push(v) });
    const sOpp = createTagOnlineSession({ transport: g2, roomId: room.roomId, seat: 1, role: 'guest', onViewUpdate: (v) => views2A.push(v), onChatUpdate: (m) => chats2A.push(m), onClockUpdate: (c) => clocks2A.push(c) });

    await sHost.startMatch();
    await sHost.syncHostClock(createTurnClock({ playerCount: 4 }));
    assert.ok(clocks2A.length >= 1 && clocks2A[clocks2A.length - 1].players.length === 4, 'Guest 2A nhận đồng bộ đồng hồ 4P');

    await sHost.sendChat('Chào cả 4 kỳ thủ!', '1A');
    assert.ok(chats2A.some((list) => list.some((m) => m.text === 'Chào cả 4 kỳ thủ!' && !m.isSelf)), 'Guest 2A nhận tin nhắn chat từ Host');

    // Người ngoài phòng không được đọc chat hay ghi clock
    let blockedChat = false, blockedClock = false;
    try { await outsider.get(`tagRooms/${room.roomId}/chat`); } catch { blockedChat = true; }
    try { await g2.set(`tagRooms/${room.roomId}/clock`, { players: [] }); } catch { blockedClock = true; }
    assert.equal(blockedChat, true, 'Người ngoài không được đọc chat phòng 2vs2');
    assert.equal(blockedClock, true, 'Guest không được ghi đè đồng hồ phòng');

    // Host úp 1 lá bài rồi sang EP -> 2A nhận đúng thứ tự sự kiện nhưng KHÔNG thấy cardId lá úp của 1A!
    const full = sHost.getFullState();
    const setAct = getTagLegalActions(full, 0).find((a) => a.type === 'SET_SPELL_TRAP' || a.type === 'NORMAL_SET');
    if (setAct) await sHost.sendAction(setAct);
    await sHost.sendAction({ type: 'CHANGE_PHASE', player: 0, phase: 'EP' });

    const all2AEvs = views2A.flatMap((v) => v.recentEvents || []);
    const all1AEvs = views1A.flatMap((v) => v.recentEvents || []);
    assert.equal(all2AEvs.map((e) => e.type).join(','), all1AEvs.map((e) => e.type).join(','), 'Mọi máy phải nhận cùng danh sách & thứ tự loại sự kiện');
    if (setAct) {
      const setEvOpp = all2AEvs.find((e) => e.type === 'CARD_SET');
      assert.ok(setEvOpp, 'Đối thủ vẫn nhận sự kiện úp bài để chạy hiệu ứng úp lưng');
      assert.equal(setEvOpp.cardId, undefined, 'Tuyệt đối không lộ cardId bài úp của đối thủ');
    }
    sHost.destroy(); sOpp.destroy();
  });

  test('Phần 3 #3: Phân loại & dựng HTML VFX đầy đủ (Phép xanh lá, Bẫy hồng tím, Dung hợp, Nghi lễ, Thần Minh, Ngũ Linh & ẩn bài úp)', () => {
    const spellHtml = buildActivateCinemaHtml(getCardDef('hoa_cong_pha_trai'), 'spell', '1A');
    const trapHtml = buildActivateCinemaHtml(getCardDef('phan_kich_than_toc'), 'trap', '2A');
    assert.ok(spellHtml.includes('act-spell') && spellHtml.includes('PHÉP'), 'Phép phải dùng viền xanh lá act-spell & nhãn PHÉP');
    assert.ok(trapHtml.includes('act-trap') && trapHtml.includes('BẪY'), 'Bẫy phải dùng viền hồng tím act-trap & nhãn BẪY');
    assert.ok(buildBossCutinHtml(getCardDef('song_tuong_thuy_chien'), 'FUSION').includes('Dung Hợp'));
    assert.ok(buildBossCutinHtml(getCardDef('thanh_giong'), 'RITUAL').includes('Nghi Lễ'));

    const masked = maskTagEventsForPlayer([
      { type: 'CARD_SET', player: 1, zone: 'spells', slot: 0, cardId: 'phan_kich_than_toc' },
      { type: 'MONSTER_SET', player: 1, zone: 'monsters', slot: 0, cardId: 'da_tuong' },
      { type: 'CARD_DRAWN', player: 1, cardId: 'quang_trung' },
      { type: 'CARD_DRAWN', player: 2, cardId: 'le_loi' }
    ], 0);
    assert.equal(masked[0].cardId, undefined, 'Ẩn lá Phép/Bẫy úp của đối thủ 2A');
    assert.equal(masked[1].cardId, undefined, 'Ẩn Quái úp của đối thủ 2A');
    assert.equal(masked[2].cardId, undefined, 'Ẩn lá rút của đối thủ 2A');
    assert.equal(masked[3].cardId, 'le_loi', 'Cùng phe thấy lá rút của đồng đội 1B');

    const steps = classifyAnimationSteps([
      { type: 'TURN_START', turn: 2, active: 1 },
      { type: 'CARD_SET', player: 1, team: 1, zone: 'spells', slot: 0, cardUid: 'st1' },
      { type: 'MONSTER_SUMMONED', player: 0, team: 0, slot: 0, cardUid: 'g1', cardId: 'tan_vien_son_thanh', faceUp: true },
      { type: 'MONSTER_SUMMONED', player: 2, team: 0, slot: 1, cardUid: 'f1', cardId: 'song_tuong_thuy_chien', method: 'FUSION', faceUp: true },
      { type: 'MONSTER_SUMMONED', player: 0, team: 0, slot: 2, cardUid: 'r1', cardId: 'thanh_giong', method: 'RITUAL', faceUp: true },
      { type: 'CARD_ACTIVATED', player: 0, team: 0, zone: 'spells', slot: 0, cardUid: 's1', cardId: 'hoa_cong_pha_trai' },
      { type: 'CARD_ACTIVATED', player: 1, team: 1, zone: 'spells', slot: 0, cardUid: 't1', cardId: 'phan_kich_than_toc' },
      { type: 'EXODIA_ASSEMBLED', player: 0 },
      { type: 'GAME_OVER', winner: 0, reason: 'EXODIA_VICTORY' }
    ], 0, { is2v2: true });
    assert.deepEqual(steps.map((s) => s.kind), ['TURN_BANNER', 'DECK_SWITCH', 'SET_CARD', 'DIVINE_SUMMON', 'BOSS_CUTIN', 'BOSS_CUTIN', 'ACTIVATE_CARD', 'ACTIVATE_CARD', 'EXODIA_WIN', 'GAME_OVER']);
  });

  test('Phần 2 #4: Tới lượt ai hiện tay & hành động người đó (cùng phe xem trực tiếp, đối thủ khóa chặt & có bước DECK_SWITCH)', () => {
    let st = makeTag([['ky_binh_dai_viet'], ['phan_kich_than_toc'], ['nghia_quan_lam_son'], ['cung_thu_co_loa']]);
    // Lượt 1 của 1A: viewer 0 có quyền điều khiển, viewer 2 (1B) & viewer 1 (2A) không có quyền điều khiển
    assert.equal(isTagViewerInControl(st, getTagLegalActions(st, 0), 0), true);
    assert.equal(isTagViewerInControl(st, getTagLegalActions(st, 2), 2), false);
    assert.equal(isTagViewerInControl(st, getTagLegalActions(st, 1), 1), false);

    // Khi 2A úp bài -> sự kiện đã mask cho 1A không được lộ tên lá bài trong dòng hành động trực tiếp
    const maskedOppSet = maskTagEventsForPlayer([{ type: 'CARD_SET', player: 1, zone: 'spells', slot: 0, cardId: 'phan_kich_than_toc' }], 0);
    const txtOppSet = formatTagLiveAction(maskedOppSet, st);
    assert.ok(txtOppSet.includes('2A') && txtOppSet.includes('úp') && !txtOppSet.includes('Phản Kích'), `Không lộ tên lá úp: ${txtOppSet}`);

    // Khi 2A rút bài -> sự kiện đã mask cho 1A không lộ tên lá bài đối thủ
    const maskedOppDraw = maskTagEventsForPlayer([{ type: 'CARD_DRAWN', player: 1, cardId: 'quang_trung' }], 0);
    assert.equal(maskedOppDraw[0].cardId, undefined);
    const txtOppDraw = formatTagLiveAction(maskedOppDraw, st);
    assert.ok(txtOppDraw.includes('2A') && txtOppDraw.includes('rút') && !txtOppDraw.includes('Quang Trung'));

    // Khi 2A triệu hồi ngửa -> hiện đúng tên công khai
    const txtSummon = formatTagLiveAction([{ type: 'MONSTER_SUMMONED', player: 1, faceUp: true, cardId: 'ky_binh_dai_viet' }], st);
    assert.ok(txtSummon.includes('2A') && txtSummon.includes('Kỵ Binh Đại Việt'));
  });

  test('Phần 3 #5: Hồi Sinh Hào Kiệt 2 bước Chọn Mộ → Chọn bài (2vs2 & 1vs1) + Đồng bộ rút bài & giữ LP cũ trước khi trừ', () => {
    let st = makeTag([['hoi_sinh_hao_kiet'], ['ky_binh_dai_viet'], ['nghia_quan_lam_son'], ['cung_thu_co_loa']]);
    st.players[0].grave.push(createCardInstance('hao_kiet_hoa_lu', 0, 'g_self_1'));
    st.players[1].grave.push(createCardInstance('da_tuong', 1, 'g_opp_1'));
    const actRevive = getTagLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === st.players[0].hand[0].uid);
    assert.ok(actRevive, 'Hồi Sinh Hào Kiệt phải kích hoạt được khi có quái trong Mộ');
    st = dispatchTag(st, actRevive).nextState;
    assert.equal(st.pending?.type, 'SELECT_TARGET');

    const legalTgt = getTagLegalActions(st, 0);
    const grpInfo = collectGraveTargetGroups(st, legalTgt, 0, { is2v2: true });
    assert.equal(grpInfo.totalTargets, 2, 'Gom đủ 2 mục tiêu từ Mộ 1A và Mộ 2A');
    assert.equal(grpInfo.groups.length, 4, 'Hiển thị đủ 4 Mộ 1A/1B/2A/2B để chọn bước 1');
    const oppGrp = grpInfo.groups.find((g) => g.seat === 1);
    assert.equal(oppGrp.targets[0].card.uid, 'g_opp_1');

    // Chọn mục tiêu từ Mộ đối thủ 2A -> chuyển sang SELECT_POSITION -> chọn ATK -> triệu hồi về sân đội 1!
    st = dispatchTag(st, oppGrp.targets[0].action).nextState;
    assert.equal(st.pending?.type, 'SELECT_POSITION', 'Sau khi chọn quái trong Mộ phải hỏi Thế Công / Thế Thủ');
    st = dispatchTag(st, { type: 'SELECT_POSITION', player: 0, position: 'ATK' }).nextState;
    assert.ok(st.teams[0].monsters.some((m) => m && m.uid === 'g_opp_1' && m.controller === 0), 'Quái hồi sinh từ Mộ địch phải xuất hiện trên sân phe mình');

    // Kiểm tra anim_sync giữ LP cũ (8000) trước khi trừ xuống 6500 & ẩn bài vừa rút cho đến khi bay từ Bộ về Tay
    const lpValEl = { textContent: '6.500' };
    const lpBarEl = { style: { width: '81.25%' }, classList: { toggle() {} } };
    const cardEl = { classList: new Set(), _set: new Set() };
    const mkCls = () => { const s = new Set(); return { add: (c) => s.add(c), remove: (c) => s.delete(c), contains: (c) => s.has(c) }; };
    cardEl.classList = mkCls();
    const deckBadge = { textContent: '30' };
    const mockUi = {
      playerCards: [{ querySelector: (sel) => (sel === '.lp-value' ? lpValEl : sel === '.lp-fill' ? lpBarEl : null) }],
      deckEls: [{ querySelector: (sel) => (sel === '.stack-count-badge' ? deckBadge : null) }],
      handGrid: { querySelector: (sel) => (sel === '[data-uid="c_new"]' ? cardEl : null) }
    };
    const steps = classifyAnimationSteps([
      { type: 'CARD_DRAWN', player: 0, cardUid: 'c_new', cardId: 'le_loi' },
      { type: 'LP_CHANGED', player: 0, before: 8000, lp: 6500, delta: -1500 }
    ], 0, { is2v2: true });
    const sync = primePreAnimationVisuals(mockUi, steps, 0, true);
    assert.equal(lpValEl.textContent, (8000).toLocaleString('vi-VN'), 'Phải giữ nguyên LP cũ (8.000) trước khi hiệu ứng trừ chạy');
    assert.equal(cardEl.classList.contains('anim-draw-pending'), true, 'Lá vừa rút phải ẩn trước khi bay từ Bộ bài về Tay');
    assert.equal(deckBadge.textContent, '31', 'Số Bộ bài giữ mức trước rút (+1) cho đến khi lá bay ra');
    sync.onDrawLaunch(steps[0]);
    assert.equal(deckBadge.textContent, '30', 'Giảm số Bộ bài ngay khi lá nhấc khỏi Bộ bài');
    sync.onDrawLand(steps[0], false);
    assert.equal(cardEl.classList.contains('anim-draw-pending'), false, 'Hiện lá trên tay đúng lúc lá bay đáp xuống');
    sync.restoreAll();
    assert.equal(lpValEl.textContent, (6500).toLocaleString('vi-VN'), 'Khôi phục chuẩn LP cuối sau khi hoàn tất/bỏ qua');
  });

  test('Phần 3 #6: Reload (F5) tự tái vào trận 1vs1 & 2vs2 AI (giữ đồng hồ, tắt khi Về Menu) + 2vs2 mở full 185 lá (18 Archetype + Thần)', () => {
    const store = createMemoryStorage();
    // 1. Lưu & khôi phục trận 1vs1 AI khi F5
    const clk2 = createTurnClock({ playerCount: 2 }); clk2.players[0].turnRemainingSec = 52;
    const dummy1v1 = { winner: null, turn: 4, active: 0, players: [{ lp: 6400 }, { lp: 7200 }] };
    assert.equal(saveActiveDuel({ duelMode: 'ai', opponentId: 'bach_dang_admiral', gameState: dummy1v1, turnClock: clk2, resumeOnBoot: true }, store), true);
    const loaded1v1 = loadActiveDuel(store);
    assert.equal(loaded1v1.resumeOnBoot, true, '1vs1 mặc định bật tự tái vào trận khi reload');
    assert.equal(loaded1v1.turnClock.players[0].turnRemainingSec, 52, 'Giữ đúng số giây đồng hồ 1vs1 qua reload');
    setActiveDuelAutoResume(false, store);
    assert.equal(loadActiveDuel(store).resumeOnBoot, false, 'Về Menu tắt tự tái vào trận nhưng vẫn giữ ván dở để bấm Tiếp tục');
    clearActiveDuel(store);
    assert.equal(loadActiveDuel(store), null);

    // 2. Lưu & khôi phục trận 2vs2 Offline AI khi F5
    const st2v2 = makeTag([['ky_binh_dai_viet'], ['nghia_quan_lam_son'], ['hao_kiet_hoa_lu'], ['cung_thu_co_loa']]);
    const clk4 = createTurnClock({ playerCount: 4 }); clk4.players[2].turnRemainingSec = 41;
    assert.equal(saveActiveTagDuel({ tagState: st2v2, viewerSeat: 0, aiDifficulty: 'hard', tagClock: clk4, resumeOnBoot: true }, store), true);
    const loadedTag = loadActiveTagDuel(store);
    assert.equal(loadedTag.resumeOnBoot, true, '2vs2 Offline bật tự tái vào trận khi F5');
    assert.equal(loadedTag.tagClock.players[2].turnRemainingSec, 41, 'Giữ đúng đồng hồ 4 kỳ thủ qua reload');
    setActiveTagDuelAutoResume(false, store);
    assert.equal(loadActiveTagDuel(store).resumeOnBoot, false);
    clearActiveTagDuel(store);
    assert.equal(loadActiveTagDuel(store), null);

    // 3. 2vs2 mở full 185 lá cho cả người chơi (18 Archetype + Tứ Bất Tử) lẫn AI (fullCardPool: true)
    const dArch = resolveTagPlayerDeck('ngu_linh_than_to', { onlineDeck: STARTER_DECK, deck: STARTER_DECK });
    assert.equal(validateDeckRules(dArch).valid, true, 'Người chơi 2vs2 chọn tự do bất kỳ bộ trong 18 Archetype');
    const dGod = resolveTagPlayerDeck('divine_independent', { onlineDeck: STARTER_DECK, deck: STARTER_DECK });
    assert.equal(validateDeckRules(dGod).valid, true, 'Người chơi 2vs2 chọn tự do bộ Tứ Bất Tử');
    const seenArch = new Set();
    for (let i = 0; i < 40; i++) {
      const aiDeck = buildAIDeckByDifficulty('easy', 1000 + i * 31, { fullCardPool: true });
      assert.equal(validateDeckRules(aiDeck).valid, true);
      seenArch.add(aiDeck.archetypeId);
    }
    assert.ok(seenArch.size >= 10, `AI 2vs2 fullCardPool phải trải rộng nhiều Archetype trong toàn bộ 185 lá (thấy ${seenArch.size})`);
  });
}
