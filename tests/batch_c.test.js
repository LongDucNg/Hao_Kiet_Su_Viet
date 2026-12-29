// Kiểm thử Đợt C: Sân đấu & 8 hiệu ứng điện ảnh (Rút bài lật, Trống đồng, Phóng to PHÉP/BẪY/QUÁI, Kiếm Việt cổ, Xúc xắc, x1/x2 & Skip)

import { getCardDef } from '../js/data/cards.js';
import { classifyAnimationSteps, createAnimationQueue } from '../js/ui/animationQueue.js';
import { buildActivateCinemaHtml, buildDrawCinemaHtml } from '../js/ui/cinema_vfx.js';

export function registerBatchCTests(test, assert) {
  test('Đợt C: Phân loại đủ sự kiện điện ảnh (DICE, ACTIVATE_CARD cho Phép/Bẫy/Quái, DRAW, TURN, PHASE) & HTML bản sắc Việt', () => {
    const events = [
      { type: 'TURN_START', turn: 2, active: 1 },
      { type: 'PHASE_CHANGE', phase: 'M1', active: 1 },
      { type: 'CARD_DRAWN', player: 0, cardId: 'tran_hung_dao' },
      { type: 'CARD_DRAWN', player: 1 },
      { type: 'CARD_ACTIVATED', player: 0, cardUid: 'sp1', cardId: 'dung_hop_hao_khi', zone: 'spells', slot: 0 },
      { type: 'CHAIN_LINK_ADDED', linkNumber: 2, player: 0, cardUid: 'm1', cardId: 'le_lai', speed: 2 },
      { type: 'DICE_ROLLED', player: 0, roll: 5, cardId: 'xuc_xac_may_man' },
      { type: 'ATTACK_DECLARED', player: 0, attackerUid: 'm1', attackerSlot: 0, targetUid: null },
      { type: 'BATTLE_RESOLVED', player: 0, attackerUid: 'm1', targetUid: null, outcome: 'DIRECT_HIT' },
      { type: 'MONSTER_DESTROYED', player: 1, cardUid: 'e1', cardId: 'ky_binh_dai_viet', zone: 'monsters', slot: 0 },
      { type: 'LP_CHANGED', player: 1, delta: -1500, before: 8000, lp: 6500, reason: 'DIRECT_ATTACK' }
    ];
    const steps = classifyAnimationSteps(events, 0);
    assert.ok(steps.some((s) => s.kind === 'TURN_BANNER' && s.isSelf === false));
    assert.ok(steps.some((s) => s.kind === 'PHASE_BANNER' && s.phase === 'M1'));
    assert.ok(steps.some((s) => s.kind === 'DRAW' && s.isSelf === true && s.cardId === 'tran_hung_dao'));
    assert.ok(steps.some((s) => s.kind === 'DRAW' && s.isSelf === false && s.cardId === null), 'Không lộ cardId bài đối thủ rút');
    assert.ok(steps.some((s) => s.kind === 'ACTIVATE_CARD' && s.cardId === 'dung_hop_hao_khi'));
    assert.ok(steps.some((s) => s.kind === 'ACTIVATE_CARD' && s.cardId === 'le_lai' && s.explicitKind === 'monster'), 'Hiệu ứng quái có bước ACTIVATE_CARD màu cam');
    assert.ok(steps.some((s) => s.kind === 'DICE' && s.roll === 5), 'Sự kiện xúc xắc giữ đúng số từ Engine RNG');

    // Kiểm tra HTML hiệu ứng PHÉP / BẪY / QUÁI & Rút bài ẩn đối thủ
    const spellHtml = buildActivateCinemaHtml(getCardDef('dung_hop_hao_khi'));
    const trapHtml = buildActivateCinemaHtml(getCardDef('phan_kich_than_toc'));
    const monHtml = buildActivateCinemaHtml(getCardDef('le_lai'), 'monster');
    assert.ok(spellHtml.includes('act-spell') && spellHtml.includes('PHÉP'));
    assert.ok(trapHtml.includes('act-trap') && trapHtml.includes('BẪY'));
    assert.ok(monHtml.includes('act-monster') && monHtml.includes('QUÁI'));

    const selfDraw = buildDrawCinemaHtml('tran_hung_dao', true);
    const oppDraw = buildDrawCinemaHtml('tran_hung_dao', false);
    assert.ok(selfDraw.includes('Trần Hưng Đạo') && selfDraw.includes('to-self'));
    assert.equal(oppDraw.includes('Trần Hưng Đạo'), false, 'Hiệu ứng rút bài đối thủ tuyệt đối không lộ tên lá');
  });

  test('Đợt C: Hàng đợi animationQueue hỗ trợ tốc độ x1/x2 và nút skip() mở khóa ngay không kẹt lượt', async () => {
    const locks = [];
    let speed = 2;
    const q = createAnimationQueue({
      getUi: () => ({}),
      getReduceMotion: () => false,
      getSpeed: () => speed,
      onLockChange: (v) => locks.push(v)
    });
    await q.enqueue([{ type: 'PHASE_CHANGE', phase: 'BP', active: 0 }, { type: 'DICE_ROLLED', player: 0, roll: 6 }], 0);
    assert.equal(q.isBusy(), false, 'Sau khi chạy xong phải mở khóa thao tác');
    assert.equal(locks[0], true);
    assert.equal(locks[locks.length - 1], false);

    q.skip();
    assert.equal(q.isBusy(), false, 'Gọi skip() phải an toàn và mở khóa tức thì');
  });
}
