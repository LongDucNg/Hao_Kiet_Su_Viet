// Script nghiệm thu toàn diện 166 lá (Mục 8): ID duy nhất, VI/EN 1-1, 1 Tộc/quái, bội số 100, trần Battle City & 3 đường thắng

import { ARCHETYPE_IDS, ARCHETYPE_POOLS, CARDS, CARDS_BY_ID, DIVINE_CARDS, UNIVERSAL_STAPLES, isExtraDeckCard } from '../js/data/cards.js';
import { CARDS_EN } from '../js/data/cards_en.js';
import { isValidElement, isValidTribe } from '../js/data/taxonomy.js';
import { applyAction, createGame } from '../js/engine/actions.js';
import { createCardInstance } from '../js/engine/state.js';
import { BO3_WIN_REWARD, createMemoryStorage, getBo3WinRewardCount, loadProfile, recordMatchOutcome } from '../js/storage.js';

const errors = [];
const assert = (cond, msg) => { if (!cond) errors.push(msg); };

// 1. Đủ 208 lá, không trùng ID, đủ 18 archetype
assert(CARDS.length === 208, `Tổng số lá phải là 208 (nhận ${CARDS.length})`);
assert(Object.keys(CARDS_BY_ID).length === 208, `ID duy nhất phải là 208 (nhận ${Object.keys(CARDS_BY_ID).length})`);
assert(ARCHETYPE_IDS.length === 18 && Object.keys(ARCHETYPE_POOLS).length === 18, 'Phải có đủ 18 Archetype');
assert(UNIVERSAL_STAPLES.length === 15 && DIVINE_CARDS.length === 4, 'Đủ 15 Staples và 4 Thần Minh');

// 2. Kiểm tra từng lá: VI/EN 1-1, 1 Tộc hợp lệ, bội số 100, trần sức mạnh Battle City
function checkObjMultiples(card, obj, path = 'effects') {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) { obj.forEach((x, i) => checkObjMultiples(card, x, `${path}[${i}]`)); return; }
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'amount' && obj.op === 'reduceHandLevels') continue;
    if (['atk', 'def', 'amount', 'lp', 'damage', 'heal', 'atkPerCard', 'defPerCard', 'perCard', 'perPip', 'leaveLp', 'minAtk', 'maxAtk', 'summonedMinAtk', 'summonedMaxAtk'].includes(k) && typeof v === 'number') {
      assert(v % 100 === 0, `${card.id}.${path}.${k}=${v} không chia hết 100`);
    } else if (typeof v === 'object' && v !== null) {
      checkObjMultiples(card, v, `${path}.${k}`);
    }
  }
}

const enNames = new Set();
for (const c of CARDS) {
  const en = CARDS_EN[c.id];
  assert(Boolean(en?.name?.trim()) && Boolean(en?.text?.trim()), `Thiếu bản dịch EN 1-1 cho ${c.id}`);
  if (en?.name) {
    assert(!enNames.has(en.name), `Trùng tên tiếng Anh: ${en.name}`);
    enNames.add(en.name);
  }
  if (c.kind === 'monster') {
    assert(isValidElement(c.element), `Hệ không hợp lệ ở ${c.id}: ${c.element}`);
    assert(Array.isArray(c.tribe) && c.tribe.length === 1 && isValidTribe(c.tribe[0]), `Quái ${c.id} phải có đúng 1 Tộc hợp lệ (nhận ${JSON.stringify(c.tribe)})`);
    assert(c.atk % 100 === 0 && c.def % 100 === 0, `ATK/DEF ${c.id} (${c.atk}/${c.def}) phải chia hết 100`);
    if (!c.divine) {
      const isExtraOrRit = (c.sub || []).includes('fusion') || (c.sub || []).includes('ritual');
      const cap = c.ultimateDragonException ? 4500 : c.valkyrionException ? 3500 : (isExtraOrRit ? 3500 : c.level <= 4 ? 1900 : c.level <= 6 ? 2500 : 3000);
      assert(c.atk <= cap, `Quái ${c.id} (Lv${c.level}) ATK=${c.atk} vượt trần ${cap}`);
    }
  }
  checkObjMultiples(c, c.effects);
}

// 3. Kiểm tra 3 đường thắng: (A) Hết LP, (B) Liễu Hạnh, (C) D-E-A-T-H
const pad = Array(12).fill('ky_binh_dai_viet');
// (A) LP = 0
let sLp = createGame({ seed: 101, decks: [{ main: pad, extra: [] }, { main: pad, extra: [] }], startingPlayer: 0, initialHandSize: 5, skipShuffle: true }).state;
sLp.turn = 3; sLp.players[1].lp = 2000;
const mA = createCardInstance('bach_long_giang', 0, 'm_lp'); mA.faceUp = true; mA.position = 'ATK'; mA.summonTurn = 1;
sLp.players[0].monsters[0] = mA;
sLp = applyAction(sLp, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
sLp = applyAction(sLp, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'm_lp', targetUid: null }).state;
assert(sLp.winner === 0 && sLp.winReason === 'LP_ZERO', `Đường thắng 1 (LP=0) lỗi: winner=${sLp.winner}, reason=${sLp.winReason}`);

// (B) Liễu Hạnh Thánh Mẫu (không thể bị vô hiệu)
let sGod = createGame({ seed: 102, decks: [{ main: ['lieu_hanh_thanh_mau', ...pad], extra: [] }, { main: ['chan_dung_tien_quan', ...pad], extra: [] }], startingPlayer: 0, initialHandSize: 5, skipShuffle: true }).state;
['tan_vien_son_thanh', 'phu_dong_thien_vuong', 'chu_dong_tu_dao_hanh'].forEach((id, i) => {
  const g = createCardInstance(id, 0, `god_${i}`); g.faceUp = true; g.position = 'ATK'; sGod.players[0].monsters[i] = g;
});
const ct = createCardInstance('chan_dung_tien_quan', 1, 'ct_block'); ct.faceUp = false; ct.setTurn = 0; sGod.players[1].spells[0] = ct;
sGod = applyAction(sGod, { type: 'SPECIAL_SUMMON_DIVINE', player: 0, cardUid: sGod.players[0].hand[0].uid }).state;
assert(sGod.winner === 0 && sGod.winReason === 'DIVINE_VICTORY' && sGod.pending === null, 'Đường thắng 2 (Liễu Hạnh) phải thắng tức thì và không thể vô hiệu');

// (C) D-E-A-T-H (Destiny Board)
let sDeath = createGame({ seed: 103, decks: [{ main: ['tu_phu_e', 'ky_binh_dai_viet', 'tu_phu_a', 'tu_phu_t', 'tu_phu_h', ...pad], extra: [] }, { main: pad, extra: [] }], startingPlayer: 0, initialHandSize: 2, skipShuffle: true }).state;
const dCard = createCardInstance('so_sinh_tu_d', 0, 'db_d0'); dCard.faceUp = true; sDeath.players[0].spells[0] = dCard;
for (let i = 0; i < 4; i++) {
  sDeath = applyAction(sDeath, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
  sDeath = applyAction(sDeath, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
}
assert(sDeath.winner === 0 && sDeath.winReason === 'DESTINY_BOARD', `Đường thắng 3 (D-E-A-T-H) lỗi: winner=${sDeath.winner}, reason=${sDeath.winReason}`);

// (D) Ngũ Linh Thần Tổ (Exodia)
const sExo = createGame({ seed: 104, decks: [{ main: ['ngu_linh_than_thu', 'ngu_linh_long_huu', 'ngu_linh_lan_ta', 'ngu_linh_quy_huu', 'ngu_linh_phuong_ta', ...pad], extra: [] }, { main: pad, extra: [] }], startingPlayer: 0, initialHandSize: 5, skipShuffle: true }).state;
assert(sExo.winner === 0 && sExo.winReason === 'EXODIA_VICTORY', `Đường thắng 4 (Ngũ Linh Thần Tổ) lỗi: winner=${sExo.winner}, reason=${sExo.winReason}`);

// 4. Kiểm tra BO3_WIN_REWARD = 3/5/7/9 & chống trao trùng
assert(BO3_WIN_REWARD.easy === 3 && BO3_WIN_REWARD.medium === 5 && BO3_WIN_REWARD.hard === 7 && BO3_WIN_REWARD.challenge === 9, 'Sai hằng số BO3_WIN_REWARD');
assert(getBo3WinRewardCount('normal') === 5, 'normal phải quy về 5 lá');
const st = createMemoryStorage();
let pr = loadProfile(st);
const g1 = recordMatchOutcome(pr, { difficulty: 'challenge', won: true, rewardSeed: 99, matchId: 'acc_m1' }, st);
const g2 = recordMatchOutcome(g1.profile, { difficulty: 'challenge', won: true, rewardSeed: 99, matchId: 'acc_m1' }, st);
assert(g1.rewards.length === 9 && g2.rewards.length === 0 && g2.duplicate === true, 'Thưởng 9 lá và chống trao trùng lỗi');

const mainM = CARDS.filter((c) => c.kind === 'monster' && !isExtraDeckCard(c.id)).length;
const extraM = CARDS.filter((c) => isExtraDeckCard(c.id)).length;
const spells = CARDS.filter((c) => c.kind === 'spell').length;
const traps = CARDS.filter((c) => c.kind === 'trap').length;
console.log(`ACCEPTANCE 185: ${CARDS.length} lá (${mainM} Main / ${extraM} Extra / ${spells} Spell / ${traps} Trap) · ${ARCHETYPE_IDS.length} Archetype · 4 đường thắng OK`);
if (errors.length > 0) {
  console.error(`THẤT BẠI (${errors.length} lỗi):`);
  errors.forEach((e) => console.error(' -', e));
  process.exit(1);
}
console.log('ACCEPTANCE 185: 100% ĐẠT (0 lỗi)');
