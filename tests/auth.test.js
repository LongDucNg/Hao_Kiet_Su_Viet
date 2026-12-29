// Kiểm thử hệ thống Tài khoản (Email + Mật khẩu + Google + Đồng bộ tiến trình đám mây)

import { PRESET_DECKS, STARTER_DECK } from '../js/data/decks.js';
import { formatAuthError, mergeCloudProfile, readCachedAuthUser, validateAuthInput, writeCachedAuthUser } from '../js/net/auth.js';
import { hasProfileSyncDiff, renderAuthModal } from '../js/ui/auth_ui.js';
import { renderHubMenuScreen, resetHubView, updateHubAccountBtn } from '../js/ui/menu_hub.js';
import { setLang } from '../js/i18n.js';

export function registerAuthTests(test, assert) {
  test('Tài khoản: validateAuthInput & formatAuthError kiểm tra chặt Email, mật khẩu, tên kỳ thủ và mã lỗi Firebase', () => {
    setLang('vi');
    assert.equal(validateAuthInput({ mode: 'login', email: 'bad', password: '123456' }).ok, false);
    assert.equal(validateAuthInput({ mode: 'login', email: 'a@b.vn', password: '123' }).ok, false);
    assert.equal(validateAuthInput({ mode: 'login', email: 'a@b.vn', password: 'secret1' }).ok, true);
    assert.equal(validateAuthInput({ mode: 'register', email: 'a@b.vn', password: 'secret1', displayName: 'A' }).ok, false);
    assert.equal(validateAuthInput({ mode: 'register', email: 'a@b.vn', password: 'secret1', confirmPassword: 'wrong', displayName: 'Lê Lợi' }).ok, false);
    assert.equal(validateAuthInput({ mode: 'register', email: 'a@b.vn', password: 'secret1', confirmPassword: 'secret1', displayName: 'Lê Lợi' }).ok, true);
    assert.equal(validateAuthInput({ mode: 'reset', email: 'a@b.vn' }).ok, true);

    assert.ok(formatAuthError({ code: 'auth/email-already-in-use' }).includes('đăng ký'));
    assert.ok(formatAuthError({ code: 'auth/invalid-credential' }).includes('Email'));
    assert.ok(formatAuthError({ code: 'auth/popup-blocked' }).includes('Pop-up'));
    setLang('en');
    assert.ok(formatAuthError({ code: 'auth/invalid-credential' }).includes('Incorrect'));
    setLang('vi');
  });

  test('Tài khoản: mergeCloudProfile gộp bộ sưu tập không mất lá và đồng bộ bộ bài/thành tích mới hơn', () => {
    const local = {
      ownedCounts: { tran_hung_dao: 1, nghia_quan_lam_son: 3 },
      stats: { wins: 2, losses: 1, byOpponent: { co_loa: { wins: 2, losses: 0 } } },
      deck: STARTER_DECK, onlineDeck: STARTER_DECK, arenaTheme: 'crimson', sleeveTheme: 'trong_dong',
      tutorialCompleted: false, updatedAt: 1000
    };
    const cloud = {
      ownedCounts: { tran_hung_dao: 3, hai_ba_trung: 2 },
      stats: { wins: 5, losses: 2, byOpponent: { co_loa: { wins: 1, losses: 1 }, bach_dang: { wins: 3, losses: 0 } } },
      deck: PRESET_DECKS.co_loa, onlineDeck: PRESET_DECKS.co_loa, arenaTheme: 'bach_dang', sleeveTheme: 'ngoc_bich',
      tutorialCompleted: true, updatedAt: 2000
    };
    const merged = mergeCloudProfile(local, cloud);
    assert.equal(merged.ownedCounts.tran_hung_dao, 3, 'Phải lấy số bản tối đa từ đám mây');
    assert.equal(merged.ownedCounts.nghia_quan_lam_son, 3, 'Phải giữ nguyên lá đã mở ở máy cục bộ');
    assert.equal(merged.ownedCounts.hai_ba_trung, 2, 'Phải nhận thêm lá mới từ đám mây');
    assert.equal(merged.stats.wins, 5);
    assert.equal(merged.stats.byOpponent.co_loa.wins, 2, 'Không được giảm thành tích đối thủ cục bộ');
    assert.equal(merged.deck.id, PRESET_DECKS.co_loa.id, 'Đám mây mới hơn phải cập nhật bộ bài');
    assert.equal(merged.arenaTheme, 'bach_dang');
    assert.equal(merged.tutorialCompleted, true);
  });

  test('Tài khoản UI: renderAuthModal hiển thị đủ Đăng nhập, Đăng ký, Google Sign-In và Hồ sơ đã đăng nhập', () => {
    const modal = {
      classList: { remove() {}, add() {} },
      innerHTML: '',
      querySelector: () => null,
      querySelectorAll: () => []
    };
    renderAuthModal(modal, { mode: 'login', user: null }, {});
    assert.ok(modal.innerHTML.includes('data-auth="google"') && modal.innerHTML.includes('auth-google-svg'), 'Thiếu nút Google Sign-In');
    assert.ok(modal.innerHTML.includes('data-auth-mode="register"'), 'Thiếu tab Đăng ký');

    renderAuthModal(modal, { mode: 'register', user: null }, {});
    assert.ok(modal.innerHTML.includes('id="auth-name"') && modal.innerHTML.includes('id="auth-pass2"'), 'Tab Đăng ký phải có ô Tên kỳ thủ và Xác nhận mật khẩu');

    renderAuthModal(modal, {
      user: { uid: 'u1', email: 'hungdao@vn.org', displayName: 'Hưng Đạo Vương', providerId: 'google.com', isAnonymous: false },
      stats: { wins: 4, losses: 1 }, unlocked: { uniqueUnlocked: 42, totalCards: 80 }
    }, {});
    assert.ok(modal.innerHTML.includes('Hưng Đạo Vương') && modal.innerHTML.includes('data-auth="logout"'), 'Hồ sơ đã đăng nhập phải hiện tên kỳ thủ và nút Đăng xuất');
  });

  test('Tối ưu reload: cache phiên hiển thị tài khoản, bỏ qua re-render khi hồ sơ trùng khớp và vá nút tài khoản tại chỗ', () => {
    const store = new Map();
    const mockStore = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k)
    };
    writeCachedAuthUser({ uid: 'u99', email: 'long@vn.org', displayName: 'Longnova', photoURL: '', isAnonymous: false, providerId: 'google.com' }, mockStore);
    const cached = readCachedAuthUser(mockStore);
    assert.equal(cached?.uid, 'u99');
    assert.equal(cached?.displayName, 'Longnova');

    writeCachedAuthUser({ uid: 'anon1', isAnonymous: true }, mockStore);
    assert.equal(readCachedAuthUser(mockStore), null, 'Khách ẩn danh không được lưu vào cache đăng nhập');

    const base = { stats: { wins: 3, losses: 1 }, ownedCounts: { le_loi: 2 }, deck: STARTER_DECK, onlineDeck: STARTER_DECK, arenaTheme: 'crimson', sleeveTheme: 'trong_dong', tutorialCompleted: true };
    assert.equal(hasProfileSyncDiff(base, { ...base }), false, 'Hồ sơ giống hệt nhau phải trả false để không vẽ lại menu');
    assert.equal(hasProfileSyncDiff(base, { ...base, arenaTheme: 'bach_dang' }), true, 'Hồ sơ khác sân đấu phải phát hiện diff');

    resetHubView('home');
    const slot = { innerHTML: '', querySelector: () => null };
    const root = {
      innerHTML: '', dataset: {},
      querySelector: (sel) => (sel === '#hub-acc-slot' ? slot : sel === '#hub-topbar' ? { innerHTML: '', querySelector: () => null } : sel === '#hub-center-area' ? { innerHTML: '', querySelectorAll: () => [] } : { classList: { toggle() {} }, addEventListener() {}, removeEventListener() {} }),
      querySelectorAll: () => []
    };
    renderHubMenuScreen(root, { stats: { wins: 0, losses: 0, byOpponent: {} }, ownedCounts: {}, totalCards: 80, unlockedCount: 30, hasSavedDuel: false, authUser: null }, {});
    const patched = updateHubAccountBtn(root, { uid: 'u99', displayName: 'Longnova', isAnonymous: false }, () => {});
    assert.equal(patched, true, 'Phải vá được nút tài khoản tại chỗ trên màn hình chính');
    assert.ok(slot.innerHTML.includes('Longnova'), 'Nút tài khoản sau khi vá phải hiện tên Longnova');
  });
}
