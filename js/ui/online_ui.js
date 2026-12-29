// Giao diện sảnh Đấu Online bằng mã phòng 6 ký tự (không chứa luật chơi hay gọi Duel Engine)

import { CARDS } from '../data/cards.js';
import { PRESET_DECKS } from '../data/decks.js';
import { chooseAiActionFromMasked } from '../ai/ai.js';
import { isFirebaseConfigured } from '../net/firebase_config.js';
import { createFirebaseTransport, createMemoryDatabase, normalizeRoomCode } from '../net/room.js';
import { createOnlineGuestSession, createOnlineHostSession } from '../net/sync.js';
import { attachRoomExtras, buildInviteUrl, clearResumeSession, loadResumeSession, parseRoomUrlParams } from '../net/firebaseDuelSync.js';
import { getLangToggleLabel, tr } from '../i18n.js';
import { escapeHtml } from './cardview.js';
import { createRpsModalDriver } from './rps_ui.js';

const LAST_ROOM_KEY = 'hksv_last_room_v1';
const DEMO_AI_DELAY_MS = 500;

const cleanCode = (raw) => String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
export function loadLastRoomCode() { try { return cleanCode(localStorage.getItem(LAST_ROOM_KEY)); } catch { return ''; } }
export function saveLastRoomCode(code) { try { const c = cleanCode(code); if (c) localStorage.setItem(LAST_ROOM_KEY, c); } catch { /* noop */ } }

function renderSetupGuide(configured) {
  if (configured) return `<div class="online-status-pill ready">${tr('Đã kết nối cấu hình Firebase Realtime Database', 'Firebase Realtime Database configured')}</div>`;
  return `<div class="online-status-pill pending">${tr('Chưa cấu hình Firebase — Đang ở chế độ hướng dẫn', 'Firebase not configured — Setup guide mode')}</div>
    <div class="online-setup-box"><strong>${tr('Thiết lập nhanh Đấu Online (3 bước):', 'Quick Online Setup (3 steps):')}</strong>
      <ol><li>${tr('Điền thông số dự án Web App vào <code>js/net/firebase_config.js</code>.', 'Fill in your Web App config in <code>js/net/firebase_config.js</code>.')}</li>
      <li>${tr('Bật <strong>Anonymous Auth</strong> và <strong>Realtime Database</strong>.', 'Enable <strong>Anonymous Auth</strong> and <strong>Realtime Database</strong>.')}</li>
      <li>${tr('Tải lên quy tắc từ file <code>database.rules.json</code>.', 'Upload security rules from <code>database.rules.json</code>.')}</li></ol>
      <button type="button" class="btn btn-gold" data-online="demo">${tr('Thử phòng cục bộ (Chủ phòng đấu máy mô phỏng)', 'Try Local Demo Room (Host vs Simulated AI)')}</button></div>`;
}

export function renderOnlineLobbyModal(modalEl, state, handlers = {}) {
  if (!modalEl) return;
  const s = state || {};
  const configured = Boolean(s.configured);
  const status = s.status || 'idle';
  const code = s.code || '';
  const roleLabel = s.role === 'host' ? tr('Chủ phòng', 'Host') : s.role === 'guest' ? tr('Khách', 'Guest') : '';
  const isWaiting = status === 'waiting' && Boolean(code);
  const isBusy = status === 'creating' || status === 'joining';
  const lastRoomCode = s.lastRoomCode || '';

  const errorHtml = s.error
    ? `<div class="deck-errors" role="alert">${escapeHtml(s.error)}</div>`
    : '';
  const statusMsgHtml = s.message && !isWaiting
    ? `<p class="small muted online-msg">${escapeHtml(s.message)}</p>`
    : '';

  let bodyHtml = '';
  if (isWaiting) {
    bodyHtml = `
      <div class="online-code-box">
        <span class="small muted">${tr('Mã phòng 6 ký tự', '6-character room code')} ${roleLabel ? `(${escapeHtml(roleLabel)})` : ''}</span>
        <div class="online-code-value" id="online-room-code">${escapeHtml(code)}</div>
        <div class="online-wait-actions">
          <button type="button" class="btn btn-gold" data-online="copy">${tr('Sao chép mã', 'Copy Code')}</button>
          <button type="button" class="btn btn-bronze" data-online="copy-link">${tr('Sao chép link mời', 'Copy Invite Link')}</button>
          <button type="button" class="btn btn-vermilion" data-online="leave">${tr('Hủy phòng', 'Cancel Room')}</button>
        </div>
        <p class="small online-wait-text">${tr('Đang chờ đối thủ nhập mã phòng...', 'Waiting for opponent to enter room code...')}</p>
      </div>`;
  } else {
    const disabledAttr = !configured || isBusy ? ' disabled' : '';
    const reconnectHtml = lastRoomCode
      ? `<button type="button" class="btn btn-bronze online-reconnect-btn" data-online="reconnect"${disabledAttr}>${tr(`Kết nối lại phòng ${escapeHtml(lastRoomCode)}`, `Reconnect to room ${escapeHtml(lastRoomCode)}`)}</button>`
      : '';
    bodyHtml = `
      <section class="online-section">
        <h3>${tr('Tạo phòng mới', 'Create New Room')}</h3>
        <button type="button" class="btn btn-gold online-full-btn" data-online="create"${disabledAttr}>
          ${status === 'creating' ? tr('Đang tạo phòng...', 'Creating room...') : tr('Tạo phòng mới (6 ký tự)', 'Create New Room (6 chars)')}
        </button>
      </section>
      <section class="online-section">
        <h3>${tr('Vào phòng (Không cần đăng nhập)', 'Join Room (No Login Needed)')}</h3>
        <form class="online-join-row" id="online-join-form">
          <input type="text" id="online-code-input" class="deck-input online-code-input" maxlength="6" autocomplete="off" spellcheck="false" placeholder="${tr('VD: VN2345', 'e.g. VN2345')}" aria-label="${tr('Nhập mã phòng 6 ký tự', 'Enter 6-character room code')}"${disabledAttr} />
          <button type="submit" class="btn btn-vermilion"${disabledAttr}>${status === 'joining' ? tr('Đang vào...', 'Joining...') : tr('Vào phòng', 'Join Room')}</button>
        </form>
        ${reconnectHtml}
      </section>`;
  }

  modalEl.classList.remove('hidden');
  modalEl.onclick = (e) => { if (e.target === modalEl) { modalEl.classList.add('hidden'); handlers.onClose?.(); } };

  const authUser = s.authUser || null;
  const isRealUser = Boolean(authUser && !authUser.isAnonymous);
  const authBarHtml = configured ? `<div class="online-auth-bar">
    <span>${isRealUser
      ? tr(`Chủ phòng: <strong>${escapeHtml(authUser.displayName)}</strong> — Tạo phòng rồi gửi mã cho bạn bè vào luôn.`, `Signed in: <strong>${escapeHtml(authUser.displayName)}</strong> — Create a room and share the code.`)
      : tr('Chỉ cần <strong>Chủ phòng</strong> đăng nhập để tạo phòng — người vào chỉ cần nhập mã.', 'Only the <strong>Host</strong> needs to sign in — Guests join directly with the code.')}</span>
    <button type="button" class="btn ${isRealUser ? 'btn-bronze' : 'btn-gold'} deck-mini-btn" data-online="auth">${isRealUser ? tr('Tài khoản', 'Account') : tr('Đăng nhập', 'Sign In')}</button>
  </div>` : '';

  modalEl.innerHTML = `
    <div class="modal-box imperial-panel online-modal-box" role="dialog" aria-modal="true" aria-label="${tr('Đấu Online bằng mã phòng', 'Online Play by Room Code')}">
      <div class="modal-head">
        <h2>${tr('Đấu Online (Mã phòng 6 ký tự)', 'Online Play (6-Char Room Code)')}</h2>
        <div class="deck-toolbar-group">
          <button type="button" class="btn btn-gold lang-toggle-btn" data-online="lang">${getLangToggleLabel()}</button>
          <button type="button" class="btn btn-bronze" data-online="close">${tr('Đóng', 'Close')}</button>
        </div>
      </div>
      ${renderSetupGuide(configured)}
      ${authBarHtml}
      ${errorHtml}
      ${statusMsgHtml}
      ${bodyHtml}
      <p class="small online-fair-note">
        ${tr(`Chế độ Online cho phép dùng toàn bộ ${CARDS.length} lá bài. Có thể bật 'Đủ ${CARDS.length} lá (Chế độ Online)' trong Xếp Bộ Bài.`, `Online mode allows all ${CARDS.length} cards fairly. Toggle 'All ${CARDS.length} Cards (Online Mode)' inside Deck Builder.`)}
      </p>
    </div>`;

  const codeInput = modalEl.querySelector('#online-code-input');
  codeInput?.addEventListener('input', () => { const c = cleanCode(codeInput.value).slice(0, 6); if (codeInput.value !== c) codeInput.value = c; });
  modalEl.querySelector('[data-online="lang"]')?.addEventListener('click', () => handlers.onToggleLang?.());
  modalEl.querySelector('[data-online="auth"]')?.addEventListener('click', () => handlers.onOpenAuth?.());
  modalEl.querySelector('[data-online="close"]')?.addEventListener('click', () => { modalEl.classList.add('hidden'); handlers.onClose?.(); });
  modalEl.querySelector('[data-online="demo"]')?.addEventListener('click', () => handlers.onStartDemoRoom?.());
  modalEl.querySelector('[data-online="create"]')?.addEventListener('click', () => handlers.onCreateRoom?.());
  modalEl.querySelector('[data-online="leave"]')?.addEventListener('click', () => handlers.onLeaveRoom?.());
  modalEl.querySelector('[data-online="reconnect"]')?.addEventListener('click', () => { if (lastRoomCode) handlers.onReconnectRoom?.(lastRoomCode); });
  const wireCopy = (sel, text, okTxt, baseTxt) => {
    const btn = modalEl.querySelector(sel);
    btn?.addEventListener('click', async () => {
      try { await navigator.clipboard?.writeText(text); btn.textContent = okTxt; setTimeout(() => { if (btn.isConnected) btn.textContent = baseTxt; }, 1400); } catch { btn.textContent = text; }
    });
  };
  wireCopy('[data-online="copy"]', code, tr('Đã sao chép!', 'Copied!'), tr('Sao chép mã', 'Copy Code'));
  wireCopy('[data-online="copy-link"]', buildInviteUrl(code), tr('Đã chép link!', 'Link Copied!'), tr('Sao chép link mời', 'Copy Invite Link'));
  modalEl.querySelector('#online-join-form')?.addEventListener('submit', (e) => { e.preventDefault(); handlers.onJoinRoom?.(cleanCode(codeInput?.value)); });
}

export function createOnlineController({ modalEl, getDeck, getAuthUser, onOpenAuth, isMenuActive, onViewUpdate, onClockUpdate, onChatUpdate, onToggleLang }) {
  let session = null, view = null, extras = null, modalState = null, demoGuest = null, demoTimer = null, reqToken = 0, rpsDriver = null, starterUnsub = null;

  const close = (clearResume = false) => {
    reqToken += 1; rpsDriver?.stop?.(); rpsDriver = null; starterUnsub?.(); starterUnsub = null;
    if (demoTimer !== null) { clearTimeout(demoTimer); demoTimer = null; }
    extras?.destroy?.(); extras = null; demoGuest?.destroy?.(); demoGuest = null;
    session?.destroy?.(); session = null; view = null;
    if (clearResume) clearResumeSession();
  };

  const handleStatus = (st) => {
    if (!st) return;
    if (st.code) saveLastRoomCode(st.code);
    modalState = { configured: isFirebaseConfigured(), ...modalState, ...st, error: st.status === 'error' ? st.message : null, lastRoomCode: st.code || loadLastRoomCode() };
    if (isMenuActive() && st.status !== 'playing' && !modalEl?.classList.contains('hidden')) openLobby();
  };

  const handleView = (nextView) => { rpsDriver?.stop?.(); view = nextView; onViewUpdate(nextView); };

  function bindExtras(transport, sess, deck, shouldStartRps = false) {
    let starterSent = false;
    rpsDriver = createRpsModalDriver({
      modalEl,
      onPick: (c, r) => extras?.submitRpsChoice(c, r).catch((err) => handleStatus({ status: 'error', message: err.message })),
      onChooseStarter: (starter) => {
        if (starterSent) return;
        starterSent = true;
        if (sess.role === 'host') { sess.startGameWithStarter?.(starter); extras?.syncClock(starter, true); }
        else transport.set(`rooms/${sess.code}/rpsChoices/p2`, { uid: transport.getUid(), starterChoice: starter, round: 99, epoch: extras?.getRpsState?.()?.epoch || 0 })
          .catch((err) => { starterSent = false; handleStatus({ status: 'error', message: err.message }); });
      },
      onTimeout: () => extras?.forceTimeoutRps().catch(() => {}),
      onLeave: () => { close(true); openLobby({ status: 'idle', code: '', role: '', message: tr('Đã rời phòng.', 'Left room.'), error: null }); }
    });
    extras = attachRoomExtras({
      transport, code: sess.code, role: sess.role, playerName: getAuthUser?.()?.displayName || '', deck,
      onRpsChange: (rps) => { if (!view) rpsDriver?.update(rps, sess.seat, sess.code); },
      onClockChange: (clk) => onClockUpdate?.(clk),
      onChatMessages: (msgs) => onChatUpdate?.(msgs)
    });
    if (sess.role === 'host') {
      starterUnsub = transport.subscribe(`rooms/${sess.code}/rpsChoices/p2`, (v) => {
        const curRps = extras?.getRpsState?.();
        if (!starterSent && v && (v.starterChoice === 0 || v.starterChoice === 1) && !view && curRps?.winner === 1 && (!curRps.epoch || v.epoch === curRps.epoch)) {
          starterSent = true;
          sess.startGameWithStarter?.(v.starterChoice); extras?.syncClock(v.starterChoice, true);
        }
      });
      if (shouldStartRps && !view) extras.initRps();
    }
  }

  const runAction = async (initPatch, factory, fallbackErr) => {
    close(); const req = reqToken; openLobby({ error: null, ...initPatch });
    try {
      const sess = await factory(req);
      if (req !== reqToken) { sess?.destroy?.(); return; }
      if (sess) { session = sess; saveLastRoomCode(sess.code); if (!view && !rpsDriver?.isOpen?.()) openLobby({ lastRoomCode: sess.code }); }
    } catch (err) {
      const stillCurrent = req === reqToken;
      close();
      if (stillCurrent) openLobby({ status: 'idle', code: '', role: '', message: '', error: err?.message || fallbackErr });
    }
  };

  const joinRoomByCode = (raw, { isReconnect = false, resetForNewGame = false } = {}) => {
    const code = normalizeRoomCode(raw);
    return runAction({ status: 'joining', code, role: 'guest', message: tr(`Đang vào phòng ${code}...`, `Joining room ${code}...`) }, async (req) => {
      const transport = await createFirebaseTransport(undefined, (m) => { if (req === reqToken) openLobby({ message: m }); });
      let guestJoinedEarly = false;
      const sess = await createOnlineGuestSession({
        transport, code, guestDeck: getDeck(), deferStart: true, allowSelfReconnect: isReconnect, resetForNewGame,
        onGuestJoined: () => { if (extras) extras.initRps(); else guestJoinedEarly = true; },
        onViewUpdate: handleView, onStatusChange: handleStatus
      });
      if (req !== reqToken) { sess.destroy(); return null; }
      session = sess; bindExtras(transport, sess, getDeck(), guestJoinedEarly);
      return sess;
    }, tr('Không thể vào phòng.', 'Failed to join room.'));
  };

  function openLobby(patch = {}, reset = false) {
    if (reset) modalState = null;
    modalState = { configured: isFirebaseConfigured(), modeLabel: 'Online', status: 'idle', code: '', role: '', message: '', error: null, lastRoomCode: loadLastRoomCode(), ...modalState, ...patch, authUser: getAuthUser?.() || null };
    const deck = getDeck();
    const startCreateRoom = () => runAction({ status: 'creating', code: '', role: 'host', message: tr('Đang kết nối Firebase và tạo phòng...', 'Connecting to Firebase & creating room...') }, async (req) => {
      const transport = await createFirebaseTransport(undefined, (m) => { if (req === reqToken) openLobby({ message: m }); });
      let guestJoinedEarly = false;
      const sess = await createOnlineHostSession({ transport, hostDeck: getDeck(), deferStart: true, onViewUpdate: handleView, onStatusChange: handleStatus, onGuestJoined: () => { if (extras) extras.initRps(); else guestJoinedEarly = true; } });
      if (req !== reqToken) { sess.destroy(); return null; }
      session = sess; bindExtras(transport, sess, getDeck(), guestJoinedEarly);
      return sess;
    }, tr('Không thể tạo phòng.', 'Failed to create room.'));

    renderOnlineLobbyModal(modalEl, modalState, {
      onOpenAuth: () => onOpenAuth?.(() => openLobby({ error: null })),
      onCreateRoom: () => {
        const u = getAuthUser?.();
        if (!u || u.isAnonymous) {
          onOpenAuth?.((signedUser) => {
            if (signedUser && !signedUser.isAnonymous) startCreateRoom();
            else openLobby({ error: null });
          });
          return;
        }
        startCreateRoom();
      },
      onJoinRoom: (raw) => joinRoomByCode(raw, { isReconnect: false }),
      onReconnectRoom: (raw) => joinRoomByCode(raw, { isReconnect: true, resetForNewGame: true }),
      onStartDemoRoom: () => runAction({ status: 'creating', message: tr('Đang khởi tạo phòng cục bộ mô phỏng...', 'Starting local simulation room...') }, async (req) => {
        const memDb = createMemoryDatabase();
        const host = await createOnlineHostSession({ transport: memDb.forUser('demo_host'), hostDeck: deck, seed: Date.now(), onViewUpdate: handleView, onStatusChange: handleStatus });
        if (req !== reqToken) { host.destroy(); return null; }
        session = host;
        const guest = await createOnlineGuestSession({
          transport: memDb.forUser('demo_guest'), code: host.code, guestDeck: PRESET_DECKS.bach_dang || PRESET_DECKS.co_loa, onStatusChange: () => {},
          onViewUpdate: (gv) => {
            if (req !== reqToken || !gv || gv.state?.winner !== null || !(gv.legalActions?.length > 0)) return;
            if (demoTimer !== null) clearTimeout(demoTimer);
            demoTimer = setTimeout(() => { demoTimer = null; if (req !== reqToken) return; const act = chooseAiActionFromMasked(gv.state, gv.legalActions, 1, 'normal'); if (act) demoGuest?.sendAction(act); }, DEMO_AI_DELAY_MS);
          }
        });
        if (req !== reqToken) { guest.destroy(); return null; }
        demoGuest = guest; return host;
      }, tr('Lỗi khởi tạo phòng mô phỏng.', 'Failed to start demo room.')),
      onLeaveRoom: () => { close(true); openLobby({ status: 'idle', code: '', role: '', message: tr('Đã hủy phòng.', 'Room closed.'), error: null }); },
      onToggleLang,
      onClose: () => close(false)
    });
  }

  return {
    openLobby, close,
    tryAutoJoinFromUrl() {
      const p = parseRoomUrlParams();
      if (p.mode === 'multi' && p.roomCode && isFirebaseConfigured()) { joinRoomByCode(p.roomCode, { isReconnect: Boolean(p.resumeToken) }); return true; }
      const saved = loadResumeSession();
      if (p.resumeToken && saved?.roomCode && saved.token === p.resumeToken && isFirebaseConfigured()) { joinRoomByCode(saved.roomCode, { isReconnect: true }); return true; }
      return false;
    },
    refreshIfOpen: () => { if (modalState && !modalEl?.classList.contains('hidden')) openLobby({ message: '', error: null }); },
    sendAction: (action) => session?.sendAction(action)?.catch((err) => handleStatus({ status: 'error', message: err.message })),
    claimTimeout: (actor) => session?.claimTimeout?.(actor),
    sendChat: (text) => extras?.sendChat(text),
    syncHostClock: (activePlayer, resetTurn) => extras?.syncClock(activePlayer, resetTurn),
    getSession: () => session,
    getView: () => view
  };
}
