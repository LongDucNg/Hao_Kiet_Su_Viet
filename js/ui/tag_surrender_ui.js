// Giao diện biểu quyết Đầu hàng 2vs2: đề nghị 1/2, Pop-up bỏ phiếu giữa màn hình cho đồng đội & thông báo khi bị từ chối

import { TAG_SEAT_LABELS, partnerOf, teamOf } from '../engine/tag_state.js';
import { getTeamSurrenderVote, needsTeammateSurrenderVote } from '../engine/tag_surrender.js';
import { tr } from '../i18n.js';
import { escapeHtml } from './cardview.js';

function seatDisplay(viewState, seat) {
  const pl = viewState?.players?.[seat];
  const tag = TAG_SEAT_LABELS[seat] || '';
  return pl?.name ? `${tag} · ${pl.name}` : tag;
}

function showVoteModal(modalEl, { kicker, title, bodyHtml, buttons }) {
  if (!modalEl) return false;
  const close = () => { modalEl.classList.add('hidden'); modalEl.innerHTML = ''; };
  modalEl.innerHTML = '';
  const box = document.createElement('div');
  box.className = 'effect-popup-frame tag-surr-modal';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', title);
  const btnHtml = buttons.map((b, i) => `<button type="button" class="${b.cls}" data-tsur="${i}">${escapeHtml(b.label)}</button>`).join('');
  box.innerHTML = `<div class="effect-popup-inner">
    <span class="dup-equip-kicker">${escapeHtml(kicker)}</span>
    <h3 class="prompt-title dup-equip-title">${escapeHtml(title)}</h3>
    <p class="pop-headline dup-equip-msg">${bodyHtml}</p>
    <div class="${buttons.length === 1 ? 'pop-back-row' : 'pop-yesno-row'}">${btnHtml}</div>
  </div>`;
  buttons.forEach((b, i) => {
    box.querySelector(`[data-tsur="${i}"]`)?.addEventListener('click', () => { close(); b.onClick?.(); });
  });
  modalEl.onclick = (e) => { if (e.target === modalEl) close(); };
  modalEl.appendChild(box);
  modalEl.classList.remove('hidden');
  return true;
}

export function openTagSurrenderFlow(modalEl, viewState, viewerSeat, onSendAction) {
  if (!modalEl || !viewState || viewState.winner !== null || viewState.players?.[viewerSeat]?.eliminated) return false;
  const vote = getTeamSurrenderVote(viewState, viewerSeat);
  const mateSeat = partnerOf(viewerSeat);
  const mateLabel = escapeHtml(seatDisplay(viewState, mateSeat));

  if (vote) {
    if ((vote.voters || []).includes(viewerSeat)) {
      return showVoteModal(modalEl, {
        kicker: tr('BIỂU QUYẾT ĐẦU HÀNG 2VS2 · 1/2', '2V2 SURRENDER VOTE · 1/2'),
        title: tr('Đang Chờ Đồng Đội Đồng Ý', 'Waiting for Teammate Vote'),
        bodyHtml: tr(
          `Bạn đã bỏ phiếu đầu hàng (1/2). Cần đồng đội <span class="pop-hi">${mateLabel}</span> đồng ý (đủ 2/2 phiếu) thì mới được đầu hàng.`,
          `You voted to surrender (1/2). Waiting for <span class="pop-hi">${mateLabel}</span> to agree (2/2 votes required).`
        ),
        buttons: [
          { label: tr('Tiếp tục chờ', 'Keep Waiting'), cls: 'pop-brush-btn pop-yes' },
          { label: tr('Hủy đề nghị', 'Cancel Proposal'), cls: 'pop-brush-btn pop-no', onClick: () => onSendAction?.({ type: 'CANCEL_SURRENDER_VOTE', player: viewerSeat }) }
        ]
      });
    }
    const propLabel = escapeHtml(seatDisplay(viewState, vote.proposer));
    return showVoteModal(modalEl, {
      kicker: tr('BIỂU QUYẾT ĐẦU HÀNG 2VS2 · 1/2', '2V2 SURRENDER VOTE · 1/2'),
      title: tr('Đồng Đội Đề Nghị Đầu Hàng!', 'Teammate Proposed Surrender!'),
      bodyHtml: tr(
        `Đồng đội <span class="pop-hi">${propLabel}</span> muốn đầu hàng ván 2vs2 này.<br>Cả 2 người chơi cùng phe phải đồng ý (2/2 phiếu) thì mới được đầu hàng.`,
        `Your teammate <span class="pop-hi">${propLabel}</span> wants to surrender.<br>Both teammates must agree (2/2 votes) to surrender.`
      ),
      buttons: [
        { label: tr('Đồng ý đầu hàng (2/2)', 'Agree to Surrender (2/2)'), cls: 'pop-brush-btn pop-yes', onClick: () => onSendAction?.({ type: 'VOTE_SURRENDER', player: viewerSeat, accept: true }) },
        { label: tr('Từ chối — Đấu tiếp', 'Decline — Keep Playing'), cls: 'pop-brush-btn pop-no', onClick: () => onSendAction?.({ type: 'VOTE_SURRENDER', player: viewerSeat, accept: false }) }
      ]
    });
  }

  if (needsTeammateSurrenderVote(viewState, viewerSeat)) {
    return showVoteModal(modalEl, {
      kicker: tr('ĐẦU HÀNG 2VS2 · CẦN 2/2 PHIẾU', '2V2 SURRENDER · 2/2 VOTES REQUIRED'),
      title: tr('Gửi Yêu Cầu Đầu Hàng?', 'Propose Team Surrender?'),
      bodyHtml: tr(
        `Trong chế độ 2vs2, cần <span class="pop-hi">cả bạn và đồng đội ${mateLabel} cùng đồng ý (2/2 phiếu)</span> thì mới được đầu hàng.<br>Gửi phiếu biểu quyết đầu hàng đến đồng đội?`,
        `In 2v2, <span class="pop-hi">both you and ${mateLabel} must agree (2/2 votes)</span> to surrender.<br>Send a surrender vote request to your teammate?`
      ),
      buttons: [
        { label: tr('Gửi phiếu đầu hàng (1/2)', 'Propose Surrender (1/2)'), cls: 'pop-brush-btn pop-yes', onClick: () => onSendAction?.({ type: 'PROPOSE_SURRENDER', player: viewerSeat }) },
        { label: tr('Tiếp tục đấu', 'Keep Playing'), cls: 'pop-brush-btn pop-no' }
      ]
    });
  }

  return showVoteModal(modalEl, {
    kicker: tr('XÁC NHẬN ĐẦU HÀNG', 'CONFIRM SURRENDER'),
    title: tr('Xác Nhận Đầu Hàng?', 'Confirm Surrender?'),
    bodyHtml: tr('Bạn có chắc muốn đầu hàng ván 2vs2 này không?', 'Are you sure you want to surrender this 2v2 duel?'),
    buttons: [
      { label: tr('Đầu hàng ngay', 'Surrender Now'), cls: 'pop-brush-btn pop-yes', onClick: () => onSendAction?.({ type: 'SURRENDER', player: viewerSeat }) },
      { label: tr('Tiếp tục đấu', 'Keep Playing'), cls: 'pop-brush-btn pop-no' }
    ]
  });
}

export function renderTagSurrenderDock(dockEl, viewState, viewerSeat, onSendAction) {
  if (!dockEl) return false;
  dockEl.innerHTML = '';
  const vote = viewState && viewState.winner === null && !viewState.players?.[viewerSeat]?.eliminated
    ? getTeamSurrenderVote(viewState, viewerSeat)
    : null;
  if (!vote) {
    dockEl.className = 'tag-surrender-dock hidden';
    return false;
  }

  const alreadyVoted = (vote.voters || []).includes(viewerSeat);
  if (alreadyVoted) {
    const mateLabel = escapeHtml(seatDisplay(viewState, partnerOf(viewerSeat)));
    dockEl.className = 'tag-surrender-dock is-waiting-pill';
    dockEl.innerHTML = `<div class="tag-surr-pill imperial-panel" role="status">
      <span class="tag-surr-pill-txt">${tr(`⏳ Phiếu đầu hàng (1/2) — chờ ${mateLabel} đồng ý...`, `⏳ Surrender vote (1/2) — waiting for ${mateLabel}...`)}</span>
      <button type="button" class="btn btn-bronze tag-surr-cancel-btn">${tr('Hủy', 'Cancel')}</button>
    </div>`;
    dockEl.querySelector('.tag-surr-cancel-btn')?.addEventListener('click', () => onSendAction?.({ type: 'CANCEL_SURRENDER_VOTE', player: viewerSeat }));
    return true;
  }

  const propLabel = escapeHtml(seatDisplay(viewState, vote.proposer));
  dockEl.className = 'tag-surrender-dock prompt-panel prompt-mode-center is-vote-modal';
  dockEl.innerHTML = `<div class="effect-popup-frame tag-surr-modal" role="dialog" aria-modal="true" aria-label="${tr('Biểu quyết đầu hàng 2vs2', '2v2 Surrender Vote')}">
    <div class="effect-popup-inner">
      <span class="dup-equip-kicker">${tr('BIỂU QUYẾT ĐẦU HÀNG 2VS2 · 1/2 PHIẾU', '2V2 SURRENDER VOTE · 1/2 VOTES')}</span>
      <h3 class="prompt-title dup-equip-title">${tr('Đồng Đội Đề Nghị Đầu Hàng!', 'Teammate Proposed Surrender!')}</h3>
      <p class="pop-headline dup-equip-msg">${tr(
        `<span class="pop-hi">${propLabel}</span> muốn đầu hàng trận 2vs2 này.<br>Cả 2 người chơi cùng phe đồng ý (2/2) mới được đầu hàng — bạn quyết định thế nào?`,
        `<span class="pop-hi">${propLabel}</span> proposed to surrender this 2v2 duel.<br>Both teammates must agree (2/2) to surrender — your vote?`
      )}</p>
      <div class="pop-yesno-row">
        <button type="button" class="pop-brush-btn pop-yes" data-svote="yes">${tr('Đồng ý đầu hàng (2/2)', 'Agree (2/2)')}</button>
        <button type="button" class="pop-brush-btn pop-no" data-svote="no">${tr('Từ chối — Đấu tiếp', 'Decline — Fight On')}</button>
      </div>
    </div>
  </div>`;
  dockEl.querySelector('[data-svote="yes"]')?.addEventListener('click', () => onSendAction?.({ type: 'VOTE_SURRENDER', player: viewerSeat, accept: true }));
  dockEl.querySelector('[data-svote="no"]')?.addEventListener('click', () => onSendAction?.({ type: 'VOTE_SURRENDER', player: viewerSeat, accept: false }));
  return true;
}

export function notifyTagSurrenderEvents(modalEl, recentEvents, viewState, viewerSeat) {
  if (!modalEl || !Array.isArray(recentEvents) || recentEvents.length === 0) return false;
  const myT = teamOf(viewerSeat);
  const rej = recentEvents.find((ev) => ev?.type === 'SURRENDER_VOTE_REJECTED' && ev.team === myT && ev.proposer === viewerSeat);
  if (!rej) return false;
  const mateLabel = escapeHtml(seatDisplay(viewState, rej.rejectedBy));
  return showVoteModal(modalEl, {
    kicker: tr('BIỂU QUYẾT ĐẦU HÀNG 2VS2', '2V2 SURRENDER VOTE'),
    title: tr('Không Được Phép Đầu Hàng!', 'Surrender Not Allowed!'),
    bodyHtml: tr(
      `Đồng đội <span class="pop-hi">${mateLabel}</span> đã từ chối đầu hàng (không đủ 2/2 phiếu).<br>Trận đấu vẫn tiếp tục!`,
      `Your teammate <span class="pop-hi">${mateLabel}</span> declined to surrender (2/2 votes not reached).<br>The duel continues!`
    ),
    buttons: [{ label: tr('Tiếp tục chiến đấu', 'Keep Fighting'), cls: 'pop-brush-btn pop-yes dup-equip-ok' }]
  });
}
