// Từ điển nhãn tiếng Việt và bộ định dạng nhật ký sự kiện — Hào Kiệt Sử Việt

import { PHASE_LABELS, getCardDef } from '../data/cards.js';
import { maskEventsForPlayer } from '../engine/state.js';
import { getBattleStepLabel, getCardName, getLocale, getPhaseLabel, getReasonLabel, tr } from '../i18n.js';
import { renderSoloHistoryDock } from './tag_history.js';

export { PHASE_LABELS };

export const REASON_LABELS = Object.freeze({
  SURRENDER: 'Đầu hàng',
  TIMEOUT: 'Phạt câu giờ / Hết giờ thi đấu',
  TIME_LIMIT_LP: 'Hết giờ trận (50 phút) — xét điểm LP',
  LP_ZERO: 'Hết điểm gốc (LP)',
  DOUBLE_LP_ZERO: 'Cả hai cùng hết điểm gốc',
  DECK_OUT: 'Hết bài để rút',
  FIRST_TURN: 'Lượt đầu tiên không rút bài',
  HAND_LIMIT: 'Bỏ bài vượt giới hạn tay',
  DRAW_PHASE: 'Giai đoạn Rút bài',
  BATTLE: 'Giao chiến',
  TRIBUTE: 'Hiến tế',
  DIRECT_ATTACK: 'Đánh trực tiếp',
  BATTLE_DAMAGE: 'Sát thương giao chiến',
  PIERCING_DAMAGE: 'Sát thương xuyên phá',
  DEFENSE_REFLECT: 'Phản đòn phòng thủ',
  DESTROYED: 'Bị phá hủy',
  TARGET_LEFT_FIELD: 'Quái được trang bị đã rời sân',
  EFFECT_DAMAGE: 'Sát thương hiệu ứng',
  EFFECT_HEAL: 'Hồi phục hiệu ứng',
  COST: 'Chi phí kích hoạt',
  REPLACED: 'Bị thay thế',
  RESOLVED: 'Đã giải quyết',
  NEGATED: 'Bị vô hiệu hóa',
  SPECIAL_WIN: 'Điều kiện thắng đặc biệt',
  DIVINE_VICTORY: 'Thần Minh Tứ Bất Tử Hiển Linh',
  EXODIA_VICTORY: 'Hội tụ Ngũ Linh Thần Tổ',
  EXODIA_RETURN: 'Hồi tay Ngũ Linh',
  DESTINY_BOARD: 'Hoàn thành Sổ Sinh Tử (D-E-A-T-H)',
  DESTINY_BROKEN: 'Mất chữ Sổ Sinh Tử',
  EFFECT_PAY_LP: 'Trả điểm sinh lực',
  CONTACT_FUSION: 'Hợp thể Liên kết',
  SUMMON_COST: 'Trục xuất triệu hồi',
  REPLAY_CANCEL: 'Hủy khi đánh lại',
  EFFECT: 'Hiệu ứng lá bài',
  SKIPPED: 'Bỏ qua lựa chọn',
  ATTACKER_LEFT: 'Quái công rời sân',
  FLIP_SUMMON: 'Triệu hồi Lật',
  FUSION_MATERIAL: 'Nguyên liệu Dung hợp'
});

export const BATTLE_STEP_LABELS = Object.freeze({
  START: 'Bước mở đầu',
  BATTLE: 'Bước khai báo tấn công',
  DAMAGE: 'Bước tính sát thương',
  END: 'Bước kết thúc chiến đấu'
});

const OUTCOME_LABELS = Object.freeze({
  DIRECT_HIT: ['đánh trực tiếp thành công', 'direct attack landed'],
  DEFENDER_DESTROYED: ['hạ gục quái đối thủ', 'destroyed defending monster'],
  DEFENDER_PIERCED: ['hạ gục và gây sát thương xuyên phá', 'destroyed with piercing damage'],
  ATTACKER_DESTROYED: ['quái tấn công bị phá hủy', 'attacking monster destroyed'],
  DOUBLE_KO: ['cả hai quái cùng bị phá hủy', 'both monsters destroyed'],
  ATTACKER_RECOIL: ['tấn công dội ngược trừ LP bên công', 'recoil damage to attacker LP'],
  NO_EFFECT: ['bất phân thắng bại', 'no damage or destruction']
});

const SUMMON_METHOD_LABELS = Object.freeze({
  NORMAL: ['Triệu hồi Thường', 'Normal Summoned'],
  FLIP: ['Triệu hồi Lật', 'Flip Summoned'],
  FUSION: ['Triệu hồi Dung hợp', 'Fusion Summoned'],
  RITUAL: ['Triệu hồi Nghi lễ', 'Ritual Summoned'],
  SPECIAL: ['Triệu hồi Đặc biệt', 'Special Summoned']
});

export const playerName = (i) => (i === 0 ? tr('Người chơi 1', 'Player 1') : i === 1 ? tr('Người chơi 2', 'Player 2') : tr(`Kỳ thủ ${i + 1}`, `Player ${i + 1}`));
export const safeCardName = (id) => getCardName(id);
const posLabel = (pos) => (pos === 'SET' ? tr('THỦ ÚP', 'SET DEF') : pos === 'DEF' ? tr('THỦ', 'DEF') : tr('CÔNG', 'ATK'));
const zoneLabel = (zone) => (zone === 'monsters' ? tr('ô quái', 'Monster Zone') : zone === 'field' ? tr('ô Môi Trường', 'Field Zone') : tr('ô Phép/Bẫy', 'Spell/Trap Zone'));
const pairLabel = (pair, fallback) => (pair ? tr(pair[0], pair[1]) : fallback);

export function formatEvent(ev) {
  const who = typeof ev.player === 'number' ? playerName(ev.player) : '';
  const reason = getReasonLabel(ev.reason, REASON_LABELS) || '';
  switch (ev.type) {
    case 'GAME_START':
      return tr(`Bắt đầu ván đấu (hạt giống ${ev.seed}). ${playerName(ev.startingPlayer)} đi trước.`, `Duel started (seed ${ev.seed}). ${playerName(ev.startingPlayer)} goes first.`);
    case 'INITIAL_HAND_DRAWN':
      return tr(`${who} rút ${ev.count} lá khởi đầu.`, `${who} draws ${ev.count} starting cards.`);
    case 'TURN_START':
      return tr(`— Bắt đầu Lượt ${ev.turn}: ${playerName(ev.active)} —`, `— Turn ${ev.turn} begins: ${playerName(ev.active)} —`);
    case 'TURN_END':
      return tr(`Kết thúc Lượt ${ev.turn} của ${playerName(ev.active)}.`, `Turn ${ev.turn} ends for ${playerName(ev.active)}.`);
    case 'PHASE_CHANGE':
      return tr(`Chuyển sang ${ev.phase} · ${getPhaseLabel(ev.phase)}.`, `Entering ${ev.phase} · ${getPhaseLabel(ev.phase)}.`);
    case 'DRAW_SKIPPED':
      return tr(`${who} bỏ qua rút bài (${reason}).`, `${who} skips drawing (${reason}).`);
    case 'CARD_DRAWN':
      return tr(`${who} rút "${safeCardName(ev.cardId)}" (tay: ${ev.handCount}, bộ: ${ev.deckCount}).`, `${who} draws "${safeCardName(ev.cardId)}" (hand: ${ev.handCount}, deck: ${ev.deckCount}).`);
    case 'CARD_DISCARDED':
      return tr(`${who} bỏ "${safeCardName(ev.cardId)}" xuống Mộ${reason ? ` (${reason})` : ''}.`, `${who} discards "${safeCardName(ev.cardId)}" to the GY${reason ? ` (${reason})` : ''}.`);
    case 'MONSTER_SUMMONED': {
      const mLabel = pairLabel(SUMMON_METHOD_LABELS[ev.method], tr('Triệu hồi', 'Summoned'));
      const whoCard = ev.cardId ? `"${safeCardName(ev.cardId)}"` : tr('1 quái vật úp', 'a face-down monster');
      return tr(`${who} ${mLabel} ${whoCard} ở thế ${posLabel(ev.position)} (ô ${ev.slot + 1}).`, `${who} ${mLabel} ${whoCard} in ${posLabel(ev.position)} (slot ${ev.slot + 1}).`);
    }
    case 'CARD_SET': {
      const detail = ev.cardId ? ` "${safeCardName(ev.cardId)}"` : tr(' một lá bài', ' a card');
      const slotText = ev.zone === 'field' ? zoneLabel(ev.zone) : `${zoneLabel(ev.zone)} ${tr(`số ${ev.slot + 1}`, `#${ev.slot + 1}`)}`;
      return tr(`${who} úp${detail} tại ${slotText}.`, `${who} sets${detail} in ${slotText}.`);
    }
    case 'MONSTER_TRIBUTED':
      return tr(`${who} hiến tế "${safeCardName(ev.cardId)}" (ô ${ev.slot + 1}).`, `${who} Tributes "${safeCardName(ev.cardId)}" (slot ${ev.slot + 1}).`);
    case 'POSITION_CHANGED':
      return tr(`${who} đổi thế "${safeCardName(ev.cardId)}": ${posLabel(ev.from)} → ${posLabel(ev.to)}.`, `${who} switches "${safeCardName(ev.cardId)}": ${posLabel(ev.from)} → ${posLabel(ev.to)}.`);
    case 'BATTLE_STEP_CHANGE':
      return tr(`Chiến đấu: ${getBattleStepLabel(ev.step, BATTLE_STEP_LABELS)}.`, `Battle: ${getBattleStepLabel(ev.step, BATTLE_STEP_LABELS)}.`);
    case 'ATTACK_DECLARED':
      return ev.targetUid === null
        ? tr(`${who} dùng "${safeCardName(ev.attackerId)}" tấn công trực tiếp kỳ thủ đối phương!`, `${who} attacks directly with "${safeCardName(ev.attackerId)}"!`)
        : tr(`${who} dùng "${safeCardName(ev.attackerId)}" tấn công quái đối thủ!`, `${who} attacks an opposing monster with "${safeCardName(ev.attackerId)}"!`);
    case 'ATTACK_NEGATED':
      return tr(`${who} vô hiệu hóa đòn tấn công bằng "${safeCardName(ev.cardId)}"!`, `${who} negates the attack with "${safeCardName(ev.cardId)}"!`);
    case 'ATTACK_CANCELLED':
      return tr(`Đòn tấn công của ${who} bị hủy (${reason}).`, `${who}'s attack was cancelled (${reason}).`);
    case 'MONSTER_FLIPPED':
      return tr(`Lật ngửa "${safeCardName(ev.cardId)}" của ${who} (${reason}).`, `${who}'s "${safeCardName(ev.cardId)}" is flipped face-up (${reason}).`);
    case 'MONSTER_DESTROYED':
      return tr(`"${safeCardName(ev.cardId)}" của ${who} bị phá hủy (${reason}).`, `${who}'s "${safeCardName(ev.cardId)}" is destroyed (${reason}).`);
    case 'SPELL_TRAP_DESTROYED':
      return tr(`Phép/Bẫy "${safeCardName(ev.cardId)}" của ${who} bị phá hủy (${reason}).`, `${who}'s Spell/Trap "${safeCardName(ev.cardId)}" is destroyed (${reason}).`);
    case 'CARD_SENT_TO_GRAVE':
      return tr(`"${safeCardName(ev.cardId)}" của ${who} gửi xuống Mộ (${reason}).`, `${who}'s "${safeCardName(ev.cardId)}" is sent to the GY (${reason}).`);
    case 'CARD_BANISHED':
      return tr(`"${safeCardName(ev.cardId)}" của ${who} bị trục xuất (${reason}).`, `${who}'s "${safeCardName(ev.cardId)}" is banished (${reason}).`);
    case 'CARD_EQUIPPED':
      return tr(`${who} trang bị "${safeCardName(ev.equipId)}" cho quái trên sân.`, `${who} equips "${safeCardName(ev.equipId)}" to a monster.`);
    case 'CARD_SEARCHED':
      return tr(`${who} tìm thấy "${safeCardName(ev.cardId)}" từ Bộ bài lên tay.`, `${who} adds "${safeCardName(ev.cardId)}" from Deck to hand.`);
    case 'SEARCH_EMPTY':
      return tr(`Hiệu ứng "${safeCardName(ev.cardId)}" đã kích hoạt nhưng không còn lá bài phù hợp trong Bộ bài.`, `"${safeCardName(ev.cardId)}" activated, but no matching card remains in the Deck.`);
    case 'STAT_MODIFIED': {
      const a = ev.atk ? `${tr('CÔNG', 'ATK')} ${ev.atk > 0 ? '+' : ''}${ev.atk}` : '';
      const d = ev.def ? `${tr('THỦ', 'DEF')} ${ev.def > 0 ? '+' : ''}${ev.def}` : '';
      return tr(`"${safeCardName(ev.cardId)}" đổi chỉ số: ${[a, d].filter(Boolean).join(', ')}.`, `"${safeCardName(ev.cardId)}" stats changed: ${[a, d].filter(Boolean).join(', ')}.`);
    }
    case 'EQUIP_DESTROYED':
      return tr(`Trang bị "${safeCardName(ev.cardId)}" của ${who} bị phá hủy (${reason}).`, `${who}'s Equip "${safeCardName(ev.cardId)}" is destroyed (${reason}).`);
    case 'CARD_ACTIVATED':
      return tr(`${who} kích hoạt "${safeCardName(ev.cardId)}" (${zoneLabel(ev.zone)}).`, `${who} activates "${safeCardName(ev.cardId)}" (${zoneLabel(ev.zone)}).`);
    case 'CHAIN_LINK_ADDED':
      return tr(`Mắt xích #${ev.linkNumber}: ${who} đưa "${safeCardName(ev.cardId)}" vào Chuỗi (Tốc độ ${ev.speed}).`, `Chain Link #${ev.linkNumber}: ${who} activates "${safeCardName(ev.cardId)}" (Speed ${ev.speed}).`);
    case 'CHAIN_PASSED':
      return tr(`${who} bỏ qua quyền đáp chuỗi.`, `${who} passes Chain response.`);
    case 'CHAIN_RESOLVING':
      return tr(`Bắt đầu giải quyết Chuỗi (${ev.length} mắt xích, ngược thứ tự).`, `Resolving Chain (${ev.length} links, LIFO).`);
    case 'CHAIN_LINK_RESOLVED':
      return tr(`Mắt xích #${ev.linkNumber} ("${safeCardName(ev.cardId)}") đã giải quyết.`, `Chain Link #${ev.linkNumber} ("${safeCardName(ev.cardId)}") resolved.`);
    case 'CHAIN_LINK_NEGATED':
      return tr(`${who} vô hiệu hóa Mắt xích #${ev.targetLinkNumber} ("${safeCardName(ev.cardId)}")!`, `${who} negates Chain Link #${ev.targetLinkNumber} ("${safeCardName(ev.cardId)}")!`);
    case 'CHAIN_LINK_FIZZLED':
      return tr(`Mắt xích #${ev.linkNumber} ("${safeCardName(ev.cardId)}") mất hiệu lực khi rời sân.`, `Chain Link #${ev.linkNumber} ("${safeCardName(ev.cardId)}") fizzled on leaving the field.`);
    case 'CHAIN_RESOLVED':
      return tr('Chuỗi hiệu ứng đã giải quyết hoàn tất.', 'Chain resolution complete.');
    case 'LP_CHANGED': {
      const sign = ev.delta > 0 ? `+${ev.delta}` : `${ev.delta}`;
      return tr(`${who} ${sign} LP (${reason}) → còn ${ev.lp.toLocaleString(getLocale())} LP.`, `${who} ${sign} LP (${reason}) → ${ev.lp.toLocaleString(getLocale())} LP.`);
    }
    case 'BATTLE_RESOLVED':
      return tr(`Kết quả giao chiến: ${pairLabel(OUTCOME_LABELS[ev.outcome], ev.outcome)}.`, `Battle result: ${pairLabel(OUTCOME_LABELS[ev.outcome], ev.outcome)}.`);
    case 'PENDING_SET':
      return formatPendingEvent(ev.pending);
    case 'PENDING_CLEARED':
      return tr('Đã hoàn tất hoặc hủy yêu cầu chờ.', 'Pending prompt resolved or cancelled.');
    case 'COIN_FLIPPED': {
      const callStr = ev.call === 'TAILS' ? tr('Sấp', 'Tails') : tr('Ngửa', 'Heads');
      const resStr = ev.result === 'TAILS' ? tr('Sấp', 'Tails') : tr('Ngửa', 'Heads');
      const won = ev.won ?? (ev.result === 'HEADS');
      return tr(`${who} tung đồng xu "${safeCardName(ev.cardId)}" (đoán ${callStr}) → ra ${resStr} (${won ? 'Đoán Đúng!' : 'Đoán Sai!'}).`, `${who} flips "${safeCardName(ev.cardId)}" (called ${callStr}) → ${resStr} (${won ? 'Correct!' : 'Wrong!'}).`);
    }
    case 'HAND_LEVEL_REDUCED':
      return tr(`${who} giảm ${ev.amount || 2} Cấp toàn bộ quái trên tay đến hết lượt.`, `${who} reduces the Level of all monsters in hand by ${ev.amount || 2} until End Phase.`);
    case 'SOUL_EXCHANGE_SET':
      return tr(`${who} kích hoạt "${safeCardName(ev.cardId)}" — khóa Pha Chiến Đấu và cho phép hiến tế quái đối thủ đã chọn.`, `${who} activates "${safeCardName(ev.cardId)}" — Battle Phase skipped, selected opponent monster may be Tributed.`);
    case 'BATTLE_PROTECT_SET':
      return tr(`${who} bảo hộ 1 quái trên sân khỏi bị phá hủy trong chiến đấu nhờ "${safeCardName(ev.cardId)}".`, `${who} protects a monster from battle destruction with "${safeCardName(ev.cardId)}".`);
    case 'DICE_ROLLED': {
      const perPip = ev.perPip || 100, sign = ev.delta >= 0 ? '+' : '';
      return tr(`${who} tung xúc xắc "${safeCardName(ev.cardId)}" ra ${ev.roll} (${ev.roll} × ${perPip} = ${sign}${ev.delta} ATK/DEF).`, `${who} rolled ${ev.roll} for "${safeCardName(ev.cardId)}" (${ev.roll} × ${perPip} = ${sign}${ev.delta} ATK/DEF).`);
    }
    case 'DESTINY_LETTER_PLACED':
      return tr(`${who} khắc "${safeCardName(ev.cardId)}" lên sân (${ev.from === 'hand' ? 'từ tay' : 'từ bộ bài'})!`, `${who} places "${safeCardName(ev.cardId)}" onto the field (from ${ev.from})!`);
    case 'CONTROL_CHANGED':
      return tr(`${who} đoạt quyền kiểm soát "${safeCardName(ev.cardId)}"!`, `${who} takes control of "${safeCardName(ev.cardId)}"!`);
    case 'SURRENDER':
      return tr(`${who} đã đầu hàng.`, `${who} surrendered.`);
    case 'DECK_OUT':
      return tr(`${who} hết bài để rút và thua cuộc.`, `${who} decked out and lost.`);
    case 'TOP_DECK_ORDERED':
      return tr(`${who} xem và xếp lại 2 lá đỉnh Bộ bài (${ev.order === 'swap' ? 'đổi chỗ' : 'giữ nguyên'}).`, `${who} reordered the top 2 cards of their Deck (${ev.order}).`);
    case 'EXODIA_ASSEMBLED':
      return tr(`✦ ${who} đã hội tụ đủ 5 mảnh NGŨ LINH THẦN TỔ! ✦`, `✦ ${who} assembled all 5 pieces of the FIVE DIVINE ANCESTORS! ✦`);
    case 'GAME_OVER': {
      const res = ev.winner === 'DRAW' ? tr('Hòa', 'Draw') : `${playerName(ev.winner)} ${tr('chiến thắng', 'wins')}`;
      return tr(`Kết thúc ván đấu: ${res} (${reason}).`, `Game Over: ${res} (${reason}).`);
    }
    default:
      return tr(`Sự kiện: ${ev.type}`, `Event: ${ev.type}`);
  }
}

function formatPendingEvent(p) {
  if (!p) return tr('Chờ thao tác.', 'Waiting for action.');
  const who = playerName(p.player);
  if (p.type === 'SELECT_TRIBUTE') {
    return p.waiting
      ? tr(`Chờ ${who} chọn quái hiến tế.`, `Waiting for ${who} to select Tributes.`)
      : tr(`Chờ ${who} chọn quái hiến tế (${p.selectedUids?.length || 0}/${p.required || 0}).`, `Waiting for ${who} to select Tributes (${p.selectedUids?.length || 0}/${p.required || 0}).`);
  }
  const map = {
    DISCARD_HAND_LIMIT: [`bỏ ${p.count || 1} lá thừa trên tay`, `discard ${p.count || 1} excess card(s)`],
    SELECT_COST_DISCARD: [`bỏ ${p.count || 1} lá trả chi phí`, `discard ${p.count || 1} card(s) for cost`],
    SELECT_EFFECT_DISCARD: [`bỏ ${p.count || 1} lá do hiệu ứng`, `discard ${p.count || 1} card(s) by effect`],
    SELECT_TARGET: ['chọn mục tiêu', 'select target(s)'],
    SELECT_SEARCH: ['chọn lá bài từ Bộ bài', 'search a card from Deck'],
    SELECT_HAND_SUMMON: ['chọn quái triệu hồi đặc biệt từ tay', 'Special Summon a monster from hand'],
    SELECT_COST_FIELD_GRAVE: ['chọn lá trên sân gửi xuống Mộ trả chi phí', 'send a field card to GY as cost'],
    SELECT_FUSION_MONSTER: ['chọn quái Dung hợp từ Bộ bài Phụ', 'select a Fusion Monster from Extra Deck'],
    SELECT_FUSION_MATERIAL: ['chọn nguyên liệu Dung hợp', 'select Fusion Material'],
    SELECT_RITUAL_MONSTER: ['chọn quái Nghi lễ trên tay', 'select a Ritual Monster from hand'],
    SELECT_RITUAL_TRIBUTE: ['chọn quái hiến tế Nghi lễ', 'select Ritual Tributes'],
    CONFIRM_TRIGGER: ['xác nhận kích hoạt hiệu ứng', 'confirm trigger activation'],
    CHAIN_RESPONSE: ['đáp lại Chuỗi hiệu ứng', 'respond to the Chain'],
    ORDER_TOP_DECK: ['xếp lại 2 lá trên cùng Bộ bài', 'reorder the top 2 cards of the Deck'],
    ROLL_DICE: ['tung xúc xắc', 'roll the die'],
    CHOOSE_COIN: ['chọn Sấp hoặc Ngửa để tung đồng xu', 'call Heads or Tails for coin flip'],
    BATTLE_REPLAY: ['chọn lại mục tiêu đánh lại', 'choose a replay target']
  };
  return tr(`Chờ ${who} ${map[p.type]?.[0] || 'lựa chọn hành động'}.`, `Waiting for ${who} to ${map[p.type]?.[1] || 'choose an action'}.`);
}

export function renderLog(ui, eventHistory, viewer, viewState = null, handlers = null) {
  if (ui.soloHistoryDock) {
    renderSoloHistoryDock(ui.soloHistoryDock, eventHistory, viewState, viewer, {
      onInspectCard: (cid) => { const d = getCardDef(cid); if (d) handlers?.onInspectDef?.(d); }
    });
  }
  const visibleEvents = maskEventsForPlayer(eventHistory, viewer);
  if (ui.logCount) ui.logCount.textContent = tr(`${visibleEvents.length} mục`, `${visibleEvents.length} entries`);
  if (!ui.eventLog || ui.logDrawer?.classList?.contains?.('hidden')) return;
  ui.eventLog.innerHTML = '';
  const tail = visibleEvents.slice(-80);
  for (let i = tail.length - 1; i >= 0; i--) {
    const li = document.createElement('li');
    li.textContent = formatEvent(tail[i]);
    if (i === tail.length - 1) li.className = 'anim-log-in';
    ui.eventLog.appendChild(li);
  }
}
