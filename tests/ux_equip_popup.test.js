// Kiểm thử: (1) Chặn gắn trùng Thuận Thiên Kiếm / Trang bị cùng tên + Pop-up thông báo (1vs1 & 2vs2),
// (2) Pop-up kích hoạt hiệu ứng giữa màn hình trong 2vs2 (không còn nằm góc trên trái),
// (3) Chuyển sân mượt FLIP khi nới rộng / thu gọn bàn đấu.

import { STARTER_DECK } from '../js/data/decks.js';
import { createGame, dispatch, getLegalActions } from '../js/engine/actions.js';
import { cloneState, createCardInstance, maskStateForPlayer } from '../js/engine/state.js';
import { createTagGame, maskTagStateForPlayer } from '../js/engine/tag_state.js';
import { dispatchTag, getTagLegalActions } from '../js/engine/tag_actions.js';
import { getDuplicateEquipBlockInfo, hasSameEquipAttached } from '../js/engine/card_mechanics.js';
import { getDisabledCardMenuItems } from '../js/engine/effect_inspect.js';
import { buildTagPromptDock } from '../js/ui/tag_slots.js';
import { describeChainPromptHeadline } from '../js/ui/effect_popup.js';
import { animateArenaResize, captureArenaRects, dedupeByCardId, openDuplicateEquipPopup, renderTagCenterPopup } from '../js/ui/duel_ux.js';
import { renderInteractivePanel } from '../js/ui/prompts.js';

function makeMockEl(tag = 'div', rect = null) {
  const listeners = new Map(), attrs = new Map(), classes = new Set();
  const el = {
    tagName: tag.toUpperCase(),
    children: [],
    style: {},
    dataset: {},
    _html: '',
    _text: '',
    _animCalls: [],
    classList: {
      add: (...cs) => cs.forEach((c) => c && classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
      contains: (c) => classes.has(c)
    },
    get className() { return [...classes].join(' '); },
    set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
    get innerHTML() { return el._html; },
    set innerHTML(v) {
      el._html = String(v || '');
      el.children = [];
      if (el._html.includes('effect-popup-inner')) {
        const inner = makeMockEl('div'); inner.className = 'effect-popup-inner';
        if (el._html.includes('dup-equip-ok')) {
          const okBtn = makeMockEl('button'); okBtn.className = 'pop-brush-btn pop-yes dup-equip-ok';
          inner.appendChild(okBtn);
        }
        el.children.push(inner);
      }
    },
    get textContent() { return el._text || el._html; },
    set textContent(v) { el._text = String(v || ''); },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => attrs.get(k) ?? null,
    appendChild: (c) => { el.children.push(c); return c; },
    addEventListener: (ev, fn) => { (listeners.get(ev) || listeners.set(ev, []).get(ev)).push(fn); },
    click: () => { for (const fn of listeners.get('click') || []) fn({ target: el, stopPropagation() {} }); },
    querySelector: (sel) => {
      const cls = sel.startsWith('.') ? sel.slice(1) : null;
      const walk = (node) => {
        for (const ch of node.children || []) {
          if (cls && ch.classList?.contains(cls)) return ch;
          const deep = walk(ch);
          if (deep) return deep;
        }
        return null;
      };
      return walk(el);
    },
    getBoundingClientRect: () => rect || { left: 0, top: 0, width: 0, height: 0 },
    animate: (frames, opts) => {
      el._animCalls.push({ frames, opts });
      return { cancel() {}, onfinish: null, oncancel: null };
    }
  };
  return el;
}

export function registerUxEquipPopupTests(test, assert) {
  test('1vs1 Thuận Thiên Kiếm: chặn chọn quái đã gắn sẵn cùng tên, cho phép chọn quái khác & trang bị tên khác', () => {
    const base = createGame({ seed: 711, decks: [STARTER_DECK, STARTER_DECK], startingPlayer: 0, skipShuffle: true }).state;
    const st = cloneState(base);
    st.phase = 'M1'; st.active = 0; st.pending = null;
    st.players[0].monsters[0] = { ...createCardInstance('le_loi', 0, 'm_ll'), faceUp: true, position: 'ATK', summonTurn: 1, equips: ['eq_1'] };
    st.players[0].monsters[1] = { ...createCardInstance('nghia_quan_lam_son', 0, 'm_nq'), faceUp: true, position: 'ATK', summonTurn: 1, equips: [] };
    st.players[0].spells[0] = { ...createCardInstance('thuan_thien_kiem', 0, 'eq_1'), faceUp: true, equipTargetUid: 'm_ll' };
    st.players[0].hand = [
      createCardInstance('thuan_thien_kiem', 0, 'eq_2'),
      createCardInstance('binh_thu_yeu_luoc', 0, 'eq_diff')
    ];

    assert.equal(hasSameEquipAttached(st, st.players[0].monsters[0], 'thuan_thien_kiem', false), true);
    assert.equal(hasSameEquipAttached(st, st.players[0].monsters[1], 'thuan_thien_kiem', false), false);

    // Kích hoạt Thuận Thiên Kiếm #2 -> validTargetUids chỉ có m_nq (loại trừ m_ll đã gắn sẵn)
    const actEq2 = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'eq_2');
    assert.ok(actEq2, 'Thuận Thiên Kiếm #2 phải kích hoạt được khi còn quái khác chưa trang bị');
    const r1 = dispatch(st, actEq2);
    assert.equal(r1.nextState.pending?.type, 'SELECT_TARGET');
    assert.deepEqual(r1.nextState.pending.validTargetUids, ['m_nq'], 'Chỉ quái chưa gắn Thuận Thiên Kiếm mới là mục tiêu hợp lệ');

    // Click nhầm vào Lê Lợi (đã có Thuận Thiên Kiếm) -> phát hiện bị chặn để mở Pop-up cảnh báo
    const view = maskStateForPlayer(r1.nextState, 0);
    const blockInfo = getDuplicateEquipBlockInfo(view, 'm_ll', false);
    assert.ok(blockInfo && blockInfo.equipId === 'thuan_thien_kiem' && blockInfo.monsterId === 'le_loi' && blockInfo.allEquipped === false);
    assert.equal(getDuplicateEquipBlockInfo(view, 'm_nq', false), null, 'Quái hợp lệ không bị cảnh báo');

    // Chọn quái khác (m_nq) -> gắn thành công
    const r2 = dispatch(r1.nextState, { type: 'SELECT_TARGET', player: 0, targetUid: 'm_nq' });
    const eq2OnField = r2.nextState.players[0].spells.find((s) => s?.uid === 'eq_2');
    assert.equal(eq2OnField?.equipTargetUid, 'm_nq', 'Thuận Thiên Kiếm #2 gắn vào Nghĩa Quân Lam Sơn');

    // Cả 2 quái đều đã có Thuận Thiên Kiếm -> Thuận Thiên Kiếm #3 không kích hoạt được + trả về cảnh báo duplicateEquip
    const stAll = cloneState(r2.nextState);
    stAll.players[0].hand.push(createCardInstance('thuan_thien_kiem', 0, 'eq_3'));
    const legalAll = getLegalActions(stAll, 0);
    assert.equal(legalAll.some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'eq_3'), false, 'Không thể kích hoạt Thuận Thiên Kiếm #3 khi mọi quái đều đã gắn');
    const dis = getDisabledCardMenuItems(stAll, 0, 'eq_3', legalAll);
    assert.ok(dis.some((d) => d.duplicateEquip?.equipId === 'thuan_thien_kiem' && d.duplicateEquip?.allEquipped === true), 'Menu bị mờ phải báo rõ lý do trùng Trang bị');

    // Trang bị KHÁC TÊN (Binh Thư Yếu Lược) vẫn chọn được Lê Lợi đang đeo Thuận Thiên Kiếm
    const actDiff = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'eq_diff');
    assert.ok(actDiff, 'Trang bị khác tên phải kích hoạt được');
    const rDiff = dispatch(st, actDiff);
    assert.ok(rDiff.nextState.pending?.validTargetUids?.includes('m_ll'), 'Trang bị khác tên vẫn gắn được lên Lê Lợi');
  });

  test('2vs2 Thuận Thiên Kiếm: chặn gắn trùng kể cả khi đồng đội 1B đã trang bị lên quái 1A', () => {
    const base = createTagGame({ seed: 712, decks: [STARTER_DECK, STARTER_DECK, STARTER_DECK, STARTER_DECK], startingPlayer: 0 }).state;
    const st = cloneState(base);
    st.phase = 'M1'; st.active = 0; st.pending = null;
    st.teams[0].monsters[0] = { ...createCardInstance('sam_lam_than_tuong', 0, 't_sl'), controller: 0, faceUp: true, position: 'ATK', summonTurn: 1, equips: ['t_eq1'] };
    st.teams[0].monsters[1] = { ...createCardInstance('hai_ba_trung', 2, 't_hbt'), controller: 2, faceUp: true, position: 'ATK', summonTurn: 1, equips: [] };
    // Đồng đội 1B (seat 2) đã gắn Thuận Thiên Kiếm vào Sâm Lâm Thần Tướng
    st.teams[0].spells[0] = { ...createCardInstance('thuan_thien_kiem', 2, 't_eq1'), controller: 2, faceUp: true, equipTargetUid: 't_sl' };
    st.players[0].hand = [createCardInstance('thuan_thien_kiem', 0, 't_eq2')];

    const actTagEq2 = getTagLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 't_eq2');
    assert.ok(actTagEq2, '2vs2 Thuận Thiên Kiếm #2 phải kích hoạt được khi còn Hai Bà Trưng chưa đeo');
    const r1 = dispatchTag(st, actTagEq2);
    assert.equal(r1.nextState.pending?.type, 'SELECT_TARGET');
    assert.deepEqual(r1.nextState.pending.validTargetUids, ['t_hbt'], '2vs2 chỉ cho phép chọn Hai Bà Trưng chưa có Thuận Thiên Kiếm');

    const view = maskTagStateForPlayer(r1.nextState, 0);
    const dup = getDuplicateEquipBlockInfo(view, 't_sl', true);
    assert.ok(dup && dup.equipId === 'thuan_thien_kiem' && dup.monsterId === 'sam_lam_than_tuong', 'Click vào Sâm Lâm Thần Tướng phải hiện cảnh báo trùng Thuận Thiên Kiếm');

    // Khi chỉ còn 1 quái đã đeo Thuận Thiên Kiếm -> bị chặn & báo duplicateEquip
    const stOne = cloneState(st);
    stOne.teams[0].monsters[1] = null;
    const legalOne = getTagLegalActions(stOne, 0);
    assert.equal(legalOne.some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 't_eq2'), false);
    const dis = getDisabledCardMenuItems(stOne, 0, 't_eq2', legalOne);
    assert.ok(dis.some((d) => d.duplicateEquip?.equipId === 'thuan_thien_kiem' && d.duplicateEquip?.allEquipped === true));
  });

  test('2vs2 Pop-up kích hoạt giữa màn hình: góc trên trái sạch nút, Pop-up giữa hoạt động & FLIP chuyển sân mượt', () => {
    const base = createTagGame({ seed: 713, decks: [STARTER_DECK, STARTER_DECK, STARTER_DECK, STARTER_DECK], startingPlayer: 0 }).state;
    const st = cloneState(base);
    st.phase = 'M1'; st.active = 0;
    st.pending = {
      type: 'CONFIRM_TRIGGER', player: 0,
      trigger: { cardUid: 'll_1', cardId: 'le_loi', effectIndex: 0, speed: 1, player: 0 }
    };
    const legal = [
      { type: 'ACCEPT_TRIGGER', player: 0 },
      { type: 'DECLINE_TRIGGER', player: 0 }
    ];

    // Góc trên trái (#tag-prompt-dock) KHÔNG còn hiển thị nút kích hoạt Lê Lợi
    const dock = buildTagPromptDock(st, legal, 0, null);
    assert.equal(dock.actions.length, 0, 'CONFIRM_TRIGGER không còn xuất hiện ở góc trên trái');
    assert.equal(dock.html, '', 'Banner góc trên trái phải rỗng khi Pop-up giữa màn hình đảm nhận');

    // Mô tả chuỗi 2vs2 phân biệt đúng Bạn / Đồng đội / Đối thủ
    const chainView = cloneState(st);
    chainView.chain = [{ linkNumber: 1, player: 2, cardId: 'hich_tuong_si' }];
    const allyHead = describeChainPromptHeadline(chainView, 0, { is2v2: true });
    assert.ok(allyHead.headline.includes('1B'), '2vs2 Chain Pop-up phải gọi đúng ghế đồng đội 1B');

    // Kiểm tra DOM Pop-up giữa màn hình + Pop-up cảnh báo trùng Trang bị + FLIP chuyển sân (chạy cả trình duyệt thật lẫn Node.js)
    const hasRealDoc = typeof document !== 'undefined';
    const createEl = (t) => (hasRealDoc ? document.createElement(t) : makeMockEl(t));
    if (!hasRealDoc) globalThis.document = { body: { classList: { contains: () => false } }, createElement: (t) => makeMockEl(t) };
    try {
      const overlay = createEl('section');
      let picked = null;
      const shown = renderTagCenterPopup(overlay, st, legal, 0, { onAction: (a) => { picked = a; } }, { animBusy: false });
      assert.equal(shown, true, 'renderTagCenterPopup phải mở Pop-up giữa màn hình cho CONFIRM_TRIGGER');
      assert.ok(overlay.classList.contains('prompt-mode-center'), 'Overlay phải mang class prompt-mode-center');
      assert.ok(overlay.querySelector('.effect-popup-frame'), 'Phải dựng khung effect-popup-frame ở giữa sân');
      overlay.querySelector('.pop-yes')?.click();
      assert.equal(picked?.type, 'ACCEPT_TRIGGER', 'Bấm CÓ trên Pop-up giữa màn hình phải gửi ACCEPT_TRIGGER');

      // Kiểm tra Pop-up cảnh báo trùng Thuận Thiên Kiếm & nút đóng
      const modal = createEl('div');
      const opened = openDuplicateEquipPopup(modal, { equipId: 'thuan_thien_kiem', monsterId: 'le_loi', allEquipped: false });
      assert.equal(opened, true, 'openDuplicateEquipPopup phải mở modal cảnh báo');
      assert.equal(modal.classList.contains('hidden'), false);
      assert.ok(modal.querySelector('.dup-equip-modal'), 'Modal cảnh báo phải có class dup-equip-modal');
      modal.querySelector('.dup-equip-ok')?.click();
      assert.equal(modal.classList.contains('hidden'), true, 'Bấm Chọn lá khác phải đóng Pop-up sạch sẽ');

      // Kiểm tra FLIP chuyển sân mượt khi .brocade-mat nới rộng / thu gọn
      const prevRoot = makeMockEl('section');
      const prevMat = makeMockEl('section', { left: 260, top: 48, width: 780, height: 560 }); prevMat.className = 'brocade-mat';
      const prevHand = makeMockEl('section', { left: 260, top: 612, width: 780, height: 42 }); prevHand.className = 'self-hand-dock';
      prevRoot.appendChild(prevMat); prevRoot.appendChild(prevHand);
      const rects = captureArenaRects(prevRoot);

      const nextRoot = makeMockEl('section');
      const nextMat = makeMockEl('section', { left: 260, top: 48, width: 780, height: 446 }); nextMat.className = 'brocade-mat';
      const nextHand = makeMockEl('section', { left: 260, top: 500, width: 780, height: 156 }); nextHand.className = 'self-hand-dock';
      nextRoot.appendChild(nextMat); nextRoot.appendChild(nextHand);

      const didAnim = animateArenaResize(nextRoot, rects, { durationMs: 780, speed: 1, handSwitched: true });
      assert.equal(didAnim, true, 'animateArenaResize phải kích hoạt hiệu ứng FLIP khi sân thay đổi kích thước');
      assert.equal(nextMat._animCalls.length, 1, 'Sân brocade-mat phải chạy đúng 1 animation mượt');
      assert.equal(nextMat._animCalls[0].opts.duration, 780, 'Thời lượng chuyển sân mặc định là 780ms chậm rãi');
      assert.equal(nextHand._animCalls.length, 1, 'Thanh tay bài cũng phải trượt mượt đồng bộ');

      // Kiểm tra gộp lá trùng tên khi Tìm bài từ Bộ bài (SELECT_SEARCH) trong cả 1vs1 và 2vs2
      const dupIds = ['hoa_than_tuong', 'hoa_than_tuong', 'hoa_than_tuong', 'kim_than_tuong', 'kim_than_tuong', 'moc_than_tuong'];
      const cands = dupIds.map((id, i) => ({ uid: `sr_${i}`, id }));
      const searchActs = cands.map((c) => ({ type: 'SELECT_SEARCH', player: 0, cardUid: c.uid }));
      const grouped = dedupeByCardId(cands, (c) => c.id);
      assert.equal(grouped.length, 3, '6 bản sao của 3 tên bài chỉ được gom thành 3 mục duy nhất');
      assert.deepEqual(grouped.map((g) => g.count), [3, 2, 1], 'Số bản sao mỗi tên phải đếm chính xác [3, 2, 1]');

      const tagSearchOverlay = createEl('section');
      const stSearch = cloneState(st);
      stSearch.pending = { type: 'SELECT_SEARCH', player: 0, cardUids: cands.map((c) => c.uid), candidates: cands };
      let chosen2v2 = null;
      renderTagCenterPopup(tagSearchOverlay, stSearch, searchActs, 0, { onAction: (a) => { chosen2v2 = a; } }, { animBusy: false });
      const tagGrid = tagSearchOverlay.querySelector('.picker-grid');
      assert.equal(tagGrid?.children?.length, 3, '2vs2 Pop-up Tìm bài chỉ hiển thị đúng 3 thẻ cho 3 tên bài khác nhau');
      tagGrid.children[1].children[1].click();
      assert.equal(chosen2v2?.cardUid, 'sr_3', 'Bấm chọn Kim Thần Tướng phải gửi đúng hành động SELECT_SEARCH');

      const panel1v1 = createEl('section');
      const st1v1 = cloneState(createGame({ seed: 714, decks: [STARTER_DECK, STARTER_DECK], startingPlayer: 0, skipShuffle: true }).state);
      st1v1.pending = { type: 'SELECT_SEARCH', player: 0, cardUids: cands.map((c) => c.uid), candidates: cands };
      let chosen1v1 = null;
      renderInteractivePanel({ promptPanel: panel1v1, promptStripDock: null }, st1v1, searchActs, 0, {
        searchCardMap: new Map(cands.map((c) => [c.uid, c.id])),
        onAction: (a) => { chosen1v1 = a; }
      });
      const grid1v1 = panel1v1.querySelector('.picker-grid');
      assert.equal(grid1v1?.children?.length, 3, '1vs1 Pop-up Tìm bài chỉ hiển thị đúng 3 thẻ cho 3 tên bài khác nhau');
      grid1v1.children[0].children[1].click();
      assert.equal(chosen1v1?.cardUid, 'sr_0', '1vs1 bấm chọn Hỏa Thần Tướng phải gửi đúng hành động SELECT_SEARCH');
    } finally {
      if (!hasRealDoc) delete globalThis.document;
    }
  });
}
