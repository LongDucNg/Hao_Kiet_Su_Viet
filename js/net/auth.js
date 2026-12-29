// Xác thực tài khoản Firebase (Email + Mật khẩu + Google + Khách) & Đồng bộ tiến trình đám mây (/users/{uid})

import { tr } from '../i18n.js';
import { FIREBASE_CONFIG, FIREBASE_SDK_VERSION, isFirebaseConfigured } from './firebase_config.js';

const AUTH_TIMEOUT_MS = 14000;
const AUTH_HINT_KEY = 'hksv_auth_hint_v1';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function withTimeout(promise, ms, msg) {
  let t = null;
  return Promise.race([
    promise,
    new Promise((_, rej) => { t = setTimeout(() => rej(new Error(msg)), ms); })
  ]).finally(() => { if (t !== null) clearTimeout(t); });
}

export function validateAuthInput({ mode = 'login', email = '', password = '', confirmPassword = '', displayName = '' } = {}) {
  const cleanEmail = String(email || '').trim();
  const cleanName = String(displayName || '').trim();
  const pass = String(password || '');

  if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
    return { ok: false, error: tr('Vui lòng nhập địa chỉ Email hợp lệ.', 'Please enter a valid email address.') };
  }
  if (mode === 'reset') return { ok: true, error: null, email: cleanEmail };
  if (pass.length < 6) {
    return { ok: false, error: tr('Mật khẩu cần tối thiểu 6 ký tự.', 'Password must be at least 6 characters.') };
  }
  if (mode === 'register') {
    if (cleanName.length < 2 || cleanName.length > 24) {
      return { ok: false, error: tr('Tên kỳ thủ cần từ 2 đến 24 ký tự.', 'Duelist name must be 2–24 characters.') };
    }
    if (confirmPassword !== '' && pass !== confirmPassword) {
      return { ok: false, error: tr('Mật khẩu xác nhận không khớp.', 'Confirmation password does not match.') };
    }
  }
  return { ok: true, error: null, email: cleanEmail, password: pass, displayName: cleanName };
}

export function formatAuthError(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || err || '');
  const low = `${code} ${msg}`.toLowerCase();

  if (low.includes('email-already-in-use')) return tr('Email này đã được đăng ký. Hãy chuyển sang tab Đăng nhập.', 'This email is already registered. Please switch to Sign In.');
  if (low.includes('invalid-credential') || low.includes('wrong-password') || low.includes('user-not-found')) return tr('Email hoặc mật khẩu chưa chính xác.', 'Incorrect email or password.');
  if (low.includes('weak-password')) return tr('Mật khẩu quá yếu (cần tối thiểu 6 ký tự).', 'Password is too weak (at least 6 characters required).');
  if (low.includes('invalid-email')) return tr('Định dạng Email không hợp lệ.', 'Invalid email format.');
  if (low.includes('popup-closed-by-user') || low.includes('cancelled-popup-request')) return tr('Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.', 'Google sign-in popup was closed before finishing.');
  if (low.includes('popup-blocked')) return tr('Trình duyệt đang chặn cửa sổ bật lên Google. Hãy cho phép Pop-up rồi thử lại.', 'Browser blocked the Google sign-in popup. Allow popups and try again.');
  if (low.includes('too-many-requests')) return tr('Thao tác quá nhanh — vui lòng đợi vài giây rồi thử lại.', 'Too many attempts — please wait a few seconds and try again.');
  if (low.includes('configuration-not-found') || low.includes('operation-not-allowed') || low.includes('admin-restricted-operation')) {
    return tr(`Phương thức đăng nhập này chưa được bật trên Firebase Console → Authentication → Sign-in method (${code || 'disabled'}).`, `This sign-in provider is disabled in Firebase Console → Authentication → Sign-in method (${code || 'disabled'}).`);
  }
  if (low.includes('unauthorized-domain')) {
    return tr('Tên miền hiện tại chưa được cấp phép (hãy mở bằng localhost thay vì 127.0.0.1, hoặc thêm vào Firebase Console → Authentication → Settings → Authorized domains).', 'Domain not authorized (use localhost instead of 127.0.0.1 locally, or add it in Firebase Console → Authentication → Settings → Authorized domains).');
  }
  if (low.includes('network-request-failed')) return tr('Không kết nối được máy chủ Firebase — hãy kiểm tra mạng Internet.', 'Unable to reach Firebase servers — check your internet connection.');
  return code && !msg.includes(code) ? `${msg} (${code})` : (msg || tr('Lỗi xác thực tài khoản.', 'Authentication error.'));
}

export function mergeCloudProfile(localProfile, cloudProfile) {
  if (!cloudProfile || typeof cloudProfile !== 'object') return localProfile;
  if (!localProfile || typeof localProfile !== 'object') return cloudProfile;

  const owned = { ...(localProfile.ownedCounts || {}) };
  for (const [id, cnt] of Object.entries(cloudProfile.ownedCounts || {})) {
    const n = Math.min(3, Math.max(0, Math.floor(Number(cnt) || 0)));
    if (n > (owned[id] || 0)) owned[id] = n;
  }

  const locStats = localProfile.stats || { wins: 0, losses: 0, byOpponent: {} };
  const cldStats = cloudProfile.stats || { wins: 0, losses: 0, byOpponent: {} };
  const byOpponent = { ...(locStats.byOpponent || {}) };
  for (const [oppId, rec] of Object.entries(cldStats.byOpponent || {})) {
    const cur = byOpponent[oppId] || { wins: 0, losses: 0 };
    byOpponent[oppId] = { wins: Math.max(cur.wins || 0, rec?.wins || 0), losses: Math.max(cur.losses || 0, rec?.losses || 0) };
  }
  const byDifficulty = { ...(locStats.byDifficulty || {}) };
  for (const [dk, rec] of Object.entries(cldStats.byDifficulty || {})) {
    const cur = byDifficulty[dk] || { wins: 0, losses: 0 };
    byDifficulty[dk] = { wins: Math.max(cur.wins || 0, rec?.wins || 0), losses: Math.max(cur.losses || 0, rec?.losses || 0) };
  }
  const cloudNewer = (cloudProfile.updatedAt || 0) >= (localProfile.updatedAt || 0);

  return {
    ...localProfile,
    ownedCounts: owned,
    stats: { wins: Math.max(locStats.wins || 0, cldStats.wins || 0), losses: Math.max(locStats.losses || 0, cldStats.losses || 0), byOpponent, byDifficulty },
    deck: (cloudNewer && cloudProfile.deck?.main?.length >= 40) ? cloudProfile.deck : localProfile.deck,
    onlineDeck: (cloudNewer && cloudProfile.onlineDeck?.main?.length >= 40) ? cloudProfile.onlineDeck : localProfile.onlineDeck,
    arenaTheme: cloudNewer && cloudProfile.arenaTheme ? cloudProfile.arenaTheme : localProfile.arenaTheme,
    sleeveTheme: cloudNewer && cloudProfile.sleeveTheme ? cloudProfile.sleeveTheme : localProfile.sleeveTheme,
    tutorialCompleted: Boolean(localProfile.tutorialCompleted || cloudProfile.tutorialCompleted),
    updatedAt: Math.max(localProfile.updatedAt || 0, cloudProfile.updatedAt || 0)
  };
}

function normalizeFirebaseUser(u) {
  if (!u) return null;
  const prov = u.providerData?.[0]?.providerId || (u.isAnonymous ? 'anonymous' : 'password');
  const fallback = u.email ? u.email.split('@')[0] : (u.isAnonymous ? tr('Khách', 'Guest') : tr('Kỳ Thủ', 'Duelist'));
  return {
    uid: u.uid,
    email: u.email || '',
    displayName: String(u.displayName || fallback).trim(),
    photoURL: u.photoURL || '',
    isAnonymous: Boolean(u.isAnonymous),
    providerId: prov
  };
}

function resolveAuthStore(store) {
  if (store) return store;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

export function readCachedAuthUser(store = null) {
  const s = resolveAuthStore(store);
  if (!s) return null;
  try {
    const raw = JSON.parse(s.getItem(AUTH_HINT_KEY) || 'null');
    if (!raw || typeof raw.uid !== 'string' || !raw.uid || raw.isAnonymous) return null;
    return normalizeFirebaseUser({ ...raw, providerData: [{ providerId: raw.providerId || 'password' }] });
  } catch { return null; }
}

export function writeCachedAuthUser(user, store = null) {
  const s = resolveAuthStore(store);
  if (!s) return;
  try {
    if (!user || user.isAnonymous || !user.uid) s.removeItem(AUTH_HINT_KEY);
    else s.setItem(AUTH_HINT_KEY, JSON.stringify({ uid: user.uid, email: user.email || '', displayName: user.displayName || '', photoURL: user.photoURL || '', isAnonymous: false, providerId: user.providerId || 'password' }));
  } catch { /* ignore */ }
}

let sdkPromise = null;
async function loadFirebaseAuthSdk(config) {
  if (!isFirebaseConfigured(config)) {
    throw new Error(tr('Chưa cấu hình Firebase trong js/net/firebase_config.js.', 'Firebase config missing in js/net/firebase_config.js.'));
  }
  if (!sdkPromise) {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
    sdkPromise = withTimeout(
      Promise.all([import(`${base}/firebase-app.js`), import(`${base}/firebase-auth.js`), import(`${base}/firebase-database.js`)]),
      AUTH_TIMEOUT_MS,
      tr('Tải Firebase Auth SDK quá thời gian.', 'Timed out loading Firebase Auth SDK.')
    ).then(([appMod, authMod, dbMod]) => {
      const app = appMod.getApps().length > 0 ? appMod.getApps()[0] : appMod.initializeApp(config);
      return { app, auth: authMod.getAuth(app), db: dbMod.getDatabase(app, config.databaseURL), authMod, dbMod };
    }).catch((err) => { sdkPromise = null; throw err; });
  }
  return sdkPromise;
}

export function createAuthController({ config = FIREBASE_CONFIG, onAuthChange = () => {} } = {}) {
  let currentUser = isFirebaseConfigured(config) ? readCachedAuthUser() : null;
  let unsubAuth = null;
  let sdkInitPromise = null;

  const setUser = (raw, fromServer = false) => {
    const next = normalizeFirebaseUser(raw);
    const changed = next?.uid !== currentUser?.uid || next?.displayName !== currentUser?.displayName || next?.photoURL !== currentUser?.photoURL || next?.isAnonymous !== currentUser?.isAnonymous;
    currentUser = next;
    writeCachedAuthUser(next);
    if (changed || (fromServer && next && !next.isAnonymous)) onAuthChange(next, { changed, fromServer });
    return next;
  };

  function ensureSdk() {
    if (!sdkInitPromise) {
      sdkInitPromise = loadFirebaseAuthSdk(config).then(async (ctx) => {
        if (typeof ctx.auth.authStateReady === 'function') {
          await Promise.race([ctx.auth.authStateReady(), new Promise((r) => setTimeout(r, 3000))]).catch(() => {});
        }
        unsubAuth = ctx.authMod.onAuthStateChanged(ctx.auth, (u) => setUser(u, true));
        return ctx;
      }).catch((err) => { sdkInitPromise = null; throw err; });
    }
    return sdkInitPromise;
  }

  return {
    isConfigured: () => isFirebaseConfigured(config),
    getUser: () => currentUser,
    async init() {
      if (!isFirebaseConfigured(config)) return null;
      try { const ctx = await ensureSdk(); return setUser(ctx.auth.currentUser, true); }
      catch { return currentUser; }
    },
    async registerWithEmail({ email, password, confirmPassword = '', displayName }) {
      const check = validateAuthInput({ mode: 'register', email, password, confirmPassword, displayName });
      if (!check.ok) throw new Error(check.error);
      try {
        const { auth, authMod } = await ensureSdk();
        const cred = await withTimeout(
          authMod.createUserWithEmailAndPassword(auth, check.email, check.password),
          AUTH_TIMEOUT_MS,
          tr('Đăng ký quá thời gian kết nối.', 'Registration timed out.')
        );
        if (check.displayName && typeof authMod.updateProfile === 'function') {
          await authMod.updateProfile(cred.user, { displayName: check.displayName }).catch(() => {});
        }
        return setUser(auth.currentUser || cred.user);
      } catch (err) { throw new Error(formatAuthError(err)); }
    },
    async loginWithEmail({ email, password }) {
      const check = validateAuthInput({ mode: 'login', email, password });
      if (!check.ok) throw new Error(check.error);
      try {
        const { auth, authMod } = await ensureSdk();
        const cred = await withTimeout(
          authMod.signInWithEmailAndPassword(auth, check.email, check.password),
          AUTH_TIMEOUT_MS,
          tr('Đăng nhập quá thời gian kết nối.', 'Sign-in timed out.')
        );
        return setUser(cred.user);
      } catch (err) { throw new Error(formatAuthError(err)); }
    },
    async loginWithGoogle() {
      try {
        const { auth, authMod } = await ensureSdk();
        const provider = new authMod.GoogleAuthProvider();
        provider.setCustomParameters?.({ prompt: 'select_account' });
        const cred = await authMod.signInWithPopup(auth, provider);
        return setUser(cred.user);
      } catch (err) { throw new Error(formatAuthError(err)); }
    },
    async loginAsGuest() {
      try {
        const { auth, authMod } = await ensureSdk();
        const cred = await withTimeout(authMod.signInAnonymously(auth), AUTH_TIMEOUT_MS, tr('Đăng nhập khách quá thời gian.', 'Guest sign-in timed out.'));
        return setUser(cred.user);
      } catch (err) { throw new Error(formatAuthError(err)); }
    },
    async sendPasswordReset(email) {
      const check = validateAuthInput({ mode: 'reset', email });
      if (!check.ok) throw new Error(check.error);
      try {
        const { auth, authMod } = await ensureSdk();
        await withTimeout(authMod.sendPasswordResetEmail(auth, check.email), AUTH_TIMEOUT_MS, tr('Gửi email khôi phục quá thời gian.', 'Password reset timed out.'));
      } catch (err) { throw new Error(formatAuthError(err)); }
    },
    async updateDisplayName(name) {
      const clean = String(name || '').trim();
      if (clean.length < 2 || clean.length > 24) throw new Error(tr('Tên kỳ thủ cần từ 2 đến 24 ký tự.', 'Duelist name must be 2–24 characters.'));
      try {
        const { auth, authMod } = await ensureSdk();
        if (!auth.currentUser) throw new Error(tr('Chưa đăng nhập.', 'Not signed in.'));
        await authMod.updateProfile(auth.currentUser, { displayName: clean });
        return setUser({ ...auth.currentUser, displayName: clean });
      } catch (err) { throw new Error(formatAuthError(err)); }
    },
    async logout() {
      try {
        const { auth, authMod } = await ensureSdk();
        await authMod.signOut(auth);
        setUser(null);
      } catch (err) { throw new Error(formatAuthError(err)); }
    },
    async loadCloudProfile(uid) {
      if (!uid || !isFirebaseConfigured(config)) return null;
      try {
        const { db, dbMod } = await ensureSdk();
        const raw = await withTimeout(new Promise((res, rej) => {
          dbMod.onValue(dbMod.ref(db, `users/${uid}/profile`), (s) => res(s.exists() ? s.val() : null), rej, { onlyOnce: true });
        }), 8000, 'timeout');
        if (!raw) return null;
        return typeof raw.json === 'string' ? JSON.parse(raw.json) : raw;
      } catch { return null; }
    },
    async saveCloudProfile(uid, profile) {
      if (!uid || !profile || !isFirebaseConfigured(config)) return false;
      try {
        const { db, dbMod } = await ensureSdk();
        const payload = {
          displayName: currentUser?.displayName || '',
          updatedAt: Date.now(),
          json: JSON.stringify({
            stats: profile.stats, ownedCounts: profile.ownedCounts,
            deck: profile.deck, onlineDeck: profile.onlineDeck,
            arenaTheme: profile.arenaTheme, sleeveTheme: profile.sleeveTheme,
            tutorialCompleted: Boolean(profile.tutorialCompleted), updatedAt: Date.now()
          })
        };
        await withTimeout(dbMod.set(dbMod.ref(db, `users/${uid}/profile`), payload), 8000, 'timeout');
        return true;
      } catch { return false; }
    },
    destroy() { unsubAuth?.(); unsubAuth = null; }
  };
}
