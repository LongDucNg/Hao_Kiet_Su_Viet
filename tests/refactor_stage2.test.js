// Kiểm thử Tái cấu trúc GĐ2: pendingPrompt, RESOLVE_PROMPT, Chain ON/OFF, Battle target pulse & Chain badges

import { PRESET_DECKS, STARTER_DECK } from '../js/data/decks.js';
const CO_LOA_DECK = PRESET_DECKS.co_loa;
import { createCardInstance, maskStateForPlayer } from '../js/engine/state.js';
import {
  createGame, dispatch, getActiveBattleTarget, getChainLinkBadges,
  isChainToggleOn, validateAction
} from '../js/engine/actions.js';

export function registerRefactorStage2Tests(test, assert) {
  test('GĐ2 Prompt: state.pendingPrompt, RESOLVE_PROMPT và che kín pendingPrompt phía đối thủ', () => {
    const { state } = createGame({ seed: 201, decks: [STARTER_DECK, CO_LOA_DECK], startingPlayer: 0 });
    const fodder = createCardInstance('nghia_quan_lam_son', 0, 's2_fod');
    fodder.faceUp = true; fodder.position = 'ATK'; fodder.summonTurn = 1;
    state.players[0].monsters[0] = fodder;
    const boss = createCardInstance('ly_thuong_kiet', 0, 's2_boss');
    state.players[0].hand = [boss];

    const r1 = dispatch(state, { type: 'NORMAL_SUMMON', player: 0, cardUid: boss.uid });
    assert.equal(r1.nextState.pendingPrompt?.kind, 'SELECT_TRIBUTE', 'Phải tạo state.pendingPrompt chuẩn hóa');
    assert.equal(r1.nextState.pendingPrompt.cancelable, true, 'Chọn hiến tế cho phép hủy');
    assert.ok(r1.nextState.pendingPrompt.options.some((o) => o.type === 'SELECT_TRIBUTE' && o.targetUid === fodder.uid));

    // Đối thủ chỉ thấy waiting: true, không lộ options
    const oppMask = maskStateForPlayer(r1.nextState, 1);
    assert.equal(oppMask.pendingPrompt.waiting, true);
    assert.equal(oppMask.pendingPrompt.options.length, 0);

    // Từ chối RESOLVE_PROMPT sai người hoặc chọn nước bất hợp lệ
    assert.equal(validateAction(r1.nextState, { type: 'RESOLVE_PROMPT', player: 1, choice: { type: 'CANCEL_PENDING' } }).valid, false);
    assert.equal(validateAction(r1.nextState, { type: 'RESOLVE_PROMPT', player: 0, choice: { type: 'SURRENDER' } }).valid, false);

    // Giải quyết hiến tế qua RESOLVE_PROMPT chuẩn (Lý Thường Kiệt có Quick Effect nên mở tiếp CHAIN_RESPONSE)
    const r2 = dispatch(r1.nextState, { type: 'RESOLVE_PROMPT', player: 0, choice: { type: 'SELECT_TRIBUTE', targetUid: fodder.uid } });
    assert.ok(r2.nextState.players[0].monsters.some((m) => m && m.uid === boss.uid), 'Triệu hồi thành công qua RESOLVE_PROMPT');
    assert.equal(r2.nextState.pendingPrompt?.kind, 'CHAIN_RESPONSE', 'Mở tiếp cửa sổ Quick Effect khi Chain ON');
    const r3 = dispatch(r2.nextState, { type: 'RESOLVE_PROMPT', player: 0, choice: { type: 'PASS_CHAIN' } });
    assert.equal(r3.nextState.pendingPrompt, null, 'Bỏ qua cửa sổ chuỗi phải xóa sạch pendingPrompt');
  });

  test('GĐ2 Chain ON/OFF, Pulse mục tiêu chiến đấu & Huy hiệu mắt xích Chain (1, 2)', () => {
    const { state } = createGame({ seed: 202, decks: [STARTER_DECK, CO_LOA_DECK], startingPlayer: 0 });
    state.turn = 3; state.phase = 'BP';
    const atk = createCardInstance('nghia_quan_lam_son', 0, 's2_atk');
    atk.faceUp = true; atk.position = 'ATK'; atk.summonTurn = 1;
    const def = createCardInstance('giao_binh_giao_chi', 1, 's2_def');
    def.faceUp = true; def.position = 'ATK'; def.summonTurn = 2;
    const trap = createCardInstance('phuc_kich_chi_lang', 1, 's2_trap');
    trap.faceUp = false; trap.setTurn = 2;
    state.players[0].monsters[0] = atk;
    state.players[1].monsters[0] = def;
    state.players[1].spells[0] = trap;

    // 1. Khi P1 bật Chain ON (mặc định): tuyên bố đánh sẽ dừng ở CHAIN_RESPONSE & lộ mục tiêu nhấp nháy
    assert.equal(isChainToggleOn(state, 1), true);
    const onAtk = dispatch(state, { type: 'DECLARE_ATTACK', player: 0, attackerUid: atk.uid, targetUid: def.uid });
    assert.equal(onAtk.nextState.pendingPrompt?.kind, 'CHAIN_RESPONSE', 'Chain ON phải dừng hỏi P1 kích hoạt bẫy');
    const targetInfo = getActiveBattleTarget(onAtk.nextState);
    assert.equal(targetInfo?.attackerUid, atk.uid);
    assert.equal(targetInfo?.targetUid, def.uid, 'Phải lộ mục tiêu đang bị nhắm để UI nhấp nháy pulse');

    // P1 kích hoạt Phục Kích Chi Lăng qua RESOLVE_PROMPT -> nếu P0 có phản công thì Chain badge #1 hiện trên lá bẫy
    const trapAct = onAtk.nextState.pendingPrompt.options.find((a) => a.type === 'ACTIVATE_EFFECT');
    const counter = createCardInstance('thien_menh_chieu', 0, 's2_cnt');
    counter.faceUp = false; counter.setTurn = 1;
    onAtk.nextState.players[0].spells[0] = counter;
    const afterTrap = dispatch(onAtk.nextState, { type: 'RESOLVE_PROMPT', player: 1, choice: trapAct });
    const badges = getChainLinkBadges(afterTrap.nextState);
    assert.equal(badges.length, 1);
    assert.equal(badges[0].cardUid, trap.uid);
    assert.equal(badges[0].linkNumber, 1, 'Huy hiệu mắt xích #1 phải gắn đúng lên lá Bẫy');

    // 2. Khi P1 tắt Chain OFF: tuyên bố đánh sẽ tự bỏ qua cửa sổ CHAIN_RESPONSE và giải quyết chiến đấu ngay!
    const offSetup = dispatch(state, { type: 'SET_CHAIN_TOGGLE', player: 1, enabled: false });
    assert.equal(isChainToggleOn(offSetup.nextState, 1), false);
    const offAtk = dispatch(offSetup.nextState, { type: 'DECLARE_ATTACK', player: 0, attackerUid: atk.uid, targetUid: def.uid });
    assert.equal(offAtk.nextState.pendingPrompt, null, 'Chain OFF phải tự động bỏ qua cửa sổ phản đòn');
    assert.equal(offAtk.nextState.players[1].monsters[0], null, 'Trận đánh đã được giải quyết ngay khi Chain OFF');
    assert.equal(offAtk.nextState.players[1].lp, 7700, 'Tính sát thương Công vs Công (1900 - 1600 = 300)');
  });

  test('GĐ2 Chain OFF vẫn giữ nguyên hỏi hiệu ứng tùy chọn của chính bản thân (CONFIRM_TRIGGER)', () => {
    const { state } = createGame({ seed: 203, decks: [STARTER_DECK, CO_LOA_DECK], startingPlayer: 0 });
    const sOff = dispatch(state, { type: 'SET_CHAIN_TOGGLE', player: 0, enabled: false }).nextState;
    const fodder = createCardInstance('nghia_quan_lam_son', 0, 's2_f2');
    fodder.faceUp = true; fodder.position = 'ATK'; fodder.summonTurn = 1;
    const leLoi = createCardInstance('le_loi', 0, 's2_leloi');
    sOff.players[0].monsters[0] = fodder;
    sOff.players[0].hand = [leLoi];
    sOff.players[0].deck.unshift(createCardInstance('thuan_thien_kiem', 0, 's2_sword'));

    const s1 = dispatch(sOff, { type: 'NORMAL_SUMMON', player: 0, cardUid: leLoi.uid }).nextState;
    const s2 = dispatch(s1, { type: 'RESOLVE_PROMPT', player: 0, choice: { type: 'SELECT_TRIBUTE', targetUid: fodder.uid } }).nextState;
    assert.equal(s2.pendingPrompt?.kind, 'CONFIRM_TRIGGER', 'Chain OFF vẫn phải hỏi kích hoạt hiệu ứng tùy chọn của chính bạn (Lê Lợi)');
  });
}
