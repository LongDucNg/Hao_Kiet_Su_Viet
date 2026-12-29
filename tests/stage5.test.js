// Bộ kiểm thử Giai đoạn 5: Lọc/sắp xếp Deck Builder, thêm/xóa/đổi Side Deck, kiểm tra lỗi và tung đồng xu

import { PRESET_DECKS, STARTER_DECK, validateDeck } from '../js/data/decks.js';
import {
  cloneDeck,
  addCardToDeck,
  removeCardFromDeck,
  swapWithSideDeck,
  filterAndSortCards,
  summarizeDeck
} from '../js/data/deck_tools.js';
import { DIFFICULTIES, OPPONENTS, getOpponentsByDifficulty, normalizeDifficulty } from '../js/data/opponents.js';
import { getOpponentLine } from '../js/data/lines.js';
import { createRngState, flipCoin } from '../js/engine/rng.js';

export function registerStage5Tests(test, assert) {
  test('Deck Builder: lọc theo loại/phân loại/từ khóa và sắp xếp theo ATK/DEF/Cấp/Tên', () => {
    const traps = filterAndSortCards({ kind: 'trap', sub: 'counter' });
    assert.equal(traps.length, 3, 'Phải lọc ra đúng 3 Bẫy Phản Công');

    const byAtk = filterAndSortCards({ kind: 'monster', sortBy: 'atk' });
    assert.ok(byAtk[0].atk >= 4000, 'Quái ATK cao nhất (≥ 4000) phải đứng đầu');
    assert.ok(byAtk[0].atk >= byAtk[1].atk && byAtk[1].atk >= byAtk[2].atk);

    const search = filterAndSortCards({ query: 'Hưng Đạo' });
    assert.ok(search.some((c) => c.id === 'tran_hung_dao'), 'Tìm được lá Trần Hưng Đạo theo tên');
    assert.ok(search.some((c) => c.id === 'hao_khi_dong_a'), 'Tìm được lá nhắc Trần Hưng Đạo trong mô tả nguyên liệu');

    const ownedOnly = filterAndSortCards({ ownedCounts: { tran_hung_dao: 2, rung_lam_son: 1 } });
    assert.equal(ownedOnly.length, 2, 'Chỉ hiển thị lá có trong kho sở hữu');
  });

  test('Deck Builder: thêm/xóa lá bài, chặn quá 3 bản, chặn Dung hợp vào Bộ bài Chính và đổi Side Deck', () => {
    let d = cloneDeck(STARTER_DECK);
    // STARTER_DECK đã có 3 Nghĩa Quân Lam Sơn -> thêm lá thứ 4 phải báo lỗi
    const over3 = addCardToDeck(d, 'nghia_quan_lam_son', 'main');
    assert.equal(over3.ok, false, 'Không cho thêm quá 3 bản cùng tên');

    // Chặn đặt Dung hợp vào Bộ bài Chính và chặn quái thường vào Bộ bài Phụ
    assert.equal(addCardToDeck(d, 'song_tuong_thuy_chien', 'main').ok, false);
    assert.equal(addCardToDeck(d, 'tran_hung_dao', 'extra').ok, false);

    // Thêm hợp lệ 1 lá Phép vào Main (40 -> 41), rồi gỡ đi về lại 40
    const added = addCardToDeck(d, 'trong_tran', 'main');
    assert.equal(added.ok, true);
    assert.equal(added.deck.main.length, 41);
    const removed = removeCardFromDeck(added.deck, 'main', 'trong_tran');
    assert.equal(removed.ok, true);
    assert.equal(removed.deck.main.length, 40);

    // Đổi bài giữa Main <-> Side
    const swapOut = swapWithSideDeck(d, 'main', 'binh_ngo_dai_cao');
    assert.equal(swapOut.ok, true);
    assert.equal(swapOut.deck.main.length, 39);
    assert.equal(swapOut.deck.side.length, 7);
    assert.equal(validateDeck(swapOut.deck).valid, false, 'Main 39 lá phải báo lỗi chưa đủ 40');

    const swapIn = swapWithSideDeck(swapOut.deck, 'side', 'hoa_cong_pha_trai');
    assert.equal(swapIn.ok, true);
    assert.equal(swapIn.deck.main.length, 40);
    assert.equal(swapIn.deck.side.length, 6);
    assert.equal(summarizeDeck(swapIn.deck).valid, true, 'Sau khi đổi 1-1 bộ bài trở lại hợp lệ');
  });

  test('4 Nhân vật đối thủ (Dễ/Thường/Khó/Thử thách), bộ lọc độ khó, không gắn cứng deckId & lời thoại chuẩn', () => {
    assert.equal(OPPONENTS.length, 4);
    assert.deepEqual(OPPONENTS.map((o) => o.difficulty), DIFFICULTIES);
    assert.equal(normalizeDifficulty('normal'), 'medium', 'Alias normal phải chuẩn hóa về medium');
    assert.equal(getOpponentsByDifficulty('all').length, 4);
    assert.equal(getOpponentsByDifficulty('normal').length, 1);
    assert.equal(getOpponentsByDifficulty('challenge')[0].id, 'dai_viet_challenge');
    for (const opp of OPPONENTS) {
      assert.equal(opp.deckId, undefined, `Đối thủ ${opp.id} không được gắn cứng deckId`);
      assert.equal(opp.archetypeId, undefined, `Đối thủ ${opp.id} không được gắn cứng archetypeId`);
      assert.ok(getOpponentLine(opp.id, 'intro').length > 10);
      assert.ok(getOpponentLine(opp.id, 'win').length > 5);
    }
    assert.equal(validateDeck(PRESET_DECKS.than_phu).valid, true);
    const coin = flipCoin(createRngState('coin_test'));
    assert.ok(coin.result === 0 || coin.result === 1);
  });
}
