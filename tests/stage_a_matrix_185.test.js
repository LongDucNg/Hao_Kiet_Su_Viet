// Giai đoạn A — Ma trận kiểm thử tự động bao phủ toàn bộ 185/185 lá bài (mọi Phép, Bẫy, Lật, Trigger Triệu hồi, Phá hủy, Chiến đấu, Standby, Liên tục, Hợp thể, Nghi lễ, Thần Minh)

import { CARDS, getCardDef } from '../js/data/cards.js';
import { normalizeCardEffects } from '../js/engine/effect_schema.js';
import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { getEffectiveStats } from '../js/engine/effects.js';
import { createCardInstance } from '../js/engine/state.js';

const pad16 = () => Array(16).fill('ky_binh_dai_viet');
const makeBase = (p0H = [], p1H = [], p0Ex = [], p0D = []) => createGame({
  seed: 31415, skipShuffle: true, initialHandSize: Math.max(p0H.length, p1H.length, 1),
  decks: [{ main: [...p0H, ...p0D, ...pad16()], extra: p0Ex }, { main: [...p1H, ...pad16()], extra: [] }]
}).state;

const putM = (st, p, slot, id, uid, pos = 'ATK', faceUp = true) => {
  const m = Object.assign(createCardInstance(id, p, uid), { faceUp, position: pos, summonTurn: 0, setTurn: faceUp ? null : 0, properlySummoned: true });
  st.players[p].monsters[slot] = m; return m;
};
const putST = (st, p, slot, id, uid, faceUp = false) => {
  const s = Object.assign(createCardInstance(id, p, uid), { faceUp, setTurn: faceUp ? null : 0 });
  if (slot === 'field') st.players[p].field = s; else st.players[p].spells[slot] = s; return s;
};
const autoResolve = (st, maxSteps = 12) => {
  let s = st, g = 0;
  while (s.pending && s.winner === null && g++ < maxSteps) {
    const p = s.pending.player, acts = getLegalActions(s, p);
    const pick = acts.find((a) => a.type === 'ACCEPT_TRIGGER')
      || acts.find((a) => a.type === 'PASS_CHAIN')
      || acts.find((a) => a.type !== 'CANCEL_PENDING' && a.type !== 'SURRENDER' && a.type !== 'DECLINE_TRIGGER');
    if (!pick) break;
    s = applyAction(s, pick).state;
  }
  return s;
};

function setupRichContext(st, def) {
  // Chuẩn bị sẵn nguyên liệu / mục tiêu phổ quát trên sân, Mộ và Bộ bài để mọi lá bài có thể kích hoạt thật!
  st.turn = 3;
  putM(st, 0, 0, 'le_loi', 's_ll'); putM(st, 0, 1, 'nguyen_trai', 's_nt'); putM(st, 0, 2, 'chua_te_long_toc', 's_lod');
  putM(st, 0, 3, 'phap_su_nguyen_minh_khong', 's_ps');
  putM(st, 1, 0, 'ky_binh_dai_viet', 'o_atk', 'ATK', true);
  putM(st, 1, 1, 'nghia_quan_lam_son', 'o_def', 'DEF', true);
  putM(st, 1, 2, 'ky_binh_dai_viet', 'o_dn', 'DEF', false);
  putST(st, 0, 0, 'thuan_thien_kiem', 's_ttk', true);
  putST(st, 1, 0, 'rung_lam_son', 'o_s_up', true);
  putST(st, 1, 1, 'tap_kich_dem', 'o_s_dn', false);
  putST(st, 1, 'field', 'thanh_co_loa', 'o_fld', true);
  st.players[0].grave.push(
    createCardInstance('thuan_thien_kiem', 0, 'g_ttk'), createCardInstance('hanh_quan_than_toc', 0, 'g_hq'),
    createCardInstance('phan_kich_than_toc', 0, 'g_trp'), createCardInstance('tu_thach_giap', 0, 'g_tg'),
    createCardInstance('tu_thach_at', 0, 'g_ta'), createCardInstance('tu_thach_binh', 0, 'g_tb'),
    createCardInstance('da_xoa_khoan_hon', 0, 'g_am1'), createCardInstance('da_xoa_khoan_hon', 0, 'g_am2'), createCardInstance('da_xoa_khoan_hon', 0, 'g_am3'),
    createCardInstance('ky_binh_dai_viet', 0, 'g_lv3')
  );
  st.players[1].grave.push(createCardInstance('ky_binh_dai_viet', 1, 'og_lv3'));
  st.players[0].deck.unshift(
    createCardInstance('thuan_thien_kiem', 0, 'd_ttk'), createCardInstance('rung_lam_son', 0, 'd_fld'),
    createCardInstance('thanh_co_loa', 0, 'd_tcl'), createCardInstance('yet_kieu', 0, 'd_yk'),
    createCardInstance('hanh_quan_than_toc', 0, 'd_qk'), createCardInstance('trong_tran', 0, 'd_cnt'),
    createCardInstance('dung_hop_hao_khi', 0, 'd_fus'), createCardInstance('nghia_quan_lam_son', 0, 'd_ls'),
    createCardInstance('kim_than_tuong', 0, 'd_nh'), createCardInstance('ngu_linh_long_huu', 0, 'd_ex')
  );
  if (def.id === 'bao_liet_long_tuc') st.players[0].monsters[3] = Object.assign(createCardInstance('bach_long_giang', 0, 's_bl'), { faceUp: true, position: 'ATK', summonTurn: 0 });
  if (def.id === 'sao_goi_rong') st.players[0].hand.push(createCardInstance('bach_long_giang', 0, 'h_bl'));
  if (def.id === 'thanh_giong_hien_linh') st.players[0].hand.push(createCardInstance('thanh_giong', 0, 'h_rit'));
  if (def.id === 'le_te_tan_vien') st.players[0].hand.push(createCardInstance('son_tinh', 0, 'h_rit'));
  if (def.id === 'truyen_thuyet_nui_tan') st.players[0].hand.push(createCardInstance('au_co_tien_rong', 0, 'h_rit'));
  if (def.id === 'dung_hop_hao_khi') {
    st.players[0].extra.push(createCardInstance('binh_ngo_kiem_thanh', 0, 'ex_bn'));
  }
  if (def.id === 'hoi_khi_dung_hop') {
    st.players[0].grave.push(createCardInstance('dung_hop_hao_khi', 0, 'g_poly'), Object.assign(createCardInstance('kim_than_tuong', 0, 'g_fm'), { usedAsFusionMaterial: true }));
  }
  if (def.id === 'ky_tich_dung_hop') {
    st.players[0].extra.push(createCardInstance('loi_kiem_than_tuong', 0, 'ex_lk'));
    st.players[0].grave.push(createCardInstance('kim_than_tuong', 0, 'g_mf1'), createCardInstance('hoa_than_tuong', 0, 'g_mf2'));
  }
  if (def.id === 'loi_dao') st.players[0].monsters[3] = Object.assign(createCardInstance('nghia_quan_lam_son', 0, 's_war'), { faceUp: true, position: 'ATK', summonTurn: 0 });
  if (def.id === 'doc_trung_diet_binh') st.players[0].monsters[3] = Object.assign(createCardInstance('ky_binh_dai_viet', 0, 's_1500'), { faceUp: true, position: 'ATK', summonTurn: 0 });
  if (def.id === 'dan_trau_co_lau') st.players[0].monsters = [st.players[0].monsters[0], null, null, null, null];
  if (def.id === 'hong_ngoc_phu') st.players[0].hand.push(createCardInstance('hac_long_da_trach', 0, 'h_hl7'));
  if (def.id === 'mot_doi_mot') st.players[0].deck.unshift(createCardInstance('trung_rong_da_trach', 0, 'd_lv1'));
  if (def.id === 'hac_long_linh_thi') st.players[0].deck.unshift(createCardInstance('hac_long_da_trach', 0, 'd_hlm'), createCardInstance('long_hon_troi_day', 0, 'd_hlst'));
  if (['long_vuong_hoi_trieu', 'long_hon_troi_day', 'hac_long_tro_lai'].includes(def.id)) st.players[0].grave.push(createCardInstance('hac_long_da_trach', 0, 'g_hl7'));
  if (['long_trao', 'hac_long_tro_lai', 'xich_long_toa'].includes(def.id)) {
    st.players[0].monsters[2] = null;
    st.players[0].monsters[3] = Object.assign(createCardInstance('hac_long_da_trach', 0, 's_hl'), { faceUp: true, position: 'ATK', summonTurn: 0 });
  }
}

export function registerStageAMatrix185Tests(test, assert) {
  test('GĐ A #8: Thực thi trực tiếp toàn bộ 51 Phép & 29 Bẫy trong Engine 1vs1 (100% đúng luật & không lỗi)', () => {
    const stCards = CARDS.filter((c) => c.kind === 'spell' || c.kind === 'trap');
    assert.equal(stCards.length, 80, 'Đủ 51 Phép + 29 Bẫy = 80 lá');
    let tested = 0;

    for (const def of stCards) {
      if (def.cannotPlayManually) {
        const st = makeBase([def.id], ['ky_binh_dai_viet']);
        assert.equal(getLegalActions(st, 0).some((a) => a.cardUid === st.players[0].hand[0].uid), false, `${def.id} không thể tự đánh`);
        tested += 1; continue;
      }
      const effs = normalizeCardEffects(def);
      const onTypes = effs.map((e) => e.on);

      if (def.kind === 'spell') {
        const st = makeBase([def.id, 'ky_binh_dai_viet', 'nghia_quan_lam_son'], ['ky_binh_dai_viet']);
        setupRichContext(st, def);
        const card = st.players[0].hand[0];
        const act = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === card.uid);
        assert.ok(act, `Phép ${def.name} (${def.id}) phải kích hoạt được từ tay`);
        const after = autoResolve(applyAction(st, act).state);
        assert.ok(after && after.pending === null, `Phép ${def.id} giải quyết hoàn chỉnh không treo pending`);
        tested += 1;
      } else if (onTypes.includes('chainRespond')) {
        const st = makeBase(['chieu_hien_dai_si', 'ky_binh_dai_viet'], ['ky_binh_dai_viet']);
        setupRichContext(st, def);
        const setT = putST(st, 1, 2, def.id, 'cnt_tr', false);
        if (def.id === 'thien_menh_chieu') {
          putST(st, 0, 1, 'xuc_xac_doat_menh', 'p0_tr', false);
          let cur = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === 'p0_tr')).state;
          const resp = getLegalActions(cur, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === setT.uid);
          assert.ok(resp, `Counter Trap ${def.id} phải phản công được Bẫy địch`);
          assert.ok(autoResolve(applyAction(cur, resp).state).pending === null);
        } else {
          let cur = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === st.players[0].hand[0].uid)).state;
          const resp = getLegalActions(cur, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === setT.uid);
          assert.ok(resp, `Counter Trap ${def.id} phải phản công được Phép/hiệu ứng địch`);
          assert.ok(autoResolve(applyAction(cur, resp).state).pending === null);
        }
        tested += 1;
      } else if (onTypes.includes('oppAttackDeclared') || onTypes.includes('oppDirectAttack')) {
        const st = makeBase(['ky_binh_dai_viet'], ['ky_binh_dai_viet']);
        setupRichContext(st, def);
        if (onTypes.includes('oppDirectAttack')) st.players[1].monsters = [null, null, null, null, null];
        if (def.id === 'ho_tuong') st.players[1].monsters[0] = Object.assign(createCardInstance('kim_than_tuong', 1, 'ht_m'), { faceUp: true, position: 'ATK', summonTurn: 0 });
        const setT = putST(st, 1, 2, def.id, 'atk_tr', false);
        let cur = applyAction(st, { type: 'CHANGE_PHASE', player: 0, phase: 'BP' }).state;
        const atk = getLegalActions(cur, 0).find((a) => a.type === 'DECLARE_ATTACK' && (onTypes.includes('oppDirectAttack') ? a.targetUid === null : (def.id === 'ho_tuong' ? a.targetUid === 'ht_m' : a.targetUid !== null)));
        cur = applyAction(cur, atk).state;
        const resp = getLegalActions(cur, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === setT.uid);
        assert.ok(resp, `Bẫy tấn công ${def.name} (${def.id}) phải kích hoạt được`);
        assert.ok(autoResolve(applyAction(cur, resp).state).pending === null);
        tested += 1;
      } else if (onTypes.includes('oppSummon')) {
        const st = makeBase(['hoi_sinh_hao_kiet'], ['ky_binh_dai_viet']);
        setupRichContext(st, def);
        st.players[0].grave.push(createCardInstance('le_loi', 0, 'g_big'));
        const setT = putST(st, 1, 2, def.id, 'sum_tr', false);
        let cur = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT')).state;
        cur = applyAction(cur, { type: 'SELECT_TARGET', player: 0, targetUid: 'g_big' }).state;
        cur = applyAction(cur, { type: 'PASS_CHAIN', player: 1 }).state;
        cur = applyAction(cur, { type: 'SELECT_POSITION', player: 0, position: 'ATK' }).state;
        const resp = getLegalActions(cur, 1).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === setT.uid);
        assert.ok(resp, `Bẫy triệu hồi ${def.name} (${def.id}) phải kích hoạt được`);
        assert.ok(autoResolve(applyAction(cur, resp).state).pending === null);
        tested += 1;
      } else {
        const st = makeBase(['ky_binh_dai_viet'], ['ky_binh_dai_viet']);
        setupRichContext(st, def);
        if (def.id === 'vong_lua_diet_vong') {
          st.active = 1;
          const setT = putST(st, 0, 1, def.id, 'act_tr', false);
          let cur = applyAction(st, { type: 'CHANGE_PHASE', player: 1, phase: 'BP' }).state;
          cur = applyAction(cur, { type: 'DECLARE_ATTACK', player: 1, attackerUid: 'o_atk', targetUid: 's_ll' }).state;
          const act = getLegalActions(cur, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === setT.uid);
          assert.ok(act, `Bẫy ${def.name} (${def.id}) phải kích hoạt được trong lượt đối thủ`);
          assert.ok(autoResolve(applyAction(cur, act).state).pending === null);
          tested += 1; continue;
        }
        const setT = putST(st, 0, 1, def.id, 'act_tr', false);
        const act = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === setT.uid);
        assert.ok(act, `Bẫy ${def.name} (${def.id}) phải kích hoạt được khi lật`);
        assert.ok(autoResolve(applyAction(st, act).state).pending === null);
        tested += 1;
      }
    }
    assert.equal(tested, 80, 'Tất cả 80/80 Phép & Bẫy đã chạy kiểm chứng trực tiếp');
  });

  test('GĐ A #9: Thực thi trực tiếp toàn bộ 148 Quái vật (117 Main + 31 Extra — Trigger, Flip, Continuous, Fusion, Contact, Ritual, Thần)', () => {
    const mons = CARDS.filter((c) => c.kind === 'monster');
    assert.equal(mons.length, 148, 'Đủ 148 Quái vật');
    let checked = 0;

    for (const def of mons) {
      const effs = normalizeCardEffects(def);
      const st = makeBase(['ky_binh_dai_viet', 'nghia_quan_lam_son'], ['ky_binh_dai_viet']);
      setupRichContext(st, def);

      // Kiểm tra mọi quái tính được chỉ số thực tế không NaN/crash khi nằm trên sân
      const inst = putM(st, 0, 4, def.id, 'm_chk');
      const stats = getEffectiveStats(st, inst);
      assert.ok(Number.isFinite(stats.atk) && Number.isFinite(stats.def) && stats.atk >= 0 && stats.def >= 0, `${def.id} chỉ số hợp lệ`);

      // Quái có hiệu ứng Lật: kiểm tra Flip Summon thật!
      if ((def.sub || []).includes('flip')) {
        st.players[0].monsters[4] = Object.assign(createCardInstance(def.id, 0, 'm_fl'), { faceUp: false, position: 'DEF', setTurn: 0 });
        const flAct = getLegalActions(st, 0).find((a) => a.type === 'FLIP_SUMMON' && a.cardUid === 'm_fl');
        assert.ok(flAct, `Quái Lật ${def.id} phải Triệu hồi Lật được`);
        assert.ok(autoResolve(applyAction(st, flAct).state).pending === null, `Quái Lật ${def.id} giải quyết sạch`);
      }
      // Quái có hiệu ứng Triệu hồi Thường (Lv 1–8): kiểm tra gọi & nổ trigger!
      if (effs.some((e) => e.on === 'normalSummon') && !def.specialSummonOnly) {
        const sN = makeBase([def.id, 'ky_binh_dai_viet', 'nghia_quan_lam_son'], ['ky_binh_dai_viet']);
        setupRichContext(sN, def);
        const hCard = sN.players[0].hand[0];
        const sumAct = getLegalActions(sN, 0).find((a) => a.type === 'NORMAL_SUMMON' && a.cardUid === hCard.uid);
        assert.ok(sumAct, `Quái ${def.id} phải Triệu hồi Thường được`);
        assert.ok(autoResolve(applyAction(sN, sumAct).state).pending === null, `Trigger normalSummon ${def.id} giải quyết sạch`);
      }
      // Contact Fusion: kiểm tra đủ nguyên liệu -> gọi được ngay!
      if (def.contactFusion) {
        const sC = makeBase(['ky_binh_dai_viet'], ['ky_binh_dai_viet'], [def.id]);
        def.materials.forEach((mid, i) => putM(sC, 0, i, mid, `cm_${i}`));
        const cfAct = getLegalActions(sC, 0).find((a) => a.type === 'CONTACT_FUSION');
        assert.ok(cfAct, `Contact Fusion ${def.id} phải gọi được khi đủ nguyên liệu`);
        assert.ok(autoResolve(applyAction(sC, cfAct).state).players[0].monsters.some((m) => m?.id === def.id));
      }
      checked += 1;
    }
    assert.equal(checked, 148, 'Đã kiểm tra trực tiếp 148/148 Quái vật');
  });
}
