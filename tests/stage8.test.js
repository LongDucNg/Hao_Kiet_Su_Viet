// Bộ kiểm thử Giai đoạn 8: Audio mapping/controls an toàn khi không có AudioContext & SVG huy hiệu 80 lá

import { ARCHETYPE_IDS, CARDS, getCardDef } from '../js/data/cards.js';
import { AUDIO_SFX_KEYS, createAudioController, mapEventsToSounds } from '../js/ui/audio.js';
import { createElementOrbSvg, createStarOrbsHtml, formatCardTribeBracket } from '../js/ui/card_frame.js';
import { createDongSonEmblemSvg, renderCardDetail, renderMiniCardHtml } from '../js/ui/cardview.js';
import { renderDeckBuilder } from '../js/ui/deckbuilder.js';
import { STARTER_DECK } from '../js/data/decks.js';

export function registerStage8Tests(test, assert) {
  test('Audio: ánh xạ đầy đủ sự kiện Engine sang SFX và hoạt động an toàn không cần AudioContext', () => {
    const sampleEvents = [
      { type: 'CARD_DRAWN', player: 0 },
      { type: 'MONSTER_SUMMONED', player: 0 },
      { type: 'MONSTER_FLIPPED', player: 0 },
      { type: 'ATTACK_DECLARED', player: 0 },
      { type: 'MONSTER_DESTROYED', player: 1 },
      { type: 'CHAIN_LINK_ADDED', player: 1 },
      { type: 'LP_CHANGED', player: 1, delta: -1200 },
      { type: 'LP_CHANGED', player: 0, delta: 600 },
      { type: 'GAME_OVER', winner: 0 }
    ];

    const mappedWin = mapEventsToSounds(sampleEvents, 0);
    for (const k of ['draw', 'summon', 'flip', 'attack', 'destroy', 'chain', 'damage', 'heal', 'win']) {
      assert.ok(mappedWin.includes(k), `Thiếu âm thanh cho sự kiện ${k}`);
    }
    const mappedLose = mapEventsToSounds([{ type: 'GAME_OVER', winner: 1 }], 0);
    assert.deepEqual(mappedLose, ['lose'], 'Phải phát âm thanh lose khi viewer thua');

    const audio = createAudioController({ muted: false, volume: 0.7 });
    assert.equal(audio.getSettings().volume, 0.7);
    assert.ok(audio.playSfx('summon'), 'playSfx hợp lệ không được ném lỗi trong Node');
    assert.equal(audio.playSfx('invalid_sfx'), false, 'Từ chối tên SFX không tồn tại');

    audio.setMuted(true);
    assert.equal(audio.getSettings().muted, true);
    assert.equal(audio.playSfx('summon'), false, 'Không phát SFX khi đang tắt tiếng');

    audio.setVolume(2.5);
    assert.equal(audio.getSettings().volume, 1, 'Âm lượng phải giới hạn tối đa 1');
    audio.setVolume(-0.5);
    assert.equal(audio.getSettings().volume, 0, 'Âm lượng phải giới hạn tối thiểu 0');
    assert.ok(AUDIO_SFX_KEYS.length >= 10, 'Đủ bộ SFX cơ bản');
    audio.stopBgm();
  });

  test('Mỹ thuật lá bài: tạo SVG huy hiệu Đông Sơn hợp lệ, gradient ID không trùng cho đủ 166 lá', () => {
    const gradIds = new Set();
    for (const card of CARDS) {
      const svg = createDongSonEmblemSvg(card);
      assert.ok(svg.includes('<svg') && svg.includes('</svg>'), `SVG lỗi cho lá ${card.id}`);
      const m = svg.match(/id="(ds-grad-\d+)"/);
      assert.ok(m, `Thiếu gradient ID cho lá ${card.id}`);
      assert.ok(!gradIds.has(m[1]), `Trùng gradient ID ${m[1]}`);
      gradIds.add(m[1]);
    }
    assert.equal(gradIds.size, CARDS.length, 'Đủ 166 SVG riêng biệt cho 166 lá bài');
  });

  test('Khung lá bài TCG cổ điển: Ngọc Hệ, Sao 3D khớp cấp, [Tộc / Loại], ATK/DEF & Deck Builder đủ 16 Archetype + Staples + Divine', () => {
    const orbIds = new Set();
    for (const card of CARDS) {
      const orb = createElementOrbSvg(card);
      const om = orb.match(/id="(el-orb-\d+)"/);
      assert.ok(om && !orbIds.has(om[1]), `Ngọc hệ trùng hoặc lỗi cho ${card.id}`);
      orbIds.add(om[1]);
      const starsHtml = createStarOrbsHtml(card);
      if (card.kind === 'monster') {
        const starCount = (starsHtml.match(/class="ygo-star-orb"/g) || []).length;
        assert.equal(starCount, card.level, `Số ngọc sao 3D của ${card.id} phải đúng bằng cấp ${card.level}`);
      } else {
        assert.ok(starsHtml.includes('ygo-st-tag'), `Phép/Bẫy ${card.id} phải có nhãn loại`);
      }
      const tribeLine = formatCardTribeBracket(card);
      assert.ok(tribeLine.startsWith('[') && tribeLine.endsWith(']'), `Thiếu định dạng [Tộc / Loại] ở ${card.id}`);
      const mini = renderMiniCardHtml(card, { showStats: true, showMeta: true });
      assert.ok(mini.includes('ygo-el-orb') && mini.includes('ygo-mini-tribe'), `Mini card thiếu Ngọc Hệ/Tộc ở ${card.id}`);
      const expAtk = card.questionStats ? '?' : card.atk, expDef = card.questionStats ? '?' : card.def;
      if (card.kind === 'monster') assert.ok(mini.includes(`ATK/${expAtk}`) && mini.includes(`DEF/${expDef}`), `Thiếu ATK/DEF chuẩn ở ${card.id}`);
    }

    const detailHost = { innerHTML: '', dataset: {}, querySelector: () => null, classList: { remove() {}, add() {} } };
    renderCardDetail(detailHost, getCardDef('lieu_hanh_thanh_mau'));
    assert.ok(detailHost.innerHTML.includes('ygo-card-full kind-divine'), 'Khung Divine cho Liễu Hạnh Thánh Mẫu');
    assert.ok(detailHost.innerHTML.includes('stars-ultra'), 'Quái Lv12 phải kích hoạt chế độ stars-ultra');
    assert.ok(detailHost.innerHTML.includes('ATK/?') && detailHost.innerHTML.includes('DEF/?'), 'Hiển thị ATK/? DEF/? cho Liễu Hạnh');

    const dbHost = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
    renderDeckBuilder(dbHost, { mode: 'edit', deck: STARTER_DECK, allCardsMode: true, selectedPool: 'all', filters: { query: '', kind: 'all', sub: 'all', archetype: 'all', element: 'all', sortBy: 'name' } }, {});
    for (const archId of ARCHETYPE_IDS) {
      assert.ok(dbHost.innerHTML.includes(`value="${archId}"`), `Deck Builder thiếu archetype ${archId}`);
    }
    assert.ok(dbHost.innerHTML.includes('value="universal"') && dbHost.innerHTML.includes('UNIVERSAL_STAPLES'), 'Deck Builder thiếu UNIVERSAL_STAPLES');
    assert.ok(dbHost.innerHTML.includes('value="divine_independent"') && dbHost.innerHTML.includes('DIVINE_CARDS'), 'Deck Builder thiếu DIVINE_CARDS');
    assert.ok(dbHost.innerHTML.includes('id="db-element"'), 'Deck Builder thiếu bộ lọc Ngũ Hành / Hệ Thần');
  });
}
