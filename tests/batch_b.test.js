// Kiểm thử Đợt B: Hợp nhất lá Phép Dung hợp "Dung Hợp Hào Khí" (HKSV-025), không OPT & di chuyển bộ bài cũ

import { CARDS, FUSION_SPELL_ID, getCardDef } from '../js/data/cards.js';
import { STARTER_DECK } from '../js/data/decks.js';
import { migrateDeckLegacyCards } from '../js/data/deck_tools.js';
import { applyAction, createGame, getLegalActions } from '../js/engine/actions.js';
import { buildAIDeckByDifficulty } from '../js/ai/deck_builder.js';
import { PROFILE_KEY, createMemoryStorage, loadProfile } from '../js/storage.js';
import { getCardSerialCode } from '../js/ui/card_frame.js';

export function registerBatchBTests(test, assert) {
  test('Đợt B: HKSV-025 là "Dung Hợp Hào Khí", duy nhất trong pool, Speed 1, không OPT & dung hợp 2 lần cùng lượt', () => {
    const def = getCardDef('dung_hop_hao_khi');
    assert.ok(def, 'Phải tồn tại dung_hop_hao_khi');
    assert.equal(FUSION_SPELL_ID, 'dung_hop_hao_khi');
    assert.equal(getCardSerialCode(def), 'HKSV-025', 'Mã lá phải giữ đúng HKSV-025');
    assert.equal(def.name, 'Dung Hợp Hào Khí');
    assert.equal(def.kind, 'spell');
    assert.deepEqual(def.sub, ['normal']);
    assert.equal(def.text, 'Triệu hồi Dung hợp 1 quái Dung hợp từ Bộ bài Phụ, bằng cách gửi các Nguyên liệu Dung hợp của nó từ tay hoặc sân của bạn vào Mộ.');
    assert.equal(def.effects[0].speed, 1);
    assert.equal(Boolean(def.effects[0].oncePerTurn), false, 'Không giới hạn mỗi lượt 1 lần');

    // Chỉ có đúng 1 lá Phép Dung hợp trong toàn bộ pool
    const fusionSpells = CARDS.filter((c) => c.kind === 'spell' && (c.effects || []).some((e) => (e.do || []).some((op) => op.op === 'specialSummon' && op.mode === 'fusion')));
    assert.equal(fusionSpells.length, 1, 'Toàn bộ pool chỉ có đúng 1 lá Phép Dung hợp');
    assert.equal(fusionSpells[0].id, 'dung_hop_hao_khi');

    // Dùng 2 lá Dung Hợp Hào Khí liên tiếp trong CÙNG 1 LƯỢT!
    const pad = Array(8).fill('ky_binh_dai_viet');
    let st = createGame({
      seed: 109,
      decks: [
        { main: ['dung_hop_hao_khi', 'dung_hop_hao_khi', 'le_loi', 'nguyen_trai', 'yet_kieu', 'da_tuong', ...pad], extra: ['binh_ngo_kiem_thanh', 'song_tuong_thuy_chien'] },
        { main: pad, extra: [] }
      ],
      startingPlayer: 0, initialHandSize: 6, skipShuffle: true
    }).state;

    const [p1, p2] = st.players[0].hand;
    st = applyAction(st, getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === p1.uid)).state;
    const fus1 = st.pending.candidates.find((c) => c.id === 'binh_ngo_kiem_thanh');
    st = applyAction(st, { type: 'SELECT_FUSION_MONSTER', player: 0, fusionUid: fus1.uid }).state;
    st = applyAction(st, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: st.players[0].hand.find((c) => c.id === 'le_loi').uid }).state;
    st = applyAction(st, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: st.players[0].hand.find((c) => c.id === 'nguyen_trai').uid }).state;

    // Kích hoạt lá Dung Hợp Hào Khí thứ 2 ngay trong cùng lượt!
    const act2 = getLegalActions(st, 0).find((a) => a.type === 'ACTIVATE_EFFECT' && a.cardUid === p2.uid);
    assert.ok(act2, 'Không OPT: được dùng lá Dung Hợp Hào Khí thứ 2 ngay cùng lượt');
    st = applyAction(st, act2).state;
    const fus2 = st.pending.candidates.find((c) => c.id === 'song_tuong_thuy_chien');
    st = applyAction(st, { type: 'SELECT_FUSION_MONSTER', player: 0, fusionUid: fus2.uid }).state;
    st = applyAction(st, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: st.players[0].hand.find((c) => c.id === 'yet_kieu').uid }).state;
    st = applyAction(st, { type: 'SELECT_FUSION_MATERIAL', player: 0, materialUid: st.players[0].hand.find((c) => c.id === 'da_tuong').uid }).state;
    assert.equal(st.players[0].monsters.filter(Boolean).length, 2, 'Triệu hồi thành công cả 2 quái Dung hợp trong 1 lượt');
  });

  test('Đợt B: Tự di chuyển bộ bài cũ (tối đa 3 bản + báo thiếu lá) & bộ bài AI tự dùng dung_hop_hao_khi', () => {
    const base36 = STARTER_DECK.main.filter((id) => id !== 'dung_hop_hao_khi').slice(0, 36);
    const legacyDeck = {
      main: ['hoi_nghi_dien_hong', 'hoi_nghi_dien_hong', 'dung_hop_hao_khi', 'hoi_nghi_dien_hong', ...base36],
      extra: ['binh_ngo_kiem_thanh'], side: ['hoi_nghi_dien_hong']
    };
    const mig = migrateDeckLegacyCards(legacyDeck);
    assert.equal(mig.deck.main.filter((id) => id === 'dung_hop_hao_khi').length, 3, 'Giới hạn tối đa 3 bản Dung Hợp Hào Khí');
    assert.equal(mig.deck.main.includes('hoi_nghi_dien_hong'), false, 'Không còn sót mã cũ hoi_nghi_dien_hong');
    assert.equal(mig.deck.side.includes('dung_hop_hao_khi'), false, 'Bản thừa thứ 4-5 bị loại khỏi Side Deck');
    assert.equal(mig.shortCards, 1, 'Bộ bài còn 39 lá -> báo thiếu đúng 1 lá');
    assert.ok(mig.notice && mig.notice.includes('1'), 'Phải sinh thông báo thiếu lá cho người chơi');

    // Kiểm tra loadProfile di chuyển cả ownedCounts & deck cũ từ localStorage
    const store = createMemoryStorage();
    store.setItem(PROFILE_KEY, JSON.stringify({ ownedCounts: { hoi_nghi_dien_hong: 2 }, deck: legacyDeck }));
    const prof = loadProfile(store);
    assert.equal(prof.ownedCounts.dung_hop_hao_khi >= 2, true, 'ownedCounts cũ phải chuyển sang dung_hop_hao_khi');
    assert.equal(prof.deck.main.includes('hoi_nghi_dien_hong'), false);
    assert.ok(prof.migrationNotice, 'Profile phải giữ cảnh báo thiếu lá sau di chuyển');

    // Bộ bài AI tự động không chứa mã cũ
    for (const diff of ['easy', 'medium', 'hard', 'challenge']) {
      const d = buildAIDeckByDifficulty(diff, 777);
      assert.equal(d.main.includes('hoi_nghi_dien_hong'), false, `Deck AI ${diff} không được chứa mã cũ`);
    }
  });
}
