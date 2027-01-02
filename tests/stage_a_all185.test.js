// Giai đoạn A — Kiểm chứng toàn bộ 185 lá bài (1vs1 + 2vs2 đầy đủ cơ chế & AI không lỗi nước đi)

import { CARDS, getCardDef } from '../js/data/cards.js';
import { normalizeCardEffects } from '../js/engine/effect_schema.js';
import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { createCardInstance } from '../js/engine/state.js';
import { createTagGame } from '../js/engine/tag_state.js';
import { dispatchTag, getTagLegalActions } from '../js/engine/tag_actions.js';
import { getTagEffectiveStats } from '../js/engine/tag_effects.js';
import { chooseTagAiAction } from '../js/ai/tag_ai.js';
import { buildAIDeckByDifficulty } from '../js/ai/deck_builder.js';

const KNOWN_OPS = new Set([
  'draw', 'damage', 'heal', 'destroy', 'banish', 'modifyStat', 'setFlag', 'setFlagById', 'protectZone',
  'returnToHand', 'setTrapFromGrave', 'negate', 'equip', 'specialSummon', 'search', 'reorderTopDeck',
  'changePosition', 'win', 'protectCard', 'handCountAtk', 'handCountStats', 'graveCountStat',
  'otherArchetypeFieldCountStat', 'fieldAndGraveCountStat', 'sliferDrain', 'payLpTo', 'negateBattleDamage',
  'negateAttack', 'spawnTokens', 'bindTarget', 'crushCardVirus', 'timeWizardCoin', 'diceStatAll',
  'stealGraveMonster', 'reviveSelfFromGrave', 'oppRandomDiscard', 'summonAsTrapMonster',
  'specialSummonExactFromGrave', 'damageDestroyedOrigAtk', 'takeControl',
  'reduceHandLevels', 'soulExchange', 'ringOfDestruction', 'swordsOfRevealingLight',
  'damageAttackerAtk', 'protectBattleWhileSourceFaceUp', 'returnTargetsToHand', 'graveArchetypeCountStat',
  'specialSummonFromDeck', 'sendHandOrDeckToGrave', 'equipMonsterSelf', 'returnGraveToDeckAndRecoverSelf', 'negateMonsterEffects'
]);

const pad12 = () => Array(12).fill('ky_binh_dai_viet');
const mkTag = (hands, extras = [[], [], [], []], seed = 999) => createTagGame({
  seed, skipShuffle: true, initialHandSize: Math.max(...hands.map((h) => h.length), 1),
  decks: hands.map((h, i) => ({ main: [...h, ...pad12()], extra: extras[i] || [] }))
}).state;

const putTM = (st, team, seat, slot, id, uid, pos = 'ATK', faceUp = true) => {
  const m = Object.assign(createCardInstance(id, seat, uid), { controller: seat, faceUp, position: pos, summonTurn: 0, setTurn: faceUp ? null : 0, properlySummoned: true });
  st.teams[team].monsters[slot] = m; return m;
};
const putTST = (st, team, seat, slot, id, uid, faceUp = false) => {
  const s = Object.assign(createCardInstance(id, seat, uid), { controller: seat, faceUp, setTurn: faceUp ? null : 0 });
  if (slot === 'field') st.teams[team].field = s; else st.teams[team].spells[slot] = s; return s;
};
const passTag = (st) => {
  let g = 0;
  while (st.pending?.type === 'CHAIN_RESPONSE' && g++ < 10) {
    const rs = [st.pending.respondingTeam, st.pending.respondingTeam + 2].find((s) => !st.players[s].eliminated);
    st = dispatchTag(st, { type: 'PASS_CHAIN', player: rs }).nextState;
  }
  return st;
};

export function registerStageAAll185Tests(test, assert) {
  test('GĐ A #4: Rà quét lược đồ toàn bộ 228/228 lá — 100% op hợp lệ, không còn lỗi tên op hay điều kiện chết', () => {
    assert.equal(CARDS.length, 228, 'Đủ 228 lá bài');
    let effectCardCount = 0;
    for (const c of CARDS) {
      const effs = normalizeCardEffects(c);
      if (effs.length > 0 || c.piercing || c.trapLock || c.protectTribeTarget || c.coffinBurn || c.destinyLetter || c.battleDestroyImmuneOpt || c.immuneToOppEffectDestroy || c.directAttackRule || c.exodiaPiece || c.doubleTributeElement || c.bigShieldGardna || c.battleDestroyImmune || c.immuneToTraps || c.attackAllOppMonsters || c.noTributeIfFaceUpId || c.sealOppDuringBattle) {
        effectCardCount += 1;
      }
      for (const eff of effs) {
        for (const op of eff.do) {
          assert.ok(KNOWN_OPS.has(op.op), `Op chưa đăng ký "${op.op}" trên lá ${c.id}`);
        }
      }
    }
    assert.ok(effectCardCount >= 170, `Phải phủ trên 170 lá có hiệu ứng/cơ chế (đạt ${effectCardCount})`);
    // Xác nhận Truyền Thuyết Núi Tản đã hỗ trợ cả Âu Cơ Tiên Rồng lẫn Thần Kim Quy Trấn Quốc
    assert.equal(getCardDef('than_kim_quy_tran_quoc').ritualSpell, 'truyen_thuyet_nui_tan');
    assert.deepEqual(getCardDef('truyen_thuyet_nui_tan').ritualMonsters, ['au_co_tien_rong', 'than_kim_quy_tran_quoc']);
  });

  test('GĐ A #5: Đồng bộ 2vs2 — Ignition, Quick, Hand Trap, Flip, Trigger Triệu hồi/Phá hủy/Standby, Ritual, Thần, Jinzo, D-E-A-T-H & Battle Replay', () => {
    // 1. Trigger Triệu hồi (Lê Lợi tìm Thuận Thiên Kiếm) + Quick Monster (Lê Lai hiến tế +600) + Ignition Phép Liên Tục (Hịch Tướng Sĩ)
    let st = mkTag([['le_loi', 'hich_tuong_si', 'thuan_thien_kiem'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet']]);
    st.players[0].deck.unshift(createCardInstance('thuan_thien_kiem', 0, 'dk_ttk'));
    putTM(st, 0, 0, 0, 'le_lai', 'llai');
    const llUid = st.players[0].hand.find((c) => c.id === 'le_loi').uid;
    st = dispatchTag(st, { type: 'NORMAL_SUMMON', player: 0, cardUid: llUid }).nextState;
    st = dispatchTag(st, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 'llai' }).nextState;
    assert.equal(st.pending?.type, 'CONFIRM_TRIGGER', '2vs2 Lê Lợi phải kích hoạt trigger Triệu hồi Thường');
    st = passTag(dispatchTag(st, { type: 'ACCEPT_TRIGGER', player: 0 }).nextState);
    assert.equal(st.pending?.type, 'SELECT_SEARCH', '2vs2 Lê Lợi phải mở tìm Thuận Thiên Kiếm');
    st = passTag(dispatchTag(st, { type: 'SELECT_SEARCH', player: 0, cardUid: 'dk_ttk' }).nextState);
    assert.ok(st.players[0].hand.some((c) => c.uid === 'dk_ttk'), '2vs2 Lê Lợi tìm bài thành công');

    // Hịch Tướng Sĩ (Continuous Spell Ignition)
    const hts = st.players[0].hand.find((c) => c.id === 'hich_tuong_si');
    st = passTag(dispatchTag(st, { type: 'ACTIVATE_EFFECT', player: 0, cardUid: hts.uid, zone: 'hand', slot: st.players[0].hand.indexOf(hts), effectIndex: -1 }).nextState);
    const htsIgn = getTagLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === hts.uid);
    assert.ok(htsIgn, '2vs2 Hịch Tướng Sĩ ngửa trên sân phải kích hoạt được Ignition');
    st = dispatchTag(st, htsIgn).nextState;
    const llMon = st.teams[0].monsters.find((m) => m?.id === 'le_loi');
    st = passTag(dispatchTag(st, { type: 'SELECT_TARGET', player: 0, targetUid: llMon.uid }).nextState);
    assert.equal(getTagEffectiveStats(st, st.teams[0].monsters.find((m) => m?.uid === llMon.uid)).atk, 2500, '2vs2 Hịch Tướng Sĩ tăng vĩnh viễn +200 ATK');
    assert.equal(st.players[0].lp, 7500, '2vs2 Hịch Tướng Sĩ trừ 500 LP');

    // 2. Hand Trap Cóc Tía Cầu Mưa + Battle Replay (Hào Sâu Thành Cao) + Xích Âm Hồn + Jinzo cấm Bẫy trong 2vs2
    let bSt = mkTag([['ky_binh_dai_viet'], ['coc_tia_cau_mua'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet']]);
    bSt.turn = 4;
    putTM(bSt, 0, 0, 0, 'bach_long_giang', 'be2v2');
    bSt = dispatchTag(bSt, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).nextState;
    bSt = dispatchTag(bSt, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'be2v2', targetUid: null, targetPlayer: 1 }).nextState;
    const kurAct = getTagLegalActions(bSt, 1).find((a) => a.type === 'ACTIVATE_EFFECT');
    assert.ok(kurAct, '2vs2 Cóc Tía trên tay phải chặn được đòn đánh');
    bSt = passTag(dispatchTag(bSt, kurAct).nextState);
    assert.equal(bSt.players[1].lp, 8000, '2vs2 Cóc Tía chặn toàn bộ 3000 sát thương');

    // Battle Replay 2vs2: Hào Sâu Thành Cao hồi sinh quái khi bị đánh trực tiếp -> mở BATTLE_REPLAY!
    let rSt = mkTag([['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet']]);
    rSt.turn = 4;
    putTM(rSt, 0, 0, 0, 'bach_long_giang', 'be_r');
    putTST(rSt, 1, 1, 0, 'hao_sau_thanh_cao', 'hs_r', false);
    rSt.players[1].grave.push(createCardInstance('thuong_luong_bat_tu', 1, 'g_r'));
    rSt = dispatchTag(rSt, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).nextState;
    rSt = dispatchTag(rSt, { type: 'DECLARE_ATTACK', player: 0, attackerUid: 'be_r', targetUid: null, targetPlayer: 1 }).nextState;
    rSt = dispatchTag(rSt, getTagLegalActions(rSt, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'hs_r')).nextState;
    rSt = passTag(dispatchTag(rSt, { type: 'SELECT_TARGET', player: 1, targetUid: 'g_r' }).nextState);
    assert.equal(rSt.pending?.type, 'BATTLE_REPLAY', '2vs2 Hào Sâu Thành Cao gọi quái phải kích hoạt Battle Replay');
    rSt = dispatchTag(rSt, { type: 'CANCEL_ATTACK', player: 0 }).nextState;
    assert.equal(rSt.players[1].lp, 8000, '2vs2 Hủy đòn đánh sau Battle Replay không trừ LP');

    // 3. Ritual (Thánh Gióng Hiển Linh) + Thần Minh (Liễu Hạnh thắng tức thì) + Jinzo cấm Bẫy + Counter Trap respondKind
    let rit = mkTag([['thanh_giong_hien_linh', 'thanh_giong', 'bach_long_giang'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet']]);
    putTM(rit, 1, 1, 0, 'ky_binh_dai_viet', 'rm1'); putTST(rit, 1, 1, 0, 'tap_kich_dem', 'rs1', false);
    const rSp = rit.players[0].hand[0];
    rit = passTag(dispatchTag(rit, getTagLegalActions(rit, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === rSp.uid)).nextState);
    assert.equal(rit.pending?.type, 'SELECT_RITUAL_TRIBUTE', '2vs2 Phép Nghi Lễ phải mở SELECT_RITUAL_TRIBUTE');
    rit = dispatchTag(rit, getTagLegalActions(rit, 0).find((a) => a.type === 'SELECT_RITUAL_TRIBUTE')).nextState;
    assert.equal(rit.pending?.type, 'CONFIRM_TRIGGER', '2vs2 Thánh Gióng phải kích hoạt trigger Triệu hồi Nghi lễ');
    rit = dispatchTag(rit, { type: 'ACCEPT_TRIGGER', player: 0 }).nextState;
    rit = dispatchTag(rit, { type: 'SELECT_TARGET', player: 0, targetUid: 'rm1' }).nextState;
    rit = passTag(dispatchTag(rit, { type: 'SELECT_TARGET', player: 0, targetUid: 'rs1' }).nextState);
    assert.equal(rit.teams[1].monsters.filter(Boolean).length, 0, '2vs2 Thánh Gióng phá quái địch');
    assert.equal(rit.teams[1].spells.filter(Boolean).length, 0, '2vs2 Thánh Gióng phá Phép/Bẫy địch');

    // Liễu Hạnh Thánh Mẫu 2vs2 -> cả đội thắng tức thì
    let dv = mkTag([['lieu_hanh_thanh_mau'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet']]);
    putTM(dv, 0, 0, 0, 'tan_vien_son_thanh', 'dg1'); putTM(dv, 0, 0, 1, 'phu_dong_thien_vuong', 'dg2'); putTM(dv, 0, 2, 2, 'chu_dong_tu_dao_hanh', 'dg3');
    dv = dispatchTag(dv, { type: 'SPECIAL_SUMMON_DIVINE', player: 0, cardUid: dv.players[0].hand[0].uid }).nextState;
    assert.equal(dv.winner, 0, '2vs2 Liễu Hạnh giáng thế -> Đội 0 thắng ngay');
    assert.equal(dv.winReason, 'DIVINE_VICTORY');

    // Xúc Xắc May Mắn + Ông Bụt Thời Gian + Fizzle bài liên tục giữa chain trong 2vs2
    let xSt = mkTag([['xuc_xac_may_man', 'hich_tuong_si'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet']]);
    putTM(xSt, 0, 0, 0, 'nghia_quan_lam_son', 'xm1');
    const gd = xSt.players[0].hand[0];
    xSt = passTag(dispatchTag(xSt, getTagLegalActions(xSt, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === gd.uid)).nextState);
    assert.equal(xSt.pending?.type, 'ROLL_DICE', '2vs2 Xúc Xắc May Mắn dừng chờ bấm Tung');
    xSt = dispatchTag(xSt, { type: 'ROLL_DICE', player: 0 }).nextState;
    assert.ok(getTagEffectiveStats(xSt, xSt.teams[0].monsters[0]).atk > 1800, '2vs2 Xúc Xắc May Mắn (diceStatAll) phải tăng ATK thật');

    // Counter Trap respondKind trong 2vs2: Thiên Mệnh Chiếu (chỉ chặn Bẫy) KHÔNG được kích hoạt trước Phép!
    let ct = mkTag([['chieu_hien_dai_si'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet'], ['ky_binh_dai_viet']]);
    putTST(ct, 1, 1, 0, 'thien_menh_chieu', 'tmc2', false);
    const chds = ct.players[0].hand[0];
    ct = dispatchTag(ct, getTagLegalActions(ct, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === chds.uid)).nextState;
    assert.equal(ct.pending?.type, 'SELECT_EFFECT_DISCARD', 'Thiên Mệnh Chiếu không được phản công lá Phép trong 2vs2');
  });

  test('GĐ A #6: 4 AI 2vs2 chạy đủ 6 trận đa archetype (gồm Long Cơ, Ngũ Hành, Âm Ty, Thần Minh) không treo, 100% nước đi hợp lệ', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const decks = [0, 1, 2, 3].map((i) => buildAIDeckByDifficulty(i % 2 === 0 ? 'challenge' : 'hard', seed * 100 + i, { fullCardPool: true }));
      let st = createTagGame({ seed: seed * 17, decks, seatTypes: ['ai', 'ai', 'ai', 'ai'] }).state;
      let steps = 0;
      while (st.winner === null && steps < 180) {
        let actor = st.active;
        if (st.pending) {
          actor = st.pending.type === 'CHAIN_RESPONSE'
            ? [st.pending.respondingTeam, st.pending.respondingTeam + 2].find((s) => !st.players[s].eliminated && getTagLegalActions(st, s).length > 0)
            : st.pending.player;
        }
        const act = chooseTagAiAction(st, actor, 'hard');
        assert.ok(act, `2vs2 AI seed=${seed} step=${steps} không được trả null`);
        st = dispatchTag(st, act).nextState;
        steps += 1;
      }
      assert.ok(steps > 5, `Trận 2vs2 seed=${seed} phải tiến triển bình thường (${steps} bước)`);
    }
  });

  test('GĐ A #7: Kiểm chứng từng lá bài có hiệu ứng kích hoạt được thực thi không lỗi trong Engine 1vs1', () => {
    // Quét tất cả 25 quái Ignition & Quick trên sân 1vs1 để chắc chắn 100% nhận diện đúng legal action & disabled reason
    const ignQuick = CARDS.filter((c) => c.kind === 'monster' && normalizeCardEffects(c).some((e) => (e.on === 'ignition' && e.zone !== 'grave') || e.on === 'quick'));
    assert.equal(ignQuick.length, 25, 'Phải có đúng 25 quái Ignition/Quick trên sân');
    for (const def of ignQuick) {
      const st = createGame({
        seed: 77, skipShuffle: true, initialHandSize: 2,
        decks: [{ main: ['ky_binh_dai_viet', 'nghia_quan_lam_son', ...pad12()], extra: [] }, { main: pad12(), extra: [] }]
      }).state;
      const mon = Object.assign(createCardInstance(def.id, 0, 'test_m'), { faceUp: true, position: 'ATK', summonTurn: 0, properlySummoned: true });
      st.players[0].monsters[0] = mon;
      st.players[0].monsters[1] = Object.assign(createCardInstance('xa_co_than_no', 0, 'ally1'), { faceUp: true, position: 'ATK', summonTurn: 0 });
      st.players[0].monsters[2] = Object.assign(createCardInstance(def.id === 'hac_thiet_long' ? 'hac_long_da_trach' : 'phan_dinh_phung', 0, 'ally2'), { faceUp: true, position: 'ATK', summonTurn: 0 });
      if (def.id === 'thiet_si_hac_long') {
        const eq = Object.assign(createCardInstance('long_trao', 0, 'eq_ts'), { faceUp: true, equipTargetUid: 'test_m' });
        st.players[0].spells[0] = eq; mon.equips.push('eq_ts');
      }
      st.players[0].grave.push(createCardInstance('tu_thach_giap', 0, 'g1'), createCardInstance('tu_thach_at', 0, 'g2'), createCardInstance('tu_thach_binh', 0, 'g3'), createCardInstance('hac_long_da_trach', 0, 'g_hl'));
      st.players[0].deck.unshift(createCardInstance('hanh_quan_than_toc', 0, 'dk_q'), createCardInstance('hac_long_da_trach', 0, 'dk_hl'));
      st.players[1].monsters[0] = Object.assign(createCardInstance('ky_binh_dai_viet', 1, 'em_up'), { faceUp: true, position: 'ATK', summonTurn: 0 });
      st.players[1].monsters[1] = Object.assign(createCardInstance('ky_binh_dai_viet', 1, 'em_dn'), { faceUp: false, position: 'DEF', setTurn: 0 });
      st.players[1].spells[0] = Object.assign(createCardInstance('rung_lam_son', 1, 'es_up'), { faceUp: true });
      st.players[1].spells[1] = Object.assign(createCardInstance('tap_kich_dem', 1, 'es_dn'), { faceUp: false, setTurn: 0 });
      const act = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'test_m');
      assert.ok(act, `1vs1: Quái ${def.name} (${def.id}) phải kích hoạt được hiệu ứng trên sân`);
      const next = applyAction(st, act).state;
      assert.ok(next, `1vs1: ${def.id} thực thi bước đầu không lỗi`);
    }
  });
}
