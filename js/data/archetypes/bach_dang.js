// Archetype 4: Chiến Thắng Bạch Đằng (bach_dang — 6 lá)

export const BACH_DANG_CARDS = Object.freeze([
  {
    id: 'ngo_quyen', name: 'Ngô Quyền', kind: 'monster', sub: ['effect'],
    element: 'thuy', tribe: ['vuong_trieu'], archetype: 'bach_dang',
    level: 6, atk: 2500, def: 2100, art: 'assets/cards/ngo_quyen.jpg',
    text: 'Khi Triệu hồi Hiến tế: chọn trục xuất 1 quái ngửa có ATK ≤ 1800 trên sân địch.',
    effects: [{
      on: 'tributeSummon', speed: 1,
      target: { side: 'opp', zone: 'monster', faceUp: true, maxAtk: 1800, count: 1 },
      do: [{ op: 'banish' }]
    }]
  },
  {
    id: 'ngo_quyen_tien_ngo_vuong', name: 'Ngô Quyền · Tiền Ngô Vương', kind: 'monster', sub: ['effect'],
    element: 'thuy', tribe: ['vuong_trieu'], archetype: 'bach_dang',
    level: 7, atk: 2700, def: 2200, art: 'assets/cards/ngo_quyen_tien_ngo_vuong.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Hiến tế: giảm 400 ATK toàn bộ quái địch đến hết lượt.',
    effects: [{
      on: 'tributeSummon', speed: 1, oncePerTurn: true, mandatory: true,
      do: [{ op: 'modifyStat', scope: 'allOppMonsters', atk: -400, duration: 'endOfTurn' }]
    }]
  },
  {
    id: 'le_hoan', name: 'Lê Hoàn', kind: 'monster', sub: ['effect'],
    element: 'thuy', tribe: ['vuong_trieu'], archetype: 'bach_dang',
    level: 6, atk: 2500, def: 1800, piercing: true, art: 'assets/cards/le_hoan.jpg',
    text: 'Có Xuyên phá. Khi Triệu hồi Thường: giảm 200 DEF toàn bộ quái địch đến hết lượt.',
    effects: [{ on: 'normalSummon', speed: 1, do: [{ op: 'modifyStat', scope: 'allOppMonsters', def: -200, duration: 'endOfTurn' }] }]
  },
  {
    id: 'thuy_quan_bach_dang', name: 'Thủy Quân Bạch Đằng', kind: 'monster', sub: ['normal'],
    element: 'thuy', tribe: ['thuy_quan'], archetype: 'bach_dang',
    level: 4, atk: 1700, def: 1500, art: 'assets/cards/thuy_quan_bach_dang.jpg',
    text: 'Thạo sóng nước, chuyên đánh úp chiến thuyền đối phương.',
    effects: []
  },
  {
    id: 'song_bach_dang', name: 'Sông Bạch Đằng', kind: 'spell', sub: ['field'], archetype: 'bach_dang',
    art: 'assets/cards/song_bach_dang.jpg',
    text: 'Phép Môi Trường: Toàn bộ quái phe mình tăng 100 ATK; toàn bộ quái địch giảm 100 ATK.',
    effects: [{
      on: 'continuous',
      do: [
        { op: 'modifyStat', scope: 'allSelfMonsters', atk: 100 },
        { op: 'modifyStat', scope: 'allOppMonsters', atk: -100 }
      ]
    }]
  },
  {
    id: 'coc_bach_dang', name: 'Cọc Bạch Đằng', kind: 'trap', sub: ['normal'], archetype: 'bach_dang',
    art: 'assets/cards/coc_bach_dang.jpg',
    text: 'Bẫy Thường: Khi địch Triệu hồi Đặc biệt quái có ATK ≥ 1500: phá hủy quái đó.',
    effects: [{
      on: 'oppSummon', speed: 2,
      condition: { summonedKind: 'special', summonedMinAtk: 1500 },
      do: [{ op: 'destroy', scope: 'summoned' }]
    }]
  }
]);
