// Kiểm thử Pop-up chọn bài hợp nhất giữa màn hình (1vs1 & 2vs2):
// Mọi bước chọn Hiến tế / Bỏ bài / Chọn mục tiêu / Triệu hồi từ tay / Đánh lại đều hiển thị trong Pop-up giữa màn hình,
// KHÔNG rơi vào ô góc trên bên trái (#status-banner / #tag-prompt-dock).

import { STARTER_DECK } from '../js/data/decks.js';
import { createGame, dispatch, getLegalActions } from '../js/engine/actions.js';
import { cloneState, createCardInstance, maskStateForPlayer } from '../js/engine/state.js';
import { createTagGame, maskTagStateForPlayer } from '../js/engine/tag_state.js';
import { dispatchTag, getTagLegalActions } from '../js/engine/tag_actions.js';
import { renderTagCenterPopup } from '../js/ui/duel_ux.js';
import { buildTagPromptDock } from '../js/ui/tag_slots.js';
import { renderActions, renderBanner, renderInteractivePanel, renderLog } from '../js/ui/prompts.js';

function makeMockEl(tag = 'div') {
  const listeners = new Map(), attrs = new Map(), classes = new Set();
  const el = {
    tagName: tag.toUpperCase(), children: [], style: {}, dataset: {}, _html: '', _text: '',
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
      el._html = String(v || ''); el.children = [];
      if (el._html.includes('effect-popup-inner')) {
        const inner = makeMockEl('div'); inner.className = 'effect-popup-inner';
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
    querySelectorAll: (sel) => {
      const cls = sel.startsWith('.') ? sel.slice(1) : null, out = [];
      const walk = (node) => {
        for (const ch of node.children || []) {
          if (cls && ch.classList?.contains(cls)) out.push(ch);
          walk(ch);
        }
      };
      walk(el);
      return out;
    }
  };
  return el;
}

function withDomEnv(fn) {
  const hasRealDoc = typeof document !== 'undefined';
  const createEl = (t = 'div') => (hasRealDoc ? document.createElement(t) : makeMockEl(t));
  if (!hasRealDoc) globalThis.document = { body: { classList: { contains: () => false } }, createElement: (t) => makeMockEl(t) };
  try { return fn(createEl); } finally { if (!hasRealDoc) delete globalThis.document; }
}

export function registerActionPickerTests(test, assert) {
  test('2vs2 Độc Trùng Diệt Binh: bấm CÓ trong Pop-up Chain -> bước chọn Hiến tế hiện ngay trong Pop-up giữa (góc trái trống)', () => {
    const base = createTagGame({ seed: 910, decks: [STARTER_DECK, STARTER_DECK, STARTER_DECK, STARTER_DECK], startingPlayer: 3 }).state;
    const st = cloneState(base);
    st.turn = 8; st.phase = 'M1'; st.active = 3; st.pending = null;
    // Đội 1 (seat 0 & 2): 1B (seat 2) đặt Độc Trùng Diệt Binh từ lượt trước + có quái ATK <= 1500 trên sân + có quái Lv<=6 trong Mộ cho Cướp Trại chọn
    st.teams[0].monsters[0] = { ...createCardInstance('tho_than_tuong', 2, 'm_tho'), controller: 2, faceUp: true, position: 'ATK', summonTurn: 6, equips: [] };
    st.teams[0].spells[2] = { ...createCardInstance('doc_trung_diet_binh', 2, 'tr_dtdb'), controller: 2, faceUp: false, setTurn: 6 };
    st.players[0].grave = [createCardInstance('tho_than_tuong', 0, 'gy_ct')];
    // Đội 2 (seat 3 = 2B) có quái ATK >= 1500 + kích hoạt Cướp Trại trên tay
    st.teams[1].monsters[0] = { ...createCardInstance('le_loi', 3, 'm_opp_ll'), controller: 3, faceUp: true, position: 'ATK', summonTurn: 6, equips: [] };
    st.players[3].hand = [createCardInstance('cuop_trai', 3, 'sp_ct')];

    const actCt = getTagLegalActions(st, 3).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'sp_ct');
    assert.ok(actCt, '2B phải kích hoạt được Cướp Trại');
    const r0 = dispatchTag(st, actCt);
    const r1 = r0.nextState.pending?.type === 'SELECT_TARGET'
      ? dispatchTag(r0.nextState, { type: 'SELECT_TARGET', player: 3, targetUid: 'gy_ct' })
      : r0;
    assert.equal(r1.nextState.pending?.type, 'CHAIN_RESPONSE', 'Sau khi 2B kích hoạt Cướp Trại phải mở cửa sổ phản đòn cho đội 1');

    const view1B = maskTagStateForPlayer(r1.nextState, 2);
    const legal1B = getTagLegalActions(r1.nextState, 2);
    assert.ok(legal1B.some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'tr_dtdb'), '1B phải có thể nối chuỗi Độc Trùng Diệt Binh');

    withDomEnv((createEl) => {
      // Bước 1: Pop-up Chain hiện nút CÓ -> bấm CÓ để kích hoạt Độc Trùng Diệt Binh
      const overlay = createEl('section');
      let chainPick = null;
      assert.equal(renderTagCenterPopup(overlay, view1B, legal1B, 2, { onAction: (a) => { chainPick = a; } }), true);
      overlay.querySelector('.pop-yes')?.click();
      assert.equal(chainPick?.type, 'ACTIVATE_EFFECT');
      assert.equal(chainPick?.cardUid, 'tr_dtdb');

      // Bước 2: Engine chuyển sang SELECT_COST_TRIBUTE
      const r2 = dispatchTag(r1.nextState, chainPick);
      assert.equal(r2.nextState.pending?.type, 'SELECT_COST_TRIBUTE', 'Độc Trùng Diệt Binh phải yêu cầu Hiến tế 1 quái ATK <= 1500');
      const viewCost = maskTagStateForPlayer(r2.nextState, 2);
      const legalCost = getTagLegalActions(r2.nextState, 2);

      // Góc trên bên trái (#tag-prompt-dock) PHẢI TRỐNG hoàn toàn!
      const dock = buildTagPromptDock(viewCost, legalCost, 2);
      assert.equal(dock.html, '', 'Góc trên trái phải hoàn toàn trống khi chọn Hiến tế Độc Trùng Diệt Binh');
      assert.equal(dock.actions.length, 0);

      // Pop-up giữa màn hình PHẢI hiển thị ngay thẻ Thổ Thần Tướng + nút Hiến tế
      let tribPick = null;
      const shown = renderTagCenterPopup(overlay, viewCost, legalCost, 2, { onAction: (a) => { tribPick = a; } });
      assert.equal(shown, true, 'renderTagCenterPopup phải mở Pop-up chọn Hiến tế ở giữa màn hình');
      assert.ok(overlay.classList.contains('prompt-mode-center'));
      assert.ok(overlay.querySelector('.action-picker-frame'), 'Phải dựng action-picker-frame ở giữa sân');
      const items = overlay.querySelectorAll('.picker-item');
      assert.equal(items.length, 1, 'Phải hiển thị đúng 1 quái hợp lệ (Thổ Thần Tướng)');

      // Kiểm tra nút "Xem sân" thu gọn & "Mở lại hộp chọn"
      overlay.querySelector('.picker-peek-btn')?.click();
      assert.equal(overlay.classList.contains('is-picker-minimized'), true, 'Bấm Xem sân phải thu gọn Pop-up để quan sát sân');
      overlay.querySelector('.picker-restore-btn')?.click();
      assert.equal(overlay.classList.contains('is-picker-minimized'), false, 'Bấm Mở lại hộp chọn phải hiện lại Pop-up');

      // Bấm nút Hiến tế trên lá bài trong Pop-up -> gửi SELECT_COST_TRIBUTE thành công
      items[0].children[1].click();
      assert.equal(tribPick?.type, 'SELECT_COST_TRIBUTE');
      assert.equal(tribPick?.targetUid, 'm_tho');
      const r3 = dispatchTag(r2.nextState, tribPick);
      assert.equal(r3.nextState.teams[0].monsters[0], null, 'Thổ Thần Tướng đã được hiến tế trả chi phí');
    });
  });

  test('2vs2 Pop-up hợp nhất: Thuận Thiên Kiếm hiện cả mục tiêu hợp lệ lẫn lá Đã gắn trùng, Mộ bài không mở trùng 2 modal', () => {
    const base = createTagGame({ seed: 911, decks: [STARTER_DECK, STARTER_DECK, STARTER_DECK, STARTER_DECK], startingPlayer: 0 }).state;
    const st = cloneState(base);
    st.phase = 'M1'; st.active = 0; st.pending = null;
    st.teams[0].monsters[0] = { ...createCardInstance('le_loi', 0, 'tm_ll'), controller: 0, faceUp: true, position: 'ATK', summonTurn: 1, equips: ['teq_1'] };
    st.teams[0].monsters[1] = { ...createCardInstance('hai_ba_trung', 2, 'tm_hbt'), controller: 2, faceUp: true, position: 'ATK', summonTurn: 1, equips: [] };
    st.teams[0].spells[0] = { ...createCardInstance('thuan_thien_kiem', 0, 'teq_1'), controller: 0, faceUp: true, equipTargetUid: 'tm_ll' };
    st.players[0].hand = [createCardInstance('thuan_thien_kiem', 0, 'teq_2')];

    const actEq = getTagLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'teq_2');
    const r1 = dispatchTag(st, actEq);
    const view = maskTagStateForPlayer(r1.nextState, 0), legal = getTagLegalActions(r1.nextState, 0);

    // Góc trái trống sạch cho SELECT_TARGET trên sân + các pending modal khác (ROLL_DICE, CHOOSE_COIN, SELECT_POSITION)
    assert.equal(buildTagPromptDock(view, legal, 0).html, '');
    for (const pt of ['ROLL_DICE', 'CHOOSE_COIN', 'SELECT_POSITION']) {
      const sTmp = cloneState(view); sTmp.pending = { type: pt, player: 0 };
      assert.equal(buildTagPromptDock(sTmp, [], 0).html, '', `${pt} không được rò rỉ chữ ra góc trên trái`);
    }

    withDomEnv((createEl) => {
      const overlay = createEl('section');
      let pickedAct = null, dupClicked = null;
      assert.equal(renderTagCenterPopup(overlay, view, legal, 0, {
        onAction: (a) => { pickedAct = a; },
        onDuplicateEquip: (info) => { dupClicked = info; }
      }), true);
      const items = overlay.querySelectorAll('.picker-item');
      assert.equal(items.length, 2, 'Phải hiện cả Hai Bà Trưng (hợp lệ) lẫn Lê Lợi (đã gắn trùng bị làm mờ)');
      assert.equal(items[1].classList.contains('is-dup-blocked'), true);
      items[1].children[1].click();
      assert.equal(dupClicked?.monsterId, 'le_loi', 'Bấm vào lá Đã gắn trùng phải kích hoạt Pop-up cảnh báo trùng Trang bị');
      items[0].children[1].click();
      assert.equal(pickedAct?.targetUid, 'tm_hbt', 'Bấm chọn Hai Bà Trưng phải gửi SELECT_TARGET');

      // Mộ bài (Hồi Sinh Hào Kiệt): renderTagCenterPopup trả về false để không mở chồng 2 Pop-up với grave_picker
      const stGy = cloneState(base);
      stGy.phase = 'M1'; stGy.active = 0; stGy.pending = null;
      stGy.players[0].grave = [createCardInstance('le_loi', 0, 'gy_ll')];
      stGy.players[0].hand = [createCardInstance('hoi_sinh_hao_kiet', 0, 'sp_hs')];
      const actHs = getTagLegalActions(stGy, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'sp_hs');
      const rGy = dispatchTag(stGy, actHs);
      assert.equal(renderTagCenterPopup(overlay, maskTagStateForPlayer(rGy.nextState, 0), getTagLegalActions(rGy.nextState, 0), 0, {}), false, 'Mục tiêu Mộ bài phải nhường cho grave_picker, không mở trùng');
    });
  });

  test('1vs1 Pop-up hợp nhất: SELECT_COST_TRIBUTE / SELECT_TARGET / DISCARD_HAND_LIMIT hiện ở giữa & góc trái sạch', () => {
    const base = createGame({ seed: 912, decks: [STARTER_DECK, STARTER_DECK], startingPlayer: 0, skipShuffle: true }).state;
    const st = cloneState(base);
    st.phase = 'M1'; st.active = 0; st.pending = null;
    st.players[0].monsters[0] = { ...createCardInstance('tho_than_tuong', 0, 'm_nq'), faceUp: true, position: 'ATK', summonTurn: 1, equips: [] };
    st.players[0].spells[0] = { ...createCardInstance('doc_trung_diet_binh', 0, 'tr_1v1'), faceUp: false, setTurn: 0 };
    st.players[1].monsters[0] = { ...createCardInstance('le_loi', 1, 'm_e1'), faceUp: true, position: 'ATK', summonTurn: 1, equips: [] };
    st.turn = 2;

    const actTr = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'tr_1v1');
    assert.ok(actTr, '1vs1 phải kích hoạt được Độc Trùng Diệt Binh');
    const r1 = dispatch(st, actTr);
    assert.equal(r1.nextState.pending?.type, 'SELECT_COST_TRIBUTE');
    const view = maskStateForPlayer(r1.nextState, 0), legal = getLegalActions(r1.nextState, 0);

    withDomEnv((createEl) => {
      const statusBanner = createEl('section');
      const promptPanel = createEl('section');
      const promptStripDock = createEl('section');
      const actionButtons = createEl('div');
      const mockUi = { statusBanner, promptPanel, promptStripDock, actionButtons };

      renderBanner(mockUi, view, null);
      assert.equal(statusBanner.classList.contains('hidden'), true, '1vs1 #status-banner góc trái phải ẩn khi Pop-up giữa màn hình đảm nhận');

      renderActions(mockUi, legal, { onAction: () => {} }, view, 0);
      assert.equal(actionButtons.classList.contains('hidden'), true, '1vs1 #action-buttons góc trái phải ẩn CANCEL_PENDING trùng lặp');

      let chosen = null;
      renderInteractivePanel(mockUi, view, legal, 0, { onAction: (a) => { chosen = a; } });
      assert.ok(promptPanel.classList.contains('prompt-mode-center'), '1vs1 phải mở prompt-mode-center');
      assert.ok(promptPanel.querySelector('.action-picker-frame'), '1vs1 phải dựng action-picker-frame');
      const items = promptPanel.querySelectorAll('.picker-item');
      assert.equal(items.length, 1);
      items[0].children[1].click();
      assert.equal(chosen?.type, 'SELECT_COST_TRIBUTE');
      assert.equal(chosen?.targetUid, 'm_nq');

      // Kiểm tra DISCARD_HAND_LIMIT trong 1vs1 cũng mở Pop-up giữa
      const stDisc = cloneState(base);
      stDisc.pending = { type: 'DISCARD_HAND_LIMIT', player: 0, count: 1 };
      const discLegal = getLegalActions(stDisc, 0);
      let discPick = null;
      renderInteractivePanel(mockUi, maskStateForPlayer(stDisc, 0), discLegal, 0, { onAction: (a) => { discPick = a; } });
      assert.ok(promptPanel.querySelector('.action-picker-frame'));
      promptPanel.querySelectorAll('.picker-item')[0].children[1].click();
      assert.equal(discPick?.type, 'SELECT_DISCARD');
    });
  });

  test('1vs1 Data Log cột phải: áp dụng mọi trận (AI/PvP/Online), gom bài úp địch không lộ tên, soi chi tiết & memoize 0ms', () => {
    const rawEvents = [
      { type: 'TURN_START', turn: 2, active: 0 },
      { type: 'MONSTER_SUMMONED', player: 0, slot: 0, cardUid: 'm1', cardId: 'le_loi', method: 'NORMAL', position: 'ATK', faceUp: true },
      { type: 'CARD_SET', player: 1, zone: 'spells', slot: 0, cardUid: 'es1', cardId: 'coc_bach_dang' },
      { type: 'CARD_SET', player: 1, zone: 'spells', slot: 1, cardUid: 'es2', cardId: 'non_la_an_than' },
      { type: 'CARD_SET', player: 1, zone: 'spells', slot: 2, cardUid: 'es3', cardId: 'non_la_an_than' },
      { type: 'ATTACK_NEGATED', player: 0, cardUid: 'nl1', cardId: 'non_la_an_than' }
    ];
    const dock = makeMockEl('div'), logCount = makeMockEl('span'), eventLog = makeMockEl('ul'), logDrawer = makeMockEl('aside');
    logDrawer.classList.add('hidden');
    let inspectedDef = null;
    const mockUi = { soloHistoryDock: dock, logCount, eventLog, logDrawer };

    renderLog(mockUi, rawEvents, 0, null, { onInspectDef: (d) => { inspectedDef = d; } });
    assert.ok(dock.innerHTML.includes('id="solo-history-panel"') && dock.innerHTML.includes('id="solo-history-list"'));
    assert.ok(dock.innerHTML.includes('BẠN') && dock.innerHTML.includes('ĐỊCH'), '1vs1 Data Log phải gắn nhãn BẠN / ĐỊCH');
    assert.ok(dock.innerHTML.includes('3 lá úp'), '3 lá úp liên tiếp của đối thủ phải gom gọn thành 1 dòng');
    assert.equal(dock.innerHTML.includes('coc_bach_dang'), false, 'Tuyệt đối không lộ tên lá úp của đối thủ trong 1vs1 Data Log');
    assert.ok(dock.innerHTML.includes('data-hist-card="le_loi"') && dock.innerHTML.includes('data-hist-card="non_la_an_than"'));
    assert.equal(eventLog.children.length, 0, 'Khi ngăn Nhật ký chi tiết đang đóng, không dựng DOM thừa ở #event-log');

    // Gọi lại với cùng mảng rawEvents -> memoize 0ms không ghi đè DOM
    const snap = dock._html;
    dock._html = snap + '<!--keep-->';
    renderLog(mockUi, rawEvents, 0, null, { onInspectDef: (d) => { inspectedDef = d; } });
    assert.ok(dock._html.endsWith('<!--keep-->'), 'Memoize 0ms phải bỏ qua render lại khi lịch sử không đổi');

    // Nhấp bài trong Data Log -> gọi onInspectDef soi chi tiết ngay
    dock._onHistInspect?.('le_loi');
    assert.equal(inspectedDef?.id, 'le_loi', 'Chạm bài trong 1vs1 Data Log phải soi chi tiết lá bài');
  });
}
