// Kiểm thử GĐ3 (Card Action Menu, Animation Queue, Storage reduceMotion/chainToggle) & GĐ4 (AI dùng chung dispatch/validateAction)

import { PRESET_DECKS, STARTER_DECK } from '../js/data/decks.js';
const CO_LOA_DECK = PRESET_DECKS.co_loa;
import { createCardInstance } from '../js/engine/state.js';
import { createGame, dispatch, getLegalActions, validateAction } from '../js/engine/actions.js';
import { chooseAiAction } from '../js/ai/ai.js';
import { createMemoryStorage, loadProfile, saveUiPreferences } from '../js/storage.js';
import { classifyAnimationSteps, createAnimationQueue } from '../js/ui/animationQueue.js';
import { buildCardMenuActions } from '../js/ui/card_menu.js';
import { createCardBackSvg } from '../js/ui/cardview.js';
import { describeChainPromptHeadline, describeTriggerPromptHeadline } from '../js/ui/effect_popup.js';
import { buildEndDuelOverlayHtml } from '../js/ui/vfx.js';
import { setLang } from '../js/i18n.js';

export function registerRefactorStage3And4Tests(test, assert) {
  test('GĐ3 Card Menu & AnimationQueue: phân loại đủ 6 nhóm hiệu ứng, mở menu theo getLegalActions và chạy tuần tự', async () => {
    const { state } = createGame({ seed: 301, decks: [STARTER_DECK, CO_LOA_DECK], startingPlayer: 0 });
    const m = createCardInstance('nghia_quan_lam_son', 0, 's3_m1');
    state.players[0].hand = [m];
    const legal = getLegalActions(state, 0);
    const menuItems = buildCardMenuActions(m.uid, legal, { cardId: m.id });
    assert.ok(menuItems.some((i) => i.action?.type === 'NORMAL_SUMMON'), 'Menu bài tay phải có Triệu hồi');
    assert.ok(menuItems.some((i) => i.action?.type === 'NORMAL_SET'), 'Menu bài tay phải có Úp thủ');

    const sampleEvents = [
      { type: 'TURN_START', turn: 2, active: 1 },
      { type: 'PHASE_CHANGE', phase: 'DP', active: 1 },
      { type: 'PHASE_CHANGE', phase: 'BP', active: 0 },
      { type: 'CARD_DRAWN', player: 0, cardId: 'nghia_quan_lam_son' },
      { type: 'MONSTER_TRIBUTED', cardUid: 'x1' },
      { type: 'MONSTER_SUMMONED', cardUid: 'x2', cardId: 'tran_hung_dao', method: 'NORMAL' },
      { type: 'CARD_SET', cardUid: 'x4', player: 0, zone: 'spells', slot: 0 },
      { type: 'CARD_ACTIVATED', cardUid: 'x4', cardId: 'tap_kich_dem', player: 0, zone: 'spells', slot: 0 },
      { type: 'CHAIN_LINK_ADDED', cardUid: 'x3', linkNumber: 1, cardId: 'tap_kich_dem' },
      { type: 'ATTACK_DECLARED', attackerUid: 'x2', targetUid: null, player: 0 },
      { type: 'BATTLE_RESOLVED', attackerUid: 'x2', targetUid: null, outcome: 'DIRECT_HIT', player: 0 },
      { type: 'LP_CHANGED', player: 1, delta: -3000, lp: 5000 },
      { type: 'GAME_OVER', winner: 0, reason: 'LP_ZERO' }
    ];
    const steps = classifyAnimationSteps(sampleEvents, 0);
    const kinds = steps.map((s) => s.kind);
    for (const k of ['TURN_BANNER', 'PHASE_BANNER', 'DRAW', 'TRIBUTE', 'BOSS_CUTIN', 'SET_CARD', 'ACTIVATE_CARD', 'CHAIN_LINK', 'ATTACK_TELEGRAPH', 'ATTACK_IMPACT', 'LP', 'GAME_OVER']) {
      assert.ok(kinds.includes(k), `AnimationQueue thiếu bước ${k}`);
    }
    assert.ok(!steps.some((s) => s.kind === 'PHASE_BANNER' && s.phase === 'DP'), 'Khi có TURN_START cùng đợt phải gom gọn không spam banner DP thừa');
    const battleOrder = classifyAnimationSteps([
      { type: 'ATTACK_DECLARED', player: 0, attackerSlot: 0, attackerUid: 'a1', targetUid: 'd1' },
      { type: 'MONSTER_DESTROYED', player: 1, zone: 'monsters', slot: 2, cardUid: 'd1', cardId: 'nghia_quan_lam_son' },
      { type: 'LP_CHANGED', player: 1, delta: -800, lp: 0 },
      { type: 'GAME_OVER', winner: 0, reason: 'LP_ZERO' },
      { type: 'BATTLE_RESOLVED', player: 0, attackerUid: 'a1', targetUid: 'd1', outcome: 'DEFENDER_DESTROYED' }
    ], 0);
    assert.deepEqual(battleOrder.map((s) => s.kind), ['ATTACK_TELEGRAPH', 'ATTACK_IMPACT', 'DESTROY', 'LP', 'GAME_OVER'], 'Thứ tự đồng bộ chiến đấu phải là Mũi tên -> Chém -> Hủy bài -> Trừ LP -> Kết trận');
    assert.equal(battleOrder[0].targetLoc?.slot, 2, 'Mũi tên tấn công phải giữ đúng tọa độ ô mục tiêu đã bị phá');
    assert.ok(createCardBackSvg('self').includes('trong_dong_emblem.png') && createCardBackSvg('extra').includes('<svg'), 'Mặt lưng phải dùng họa tiết Trống Đồng Đông Sơn');
    assert.ok(buildEndDuelOverlayHtml({ winner: 1, isWin: false, reason: 'SURRENDER' }).includes('mode-self-surrender'), 'VFX đầu hàng phải phân biệt người tự đầu hàng');
    assert.ok(buildEndDuelOverlayHtml({ winner: 0, isWin: true, reason: 'SURRENDER' }).includes('mode-opp-surrender'), 'VFX đầu hàng phải phân biệt đối thủ đầu hàng');
    assert.ok(buildEndDuelOverlayHtml({ winner: 0, isWin: true, reason: 'LP_ZERO' }).includes('mode-win'), 'VFX chiến thắng phải hiện mode-win');
    assert.ok(buildEndDuelOverlayHtml({ winner: 1, isWin: false, reason: 'LP_ZERO' }).includes('mode-lose'), 'VFX thất bại phải hiện mode-lose');
    assert.ok(buildEndDuelOverlayHtml({ winner: 'DRAW', isWin: false, reason: 'LP_ZERO' }).includes('mode-draw'), 'VFX hòa trận phải hiện mode-draw');

    setLang('vi');
    const sumVi = describeChainPromptHeadline({ pending: { context: { event: 'SUMMON', summonPlayer: 1 } }, chain: [] }, 0);
    assert.ok(sumVi.headline.includes('triệu hồi') && sumVi.headline.includes('pop-hi'), 'Pop-up VI khi địch triệu hồi phải làm nổi bật từ khóa');
    const atkVi = describeChainPromptHeadline({ pending: { context: { event: 'ATTACK', attackerPlayer: 1, direct: true } }, chain: [] }, 0);
    assert.ok(atkVi.headline.includes('tấn công trực tiếp'), 'Pop-up VI phải phân biệt tấn công trực tiếp');
    const trigVi = describeTriggerPromptHeadline({ cardId: 'tran_binh_trong', effectIndex: 0 });
    assert.ok(trigVi.headline.includes('Trần Bình Trọng'), 'Pop-up Trigger phải hiển thị đúng tên lá bài');
    setLang('en');
    const sumEn = describeChainPromptHeadline({ pending: { context: { event: 'SUMMON', summonPlayer: 1 } }, chain: [] }, 0);
    assert.ok(sumEn.headline.includes('summoning') && sumEn.question.includes('Activate'), 'Pop-up EN phải khớp thông điệp tiếng Anh');
    setLang('vi');

    const locks = [];
    const q = createAnimationQueue({ getUi: () => null, getReduceMotion: () => true, onLockChange: (v) => locks.push(v) });
    await q.enqueue(sampleEvents, 0);
    assert.equal(q.isBusy(), false, 'Sau khi chạy xong hàng đợi phải mở khóa');
    assert.deepEqual(locks, [true, false], 'Phải khóa input khi đang chạy rồi mở khóa sau khi xong');

    const store = createMemoryStorage();
    const prof = saveUiPreferences(loadProfile(store), { reduceMotion: true, chainToggle: 'OFF' }, store);
    assert.equal(prof.reduceMotion, true);
    assert.equal(loadProfile(store).chainToggle, 'OFF');
  });

  test('GĐ4 AI: mọi nước đi của AI (Dễ/Thường/Khó/Thử thách) đều qua validateAction & dispatch ổn định', () => {
    for (const diff of ['easy', 'medium', 'hard', 'challenge']) {
      let { state } = createGame({ seed: 404, decks: [STARTER_DECK, CO_LOA_DECK], startingPlayer: 0 });
      for (let step = 0; step < 30 && state.winner === null; step++) {
        const actor = state.pending?.player ?? state.active;
        const act = chooseAiAction(state, actor, diff);
        assert.ok(act, `AI (${diff}) phải luôn chọn được nước ở bước ${step}`);
        assert.equal(validateAction(state, act).valid, true, `Nước đi AI (${diff}) phải qua validateAction`);
        state = dispatch(state, act).nextState;
      }
    }
  });
}
