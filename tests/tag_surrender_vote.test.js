// Kiểm thử biểu quyết Đầu hàng 2vs2: bắt buộc 2/2 phiếu của 2 người chơi cùng phe, ẩn với đội địch & UI 2 máy

import { STARTER_DECK } from '../js/data/decks.js';
import { cloneState, createCardInstance } from '../js/engine/state.js';
import { createGame, dispatch, getLegalActions } from '../js/engine/actions.js';
import { createTagGame, eliminateTagPlayer, maskTagEventsForPlayer, maskTagStateForPlayer, pushTagGrave } from '../js/engine/tag_state.js';
import { dispatchTag, getTagLegalActions, validateTagAction } from '../js/engine/tag_actions.js';
import { needsTeammateSurrenderVote } from '../js/engine/tag_surrender.js';
import { notifyTagSurrenderEvents, openTagSurrenderFlow, renderTagSurrenderDock } from '../js/ui/tag_surrender_ui.js';
import { appendTagHistory, renderTagHistoryPanelHtml } from '../js/ui/tag_history.js';
import { buildSoloGraveTabs, buildTagGraveTabs, collectTeamGraveCards } from '../js/ui/grave_picker.js';
import { renderPhysicalPile } from '../js/ui/cardview.js';
import { isTagViewerInControl } from '../js/ui/tag_slots.js';
import { formatEvent } from '../js/ui/log.js';
import { createMemoryTagDb, createTagRoom, joinTagRoom } from '../js/net/tag_sync.js';
import { createTagOnlineSession } from '../js/net/tag_session.js';
import { renderTagLobbyModal } from '../js/ui/tag_lobby_modal.js';
import { renderPostDuelModal } from '../js/ui/chat_panel.js';

let testCardSeq = 1;
const mkCard = (_st, id, owner) => createCardInstance(id, owner, `tc_test_${testCardSeq++}`);

function makeEl() {
  const classes = new Set(), attrs = new Map();
  const el = {
    children: [], style: {}, dataset: {}, _html: '',
    classList: {
      add: (...cs) => cs.forEach((c) => c && classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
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

    // Gộp liên tiếp nhiều lượt úp P/B bí mật của đối thủ (kể cả qua nhiều lần append) + ATTACK_NEGATED + SVG + memoize
    let h2 = appendTagHistory([], maskTagEventsForPlayer([{ type: 'CARD_SET', player: 1, team: 1, zone: 'spells', cardUid: 's1', cardId: 'coc_bach_dang' }], 0));
    h2 = appendTagHistory(h2, maskTagEventsForPlayer([{ type: 'CARD_SET', player: 1, team: 1, zone: 'spells', cardUid: 's2', cardId: 'non_la_an_than' }], 0));
    h2 = appendTagHistory(h2, maskTagEventsForPlayer([{ type: 'CARD_SET', player: 1, team: 1, zone: 'spells', cardUid: 's3', cardId: 'non_la_an_than' }], 0));
    h2 = appendTagHistory(h2, maskTagEventsForPlayer([{ type: 'CARD_SET', player: 1, team: 1, zone: 'spells', cardUid: 's4', cardId: 'non_la_an_than' }], 0));
    h2 = appendTagHistory(h2, maskTagEventsForPlayer([{ type: 'ATTACK_NEGATED', player: 2, team: 0, cardUid: 't_nl', cardId: 'non_la_an_than' }], 0));
    assert.equal(h2.filter((x) => x.kind === 'set').length, 1, '4 lá úp liên tiếp của 2A phải gộp thành đúng 1 dòng');
    assert.ok(h2[0].detail.includes('4'), 'Dòng gộp phải hiển thị 4 lá úp');
    const html2 = renderTagHistoryPanelHtml(h2, 0);
    assert.ok(html2.includes('tag-hist-ico') && !html2.includes('📜'), 'Tiêu đề Lịch sử dùng icon SVG Imperial Art');
    assert.ok(html2.includes('kind-negate') && html2.includes('data-hist-card="non_la_an_than"'), 'ATTACK_NEGATED phải hiện rõ trong lịch sử');
    assert.equal(renderTagHistoryPanelHtml(h2, 0), html2, 'Memoize phải trả đúng chuỗi HTML khi tham chiếu lịch sử không đổi');
  });

  test('Nón Lá Ẩn Thân (1vs1 & 2vs2 Co-op): chặn tuyệt đối đòn đánh kể cả Dã Đạo Thần Tướng & đồng đội bỏ qua không nuốt bẫy', () => {
    // 1vs1: Dã Đạo Thần Tướng (đánh nhiều quái) tấn công trực tiếp -> Nón Lá vô hiệu đòn, sinh 2 Ảo Ảnh & KHÓA luôn quái tấn công
    const g1 = createGame({ seed: 801, decks: [STARTER_DECK, STARTER_DECK], startingPlayer: 0 }).state;
    g1.turn = 3; g1.phase = 'BP'; g1.active = 0;
    const daDao = mkCard(g1, 'da_dao_than_tuong', 0); daDao.position = 'ATK'; daDao.faceUp = true; daDao.summonedTurn = 1;
    const trap1 = mkCard(g1, 'non_la_an_than', 1); trap1.faceUp = false; trap1.setTurn = 1;
    g1.players[0].monsters = [daDao, null, null, null, null];
    g1.players[1].monsters = [null, null, null, null, null];
    g1.players[1].spells = [trap1, null, null, null, null];
    const lpBefore = g1.players[1].lp;

    let r1 = dispatch(g1, { type: 'DECLARE_ATTACK', player: 0, attackerUid: daDao.uid, targetUid: null });
    assert.equal(r1.nextState.pending?.type, 'CHAIN_RESPONSE', '1vs1 phải mở cửa sổ phản đòn cho Nón Lá');
    const act1 = getLegalActions(r1.nextState, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === trap1.uid);
    assert.ok(act1, '1vs1 phải trả về hành động kích hoạt Nón Lá Ẩn Thân');
    r1 = dispatch(r1.nextState, act1);
    r1 = dispatch(r1.nextState, { type: 'PASS_CHAIN', player: 0 });
    assert.equal(r1.nextState.players[1].lp, lpBefore, 'LP phòng thủ không được mất dù chỉ 1 điểm');
    assert.equal(r1.nextState.players[1].monsters.filter((m) => m?.id === 'token_non_la').length, 2, 'Phải triệu hồi 2 Nón Lá Ảo Ảnh');
    assert.ok(r1.events.some((e) => e.type === 'ATTACK_NEGATED' && e.cardId === 'non_la_an_than'), 'Phải phát sự kiện ATTACK_NEGATED');
    const negLog = formatEvent(r1.events.find((e) => e.type === 'ATTACK_NEGATED'));
    assert.ok(negLog && !negLog.includes('Sự kiện:'), 'Nhật ký 1vs1 phải hiển thị câu tiếng Việt chuẩn cho ATTACK_NEGATED');
    const moreAtks = getLegalActions(r1.nextState, 0).filter((a) => a.type === 'DECLARE_ATTACK' && a.attackerUid === daDao.uid);
    assert.equal(moreAtks.length, 0, 'Quái đã bị Nón Lá vô hiệu đòn (kể cả Dã Đạo Thần Tướng) không được đánh tiếp vào 2 Ảo Ảnh');

    // 2vs2 Co-op (1A người + 1B người): 2A đánh trực tiếp, 1B có Nón Lá, 1A không có bẫy -> 1A PASS_CHAIN không được hủy bẫy của 1B!
    const g2 = createTagGame({
      seed: 802, decks: [STARTER_DECK, STARTER_DECK, STARTER_DECK, STARTER_DECK],
      startingPlayer: 1, seatTypes: ['human', 'ai', 'human', 'ai'], subMode: 'tag_coop'
    }).state;
    g2.turn = 4; g2.phase = 'BP'; g2.active = 1;
    const daDao2 = mkCard(g2, 'da_dao_than_tuong', 1); daDao2.position = 'ATK'; daDao2.faceUp = true; daDao2.summonedTurn = 2; daDao2.controller = 1;
    const trap2 = mkCard(g2, 'non_la_an_than', 2); trap2.faceUp = false; trap2.setTurn = 2; trap2.controller = 2;
    g2.teams[1].monsters = [daDao2, null, null, null, null, null];
    g2.teams[0].monsters = [null, null, null, null, null, null];
    g2.teams[0].spells = [trap2, null, null, null, null, null];
    const lp1ABefore = g2.players[0].lp, lp1BBefore = g2.players[2].lp;

    const atkDecl2 = getTagLegalActions(g2, 1).find((a) => a.type === 'DECLARE_ATTACK' && a.attackerUid === daDao2.uid);
    assert.ok(atkDecl2, '2A phải khai báo được đòn tấn công trực tiếp bằng Dã Đạo Thần Tướng');
    let r2 = dispatchTag(g2, atkDecl2);
    assert.equal(r2.nextState.pending?.type, 'CHAIN_RESPONSE');
    assert.equal(isTagViewerInControl(maskTagStateForPlayer(r2.nextState, 2), getTagLegalActions(r2.nextState, 2), 2), true, '1B giữ Nón Lá phải nhận được popup phản đòn');

    // Nếu 1A bấm KHÔNG (PASS_CHAIN) thì chỉ ẩn popup của 1A, cửa sổ bẫy VẪN giữ mở cho đồng đội 1B!
    r2 = dispatchTag(r2.nextState, { type: 'PASS_CHAIN', player: 0 });
    assert.equal(r2.nextState.pending?.type, 'CHAIN_RESPONSE', '1A bấm KHÔNG tuyệt đối không được đóng cửa sổ bẫy của đồng đội 1B');
    assert.equal(isTagViewerInControl(maskTagStateForPlayer(r2.nextState, 0), getTagLegalActions(r2.nextState, 0), 0), false, 'Sau khi 1A bấm KHÔNG, popup của 1A phải đóng');
    assert.equal(isTagViewerInControl(maskTagStateForPlayer(r2.nextState, 2), getTagLegalActions(r2.nextState, 2), 2), true, 'Đồng đội 1B vẫn giữ quyền kích hoạt Nón Lá');
    const act2 = getTagLegalActions(r2.nextState, 2).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === trap2.uid);
    assert.ok(act2, '2vs2 Co-op: 1B vẫn phải kích hoạt được Nón Lá Ẩn Thân');
    r2 = dispatchTag(r2.nextState, act2);
    if (r2.nextState.pending?.type === 'CHAIN_RESPONSE') r2 = dispatchTag(r2.nextState, { type: 'PASS_CHAIN', player: r2.nextState.pending.respondingTeam });
    assert.equal(r2.nextState.players[0].lp, lp1ABefore);
    assert.equal(r2.nextState.players[2].lp, lp1BBefore);
    assert.equal(r2.nextState.teams[0].monsters.filter((m) => m?.id === 'token_non_la').length, 2, '2vs2 phải gọi 2 Nón Lá Ảo Ảnh');
    const moreTagAtks = getTagLegalActions(r2.nextState, 1).filter((a) => a.type === 'DECLARE_ATTACK' && a.attackerUid === daDao2.uid);
    assert.equal(moreTagAtks.length, 0, '2vs2: Dã Đạo Thần Tướng sau khi bị Nón Lá chặn không được tấn công lại trong lượt đó');
  });

  test('Mộ bài 1vs1 & 2vs2: gộp đủ Mộ hai bên theo thứ tự mới nhất, không mất lá khi bị loại & luôn bấm soi được', () => {
    const st = createTagGame({ seed: 803, decks: [STARTER_DECK, STARTER_DECK, STARTER_DECK, STARTER_DECK], startingPlayer: 0 }).state;
    const c0 = mkCard(st, 'le_loi', 0), c2 = mkCard(st, 'non_la_an_than', 2), c1 = mkCard(st, 'pham_ngu_lao', 1), c3 = mkCard(st, 'cung_thu_co_loa', 3);
    pushTagGrave(st, 0, c0); pushTagGrave(st, 2, c2); pushTagGrave(st, 1, c1); pushTagGrave(st, 3, c3);
    const allyCards = collectTeamGraveCards(st, 0), oppCards = collectTeamGraveCards(st, 1);
    assert.deepEqual(allyCards.map((c) => c.id), ['non_la_an_than', 'le_loi'], 'Mộ phe ta phải gộp đủ 1A+1B xếp mới nhất lên đầu');
    assert.deepEqual(oppCards.map((c) => c.id), ['cung_thu_co_loa', 'pham_ngu_lao'], 'Mộ đối thủ phải gộp đủ 2A+2B xếp mới nhất lên đầu');
    assert.equal(allyCards[0]._seatTag, '1B');
    assert.equal(buildTagGraveTabs(st, 0).length, 6, 'Modal Mộ 2vs2 phải có đủ 6 tab (Phe ta, 1A, 1B, Đối thủ, 2A, 2B)');
    assert.equal(buildSoloGraveTabs(createGame({ seed: 804, decks: [STARTER_DECK, STARTER_DECK] }).state, 0).length, 2, 'Modal Mộ 1vs1 phải có 2 tab');
    const ownMon = mkCard(st, 'quang_trung', 1), stolenMon = mkCard(st, 'tran_hung_dao', 2), ownSpell = mkCard(st, 'thuan_thien_kiem', 1);
    ownMon.controller = 1; stolenMon.controller = 1; ownSpell.controller = 1;
    st.teams[1].monsters[0] = ownMon; st.teams[1].monsters[1] = stolenMon; st.teams[1].spells[0] = ownSpell;
    eliminateTagPlayer(st, 1, []);
    assert.ok(st.players[1].grave.some((c) => c.uid === ownMon.uid) && st.players[1].grave.some((c) => c.uid === ownSpell.uid), 'Bài của 2A khi bị loại phải vào Mộ 2A');
    assert.ok(st.players[2].grave.some((c) => c.uid === stolenMon.uid), 'Quái cướp của 1B phải trả về đúng Mộ 1B');
    const pileEl = makeEl(); renderPhysicalPile(pileEl, { count: 0, label: 'Mộ', kind: 'oppGrave', onClick: () => {} });
    assert.ok(pileEl.classList.contains('is-inspectable'), 'Ô Mộ phải gắn class .is-inspectable để không bao giờ bị khóa click');
  });

  test('2vs2 Online Giữ phòng & Sẵn sàng tái đấu: xong ván giữ nguyên kỳ thủ cũ, bật Sẵn sàng mở ván 2 & rời phòng mở ghế', async () => {
    const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
    const db = createMemoryTagDb({ enforceRules: true }), hDb = db.forUser('u_host'), gDb = db.forUser('u_mate'), nDb = db.forUser('u_new');
    const created = await createTagRoom(hDb, { subMode: 'tag_coop', hostUid: 'u_host', hostName: 'Long1A', hostDeck: STARTER_DECK });
    const joined = await joinTagRoom(gDb, { roomId: created.roomId, uid: 'u_mate', playerName: 'Zeta1B', playerDeck: STARTER_DECK });
    const hViews = [], gViews = [];
    const sHost = createTagOnlineSession({ transport: hDb, roomId: created.roomId, seat: 0, role: 'host', onViewUpdate: (v) => hViews.push(v) });
    const sGuest = createTagOnlineSession({ transport: gDb, roomId: created.roomId, seat: joined.seat, role: 'guest', onViewUpdate: (v) => gViews.push(v) });

    await sHost.startMatch(); await tick();
    assert.equal(hViews.at(-1)?.matchRound, 1); assert.equal(gViews.at(-1)?.matchRound, 1);
    await sHost.sendAction({ type: 'PROPOSE_SURRENDER', player: 0 }); await tick();
    await sGuest.sendAction({ type: 'VOTE_SURRENDER', player: 2, accept: true }); await tick(30);
    assert.equal(hViews.at(-1)?.state?.winner, 1, 'Ván 1 kết thúc sau phiếu 2/2');

    // Sau khi hết ván 1: cả 2 người thật tự về trạng thái Chưa sẵn sàng (không được bắt đầu sớm)
    const seatsAfterR1 = await hDb.get(`tagRooms/${created.roomId}/seats`);
    assert.equal(seatsAfterR1[0].ready, false); assert.equal(seatsAfterR1[2].ready, false);
    let blockedErr = ''; try { await sHost.startMatch(); } catch (e) { blockedErr = e.message; }
    assert.ok(/Sẵn sàng/i.test(blockedErr), 'Chặn bắt đầu ván 2 khi còn kỳ thủ chưa bấm Sẵn sàng');

    // Đồng đội 1B bấm Sẵn sàng TRƯỚC khi chủ phòng mở lại phòng chờ -> giữ nguyên trạng thái ready=true
    await sGuest.setMyReady(true, STARTER_DECK); await tick();
    await sHost.reopenLobby({ aiDifficulty: 'hard', startingPlayer: 2 }); await tick();
    const seatsWait = await hDb.get(`tagRooms/${created.roomId}/seats`);
    assert.equal(seatsWait[2].ready, true, 'Mở lại phòng chờ không được xóa trạng thái Sẵn sàng của đồng đội');

    // Kiểm tra giao diện Modal sau trận (giữ phòng / rời phòng) & Modal phòng chờ có nút Sẵn sàng
    const mEl = makeEl();
    renderPostDuelModal(mEl, { winner: 0, viewer: 0, isOnline: true, isTagRoom: true }, {});
    assert.ok(mEl.innerHTML.includes('Đấu tiếp (Giữ phòng)') && mEl.innerHTML.includes('Rời phòng'), 'Modal sau trận 2vs2 phải có nút Giữ phòng & Rời phòng');
    renderTagLobbyModal(mEl, { tab: 'coop', activeRoom: { roomId: created.roomId, seat: 0, role: 'host', subMode: 'tag_coop', matchRound: 1, inviteUrl: created.inviteUrl }, activeSeats: seatsWait, codeLen: 8, prefix: 'TAG' }, {});
    assert.ok(mEl.innerHTML.includes('data-tag-lb="toggle-ready"') && mEl.innerHTML.includes('Chờ tất cả Sẵn sàng (1/2)') && mEl.innerHTML.includes('Ván 2'));

    // Chủ phòng 1A bấm Sẵn sàng -> bắt đầu ván 2 trên CÙNG mã phòng -> cả 2 máy tự nhận ván 2 (seq reset về 1)
    await sHost.setMyReady(true, STARTER_DECK); await tick();
    await sHost.startMatch({ aiDifficulty: 'hard', startingPlayer: 2 }); await tick(30);
    assert.equal(hViews.at(-1)?.matchRound, 2); assert.equal(gViews.at(-1)?.matchRound, 2);
    assert.equal(gViews.at(-1)?.state?.winner, null, 'Khách 1B phải nhận ván 2 sạch sẽ dù seq ván 1 lớn hơn');
    assert.equal(gViews.at(-1)?.state?.active, 2, 'Áp dụng đúng người đi trước (1B) cho ván 2');

    // Đồng đội 1B chọn Rời phòng sau khi mở phòng chờ -> ghế 1B trống để người mới vào đúng phòng cũ
    await sHost.reopenLobby(); await sGuest.leaveRoom(); await tick();
    assert.equal((await hDb.get(`tagRooms/${created.roomId}/seats`))[2] || null, null, 'Rời phòng phải giải phóng ghế 1B');
    assert.equal((await joinTagRoom(nDb, { roomId: created.roomId, uid: 'u_new', playerName: 'BanMoi', playerDeck: STARTER_DECK })).seat, 2);
    sHost.destroy(); sGuest.destroy();
  });
}
