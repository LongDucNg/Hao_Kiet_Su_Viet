// Archetype 18: Ngũ Linh Thần Tổ (ngu_linh_than_to — 5 mảnh Hệ THẦN kiểu Exodia, mỗi lá tối đa 1 bản)

export const EXODIA_PIECE_IDS = Object.freeze([
  'ngu_linh_than_thu',
  'ngu_linh_long_huu',
  'ngu_linh_lan_ta',
  'ngu_linh_quy_huu',
  'ngu_linh_phuong_ta'
]);

export const NGU_LINH_THAN_TO_CARDS = Object.freeze([
  {
    id: 'ngu_linh_than_thu', name: 'Thần Thủ · Ngũ Linh Thần Tổ', kind: 'monster', sub: ['effect'],
    element: 'than', tribe: ['than_minh'], archetype: 'ngu_linh_than_to',
    exodiaPiece: true, maxCopies: 1, level: 3, atk: 1000, def: 1000,
    art: 'assets/cards/ngu_linh_than_thu.jpg',
    text: 'Mảnh Đầu (tối đa 1 bản). Khi hội tụ đủ 5 mảnh Ngũ Linh Thần Tổ trên tay: thắng trận ngay lập tức (2vs2: cả đội thắng)! Mỗi lượt 1 lần khi Triệu hồi Thường: lấy 1 mảnh Ngũ Linh từ Bộ bài lên tay, rồi bỏ 1 lá không phải mảnh từ tay vào Mộ.',
    effects: [{
      on: 'normalSummon', speed: 1, oncePerTurn: true,
      do: [{ op: 'search', filter: { archetype: 'ngu_linh_than_to' }, thenDiscardNonPiece: true }]
    }]
  },
  {
    id: 'ngu_linh_long_huu', name: 'Long Hữu · Ngũ Linh Thần Tổ', kind: 'monster', sub: ['effect'],
    element: 'than', tribe: ['than_minh'], archetype: 'ngu_linh_than_to',
    exodiaPiece: true, maxCopies: 1, level: 1, atk: 300, def: 200,
    art: 'assets/cards/ngu_linh_long_huu.jpg',
    text: 'Mảnh Tay Phải (tối đa 1 bản). Mỗi lượt 1 lần khi bị phá hủy trong chiến đấu: trả lá này về lại trên tay.',
    effects: []
  },
  {
    id: 'ngu_linh_lan_ta', name: 'Lân Tả · Ngũ Linh Thần Tổ', kind: 'monster', sub: ['effect'],
    element: 'than', tribe: ['than_minh'], archetype: 'ngu_linh_than_to',
    exodiaPiece: true, maxCopies: 1, level: 1, atk: 200, def: 300,
    art: 'assets/cards/ngu_linh_lan_ta.jpg',
    text: 'Mảnh Tay Trái (tối đa 1 bản). Mỗi lượt 1 lần khi đi từ sân xuống Mộ: rút 1 lá bài.',
    effects: []
  },
  {
    id: 'ngu_linh_quy_huu', name: 'Quy Hữu · Ngũ Linh Thần Tổ', kind: 'monster', sub: ['effect'],
    element: 'than', tribe: ['than_minh'], archetype: 'ngu_linh_than_to',
    exodiaPiece: true, maxCopies: 1, level: 1, atk: 200, def: 300,
    art: 'assets/cards/ngu_linh_quy_huu.jpg',
    text: 'Mảnh Chân Phải (tối đa 1 bản). Mỗi lượt 1 lần khi đối thủ tấn công: bỏ lá này từ tay vào Mộ để chặn toàn bộ sát thương của đòn đó.',
    effects: [{
      on: 'oppAttackDeclared', speed: 2, zone: 'hand', oncePerTurn: true,
      cost: { discardSelf: true },
      do: [{ op: 'negateBattleDamage' }]
    }]
  },
  {
    id: 'ngu_linh_phuong_ta', name: 'Phượng Tả · Ngũ Linh Thần Tổ', kind: 'monster', sub: ['effect'],
    element: 'than', tribe: ['than_minh'], archetype: 'ngu_linh_than_to',
    exodiaPiece: true, maxCopies: 1, level: 1, atk: 200, def: 300,
    art: 'assets/cards/ngu_linh_phuong_ta.jpg',
    text: 'Mảnh Chân Trái (tối đa 1 bản). Mỗi lượt 1 lần khi triệu hồi: xem và xếp lại thứ tự 2 lá trên cùng Bộ bài của bạn.',
    effects: [
      { on: 'normalSummon', optGroup: 'onSummon', speed: 1, oncePerTurn: true, do: [{ op: 'reorderTopDeck', count: 2 }] },
      { on: 'specialSummon', optGroup: 'onSummon', speed: 1, oncePerTurn: true, do: [{ op: 'reorderTopDeck', count: 2 }] }
    ]
  }
]);
