// Bộ kiểm thử Giai đoạn 7: Auto-save/Resume JSON, thưởng BO3 (3/5/7/9 lá), chống trao trùng, lưu thành tích 4 tầng & 6 bài Hướng dẫn

import { CARDS } from '../js/data/cards.js';
import { DECK_LIMITS, PRESET_DECKS, STARTER_DECK } from '../js/data/decks.js';
import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import {
  BO3_WIN_REWARD, clearActiveDuel, createMemoryStorage, getBo3WinRewardCount, getUnlockedSummary, loadActiveDuel,
  loadProfile, recordMatchOutcome, saveActiveDuel, saveAudioSettings, saveProfile, unlockRewardCards
} from '../js/storage.js';
import { TUTORIAL_LESSONS, createTutorialSession, stepTutorialSession } from '../js/ui/tutorial.js';

export function registerStage7Tests(test, assert) {
  test('Storage: tự động lưu ván đấu (kể cả giữa pending) và khôi phục y hệt sau tải lại', () => {
    const store = createMemoryStorage();
    const init = createGame({ seed: 901, decks: [STARTER_DECK, PRESET_DECKS.co_loa], startingPlayer: 0, initialHandSize: 9 });
    const ep = applyAction(init.state, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' });
    assert.equal(ep.state.pending?.type, 'DISCARD_HAND_LIMIT', 'Phải đang ở giữa pending bỏ bài');

    const saved = saveActiveDuel({
      duelMode: 'ai',
      opponentId: 'co_loa_guardian',
      gameState: ep.state,
      eventHistory: ep.events,
      seedCounter: 901
    }, store);
    assert.ok(saved, 'Lưu ván đang đấu phải thành công');

    const loaded = loadActiveDuel(store);
    assert.ok(loaded, 'Tải lại ván đang đấu không được null');
    assert.equal(loaded.gameState.pending.type, 'DISCARD_HAND_LIMIT', 'Khôi phục nguyên pending');
    assert.equal(loaded.gameState.rngState, ep.state.rngState, 'Giữ nguyên rngState tất định');
    assert.deepEqual(loaded.gameState, ep.state, 'Trạng thái JSON khôi phục phải khớp tuyệt đối');

    // Tiếp tục hành động sau khi tải lại vẫn hoạt động bình thường
    const legal = getLegalActions(loaded.gameState, 0);
    const discardAct = legal.find((a) => a.type === 'SELECT_DISCARD');
    assert.ok(discardAct, 'Vẫn lấy được nước bỏ bài hợp lệ sau khi khôi phục');
    const after = applyAction(loaded.gameState, discardAct);
    assert.equal(after.state.players[0].hand.length, 8, 'Bỏ bài thành công sau khi tải lại');

    clearActiveDuel(store);
    assert.equal(loadActiveDuel(store), null, 'Sau khi xóa ván lưu phải trả null');
  });

  test('Storage: thưởng BO3 theo độ khó (3/5/7/9 lá + normal=5), chống trao trùng & kho 166 lá × 3', () => {
    assert.deepEqual(BO3_WIN_REWARD, { easy: 3, medium: 5, hard: 7, challenge: 9 }, 'Hằng số BO3_WIN_REWARD phải đúng 3/5/7/9');
    assert.equal(getBo3WinRewardCount('normal'), 5, 'normal cũ phải tính là medium (5 lá)');

    const store = createMemoryStorage();
    let profile = loadProfile(store);
    const initial = getUnlockedSummary(profile);
    assert.ok(initial.uniqueUnlocked > 0 && initial.uniqueUnlocked < CARDS.length, 'Khởi đầu có lá trong bộ tân thủ nhưng chưa mở hết 166 lá');

    // Kiểm tra đúng số lá thưởng cho từng tầng: easy=3, medium=5, hard=7, challenge=9 & không trao khi thua
    const rEasy = recordMatchOutcome(profile, { opponentId: 'co_loa_guardian', difficulty: 'easy', won: true, rewardSeed: 101, matchId: 'm_easy_1' }, store);
    assert.equal(rEasy.rewards.length, 3, 'Thắng Dễ thưởng đúng 3 lá');
    const rDup = recordMatchOutcome(rEasy.profile, { opponentId: 'co_loa_guardian', difficulty: 'easy', won: true, rewardSeed: 101, matchId: 'm_easy_1' }, store);
    assert.equal(rDup.duplicate, true, 'Tải lại cùng matchId không được trao thưởng lần 2');
    assert.equal(rDup.rewards.length, 0, 'Trao trùng phải trả 0 lá thưởng');
    assert.equal(rDup.profile.stats.wins, 1, 'Không được cộng trùng trận thắng');

    const rMed = recordMatchOutcome(rEasy.profile, { opponentId: 'bach_dang_admiral', difficulty: 'normal', won: true, rewardSeed: 102, matchId: 'm_med_1' }, store);
    assert.equal(rMed.rewards.length, 5, 'Thắng Thường (normal) thưởng đúng 5 lá');
    const rHard = recordMatchOutcome(rMed.profile, { opponentId: 'tay_son_marshal', difficulty: 'hard', won: true, rewardSeed: 103, matchId: 'm_hard_1' }, store);
    assert.equal(rHard.rewards.length, 7, 'Thắng Khó thưởng đúng 7 lá');
    const rChal = recordMatchOutcome(rHard.profile, { opponentId: 'dai_viet_challenge', difficulty: 'challenge', won: true, rewardSeed: 104, matchId: 'm_chal_1' }, store);
    assert.equal(rChal.rewards.length, 9, 'Thắng Thử thách thưởng đúng 9 lá');
    assert.ok(rChal.rewards.every((r) => r.isNew), 'Khi còn lá chưa sở hữu phải ưu tiên tặng lá mới hoàn toàn');
    assert.equal(rChal.profile.stats.byDifficulty.challenge.wins, 1, 'Lưu thành tích thắng BO3 cho key challenge');
    const rLoss = recordMatchOutcome(rChal.profile, { opponentId: 'dai_viet_challenge', difficulty: 'challenge', won: false, rewardSeed: 105, matchId: 'm_chal_loss' }, store);
    assert.equal(rLoss.rewards.length, 0, 'Thua trận BO3 không nhận lá thưởng');

    const reloaded = loadProfile(store);
    assert.equal(reloaded.stats.wins, 4, 'Thống kê 4 trận thắng bền vững sau tải lại');
    assert.equal(reloaded.stats.losses, 1, 'Thống kê 1 trận thua bền vững');
    assert.equal(getUnlockedSummary(reloaded).totalCopies, initial.totalCopies + 3 + 5 + 7 + 9, 'Tổng bản sao tăng đúng 24 (3+5+7+9)');

    // Tương thích ngược dữ liệu cũ không có byDifficulty hoặc còn key normal
    const legacyStore = createMemoryStorage();
    legacyStore.setItem('hksv_profile_v2', JSON.stringify({ stats: { wins: 2, losses: 1, byOpponent: { bach_dang_admiral: { wins: 2, losses: 1 } } } }));
    const migrated = loadProfile(legacyStore);
    assert.equal(migrated.stats.byDifficulty.medium.wins, 2, 'Tự động ánh xạ dữ liệu cũ sang byDifficulty.medium');
    assert.equal(migrated.stats.byDifficulty.challenge.wins, 0, 'Khởi tạo sẵn key challenge = 0 cho hồ sơ cũ');

    // Mở nhiều gói thưởng để kiểm tra: mở đủ 166 lá (gồm 4 archetype mới) trước, sau đó lấp đủ 3 bản/lá (166 x 3 = 498)
    let cur = reloaded;
    for (let i = 0; i < 110; i++) {
      cur = unlockRewardCards(cur, 5, 5000 + i).profile;
    }
    const maxSummary = getUnlockedSummary(cur);
    assert.equal(maxSummary.uniqueUnlocked, CARDS.length, 'Mở đủ toàn bộ 166 lá bài (gồm 4 archetype mới)');
    assert.equal(maxSummary.totalCopies, CARDS.length * DECK_LIMITS.maxCopies, 'Đạt đúng trần 166 x 3 = 498 bản');
    assert.equal(cur.ownedCounts.bach_long_giang, 3, 'Kho thưởng bao gồm các archetype mới (Bạch Long Giang)');
    assert.equal(cur.ownedCounts.so_sinh_tu_d, 3, 'Kho thưởng bao gồm Âm Ty Địa Phủ');
    for (const card of CARDS) {
      assert.ok((cur.ownedCounts[card.id] || 0) <= DECK_LIMITS.maxCopies, `Lá ${card.id} không được quá 3 bản`);
    }

    const withAudio = saveAudioSettings(cur, { muted: true, volume: 0.4 }, store);
    assert.equal(withAudio.audio.muted, true);
    assert.equal(loadProfile(store).audio.volume, 0.4);
  });

  test('Hướng dẫn tương tác: đủ 6 bài thực hành chạy qua Duel Engine thật và hoàn thành trơn tru', () => {
    assert.equal(TUTORIAL_LESSONS.length, 6, 'Phải có đủ 6 bài hướng dẫn');

    const runAutoLesson = (lessonIndex, picker) => {
      let sess = createTutorialSession(lessonIndex);
      for (let step = 0; step < 12 && !sess.completed; step++) {
        const legal = getLegalActions(sess.state, 0).filter((a) => a.type !== 'SURRENDER');
        const chosen = picker(legal, sess.state, step);
        assert.ok(chosen, `Bài ${lessonIndex + 1} bước ${step} phải có nước hợp lệ`);
        sess = stepTutorialSession(sess, chosen);
      }
      assert.ok(sess.completed, `Bài hướng dẫn ${lessonIndex + 1} phải hoàn thành thành công`);
    };

    // Bài 1: Triệu hồi thường -> EP
    runAutoLesson(0, (acts) => acts.find((a) => a.type === 'NORMAL_SUMMON') || acts.find((a) => a.type === 'CHANGE_PHASE' && a.phase === 'EP'));
    // Bài 2: Triệu hồi hiến tế Lý Thường Kiệt
    runAutoLesson(1, (acts) => acts.find((a) => a.type === 'NORMAL_SUMMON') || acts.find((a) => a.type === 'SELECT_TRIBUTE'));
    // Bài 3: Vào BP -> Tấn công xuyên phá
    runAutoLesson(2, (acts) => acts.find((a) => a.type === 'DECLARE_ATTACK') || acts.find((a) => a.type === 'CHANGE_PHASE' && a.phase === 'BP'));
    // Bài 4: Kích hoạt Phép Tức Thời -> Chọn mục tiêu -> Bỏ qua chuỗi
    runAutoLesson(3, (acts) => acts.find((a) => a.type === 'ACTIVATE_EFFECT') || acts.find((a) => a.type === 'SELECT_TARGET') || acts.find((a) => a.type === 'PASS_CHAIN'));
    // Bài 5: Triệu hồi Lật -> Bỏ qua chuỗi -> Chọn tìm Trang bị
    runAutoLesson(4, (acts) => acts.find((a) => a.type === 'FLIP_SUMMON') || acts.find((a) => a.type === 'SELECT_SEARCH') || acts.find((a) => a.type === 'PASS_CHAIN'));
    // Bài 6: Dung hợp -> Chọn quái Dung hợp -> Chọn đủ 2 nguyên liệu
    runAutoLesson(5, (acts) =>
      acts.find((a) => a.type === 'ACTIVATE_EFFECT')
      || acts.find((a) => a.type === 'PASS_CHAIN')
      || acts.find((a) => a.type === 'SELECT_FUSION_MONSTER')
      || acts.find((a) => a.type === 'SELECT_FUSION_MATERIAL'));
  });
}
