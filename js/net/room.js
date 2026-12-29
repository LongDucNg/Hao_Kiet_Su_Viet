// Quản lý Phòng Online: mã phòng 6 ký tự, hạn 24 giờ, kết nối lại & tầng truyền tải Firebase/Memory

import { createRandomSeed, createRngState, nextInt } from '../engine/rng.js';
import { tr } from '../i18n.js';
import { FIREBASE_CONFIG, FIREBASE_SDK_VERSION, isFirebaseConfigured } from './firebase_config.js';

export const ROOM_CODE_LENGTH = 6;
export const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
// Loại bỏ ký tự dễ nhầm lẫn (0, O, 1, I)
export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const normalizeRoomCode = (raw) => String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

export function isValidRoomCode(code) {
  const clean = normalizeRoomCode(code);
  return clean.length === ROOM_CODE_LENGTH && [...clean].every((ch) => ROOM_ALPHABET.includes(ch));
}

export function generateRoomCode(seed = null) {
  let rng = createRngState(seed == null ? createRandomSeed() : (seed || 1)), out = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) { const step = nextInt(rng, ROOM_ALPHABET.length); rng = step.rngState; out += ROOM_ALPHABET[step.value]; }
  return out;
}

export const isRoomExpired = (meta, now = Date.now()) => !meta || typeof meta.expiresAt !== 'number' || now >= meta.expiresAt;

export function createRoomMeta({ code, hostUid, startingPlayer = 0, now = Date.now() }) {
  return { code: normalizeRoomCode(code), hostUid, guestUid: null, guestDeck: null, startingPlayer: startingPlayer === 1 ? 1 : 0, status: 'waiting', createdAt: now, expiresAt: now + ROOM_TTL_MS, updatedAt: now };
}

export function validateJoinRoom(meta, uid, now = Date.now()) {
  if (!meta) return { ok: false, role: null, error: tr('Không tìm thấy phòng với mã này.', 'Room not found for this code.') };
  if (isRoomExpired(meta, now)) return { ok: false, role: null, error: tr('Phòng đã hết hạn sau 24 giờ.', 'This room has expired after 24 hours.') };
  if (meta.hostUid === uid) return { ok: true, role: 'host', reconnect: true, error: null };
  if (meta.guestUid === uid) return { ok: true, role: 'guest', reconnect: true, error: null };
  if (meta.guestUid && meta.guestUid !== uid) return { ok: false, role: null, error: tr('Phòng đã đủ 2 kỳ thủ.', 'Room is already full (2 players).') };
  return { ok: true, role: 'guest', reconnect: false, error: null };
}

function stripRtdbNulls(val) {
  if (val === null || val === undefined) return undefined;
  if (Array.isArray(val)) {
    const out = val.map(stripRtdbNulls);
    return out.some((x) => x !== undefined) ? out.map((x) => (x === undefined ? null : x)) : undefined;
  }
  if (typeof val === 'object') {
    const obj = {};
    for (const [k, v] of Object.entries(val)) {
      const clean = stripRtdbNulls(v);
      if (clean !== undefined) obj[k] = clean;
    }
    return Object.keys(obj).length > 0 ? obj : undefined;
  }
  return val;
}

// Tầng truyền tải bộ nhớ mô phỏng chặt quyền đọc/ghi giống database.rules.json (tùy chọn simulateRtdb lọc khóa null như Firebase thật)
export function createMemoryDatabase({ simulateRtdb = false } = {}) {
  const root = { rooms: {} };
  const listeners = new Map();

  const clone = (v) => {
    if (v === undefined || v === null) return null;
    const raw = JSON.parse(JSON.stringify(v));
    if (!simulateRtdb) return raw;
    const stripped = stripRtdbNulls(raw);
    return stripped === undefined ? null : stripped;
  };
  const getAt = (path) => {
    const parts = path.split('/').filter(Boolean);
    let cur = root;
    for (const part of parts) {
      if (cur == null || typeof cur !== 'object' || !(part in cur)) return null;
      cur = cur[part];
    }
    return clone(cur);
  };
  const setAt = (path, val) => {
    const parts = path.split('/').filter(Boolean);
    let cur = root;
    for (let i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] == null || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = clone(val);
    notify(path);
  };
  const notify = (changedPath) => {
    for (const [subPath, set] of listeners.entries()) {
      if (changedPath === subPath || changedPath.startsWith(`${subPath}/`) || subPath.startsWith(`${changedPath}/`)) {
        for (const entry of set) {
          if (entry.canRead()) entry.cb(getAt(subPath));
        }
      }
    }
  };

  function checkReadPermission(uid, path) {
    const m = path.match(/^rooms\/([^/]+)\/(.+)$/);
    if (!m) throw new Error('PERMISSION_DENIED');
    const [, code, sub] = m;
    const meta = root.rooms?.[code]?.meta || null;
    if (sub === 'hostState' || sub.startsWith('hostState/') || sub === 'rpsChoices/p1') {
      if (!meta || meta.hostUid !== uid) throw new Error('PERMISSION_DENIED: Chỉ Chủ phòng mới được đọc mục này.');
    }
    const vm = sub.match(/^views\/([^/]+)/);
    if (vm && vm[1] !== uid) throw new Error('PERMISSION_DENIED: Không được đọc góc nhìn của người chơi khác.');
    if (sub === 'views') throw new Error('PERMISSION_DENIED: Không được đọc toàn bộ nhánh views.');
    if (/^(actions|players|rps|clock|chat)(\/|$)/.test(sub)) {
      if (!meta || (meta.hostUid !== uid && meta.guestUid !== uid)) throw new Error('PERMISSION_DENIED: Không thuộc phòng này.');
    }
  }

  function checkWritePermission(uid, path, val) {
    const m = path.match(/^rooms\/([^/]+)\/(.+)$/);
    if (!m) throw new Error('PERMISSION_DENIED');
    const [, code, sub] = m;
    const meta = root.rooms?.[code]?.meta || null;
    if (sub === 'meta' && meta && meta.hostUid !== uid) {
      if (meta.guestUid && meta.guestUid !== uid) throw new Error('PERMISSION_DENIED: Phòng đã đủ người.');
      const locked = ['code', 'hostUid', 'startingPlayer', 'createdAt', 'expiresAt', 'status'];
      for (const k of locked) {
        if (k in (val || {}) && val[k] !== meta[k]) throw new Error(`PERMISSION_DENIED: Khách không được sửa meta.${k}.`);
      }
      if ('guestUid' in (val || {}) && val.guestUid !== uid) throw new Error('PERMISSION_DENIED: Sai guestUid.');
    }
    if (sub === 'hostState' || sub.startsWith('views/') || sub === 'rps' || sub === 'clock' || sub === 'players/p1' || sub === 'rpsChoices/p1') {
      if (!meta || meta.hostUid !== uid) throw new Error('PERMISSION_DENIED: Chỉ Chủ phòng mới được ghi mục này.');
    }
    if (sub === 'players/p2' || sub === 'rpsChoices/p2') {
      if (!meta || meta.guestUid !== uid) throw new Error('PERMISSION_DENIED: Chỉ Khách mới được ghi mục này.');
    }
    if (sub.startsWith('actions/') || sub.startsWith('chat/')) {
      if (!meta || (meta.hostUid !== uid && meta.guestUid !== uid)) throw new Error('PERMISSION_DENIED');
      if (!val || val.senderUid !== uid) throw new Error('PERMISSION_DENIED: Sai senderUid.');
    }
  }

  function forUser(uid) {
    return {
      getUid: () => uid,
      async get(path) {
        checkReadPermission(uid, path);
        return getAt(path);
      },
      async set(path, val) {
        checkWritePermission(uid, path, val);
        setAt(path, val);
      },
      async update(path, patch) {
        checkWritePermission(uid, path, patch);
        const cur = getAt(path) || {};
        setAt(path, { ...cur, ...patch });
      },
      subscribe(path, cb) {
        checkReadPermission(uid, path);
        const entry = { cb, canRead: () => { try { checkReadPermission(uid, path); return true; } catch { return false; } } };
        if (!listeners.has(path)) listeners.set(path, new Set());
        listeners.get(path).add(entry);
        const initial = getAt(path);
        if (initial !== null) cb(initial);
        return () => listeners.get(path)?.delete(entry);
      }
    };
  }

  return { forUser, _rawRooms: root.rooms };
}

const FIREBASE_TIMEOUT_MS = 12000;
let cachedFirebaseTransport = null;
let cachedFirebaseUid = null;

export function resetFirebaseTransport() {
  cachedFirebaseTransport = null;
  cachedFirebaseUid = null;
}

function withTimeout(promise, ms, label) {
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(label)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => { if (timer !== null) clearTimeout(timer); });
}

export function formatFirebaseError(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || err || '');
  const low = `${code} ${msg}`.toLowerCase();
  if (low.includes('configuration-not-found') || low.includes('operation-not-allowed') || low.includes('admin-restricted-operation')) {
    return tr(
      `Chưa bật Đăng nhập Ẩn danh (Anonymous) trên Firebase Console → Authentication → Sign-in method → Anonymous → Enable (${code || 'auth-disabled'}).`,
      `Anonymous sign-in is disabled. Enable it in Firebase Console → Authentication → Sign-in method → Anonymous (${code || 'auth-disabled'}).`
    );
  }
  if (low.includes('unauthorized-domain')) {
    return tr(
      'Tên miền hiện tại chưa được cấp phép (nếu chạy local hãy dùng localhost thay vì 127.0.0.1, hoặc thêm vào Firebase Console → Authentication → Settings → Authorized domains).',
      'This domain is not authorized (use localhost instead of 127.0.0.1 locally, or add it in Firebase Console → Authentication → Settings → Authorized domains).'
    );
  }
  if (low.includes('network-request-failed')) {
    return tr(
      'Lỗi mạng khi gọi Firebase Auth — kiểm tra Internet hoặc tắt chặn quảng cáo/tường lửa với googleapis.com.',
      'Network error calling Firebase Auth — check internet connection or firewall/ad-blocker for googleapis.com.'
    );
  }
  if (low.includes('permission_denied') || low.includes('permission-denied')) {
    return tr(
      'Bị từ chối quyền Realtime Database — hãy chạy "firebase deploy --only database" hoặc Publish database.rules.json.',
      'Realtime Database permission denied — run "firebase deploy --only database" or publish database.rules.json.'
    );
  }
  return code && !msg.includes(code) ? `${msg} (${code})` : (msg || tr('Lỗi kết nối Firebase.', 'Firebase connection error.'));
}

const sanitizeForRtdb = (val) => (val === undefined ? null : JSON.parse(JSON.stringify(val)));

export async function createFirebaseTransport(config = FIREBASE_CONFIG, onProgress = null) {
  if (!isFirebaseConfigured(config)) {
    throw new Error(tr('Chưa điền cấu hình Firebase trong js/net/firebase_config.js.', 'Firebase config is missing in js/net/firebase_config.js.'));
  }
  if (cachedFirebaseTransport && cachedFirebaseUid) return cachedFirebaseTransport;

  try {
    onProgress?.(tr('1/3 Đang tải Firebase SDK...', '1/3 Loading Firebase SDK...'));
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
    const [{ initializeApp, getApps }, { getAuth, signInAnonymously }, dbMod] = await withTimeout(
      Promise.all([
        import(`${base}/firebase-app.js`),
        import(`${base}/firebase-auth.js`),
        import(`${base}/firebase-database.js`)
      ]),
      FIREBASE_TIMEOUT_MS,
      tr('Tải Firebase SDK quá thời gian (kiểm tra kết nối mạng).', 'Timed out loading Firebase SDK (check network).')
    );

    const app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
    const auth = getAuth(app);
    onProgress?.(tr('2/3 Đang xác thực tài khoản...', '2/3 Verifying account...'));
    if (typeof auth.authStateReady === 'function') {
      await Promise.race([auth.authStateReady(), new Promise((r) => setTimeout(r, 3000))]).catch(() => {});
    }
    if (cachedFirebaseTransport && auth.currentUser?.uid === cachedFirebaseUid) return cachedFirebaseTransport;
    const cred = auth.currentUser
      ? { user: auth.currentUser }
      : await withTimeout(
        signInAnonymously(auth),
        FIREBASE_TIMEOUT_MS,
        tr('Chưa đăng nhập tài khoản (hoặc Anonymous Auth chưa bật). Hãy đăng nhập bằng Email / Google ở góc trên màn hình!', 'Not signed in (or Anonymous Auth is off). Sign in with Email or Google from the top bar!')
      );
    const uid = cred.user.uid;
    cachedFirebaseUid = uid;
    const db = dbMod.getDatabase(app, config.databaseURL);
    onProgress?.(tr('3/3 Đang kết nối Realtime Database...', '3/3 Connecting to Realtime Database...'));

    const timeoutMsg = tr('Kết nối Realtime Database quá thời gian (12s). Hãy kiểm tra RTDB vùng asia-southeast1.', 'Realtime Database timed out (12s). Check RTDB in asia-southeast1.');
    cachedFirebaseTransport = {
      getUid: () => uid,
      async get(path) {
        return withTimeout(new Promise((res, rej) => {
          dbMod.onValue(dbMod.ref(db, path), (s) => res(s.exists() ? s.val() : null), (e) => rej(new Error(formatFirebaseError(e))), { onlyOnce: true });
        }), FIREBASE_TIMEOUT_MS, timeoutMsg);
      },
      async set(path, val) {
        try { await withTimeout(dbMod.set(dbMod.ref(db, path), sanitizeForRtdb(val)), FIREBASE_TIMEOUT_MS, timeoutMsg); }
        catch (e) { throw new Error(formatFirebaseError(e)); }
      },
      async update(path, patch) {
        try { await withTimeout(dbMod.update(dbMod.ref(db, path), sanitizeForRtdb(patch)), FIREBASE_TIMEOUT_MS, timeoutMsg); }
        catch (e) { throw new Error(formatFirebaseError(e)); }
      },
      subscribe(path, cb, onErr) {
        return dbMod.onValue(dbMod.ref(db, path), (s) => cb(s.exists() ? s.val() : null), (e) => onErr?.(new Error(formatFirebaseError(e))));
      }
    };
    return cachedFirebaseTransport;
  } catch (err) {
    resetFirebaseTransport();
    throw new Error(formatFirebaseError(err));
  }
}
