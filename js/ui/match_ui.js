// Giao diện trận đấu BO3: chọn lời thoại đối thủ theo sự kiện, tỉ số & modal chuyển ván

import { ARCHETYPE_LABELS, getCardDef } from '../data/cards.js';
import { getCardName, getCardTypeLabelL, getLangToggleLabel, getOpponentDisplay, isEn, tr } from '../i18n.js';
import { escapeHtml } from './cardview.js';

export function pickOpponentLineKey(events, state, currentKey = 'intro') {
  if (state?.winner === 0) return 'lose';
  if (state?.winner === 1) return 'win';

  const list = Array.isArray(events) ? events : [];
  let key = null;
  let priority = 0;

  const setKey = (prio, nextKey) => {
    if (prio > priority) {
      priority = prio;
      key = nextKey;
    }
  };

  for (const ev of list) {
    if (!ev || ev.player !== 1) continue;
    if (ev.type === 'MONSTER_SUMMONED') {
      const def = getCardDef(ev.cardId);
      const subs = def?.sub || [];
      if (def && (def.level >= 6 || subs.includes('fusion') || subs.includes('ritual'))) {
        setKey(5, 'summonBoss');
      }
    } else if (ev.type === 'CARD_ACTIVATED') {
      const def = getCardDef(ev.cardId);
      if (def?.kind === 'trap') setKey(4, 'trap');
    } else if (ev.type === 'ATTACK_DECLARED') {
      setKey(3, 'attack');
    } else if (ev.type === 'LP_CHANGED' && ev.delta < 0) {
      setKey(2, state.players[1].lp <= 2000 ? 'lowLp' : 'takeDamage');
    } else if (ev.type === 'CARD_DRAWN') {
      setKey(1, 'draw');
    }
  }

  if (key) return key;
  if (state?.players?.[1]?.lp <= 2000) return 'lowLp';
  return currentKey;
}

export function formatMatchScore(match, oppName = tr('Đối thủ', 'Opponent')) {
  if (!match) return '';
  const total = match.isBestOfThree ? 3 : 1;
  const gameNum = Math.min(match.gameNumber || 1, total);
  const label = match.isBestOfThree ? 'BO3' : tr('Đơn', 'Single');
  const archId = match.lockedArchetypeId || match.aiDeck?.archetypeId;
  const archLbl = archId && ARCHETYPE_LABELS[archId] ? ` · ${isEn() ? ARCHETYPE_LABELS[archId].en : ARCHETYPE_LABELS[archId].vi}` : '';
  return tr(
    `${label} · Ván ${gameNum}/${total} · Bạn ${match.scores[0]} - ${match.scores[1]} ${oppName}${archLbl}`,
    `${label} · Game ${gameNum}/${total} · You ${match.scores[0]} - ${match.scores[1]} ${oppName}${archLbl}`
  );
}

export function renderMatchModal(modalEl, ctx, handlers) {
  if (!modalEl || !ctx?.match) return;
  const { match, lastWinner, opponent, aiSideSwapped, rewards, surrendered } = ctx;
  const oppName = getOpponentDisplay(opponent)?.name || tr('Đối thủ', 'Opponent');
  const finished = match.matchWinner !== null;

  const gameOutcome = lastWinner === 0
    ? { label: tr('Bạn thắng ván đấu!', 'You won the game!'), cls: 'win' }
    : lastWinner === 1
      ? { label: surrendered ? tr('Bạn đã đầu hàng ván này — có thể đổi bài Dự bị hoặc vào ván kế!', 'You surrendered this game — swap Side Deck or continue to the next BO3 game!') : tr(`${oppName} thắng ván đấu`, `${oppName} won the game`), cls: 'lose' }
      : { label: tr('Ván đấu hòa', 'Game ended in a draw'), cls: 'draw' };

  const matchBanner = finished
    ? (match.matchWinner === 0
      ? `<div class="match-result-banner win">${tr(`Đại Thắng Hoàng Triều! Bạn đã đánh bại ${escapeHtml(oppName)} chung cuộc (${match.scores[0]}–${match.scores[1]}).`, `Imperial Victory! You defeated ${escapeHtml(oppName)} (${match.scores[0]}–${match.scores[1]}).`)}</div>`
      : `<div class="match-result-banner lose">${tr(`Thất Bại Chung Cuộc — ${escapeHtml(oppName)} đã thắng trận BO3 (${match.scores[0]}–${match.scores[1]}).`, `Match Defeat — ${escapeHtml(oppName)} won the BO3 match (${match.scores[0]}–${match.scores[1]}).`)}</div>`)
    : `<div class="match-result-banner ${gameOutcome.cls}">${escapeHtml(gameOutcome.label)}</div>`;

  let hintHtml = '';
  let actionsHtml = '';

  if (finished) {
    actionsHtml = `
      <button type="button" class="btn btn-gold" data-match="rematch">${tr('Đấu lại BO3', 'Rematch BO3')}</button>
      <button type="button" class="btn btn-bronze" data-match="menu">${tr('Về Menu', 'Main Menu')}</button>`;
  } else {
    const sideBtn = `<button type="button" class="btn btn-bronze" data-match="side">${tr('Đổi bài Dự bị (Side Deck)', 'Side Deck Swap')}</button>`;
    const menuBtn = `<button type="button" class="btn btn-bronze" data-match="menu">${tr('Về Menu', 'Main Menu')}</button>`;
    if (match.nextStarterChooser === 0) {
      hintHtml = `<p class="muted small">${tr('Theo luật BO3, người thua ván trước được quyền chọn đi trước hoặc đi sau ở ván kế tiếp.', 'By BO3 rules, the loser of the previous game chooses to go first or second next.')}</p>`;
      actionsHtml = `${sideBtn}
        <button type="button" class="btn btn-gold" data-match="next-0">${tr('Ván kế: Đi trước', 'Next Game: Go First')}</button>
        <button type="button" class="btn btn-vermilion" data-match="next-1">${tr('Ván kế: Đi sau', 'Next Game: Go Second')}</button>${menuBtn}`;
    } else if (match.nextStarterChooser === 1) {
      hintHtml = `<p class="muted small">${tr(`${escapeHtml(oppName)} thua ván trước và chọn <strong>đi trước</strong> ở ván kế tiếp.`, `${escapeHtml(oppName)} lost the last game and chooses to go <strong>first</strong> next.`)}</p>`;
      actionsHtml = `${sideBtn}
        <button type="button" class="btn btn-gold" data-match="next-1">${tr('Vào ván tiếp theo', 'Start Next Game')}</button>${menuBtn}`;
    } else {
      hintHtml = `<p class="muted small">${tr('Ván trước kết thúc hòa — hai bên sẽ tung đồng xu lại để định lượt ván kế tiếp.', 'The previous game was a draw — flip the coin again for the next game.')}</p>`;
      actionsHtml = `${sideBtn}
        <button type="button" class="btn btn-gold" data-match="coin-next">${tr('Tung đồng xu ván kế', 'Flip Coin for Next Game')}</button>${menuBtn}`;
    }
  }

  const swapNote = !finished && aiSideSwapped
    ? `<p class="muted small">${tr(`${escapeHtml(oppName)} đã điều chỉnh Bộ bài Dự bị cho ván kế tiếp.`, `${escapeHtml(oppName)} adjusted their Side Deck for the next game.`)}</p>`
    : '';

  const rewardsHtml = match.matchWinner === 0 && Array.isArray(rewards) && rewards.length > 0
    ? `<section class="reward-pack" aria-label="${tr('Phần thưởng chiến thắng', 'Victory rewards')}">
        <h3 class="reward-pack-title">${tr(`Phần Thưởng Chiến Thắng — Mở ${rewards.length} Lá Mới!`, `Victory Rewards — ${rewards.length} Unlocked Cards!`)}</h3>
        <div class="reward-pack-grid">${rewards.map((item) => {
          const def = getCardDef(item.cardId);
          if (!def) return '';
          const statTxt = def.questionStats ? '?/?' : `${def.atk}/${def.def}`;
          const meta = def.kind === 'monster' ? `${tr('Cấp', 'Lv.')} ${def.level || 0} · ${statTxt}` : getCardTypeLabelL(def);
          const tag = item.isNew
            ? `<span class="reward-new-tag">${tr('MỚI!', 'NEW!')}</span>`
            : `<span class="reward-owned-tag">${tr('Sở hữu', 'Owned')} ×${item.newCount}</span>`;
          return `<article class="reward-card-tile">
            <div class="reward-card-head"><strong>${escapeHtml(getCardName(def))}</strong>${tag}</div>
            <span class="reward-card-meta">${escapeHtml(meta)}</span>
          </article>`;
        }).join('')}</div>
      </section>`
    : '';

  const title = finished ? tr('Kết Quả Trận Đấu BO3', 'BO3 Match Results') : tr(`Kết Thúc Ván ${Math.max(1, match.gameNumber - 1)}`, `End of Game ${Math.max(1, match.gameNumber - 1)}`);

  modalEl.classList.remove('hidden');
  modalEl.onclick = null;
  modalEl.innerHTML = `
    <div class="modal-box imperial-panel match-modal-box" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="modal-head">
        <h2>${escapeHtml(title)}</h2>
        <div class="deck-toolbar-group">
          <button type="button" class="btn btn-gold lang-toggle-btn" data-match="lang">${getLangToggleLabel()}</button>
          <span class="pill">${escapeHtml(match.isBestOfThree ? tr('Thể thức BO3', 'BO3 Format') : tr('Đấu đơn', 'Single Duel'))}</span>
        </div>
      </div>
      ${matchBanner}
      <div class="match-scoreboard" aria-label="${tr('Bảng tỉ số BO3', 'BO3 scoreboard')}">
        <div class="match-side">
          <span class="match-side-name">${tr('Bạn', 'You')}</span>
          <span class="match-score-num">${match.scores[0]}</span>
        </div>
        <div class="match-vs">—</div>
        <div class="match-side">
          <span class="match-side-name">${escapeHtml(oppName)}</span>
          <span class="match-score-num">${match.scores[1]}</span>
        </div>
      </div>
      ${hintHtml}
      ${swapNote}
      ${rewardsHtml}
      <div class="match-actions">${actionsHtml}</div>
    </div>`;

  modalEl.querySelector('[data-match="lang"]')?.addEventListener('click', () => {
    handlers.onToggleLang?.();
  });
  modalEl.querySelector('[data-match="side"]')?.addEventListener('click', () => {
    modalEl.classList.add('hidden');
    handlers.onOpenSideDeck?.();
  });
  modalEl.querySelector('[data-match="next-0"]')?.addEventListener('click', () => {
    modalEl.classList.add('hidden');
    handlers.onNextGame?.(0);
  });
  modalEl.querySelector('[data-match="next-1"]')?.addEventListener('click', () => {
    modalEl.classList.add('hidden');
    handlers.onNextGame?.(1);
  });
  modalEl.querySelector('[data-match="coin-next"]')?.addEventListener('click', () => {
    modalEl.classList.add('hidden');
    handlers.onCoinNext?.();
  });
  modalEl.querySelector('[data-match="rematch"]')?.addEventListener('click', () => {
    modalEl.classList.add('hidden');
    handlers.onRematch?.();
  });
  modalEl.querySelector('[data-match="menu"]')?.addEventListener('click', () => {
    modalEl.classList.add('hidden');
    handlers.onBackMenu?.();
  });
}

export function buildSearchCardMap(viewState, viewer) {
  const map = new Map();
  for (const c of viewState.players[viewer]?.extra || []) if (c && !c.hidden) map.set(c.uid, c.id);
  if (!viewState.pending?.waiting) {
    for (const item of viewState.pending?.candidates || []) if (item?.uid && item?.id) map.set(item.uid, item.id);
  }
  return map;
}

export function findVisibleCardByUid(viewState, viewer, uid, searchCardMap) {
  if (!uid) return null;
  if (searchCardMap?.has(uid)) return { uid, id: searchCardMap.get(uid) };
  const scan = (list) => (list || []).find((c) => c && !c.hidden && c.uid === uid) || null;
  const inHand = scan(viewState.players[viewState.pending?.player ?? viewer]?.hand);
  if (inHand) return inHand;
  for (const idx of [viewer, 1 - viewer]) {
    const p = viewState.players[idx];
    const found = scan(p?.monsters) || scan(p?.spells) || (p?.field && !p.field.hidden && p.field.uid === uid ? p.field : null) || scan(p?.grave) || scan(p?.extra);
    if (found) return found;
  }
  return null;
}
