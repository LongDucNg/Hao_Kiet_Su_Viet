// Giao diện Oẳn tù tì 30 giây (Rock-Paper-Scissors) chọn lượt đi trước cho Đấu Online

import { tr } from '../i18n.js';
import { escapeHtml } from './cardview.js';

const CHOICES = [
  { id: 'rock', icon: '✊', vi: 'Búa', en: 'Rock' },
  { id: 'paper', icon: '✋', vi: 'Bao', en: 'Paper' },
  { id: 'scissors', icon: '✌️', vi: 'Kéo', en: 'Scissors' }
];

function choiceLabel(id) {
  const c = CHOICES.find((x) => x.id === id);
  return c ? `${c.icon} ${tr(c.vi, c.en)}` : '—';
}

export function renderRpsModal(modalEl, ctx, handlers = {}) {
  if (!modalEl || !ctx) return;
  const { rps, mySeat, myChoice, starterPicked, secondsLeft, roomCode } = ctx;
  const round = rps?.round || 1;
  const hasWinner = rps?.winner === 0 || rps?.winner === 1;
  const iWon = hasWinner && rps.winner === mySeat;
  const secs = Math.max(0, Math.ceil(secondsLeft ?? 30));

  let bodyHtml = '';
  if (!hasWinner) {
    const tieNote = rps?.lastTieChoice
      ? `<div class="match-result-banner draw">${tr(`Hòa (${choiceLabel(rps.lastTieChoice)})! Chọn lại vòng ${round}.`, `Tie (${choiceLabel(rps.lastTieChoice)})! Pick again for Round ${round}.`)}</div>`
      : '';
    const btns = CHOICES.map((c) => {
      const picked = myChoice === c.id;
      return `<button type="button" class="btn ${picked ? 'btn-gold' : 'btn-bronze'} rps-choice-btn" data-rps="${c.id}"${myChoice ? ' disabled' : ''}>
        <span class="rps-icon">${c.icon}</span><span>${escapeHtml(tr(c.vi, c.en))}</span>
      </button>`;
    }).join('');
    bodyHtml = `
      ${tieNote}
      <p class="muted small">${myChoice
        ? tr(`Bạn đã chọn ${choiceLabel(myChoice)}. Đang chờ đối thủ...`, `You picked ${choiceLabel(myChoice)}. Waiting for opponent...`)
        : tr('Chọn Búa, Bao hoặc Kéo để giành quyền đi trước (tự chọn ngẫu nhiên nếu hết 30 giây).', 'Pick Rock, Paper, or Scissors to win turn choice (auto-picks at 0s).')}</p>
      <div class="rps-grid">${btns}</div>`;
  } else {
    const summary = tr(
      `Chủ phòng: ${choiceLabel(rps.p1Choice)} · Khách: ${choiceLabel(rps.p2Choice)}`,
      `Host: ${choiceLabel(rps.p1Choice)} · Guest: ${choiceLabel(rps.p2Choice)}`
    );
    bodyHtml = `
      <div class="match-result-banner ${iWon ? 'win' : 'lose'}">
        ${starterPicked
          ? tr('Đang xào bài và bắt đầu trận đấu...', 'Shuffling decks & starting duel...')
          : iWon
            ? tr('Bạn thắng Oẳn tù tì! Hãy chọn đi trước hoặc đi sau.', 'You won RPS! Choose to go first or second.')
            : tr('Đối thủ thắng Oẳn tù tì! Đang chờ đối thủ chọn lượt...', 'Opponent won RPS! Waiting for their turn choice...')}
      </div>
      <p class="muted small">${escapeHtml(summary)}</p>
      ${iWon && !starterPicked ? `<div class="match-actions">
        <button type="button" class="btn btn-gold" data-rps-start="0">${tr('Chọn đi trước', 'Go First')}</button>
        <button type="button" class="btn btn-vermilion" data-rps-start="1">${tr('Chọn đi sau', 'Go Second')}</button>
      </div>` : ''}`;
  }

  modalEl.classList.remove('hidden');
  modalEl.onclick = null;
  modalEl.innerHTML = `
    <div class="modal-box imperial-panel rps-modal-box" role="dialog" aria-modal="true" aria-label="${tr('Oẳn tù tì chọn lượt', 'Rock-Paper-Scissors')}">
      <div class="modal-head">
        <h2>${tr(`Oẳn Tù Tì · Phòng ${roomCode}`, `Rock-Paper-Scissors · Room ${roomCode}`)}</h2>
        <span class="pill ${secs <= 8 ? 'low' : ''}" id="rps-countdown">⏱ ${secs}s</span>
      </div>
      ${bodyHtml}
      <div class="modal-foot">
        <button type="button" class="btn btn-bronze" data-rps-leave="1">${tr('Rời phòng', 'Leave Room')}</button>
      </div>
    </div>`;

  modalEl.querySelectorAll('[data-rps]').forEach((b) => b.addEventListener('click', () => handlers.onPick?.(b.dataset.rps)));
  modalEl.querySelector('[data-rps-start="0"]')?.addEventListener('click', () => handlers.onChooseStarter?.(mySeat));
  modalEl.querySelector('[data-rps-start="1"]')?.addEventListener('click', () => handlers.onChooseStarter?.(1 - mySeat));
  modalEl.querySelector('[data-rps-leave]')?.addEventListener('click', () => handlers.onLeave?.());
}

export function createRpsModalDriver({ modalEl, onPick, onChooseStarter, onTimeout, onLeave }) {
  let timer = null, latest = null, myChoice = null, lastRound = 0, starterPicked = false, open = false, lastSig = '';
  const stop = () => { open = false; lastSig = ''; if (timer !== null) { clearInterval(timer); timer = null; } };
  const calcSecs = () => Math.max(0, ((latest?.rps?.deadlineAt || Date.now()) - Date.now()) / 1000);
  const tickCountdown = () => {
    if (!latest || !open) return;
    const secs = Math.ceil(calcSecs());
    const pill = modalEl?.querySelector?.('#rps-countdown');
    if (pill) { pill.textContent = `⏱ ${secs}s`; pill.classList.toggle('low', secs <= 8); }
    if (secs <= 0 && latest.rps?.winner == null) { stop(); onTimeout?.(); }
  };
  const paint = () => {
    if (!latest) return;
    open = true;
    const r = latest.rps || {};
    const sig = `${r.round}|${r.winner ?? ''}|${r.lastTieChoice || ''}|${myChoice || ''}|${starterPicked ? 1 : 0}`;
    if (sig === lastSig) { tickCountdown(); return; }
    lastSig = sig;
    renderRpsModal(modalEl, { ...latest, myChoice, starterPicked, secondsLeft: calcSecs() }, {
      onPick: (c) => { myChoice = c; paint(); onPick?.(c, latest.rps?.round || 1); },
      onChooseStarter: (starter) => { starterPicked = true; if (timer !== null) { clearInterval(timer); timer = null; } paint(); onChooseStarter?.(starter); },
      onLeave: () => { stop(); onLeave?.(); }
    });
  };
  return {
    isOpen: () => open,
    update(rps, mySeat, roomCode) {
      if (!rps) return;
      if (rps.round !== lastRound) { lastRound = rps.round; myChoice = null; starterPicked = false; }
      latest = { rps, mySeat, roomCode };
      paint();
      if (timer === null && rps.winner == null) timer = setInterval(tickCountdown, 500);
      if (rps.winner != null && timer !== null) { clearInterval(timer); timer = null; }
    },
    stop
  };
}
