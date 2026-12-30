// Bảng lịch sử bài đã đánh cho 2vs2 (đặt gọn dưới khung điều khiển cột phải, hỗ trợ chạm soi chi tiết lá bài & bảo mật bài úp địch)

import { getCardDef } from '../data/cards.js';
import { getCardName, tr } from '../i18n.js';
import { TAG_SEAT_LABELS, teamOf } from '../engine/tag_state.js';
import { escapeHtml } from './cardview.js';

const MAX_HISTORY_ITEMS = 70;
const SUMMON_VERB = Object.freeze({
  NORMAL: ['Triệu hồi', 'Summon'],
  TRIBUTE: ['Hiến tế gọi', 'Tribute'],
  FLIP: ['Lật gọi', 'Flip'],
  FUSION: ['Dung hợp', 'Fusion'],
  RITUAL: ['Nghi lễ', 'Ritual'],
  SPECIAL: ['Gọi Đ.Biệt', 'Sp.Summon']
});

function cardLabel(cardId) {
  const def = cardId ? getCardDef(cardId) : null;
  return def ? getCardName(def) : '';
}

function findAttackerCardId(viewState, uid) {
  if (!uid || !viewState?.teams) return null;
  for (const b of viewState.teams) {
    const m = (b?.monsters || []).find((x) => x && !x.hidden && x.uid === uid);
    if (m?.id) return m.id;
  }
  return null;
}

export function extractTagHistoryEntries(maskedEvents, viewState = null) {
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
    const t = typeof ev.team === 'number' ? ev.team : (seat !== null ? teamOf(seat) : null);

    if (ev.type === 'TURN_START' && typeof ev.turn === 'number') {
      out.push({ kind: 'turn', isTurn: true, turn: ev.turn, seat, team: t, verb: '', cardId: null, detail: `${tr('Lượt', 'Turn')} ${ev.turn} · ${TAG_SEAT_LABELS[ev.active] || ''}` });
      continue;
    }

    // Gom nhóm nhiều Token gọi cùng lúc (VD: Đàn Trâu Cờ Lau gọi 4 Trâu Cờ Lau Ảo Ảnh -> 1 dòng gọn)
    if (ev.type === 'MONSTER_SUMMONED' && ev.from === 'token') {
      let count = 1;
      while (i + 1 < maskedEvents.length && maskedEvents[i + 1]?.type === 'MONSTER_SUMMONED' && maskedEvents[i + 1]?.from === 'token' && maskedEvents[i + 1]?.cardId === ev.cardId && maskedEvents[i + 1]?.player === ev.player) {
        count += 1; i += 1;
      }
      const name = cardLabel(ev.cardId) || tr('Ảo Ảnh', 'Token');
      out.push({ kind: 'summon', seat, team: t, verb: tr(`Gọi ${count}×`, `Spawn ${count}×`), cardId: ev.cardId || null, detail: name });
      continue;
    }

    if (ev.type === 'MONSTER_SUMMONED') {
      const isSet = ev.faceUp === false || ev.position === 'SET';
      if (isSet) {
        out.push({ kind: 'set', seat, team: t, verb: tr('Úp quái', 'Set Mon'), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('1 lá úp', '1 face-down') });
      } else {
        const pair = SUMMON_VERB[ev.method] || SUMMON_VERB.NORMAL;
        out.push({ kind: 'summon', seat, team: t, verb: tr(pair[0], pair[1]), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('Quái vật', 'Monster') });
      }
    } else if (ev.type === 'CARD_SET' || ev.type === 'MONSTER_SET' || ev.type === 'SPELL_TRAP_SET') {
      const v = ev.zone === 'monsters' || ev.type === 'MONSTER_SET' ? tr('Úp quái', 'Set Mon') : tr('Úp P/B', 'Set S/T');
      out.push({ kind: 'set', seat, team: t, verb: v, cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('1 lá úp', '1 face-down') });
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
      const tgt = ev.targetUid === null ? tr('trực tiếp', 'direct') : (TAG_SEAT_LABELS[ev.targetPlayer] ? `→ ${TAG_SEAT_LABELS[ev.targetPlayer]}` : '');
      out.push({ kind: 'attack', seat, team: t, verb: tr('Tấn công', 'Attack'), cardId: atkId || null, detail: `${cardLabel(atkId) || tr('Quái', 'Monster')}${tgt ? ` (${tgt})` : ''}` });
    } else if (ev.type === 'MONSTER_DESTROYED' || ev.type === 'SPELL_TRAP_DESTROYED') {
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
      out.push({ kind: 'destroy', seat, team: t, verb: tr('Vô hiệu', 'Negate'), cardId: ev.cardId || null, detail: cardLabel(ev.cardId) || tr('Chuỗi', 'Link') });
    } else if (ev.type === 'LP_CHANGED' && Number.isFinite(ev.delta) && ev.delta !== 0) {
      const sign = ev.delta > 0 ? '+' : '';
      out.push({ kind: ev.delta > 0 ? 'heal' : 'dmg', seat, team: t, verb: 'LP', cardId: null, detail: `${sign}${ev.delta} → ${ev.lp}` });
    } else if (ev.type === 'PLAYER_ELIMINATED') {
      out.push({ kind: 'destroy', seat, team: t, verb: tr('Bị loại', 'Out'), cardId: null, detail: TAG_SEAT_LABELS[seat] || '' });
    } else if (ev.type === 'SURRENDER') {
      out.push({ kind: 'destroy', seat, team: t, verb: tr('Đầu hàng', 'Surrender'), cardId: null, detail: TAG_SEAT_LABELS[seat] || '' });
    }
  }
  return out;
}

export function appendTagHistory(history, maskedEvents, viewState = null, maxItems = MAX_HISTORY_ITEMS) {
  const base = Array.isArray(history) ? history : [];
  const added = extractTagHistoryEntries(maskedEvents, viewState);
  if (added.length === 0) return base;
  return base.concat(added).slice(-maxItems);
}

export function renderTagHistoryPanelHtml(history, viewerSeat = 0) {
  const list = Array.isArray(history) ? history : [];
  const myT = teamOf(viewerSeat);
  const actionCount = list.filter((it) => !it.isTurn).length;

  const rowsHtml = list.length === 0
    ? `<li class="tag-hist-empty">${escapeHtml(tr('Chưa có lá bài nào được đánh.', 'No cards played yet.'))}</li>`
    : list.slice().reverse().map((it) => {
      if (it.isTurn) {
        return `<li class="tag-hist-turn"><span>${escapeHtml(it.detail)}</span></li>`;
      }
      const sideCls = it.team === null ? 'is-neutral' : (it.team === myT ? 'is-ally' : 'is-opp');
      const seatTag = typeof it.seat === 'number' && TAG_SEAT_LABELS[it.seat]
        ? `<span class="tag-hist-seat">${escapeHtml(TAG_SEAT_LABELS[it.seat])}</span>`
        : '';
      const inner = `${seatTag}<span class="tag-hist-body"><span class="tag-hist-verb">${escapeHtml(it.verb)}</span> <strong class="tag-hist-name">${escapeHtml(it.detail)}</strong></span>`;
      if (it.cardId) {
        return `<li class="tag-hist-item ${sideCls} kind-${escapeHtml(it.kind || 'act')}"><button type="button" class="tag-hist-btn" data-hist-card="${escapeHtml(it.cardId)}" title="${escapeHtml(tr('Chạm để soi lá bài này', 'Click to inspect card'))}">${inner}</button></li>`;
      }
      return `<li class="tag-hist-item ${sideCls} kind-${escapeHtml(it.kind || 'act')}"><div class="tag-hist-static">${inner}</div></li>`;
    }).join('');

  return `<section class="tag-history-panel" id="tag-history-panel" aria-label="${escapeHtml(tr('Lịch sử lá bài đã đánh', 'Played Cards History'))}">
    <div class="tag-hist-head">
      <span class="tag-hist-title">📜 ${escapeHtml(tr('Lịch sử bài', 'Card History'))}</span>
      <span class="tag-hist-count">${actionCount}</span>
    </div>
    <ul class="tag-hist-list" id="tag-history-list">${rowsHtml}</ul>
  </section>`;
}
