// Archetype 12: Cần Vương Nghĩa Sĩ (can_vuong_nghia_si — 4 lá)

export const CAN_VUONG_NGHIA_SI_CARDS = Object.freeze([
  {
    id: 'phan_dinh_phung', name: 'Phan Đình Phùng', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['nghia_quan'], archetype: 'can_vuong_nghia_si',
    level: 5, atk: 2200, def: 1900, art: 'assets/cards/phan_dinh_phung.jpg',
    text: 'Mỗi lượt 1 lần (Giai đoạn Chính): trả 500 LP, chọn 1 quái Cần Vương Nghĩa Sĩ ngửa phe mình tăng 300 ATK đến hết lượt.',
    effects: [{
      on: 'ignition', speed: 1, oncePerTurn: true, cost: { lp: 500 },
      target: { side: 'self', zone: 'monster', faceUp: true, archetype: 'can_vuong_nghia_si', count: 1 },
      do: [{ op: 'modifyStat', atk: 300, duration: 'endOfTurn' }]
    }]
  },
  {
    id: 'nguyen_thien_thuat', name: 'Nguyễn Thiện Thuật', kind: 'monster', sub: ['flip', 'effect'],
    element: 'moc', tribe: ['nghia_quan'], archetype: 'can_vuong_nghia_si',
    level: 4, atk: 1700, def: 1400, art: 'assets/cards/nguyen_thien_thuat.jpg',
    text: 'Mỗi lượt 1 lần khi Lật: rút 1 lá bài, sau đó bỏ 1 lá nếu trên tay có nhiều hơn 5 lá.',
    effects: [{ on: 'flip', speed: 1, oncePerTurn: true, mandatory: true, do: [{ op: 'draw', side: 'self', count: 1, discardIfHandOver: 5 }] }]
  },
  {
    id: 'ton_that_thuyet_can_vuong', name: 'Tôn Thất Thuyết · Cần Vương', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['danh_tuong'], archetype: 'can_vuong_nghia_si',
    level: 6, atk: 2400, def: 2000, art: 'assets/cards/ton_that_thuyet_can_vuong.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: đặt úp 1 lá Bẫy từ Mộ xuống sân phe mình (không thể kích hoạt trong lượt này).',
    effects: [{
      on: 'normalSummon', speed: 1, oncePerTurn: true,
      target: { side: 'self', zone: 'grave', kind: 'trap', count: 1 },
      do: [{ op: 'setTrapFromGrave' }]
    }]
  },
  {
    id: 'hich_can_vuong_bat_khuat', name: 'Hịch Cần Vương Bất Khuất', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'hoa', tribe: ['nghia_quan'], archetype: 'can_vuong_nghia_si',
    level: 7, atk: 2800, def: 2300, materials: ['phan_dinh_phung', 'ton_that_thuyet_can_vuong'],
    art: 'assets/cards/hich_can_vuong_bat_khuat.jpg',
    text: 'Dung hợp: Phan Đình Phùng + Tôn Thất Thuyết · Cần Vương. Mỗi lượt 1 lần khi Triệu hồi Dung hợp: chọn 1 quái cấp ≤ 4 trong Mộ phe mình Triệu hồi Đặc biệt ở thế thủ ngửa.',
    effects: [{
      on: 'fusionSummon', speed: 1, oncePerTurn: true,
      target: { side: 'self', zone: 'grave', kind: 'monster', maxLevel: 4, count: 1 },
      do: [{ op: 'specialSummon', from: 'grave', position: 'DEF' }]
    }]
  }
]);
