// Mục menu "Thử hiệu ứng Thần" (Divine Effects Preview) — dùng chung module divine_fx.js, không tạo trận hay sửa tiến trình

import { getCardDef } from '../data/cards.js';
import { getCardName, tr } from '../i18n.js';
import { attachCardArt, createDongSonEmblemSvg, escapeHtml, getCardFrameClass, renderCardDetail } from './cardview.js';
import { DIVINE_FX_IDS, playDivineSummonFx, stopActiveDivineFx } from './divine_fx.js';
import { playExodiaSummonFx, playExodiaVictoryFx, stopActiveExodiaFx } from './exodia_fx.js';
import { DICE_HOLD_MS, DICE_ROLL_MS, rollDice, stopActiveDiceUi } from './dice_roller.js';

// Hằng số cho phép ẩn mục "Thử hiệu ứng Thần" ở menu chính khi không cần
export const SHOW_FX_PREVIEW = true;

const previewState = {
  soundOn: true,
  reduceMotion: false,
  slowMo: false,
  lieuHanhVictory: true,
  playingId: null,
  playingAll: false,
  selectedInspectId: null
};

let sequenceToken = 0;

export function cleanupDivinePreview() {
  sequenceToken += 1;
  previewState.playingId = null;
  previewState.playingAll = false;
  stopActiveDivineFx();
  stopActiveExodiaFx();
  stopActiveDiceUi();
}

const DIVINE_TAGLINES = Object.freeze({
  tan_vien_son_thanh: { vi: 'Xanh ngọc · Nâu đá · Nước lũ & Núi Tản Viên', en: 'Jade · Stone · Floodwaters & Mount Tản Viên' },
  phu_dong_thien_vuong: { vi: 'Đỏ lửa · Sắt đen · Ngựa sắt & Bụi tre', en: 'Crimson Fire · Iron · Warhorse & Bamboo' },
  chu_dong_tu_dao_hanh: { vi: 'Vàng kim · Nón lá, Gậy phép & Thành quách', en: 'Imperial Gold · Hat, Staff & Overnight Citadel' },
  lieu_hanh_thanh_mau: { vi: 'Trắng · Hồng sen · Vàng · Hội tụ 3 Thần & Giáng thế', en: 'White · Lotus Pink · Gold · Trinity Convergence' }
});

export function renderDivinePreviewView(host, state, handlers) {
  if (!host) return;
  const audioBase = state?.audio || { muted: false, volume: 0.7, sfxEnabled: true, sfxVolume: 1 };

  const cardsHtml = DIVINE_FX_IDS.map((id) => {
    const def = getCardDef(id);
    if (!def) return '';
    const isLH = id === 'lieu_hanh_thanh_mau';
    const isPlaying = previewState.playingId === id;
    const tag = DIVINE_TAGLINES[id] || { vi: '', en: '' };
    const durLabel = isLH ? '~4.0s' : '~2.5s';
    const lhToggle = isLH ? `
      <label class="dfx-lh-toggle">
        <input type="checkbox" id="dfx-opt-lh-win"${previewState.lieuHanhVictory ? ' checked' : ''}>
        <span>${escapeHtml(tr('Kèm màn thắng trận', 'Include Victory Screen'))}</span>
      </label>` : '';
    return `
      <article class="dfx-prev-card imperial-panel ${getCardFrameClass(def)}${isPlaying ? ' is-playing' : ''}">
        <button type="button" class="dfx-prev-art-btn" data-dfx-inspect="${id}" title="${escapeHtml(tr('Chạm để xem chi tiết lá bài', 'Tap to inspect card details'))}">
          <div class="dfx-prev-art" data-dfx-art="${id}">${createDongSonEmblemSvg(def)}</div>
          <span class="dfx-prev-dur">${durLabel}</span>
        </button>
        <div class="dfx-prev-info">
          <h3>${escapeHtml(getCardName(def))}</h3>
          <p class="muted small">${escapeHtml(tr(tag.vi, tag.en))}</p>
          ${lhToggle}
          <button type="button" class="btn btn-gold dfx-play-btn" data-dfx-play="${id}">
            ${isPlaying ? tr('Đang phát...', 'Playing...') : tr('Xem hiệu ứng', 'Play Effect')}
          </button>
        </div>
      </article>`;
  }).join('');

  const exodiaPreviewCards = [
    { key: 'ngu_linh_summon', cardId: 'ngu_linh_than_thu', title: tr('Ngũ Linh Thần Tổ · Xuất Hiện', 'Five Ancestors · Summon'), desc: tr('5 ấn lần lượt sáng, hội tụ và Ngũ Linh Thần Tổ hiện ra (~5.0s).', '5 seals ignite sequentially, converge & manifest (~5.0s).'), btn: tr('Xem hiệu ứng Xuất hiện', 'Play Summon FX') },
    { key: 'ngu_linh_victory', cardId: 'ngu_linh_long_huu', title: tr('Ngũ Linh Thần Tổ · Chiến Thắng', 'Five Ancestors · Victory'), desc: tr('5 linh thú xoáy quanh, tung đòn sáng toàn sân & Thái Cổ Chí Tôn (~5.0s).', '5 beasts vortex, full-arena beam & Primordial Sovereign (~5.0s).'), btn: tr('Xem hiệu ứng Chiến thắng', 'Play Victory FX') }
  ].map((it) => {
    const def = getCardDef(it.cardId);
    const isPl = previewState.playingId === it.key;
    return `<article class="dfx-prev-card imperial-panel kind-divine${isPl ? ' is-playing' : ''}">
      <button type="button" class="dfx-prev-art-btn" data-dfx-inspect="${it.cardId}"><div class="dfx-prev-art" data-dfx-art="${it.cardId}">${def ? createDongSonEmblemSvg(def) : ''}</div><span class="dfx-prev-dur">~5.0s</span></button>
      <div class="dfx-prev-info"><h3>${escapeHtml(it.title)}</h3><p class="muted small">${escapeHtml(it.desc)}</p>
        <button type="button" class="btn btn-gold dfx-play-btn" data-exfx-play="${it.key}">${isPl ? tr('Đang phát...', 'Playing...') : escapeHtml(it.btn)}</button>
      </div></article>`;
  }).join('');

  const dicePreviewCards = [
    { id: 'xuc_xac_may_man', sign: 1, desc: tr('Phép Tức Thời: bấm Tung xúc xắc 3D (1,5s lăn + 1,5s kết quả), tăng +(số × 100) ATK/DEF.', 'Quick-Play Spell: interactive 3D dice roll, +(roll × 100) ATK/DEF.') },
    { id: 'xuc_xac_doat_menh', sign: -1, desc: tr('Bẫy Thường: bấm Tung xúc xắc 3D (1,5s lăn + 1,5s kết quả), giảm −(số × 100) ATK/DEF.', 'Normal Trap: interactive 3D dice roll, −(roll × 100) ATK/DEF.') }
  ].map((it) => {
    const def = getCardDef(it.id);
    if (!def) return '';
    const isPl = previewState.playingId === it.id;
    return `<article class="dfx-prev-card imperial-panel ${getCardFrameClass(def)}${isPl ? ' is-playing' : ''}">
      <button type="button" class="dfx-prev-art-btn" data-dfx-inspect="${it.id}"><div class="dfx-prev-art" data-dfx-art="${it.id}">${createDongSonEmblemSvg(def)}</div><span class="dfx-prev-dur">~3.0s</span></button>
      <div class="dfx-prev-info"><h3>${escapeHtml(getCardName(def))}</h3><p class="muted small">${escapeHtml(it.desc)}</p>
        <button type="button" class="btn btn-gold dfx-play-btn" data-dice-play="${it.id}" data-dice-sign="${it.sign}">${isPl ? tr('Đang tung...', 'Rolling...') : tr('Thử tung xúc xắc', 'Test Dice Roll')}</button>
      </div></article>`;
  }).join('');

  const inspectDef = previewState.selectedInspectId ? getCardDef(previewState.selectedInspectId) : null;
  const inspectModal = inspectDef ? `
    <div class="dfx-inspect-backdrop" id="dfx-inspect-backdrop" role="dialog" aria-label="${escapeHtml(getCardName(inspectDef))}">
      <div class="dfx-inspect-box imperial-panel">
        <div id="dfx-inspect-slot"></div>
        <button type="button" class="btn btn-bronze dfx-inspect-close" id="dfx-inspect-close">${escapeHtml(tr('Đóng', 'Close'))}</button>
      </div>
    </div>` : '';

  host.innerHTML = `
    <div class="hub-subpanel dfx-prev-shell">
      <h2 class="hub-sub-title">◆ ${escapeHtml(tr('THỬ HIỆU ỨNG THẦN', 'DIVINE EFFECTS PREVIEW'))} ◆</h2>
      <p class="muted small dfx-prev-hint">${escapeHtml(tr('Chạm vào ảnh lá để xem chi tiết · Chạm màn hình khi đang phát để bỏ qua.', 'Tap card art to inspect details · Tap screen during playback to skip.'))}</p>
      <div class="dfx-prev-controls">
        <button type="button" class="btn btn-vermilion" id="dfx-play-all">${escapeHtml(tr('Phát lần lượt cả 4', 'Play All 4'))}</button>
        <button type="button" class="btn btn-bronze" id="dfx-stop-btn">${escapeHtml(tr('Dừng', 'Stop'))}</button>
        <button type="button" class="cl-tab${previewState.soundOn ? ' active' : ''}" id="dfx-toggle-sound">
          ${escapeHtml(tr('Âm thanh', 'Sound'))}: ${previewState.soundOn ? 'ON' : 'OFF'}
        </button>
        <button type="button" class="cl-tab${previewState.reduceMotion ? ' active' : ''}" id="dfx-toggle-reduce">
          ${escapeHtml(tr('Giảm chuyển động', 'Reduce Motion'))}: ${previewState.reduceMotion ? 'ON' : 'OFF'}
        </button>
        <button type="button" class="cl-tab${previewState.slowMo ? ' active' : ''}" id="dfx-toggle-slow">
          ${escapeHtml(tr('Chiếu chậm 0.5×', 'Slow-Mo 0.5×'))}: ${previewState.slowMo ? 'ON' : 'OFF'}
        </button>
      </div>
      <div class="dfx-prev-grid">${cardsHtml}${exodiaPreviewCards}${dicePreviewCards}</div>
      <div class="hub-sub-foot">
        <button type="button" class="hub-back-btn" id="dfx-back-btn">${escapeHtml(tr('QUAY LẠI', 'BACK'))}</button>
      </div>
      ${inspectModal}
    </div>`;

  host.querySelectorAll('[data-dfx-art]').forEach((box) => attachCardArt(box, getCardDef(box.dataset.dfxArt)));
  if (inspectDef) renderCardDetail(host.querySelector('#dfx-inspect-slot'), inspectDef, {});

  const buildPlayOpts = (cardId) => ({
    audioSettings: { ...audioBase, muted: !previewState.soundOn, sfxEnabled: previewState.soundOn },
    reducedMotion: previewState.reduceMotion,
    speed: previewState.slowMo ? 0.5 : 1,
    allowSkip: true,
    showVictoryAfter: cardId === 'lieu_hanh_thanh_mau' && previewState.lieuHanhVictory
  });

  const rerender = () => renderDivinePreviewView(host, state, handlers);

  const playOne = async (cardId) => {
    const myTok = ++sequenceToken;
    stopActiveDivineFx();
    previewState.playingAll = false;
    previewState.playingId = cardId;
    rerender();
    await playDivineSummonFx(cardId, buildPlayOpts(cardId));
    if (myTok === sequenceToken) {
      previewState.playingId = null;
      rerender();
    }
  };

  const playAllSequential = async () => {
    const myTok = ++sequenceToken;
    stopActiveDivineFx();
    previewState.playingAll = true;
    for (const id of DIVINE_FX_IDS) {
      if (myTok !== sequenceToken) break;
      previewState.playingId = id;
      rerender();
      const res = await playDivineSummonFx(id, buildPlayOpts(id));
      if (myTok !== sequenceToken || res?.cancelled) break;
    }
    if (myTok === sequenceToken) {
      previewState.playingAll = false;
      previewState.playingId = null;
      rerender();
    }
  };

  host.querySelectorAll('[data-dfx-play]').forEach((b) => b.addEventListener('click', () => playOne(b.dataset.dfxPlay)));
  host.querySelectorAll('[data-exfx-play]').forEach((b) => b.addEventListener('click', async () => {
    const k = b.dataset.exfxPlay, myTok = ++sequenceToken;
    stopActiveDivineFx(); stopActiveExodiaFx(); stopActiveDiceUi(); previewState.playingId = k; rerender();
    const fn = k === 'ngu_linh_victory' ? playExodiaVictoryFx : playExodiaSummonFx;
    await fn(buildPlayOpts(k));
    if (myTok === sequenceToken) { previewState.playingId = null; rerender(); }
  }));
  host.querySelectorAll('[data-dice-play]').forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.dicePlay, sign = Number(b.dataset.diceSign) < 0 ? -1 : 1, myTok = ++sequenceToken;
    stopActiveDivineFx(); stopActiveExodiaFx(); stopActiveDiceUi(); previewState.playingId = id; rerender();
    const mult = previewState.slowMo ? 2 : 1;
    await rollDice({
      cardId: id, rollerLabel: tr('Chế độ Xem thử', 'Preview Mode'), interactive: true, perPip: 100, sign,
      rollDurationMs: DICE_ROLL_MS * mult, holdDurationMs: DICE_HOLD_MS * mult,
      reducedMotion: previewState.reduceMotion,
      audioSettings: { ...audioBase, muted: !previewState.soundOn, sfxEnabled: previewState.soundOn }
    });
    if (myTok === sequenceToken) { previewState.playingId = null; rerender(); }
  }));
  host.querySelectorAll('[data-dfx-inspect]').forEach((b) => b.addEventListener('click', () => {
    previewState.selectedInspectId = b.dataset.dfxInspect;
    rerender();
  }));
  host.querySelector('#dfx-play-all')?.addEventListener('click', () => playAllSequential());
  host.querySelector('#dfx-stop-btn')?.addEventListener('click', () => { cleanupDivinePreview(); rerender(); });
  host.querySelector('#dfx-toggle-sound')?.addEventListener('click', () => { previewState.soundOn = !previewState.soundOn; rerender(); });
  host.querySelector('#dfx-toggle-reduce')?.addEventListener('click', () => { previewState.reduceMotion = !previewState.reduceMotion; rerender(); });
  host.querySelector('#dfx-toggle-slow')?.addEventListener('click', () => { previewState.slowMo = !previewState.slowMo; rerender(); });
  host.querySelector('#dfx-opt-lh-win')?.addEventListener('change', (e) => { previewState.lieuHanhVictory = Boolean(e.target.checked); });
  host.querySelector('#dfx-inspect-close')?.addEventListener('click', () => { previewState.selectedInspectId = null; rerender(); });
  host.querySelector('#dfx-inspect-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'dfx-inspect-backdrop') { previewState.selectedInspectId = null; rerender(); }
  });
  host.querySelector('#dfx-back-btn')?.addEventListener('click', () => {
    cleanupDivinePreview();
    previewState.selectedInspectId = null;
    handlers.onNavigate?.('home');
  });
}
