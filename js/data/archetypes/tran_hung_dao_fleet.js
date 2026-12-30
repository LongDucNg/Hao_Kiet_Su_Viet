// Archetype 5: Thủy Sư Đông Bộ Đầu (tran_hung_dao_fleet — 8 lá)

export const TRAN_HUNG_DAO_FLEET_CARDS = Object.freeze([
  {
    id: 'yet_kieu', name: 'Yết Kiêu', kind: 'monster', sub: ['effect'],
    element: 'thuy', tribe: ['thuy_quan'], archetype: 'tran_hung_dao_fleet',
    level: 4, atk: 1700, def: 1400, art: 'assets/cards/yet_kieu.jpg',
    text: 'Khi Triệu hồi Thường: chọn 1 quái ngửa của địch, chuyển sang thế thủ. (Nguyên liệu Dung hợp Song Tướng Thủy Chiến)',
    effects: [{ on: 'normalSummon', speed: 1, target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 }, do: [{ op: 'changePosition', to: 'DEF' }] }]
  },
  {
    id: 'da_tuong', name: 'Dã Tượng', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['thuy_quan'], archetype: 'tran_hung_dao_fleet',
    level: 4, atk: 1600, def: 1800, art: 'assets/cards/da_tuong.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: tìm 1 lá Yết Kiêu từ Bộ bài lên tay. (Nguyên liệu Dung hợp Song Tướng Thủy Chiến)',
    effects: [{ on: 'normalSummon', speed: 1, oncePerTurn: true, do: [{ op: 'search', filter: { ids: ['yet_kieu'] } }] }]
  },
  {
    id: 'tran_nhat_duat', name: 'Trần Nhật Duật', kind: 'monster', sub: ['effect'],
    element: 'thuy', tribe: ['van_vo'], archetype: 'tran_hung_dao_fleet',
    level: 4, atk: 1700, def: 1600, art: 'assets/cards/tran_nhat_duat.jpg',
    text: 'Mỗi lượt 1 lần (Tức Thời, Tốc độ 2): bỏ 1 lá trên tay để chọn 1 quái ngửa địch chuyển sang thế thủ ngửa.',
    effects: [{
      on: 'quick', speed: 2, oncePerTurn: true, cost: { discard: 1 },
      target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 },
      do: [{ op: 'changePosition', to: 'DEF' }]
    }]
  },
  {
    id: 'do_doc_dong_bo_dau', name: 'Đô Đốc Đông Bộ Đầu', kind: 'monster', sub: ['effect'],
    element: 'thuy', tribe: ['thuy_quan'], archetype: 'tran_hung_dao_fleet',
    level: 4, atk: 1700, def: 1500, art: 'assets/cards/do_doc_dong_bo_dau.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: chọn 1 quái ngửa địch chuyển sang thế thủ.',
    effects: [{ on: 'normalSummon', speed: 1, oncePerTurn: true, target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 }, do: [{ op: 'changePosition', to: 'DEF' }] }]
  },
  {
    id: 'thuy_binh_dong_bo_dau', name: 'Thủy Binh Đông Bộ Đầu', kind: 'monster', sub: ['normal'],
    element: 'thuy', tribe: ['thuy_quan'], archetype: 'tran_hung_dao_fleet',
    level: 4, atk: 1800, def: 1300, art: 'assets/cards/thuy_binh_dong_bo_dau.jpg',
    text: 'Đội thuyền chiến tinh nhuệ trấn giữ bến Đông Bộ Đầu trên sông Nhị Hà.',
    effects: []
  },
  {
    id: 'song_tuong_thuy_chien', name: 'Song Tướng Thủy Chiến', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'thuy', tribe: ['thuy_quan'], archetype: 'tran_hung_dao_fleet',
    level: 7, atk: 2700, def: 2400, materials: ['yet_kieu', 'da_tuong'],
    art: 'assets/cards/song_tuong_thuy_chien.jpg',
    text: 'Dung hợp: Yết Kiêu + Dã Tượng. Mỗi lượt 1 lần khi Triệu hồi Dung hợp: chọn phá 1 Phép/Bẫy địch. Mỗi lượt 1 lần (Tức Thời, Tốc độ 2): chọn 1 quái ngửa địch, giảm 200 ATK đến hết lượt và chuyển sang thế thủ.',
    effects: [
      { on: 'fusionSummon', speed: 1, oncePerTurn: true, target: { side: 'opp', zone: 'spellTrapField', count: 1 }, do: [{ op: 'destroy' }] },
      {
        on: 'quick', speed: 2, oncePerTurn: true,
        target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 },
        do: [{ op: 'modifyStat', atk: -200, duration: 'endOfTurn' }, { op: 'changePosition', to: 'DEF' }]
      }
    ]
  },
  {
    id: 'long_ho_bach_dang', name: 'Long Hổ Bạch Đằng', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'thuy', tribe: ['thuy_quan'], archetype: 'tran_hung_dao_fleet',
    level: 8, atk: 3000, def: 2500, materials: ['ngo_quyen', 'tran_nhat_duat'],
    art: 'assets/cards/long_ho_bach_dang.jpg',
    text: 'Dung hợp: Ngô Quyền + Trần Nhật Duật. Mỗi lượt 1 lần (Tức Thời, Tốc độ 2): bỏ 1 lá trên tay, chọn 1 quái ngửa địch chuyển sang thế thủ và giảm 300 ATK đến hết lượt.',
    effects: [{
      on: 'quick', speed: 2, oncePerTurn: true, cost: { discard: 1 },
      target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 },
      do: [{ op: 'changePosition', to: 'DEF' }, { op: 'modifyStat', atk: -300, duration: 'endOfTurn' }]
    }]
  },
  {
    id: 'thuy_tran_coc_ngam', name: 'Thủy Trận Cọc Ngầm', kind: 'trap', sub: ['normal'], archetype: 'tran_hung_dao_fleet',
    art: 'assets/cards/thuy_tran_coc_ngam.jpg',
    text: 'Bẫy Thường (mỗi lượt 1 lần): Khi địch Triệu hồi Đặc biệt quái: giảm 1000 ATK quái đó đến hết lượt.',
    effects: [{
      on: 'oppSummon', speed: 2, oncePerTurn: true,
      condition: { summonedKind: 'special', summonedFaceUp: true },
      do: [{ op: 'modifyStat', scope: 'summoned', atk: -1000, duration: 'endOfTurn' }]
    }]
  }
]);
