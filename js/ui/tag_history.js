// Bảng lịch sử bài đã đánh dùng chung cho MỌI chế độ (1vs1 AI/PvP/Online & 2vs2 Offline/Co-op/PvP) — gom nhóm lá úp liên tiếp, memoize 0ms & bảo mật bài úp địch

import { getCardDef } from '../data/cards.js';
import { getCardName, getLang, tr } from '../i18n.js';
import { maskEventsForPlayer } from '../engine/state.js';
import { TAG_SEAT_LABELS, teamOf } from '../engine/tag_state.js';
import { escapeHtml } from './cardview.js';

const MAX_HISTORY_ITEMS = 50;
const SUMMON_VERB = Object.freeze({
  NORMAL: ['Triệu hồi', 'Summon'],
  TRIBUTE: ['Hiến tế gọi', 'Tribute'],
  FLIP: ['Lật gọi', 'Flip'],
  FUSION: ['Dung hợp', 'Fusion'],
  RITUAL: ['Nghi lễ', 'Ritual'],
  SPECIAL: ['Gọi Đ.Biệt', 'Sp.Summon']
});

const SCROLL_ICON_SVG = '<svg class="tag-hist-ico" viewBox="0 0 18 18" aria-hidden="true"><path d="M4.2 3.2h8.6a1.8 1.8 0 0 1 1.8 1.8v8.4a2.2 2.2 0 0 1-2.2 2.2H4.8A1.8 1.8 0 0 1 3 13.8V4.4a1.2 1.2 0 0 1 1.2-1.2Z" fill="none" stroke="currentColor" stroke-width="1.45"/><path d="M5.8 6.6h5.8M5.8 9.4h5.8M5.8 12.2h3.8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';

function cardLabel(cardId) {
  const def = cardId ? getCardDef(cardId) : null;
  return def ? getCardName(def) : '';
}

function findAttackerCardId(viewState, uid) {
  if (!uid || !viewState) return null;
  if (Array.isArray(viewState.teams)) {
    for (const b of viewState.teams) {
      const m = (b?.monsters || []).find((x) => x && !x.hidden && x.uid === uid);
      if (m?.id) return m.id;
    }
  }
  if (Array.isArray(viewState.players)) {
    for (const pl of viewState.players) {
      const m = (pl?.monsters || []).find((x) => x && !x.hidden && x.uid === uid);
      if (m?.id) return m.id;
    }
  }
  return null;
}

function pushGrouped(list, entry) {
  const last = list[list.length - 1];
  if (entry.groupKey && last && last.groupKey === entry.groupKey && last.seat === entry.seat) {
    const nextCnt = (last.repeatCount || 1) + (entry.repeatCount || 1);
    list[list.length - 1] = {
      ...last,
      repeatCount: nextCnt,
      detail: tr(`${nextCnt} lá úp`, `${nextCnt} face-down`)
    };
    return;
  }
  list.push(entry);
}

export function extractTagHistoryEntries(maskedEvents, viewState = null, { isSolo = false, viewer = 0 } = {}) {
  if (!Array.isArray(maskedEvents) || maskedEvents.length === 0) return [];
  const out = [];
  const activatedUids = new Set();
  for (const ev of maskedEvents) {
    if (ev?.type === 'CARD_ACTIVATED' && ev.cardUid) activatedUids.add(ev.cardUid);
  }

  for (let i = 0; i < maskedEvents.length; i++) {
    const ev = maskedEvents[i];
    if (!ev?.type) continue;
    const seat = typeof ev.player === 'number' ? ev.player : (typeof ev.active === 'number' ? ev.active : null);
    const t = isSolo ? seat : (typeof ev.team === 'number' ? ev.team : (seat !== null ? teamOf(seat) : null));

    if (ev.type === 'TURN_START' && typeof ev.turn === 'number') {
      const who = isSolo
        ? (ev.active === viewer ? tr('Bạn', 'You') : tr('Đối thủ', 'Opp'))
        : (TAG_SEAT_LABELS[ev.active] || '');
      out.push({ kind: 'turn', isTurn: true, turn: ev.turn, seat, team: t, verb: '', cardId: null, detail: `${tr('Lượt', 'Turn')} ${ev.turn} · ${who}` });
      continue;
    }

    if (ev.type === 'MONSTER_SUMMONED' && ev.from === 'token') {
      let count = 1;
      while (i + 1 < maskedEvents.length && maskedEvents[i + 1]?.type === 'MONSTER_SUMMONED' && maskedEvents[i + 1]?.from === 'token' && maskedEvents[i + 1]?.cardId === ev.cardId && maskedEvents[i + 1]?.player === ev.player) {
        count += 1; i += 1;
      }
      out.push({ kind: 'summon', seat, team: t, verb: tr(`Gọi ${count}×`, `Spawn ${count}×`), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('Ảo Ảnh', 'Token') });
      continue;
    }

    if (ev.type === 'MONSTER_SUMMONED') {
      const isSet = ev.faceUp === false || ev.position === 'SET';
      if (isSet) {
        const lbl = cardLabel(ev.cardId);
        pushGrouped(out, { kind: 'set', seat, team: t, verb: tr('Úp quái', 'Set Mon'), cardId: ev.cardId || null, detail: lbl || tr('1 lá úp', '1 face-down'), groupKey: lbl ? null : 'set_mon', repeatCount: 1 });
      } else {
        const pair = SUMMON_VERB[ev.method] || SUMMON_VERB.NORMAL;
        out.push({ kind: 'summon', seat, team: t, verb: tr(pair[0], pair[1]), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('Quái vật', 'Monster') });
      }
    } else if (ev.type === 'CARD_SET' || ev.type === 'MONSTER_SET' || ev.type === 'SPELL_TRAP_SET') {
      const isMon = ev.zone === 'monsters' || ev.type === 'MONSTER_SET';
      const lbl = cardLabel(ev.cardId);
      pushGrouped(out, { kind: 'set', seat, team: t, verb: isMon ? tr('Úp quái', 'Set Mon') : tr('Úp P/B', 'Set S/T'), cardId: ev.cardId || null, detail: lbl || tr('1 lá úp', '1 face-down'), groupKey: lbl ? null : (isMon ? 'set_mon' : 'set_st'), repeatCount: 1 });
    } else if (ev.type === 'MONSTER_FLIPPED') {
      out.push({ kind: 'summon', seat, team: t, verb: tr('Lật ngửa', 'Flip'), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('Quái vật', 'Monster') });
    } else if (ev.type === 'CARD_ACTIVATED') {
      out.push({ kind: 'activate', seat, team: t, verb: tr('Kích hoạt', 'Activate'), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('Hiệu ứng', 'Effect') });
    } else if (ev.type === 'CHAIN_LINK_ADDED' && !activatedUids.has(ev.cardUid)) {
      out.push({ kind: 'activate', seat, team: t, verb: tr('Kỹ năng', 'Effect'), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('Hiệu ứng', 'Effect') });
    } else if (ev.type === 'CARD_EQUIPPED') {
      out.push({ kind: 'activate', seat, team: t, verb: tr('Trang bị', 'Equip'), cardId: ev.equipId || null, detail: cardLabel(ev.equipId) || tr('Trang bị', 'Equip') });
    } else if (ev.type === 'MONSTER_TRIBUTED') {
      out.push({ kind: 'grave', seat, team: t, verb: tr('Hiến tế', 'Tribute'), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('Quái vật', 'Monster') });
    } else if (ev.type === 'ATTACK_DECLARED') {
      const atkId = ev.attackerId || findAttackerCardId(viewState, ev.attackerUid);
      const tgt = ev.targetUid === null ? tr('trực tiếp', 'direct') : (!isSolo && TAG_SEAT_LABELS[ev.targetPlayer] ? `→ ${TAG_SEAT_LABELS[ev.targetPlayer]}` : '');
      out.push({ kind: 'attack', seat, team: t, verb: tr('Tấn công', 'Attack'), cardId: atkId || null, detail: `${cardLabel(atkId) || tr('Quái', 'Monster')}${tgt ? ` (${tgt})` : ''}` });
    } else if (ev.type === 'ATTACK_NEGATED') {
      out.push({ kind: 'negate', seat, team: t, verb: tr('Vô hiệu đòn', 'Negate Atk'), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('Đòn tấn công', 'Attack') });
    } else if (ev.type === 'MONSTER_DESTROYED' || ev.type === 'SPELL_TRAP_DESTROYED' || ev.type === 'EQUIP_DESTROYED') {
      out.push({ kind: 'destroy', seat, team: t, verb: tr('Phá hủy', 'Destroy'), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('1 lá bài', '1 card') });
    } else if (ev.type === 'CARD_BANISHED') {
      out.push({ kind: 'destroy', seat, team: t, verb: tr('Trục xuất', 'Banish'), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('1 lá bài', '1 card') });
    } else if (ev.type === 'CARD_DISCARDED') {
      out.push({ kind: 'grave', seat, team: t, verb: tr('Bỏ bài', 'Discard'), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('1 lá bài', '1 card') });
    } else if (ev.type === 'CARD_SEARCHED') {
      out.push({ kind: 'activate', seat, team: t, verb: tr('Tìm bài', 'Search'), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('1 lá bài', '1 card') });
    } else if (ev.type === 'DICE_ROLLED') {
      const s = ev.delta >= 0 ? '+' : '';
      out.push({ kind: 'chance', seat, team: t, verb: `🎲 ${ev.roll}`, cardId: ev.cardId || null, detail: `${cardLabel(ev.cardId) || tr('Xúc xắc', 'Dice')} (${s}${ev.delta})` });
    } else if (ev.type === 'COIN_FLIPPED') {
      const r = ev.result === 'TAILS' ? tr('Sấp', 'Tails') : tr('Ngửa', 'Heads');
      out.push({ kind: 'chance', seat, team: t, verb: `🪙 ${r}`, cardId: ev.cardId || null, detail: `${cardLabel(ev.cardId) || tr('Đồng xu', 'Coin')} · ${ev.won ? tr('Đúng', 'Hit') : tr('Sai', 'Miss')}` });
    } else if (ev.type === 'CHAIN_LINK_NEGATED') {
      out.push({ kind: 'negate', seat, team: t, verb: tr('Vô hiệu', 'Negate'), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('Chuỗi', 'Link') });
    } else if (ev.type === 'CONTROL_CHANGED') {
      out.push({ kind: 'activate', seat, team: t, verb: tr('Đoạt quyền', 'Control'), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('Quái vật', 'Monster') });
    } else if (ev.type === 'LP_CHANGED' && Number.isFinite(ev.delta) && ev.delta !== 0) {
      const sign = ev.delta > 0 ? '+' : '';
      out.push({ kind: ev.delta > 0 ? 'heal' : 'dmg', seat, team: t, verb: 'LP', cardId: null, detail: `${sign}${ev.delta} → ${ev.lp}` });
    } else if (ev.type === 'PLAYER_ELIMINATED') {
      out.push({ kind: 'destroy', seat, team: t, verb: tr('Bị loại', 'Out'), cardId: null, detail: TAG_SEAT_LABELS[seat] || '' });
    } else if (ev.type === 'SURRENDER') {
      const who = isSolo ? (seat === viewer ? tr('Bạn', 'You') : tr('Đối thủ', 'Opp')) : (TAG_SEAT_LABELS[seat] || '');
      out.push({ kind: 'destroy', seat, team: t, verb: tr('Đầu hàng', 'Surrender'), cardId: null, detail: who });
    }
  }
  return out;
}

export function appendTagHistory(history, maskedEvents, viewState = null, maxItems = MAX_HISTORY_ITEMS) {
  const base = Array.isArray(history) ? history : [];
  const added = extractTagHistoryEntries(maskedEvents, viewState);
  if (added.length === 0) return base;
  const merged = base.slice();
  for (const item of added) pushGrouped(merged, item);
  return merged.length > maxItems ? merged.slice(-maxItems) : merged;
}

const memoByPanel = new Map();

export function renderTagHistoryPanelHtml(history, viewerSeat = 0, { isSolo = false, panelId = 'tag-history-panel', listId = 'tag-history-list' } = {}) {
  const list = Array.isArray(history) ? history : [];
  const lang = getLang();
  const prev = memoByPanel.get(panelId);
  if (prev && prev.ref === list && prev.seat === viewerSeat && prev.lang === lang && prev.isSolo === isSolo) return prev.html;

  const myT = isSolo ? viewerSeat : teamOf(viewerSeat);
  let actionCount = 0;
  for (const it of list) if (!it.isTurn) actionCount += (it.repeatCount || 1);

  const rowsHtml = list.length === 0
    ? `<li class="tag-hist-empty">${escapeHtml(tr('Chưa có lá bài nào được đánh.', 'No cards played yet.'))}</li>`
    : list.slice().reverse().map((it) => {
      if (it.isTurn) {
        return `<li class="tag-hist-turn"><i></i><span>${escapeHtml(it.detail)}</span><i></i></li>`;
      }
      const sideCls = it.team === null ? 'is-neutral' : (it.team === myT ? 'is-ally' : 'is-opp');
      const seatLabel = typeof it.seat === 'number'
        ? (isSolo ? (it.seat === viewerSeat ? tr('BẠN', 'YOU') : tr('ĐỊCH', 'OPP')) : (TAG_SEAT_LABELS[it.seat] || ''))
        : '';
      const seatTag = seatLabel ? `<span class="tag-hist-seat">${escapeHtml(seatLabel)}</span>` : '';
      const body = `${seatTag}<span class="tag-hist-body"><span class="tag-hist-verb">${escapeHtml(it.verb)}</span> <strong class="tag-hist-name">${escapeHtml(it.detail)}</strong></span>`;
      if (it.cardId) {
        return `<li class="tag-hist-item ${sideCls} kind-${escapeHtml(it.kind || 'act')} is-clickable"><button type="button" class="tag-hist-btn" data-hist-card="${escapeHtml(it.cardId)}" title="${escapeHtml(tr('Chạm để soi lá bài này', 'Click to inspect card'))}">${body}<span class="tag-hist-peek" aria-hidden="true">›</span></button></li>`;
      }
      return `<li class="tag-hist-item ${sideCls} kind-${escapeHtml(it.kind || 'act')}"><div class="tag-hist-static">${body}</div></li>`;
    }).join('');

  const html = `<section class="tag-history-panel" id="${escapeHtml(panelId)}" aria-label="${escapeHtml(tr('Lịch sử lá bài đã đánh', 'Played Cards History'))}">
    <div class="tag-hist-head">
      <span class="tag-hist-title">${SCROLL_ICON_SVG}<span>${escapeHtml(tr('Lịch sử bài', 'Card History'))}</span></span>
      <span class="tag-hist-count">${actionCount}</span>
    </div>
    <ul class="tag-hist-list" id="${escapeHtml(listId)}">${rowsHtml}</ul>
  </section>`;
  memoByPanel.set(panelId, { ref: list, seat: viewerSeat, lang, isSolo, html });
  return html;
}

export function renderSoloHistoryDock(dockEl, rawEventHistory, viewState, viewer = 0, { onInspectCard } = {}) {
  if (!dockEl) return;
  dockEl._onHistInspect = onInspectCard || null;
  if (!dockEl._histBound) {
    dockEl._histBound = true;
    dockEl.addEventListener('click', (e) => {
      const cid = e.target?.closest?.('[data-hist-card]')?.dataset?.histCard;
      if (cid) dockEl._onHistInspect?.(cid);
    });
  }
  const lang = getLang();
  const len = Array.isArray(rawEventHistory) ? rawEventHistory.length : 0;
  if (dockEl._lastRef === rawEventHistory && dockEl._lastLen === len && dockEl._lastViewer === viewer && dockEl._lastLang === lang) return;
  const prevList = dockEl.querySelector?.('#solo-history-list');
  const prevScroll = prevList?.scrollTop || 0;
  const prevCount = dockEl._lastEntryCount || 0;

  const masked = maskEventsForPlayer(Array.isArray(rawEventHistory) ? rawEventHistory : [], viewer);
  const rawEntries = extractTagHistoryEntries(masked, viewState, { isSolo: true, viewer });
  const grouped = [];
  for (const item of rawEntries) pushGrouped(grouped, item);
  const capped = grouped.length > MAX_HISTORY_ITEMS ? grouped.slice(-MAX_HISTORY_ITEMS) : grouped;

  dockEl.innerHTML = renderTagHistoryPanelHtml(capped, viewer, { isSolo: true, panelId: 'solo-history-panel', listId: 'solo-history-list' });
  const nextList = dockEl.querySelector?.('#solo-history-list');
  if (nextList && prevScroll && capped.length === prevCount) nextList.scrollTop = prevScroll;
  dockEl._lastRef = rawEventHistory;
  dockEl._lastLen = len;
  dockEl._lastViewer = viewer;
  dockEl._lastLang = lang;
  dockEl._lastEntryCount = capped.length;
}
