// Khung Chat trong trận, Modal Cài đặt (Âm thanh / Giảm chuyển động / Ngôn ngữ) & Modal xác nhận Đầu hàng

import { getLangToggleLabel, tr } from '../i18n.js';
import { escapeHtml } from './cardview.js';

const QUICK_EMOTES = [
  ['Xin chào! Chúc ván đấu hay!', 'Hello! Good luck, have fun!'],
  ['Nước đi rất xuất sắc!', 'Brilliant move!'],
  ['Hãy chờ xem phản công của ta!', 'Watch my counterattack!'],
  ['Cảm ơn vì trận đấu đẹp!', 'Thanks for a great duel!']
];

export function renderChatDrawer(drawerEl, { open, messages, onlineMode }, handlers = {}) {
  if (!drawerEl) return;
  drawerEl.classList.toggle('hidden', !open);
  if (!open) return;

  const listHtml = (!messages || messages.length === 0)
    ? `<li class="muted small">${tr('Chưa có tin nhắn nào. Dùng nút thoại nhanh hoặc nhập tin bên dưới.', 'No messages yet. Use quick lines or type below.')}</li>`
    : messages.slice(-40).map((m) => `
      <li class="chat-msg ${m.isSelf ? 'self' : 'opp'}">
        <span class="chat-sender">${escapeHtml(m.sender)}</span>
        <span class="chat-text">${escapeHtml(m.text)}</span>
      </li>`).join('');

  const quickHtml = QUICK_EMOTES.map(([vi, en], i) =>
    `<button type="button" class="btn btn-bronze chat-quick-btn" data-quick="${i}">${escapeHtml(tr(vi, en))}</button>`
  ).join('');

  const prevInput = drawerEl.querySelector('#chat-input');
  const draftText = prevInput ? prevInput.value : '';
  const hadFocus = typeof document !== 'undefined' && document.activeElement === prevInput;

  drawerEl.innerHTML = `
    <div class="drawer-head">
      <h3>${tr('Trò Chuyện', 'In-Match Chat')} <small class="muted">${onlineMode ? 'Online' : tr('Nội bộ', 'Local')}</small></h3>
      <button type="button" class="btn btn-bronze drawer-close-btn" data-chat="close" aria-label="${tr('Đóng chat', 'Close chat')}">×</button>
    </div>
    <ul class="chat-list">${listHtml}</ul>
    <div class="chat-quick-row">${quickHtml}</div>
    <form class="chat-form" id="chat-send-form">
      <input type="text" id="chat-input" class="deck-input" maxlength="160" placeholder="${tr('Nhập tin nhắn...', 'Type a message...')}" autocomplete="off">
      <button type="submit" class="btn btn-gold">${tr('Gửi', 'Send')}</button>
    </form>`;

  const listEl = drawerEl.querySelector('.chat-list');
  if (listEl) listEl.scrollTop = listEl.scrollHeight;
  const nextInput = drawerEl.querySelector('#chat-input');
  if (nextInput && draftText) nextInput.value = draftText;
  if (nextInput && hadFocus) nextInput.focus();

  drawerEl.querySelector('[data-chat="close"]')?.addEventListener('click', () => handlers.onClose?.());
  drawerEl.querySelectorAll('[data-quick]').forEach((btn) => btn.addEventListener('click', () => {
    const pair = QUICK_EMOTES[Number(btn.dataset.quick)];
    if (pair) handlers.onSend?.(tr(pair[0], pair[1]));
  }));
  drawerEl.querySelector('#chat-send-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = drawerEl.querySelector('#chat-input');
    const txt = (inp?.value || '').trim();
    if (!txt) return;
    inp.value = '';
    handlers.onSend?.(txt);
  });
}

export function renderSettingsModal(modalEl, { audioSettings, reduceMotion, animSpeed = null, statusText, canSurrender, isSandbox, presetDecks, selectedDeckId }, handlers = {}) {
  if (!modalEl) return;
  const muted = Boolean(audioSettings?.muted);
  const vol = Math.round((audioSettings?.volume ?? 0.65) * 100);
  const spdVal = [1, 2, 4].includes(Number(animSpeed)) ? Number(animSpeed) : null;
  const speedBtnHtml = spdVal ? `<button type="button" class="btn ${spdVal > 1 ? 'btn-gold' : 'btn-bronze'}" data-set="speed">×${spdVal}</button>` : '';
  const deckOpts = (presetDecks || []).map((d) => `<option value="${escapeHtml(d.id)}"${d.id === selectedDeckId ? ' selected' : ''}>${escapeHtml(d.label)}</option>`).join('');
  const sandboxHtml = isSandbox ? `
    <div class="settings-row">
      <span>${tr('Bộ bài mẫu (PvP)', 'Preset Deck (PvP)')}</span>
      <select id="settings-deck" class="deck-select">${deckOpts}</select>
    </div>
    <div class="settings-action-row">
      <button type="button" class="btn btn-gold" data-set="newgame">${tr('Ván mới', 'New Game')}</button>
      <button type="button" class="btn btn-vermilion" data-set="testdiscard">${tr('Thử bỏ 9 lá', 'Test 9-Card')}</button>
    </div>` : '';

  modalEl.classList.remove('hidden');
  modalEl.innerHTML = `
    <div class="modal-box imperial-panel settings-modal-box" role="dialog" aria-modal="true" aria-label="${tr('Menu & Cài đặt trận đấu', 'Duel Menu & Settings')}">
      <div class="modal-head">
        <h2>${tr('Menu & Cài Đặt', 'Duel Menu & Settings')}</h2>
        <button type="button" class="btn btn-bronze" data-set="close">×</button>
      </div>
      ${statusText ? `<div class="settings-status-pill">${escapeHtml(statusText)}</div>` : ''}
      <div class="settings-list">
        <div class="settings-row">
          <span>${tr('Âm thanh & Nhạc nền', 'Audio & Music')}</span>
          <button type="button" class="btn ${muted ? 'btn-bronze' : 'btn-gold'}" data-set="mute">${muted ? tr('🔇 Đang tắt', '🔇 Muted') : tr('🔊 Đang bật', '🔊 On')}</button>
        </div>
        <div class="settings-row">
          <span>${tr('Âm lượng', 'Volume')} (<span id="settings-vol-num">${vol}%</span>)</span>
          <input type="range" id="settings-vol" class="audio-slider" min="0" max="100" value="${vol}" aria-label="${tr('Âm lượng', 'Volume')}">
        </div>
        <div class="settings-row">
          <span>${tr('Tốc độ hiệu ứng', 'Animation Pacing')}</span>
          <div style="display:flex;gap:.32rem;align-items:center">${speedBtnHtml}<button type="button" class="btn ${reduceMotion ? 'btn-gold' : 'btn-bronze'}" data-set="motion">${reduceMotion ? tr('Nhanh gọn', 'Fast') : tr('Chậm mượt (Mặc định)', 'Deliberate (Default)')}</button></div>
        </div>
        <div class="settings-row">
          <span>${tr('Ngôn ngữ hiển thị', 'Language')}</span>
          <button type="button" class="btn btn-gold" data-set="lang">${getLangToggleLabel()}</button>
        </div>
        ${sandboxHtml}
      </div>
      <div class="settings-action-row">
        <button type="button" class="btn btn-bronze" data-set="replay">${tr('Chơi lại', 'Rematch')}</button>
        <button type="button" class="btn btn-bronze" data-set="menu">${tr('Về Menu', 'Main Menu')}</button>
        <button type="button" class="btn btn-gold" data-set="close">${tr('Tiếp tục đấu', 'Resume Duel')}</button>
      </div>
      <div class="settings-surrender-foot">
        <button type="button" class="btn btn-danger settings-surrender-btn" data-set="surrender"${canSurrender ? '' : ' disabled'}>${tr('Đầu hàng', 'Surrender')}</button>
      </div>
    </div>`;

  const close = () => modalEl.classList.add('hidden');
  modalEl.onclick = (e) => { if (e.target === modalEl) close(); };
  modalEl.querySelectorAll('[data-set="close"]').forEach((b) => b.addEventListener('click', close));
  modalEl.querySelector('[data-set="mute"]')?.addEventListener('click', () => handlers.onToggleMute?.());
  const volNumEl = modalEl.querySelector('#settings-vol-num');
  modalEl.querySelector('#settings-vol')?.addEventListener('input', (e) => {
    const pct = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0)));
    if (volNumEl) volNumEl.textContent = `${pct}%`;
    handlers.onVolume?.(pct / 100);
  });
  modalEl.querySelector('[data-set="speed"]')?.addEventListener('click', () => handlers.onCycleSpeed?.());
  modalEl.querySelector('[data-set="motion"]')?.addEventListener('click', () => handlers.onToggleReduceMotion?.());
  modalEl.querySelector('[data-set="lang"]')?.addEventListener('click', () => handlers.onToggleLang?.());
  modalEl.querySelector('#settings-deck')?.addEventListener('change', (e) => handlers.onSelectDeck?.(e.target.value));
  modalEl.querySelector('[data-set="newgame"]')?.addEventListener('click', () => { close(); handlers.onNewGame?.(); });
  modalEl.querySelector('[data-set="testdiscard"]')?.addEventListener('click', () => { close(); handlers.onTestDiscard?.(); });
  modalEl.querySelector('[data-set="replay"]')?.addEventListener('click', () => { close(); handlers.onReplay?.(); });
  modalEl.querySelector('[data-set="menu"]')?.addEventListener('click', () => { close(); handlers.onBackMenu?.(); });
  modalEl.querySelector('[data-set="surrender"]')?.addEventListener('click', () => { close(); handlers.onSurrender?.(); });
}

export function renderSurrenderModal(modalEl, handlers = {}) {
  if (!modalEl) return;
  modalEl.classList.remove('hidden');
  modalEl.innerHTML = `
    <div class="modal-box imperial-panel settings-modal-box" role="dialog" aria-modal="true" aria-label="${tr('Xác nhận đầu hàng', 'Confirm Surrender')}">
      <div class="modal-head">
        <h2>${tr('Xác Nhận Đầu Hàng', 'Confirm Surrender')}</h2>
        <button type="button" class="btn btn-bronze" data-sur="cancel">×</button>
      </div>
      <p class="modal-body-text">${tr('Bạn có chắc muốn đầu hàng ván đấu này không?', 'Are you sure you want to surrender this duel?')}</p>
      <div class="modal-foot">
        <button type="button" class="btn btn-bronze" data-sur="cancel">${tr('Tiếp tục đấu', 'Keep Playing')}</button>
        <button type="button" class="btn btn-danger" data-sur="confirm">${tr('Đầu hàng ngay', 'Surrender Now')}</button>
      </div>
    </div>`;

  const close = () => modalEl.classList.add('hidden');
  modalEl.onclick = (e) => { if (e.target === modalEl) close(); };
  modalEl.querySelectorAll('[data-sur="cancel"]').forEach((b) => b.addEventListener('click', close));
  modalEl.querySelector('[data-sur="confirm"]')?.addEventListener('click', () => { close(); handlers.onConfirm?.(); });
}

export function renderPostDuelModal(modalEl, { winner, viewer = 0, reason = '', isOnline = false, isTagRoom = false }, handlers = {}) {
  if (!modalEl) return;
  const isDraw = winner === 'DRAW';
  const isWin = winner === viewer;
  const isSurrender = reason === 'SURRENDER';
  const title = isSurrender
    ? (isWin ? tr('Đối Thủ Đã Đầu Hàng!', 'Opponent Surrendered!') : tr('Bạn Đã Đầu Hàng', 'You Surrendered'))
    : isDraw ? tr('Ván Đấu Hòa', 'Duel Ended in a Draw')
    : isWin ? tr('Chiến Thắng!', 'Victory!') : tr('Thất Bại', 'Defeat');
  const cls = isDraw ? 'draw' : (isWin ? 'win' : 'lose');
  const desc = isTagRoom
    ? tr('Trận 2vs2 đã kết thúc. Chọn "Đấu tiếp (Giữ phòng)" để quay lại phòng chờ cùng kỳ thủ cũ và bấm Sẵn sàng, hoặc "Rời phòng" để về Menu.', 'The 2v2 match ended. Choose "Play Again (Keep Room)" to return to the waiting room with your current players and ready up, or "Leave Room" to exit.')
    : isSurrender && !isWin
      ? tr('Bạn muốn đấu tiếp ván mới (xào lại toàn bộ bộ bài) hay quay về Menu chính?', 'Would you like to play a new duel (freshly shuffled deck) or return to the Main Menu?')
      : isOnline
        ? tr('Trận đấu Online đã kết thúc. Chọn tìm ván Online mới hoặc quay về Menu chính.', 'The online duel has ended. Start a new online room or return to the Main Menu.')
        : tr('Ván đấu đã kết thúc. Bạn muốn đấu tiếp ván mới hay quay về Menu chính?', 'The duel has ended. Play a new duel or return to the Main Menu?');
  const newDuelLabel = isTagRoom ? tr('Đấu tiếp (Giữ phòng)', 'Play Again (Keep Room)') : isOnline ? tr('Đấu Online ván mới', 'New Online Duel') : tr('Đấu tiếp ván mới', 'Play New Duel');
  const menuLabel = isTagRoom ? tr('Rời phòng · Về Menu', 'Leave Room · Menu') : tr('Về Menu chính', 'Main Menu');

  modalEl.classList.remove('hidden');
  modalEl.onclick = null;
  modalEl.innerHTML = `
    <div class="modal-box imperial-panel settings-modal-box match-modal-box" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="modal-head"><h2>${escapeHtml(title)}</h2></div>
      <div class="match-result-banner ${cls}">${escapeHtml(title)}</div>
      <p class="modal-body-text">${escapeHtml(desc)}</p>
      <div class="match-actions">
        <button type="button" class="btn btn-gold" data-post="new">${escapeHtml(newDuelLabel)}</button>
        <button type="button" class="btn btn-bronze" data-post="menu">${escapeHtml(menuLabel)}</button>
      </div>
    </div>`;

  const close = () => modalEl.classList.add('hidden');
  modalEl.querySelector('[data-post="new"]')?.addEventListener('click', () => { close(); handlers.onNewDuel?.(); });
  modalEl.querySelector('[data-post="menu"]')?.addEventListener('click', () => { close(); handlers.onBackMenu?.(); });
}

export function openSettingsDialog(modalEl, opts) {
  const show = () => renderSettingsModal(modalEl, {
    audioSettings: opts.audio.getSettings(),
    reduceMotion: Boolean(opts.getProfile().reduceMotion),
    animSpeed: opts.onCycleSpeed ? (opts.getProfile().animSpeed || 1) : null,
    statusText: opts.getStatusText?.() || '',
    canSurrender: Boolean(opts.canSurrender?.()),
    isSandbox: Boolean(opts.isSandbox?.()),
    presetDecks: opts.getPresetDecks?.() || [],
    selectedDeckId: opts.getSelectedDeckId?.() || ''
  }, {
    onToggleMute: () => { const s = opts.audio.setMuted(!opts.audio.getSettings().muted); opts.onSaveAudio({ muted: s.muted }); show(); },
    onVolume: (v) => { const s = opts.audio.setVolume(v); opts.onSaveAudio({ volume: s.volume }); },
    onCycleSpeed: opts.onCycleSpeed ? () => { opts.onCycleSpeed(); show(); } : null,
    onToggleReduceMotion: () => { opts.onToggleReduceMotion(); show(); },
    onToggleLang: () => { opts.onToggleLang(); show(); },
    onSelectDeck: opts.onSelectDeck,
    onNewGame: opts.onNewGame,
    onTestDiscard: opts.onTestDiscard,
    onReplay: opts.onReplay,
    onBackMenu: opts.onBackMenu,
    onSurrender: opts.onSurrender
  });
  show();
}
