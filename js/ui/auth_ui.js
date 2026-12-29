// Giao diện Tài khoản (Đăng nhập · Đăng ký · Google · Quên mật khẩu · Hồ sơ đồng bộ đám mây) — Hoàng Triều Tối Giản

import { createAuthController, mergeCloudProfile } from '../net/auth.js';
import { resetFirebaseTransport } from '../net/room.js';
import { tr } from '../i18n.js';
import { escapeHtml } from './cardview.js';

const GOOGLE_G_SVG = `<svg class="auth-google-svg" viewBox="0 0 24 24" aria-hidden="true">
  <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/>
  <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24z"/>
  <path fill="#FBBC05" d="M5.2 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.2C.4 8.2 0 10 0 12s.4 3.8 1.2 5.4l4-3.1z"/>
  <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.1 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.6l4 3.1c1-2.9 3.7-4.9 6.8-4.9z"/>
</svg>`;

function renderProfileBody(user, stats, unlocked, busy) {
  const initial = escapeHtml((user.displayName || user.email || 'S').slice(0, 1).toUpperCase());
  const avatarHtml = user.photoURL
    ? `<img class="auth-avatar-img" src="${escapeHtml(user.photoURL)}" alt="" referrerpolicy="no-referrer">`
    : `<span class="auth-avatar-monogram">${initial}</span>`;
  const provLabel = user.providerId?.includes('google') ? 'Google' : 'Email';
  const wins = stats?.wins || 0, losses = stats?.losses || 0;
  const cardTxt = unlocked ? `${unlocked.uniqueUnlocked}/${unlocked.totalCards}` : '—';
  const dis = busy ? ' disabled' : '';

  return `
    <div class="auth-profile-card">
      ${avatarHtml}
      <div class="auth-profile-meta">
        <strong>${escapeHtml(user.displayName)}</strong>
        <span>${escapeHtml(user.email || tr('Tài khoản đám mây', 'Cloud Account'))}</span>
        <div class="auth-pill-row">
          <span class="auth-pill">${provLabel}</span>
          <span class="auth-pill cloud">☁ ${tr('Đã đồng bộ', 'Cloud Synced')}</span>
        </div>
      </div>
    </div>
    <div class="auth-stats-grid">
      <div class="auth-stat-cell"><small>${tr('Thắng / Thua', 'Wins / Losses')}</small><strong>${wins}W · ${losses}L</strong></div>
      <div class="auth-stat-cell"><small>${tr('Bộ sưu tập', 'Collection')}</small><strong>${cardTxt}</strong></div>
    </div>
    <form class="auth-name-form" id="auth-name-form">
      <label class="auth-label" for="auth-rename-input">${tr('Tên kỳ thủ hiển thị (Online & Bàn đấu)', 'Display Name (Online & Arena)')}</label>
      <div class="auth-name-row">
        <input type="text" id="auth-rename-input" class="deck-input" maxlength="24" minlength="2" value="${escapeHtml(user.displayName)}" required${dis}>
        <button type="submit" class="btn btn-gold"${dis}>${tr('Lưu tên', 'Save')}</button>
      </div>
    </form>
    <div class="auth-foot-actions">
      <button type="button" class="btn btn-danger" data-auth="logout"${dis}>${tr('Đăng xuất', 'Sign Out')}</button>
      <button type="button" class="btn btn-bronze" data-auth="close">${tr('Đóng', 'Close')}</button>
    </div>`;
}

function renderAuthFormBody(state) {
  const mode = state.mode || 'login';
  const busy = Boolean(state.busy);
  const dis = busy ? ' disabled' : '';
  const isGuest = Boolean(state.user?.isAnonymous);
  const guestBanner = isGuest
    ? `<div class="auth-guest-note">${tr('Bạn đang chơi chế độ Khách. Đăng nhập hoặc Đăng ký để giữ tiến trình khi đổi máy.', 'Playing as Guest. Sign in or register to sync your progress across devices.')}</div>`
    : '';
  const tabsHtml = mode === 'reset' ? '' : `
    <div class="auth-tabs" role="tablist">
      <button type="button" class="auth-tab${mode === 'login' ? ' active' : ''}" role="tab" aria-selected="${mode === 'login'}" data-auth-mode="login"${dis}>${tr('Đăng nhập', 'Sign In')}</button>
      <button type="button" class="auth-tab${mode === 'register' ? ' active' : ''}" role="tab" aria-selected="${mode === 'register'}" data-auth-mode="register"${dis}>${tr('Đăng ký', 'Register')}</button>
    </div>`;

  const googleBtn = mode === 'reset' ? '' : `
    <button type="button" class="auth-google-btn" data-auth="google"${dis}>
      ${GOOGLE_G_SVG}<span>${busy ? tr('Đang xử lý...', 'Please wait...') : tr('Tiếp tục với Google', 'Continue with Google')}</span>
    </button>
    <div class="auth-divider"><span>${tr('hoặc dùng Email', 'or with Email')}</span></div>`;

  const nameField = mode === 'register' ? `
    <label class="auth-field"><span>${tr('Tên kỳ thủ', 'Duelist Name')}</span>
      <input type="text" id="auth-name" class="deck-input" maxlength="24" autocomplete="nickname" placeholder="${tr('VD: Hưng Đạo Vương', 'e.g. Tran Hung Dao')}" value="${escapeHtml(state.draftName || '')}" required${dis}>
    </label>` : '';
  const passFields = mode === 'reset' ? '' : `
    <label class="auth-field"><span>${tr('Mật khẩu', 'Password')}</span>
      <input type="password" id="auth-pass" class="deck-input" minlength="6" autocomplete="${mode === 'register' ? 'new-password' : 'current-password'}" placeholder="${tr('Tối thiểu 6 ký tự', 'At least 6 characters')}" required${dis}>
    </label>
    ${mode === 'register' ? `<label class="auth-field"><span>${tr('Xác nhận mật khẩu', 'Confirm Password')}</span>
      <input type="password" id="auth-pass2" class="deck-input" minlength="6" autocomplete="new-password" placeholder="${tr('Nhập lại mật khẩu', 'Re-enter password')}" required${dis}>
    </label>` : ''}`;

  const submitLabel = busy ? tr('Đang xử lý...', 'Processing...')
    : mode === 'register' ? tr('Tạo tài khoản mới', 'Create Account')
    : mode === 'reset' ? tr('Gửi email khôi phục', 'Send Reset Link')
    : tr('Đăng nhập', 'Sign In');

  const subLinks = mode === 'login'
    ? `<button type="button" class="auth-link-btn" data-auth-mode="reset"${dis}>${tr('Quên mật khẩu?', 'Forgot password?')}</button>`
    : mode === 'reset'
      ? `<button type="button" class="auth-link-btn" data-auth-mode="login"${dis}>${tr('← Quay lại Đăng nhập', '← Back to Sign In')}</button>`
      : '';
  const guestLink = !isGuest && mode !== 'reset'
    ? `<button type="button" class="auth-link-btn muted" data-auth="guest"${dis}>${tr('Chơi nhanh với tư cách Khách', 'Continue as Guest')}</button>`
    : '';

  return `
    ${guestBanner}${tabsHtml}${googleBtn}
    <form class="auth-form" id="auth-form">
      ${nameField}
      <label class="auth-field"><span>Email</span>
        <input type="email" id="auth-email" class="deck-input" autocomplete="email" placeholder="you@example.com" value="${escapeHtml(state.draftEmail || '')}" required${dis}>
      </label>
      ${passFields}
      <button type="submit" class="btn btn-gold auth-submit-btn"${dis}>${submitLabel}</button>
    </form>
    <div class="auth-links-row">${subLinks}${guestLink}</div>`;
}

export function renderAuthModal(modalEl, state, handlers = {}) {
  if (!modalEl) return;
  const s = state || {};
  const isSignedIn = Boolean(s.user && !s.user.isAnonymous);
  const title = isSignedIn ? tr('Tài Khoản Kỳ Thủ', 'Duelist Account')
    : s.mode === 'register' ? tr('Đăng Ký Tài Khoản', 'Create Account')
    : s.mode === 'reset' ? tr('Khôi Phục Mật Khẩu', 'Reset Password')
    : tr('Đăng Nhập Tài Khoản', 'Sign In');

  const errorHtml = s.error ? `<div class="deck-errors" role="alert">${escapeHtml(s.error)}</div>` : '';
  const okHtml = s.notice ? `<div class="deck-errors ok" role="status">${escapeHtml(s.notice)}</div>` : '';
  const bodyHtml = isSignedIn ? renderProfileBody(s.user, s.stats, s.unlocked, s.busy) : renderAuthFormBody(s);

  modalEl.classList.remove('hidden');
  modalEl.onclick = (e) => { if (e.target === modalEl && !s.busy) { modalEl.classList.add('hidden'); handlers.onClose?.(); } };
  modalEl.innerHTML = `
    <div class="modal-box imperial-panel auth-modal-box" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="modal-head">
        <h2>${escapeHtml(title)}</h2>
        <button type="button" class="btn btn-bronze" data-auth="close"${s.busy ? ' disabled' : ''}>×</button>
      </div>
      ${errorHtml}${okHtml}${bodyHtml}
    </div>`;

  const close = () => { modalEl.classList.add('hidden'); handlers.onClose?.(); };
  modalEl.querySelectorAll('[data-auth="close"]').forEach((b) => b.addEventListener('click', close));
  modalEl.querySelectorAll('[data-auth-mode]').forEach((b) => b.addEventListener('click', () => {
    handlers.onSwitchMode?.(b.dataset.authMode, {
      draftEmail: modalEl.querySelector('#auth-email')?.value || '',
      draftName: modalEl.querySelector('#auth-name')?.value || ''
    });
  }));
  modalEl.querySelector('[data-auth="google"]')?.addEventListener('click', () => handlers.onGoogle?.());
  modalEl.querySelector('[data-auth="guest"]')?.addEventListener('click', () => handlers.onGuest?.());
  modalEl.querySelector('[data-auth="logout"]')?.addEventListener('click', () => handlers.onLogout?.());
  modalEl.querySelector('#auth-name-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    handlers.onRename?.(modalEl.querySelector('#auth-rename-input')?.value || '');
  });
  modalEl.querySelector('#auth-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    handlers.onSubmit?.({
      mode: s.mode || 'login',
      email: modalEl.querySelector('#auth-email')?.value || '',
      password: modalEl.querySelector('#auth-pass')?.value || '',
      confirmPassword: modalEl.querySelector('#auth-pass2')?.value || '',
      displayName: modalEl.querySelector('#auth-name')?.value || ''
    });
  });
}

export function hasProfileSyncDiff(a, b) {
  const sig = (p) => (!p ? '' : JSON.stringify([p.stats || null, p.ownedCounts || null, p.deck || null, p.onlineDeck || null, p.arenaTheme || 'crimson', p.sleeveTheme || 'trong_dong', Boolean(p.tutorialCompleted)]));
  return sig(a) !== sig(b);
}

export function createAuthFlow({ modalEl, getProfile, getUnlockedSummary, onProfileMerged, onAuthChanged }) {
  let modalOpen = false;
  let afterAuthCallback = null;
  let uiState = { mode: 'login', busy: false, error: null, notice: null, draftEmail: '', draftName: '' };
  let syncedUid = null;

  const ctrl = createAuthController({
    onAuthChange: async (user, meta = {}) => {
      if (meta.changed !== false) {
        resetFirebaseTransport();
        onAuthChanged?.(user);
      }
      if (user && !user.isAnonymous && syncedUid !== user.uid) {
        syncedUid = user.uid;
        const cloud = await ctrl.loadCloudProfile(user.uid);
        const local = getProfile();
        if (cloud) {
          const merged = mergeCloudProfile(local, cloud);
          if (hasProfileSyncDiff(local, merged)) onProfileMerged?.(merged);
          if (hasProfileSyncDiff(cloud, merged)) ctrl.saveCloudProfile(user.uid, merged);
        } else {
          ctrl.saveCloudProfile(user.uid, local);
        }
      } else if (!user) {
        syncedUid = null;
      }
      if (modalOpen && meta.changed !== false) draw();
    }
  });

  const runBusy = async (fn, successMsg = null, closeOnSuccess = false) => {
    uiState = { ...uiState, busy: true, error: null, notice: null };
    draw();
    try {
      await fn();
      uiState = { ...uiState, busy: false, error: null, notice: successMsg };
      if (closeOnSuccess) {
        modalOpen = false; modalEl?.classList.add('hidden');
        const cb = afterAuthCallback; afterAuthCallback = null;
        cb?.(ctrl.getUser());
      } else draw();
    } catch (err) {
      uiState = { ...uiState, busy: false, error: err?.message || tr('Thao tác thất bại.', 'Action failed.'), notice: null };
      draw();
    }
  };

  function draw() {
    if (!modalOpen) return;
    const prof = getProfile();
    renderAuthModal(modalEl, { ...uiState, user: ctrl.getUser(), stats: prof?.stats, unlocked: getUnlockedSummary?.(prof) }, {
      onClose: () => { modalOpen = false; afterAuthCallback = null; },
      onSwitchMode: (mode, drafts) => { uiState = { ...uiState, ...drafts, mode, error: null, notice: null }; draw(); },
      onGoogle: () => runBusy(() => ctrl.loginWithGoogle(), null, Boolean(afterAuthCallback)),
      onGuest: () => runBusy(() => ctrl.loginAsGuest(), null, true),
      onLogout: () => runBusy(() => ctrl.logout(), tr('Đã đăng xuất tài khoản.', 'Signed out successfully.'), false),
      onRename: (name) => runBusy(() => ctrl.updateDisplayName(name), tr('Đã cập nhật tên kỳ thủ!', 'Display name updated!'), false),
      onSubmit: ({ mode, email, password, confirmPassword, displayName }) => {
        uiState = { ...uiState, draftEmail: email, draftName: displayName };
        if (mode === 'reset') return runBusy(() => ctrl.sendPasswordReset(email), tr('Đã gửi link đặt lại mật khẩu vào Email của bạn!', 'Password reset link sent to your email!'), false);
        if (mode === 'register') return runBusy(() => ctrl.registerWithEmail({ email, password, confirmPassword, displayName }), null, Boolean(afterAuthCallback));
        return runBusy(() => ctrl.loginWithEmail({ email, password }), null, Boolean(afterAuthCallback));
      }
    });
  }

  return {
    init: () => ctrl.init(),
    getUser: () => ctrl.getUser(),
    getDisplayName: () => ctrl.getUser()?.displayName || '',
    syncProfile: (prof) => {
      const u = ctrl.getUser();
      if (u && !u.isAnonymous && prof) ctrl.saveCloudProfile(u.uid, prof);
    },
    openModal(mode = 'login', onSuccess = null) {
      afterAuthCallback = onSuccess;
      modalOpen = true;
      uiState = { ...uiState, mode, busy: false, error: null, notice: null };
      draw();
    },
    refreshIfOpen: () => { if (modalOpen) draw(); }
  };
}
