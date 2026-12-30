// Kiểm thử biểu quyết Đầu hàng 2vs2: bắt buộc 2/2 phiếu của 2 người chơi cùng phe, ẩn với đội địch & UI 2 máy

import { STARTER_DECK } from '../js/data/decks.js';
import { cloneState } from '../js/engine/state.js';
import { createTagGame, maskTagEventsForPlayer, maskTagStateForPlayer } from '../js/engine/tag_state.js';
import { dispatchTag, validateTagAction } from '../js/engine/tag_actions.js';
import { needsTeammateSurrenderVote } from '../js/engine/tag_surrender.js';
import { notifyTagSurrenderEvents, openTagSurrenderFlow, renderTagSurrenderDock } from '../js/ui/tag_surrender_ui.js';
import { appendTagHistory, renderTagHistoryPanelHtml } from '../js/ui/tag_history.js';

function makeEl() {
  const classes = new Set(), attrs = new Map();
  const el = {
    children: [], style: {}, dataset: {}, _html: '',
    classList: {
      add: (...cs) => cs.forEach((c) => c && classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      contains: (c) => classes.has(c)
    },
    get className() { return [...classes].join(' '); },
    set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
    get innerHTML() { return el._html; },
    set innerHTML(v) { el._html = String(v || ''); if (!v) el.children = []; },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    appendChild: (c) => { el.children.push(c); return c; },
    querySelector: () => null,
    addEventListener: () => {}
  };
  return el;
}

export function registerTagSurrenderVoteTests(test, assert) {
  test('2vs2 Đầu hàng: bắt buộc 2/2 phiếu của 2 người chơi cùng phe (từ chối thì đấu tiếp, đồng ý mới thua, ẩn với địch)', () => {
    const coop = createTagGame({
      seed: 715, decks: [STARTER_DECK, STARTER_DECK, STARTER_DECK, STARTER_DECK],
      startingPlayer: 1, seatTypes: ['human', 'ai', 'human', 'ai'],
      names: ['Longnova', 'AI Địch 2A', 'Zeta', 'AI Địch 2B'], subMode: 'tag_coop'
    }).state;

    // Đang lượt AI Địch 2B và đang chờ tung xúc xắc -> vẫn mở phiếu biểu quyết đầu hàng được
    const st0 = cloneState(coop);
    st0.active = 3;
    st0.pending = { type: 'ROLL_DICE', player: 3, cardId: 'xuc_xac_may_man', cardUid: 'd1', side: 'self', perPip: 100, sign: 1 };
    assert.equal(needsTeammateSurrenderVote(st0, 0), true, '2 người thật cùng phe phải yêu cầu vote 2/2');

    // 1A gửi SURRENDER hoặc PROPOSE_SURRENDER -> KHÔNG kết thúc trận, chỉ mở phiếu 1/2
    const p1 = dispatchTag(st0, { type: 'SURRENDER', player: 0 });
    assert.equal(p1.nextState.winner, null, '1 người đầu hàng một mình tuyệt đối không kết thúc trận');
    assert.equal(p1.nextState.surrenderVotes[0]?.proposer, 0);
    assert.deepEqual(p1.nextState.surrenderVotes[0]?.voters, [0]);
    assert.equal(p1.nextState.pending?.type, 'ROLL_DICE', 'Biểu quyết đầu hàng không được phá pending hiện tại');

    // 1A không thể tự bỏ phiếu lần 2 để tự chốt 2/2
    assert.equal(validateTagAction(p1.nextState, { type: 'VOTE_SURRENDER', player: 0, accept: true }).valid, false);
    assert.equal(validateTagAction(p1.nextState, { type: 'SURRENDER', player: 0 }).valid, false);

    // Đối thủ (2A) không thấy phiếu đầu hàng nội bộ của đội 1
    assert.equal(maskTagStateForPlayer(p1.nextState, 1).surrenderVotes[0], null, 'Đội địch không được thấy phiếu đầu hàng phe mình');
    assert.equal(maskTagEventsForPlayer(p1.events, 1).some((e) => e.type === 'SURRENDER_VOTE_STARTED'), false);

    // Đồng đội 1B TỪ CHỐI -> hủy phiếu, không cho phép đầu hàng, trận đấu tiếp tục
    const rej = dispatchTag(p1.nextState, { type: 'VOTE_SURRENDER', player: 2, accept: false });
    assert.equal(rej.nextState.winner, null, 'Đồng đội từ chối -> không được phép đầu hàng');
    assert.equal(rej.nextState.surrenderVotes[0], null, 'Sau khi từ chối, phiếu phải được dọn sạch');
    assert.ok(rej.events.some((e) => e.type === 'SURRENDER_VOTE_REJECTED' && e.proposer === 0 && e.rejectedBy === 2));

    // Đề nghị lại rồi người đề nghị tự HỦY (đồng đội không thể hủy thay)
    const p2 = dispatchTag(rej.nextState, { type: 'PROPOSE_SURRENDER', player: 0 });
    assert.equal(validateTagAction(p2.nextState, { type: 'CANCEL_SURRENDER_VOTE', player: 2 }).valid, false);
    const can = dispatchTag(p2.nextState, { type: 'CANCEL_SURRENDER_VOTE', player: 0 });
    assert.equal(can.nextState.surrenderVotes[0], null);
    assert.equal(can.nextState.winner, null);

    // Đề nghị lại và đồng đội 1B ĐỒNG Ý (2/2) -> cho phép đầu hàng cả đội
    const p3 = dispatchTag(can.nextState, { type: 'PROPOSE_SURRENDER', player: 0 });
    const pass = dispatchTag(p3.nextState, { type: 'VOTE_SURRENDER', player: 2, accept: true });
    assert.equal(pass.nextState.winner, 1, 'Đủ 2/2 phiếu đồng ý -> đội 2 thắng');
    assert.equal(pass.nextState.winReason, 'SURRENDER');
    assert.ok(pass.events.some((e) => e.type === 'SURRENDER_VOTE_PASSED'));

    // 2vs2 Offline (đồng đội là AI) hoặc đồng đội người thật đã bị loại -> cho phép đầu hàng ngay (1/1)
    const offline = createTagGame({ seed: 716, decks: [STARTER_DECK, STARTER_DECK, STARTER_DECK, STARTER_DECK], startingPlayer: 0, seatTypes: ['human', 'ai', 'ai', 'ai'] }).state;
    assert.equal(needsTeammateSurrenderVote(offline, 0), false, '2vs2 với AI đồng đội không bị khóa bởi vote người');
    const offSur = dispatchTag(offline, { type: 'SURRENDER', player: 0 });
    assert.equal(offSur.nextState.winner, 1);
    assert.equal(offSur.nextState.winReason, 'SURRENDER');

    // Kiểm tra giao diện Pop-up & thanh chờ ở 2 máy (1A chờ · 1B hiện Pop-up vote, chạy cả trình duyệt lẫn Node.js)
    const hasRealDoc = typeof document !== 'undefined';
    const createEl = () => (hasRealDoc ? document.createElement('div') : makeEl());
    if (!hasRealDoc) globalThis.document = { body: { classList: { contains: () => false } }, createElement: () => makeEl() };
    try {
      const dockProposer = createEl(), dockMate = createEl(), modal = createEl();
      renderTagSurrenderDock(dockProposer, maskTagStateForPlayer(p3.nextState, 0), 0, () => {});
      renderTagSurrenderDock(dockMate, maskTagStateForPlayer(p3.nextState, 2), 2, () => {});
      assert.ok(dockProposer.classList.contains('is-waiting-pill'), 'Máy người đề nghị hiện thanh chờ 1/2');
      assert.ok(dockMate.classList.contains('is-vote-modal'), 'Máy đồng đội hiện Pop-up bỏ phiếu giữa màn hình');
      assert.equal(openTagSurrenderFlow(modal, maskTagStateForPlayer(st0, 0), 0, () => {}), true);
      assert.equal(notifyTagSurrenderEvents(modal, maskTagEventsForPlayer(rej.events, 0), rej.nextState, 0), true, 'Người đề nghị nhận thông báo khi bị từ chối');
    } finally {
      if (!hasRealDoc) delete globalThis.document;
    }
  });

  test('2vs2 Lịch sử bài đã đánh cột phải: gom 4 Token, bảo mật bài úp đối thủ & chạm soi chi tiết', () => {
    const rawEvents = [
      { type: 'TURN_START', turn: 5, active: 0 },
      { type: 'MONSTER_SUMMONED', player: 0, team: 0, slot: 0, cardUid: 'm1', cardId: 'le_loi', method: 'NORMAL', position: 'ATK', faceUp: true },
      { type: 'CARD_ACTIVATED', player: 0, team: 0, zone: 'spells', slot: 0, cardUid: 's1', cardId: 'dan_trau_co_lau' },
      { type: 'CHAIN_LINK_ADDED', linkNumber: 1, player: 0, cardUid: 's1', cardId: 'dan_trau_co_lau', speed: 2 },
      { type: 'MONSTER_SUMMONED', player: 0, team: 0, slot: 1, cardUid: 't1', cardId: 'token_trau_co_lau', method: 'SPECIAL', from: 'token', position: 'DEF', faceUp: true },
      { type: 'MONSTER_SUMMONED', player: 0, team: 0, slot: 2, cardUid: 't2', cardId: 'token_trau_co_lau', method: 'SPECIAL', from: 'token', position: 'DEF', faceUp: true },
      { type: 'MONSTER_SUMMONED', player: 0, team: 0, slot: 3, cardUid: 't3', cardId: 'token_trau_co_lau', method: 'SPECIAL', from: 'token', position: 'DEF', faceUp: true },
      { type: 'MONSTER_SUMMONED', player: 0, team: 0, slot: 4, cardUid: 't4', cardId: 'token_trau_co_lau', method: 'SPECIAL', from: 'token', position: 'DEF', faceUp: true },
      { type: 'CARD_SET', player: 1, team: 1, zone: 'spells', slot: 0, cardUid: 'opp_s', cardId: 'coc_bach_dang' }
    ];
    const maskedFor0 = maskTagEventsForPlayer(rawEvents, 0);
    const hist = appendTagHistory([], maskedFor0);
    assert.equal(hist.filter((h) => h.cardId === 'dan_trau_co_lau').length, 1, 'Không lặp 2 dòng cho cùng 1 lần kích hoạt CARD_ACTIVATED + CHAIN_LINK_ADDED');
    assert.equal(hist.filter((h) => h.cardId === 'token_trau_co_lau').length, 1, '4 Token gọi cùng lúc phải gom thành đúng 1 dòng gọn (4×)');
    assert.ok(hist.find((h) => h.cardId === 'token_trau_co_lau')?.verb.includes('4×'));
    const oppSetRow = hist.find((h) => h.seat === 1 && h.kind === 'set');
    assert.equal(oppSetRow?.cardId, null, 'Lá úp của đối thủ 2A không được lộ cardId trong lịch sử');

    const html = renderTagHistoryPanelHtml(hist, 0);
    assert.ok(html.includes('id="tag-history-panel"') && html.includes('id="tag-history-list"'), 'Phải render đủ khung #tag-history-panel');
    assert.ok(html.includes('data-hist-card="le_loi"'), 'Lá ngửa trong lịch sử phải có nút data-hist-card để chạm soi chi tiết');
    assert.equal(html.includes('coc_bach_dang'), false, 'Tuyệt đối không lộ tên lá úp của đối thủ trong HTML lịch sử');
  });
}
