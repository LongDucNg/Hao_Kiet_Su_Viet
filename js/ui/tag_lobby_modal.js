// Modal & trình điều phối sảnh chờ 2vs2 Tag Duel (Offline · Co-op 2P vs 2AI · PvP 4 Người thật)

import { ARCHETYPE_IDS, ARCHETYPE_LABELS, CARDS } from '../data/cards.js';
import { buildDeck } from '../data/deck_tools.js';
import { loadActiveTagDuel } from '../duel_resume.js';
import { TAG_SEAT_LABELS } from '../engine/tag_state.js';
import { isFirebaseConfigured } from '../net/firebase_config.js';
import { createFirebaseTransport, formatFirebaseError } from '../net/room.js';
import {
  TAG_ROOM_CODE_LENGTH, TAG_ROOM_PREFIX, buildTagInviteUrl, clearTagResumeSession, createTagRoom, isValidTagRoomCode,
  joinTagRoom, leaveTagRoom, loadTagResumeSession, normalizeTagRoomCode, parseTagUrlParams, saveTagResumeSession
} from '../net/tag_sync.js';
import { isEn, tr } from '../i18n.js';
import { escapeHtml } from './cardview.js';

const PENDING_TAG_KEY = 'hksv_pending_tag_invite_v1';

export function resolveTagPlayerDeck(deckChoice, profile) {
  if (deckChoice === 'divine_independent') return buildDeck({ archetypeId: 'son_nam_myth', useStaples: true, stapleCount: 8, extraCount: 4, includeDivine: true });
  if (ARCHETYPE_IDS.includes(deckChoice)) return buildDeck({ archetypeId: deckChoice, useStaples: true, stapleCount: 8, extraCount: 4, includeDivine: false });
  return profile?.onlineDeck || profile?.deck;
}

export function renderTagLobbyModal(modalEl, { tab, activeRoom, activeSeats, lobbyBusy, codeLen, prefix, selectedDiff = 'medium', selectedStarter = 0, selectedDeck = 'custom', hasSavedTag = false, statusMsg, errorMsg }, h) {
  if (!modalEl) return;
  const isPvp = tab === 'pvp4', isCoop = tab === 'coop';
  const showRoom = Boolean(activeRoom && ((isCoop && activeRoom.subMode === 'tag_coop') || (isPvp && activeRoom.subMode === 'tag_pvp')));
  const isHost = Boolean(showRoom && activeRoom.role === 'host');
  const seatCount = [0, 1, 2, 3].filter((s) => Boolean(activeSeats[s])).length;
  const humanSeats = [0, 1, 2, 3].filter((s) => activeSeats[s]?.seatType === 'human');
  const humanCount = humanSeats.length, requiredHumans = isPvp ? 4 : 2;
  const readyHumans = humanSeats.filter((s) => activeSeats[s]?.ready !== false).length;
  const allFilled = isPvp ? humanCount === 4 : seatCount === 4;
  const readyToStart = allFilled && readyHumans === requiredHumans;
  const mySeatInfo = showRoom ? activeSeats[activeRoom.seat] : null;
  const myReady = mySeatInfo ? mySeatInfo.ready !== false : false;
  const nextRound = Number(activeRoom?.matchRound || 0) >= 1 ? Number(activeRoom.matchRound) + 1 : 1;

  const rosterHtml = showRoom ? `<div class="tag-seat-roster">${[0, 1, 2, 3].map((s) => {
    const st = activeSeats[s], isAi = st?.seatType === 'ai', isReady = st ? st.ready !== false : false;
    const isMe = activeRoom.seat === s;
    const cls = !st ? '' : (isAi ? ' is-ai' : (isReady ? ' filled is-ready' : ' filled is-not-ready'));
    const emptyText = isPvp ? tr('Trống · Chờ người thật', 'Empty · Waiting for human') : tr('Trống · Chờ đồng đội', 'Empty · Waiting for ally');
    const badge = !st ? '' : isAi
      ? `<span class="tag-ready-badge is-ai">${tr('AI · Sẵn sàng', 'AI · Ready')}</span>`
      : (isReady ? `<span class="tag-ready-badge is-ready">${tr('✓ Sẵn sàng', '✓ Ready')}</span>` : `<span class="tag-ready-badge is-wait">${tr('Chưa sẵn sàng', 'Not Ready')}</span>`);
    const labelName = st ? `${escapeHtml(st.name)}${isMe ? ` (${tr('Bạn', 'You')})` : ''}` : emptyText;
    return `<span class="tag-seat-pill${cls}"><span class="tag-seat-who"><strong>${TAG_SEAT_LABELS[s]}:</strong> ${labelName}</span>${badge}</span>`;
  }).join('')}</div>` : '';

  const dis = lobbyBusy ? ' disabled' : '';
  const startBtnText = readyToStart
    ? (nextRound > 1 ? tr(`Bắt đầu ván ${nextRound}`, `Start Match #${nextRound}`) : tr('Bắt đầu trận 2vs2', 'Start 2v2 Match'))
    : (!allFilled
      ? (isPvp ? tr(`Chờ đủ 4 người thật (${humanCount}/4)`, `Waiting for 4 humans (${humanCount}/4)`) : tr(`Chờ đồng đội vào ghế 1B (${seatCount}/4)`, `Waiting for ally (${seatCount}/4)`))
      : tr(`Chờ tất cả Sẵn sàng (${readyHumans}/${requiredHumans})`, `Waiting for Ready (${readyHumans}/${requiredHumans})`));
  const guestHint = !isHost && showRoom
    ? `<p class="tag-ready-hint">${readyToStart ? tr(`Tất cả đã sẵn sàng (${readyHumans}/${requiredHumans}) — Chờ chủ phòng bắt đầu!`, `Everyone is ready (${readyHumans}/${requiredHumans}) — Waiting for host to start!`) : myReady ? tr(`Bạn đã Sẵn sàng — Đang chờ kỳ thủ khác (${readyHumans}/${requiredHumans})...`, `You are Ready — Waiting for others (${readyHumans}/${requiredHumans})...`) : tr('Chọn bộ bài rồi bấm "Sẵn sàng" để đấu tiếp cùng phòng này, hoặc bấm "Rời phòng".', 'Pick your deck and click "Ready" to continue in this room, or "Leave Room".')}</p>`
    : '';

  const roomInfoHtml = showRoom
    ? `<div class="tag-room-box">
        <div class="tag-room-head">
          <div><span class="muted small">${tr('Mã phòng 8 ký tự:', '8-char Room Code:')}</span> <span class="tag-room-code-big">${escapeHtml(activeRoom.roomId)}</span></div>
          ${nextRound > 1 ? `<span class="tag-round-pill">${tr(`Giữ phòng · Ván ${nextRound}`, `Same Room · Round ${nextRound}`)}</span>` : ''}
        </div>
        <p class="tag-room-url">${escapeHtml(activeRoom.inviteUrl)}</p>${rosterHtml}${guestHint}
        <div class="tag-lobby-row">
          <button type="button" class="btn ${myReady ? 'btn-bronze' : 'btn-gold'}" data-tag-lb="toggle-ready"${dis}>${myReady ? tr('Hủy sẵn sàng', 'Cancel Ready') : tr('✓ Sẵn sàng', '✓ Ready')}</button>
          ${isHost ? `<button type="button" class="btn btn-vermilion" data-tag-lb="launch-room"${readyToStart && !lobbyBusy ? '' : ' disabled'}>${startBtnText}</button>` : ''}
        </div>
        <div class="tag-lobby-row">
          <button type="button" class="btn btn-bronze" data-tag-lb="copy-code">${tr('Chép mã', 'Copy Code')}</button>
          <button type="button" class="btn btn-bronze" data-tag-lb="copy">${tr('Chép link mời', 'Copy Link')}</button>
          <button type="button" class="btn btn-danger" data-tag-lb="leave-room"${dis}>${isHost ? tr('Rời & Đóng phòng', 'Leave & Close Room') : tr('Rời phòng', 'Leave Room')}</button>
        </div></div>` : '';

  const lang = isEn() ? 'en' : 'vi';
  const deckOpts = [
    ['custom', tr(`Bộ bài của bạn (Full ${CARDS.length} lá)`, `Your Custom Deck (All ${CARDS.length} Cards)`)],
    ...ARCHETYPE_IDS.map((id) => [id, `${tr('Chủ đề', 'Archetype')}: ${ARCHETYPE_LABELS[id]?.[lang] || id}`]),
    ['divine_independent', tr(`Tứ Bất Tử · Hệ Thần (Full ${CARDS.length} lá)`, `Four Immortals · Divine (All ${CARDS.length} Cards)`)]
  ].map(([v, l]) => `<option value="${escapeHtml(v)}"${selectedDeck === v ? ' selected' : ''}>${escapeHtml(l)}</option>`).join('');
  const deckRow = `<div class="tag-lobby-row"><label for="tag-deck-pick">${tr(`Bộ bài (${CARDS.length} lá):`, `Deck (${CARDS.length} cards):`)}</label><select id="tag-deck-pick" class="deck-input">${deckOpts}</select><button type="button" class="btn btn-bronze" data-tag-lb="open-deck"${dis}>${tr('Xếp bài', 'Deck')}</button></div>`;
  const hideRoomOpts = showRoom && !isHost;
  const diffRow = (isPvp || hideRoomOpts) ? '' : `<div class="tag-lobby-row"><label for="tag-diff">${tr('Độ khó AI:', 'AI Difficulty:')}</label><select id="tag-diff" class="deck-input">${[['easy', 'Dễ', 'Easy'], ['medium', 'Thường', 'Medium'], ['hard', 'Khó', 'Hard'], ['challenge', 'Thử thách', 'Challenge']].map(([v, vi, en]) => `<option value="${v}"${selectedDiff === v ? ' selected' : ''}>${tr(vi, en)}</option>`).join('')}</select></div>`;
  const starterRow = hideRoomOpts ? '' : `<div class="tag-lobby-row"><label for="tag-first">${tr('Người đi trước:', 'First Player:')}</label><select id="tag-first" class="deck-input">${[0, 1, 2, 3].map((s) => `<option value="${s}"${Number(selectedStarter) === s ? ' selected' : ''}>${TAG_SEAT_LABELS[s]}</option>`).join('')}</select></div>`;

  modalEl.innerHTML = `
    <div class="modal-box imperial-panel tag-lobby-modal" role="dialog" aria-modal="true" aria-label="${tr('Đấu 2vs2 Tag Duel', '2v2 Tag Duel')}">
      <div class="drawer-head"><h2>${tr('Đấu 2vs2 · Tag Duel (BO1)', '2v2 Tag Duel (BO1)')}</h2><button type="button" class="btn btn-bronze drawer-close-btn" data-tag-lb="close">×</button></div>
      <p class="muted small">${tr(`Sân chung 6 Quái / 6 Phép-Bẫy / 1 Sân · 4 thanh LP 8000 · Lượt 1A→2A→1B→2B · Cùng phe thấy tay nhau · Mở full ${CARDS.length} lá bài.`, `Shared 6 Monster / 6 S-T / 1 Field · Four 8000 LP bars · 1A→2A→1B→2B · Allies share hand view · All ${CARDS.length} cards unlocked.`)}</p>
      <div class="tag-lobby-tabs">
        <button type="button" class="btn ${tab === 'offline' ? 'btn-gold' : 'btn-bronze'}" data-tag-tab="offline"${dis}>${tr('1. Offline (1+AI vs 2 AI)', '1. Offline (1+AI vs 2 AI)')}</button>
        <button type="button" class="btn ${isCoop ? 'btn-gold' : 'btn-bronze'}" data-tag-tab="coop"${dis}>${tr('2. Co-op (2 Người vs 2 AI)', '2. Co-op (2P vs 2 AI)')}</button>
        <button type="button" class="btn ${isPvp ? 'btn-gold' : 'btn-bronze'}" data-tag-tab="pvp4"${dis}>${tr('3. PvP Online (4 Người)', '3. Online PvP (4P)')}</button>
      </div>
      <div class="tag-lobby-body">
        ${deckRow}${diffRow}${starterRow}
        ${tab === 'offline' ? `<div class="tag-lobby-row">${hasSavedTag ? `<button type="button" class="btn btn-vermilion" data-tag-lb="resume-offline">${tr('Tiếp tục ván 2vs2 đang dở', 'Resume Saved 2v2')}</button>` : ''}<button type="button" class="btn btn-gold" data-tag-lb="start-offline">${tr('Vào Trận 2vs2 Offline Ngay', 'Start 2v2 Offline Match')}</button></div>` : `
        ${showRoom ? '' : `<div class="tag-lobby-row"><button type="button" class="btn btn-gold" data-tag-lb="create-room"${dis}>${isCoop ? tr('Tạo phòng Co-op (2 Người vs 2 AI)', 'Create Co-op Room (2P vs 2 AI)') : tr('Tạo phòng PvP 4 Người (4 Người thật)', 'Create 4P PvP Room (4 Humans)')}</button></div>
        <form class="tag-lobby-row" id="tag-join-form"><input type="text" id="tag-join-code" class="deck-input" maxlength="160" autocomplete="off" spellcheck="false" placeholder="${tr(`Nhập mã ${codeLen} ký tự hoặc dán link mời (${prefix}7K4M9)`, `Enter ${codeLen}-char code or paste invite link (${prefix}7K4M9)`)}"><button type="submit" class="btn btn-bronze"${dis}>${tr('Vào phòng', 'Join Room')}</button></form>`}
        ${roomInfoHtml}`}
        ${errorMsg ? `<p class="tag-error-msg" role="alert">${escapeHtml(errorMsg)}</p>` : ''}
        ${statusMsg ? `<p class="tag-status-msg">${escapeHtml(statusMsg)}</p>` : ''}
      </div>
    </div>`;
  modalEl.classList.remove('hidden');

  const codeInp = modalEl.querySelector('#tag-join-code');
  codeInp?.addEventListener('input', () => {
    const v = String(codeInp.value || ''), m = v.match(/[?&](?:room|r)=([a-zA-Z0-9]+)/i);
    const c = (m ? m[1] : v).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, codeLen);
    if (codeInp.value !== c) codeInp.value = c;
  });
  modalEl.querySelector('#tag-deck-pick')?.addEventListener('change', (e) => h.onSelectDeck?.(e.target.value));
  modalEl.querySelector('#tag-diff')?.addEventListener('change', (e) => h.onSelectDiff?.(e.target.value));
  modalEl.querySelector('#tag-first')?.addEventListener('change', (e) => h.onSelectStarter?.(Number(e.target.value)));
  modalEl.querySelector('#tag-join-form')?.addEventListener('submit', (e) => { e.preventDefault(); h.onJoinRoom(codeInp?.value || ''); });
  modalEl.querySelector('.tag-lobby-modal')?.addEventListener('click', (e) => {
    const tabBtn = e.target?.closest?.('[data-tag-tab]');
    if (tabBtn) { h.onTab(tabBtn.dataset.tagTab); return; }
    const lb = e.target?.closest?.('[data-tag-lb]')?.dataset?.tagLb;
    if (!lb) return;
    if (lb === 'close') modalEl.classList.add('hidden');
    else if (lb === 'open-deck') h.onOpenDeck?.();
    else if (lb === 'resume-offline') h.onResumeOffline?.();
    else if (lb === 'start-offline') h.onStartOffline(modalEl.querySelector('#tag-diff')?.value || selectedDiff, Number(modalEl.querySelector('#tag-first')?.value ?? selectedStarter));
    else if (lb === 'create-room') h.onCreateRoom(modalEl.querySelector('#tag-diff')?.value || selectedDiff, Number(modalEl.querySelector('#tag-first')?.value ?? selectedStarter));
    else if (lb === 'copy-code') h.onCopyCode();
    else if (lb === 'copy') h.onCopyLink();
    else if (lb === 'toggle-ready') h.onToggleReady?.();
    else if (lb === 'leave-room') h.onLeaveRoom?.();
    else if (lb === 'launch-room') h.onLaunchRoom();
  });
}

export function createTagLobbyFlow({ modalEl, getProfile, getPlayerName, getAuthUser, onOpenAuth, onOpenDeckBuilder, onResumeOffline, onStartOffline, onBindOnline, onCloseOnline, onLaunchRoom, onToggleReady, onSyncDeck }) {
  let activeRoom = null, activeSeats = {}, lobbyTab = 'offline', lobbyBusy = false, selectedDiff = 'medium', selectedStarter = 0, selectedDeck = 'custom', activeTransport = null;

  function openLobby(tab = lobbyTab, statusMsg = '', errorMsg = '') {
    lobbyTab = tab;
    renderTagLobbyModal(modalEl, { tab, activeRoom, activeSeats, lobbyBusy, codeLen: TAG_ROOM_CODE_LENGTH, prefix: TAG_ROOM_PREFIX, selectedDiff, selectedStarter, selectedDeck, hasSavedTag: Boolean(loadActiveTagDuel()), statusMsg, errorMsg }, {
      onTab: (next) => openLobby(next),
      onSelectDeck: async (d) => { selectedDeck = d; if (activeRoom && onSyncDeck) { try { await onSyncDeck(resolveTagPlayerDeck(selectedDeck, getProfile?.())); } catch { /* ignore */ } } },
      onSelectDiff: (d) => { selectedDiff = d; },
      onSelectStarter: (s) => { selectedStarter = s; },
      onOpenDeck: () => { modalEl?.classList.add('hidden'); onOpenDeckBuilder?.(); },
      onResumeOffline: () => onResumeOffline?.(),
      onStartOffline: (d, s) => { selectedDiff = d; selectedStarter = s; onStartOffline({ difficulty: d, startingPlayer: s, deck: resolveTagPlayerDeck(selectedDeck, getProfile?.()) }); },
      onCreateRoom: (d, s) => runCreateOnline(tab, d, s), onJoinRoom: (raw) => runJoinOnline(raw, null, false), onLeaveRoom: handleLeaveRoom,
      onToggleReady: async () => {
        if (!activeRoom) return;
        const curReady = activeSeats[activeRoom.seat]?.ready !== false;
        lobbyBusy = true; openLobby(tab);
        try {
          await onToggleReady?.(!curReady, resolveTagPlayerDeck(selectedDeck, getProfile?.()));
          lobbyBusy = false;
          openLobby(tab, !curReady ? tr('Bạn đã bấm Sẵn sàng!', 'You are now Ready!') : tr('Đã hủy trạng thái Sẵn sàng.', 'Cancelled Ready status.'));
        } catch (err) { lobbyBusy = false; openLobby(tab, '', formatFirebaseError(err)); }
      },
      onCopyCode: () => { if (activeRoom?.roomId) navigator.clipboard?.writeText?.(activeRoom.roomId).catch(() => {}); openLobby(tab, tr('Đã sao chép mã phòng 2vs2!', 'Copied 2v2 room code!')); },
      onCopyLink: () => { if (activeRoom?.inviteUrl) navigator.clipboard?.writeText?.(activeRoom.inviteUrl).catch(() => {}); openLobby(tab, tr('Đã sao chép link mời phòng 2vs2!', 'Copied 2v2 invite link!')); },
      onLaunchRoom: async () => {
        try { await onLaunchRoom?.({ aiDifficulty: selectedDiff, startingPlayer: Number(selectedStarter) || 0 }); }
        catch (err) { openLobby(tab, '', formatFirebaseError(err)); }
      }
    });
  }

  async function runCreateOnline(tab, difficulty, startingPlayer) {
    const u = getAuthUser?.();
    if (!u || u.isAnonymous) { onOpenAuth?.((signed) => { if (signed && !signed.isAnonymous) runCreateOnline(tab, difficulty, startingPlayer); }); return; }
    selectedDiff = difficulty; selectedStarter = startingPlayer; activeRoom = null; activeSeats = {}; onCloseOnline?.();
    lobbyBusy = true; openLobby(tab, tr('Đang ghi phòng 2vs2 lên Firebase...', 'Writing 2v2 room to Firebase...'));
    try {
      const transport = await createFirebaseTransport(undefined, (m) => openLobby(tab, m)); activeTransport = transport;
      const subMode = tab === 'coop' ? 'tag_coop' : 'tag_pvp';
      const created = await createTagRoom(transport, { subMode, hostUid: transport.getUid(), hostName: getPlayerName?.() || '1A', hostDeck: resolveTagPlayerDeck(selectedDeck, getProfile?.()), aiDifficulty: difficulty, startingPlayer });
      activeRoom = { ...created, role: 'host', subMode, difficulty, startingPlayer };
      saveTagResumeSession({ roomId: created.roomId, seat: 0, resumeToken: created.resumeToken });
      onBindOnline(transport, activeRoom); lobbyBusy = false;
      openLobby(tab, tr(`Đã tạo phòng ${created.roomId} trên máy chủ! Chia sẻ mã hoặc link mời.`, `Room ${created.roomId} created on server! Share the code or invite link.`));
    } catch (err) { lobbyBusy = false; activeRoom = null; activeSeats = {}; openLobby(tab, '', formatFirebaseError(err)); }
  }

  async function runJoinOnline(rawCode, resumeToken = null, fromUrl = false) {
    const code = normalizeTagRoomCode(rawCode);
    if (!isValidTagRoomCode(code)) { openLobby(lobbyTab === 'offline' ? 'pvp4' : lobbyTab, '', tr(`Mã phòng 2vs2 phải gồm ${TAG_ROOM_CODE_LENGTH} ký tự dạng ${TAG_ROOM_PREFIX}xxxxx.`, `2v2 room code must be ${TAG_ROOM_CODE_LENGTH} chars (${TAG_ROOM_PREFIX}xxxxx).`)); return; }
    lobbyBusy = true; openLobby(lobbyTab === 'offline' ? 'pvp4' : lobbyTab, tr(`Đang tìm và vào phòng ${code}...`, `Joining room ${code}...`));
    try {
      const transport = await createFirebaseTransport(undefined, (m) => openLobby(lobbyTab, m)); activeTransport = transport;
      const saved = loadTagResumeSession(), tok = resumeToken || (saved?.roomId === code ? saved.resumeToken : null);
      const joined = await joinTagRoom(transport, { roomId: code, uid: transport.getUid(), playerName: getPlayerName?.() || tr('Khách', 'Guest'), playerDeck: resolveTagPlayerDeck(selectedDeck, getProfile?.()), resumeToken: tok });
      try { sessionStorage.removeItem(PENDING_TAG_KEY); } catch { /* ignore */ }
      lobbyTab = joined.meta?.subMode === 'tag_coop' ? 'coop' : 'pvp4';
      activeRoom = { roomId: code, seat: joined.seat, role: joined.role, inviteUrl: buildTagInviteUrl(code), subMode: joined.meta?.subMode, difficulty: joined.meta?.aiDifficulty || 'medium' };
      saveTagResumeSession({ roomId: code, seat: joined.seat, resumeToken: joined.resumeToken });
      await onBindOnline(transport, activeRoom, joined.role === 'host' && joined.meta?.status === 'playing');
      lobbyBusy = false;
      openLobby(lobbyTab, tr(`Đã vào phòng ${code} ở ghế ${TAG_SEAT_LABELS[joined.seat]}! Chờ chủ phòng bắt đầu.`, `Joined room ${code} at seat ${TAG_SEAT_LABELS[joined.seat]}! Waiting for host.`));
    } catch (err) {
      lobbyBusy = false; const msg = formatFirebaseError(err);
      if (fromUrl && /anonymous|đăng nhập|sign in|auth/i.test(msg)) { try { sessionStorage.setItem(PENDING_TAG_KEY, JSON.stringify({ roomId: code, resumeToken })); } catch { /* ignore */ } onOpenAuth?.(() => retryPendingInvite()); }
      openLobby(lobbyTab === 'offline' ? 'pvp4' : lobbyTab, '', msg);
    }
  }

  async function handleLeaveRoom() {
    if (activeRoom && activeTransport) await leaveTagRoom(activeTransport, activeRoom.roomId, activeRoom.seat, activeRoom.role === 'host');
    onCloseOnline?.(); clearTagResumeSession(); activeRoom = null; activeSeats = {};
    openLobby(lobbyTab, tr('Đã rời phòng 2vs2.', 'Left 2v2 room.'));
  }

  function retryPendingInvite() { try { const { roomId, resumeToken } = JSON.parse(sessionStorage.getItem(PENDING_TAG_KEY) || 'null') || {}; if (roomId) { runJoinOnline(roomId, resumeToken, false); return true; } } catch { /* ignore */ } return false; }

  return {
    openLobby, retryPendingInvite,
    getActiveRoom: () => activeRoom,
    getTab: () => lobbyTab,
    getSelectedDeck: () => resolveTagPlayerDeck(selectedDeck, getProfile?.()),
    getRoomOpts: () => ({ aiDifficulty: selectedDiff, startingPlayer: Number(selectedStarter) || 0 }),
    setMatchRound: (r) => { if (activeRoom) activeRoom = { ...activeRoom, matchRound: Number(r) || 1 }; },
    clearRoom: () => { activeRoom = null; activeSeats = {}; },
    setSeats: (s, isPlaying) => { activeSeats = s || {}; if (!isPlaying && !modalEl?.classList.contains('hidden')) openLobby(lobbyTab); },
    notifyHostCancelled: () => { onCloseOnline?.(); clearTagResumeSession(); activeRoom = null; activeSeats = {}; openLobby(lobbyTab, '', tr('Chủ phòng đã đóng phòng 2vs2 này.', 'Host closed this 2v2 room.')); },
    tryAutoJoinFromUrl() {
      const parsed = parseTagUrlParams(); if (!parsed || !isFirebaseConfigured()) return false;
      if (!parsed.valid) { openLobby('pvp4', '', tr(`Link mời chứa mã phòng không hợp lệ: "${parsed.roomId}".`, `Invalid room code in invite link: "${parsed.roomId}".`)); return true; }
      runJoinOnline(parsed.roomId, parsed.resumeToken, true); return true;
    }
  };
}
