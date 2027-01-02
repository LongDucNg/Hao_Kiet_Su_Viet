// Popup 2 bước dùng chung (1vs1 & 2vs2): Bước 1 chọn Mộ bài → Bước 2 xem & chọn lá trong Mộ đó để thực thi ngay (Hồi Sinh Hào Kiệt...)

import { getCardDef } from '../data/cards.js';
import { getCardDisplay, getCardName, getCardTypeLabelL, tr } from '../i18n.js';
import { TAG_SEAT_LABELS, partnerOf, teamOf, teamSeats } from '../engine/tag_state.js';
import { attachCardArt, escapeHtml, getCardFrameClass, renderMiniCardHtml } from './cardview.js';
import { createStarOrbsHtml, formatCardTribeBracket } from './card_frame.js';
import { renderZoneModal } from './menu.js';

export function collectTeamGraveCards(viewState, teamIdx) {
  const out = [];
  for (const seat of teamSeats(teamIdx)) {
    const grave = viewState?.players?.[seat]?.grave || [];
    for (let i = 0; i < grave.length; i++) {
      const c = grave[i];
      if (!c) continue;
      out.push({ ...c, _seat: seat, _seatTag: TAG_SEAT_LABELS[seat] || '', _order: Number.isFinite(c.graveSeq) ? c.graveSeq : (i + 1) * 4 + seat });
    }
  }
  return out.sort((a, b) => b._order - a._order);
}

export function buildTagGraveTabs(viewState, viewerSeat = 0) {
  const myT = teamOf(viewerSeat), oppT = 1 - myT, mateSeat = partnerOf(viewerSeat);
  const oppSeats = teamSeats(oppT);
  const seatCards = (s) => (viewState?.players?.[s]?.grave || []).slice().reverse().map((c) => ({ ...c, _seat: s, _seatTag: TAG_SEAT_LABELS[s] || '' }));
  const allyAll = collectTeamGraveCards(viewState, myT), oppAll = collectTeamGraveCards(viewState, oppT);
  return [
    { id: 'ally', label: tr('Mộ Phe ta', 'Ally GY'), count: allyAll.length, tone: 'ally', cards: allyAll },
    { id: `s:${viewerSeat}`, label: TAG_SEAT_LABELS[viewerSeat], count: (viewState?.players?.[viewerSeat]?.grave || []).length, tone: 'ally', cards: seatCards(viewerSeat) },
    { id: `s:${mateSeat}`, label: TAG_SEAT_LABELS[mateSeat], count: (viewState?.players?.[mateSeat]?.grave || []).length, tone: 'ally', cards: seatCards(mateSeat) },
    { id: 'opp', label: tr('Mộ Đối thủ', 'Opp GY'), count: oppAll.length, tone: 'opp', cards: oppAll },
    { id: `s:${oppSeats[0]}`, label: TAG_SEAT_LABELS[oppSeats[0]], count: (viewState?.players?.[oppSeats[0]]?.grave || []).length, tone: 'opp', cards: seatCards(oppSeats[0]) },
    { id: `s:${oppSeats[1]}`, label: TAG_SEAT_LABELS[oppSeats[1]], count: (viewState?.players?.[oppSeats[1]]?.grave || []).length, tone: 'opp', cards: seatCards(oppSeats[1]) }
  ];
}

export function buildSoloGraveTabs(viewState, viewer = 0) {
  const selfG = (viewState?.players?.[viewer]?.grave || []).slice().reverse();
  const oppG = (viewState?.players?.[1 - viewer]?.grave || []).slice().reverse();
  return [
    { id: 'grave', label: tr('Mộ của bạn', 'Your GY'), count: selfG.length, tone: 'ally', cards: selfG },
    { id: 'oppGrave', label: tr('Mộ đối thủ', 'Opponent GY'), count: oppG.length, tone: 'opp', cards: oppG }
  ];
}

export function openGraveInspectorModal(modalEl, { viewState, viewer = 0, is2v2 = false, initialTab = null, activeCardUid = null, onInspect = null, onTabChange = null, onClose = null } = {}) {
  if (!modalEl || !viewState) return false;
  const tabs = is2v2 ? buildTagGraveTabs(viewState, viewer) : buildSoloGraveTabs(viewState, viewer);
  const activeTabId = (initialTab && tabs.some((t) => t.id === initialTab)) ? initialTab : tabs[0]?.id;
  const allCards = tabs.flatMap((t) => t.cards || []);
  renderZoneModal(modalEl, tr('Mộ bài', 'Graveyard'), [], {
    tabs, activeTabId, activeCardUid, onTabChange, onClose,
    onInspect: (uid) => { const c = allCards.find((x) => x.uid === uid); onInspect?.(uid, c && !c.hidden ? c.id : null); }
  });
  return true;
}

export function collectGraveTargetGroups(viewState, legalActions, viewer = 0, { is2v2 = false } = {}) {
  const targetActs = (legalActions || []).filter((a) => a.type === 'SELECT_TARGET');
  const actByUid = new Map(targetActs.map((a) => [a.targetUid, a]));
  const totalSeats = is2v2 ? 4 : 2;
  const order = is2v2
    ? [viewer, (viewer + 2) % 4, (viewer + 1) % 4, (viewer + 3) % 4]
    : [viewer, 1 - viewer];

  const groups = [];
  let totalTargets = 0;
  for (const seat of order) {
    if (seat < 0 || seat >= totalSeats) continue;
    const pl = viewState?.players?.[seat];
    if (!pl) continue;
    const grave = pl.grave || [];
    const targets = [];
    for (let i = grave.length - 1; i >= 0; i--) {
      const c = grave[i], act = actByUid.get(c.uid);
      if (act && !c.hidden) {
        const def = getCardDef(c.id);
        if (def) targets.push({ card: c, def, action: act });
      }
    }
    totalTargets += targets.length;
    const topCard = grave.length ? grave[grave.length - 1] : null;
    const topDef = topCard && !topCard.hidden ? getCardDef(topCard.id) : null;
    const isSelf = seat === viewer;
    const isAlly = is2v2 ? teamOf(seat) === teamOf(viewer) : isSelf;
    const seatLabel = is2v2 ? TAG_SEAT_LABELS[seat] : (isSelf ? tr('BẠN', 'YOU') : tr('ĐỊCH', 'OPP'));
    const name = is2v2 ? (pl.name || seatLabel) : (isSelf ? tr('Mộ của bạn', 'Your Graveyard') : tr('Mộ đối thủ', 'Opponent Graveyard'));
    groups.push({ seat, seatLabel, name, isSelf, isAlly, totalGraveCount: grave.length, topDef, targets });
  }
  const sourceCardId = viewState?.pending?.activation?.cardId || viewState?.pending?.cardId || null;
  return { totalTargets, sourceCardId, groups };
}

function buildPreviewHtml(def, groupLabel) {
  if (!def) return '';
  const v = getCardDisplay(def);
  const stars = createStarOrbsHtml(v, { compact: true });
  const stat = v.kind === 'monster'
    ? `${formatCardTribeBracket(v)} · ATK/${v.atk} DEF/${v.def}`
    : `${getCardTypeLabelL(v)} · ${formatCardTribeBracket(v)}`;
  return `<div class="zone-prev-card ${getCardFrameClass(def)}">${renderMiniCardHtml(def, { showStats: true, showMeta: false })}</div>
    <div class="zone-prev-info">
      <div class="zone-prev-head"><strong>${escapeHtml(v.name)}</strong>${stars}</div>
      <span class="zone-prev-meta">${escapeHtml(`${groupLabel} · ${stat}`)}</span>
      <p class="zone-prev-text">${escapeHtml(v.text || '')}</p>
    </div>`;
}

export function renderGraveTargetPicker(hostEl, {
  viewState, legalActions, viewer = 0, is2v2 = false, inline = false,
  initialSeat = null, onSelectCard = null, onAction = null, onMinimize = null
} = {}) {
  if (!hostEl) return false;
  const info = collectGraveTargetGroups(viewState, legalActions, viewer, { is2v2 });
  if (info.totalTargets === 0) return false;

  const cancelAct = (legalActions || []).find((a) => a.type === 'CANCEL_PENDING') || null;
  const srcDef = info.sourceCardId ? getCardDef(info.sourceCardId) : null;
  const srcName = srcDef ? getCardName(srcDef) : tr('Chọn mục tiêu Mộ bài', 'Graveyard Target');
  const validGroups = info.groups.filter((g) => g.targets.length > 0);
  let selectedSeat = (initialSeat !== null && validGroups.some((g) => g.seat === initialSeat)) ? initialSeat : null;
  let activeUid = null;

  const wrap = inline ? hostEl : (() => {
    hostEl.classList.remove('hidden');
    hostEl.innerHTML = `<div class="modal-box imperial-panel grave-picker-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(srcName)}"></div>`;
    hostEl.onclick = (e) => { if (e.target === hostEl && onMinimize) { hostEl.classList.add('hidden'); onMinimize(); } };
    return hostEl.firstElementChild;
  })();

  function draw() {
    if (selectedSeat === null) {
      const tiles = info.groups.map((g) => {
        const ok = g.targets.length > 0;
        const roleTxt = g.isSelf ? tr('Mộ của bạn', 'Your GY') : g.isAlly ? tr('Mộ đồng đội', 'Ally GY') : tr('Mộ đối thủ', 'Opponent GY');
        const badgeTxt = ok ? tr(`${g.targets.length} lá chọn được`, `${g.targets.length} valid`) : tr('Không có mục tiêu', 'No targets');
        return `<button type="button" class="gp-grave-card ${g.isAlly ? 'is-ally' : 'is-opp'}${ok ? ' has-targets' : ' is-empty'}" data-gp-seat="${g.seat}" ${ok ? '' : 'disabled'}>
          <div class="gp-grave-top"><span class="tag-seat-chip">${escapeHtml(g.seatLabel)}</span><strong class="gp-grave-name">${escapeHtml(g.name)}</strong><span class="gp-role-tag">${escapeHtml(roleTxt)}</span></div>
          <div class="gp-grave-meta"><span>${tr(`Tổng ${g.totalGraveCount} lá trong Mộ`, `${g.totalGraveCount} cards in GY`)}</span><span class="gp-valid-pill${ok ? '' : ' zero'}">${escapeHtml(badgeTxt)}</span></div>
        </button>`;
      }).join('');
      const footBtns = `${onMinimize ? `<button type="button" class="btn btn-bronze" data-gp-min="1">${tr('Thu gọn xem sân', 'View Field')}</button>` : ''}${cancelAct ? `<button type="button" class="btn btn-vermilion" data-gp-cancel="1">${tr('Hủy', 'Cancel')}</button>` : ''}`;
      wrap.innerHTML = `
        <div class="gp-head">
          <div><span class="gp-kicker">◆ ${escapeHtml(srcName)} ◆</span><h3 class="gp-title">${tr('Bước 1: Chọn Mộ bài muốn lấy mục tiêu', 'Step 1: Choose a Graveyard')}</h3></div>
          ${onMinimize ? `<button type="button" class="btn btn-bronze gp-close-x" data-gp-min="1" aria-label="${tr('Thu gọn', 'Minimize')}">×</button>` : ''}
        </div>
        <div class="gp-grave-grid">${tiles}</div>
        ${footBtns ? `<div class="gp-foot">${footBtns}</div>` : ''}`;
      wrap.querySelectorAll('[data-gp-seat]').forEach((b) => b.addEventListener('click', () => { selectedSeat = Number(b.dataset.gpSeat); activeUid = null; draw(); }));
      wrap.querySelectorAll('[data-gp-min]').forEach((b) => b.addEventListener('click', () => { if (!inline) hostEl.classList.add('hidden'); onMinimize?.(); }));
      wrap.querySelector('[data-gp-cancel]')?.addEventListener('click', () => { if (!inline) hostEl.classList.add('hidden'); onAction?.(cancelAct); });
      return;
    }

    const grp = info.groups.find((g) => g.seat === selectedSeat) || validGroups[0];
    if (!grp) { selectedSeat = null; draw(); return; }
    const grpLabel = is2v2 ? `${tr('Mộ', 'GY')} ${grp.seatLabel} · ${grp.name}` : grp.name;
    const tabsHtml = validGroups.map((g) => `<button type="button" class="gp-tab${g.seat === grp.seat ? ' active' : ''} ${g.isAlly ? 'is-ally' : 'is-opp'}" data-gp-tab="${g.seat}">${escapeHtml(g.seatLabel)} (${g.targets.length})</button>`).join('');
    const itemsHtml = grp.targets.map(({ card, def }) => `<div class="picker-item">
      <button type="button" class="picker-card-visual ${getCardFrameClass(def)}" data-gp-card="${escapeHtml(card.uid)}" data-card-id="${escapeHtml(def.id)}">${renderMiniCardHtml(def, { showStats: true, showMeta: true })}</button>
      <button type="button" class="btn btn-gold prompt-btn-sm" data-gp-pick="${escapeHtml(card.uid)}">${tr('Chọn lá này', 'Select')}</button>
    </div>`).join('');
    const footBtns = `<button type="button" class="btn btn-bronze" data-gp-back="1">← ${tr('Chọn Mộ khác', 'Other GY')}</button>${onMinimize ? `<button type="button" class="btn btn-bronze" data-gp-min="1">${tr('Xem sân', 'Field')}</button>` : ''}${cancelAct ? `<button type="button" class="btn btn-vermilion" data-gp-cancel="1">${tr('Hủy', 'Cancel')}</button>` : ''}`;

    wrap.innerHTML = `
      <div class="gp-head">
        <div><span class="gp-kicker">◆ ${escapeHtml(srcName)} ◆</span><h3 class="gp-title">${escapeHtml(tr(`Bước 2: Chọn lá bài trong ${grpLabel}`, `Step 2: Choose Card in ${grpLabel}`))}</h3></div>
        ${onMinimize ? `<button type="button" class="btn btn-bronze gp-close-x" data-gp-min="1" aria-label="${tr('Thu gọn', 'Minimize')}">×</button>` : ''}
      </div>
      <div class="gp-tabs">${tabsHtml}</div>
      <div class="picker-grid gp-card-grid">${itemsHtml}</div>
      <div class="zone-preview-bar gp-preview" id="gp-preview-bar"></div>
      <div class="gp-foot">${footBtns}</div>`;

    const prevBar = wrap.querySelector('#gp-preview-bar');
    const selectPreview = (uid) => {
      const hit = grp.targets.find((t) => t.card.uid === uid) || grp.targets[0];
      if (!hit) return;
      activeUid = hit.card.uid;
      wrap.querySelectorAll('.picker-card-visual.active').forEach((n) => n.classList.remove('active'));
      wrap.querySelector(`.picker-card-visual[data-gp-card="${hit.card.uid}"]`)?.classList.add('active');
      if (prevBar) {
        prevBar.innerHTML = `${buildPreviewHtml(hit.def, grpLabel)}<button type="button" class="btn btn-gold gp-exec-btn" data-gp-exec="${escapeHtml(hit.card.uid)}">${tr('Thực hiện ngay', 'Confirm')}</button>`;
        attachCardArt(prevBar.querySelector('.zone-prev-card .mini-card-art'), hit.def);
        prevBar.querySelector('[data-gp-exec]')?.addEventListener('click', () => { if (!inline) hostEl.classList.add('hidden'); onAction?.(hit.action); });
      }
      onSelectCard?.(hit.card.uid, hit.def.id);
    };

    wrap.querySelectorAll('.picker-card-visual[data-card-id]').forEach((b) => {
      const d = getCardDef(b.dataset.cardId); if (d) attachCardArt(b.querySelector('.mini-card-art'), d);
      b.addEventListener('mouseenter', () => selectPreview(b.dataset.gpCard));
      b.addEventListener('click', () => selectPreview(b.dataset.gpCard));
    });
    wrap.querySelectorAll('[data-gp-pick]').forEach((b) => b.addEventListener('click', () => {
      const hit = grp.targets.find((t) => t.card.uid === b.dataset.gpPick);
      if (hit) { if (!inline) hostEl.classList.add('hidden'); onAction?.(hit.action); }
    }));
    wrap.querySelectorAll('[data-gp-tab]').forEach((b) => b.addEventListener('click', () => { selectedSeat = Number(b.dataset.gpTab); activeUid = null; draw(); }));
    wrap.querySelector('[data-gp-back]')?.addEventListener('click', () => { selectedSeat = null; activeUid = null; draw(); });
    wrap.querySelectorAll('[data-gp-min]').forEach((b) => b.addEventListener('click', () => { if (!inline) hostEl.classList.add('hidden'); onMinimize?.(); }));
    wrap.querySelector('[data-gp-cancel]')?.addEventListener('click', () => { if (!inline) hostEl.classList.add('hidden'); onAction?.(cancelAct); });
    selectPreview(activeUid || grp.targets[0]?.card.uid);
  }

  draw();
  return true;
}

export function renderTagPositionModal(modalEl, pending, legalActions, { onAction } = {}) {
  if (!modalEl || !pending || pending.type !== 'SELECT_POSITION') return false;
  const posActs = (legalActions || []).filter((a) => a.type === 'SELECT_POSITION');
  if (!posActs.length) return false;
  const def = getCardDef(pending.cardId);
  const title = pending.mode === 'changePosition'
    ? tr(`Chọn thế chiến đấu cho ${getCardName(def)}`, `Choose Position for ${getCardName(def)}`)
    : tr(`Chọn thế Triệu hồi ${getCardName(def)}`, `Choose Summon Position for ${getCardName(def)}`);
  const meta = { ATK: [tr('Thế CÔNG (ngửa)', 'Attack (Face-up)'), 'btn btn-vermilion'], DEF: [tr('Thế THỦ (ngửa)', 'Defense (Face-up)'), 'btn btn-gold'], SET: [tr('Úp THỦ', 'Face-down DEF'), 'btn btn-bronze'] };
  const btns = posActs.map((a, i) => `<button type="button" class="${(meta[a.position] || ['', 'btn btn-gold'])[1]} gp-pos-btn" data-gp-pos="${i}">${escapeHtml((meta[a.position] || [a.position])[0])}</button>`).join('');
  modalEl.classList.remove('hidden');
  modalEl.onclick = null;
  modalEl.innerHTML = `<div class="modal-box imperial-panel pos-picker-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
    <div class="gp-head"><div><span class="gp-kicker">◆ ${tr('CHỌN THẾ TRIỆU HỒI', 'SUMMON POSITION')} ◆</span><h3 class="gp-title">${escapeHtml(title)}</h3></div></div>
    ${def ? `<div class="zone-preview-bar gp-preview">${buildPreviewHtml(def, tr('Triệu hồi Đặc biệt', 'Special Summon'))}</div>` : ''}
    <div class="gp-pos-row">${btns}</div>
  </div>`;
  if (def) attachCardArt(modalEl.querySelector('.zone-prev-card .mini-card-art'), def);
  modalEl.querySelectorAll('[data-gp-pos]').forEach((b) => b.addEventListener('click', () => {
    const act = posActs[Number(b.dataset.gpPos)];
    if (act) { modalEl.classList.add('hidden'); onAction?.(act); }
  }));
  return true;
}
