// Hộp thoại Pop-up giữa sân hỏi kích hoạt kỹ năng Phép / Bẫy / Quái (phong cách Power of Chaos · Mỹ thuật Hoàng Triều)

import { getCardDef } from '../data/cards.js';
import { getCardDisplay, getCardName, getCardTypeLabelL, tr } from '../i18n.js';
import { attachCardArt, createDongSonEmblemSvg, escapeHtml, getCardFrameClass } from './cardview.js';
import { playerName, safeCardName } from './log.js';

function getSpeedOfAction(def, effectIndex) {
  const eff = effectIndex >= 0 ? (def?.effects || [])[effectIndex] : null;
  if (Number.isFinite(eff?.speed)) return eff.speed;
  if (def?.kind === 'trap') return (def.sub || []).includes('counter') ? 3 : 2;
  return def?.kind === 'spell' && (def.sub || []).includes('quick') ? 2 : 1;
}

const SEAT_TAGS = Object.freeze(['1A', '2A', '1B', '2B']);
function actorLabel(actor, viewer, is2v2 = false) {
  if (actor === viewer) return tr('Bạn', 'You');
  const tag = is2v2 && SEAT_TAGS[actor] ? ` (${SEAT_TAGS[actor]})` : '';
  if (is2v2 && (actor % 2) === (viewer % 2)) return `${tr('Đồng đội', 'Your ally')}${tag}`;
  return `${tr('Đối thủ', 'Your opponent')}${tag}`;
}

export function describeChainPromptHeadline(viewState, viewer, { is2v2 = false } = {}) {
  const ctx = viewState.pending?.context || {};
  const chain = viewState.chain || [];
  if (chain.length > 0) {
    const top = chain[chain.length - 1];
    const who = actorLabel(top.player, viewer, is2v2);
    const cName = escapeHtml(safeCardName(top.cardId));
    return {
      headline: tr(
        `${who} vừa kích hoạt <span class="pop-hi">${cName}</span> (Mắt xích #${top.linkNumber}).`,
        `${who} activated <span class="pop-hi">${cName}</span> (Link #${top.linkNumber}).`
      ),
      question: tr('Kích hoạt hiệu ứng để nối chuỗi phản đòn?', 'Activate a card effect to chain?')
    };
  }
  if (ctx.event === 'SUMMON') {
    const who = actorLabel(ctx.summonPlayer, viewer, is2v2);
    return {
      headline: tr(`${who} vừa <span class="pop-hi">triệu hồi</span> tướng lên sân.`, `${who} succeeded in <span class="pop-hi">summoning</span> a monster.`),
      question: tr('Kích hoạt hiệu ứng của một lá bài?', 'Activate the effect of a card?')
    };
  }
  if (ctx.event === 'ATTACK') {
    const who = actorLabel(ctx.attackerPlayer, viewer, is2v2);
    if (ctx.direct) {
      return {
        headline: tr(`${who} tuyên bố <span class="pop-hi">tấn công trực tiếp</span>!`, `${who} declared a <span class="pop-hi">direct attack</span>!`),
        question: tr('Kích hoạt hiệu ứng Phép / Bẫy / Kỹ năng?', 'Activate the effect of a card?')
      };
    }
    return {
      headline: tr(`${who} tuyên bố <span class="pop-hi">tấn công</span>!`, `${who} declared an <span class="pop-hi">attack</span>!`),
      question: tr('Kích hoạt hiệu ứng phản công?', 'Activate the effect of a card?')
    };
  }
  return {
    headline: tr('Có lá bài đủ điều kiện <span class="pop-hi">kích hoạt</span> lúc này.', 'A card effect is ready to <span class="pop-hi">activate</span> now.'),
    question: tr('Kích hoạt hiệu ứng của lá bài?', 'Activate the effect of a card?')
  };
}

export function describeTriggerPromptHeadline(trigger) {
  const def = getCardDef(trigger?.cardId);
  const eff = trigger?.effectIndex >= 0 ? (def?.effects || [])[trigger.effectIndex] : null;
  const cName = escapeHtml(def ? getCardName(def) : safeCardName(trigger?.cardId));
  const on = eff?.on || '';
  const map = {
    normalSummon: [
      `Tướng <span class="pop-hi">${cName}</span> vừa triệu hồi thành công.`,
      `<span class="pop-hi">${cName}</span> was successfully summoned.`
    ],
    specialSummon: [
      `Tướng <span class="pop-hi">${cName}</span> vừa xuất trận đặc biệt.`,
      `<span class="pop-hi">${cName}</span> was Special Summoned.`
    ],
    fusionSummon: [
      `Hợp thể thành công <span class="pop-hi">${cName}</span>!`,
      `Successfully Fusion Summoned <span class="pop-hi">${cName}</span>!`
    ],
    ritualSummon: [
      `Nghi lễ triệu hồi thành công <span class="pop-hi">${cName}</span>!`,
      `Successfully Ritual Summoned <span class="pop-hi">${cName}</span>!`
    ],
    flip: [
      `<span class="pop-hi">${cName}</span> vừa được lật ngửa!`,
      `<span class="pop-hi">${cName}</span> was flipped face-up!`
    ],
    destroyed: [
      `<span class="pop-hi">${cName}</span> vừa bị tiêu diệt!`,
      `<span class="pop-hi">${cName}</span> was destroyed!`
    ],
    battleDestroy: [
      `<span class="pop-hi">${cName}</span> vừa hạ gục tướng địch!`,
      `<span class="pop-hi">${cName}</span> destroyed an enemy monster in battle!`
    ],
    battleDamage: [
      `<span class="pop-hi">${cName}</span> vừa gây sát thương chiến đấu!`,
      `<span class="pop-hi">${cName}</span> inflicted battle damage!`
    ],
    standby: [
      `Pha Chuẩn Bị — kỹ năng <span class="pop-hi">${cName}</span> sẵn sàng.`,
      `Standby Phase — <span class="pop-hi">${cName}</span> is ready.`
    ]
  };
  const pair = map[on] || [
    `Kỹ năng của <span class="pop-hi">${cName}</span> đã đủ điều kiện.`,
    `The effect of <span class="pop-hi">${cName}</span> can now be used.`
  ];
  return {
    headline: tr(pair[0], pair[1]),
    question: tr('Bạn có muốn kích hoạt kỹ năng này?', 'Activate this card effect?')
  };
}

function buildChainStripHtml(links, is2v2 = false) {
  if (!links || links.length === 0) return '';
  const items = links.map((lk) => {
    const who = is2v2 && SEAT_TAGS[lk.player] ? SEAT_TAGS[lk.player] : playerName(lk.player);
    return `<span class="pop-chain-chip${lk.negated ? ' negated' : ''}">#${lk.linkNumber} ${escapeHtml(safeCardName(lk.cardId))} <small>(${escapeHtml(who)})</small></span>`;
  }).join('<span class="pop-chain-arrow" aria-hidden="true">→</span>');
  return `<div class="pop-chain-strip" aria-label="${tr('Chuỗi hiện tại', 'Current Chain')}">${items}</div>`;
}

function createCardPreviewNode(def, uid, speed, onHover, onClick) {
  const disp = getCardDisplay(def);
  const el = document.createElement(onClick ? 'button' : 'div');
  if (onClick) el.type = 'button';
  el.className = `pop-card-chip ${getCardFrameClass(def)}${onClick ? ' clickable' : ''}`;
  const kindMeta = def ? getCardTypeLabelL(def) : '';
  const speedTag = speed ? `${tr('Tốc độ', 'Spd')} ${speed}` : '';
  el.innerHTML = `
    <span class="pop-card-thumb">${createDongSonEmblemSvg(def)}</span>
    <span class="pop-card-info">
      <strong>${escapeHtml(disp?.name || tr('Lá bài', 'Card'))}</strong>
      <small>${escapeHtml([kindMeta, speedTag].filter(Boolean).join(' · '))}</small>
    </span>`;
  attachCardArt(el.querySelector('.pop-card-thumb'), def);
  if (onHover && uid) el.addEventListener('mouseenter', () => onHover(uid));
  if (onClick) el.addEventListener('click', onClick);
  return el;
}

function appendYesNoRow(box, { yesLabel, noLabel, onYes, onNo }) {
  const row = document.createElement('div');
  row.className = 'pop-yesno-row';
  const yesBtn = document.createElement('button');
  yesBtn.type = 'button';
  yesBtn.className = 'pop-brush-btn pop-yes';
  yesBtn.innerHTML = `<span class="pop-brush-main">${escapeHtml(yesLabel)}</span>`;
  yesBtn.addEventListener('click', onYes);

  const noBtn = document.createElement('button');
  noBtn.type = 'button';
  noBtn.className = 'pop-brush-btn pop-no';
  noBtn.innerHTML = `<span class="pop-brush-main">${escapeHtml(noLabel)}</span>`;
  noBtn.addEventListener('click', onNo);

  row.appendChild(yesBtn);
  row.appendChild(noBtn);
  box.appendChild(row);
}

export function renderTriggerEffectPopup(panel, trigger, acceptAct, declineAct, handlers) {
  const def = getCardDef(trigger?.cardId);
  const { headline, question } = describeTriggerPromptHeadline(trigger);
  const box = document.createElement('div');
  box.className = 'effect-popup-frame';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', tr('Hỏi kích hoạt kỹ năng', 'Effect Activation Prompt'));
  box.innerHTML = `<div class="effect-popup-inner"><p class="pop-headline">${headline}</p><p class="pop-question">${escapeHtml(question)}</p></div>`;

  const inner = box.querySelector('.effect-popup-inner');
  if (def) {
    const previewWrap = document.createElement('div');
    previewWrap.className = 'pop-preview-row';
    previewWrap.appendChild(createCardPreviewNode(def, trigger.cardUid, trigger.speed, handlers.onSelectCard, null));
    inner.appendChild(previewWrap);
  }
  appendYesNoRow(inner, {
    yesLabel: tr('CÓ', 'YES'),
    noLabel: tr('KHÔNG', 'NO'),
    onYes: () => { if (acceptAct) handlers.onAction(acceptAct); },
    onNo: () => { if (declineAct) handlers.onAction(declineAct); }
  });
  panel.appendChild(box);
}

export function renderChainEffectPopup(panel, viewState, activateActs, passAct, viewer, findCardIdFn, handlers, { is2v2 = false } = {}) {
  const links = viewState.chain?.length > 0 ? viewState.chain : (viewState.resolvingChain || []);
  const { headline, question } = describeChainPromptHeadline(viewState, viewer, { is2v2 });
  const resolved = activateActs.map((act) => {
    const def = getCardDef(findCardIdFn(viewState, viewer, act.cardUid, handlers.searchCardMap));
    return { act, def, speed: getSpeedOfAction(def, act.effectIndex) };
  });

  const box = document.createElement('div');
  box.className = 'effect-popup-frame';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', tr('Hỏi kích hoạt Phép, Bẫy hoặc kỹ năng', 'Activate Card Effect Prompt'));
  box.innerHTML = `<div class="effect-popup-inner">${buildChainStripHtml(links, is2v2)}<p class="pop-headline">${headline}</p><p class="pop-question">${escapeHtml(question)}</p></div>`;
  const inner = box.querySelector('.effect-popup-inner');

  const renderConfirmStep = () => {
    inner.querySelector('.pop-dynamic-area')?.remove();
    const area = document.createElement('div');
    area.className = 'pop-dynamic-area';
    if (resolved.length === 1 && resolved[0].def) {
      const wrap = document.createElement('div');
      wrap.className = 'pop-preview-row';
      wrap.appendChild(createCardPreviewNode(resolved[0].def, resolved[0].act.cardUid, resolved[0].speed, handlers.onSelectCard, null));
      area.appendChild(wrap);
    } else if (resolved.length > 1) {
      const hint = document.createElement('p');
      hint.className = 'pop-multi-hint';
      hint.textContent = tr(`Có ${resolved.length} lá bài sẵn sàng kích hoạt — bấm CÓ để chọn lá.`, `${resolved.length} cards ready to activate — choose YES to pick.`);
      area.appendChild(hint);
    }
    appendYesNoRow(area, {
      yesLabel: tr('CÓ', 'YES'),
      noLabel: tr('KHÔNG', 'NO'),
      onYes: () => {
        if (resolved.length === 1) handlers.onAction(resolved[0].act);
        else renderPickCardStep();
      },
      onNo: () => { if (passAct) handlers.onAction(passAct); }
    });
    inner.appendChild(area);
  };

  const renderPickCardStep = () => {
    inner.querySelector('.pop-dynamic-area')?.remove();
    const area = document.createElement('div');
    area.className = 'pop-dynamic-area';
    const list = document.createElement('div');
    list.className = 'pop-pick-grid';
    for (const item of resolved) {
      list.appendChild(createCardPreviewNode(item.def, item.act.cardUid, item.speed, handlers.onSelectCard, () => handlers.onAction(item.act)));
    }
    area.appendChild(list);
    const backRow = document.createElement('div');
    backRow.className = 'pop-back-row';
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn-bronze prompt-btn';
    backBtn.textContent = tr('← Quay lại', '← Back');
    backBtn.addEventListener('click', renderConfirmStep);
    backRow.appendChild(backBtn);
    if (passAct) {
      const skipBtn = document.createElement('button');
      skipBtn.type = 'button';
      skipBtn.className = 'btn btn-danger prompt-btn';
      skipBtn.textContent = tr('Không kích hoạt', 'Do Not Activate');
      skipBtn.addEventListener('click', () => handlers.onAction(passAct));
      backRow.appendChild(skipBtn);
    }
    area.appendChild(backRow);
    inner.appendChild(area);
  };

  renderConfirmStep();
  panel.appendChild(box);
}

export function renderChainStatusStrip(panel, links) {
  if (!links || links.length === 0) return;
  const box = document.createElement('div');
  box.className = 'chain-status-strip imperial-panel';
  box.innerHTML = `<span class="chain-strip-title">${tr(`Chuỗi (${links.length})`, `Chain (${links.length})`)}</span>${buildChainStripHtml(links)}`;
  panel.appendChild(box);
}
