// Kiểm thử bắt buộc hệ thống 116 lá: Taxonomy, Pool Separation, Stat Caps, No "hoặc", Deck Builder & 5 lá trọng điểm

import { ARCHETYPE_POOLS, CARDS, CARDS_BY_ID, DIVINE_BY_ID, DIVINE_CARDS, STAPLES_BY_ID, UNIVERSAL_STAPLES, isExtraDeckCard } from '../js/data/cards.js';
import { CARDS_EN } from '../js/data/cards_en.js';
import { ARCHETYPE_IDS, isValidArchetype, isValidElement, isValidTribe } from '../js/data/taxonomy.js';
import { filterAndSortCards } from '../js/data/deck_tools.js';
import { DECK_LIMITS, buildDeck, swapWithSideDeck, validateDeckRules } from '../js/engine/deck_tools.js';
import { normalizeEffect } from '../js/engine/effect_schema.js';
import { cloneState, createCardInstance } from '../js/engine/state.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';

function makeDuel(p0Hand, p1Hand, p0Rest = [], p1Rest = []) {
  const pad = ['ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet', 'ky_binh_dai_viet'];
  return createGame({
    seed: 2026,
    decks: [
      { main: [...p0Hand, ...p0Rest, ...pad], extra: [] },
      { main: [...p1Hand, ...p1Rest, ...pad], extra: [] }
    ],
    startingPlayer: 0,
    initialHandSize: Math.max(p0Hand.length, p1Hand.length),
    skipShuffle: true
  }).state;
}

export function registerExpansion116Tests(test, assert) {
  test('228 lá: đủ 117 Main / 31 Extra / 51 Spell / 29 Trap, Taxonomy hợp lệ, trần Battle City & luật văn bản chuẩn', () => {
    assert.equal(CARDS.length, 228, 'Tổng số lá phải đúng 228');
    assert.equal(Object.keys(CARDS_BY_ID).length, 228, 'Không được trùng ID');

    const mainMons = CARDS.filter((c) => c.kind === 'monster' && !isExtraDeckCard(c.id));
    const extraMons = CARDS.filter((c) => isExtraDeckCard(c.id));
    const spells = CARDS.filter((c) => c.kind === 'spell');
    const traps = CARDS.filter((c) => c.kind === 'trap');
    assert.equal(mainMons.length, 117, 'Phải có đúng 117 Main Monsters');
    assert.equal(extraMons.length, 31, 'Phải có đúng 31 Extra Deck Monsters');
    assert.equal(spells.length, 51, 'Phải có đúng 51 Spells');
    assert.equal(traps.length, 29, 'Phải có đúng 29 Traps');

    assert.equal(Object.keys(ARCHETYPE_POOLS).length, 18, 'Phải có đủ 18 ARCHETYPE_POOLS');
    for (const id of ARCHETYPE_IDS) assert.ok(ARCHETYPE_POOLS[id]?.length > 0, `Thiếu pool cho archetype ${id}`);

    const archIds = new Set(Object.values(ARCHETYPE_POOLS).flat().map((c) => c.id));
    for (const s of UNIVERSAL_STAPLES) {
      assert.equal(s.staple, true); assert.equal(s.archetype, 'universal');
      assert.ok(STAPLES_BY_ID[s.id]);
      assert.equal(archIds.has(s.id), false, `Staple ${s.id} không được nằm trong ARCHETYPE_POOLS`);
    }
    assert.equal(DIVINE_CARDS.length, 4, 'Bộ Hệ Thần Tứ Bất Tử phải có đúng 4 lá');
    for (const d of DIVINE_CARDS) {
      assert.equal(d.divine, true); assert.equal(d.element, 'than');
      assert.deepEqual(d.tribe, ['than_minh']); assert.equal(d.archetype, 'divine_independent');
      assert.ok(DIVINE_BY_ID[d.id]);
      assert.equal(archIds.has(d.id), false, `Divine ${d.id} không được nằm trong ARCHETYPE_POOLS`);
      assert.equal(Boolean(STAPLES_BY_ID[d.id]), false, `Divine ${d.id} không được nằm trong UNIVERSAL_STAPLES`);
    }

    const allowPositionOr = new Set([
      'hoi_sinh_hao_kiet', 'ke_nghi_binh', 'hai_ba_trung', 'dung_hop_hao_khi',
      'thanh_giong', 'truyen_thuyet_nui_tan', 'bi_kip_than_chu', 'ong_but_thoi_gian', 'ky_tich_dung_hop',
      'trung_rong_da_trach', 'hac_long_dien_anh', 'thiet_si_hac_long', 'hac_thiet_long',
      'hac_long_linh_thi', 'mot_doi_mot', 'hac_long_sao_bang', 'quy_long_hac_cot'
    ]);
    for (const c of CARDS) {
      assert.equal(c.art, `assets/cards/${c.id}.jpg`, `Sai đường dẫn art của ${c.id}`);
      assert.ok(isValidArchetype(c.archetype), `Archetype không hợp lệ ở ${c.id}: ${c.archetype}`);
      if (!c.divine && !allowPositionOr.has(c.id)) assert.equal(/hoặc/i.test(c.text || ''), false, `Cấm chuỗi "hoặc" trong text VI của ${c.id}`);
      const en = CARDS_EN[c.id];
      assert.ok(en?.name && en?.text, `Thiếu bản dịch EN cho ${c.id}`);
      if (!c.divine && !allowPositionOr.has(c.id)) assert.equal(/hoặc/i.test(en.text || ''), false, `Cấm chuỗi "hoặc" trong text EN của ${c.id}`);

      if (c.kind === 'monster') {
        assert.ok(isValidElement(c.element), `Element không hợp lệ ở ${c.id}: ${c.element}`);
        assert.ok(Array.isArray(c.tribe) && c.tribe.length === 1 && isValidTribe(c.tribe[0]), `Mỗi quái phải có đúng 1 Tộc hợp lệ ở ${c.id}`);
        if (!c.divine) {
          assert.equal(c.atk % 100, 0, `ATK ${c.id} phải chia hết cho 100 (nhận ${c.atk})`);
          assert.equal(c.def % 100, 0, `DEF ${c.id} phải chia hết cho 100 (nhận ${c.def})`);
          const isExtraOrRit = (c.sub || []).includes('fusion') || (c.sub || []).includes('ritual');
          const atkCap = c.ultimateDragonException ? 4500 : c.valkyrionException ? 3500 : (isExtraOrRit ? 3500 : c.level <= 4 ? 1900 : c.level <= 6 ? 2500 : 3000);
          assert.ok(c.atk <= atkCap, `Quái ${c.id} (Lv${c.level}) ATK ${c.atk} vượt trần ${atkCap}`);
        }
      }

      for (const rawEff of c.effects || []) {
        const eff = normalizeEffect(rawEff, c);
        assert.ok(eff.speed >= 1 && eff.speed <= 3, `Speed lỗi ở ${c.id}`);
        if (!c.divine) {
          if (eff.cost?.lp) assert.equal(eff.cost.lp % 100, 0, `cost.lp ${c.id} phải chia hết cho 100`);
          for (const op of eff.do) {
            for (const k of ['atk', 'def', 'amount']) {
              if (k === 'amount' && op.op === 'reduceHandLevels') continue;
              if (Number.isFinite(op[k])) assert.equal(op[k] % 100, 0, `op.${k} của ${c.id} phải chia hết cho 100 (nhận ${op[k]})`);
            }
          }
        }
        const nonOptOk = new Set([
          'dung_hop_hao_khi', 'hac_phu_ky_si', 'co_quan_tinh_lang', 'ky_tich_dung_hop',
          'hac_long_dien_anh', 'hac_thiet_long', 'au_long_lua', 'long_vuong_hoi_trieu', 'mot_doi_mot', 'hac_long_sao_bang'
        ]);
        const needsOpt = !c.divine && !nonOptOk.has(c.id) && (eff.on === 'fusionSummon' || eff.on === 'ritualSummon'
          || eff.do.some((op) => ['search', 'draw', 'specialSummon', 'negate'].includes(op.op)));
        if (needsOpt && eff.on !== 'continuous') {
          assert.equal(eff.oncePerTurn, true, `Hiệu ứng ${eff.on} của ${c.id} bắt buộc oncePerTurn: true`);
        }
        const hasPermBanish = eff.do.some((op) => op.op === 'banish' && !op.untilEndPhase);
        const hasDraw = eff.do.some((op) => op.op === 'draw');
        assert.equal(hasPermBanish && hasDraw, false, `Cấm vừa banish vĩnh viễn vừa draw ở ${c.id}`);
      }
    }
  });

  test('185 lá: buildDeck 18 archetype, maxDivinePerDeck = 1 & swapWithSideDeck chặn vượt bản/vượt sức chứa', () => {
    for (const archId of ARCHETYPE_IDS) {
      const d = buildDeck({ archetypeId: archId, useStaples: true, stapleCount: 8, extraCount: 4, includeDivine: false });
      assert.equal(validateDeckRules(d).valid, true, `buildDeck(${archId}) phải hợp lệ`);
      assert.equal(d.main.some((id) => Boolean(DIVINE_BY_ID[id])), false, 'Không trộn Divine khi includeDivine=false');
    }
    const noStaple = buildDeck({ archetypeId: 'lam_son', useStaples: false, includeDivine: true });
    assert.equal(validateDeckRules(noStaple).valid, true, 'buildDeck(includeDivine=true) phải hợp lệ');
    assert.equal(noStaple.main.some((id) => Boolean(STAPLES_BY_ID[id])), false, 'Không trộn Staple khi useStaples=false');
    assert.equal(noStaple.main.filter((id) => id === 'lieu_hanh_thanh_mau').length, 1, 'Tối đa 1 bản Liễu Hạnh Thánh Mẫu');

    // Chặn 2 bản Thần Minh trong validateDeckRules
    const twoDivine = { ...noStaple, main: [...noStaple.main.slice(0, 39), 'tan_vien_son_thanh', 'tan_vien_son_thanh'] };
    assert.equal(validateDeckRules(twoDivine).valid, false, '2 bản cùng 1 lá Thần Minh phải bị chặn');

    // swapWithSideDeck: kiểm tra sức chứa vùng đích & vượt maxCopies / maxDivinePerDeck
    const fullSide = { main: Array(40).fill('nghia_quan_lam_son').map((_, i) => (i < 3 ? 'nghia_quan_lam_son' : 'hao_kiet_hoa_lu')), extra: [], side: Array(DECK_LIMITS.sideMax).fill('ky_binh_dai_viet') };
    assert.equal(swapWithSideDeck(fullSide, 'main', 'nghia_quan_lam_son').ok, false, 'Side Deck đầy 15 lá phải chặn đổi vào Side');

    const overCopy = { main: ['tran_hung_dao', 'tran_hung_dao', 'tran_hung_dao'], extra: [], side: ['tran_hung_dao'] };
    assert.equal(swapWithSideDeck(overCopy, 'side', 'tran_hung_dao').ok, false, 'Vượt maxCopies=3 phải chặn swap');

    const overDivine = { main: ['tan_vien_son_thanh'], extra: [], side: ['tan_vien_son_thanh'] };
    assert.equal(swapWithSideDeck(overDivine, 'side', 'tan_vien_son_thanh').ok, false, 'Vượt maxDivinePerDeck=1 phải chặn swap');

    const fullMain = { main: Array(DECK_LIMITS.mainMax).fill('ky_binh_dai_viet'), extra: [], side: ['nghia_quan_lam_son'] };
    assert.equal(swapWithSideDeck(fullMain, 'side', 'nghia_quan_lam_son').ok, false, 'Main Deck đầy 60 lá phải chặn đổi từ Side vào Main');
  });

  test('5 lá trọng điểm: tran_hung_dao, ngo_quyen, coc_bach_dang, hon_thieng_song_nui & lieu_hanh_thanh_mau', () => {
    // 1. tran_hung_dao: cost discard 1 + chỉ phá quái NGỬA
    let s1 = makeDuel(['tran_hung_dao', 'ky_binh_dai_viet'], ['ky_binh_dai_viet']);
    s1 = cloneState(s1);
    s1.players[0].monsters[0] = { ...createCardInstance('nghia_quan_lam_son', 0, 'f1'), faceUp: true, position: 'ATK' };
    s1.players[0].monsters[1] = { ...createCardInstance('hao_kiet_hoa_lu', 0, 'f2'), faceUp: true, position: 'ATK' };
    s1.players[1].monsters[0] = { ...createCardInstance('cung_thu_co_loa', 1, 'opp_set'), faceUp: false, position: 'DEF' };
    let t1 = applyAction(s1, { type: 'NORMAL_SUMMON', player: 0, cardUid: s1.players[0].hand[0].uid }).state;
    t1 = applyAction(t1, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 'f1' }).state;
    t1 = applyAction(t1, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 'f2' }).state;
    assert.equal(t1.pending, null, 'Trần Hưng Đạo KHÔNG được kích hoạt khi địch chỉ có quái úp');

    s1.players[1].monsters[0].faceUp = true;
    let t2 = applyAction(s1, { type: 'NORMAL_SUMMON', player: 0, cardUid: s1.players[0].hand[0].uid }).state;
    t2 = applyAction(t2, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 'f1' }).state;
    t2 = applyAction(t2, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 'f2' }).state;
    assert.equal(t2.pending?.type, 'CONFIRM_TRIGGER', 'Có quái ngửa + bài trên tay -> hỏi kích hoạt Trần Hưng Đạo');
    t2 = applyAction(t2, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    assert.equal(t2.pending?.type, 'SELECT_COST_DISCARD', 'Trần Hưng Đạo phải trả cost bỏ 1 lá trên tay');
    t2 = applyAction(t2, getLegalActions(t2, 0).find((a) => a.type === 'SELECT_COST_DISCARD')).state;
    t2 = applyAction(t2, { type: 'SELECT_TARGET', player: 0, targetUid: 'opp_set' }).state;
    assert.equal(t2.players[1].monsters[0], null, 'Trần Hưng Đạo phá quái ngửa địch thành công sau khi trả cost');

    // 2. ngo_quyen: chỉ kích hoạt khi Tribute Summon & chỉ trục xuất ATK <= 1800
    let s2 = cloneState(makeDuel(['ngo_quyen'], ['ky_binh_dai_viet']));
    s2.players[0].monsters[0] = { ...createCardInstance('ky_binh_dai_viet', 0, 'nq_fod'), faceUp: true, position: 'ATK' };
    s2.players[1].monsters[0] = { ...createCardInstance('tran_binh_trong', 1, 'opp_2100'), faceUp: true, position: 'ATK' };
    let nq1 = applyAction(s2, { type: 'NORMAL_SUMMON', player: 0, cardUid: s2.players[0].hand[0].uid }).state;
    nq1 = applyAction(nq1, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 'nq_fod' }).state;
    assert.equal(nq1.pending, null, 'Ngô Quyền không được trục xuất quái 2100 ATK (> 1800)');

    s2.players[1].monsters[0] = { ...createCardInstance('cung_thu_co_loa', 1, 'opp_1700'), faceUp: true, position: 'ATK' };
    let nq2 = applyAction(s2, { type: 'NORMAL_SUMMON', player: 0, cardUid: s2.players[0].hand[0].uid }).state;
    nq2 = applyAction(nq2, { type: 'SELECT_TRIBUTE', player: 0, targetUid: 'nq_fod' }).state;
    assert.equal(nq2.pending?.type, 'CONFIRM_TRIGGER', 'Ngô Quyền kích hoạt khi Tribute Summon gặp quái 1700 ATK');
    nq2 = applyAction(nq2, { type: 'ACCEPT_TRIGGER', player: 0 }).state;
    nq2 = applyAction(nq2, { type: 'SELECT_TARGET', player: 0, targetUid: 'opp_1700' }).state;
    assert.equal(nq2.players[1].banished.length, 1, 'Ngô Quyền trục xuất thành công quái ≤ 1800 ATK');

    // 3. coc_bach_dang: CHỈ kích hoạt khi địch Special Summon quái ATK >= 1500
    let s3 = cloneState(makeDuel(['nghia_quan_lam_son', 'hoi_sinh_hao_kiet'], ['coc_bach_dang']));
    s3.turn = 3;
    s3.players[1].spells[0] = { ...createCardInstance('coc_bach_dang', 1, 'cbd_trap'), faceUp: false, setTurn: 2 };
    s3.players[0].grave.push(createCardInstance('hao_kiet_hoa_lu', 0, 'ss_1850'));
    const afterNorm = applyAction(s3, { type: 'NORMAL_SUMMON', player: 0, cardUid: s3.players[0].hand[0].uid }).state;
    assert.equal(afterNorm.pending, null, 'Cọc Bạch Đằng KHÔNG được kích hoạt khi địch Normal Summon');
    let afterSs = applyAction(s3, getLegalActions(s3, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
    afterSs = applyAction(afterSs, { type: 'SELECT_TARGET', player: 0, targetUid: 'ss_1850' }).state;
    afterSs = applyAction(afterSs, { type: 'SELECT_POSITION', player: 0, position: 'ATK' }).state;
    assert.equal(afterSs.pending?.type, 'CHAIN_RESPONSE', 'Cọc Bạch Đằng PHẢI mở đáp chuỗi khi địch Special Summon ≥ 1500 ATK');
    const fireCbd = getLegalActions(afterSs, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'cbd_trap');
    assert.ok(fireCbd, 'P1 phải kích hoạt được Cọc Bạch Đằng');
    afterSs = applyAction(afterSs, fireCbd).state;
    assert.equal(afterSs.players[0].monsters[0], null, 'Cọc Bạch Đằng phá hủy quái Special Summon ≥ 1500 ATK');

    // 4. hon_thieng_song_nui: chỉ hồi sinh Lv <= 4, OPT & bỏ heal Standby
    let s4 = cloneState(makeDuel(['hon_thieng_song_nui'], ['ky_binh_dai_viet']));
    s4.turn = 3;
    s4.players[0].spells[0] = { ...createCardInstance('hon_thieng_song_nui', 0, 'ht_t'), faceUp: false, setTurn: 1 };
    s4.players[0].grave.push(createCardInstance('nguyen_xi', 0, 'lv5_mon'));
    assert.equal(getLegalActions(s4, 0).some((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'ht_t'), false, 'Hồn Thiêng Sông Núi không hồi sinh được quái Lv5');
    s4.players[0].grave.push(createCardInstance('cung_thu_co_loa', 0, 'lv4_mon'));
    let h4 = applyAction(s4, getLegalActions(s4, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'ht_t')).state;
    h4 = applyAction(h4, { type: 'SELECT_TARGET', player: 0, targetUid: 'lv4_mon' }).state;
    assert.equal(h4.players[0].monsters[0].id, 'cung_thu_co_loa', 'Hồn Thiêng Sông Núi hồi sinh quái Lv4 thành công');
    h4 = applyAction(h4, { type: 'CHANGE_PHASE', player: 0, phase: 'EP' }).state;
    h4 = applyAction(h4, { type: 'CHANGE_PHASE', player: 1, phase: 'EP' }).state;
    assert.equal(h4.players[0].lp, 8000, 'Hồn Thiêng Sông Núi đã bỏ hồi LP ở Standby');

    // 5. lieu_hanh_thanh_mau: khóa Normal Summon, khóa hồi sinh từ Mộ, thắng ngay khi hiến tế đủ 3 Tứ Bất Tử trên sân
    let s5 = cloneState(makeDuel(['lieu_hanh_thanh_mau', 'hoi_sinh_hao_kiet'], ['ky_binh_dai_viet']));
    s5.players[0].grave.push(createCardInstance('lieu_hanh_thanh_mau', 0, 'lh_grave'));
    const actsNoTri = getLegalActions(s5, 0);
    assert.equal(actsNoTri.some((a) => a.type === 'NORMAL_SUMMON' || a.type === 'NORMAL_SET'), false, 'Liễu Hạnh Thánh Mẫu không thể Triệu hồi Thường/Úp');
    assert.equal(actsNoTri.some((a) => a.type === 'ACTIVATE_EFFECT'), false, 'Không thể hồi sinh Liễu Hạnh Thánh Mẫu từ Mộ');
    assert.equal(actsNoTri.some((a) => a.type === 'SPECIAL_SUMMON_DIVINE'), false, 'Chưa đủ 3 Tứ Bất Tử trên sân -> không thể Triệu hồi Đặc biệt');

    s5.players[0].monsters[0] = { ...createCardInstance('tan_vien_son_thanh', 0, 'd1'), faceUp: true, position: 'ATK' };
    s5.players[0].monsters[1] = { ...createCardInstance('phu_dong_thien_vuong', 0, 'd2'), faceUp: true, position: 'ATK' };
    s5.players[0].monsters[2] = { ...createCardInstance('chu_dong_tu_dao_hanh', 0, 'd3'), faceUp: true, position: 'ATK' };
    const divAct = getLegalActions(s5, 0).find((a) => a.type === 'SPECIAL_SUMMON_DIVINE');
    assert.ok(divAct, 'Đủ 3 Tứ Bất Tử trên sân phải mở SPECIAL_SUMMON_DIVINE');
    const won = applyAction(s5, divAct).state;
    assert.equal(won.winner, 0, 'Triệu hồi Liễu Hạnh Thánh Mẫu phải thắng ngay lập tức');
    assert.equal(won.winReason, 'DIVINE_VICTORY');
  });

  test('Luật Phép buff: lá Phép cùng tên không cộng dồn, khác tên cộng dồn bình thường', () => {
    // 1. Phép Trang Bị & Liên Tục: 2× Thuận Thiên Kiếm + 2× Trống Trận KHÔNG cộng dồn cùng tên; khác tên cộng đủ
    let st = cloneState(makeDuel(['hanh_quan_than_toc', 'hanh_quan_than_toc', 'hich_tuong_si', 'rung_lam_son'], ['ky_binh_dai_viet']));
    const m1 = { ...createCardInstance('nghia_quan_lam_son', 0, 'nq_a'), faceUp: true, position: 'ATK', summonTurn: 1 }; // 1800/1200
    const m2 = { ...createCardInstance('ky_binh_dai_viet', 0, 'kb_b'), faceUp: true, position: 'ATK', summonTurn: 1 }; // 1500/1200
    st.players[0].monsters[0] = m1;
    st.players[0].monsters[1] = m2;

    // 2× Thuận Thiên Kiếm trên cùng m1 -> chỉ +400 (2200), không phải +800
    st.players[0].spells[0] = { ...createCardInstance('thuan_thien_kiem', 0, 'eq1'), faceUp: true, equipTargetUid: 'nq_a' };
    st.players[0].spells[1] = { ...createCardInstance('thuan_thien_kiem', 0, 'eq2'), faceUp: true, equipTargetUid: 'nq_a' };
    m1.equips = ['eq1', 'eq2'];
    assert.equal(getEffectiveStats(st, m1).atk, 1800 + 400, '2 Thuận Thiên Kiếm cùng tên trên 1 quái không cộng dồn');

    // Gắn thêm Binh Thư Yếu Lược (khác tên: +200/+200) -> cộng dồn lên 2400/1400
    st.players[0].spells[2] = { ...createCardInstance('binh_thu_yeu_luoc', 0, 'eq3'), faceUp: true, equipTargetUid: 'nq_a' };
    m1.equips.push('eq3');
    assert.equal(getEffectiveStats(st, m1).atk, 1800 + 400 + 200, 'Thuận Thiên Kiếm + Binh Thư Yếu Lược khác tên cộng dồn');
    assert.equal(getEffectiveStats(st, m1).def, 1200 + 200);

    // 2× Trống Trận (Phép Liên Tục cùng tên: +100) -> chỉ +100; thêm Rừng Lam Sơn (khác tên: +200/+100) -> cộng dồn!
    st.players[0].spells[3] = { ...createCardInstance('trong_tran', 0, 'tt1'), faceUp: true };
    st.players[0].spells[4] = { ...createCardInstance('trong_tran', 0, 'tt2'), faceUp: true };
    st.players[0].field = { ...createCardInstance('rung_lam_son', 0, 'rls1'), faceUp: true };
    assert.equal(getEffectiveStats(st, m1).atk, 1800 + 400 + 200 + 100 + 200, '2 Trống Trận không cộng dồn, nhưng cộng dồn với Rừng Lam Sơn');

    // 2. Phép Tức Thời: 2× Hành Quân Thần Tốc (+300) lên CÙNG m1 -> chỉ +300; cộng thêm Hịch Tướng Sĩ (+200) -> cộng dồn!
    let s2 = cloneState(makeDuel(['hanh_quan_than_toc', 'hanh_quan_than_toc', 'hich_tuong_si'], ['ky_binh_dai_viet']));
    s2.players[0].monsters[0] = { ...createCardInstance('nghia_quan_lam_son', 0, 'm_same'), faceUp: true, position: 'ATK', summonTurn: 1 };
    s2.players[0].monsters[1] = { ...createCardInstance('ky_binh_dai_viet', 0, 'm_other'), faceUp: true, position: 'ATK', summonTurn: 1 };
    const [hq1, hq2, hts] = s2.players[0].hand;

    // Bật Hành Quân Thần Tốc #1 lên m_same -> 1800 + 300 = 2100
    s2 = applyAction(s2, getLegalActions(s2, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === hq1.uid)).state;
    s2 = applyAction(s2, { type: 'SELECT_TARGET', player: 0, targetUid: 'm_same' }).state;
    while (s2.pending?.type === 'CHAIN_RESPONSE') s2 = applyAction(s2, { type: 'PASS_CHAIN', player: s2.pending.player }).state;
    assert.equal(getEffectiveStats(s2, s2.players[0].monsters[0]).atk, 2100);

    // Bật Hành Quân Thần Tốc #2 lên CÙNG m_same -> KHÔNG cộng dồn (vẫn 2100)
    s2 = applyAction(s2, getLegalActions(s2, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === hq2.uid)).state;
    s2 = applyAction(s2, { type: 'SELECT_TARGET', player: 0, targetUid: 'm_same' }).state;
    while (s2.pending?.type === 'CHAIN_RESPONSE') s2 = applyAction(s2, { type: 'PASS_CHAIN', player: s2.pending.player }).state;
    assert.equal(getEffectiveStats(s2, s2.players[0].monsters[0]).atk, 2100, '2 Hành Quân Thần Tốc cùng tên lên 1 quái không cộng dồn');

    // Bật Hịch Tướng Sĩ (khác tên: +200) lên m_same -> cộng dồn thành 2300!
    s2 = applyAction(s2, getLegalActions(s2, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === hts.uid)).state;
    while (s2.pending?.type === 'CHAIN_RESPONSE') s2 = applyAction(s2, { type: 'PASS_CHAIN', player: s2.pending.player }).state;
    s2 = applyAction(s2, getLegalActions(s2, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === hts.uid)).state;
    s2 = applyAction(s2, { type: 'SELECT_TARGET', player: 0, targetUid: 'm_same' }).state;
    while (s2.pending?.type === 'CHAIN_RESPONSE') s2 = applyAction(s2, { type: 'PASS_CHAIN', player: s2.pending.player }).state;
    assert.equal(getEffectiveStats(s2, s2.players[0].monsters[0]).atk, 2300, 'Hành Quân Thần Tốc + Hịch Tướng Sĩ khác tên cộng dồn bình thường');

    // 3. Kiểm tra sameTribeOnField & lọc Tộc sau chuẩn hóa 1 Tộc duy nhất
    let s3 = cloneState(makeDuel(['ky_binh_dai_viet'], ['ky_binh_dai_viet']));
    const pnl = { ...createCardInstance('pham_ngu_lao_dong_a', 0, 'pnl_da'), faceUp: true, position: 'ATK', summonTurn: 1 };
    s3.players[0].monsters[0] = pnl;
    s3.players[0].monsters[1] = { ...createCardInstance('tran_hung_dao', 0, 'thd_dt'), faceUp: true, position: 'ATK', summonTurn: 1 };
    assert.equal(getEffectiveStats(s3, pnl).atk, 1800, 'Phạm Ngũ Lão · Đông A (Xung Kích) không kích hoạt sameTribeOnField với Danh Tướng');
    s3.players[0].monsters[1] = { ...createCardInstance('tran_quoc_toan', 0, 'tqt_xk'), faceUp: true, position: 'ATK', summonTurn: 1 };
    assert.equal(getEffectiveStats(s3, pnl).atk, 2000, 'Phạm Ngũ Lão · Đông A tăng +200 ATK khi có đồng đội cùng Tộc Xung Kích');
    const royalHits = filterAndSortCards({ query: 'Vương Triều' });
    assert.ok(royalHits.some((c) => c.id === 'le_loi') && !royalHits.some((c) => c.id === 'tran_hung_dao'), 'Tìm kiếm theo Tộc Vương Triều trên UI phải khớp đúng 1 Tộc mới');
  });
}
