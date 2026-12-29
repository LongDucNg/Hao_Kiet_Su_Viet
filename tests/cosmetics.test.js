// Kiểm thử danh mục 10 Sân Đấu & 10 Lưng Bài (Cửa Hàng, Lưu trữ, Áp dụng 1vs1 & 2vs2, Render Lưng Bài)

import {
  ARENA_IDS, ARENA_ITEMS, DEFAULT_ARENA_ID, DEFAULT_SLEEVE_ID,
  SLEEVE_IDS, SLEEVE_ITEMS, getArenaById, getSleeveById, isValidArenaId, isValidSleeveId
} from '../js/data/cosmetics.js';
import { createDefaultProfile, createMemoryStorage, loadProfile, saveUiPreferences } from '../js/storage.js';
import { applyArenaThemeToEl, createCardBackSvg, setActiveSleeveTheme } from '../js/ui/cardview.js';
import { renderHubMenuScreen, resetHubView } from '../js/ui/menu_hub.js';

function createMockNode() {
  return {
    innerHTML: '', dataset: {},
    classList: { toggle() {}, add() {}, remove() {} },
    querySelector: () => createMockNode(),
    querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {}
  };
}

export function registerCosmeticsTests(test, assert) {
  test('Cửa Hàng: đủ 10 Sân Đấu & 10 Lưng Bài (4 gốc + 6 mới), không trùng mã và đủ song ngữ VI/EN', () => {
    assert.equal(ARENA_ITEMS.length, 10, 'Tổng số Sân Đấu');
    assert.equal(SLEEVE_ITEMS.length, 10, 'Tổng số Lưng Bài');
    assert.equal(new Set(ARENA_IDS).size, 10, 'Mã Sân Đấu không trùng');
    assert.equal(new Set(SLEEVE_IDS).size, 10, 'Mã Lưng Bài không trùng');

    for (const id of ['crimson', 'bach_dang', 'thang_long', 'lam_son', 'ha_long', 'tay_bac', 'trang_an', 'kinh_thanh_hue', 'hoi_an', 'son_doong']) {
      assert.ok(isValidArenaId(id), `Thiếu sân đấu ${id}`);
    }
    for (const id of ['trong_dong', 'long_phung', 'ngoc_bich', 'tu_kim', 'lac_long_quan', 'au_co', 'thanh_giong', 'thuy_tinh', 'son_tinh', 'an_duong_vuong']) {
      assert.ok(isValidSleeveId(id), `Thiếu lưng bài ${id}`);
    }
    for (const item of [...ARENA_ITEMS, ...SLEEVE_ITEMS]) {
      assert.ok(item.vi && item.en && item.descVi && item.descEn, `Thiếu text song ngữ cho ${item.id}`);
      if (item.img) assert.ok(item.img.startsWith('./assets/'), `Đường dẫn ảnh không hợp lệ: ${item.img}`);
    }
    assert.equal(getArenaById('khong_ton_tai').id, DEFAULT_ARENA_ID, 'Fallback sân đấu không hợp lệ');
    assert.equal(getSleeveById('khong_ton_tai'), null, 'Lưng bài không hợp lệ trả về null');
  });

  test('Cửa Hàng: lưu/tải 10 Sân Đấu & 10 Lưng Bài qua storage, giữ fallback an toàn khi dữ liệu lỗi', () => {
    const store = createMemoryStorage();
    let prof = createDefaultProfile();
    for (const arena of ARENA_ITEMS) {
      prof = saveUiPreferences(prof, { arenaTheme: arena.id }, store);
      assert.equal(prof.arenaTheme, arena.id, `Lưu arena ${arena.id}`);
      assert.equal(loadProfile(store).arenaTheme, arena.id, `Tải arena ${arena.id}`);
    }
    for (const sleeve of SLEEVE_ITEMS) {
      prof = saveUiPreferences(prof, { sleeveTheme: sleeve.id }, store);
      assert.equal(prof.sleeveTheme, sleeve.id, `Lưu sleeve ${sleeve.id}`);
      assert.equal(loadProfile(store).sleeveTheme, sleeve.id, `Tải sleeve ${sleeve.id}`);
    }
    const afterBad = saveUiPreferences(prof, { arenaTheme: 'bad_id', sleeveTheme: 'bad_sleeve' }, store);
    assert.equal(afterBad.arenaTheme, 'son_doong', 'Bỏ qua mã sân không hợp lệ');
    assert.equal(afterBad.sleeveTheme, 'an_duong_vuong', 'Bỏ qua mã lưng bài không hợp lệ');
  });

  test('Cửa Hàng: áp dụng nền ảnh Sân Đấu (CSS var + dọn biến khi đổi về sân gradient) & render 10 Lưng Bài', () => {
    const props = new Map();
    const el = { dataset: {}, style: { setProperty: (k, v) => props.set(k, v), removeProperty: (k) => props.delete(k) } };
    applyArenaThemeToEl(el, 'hoi_an');
    assert.equal(el.dataset.arena, 'hoi_an');
    assert.equal(el.dataset.arenaImg, '1');
    assert.ok(props.get('--arena-img')?.includes('arena_hoi_an.jpg'), 'Gắn biến --arena-img');
    assert.equal(props.get('--arena-border'), '#ffbe5c', 'Gắn biến --arena-border');

    applyArenaThemeToEl(el, 'bach_dang');
    assert.equal(el.dataset.arena, 'bach_dang');
    assert.equal(el.dataset.arenaImg, '0');
    assert.equal(props.has('--arena-img'), false, 'Xóa --arena-img khi chuyển về sân gradient');

    for (const sleeve of SLEEVE_ITEMS) {
      setActiveSleeveTheme(sleeve.id);
      const selfSvg = createCardBackSvg('self', 'stack-back-svg');
      if (sleeve.img) assert.ok(selfSvg.includes(sleeve.img), `Lưng bài ${sleeve.id} phải gắn đúng ảnh`);
      else assert.ok(selfSvg.includes('trong_dong_emblem.png'), `Lưng bài SVG ${sleeve.id} phải hiện trống đồng`);
    }
    const oppSvg = createCardBackSvg('opp', 'stack-back-svg');
    assert.ok(oppSvg.includes('trong_dong_emblem.png'), 'Lưng bài đối thủ không bị ghi đè bởi sleeve người chơi');
    const extraSvg = createCardBackSvg('extra', 'stack-back-svg');
    assert.ok(extraSvg.includes('#d9a8ff'), 'Lưng bài Bộ phụ giữ màu Tử Kim');
    setActiveSleeveTheme(DEFAULT_SLEEVE_ID);

    const sampleState = {
      stats: { wins: 0, losses: 0, byOpponent: {} }, ownedCounts: {}, totalCards: 185, unlockedCount: 40,
      audio: { muted: false, volume: 0.65 }, arenaTheme: 'kinh_thanh_hue', sleeveTheme: 'thanh_giong'
    };
    resetHubView('store-arenas');
    const rootA = createMockNode(), bodyA = createMockNode();
    rootA.querySelector = (sel) => (sel === '#hub-center-area' ? bodyA : createMockNode());
    renderHubMenuScreen(rootA, sampleState, {});
    for (const a of ARENA_ITEMS) assert.ok(bodyA.innerHTML.includes(`data-equip="${a.id}"`), `Store Arenas thiếu ${a.id}`);
    assert.ok(bodyA.innerHTML.includes('arena_ha_long.jpg'), 'Store Arenas phải hiển thị ảnh preview');

    resetHubView('store-sleeves');
    const rootS = createMockNode(), bodyS = createMockNode();
    rootS.querySelector = (sel) => (sel === '#hub-center-area' ? bodyS : createMockNode());
    renderHubMenuScreen(rootS, sampleState, {});
    for (const s of SLEEVE_ITEMS) assert.ok(bodyS.innerHTML.includes(`data-equip="${s.id}"`), `Store Sleeves thiếu ${s.id}`);
    assert.ok(bodyS.innerHTML.includes('sleeve_thanh_giong.jpg'), 'Store Sleeves phải hiển thị ảnh lưng bài');
    resetHubView('home');
  });
}
