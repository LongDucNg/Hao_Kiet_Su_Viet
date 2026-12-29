// Thành phần con sân 2vs2: 4 thẻ LP + Đồng hồ, 6 ô Quái/Phép-Bẫy (Quái thủ nằm ngang, nhãn ghế 1A/1B/2A/2B) & Khung nhắc hành động

import { getCardDef } from '../data/cards.js';
import { getCardName, getLocale, getPhaseLabel, tr } from '../i18n.js';
import { formatClockSeconds } from '../engine/clock.js';
import { getTagEffectiveStats, inspectTagSetCardUsability } from '../engine/tag_effects.js';
import { TAG_SEAT_LABELS, teamOf } from '../engine/tag_state.js';
import { createCardBackSvg, escapeHtml, getCardFrameClass, renderMiniCardHtml } from './cardview.js';

export function renderSeatHudCard(pl, { isActive, isViewer, isPartner, clockSlot, isClockRunning }) {
  const pct = Math.max(0, Math.min(100, (pl.lp / 8000) * 100));
  const loc = getLocale();
  const teamCls = (isViewer || isPartner) ? 'team-ally' : 'team-opp';
  const roleTag = isViewer ? tr('Bạn', 'You') : isPartner ? tr('Đồng đội', 'Ally') : tr('Đối thủ', 'Opp');
  const turnText = clockSlot ? formatClockSeconds(clockSlot.turnRemainingSec) : '1:30';
  const reserveText = clockSlot ? formatClockSeconds(clockSlot.reserveRemainingSec) : '3:00';
  const lowClock = Boolean(clockSlot && clockSlot.turnRemainingSec <= 15 && isClockRunning);
  const status = pl.eliminated ? `<span class="tag-elim-pill">${tr('LOẠI', 'OUT')}</span>`
    : isActive ? `<span class="turn-tag">${tr('Đang lượt', 'Turn')}</span>`
    : `<span class="tag-role-pill">${escapeHtml(roleTag)}</span>`;
  return `<article class="player-card hud-player-card imperial-panel tag-lp-card ${teamCls}${isActive ? ' active' : ''}${pl.eliminated ? ' eliminated' : ''}" data-tag-lp="${pl.seat}">
    <div class="tag-lp-head">
      <span class="tag-seat-chip">${escapeHtml(TAG_SEAT_LABELS[pl.seat])}</span>
      <strong class="tag-lp-name" title="${escapeHtml(pl.name)}">${escapeHtml(pl.name)}</strong>${status}
    </div>
    <div class="tag-lp-row">
      <span class="lp-value">${pl.lp.toLocaleString(loc)}</span>
      <span class="tag-piles-meta">
        <span class="tag-pile-chip" data-seat-deck="${pl.seat}" title="${tr('Bộ bài', 'Deck')}">${tr('Bộ', 'D')}:${pl.deck.length}</span>
        <span class="tag-pile-chip" data-seat-hand="${pl.seat}" title="${tr('Trên tay', 'Hand')}">${tr('Tay', 'H')}:${pl.hand.length}</span>
        <button type="button" class="tag-pile-chip clickable" data-tag-zone="grave:${pl.seat}" data-seat-gy="${pl.seat}" title="${tr('Xem Mộ bài', 'Inspect GY')}">${tr('Mộ', 'G')}:${pl.grave.length}</button>
      </span>
    </div>
    <div class="lp-bar"><div class="lp-fill${pct <= 30 ? ' low' : ''}" style="width:${pct}%"></div></div>
    <div class="hud-clock-row${lowClock ? ' low' : ''}">
      <span class="clock-pill main${isClockRunning ? ' running' : ''}">⏱ ${turnText}</span>
      <span class="clock-pill reserve">R ${reserveText}</span>
    </div>
  </article>`;
}

export function renderTagSlotHtml(viewState, card, isOpp, zone, boardTeam, ctx) {
  const isMon = zone === 'monsters', isField = zone === 'field';
  if (!card) {
    const cls = isMon ? 'monster-slot' : (isField ? 'spell-slot field-empty-slot' : 'spell-slot');
    return `<div class="${cls} empty ${isOpp ? 'opp-side' : 'self-side'}">${isField ? `<span class="slot-empty-label">${tr('Địa hình', 'FIELD')}</span>` : ''}</div>`;
  }
  const ctrl = (typeof card.controller === 'number' && teamOf(card.controller) === boardTeam) ? card.controller : (teamOf(card.owner) === boardTeam ? card.owner : boardTeam);
  const stolen = (typeof card.owner === 'number' && card.owner !== ctrl && teamOf(card.owner) !== boardTeam) ? `←${TAG_SEAT_LABELS[card.owner]}` : '';
  const ownerBadge = `<span class="tag-owner-badge">${escapeHtml(`${TAG_SEAT_LABELS[ctrl] || ''}${stolen}`)}</span>`;
  const isSel = ctx.selectedCardUid === card.uid, isHid = Boolean(card.hidden), def = isHid ? null : getCardDef(card.id);
  const isTarget = ctx.targetUids.has(card.uid), isTribute = ctx.tributeUids.has(card.uid), isAtkTgt = ctx.attackTargetUids.has(card.uid);
  const isAtkSel = !isOpp && ctx.selectedAttackerUid === card.uid;
  const linkNum = ctx.chainLinkMap.get(card.uid);
  const chainBadge = linkNum ? `<span class="chain-link-badge">${linkNum}</span>` : '';

  if (isMon) {
    const isDef = card.position === 'DEF' || !card.faceUp;
    const rotCls = isHid || !card.faceUp ? 'face-down' : getCardFrameClass(def);
    const cls = ['field-card', 'monster-field-card', rotCls, !isOpp && !card.faceUp ? 'face-down-self' : '', isDef ? 'pos-def' : '', isSel ? 'selected' : '', isTarget ? 'effect-target' : '', isTribute ? 'tribute-target' : '', isAtkTgt ? 'attack-target' : '', isAtkSel ? 'attacker-selected' : ''].filter(Boolean).join(' ');
    let inner = '';
    if (isHid) {
      inner = `<span class="field-card-rotator is-back">${createCardBackSvg('opp', 'field-set-back-svg')}</span><span class="field-set-ribbon"><span class="field-badge down">${tr('Úp · Thủ', 'Set')}</span></span>`;
    } else if (!card.faceUp) {
      const st = getTagEffectiveStats(viewState, card);
      inner = `<span class="field-card-rotator is-back">${createCardBackSvg('self', 'field-set-back-svg')}</span><span class="field-set-ribbon"><span class="field-set-name">${escapeHtml(getCardName(def))}</span><span class="field-badge down">${tr('Úp', 'Set')} · ${st.def}</span></span>`;
    } else {
      const st = getTagEffectiveStats(viewState, card), q = Boolean(def?.alwaysQuestionStats);
      const aD = q ? '?' : st.atk, dD = q ? '?' : st.def;
      const aM = !q && def && st.atk !== def.atk ? (st.atk > def.atk ? ' buff' : ' debuff') : '';
      const dM = !q && def && st.def !== def.def ? (st.def > def.def ? ' buff' : ' debuff') : '';
      const atkTag = card.attacked ? `<span class="field-badge attacked-badge">${tr('Đã đánh', 'Attacked')}</span>` : '';
      inner = `<span class="field-card-rotator ${rotCls}">${def ? renderMiniCardHtml(def, { showStats: false, showMeta: false }) : ''}</span>${atkTag}<div class="field-stat-readout"><span class="${isDef ? 'stat-dim' : 'stat-main atk'}${aM}">${aD}</span><span class="stat-sep">/</span><span class="${isDef ? 'stat-main def' : 'stat-dim'}${dM}">${dD}</span></div>`;
    }
    return `<div class="monster-slot occupied" data-tag-uid="${escapeHtml(card.uid)}"><article class="${cls}" data-uid="${escapeHtml(card.uid)}">${chainBadge}${ownerBadge}<button type="button" class="field-card-select" data-tag-click="${escapeHtml(card.uid)}" ${def ? `data-card-id="${escapeHtml(card.id)}"` : ''} ${isHid ? 'data-hidden="1"' : ''}>${inner}</button></article></div>`;
  }

  const cls = ['field-card', 'spell-card', isHid || !card.faceUp ? 'face-down' : getCardFrameClass(def), !isHid && !card.faceUp ? 'face-down-self' : '', isSel ? 'selected' : '', isTarget ? 'effect-target' : ''].filter(Boolean).join(' ');
  let inner = '';
  if (isHid) inner = `${createCardBackSvg('opp', 'field-set-back-svg')}<span class="field-set-ribbon"><span class="field-badge down">${tr('Úp', 'Set')}</span></span>`;
  else if (!card.faceUp) inner = `${createCardBackSvg('self', 'field-set-back-svg')}<span class="field-set-ribbon"><span class="field-set-name">${escapeHtml(getCardName(def))}</span><span class="field-badge down">${tr('Úp', 'Set')}</span></span>`;
  else {
    const isEq = def?.kind === 'spell' && (def.sub || []).includes('equip');
    const bdg = `<span class="field-badge ${isEq ? 'equip' : (def?.kind === 'trap' ? 'trap' : 'spell')}">${isEq ? tr('T.Bị', 'Equip') : def?.kind === 'trap' ? tr('Bẫy', 'Trap') : isField ? tr('Sân', 'Field') : tr('Phép', 'Spell')}</span>`;
    inner = `${def ? renderMiniCardHtml(def, { showStats: false, showMeta: false }) : ''}${bdg}`;
  }
  return `<div class="spell-slot occupied" data-tag-uid="${escapeHtml(card.uid)}"><article class="${cls}" data-uid="${escapeHtml(card.uid)}">${chainBadge}${ownerBadge}<button type="button" class="field-card-select" data-tag-click="${escapeHtml(card.uid)}" ${def ? `data-card-id="${escapeHtml(card.id)}"` : ''} ${isHid ? 'data-hidden="1"' : ''}>${inner}</button></article></div>`;
}

export function buildTagPromptDock(viewState, legalActions, viewerSeat, selectedCardUid) {
  const p = viewState.pending, myBoard = viewState.teams[teamOf(viewerSeat)];
  const btns = legalActions.filter((a) => ['PASS_CHAIN', 'CANCEL_PENDING', 'SKIP_PENDING', 'ACCEPT_TRIGGER', 'DECLINE_TRIGGER', 'CONTACT_FUSION', 'SELECT_OPPONENT', 'SELECT_POSITION', 'SELECT_SEARCH', 'SELECT_FUSION_MONSTER', 'SELECT_FUSION_MATERIAL', 'SELECT_RITUAL_TRIBUTE', 'ORDER_TOP_DECK', 'CANCEL_ATTACK'].includes(a.type) || (a.type === 'REPLAY_ATTACK' && a.targetUid === null));
  const chainActs = p?.type === 'CHAIN_RESPONSE' ? legalActions.filter((a) => a.type === 'ACTIVATE_EFFECT') : [];
  const allActs = [...chainActs, ...btns];

  let bannerHtml = '';
  if (p) {
    const label = p.waiting ? tr('Đang chờ kỳ thủ khác quyết định...', 'Waiting for another player...')
      : p.type === 'CHAIN_RESPONSE' ? tr('Cơ hội Phản đòn (Chain)! Kích hoạt lá úp hoặc Bỏ qua.', 'Chain Window! Activate set card or Pass.')
      : p.type === 'SELECT_TRIBUTE' ? tr(`Chọn ${p.required - (p.selectedUids?.length || 0)} Quái trên sân đội để Hiến tế.`, `Select ${p.required - (p.selectedUids?.length || 0)} monster(s) to Tribute.`)
      : p.type === 'SELECT_COST_TRIBUTE' ? tr(`Chọn ${p.count - (p.selectedUids?.length || 0)} Quái trên sân đội để Hiến tế trả chi phí.`, `Select ${p.count - (p.selectedUids?.length || 0)} monster(s) to Tribute as cost.`)
      : p.type === 'SELECT_OPP_TRIBUTE' ? tr(`Chọn ${p.required - (p.selectedUids?.length || 0)} Quái ĐỐI THỦ để Hiến tế.`, `Select ${p.required - (p.selectedUids?.length || 0)} OPPONENT monster(s) to Tribute.`)
      : p.type === 'SELECT_RITUAL_TRIBUTE' ? tr(`Hiến tế Nghi lễ (${p.currentLevel || 0}/${p.requiredLevel || 0}):`, `Ritual Tribute (${p.currentLevel || 0}/${p.requiredLevel || 0}):`)
      : p.type === 'CONFIRM_TRIGGER' ? tr(`Kích hoạt hiệu ứng của "${getCardName(getCardDef(p.trigger?.cardId))}"?`, `Activate "${getCardName(getCardDef(p.trigger?.cardId))}"?`)
      : p.type === 'ORDER_TOP_DECK' ? tr('Xếp lại thứ tự 2 lá đỉnh Bộ bài:', 'Reorder top 2 cards of Deck:')
      : p.type === 'ROLL_DICE' ? tr('Tung xúc xắc 6 mặt để giải quyết hiệu ứng!', 'Roll the 6-sided die to resolve the effect!')
      : p.type === 'BATTLE_REPLAY' ? tr('Đánh lại (Battle Replay): chọn mục tiêu mới hoặc Hủy.', 'Battle Replay: select new target or Cancel.')
      : p.type === 'SELECT_TARGET' ? tr('Chọn mục tiêu phát sáng trên sân hoặc Mộ.', 'Select a highlighted target.')
      : p.type === 'SELECT_OPPONENT' ? tr('Chọn đối thủ nhận sát thương hiệu ứng:', 'Choose opponent for effect damage:')
      : p.type === 'SELECT_POSITION' ? tr('Chọn thế Triệu hồi / Đổi thế:', 'Choose Battle Position:')
      : p.type === 'SELECT_FUSION_MONSTER' ? tr('Chọn Quái Dung Hợp từ Bộ bài Phụ:', 'Select Fusion Monster:')
      : p.type === 'SELECT_FUSION_MATERIAL' ? tr('Chọn Nguyên liệu Dung Hợp:', 'Select Fusion Material:')
      : p.type === 'SELECT_SEARCH' ? tr('Chọn lá bài tìm từ Bộ bài:', 'Choose a card from Deck:')
      : p.type === 'DISCARD_HAND_LIMIT' || p.type === 'SELECT_COST_DISCARD' || p.type === 'SELECT_EFFECT_DISCARD' ? tr(`Chọn ${p.count || 1} lá trên tay để bỏ.`, `Discard ${p.count || 1} card(s) from hand.`)
      : '';
    if (label) bannerHtml = `<section class="banner warn">${escapeHtml(label)}</section>`;
  }

  let lockNote = '';
  const selSet = myBoard.spells.find((s) => s && !s.faceUp && s.uid === selectedCardUid);
  if (selSet && !legalActions.some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === selSet.uid)) {
    const chk = inspectTagSetCardUsability(viewState, viewerSeat, selSet, { inChain: p?.type === 'CHAIN_RESPONSE', ...(p?.context || {}) });
    if (!chk.usable && chk.reason) lockNote = `<section class="banner">${escapeHtml(chk.reason)}</section>`;
  }

  const fmt = (a) => {
    if (a.type === 'ACTIVATE_EFFECT') { const c = myBoard.spells.find((s) => s && s.uid === a.cardUid) || myBoard.monsters.find((m) => m && m.uid === a.cardUid) || viewState.players[viewerSeat]?.hand?.find((h) => h && h.uid === a.cardUid); return `${tr('Phản đòn', 'Chain')}: ${c ? getCardName(getCardDef(c.id)) : tr('Lá bài', 'Card')}`; }
    if (a.type === 'CONTACT_FUSION') { const ex = viewState.players[viewerSeat]?.extra?.find((e) => e.uid === a.fusionUid); return `${tr('Hợp thể Liên kết', 'Contact Fusion')}: ${ex ? getCardName(getCardDef(ex.id)) : 'Extra'}`; }
    if (a.type === 'ACCEPT_TRIGGER') return tr('Kích hoạt hiệu ứng', 'Activate Effect');
    if (a.type === 'DECLINE_TRIGGER') return tr('Không kích hoạt', 'Decline');
    if (a.type === 'SELECT_RITUAL_TRIBUTE') { const c = p?.candidates?.find((x) => x.uid === a.tributeUid); return `${getCardName(getCardDef(c?.id))} (Lv${c?.level || 0})`; }
    if (a.type === 'ORDER_TOP_DECK') return a.order === 'swap' ? tr('Đổi chỗ 2 lá đỉnh', 'Swap Top 2') : tr('Giữ nguyên thứ tự', 'Keep Order');
    if (a.type === 'REPLAY_ATTACK') return `${tr('Đánh trực tiếp', 'Direct')} → ${TAG_SEAT_LABELS[a.targetPlayer]}`;
    if (a.type === 'CANCEL_ATTACK') return tr('Hủy đòn đánh', 'Cancel Attack');
    if (a.type === 'SELECT_OPPONENT') return `${TAG_SEAT_LABELS[a.targetPlayer]} (${viewState.players[a.targetPlayer]?.lp} LP)`;
    if (a.type === 'SELECT_POSITION') return a.position === 'ATK' ? tr('Thế CÔNG', 'ATK') : a.position === 'DEF' ? tr('Thế THỦ', 'DEF') : tr('Úp THỦ', 'Set');
    if (a.type === 'SELECT_FUSION_MONSTER') return getCardName(getCardDef(p?.candidates?.find((c) => c.uid === a.fusionUid)?.id));
    if (a.type === 'SELECT_FUSION_MATERIAL') return getCardName(getCardDef(p?.candidates?.find((c) => c.uid === a.materialUid)?.id));
    if (a.type === 'SELECT_SEARCH') return getCardName(getCardDef(p?.candidates?.find((c) => c.uid === a.cardUid)?.id));
    if (a.type === 'PASS_CHAIN') return tr('Bỏ qua chuỗi', 'Pass Chain');
    if (a.type === 'CANCEL_PENDING') return tr('Hủy', 'Cancel');
    if (a.type === 'SKIP_PENDING') return tr('Bỏ qua', 'Skip');
    return a.type;
  };
  const graveTgtCount = p?.type === 'SELECT_TARGET' && !p.waiting
    ? legalActions.filter((a) => a.type === 'SELECT_TARGET' && viewState.players.some((pl) => (pl.grave || []).some((c) => c.uid === a.targetUid))).length
    : 0;
  const graveBtnHtml = graveTgtCount > 0 ? `<button type="button" class="btn btn-gold quick-act-btn" data-tag-nav="open-grave-picker">${tr(`Chọn Mộ mục tiêu (${graveTgtCount})`, `Choose GY Target (${graveTgtCount})`)}</button>` : '';
  const btnsHtml = (allActs.length || graveBtnHtml) ? `<div class="quick-action-bar">${graveBtnHtml}${allActs.map((a, i) => `<button type="button" class="btn ${a.type === 'ACTIVATE_EFFECT' || a.type === 'SELECT_OPPONENT' ? 'btn-gold' : 'btn-bronze'} quick-act-btn" data-tag-act="${i}">${escapeHtml(fmt(a))}</button>`).join('')}</div>` : '';
  return { actions: allActs, html: bannerHtml + lockNote + btnsHtml };
}

export function isTagViewerInControl(viewState, legalActions, viewerSeat) {
  if (!viewState || viewState.winner !== null) return false;
  const p = viewState.pending;
  if (p) {
    if (p.waiting) return false;
    if (p.type === 'CHAIN_RESPONSE') {
      return p.respondingTeam === teamOf(viewerSeat) && (legalActions || []).some((a) => a.type === 'ACTIVATE_EFFECT' || a.type === 'PASS_CHAIN');
    }
    return p.player === viewerSeat;
  }
  return viewState.active === viewerSeat;
}

export function formatTagLiveAction(maskedEvents, viewState) {
  const actorSeat = viewState?.pending && !viewState.pending.waiting
    ? (typeof viewState.pending.player === 'number' ? viewState.pending.player : viewState.active)
    : (viewState?.active ?? 0);
  const whoOf = (s) => {
    const idx = typeof s === 'number' ? s : actorSeat;
    const pl = viewState?.players?.[idx];
    return pl ? `${TAG_SEAT_LABELS[idx]} · ${pl.name}` : TAG_SEAT_LABELS[idx] || '';
  };
  for (let i = (maskedEvents?.length || 0) - 1; i >= 0; i--) {
    const ev = maskedEvents[i];
    if (!ev?.type) continue;
    const who = whoOf(ev.player ?? ev.active);
    if (ev.type === 'ATTACK_DECLARED') return tr(`${who} tuyên bố tấn công!`, `${who} declares an attack!`);
    if (ev.type === 'DICE_ROLLED') return tr(`${who} tung ${getCardName(getCardDef(ev.cardId))} ra ${ev.roll} (${ev.delta >= 0 ? '+' : ''}${ev.delta} ATK/DEF)`, `${who} rolls ${ev.roll} on ${getCardName(getCardDef(ev.cardId))} (${ev.delta >= 0 ? '+' : ''}${ev.delta} ATK/DEF)`);
    if (ev.type === 'CARD_ACTIVATED' && ev.cardId) return tr(`${who} kích hoạt ${getCardName(getCardDef(ev.cardId))}`, `${who} activates ${getCardName(getCardDef(ev.cardId))}`);
    if (ev.type === 'MONSTER_SUMMONED') {
      if (ev.faceUp === false || ev.position === 'SET' || !ev.cardId) return tr(`${who} úp 1 Quái vật`, `${who} sets a monster`);
      return tr(`${who} triệu hồi ${getCardName(getCardDef(ev.cardId))}`, `${who} summons ${getCardName(getCardDef(ev.cardId))}`);
    }
    if (ev.type === 'CARD_SET' || ev.type === 'MONSTER_SET' || ev.type === 'SPELL_TRAP_SET') {
      return tr(`${who} úp 1 lá bài`, `${who} sets a card`);
    }
    if (ev.type === 'MONSTER_FLIPPED' && ev.cardId) return tr(`${who} lật ${getCardName(getCardDef(ev.cardId))}`, `${who} flips ${getCardName(getCardDef(ev.cardId))}`);
    if (ev.type === 'POSITION_CHANGED') return tr(`${who} đổi thế chiến đấu`, `${who} changes battle position`);
    if (ev.type === 'CARD_DRAWN') return tr(`${who} rút 1 lá bài`, `${who} draws a card`);
    if (ev.type === 'CARD_SEARCHED') return tr(`${who} tìm 1 lá bài từ Bộ`, `${who} searches a card`);
    if (ev.type === 'PHASE_CHANGE') return tr(`${who} vào pha ${getPhaseLabel(ev.phase)}`, `${who} enters ${getPhaseLabel(ev.phase)}`);
    if (ev.type === 'TURN_START') return tr(`Bắt đầu lượt của ${whoOf(ev.active)}`, `${whoOf(ev.active)}'s turn begins`);
  }
  return tr(`Đang lượt của ${whoOf(actorSeat)} · chờ hành động...`, `${whoOf(actorSeat)}'s turn · waiting for action...`);
}

export function renderTagWatchDock({ viewState, activeSeat, liveActionText }) {
  const pl = viewState.players[activeSeat] || viewState.players[viewState.active];
  const count = pl.hand?.length || 0;
  const shown = Math.min(count, 8);
  const backs = Array.from({ length: shown }, () => `<span class="tag-watch-card-back" aria-hidden="true">${createCardBackSvg('opp', 'tag-watch-back-svg')}</span>`).join('');
  const extra = count > 8 ? `<span class="tag-watch-more">+${count - 8}</span>` : '';
  const actionTxt = liveActionText || formatTagLiveAction([], viewState);
  return `<div class="tag-turn-watch-bar imperial-panel is-opp">
    <div class="tag-watch-info">
      <div class="tag-watch-head">
        <span class="tag-seat-chip">${escapeHtml(TAG_SEAT_LABELS[pl.seat])}</span>
        <strong class="tag-watch-name">${escapeHtml(pl.name)}</strong>
        <span class="tag-watch-phase">${escapeHtml(getPhaseLabel(viewState.phase))}</span>
      </div>
      <div class="tag-live-action-text" id="tag-live-action">${escapeHtml(actionTxt)}</div>
    </div>
    <div class="tag-watch-hand" data-active-hand="${pl.seat}" aria-label="${escapeHtml(tr(`Bài trên tay ${TAG_SEAT_LABELS[pl.seat]}: ${count} lá úp`, `${TAG_SEAT_LABELS[pl.seat]} hand: ${count} hidden`))}">
      ${backs}${extra}<span class="count-badge tag-watch-count">${tr(`${count} lá úp`, `${count} hidden`)}</span>
    </div>
  </div>`;
}
