// Bộ kiểm thử Song ngữ Việt ↔ Anh (i18n): đủ 80 lá bài, đối thủ, lời thoại, nhật ký, tìm kiếm & lưu trữ

import { CARDS, getCardDef } from '../js/data/cards.js';
import { CARDS_EN } from '../js/data/cards_en.js';
import { STARTER_DECK } from '../js/data/decks.js';
import { filterAndSortCards } from '../js/data/deck_tools.js';
import { OPPONENTS } from '../js/data/opponents.js';
import { getOpponentLine } from '../js/data/lines.js';
import {
  getCardName, getCardText, getCardTypeLabelL, getDeckName,
  getLang, getOpponentDisplay, getPhaseLabel, setLang, toggleLang
} from '../js/i18n.js';
import { createMemoryStorage, loadProfile, saveLanguageSetting } from '../js/storage.js';
import { formatEvent } from '../js/ui/log.js';

export function registerI18nTests(test, assert) {
  test('i18n: bản tiếng Anh phủ đủ 166/166 lá bài, 4 đối thủ và toàn bộ lời thoại', () => {
    const enNames = new Set();
    for (const card of CARDS) {
      const entry = CARDS_EN[card.id];
      assert.ok(entry && entry.name.trim().length > 0, `Thiếu tên tiếng Anh cho ${card.id}`);
      assert.ok(entry.text.trim().length > 0, `Thiếu mô tả tiếng Anh cho ${card.id}`);
      assert.ok(!enNames.has(entry.name), `Trùng tên tiếng Anh "${entry.name}"`);
      enNames.add(entry.name);
    }
    assert.equal(enNames.size, CARDS.length, 'Đủ 166 tên tiếng Anh riêng biệt');

    setLang('en');
    try {
      for (const opp of OPPONENTS) {
        const disp = getOpponentDisplay(opp);
        assert.ok(disp.name !== opp.name && disp.bio !== opp.bio, `Đối thủ ${opp.id} phải có bản tiếng Anh`);
        const lineEn = getOpponentLine(opp.id, 'intro');
        const lineVi = getOpponentLine(opp.id, 'intro', 'vi');
        assert.ok(lineEn && lineEn !== lineVi, `Lời thoại tiếng Anh cho ${opp.id} phải khác tiếng Việt`);
      }
    } finally {
      setLang('vi');
    }
  });

  test('i18n: chuyển đổi VI ↔ EN đổi đúng nhãn bài, nhật ký, tìm kiếm tiếng Anh và lưu bền vững', () => {
    setLang('vi');
    assert.equal(getLang(), 'vi');
    assert.equal(getCardName('thanh_giong'), 'Thánh Gióng');
    assert.equal(getPhaseLabel('BP'), 'Chiến đấu');

    assert.equal(toggleLang(), 'en');
    try {
      assert.equal(getCardName('thanh_giong'), 'Saint Gióng');
      assert.ok(getCardText('thanh_giong').includes('Ritual Summon'));
      assert.equal(getCardTypeLabelL(getCardDef('tap_kich_dem')), 'Spell · Quick-Play');
      assert.equal(getPhaseLabel('BP'), 'Battle');
      assert.equal(getDeckName(STARTER_DECK), 'Lam Sơn Uprising');

      const logLine = formatEvent({ type: 'MONSTER_SUMMONED', player: 0, cardId: 'thanh_giong', method: 'RITUAL', position: 'ATK', slot: 0 });
      assert.ok(logLine.includes('Player 1') && logLine.includes('Saint Gióng') && logLine.includes('Ritual Summon'), `Nhật ký EN chưa chuẩn: ${logLine}`);

      const foundEn = filterAndSortCards({ query: 'Night Raid' });
      assert.equal(foundEn.length, 1);
      assert.equal(foundEn[0].id, 'tap_kich_dem');

      const store = createMemoryStorage();
      const prof = saveLanguageSetting(loadProfile(store), 'en', store);
      assert.equal(prof.lang, 'en');
      assert.equal(loadProfile(store).lang, 'en', 'Ngôn ngữ phải lưu bền vững trong storage');
    } finally {
      setLang('vi');
    }
    assert.equal(getLang(), 'vi');
  });
}
