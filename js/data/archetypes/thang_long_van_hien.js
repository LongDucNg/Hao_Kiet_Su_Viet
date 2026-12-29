// Archetype 8: Thăng Long Văn Hiến · Hồng Đức (thang_long_van_hien — 5 lá)

export const THANG_LONG_VAN_HIEN_CARDS = Object.freeze([
  {
    id: 'le_thanh_tong', name: 'Lê Thánh Tông', kind: 'monster', sub: ['effect'],
    element: 'kim', tribe: ['vuong_trieu'], archetype: 'thang_long_van_hien',
    level: 7, atk: 2700, def: 2400, art: 'assets/cards/le_thanh_tong.jpg',
    text: 'Mỗi lượt 1 lần (Giai đoạn Chính): bỏ 1 lá trên tay, chọn phá 1 lá Phép/Bẫy trên sân địch.',
    effects: [{
      on: 'ignition', speed: 1, oncePerTurn: true, cost: { discard: 1 },
      target: { side: 'opp', zone: 'spellTrapField', count: 1 },
      do: [{ op: 'destroy' }]
    }]
  },
  {
    id: 'dao_duy_tu_hien_si', name: 'Đào Duy Từ · Hiền Sĩ', kind: 'monster', sub: ['effect'],
    element: 'moc', tribe: ['uu_si'], archetype: 'thang_long_van_hien',
    level: 4, atk: 1600, def: 1700, art: 'assets/cards/dao_duy_tu_hien_si.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: tìm 1 lá Phép Liên Tục từ Bộ bài lên tay.',
    effects: [{ on: 'normalSummon', speed: 1, oncePerTurn: true, do: [{ op: 'search', filter: { kind: 'spell', sub: 'continuous' } }] }]
  },
  {
    id: 'quan_che_hong_duc', name: 'Quân Chế Hồng Đức', kind: 'monster', sub: ['normal'],
    element: 'kim', tribe: ['quan_che'], archetype: 'thang_long_van_hien',
    level: 4, atk: 1700, def: 1400, art: 'assets/cards/quan_che_hong_duc.jpg',
    text: 'Đội quân chính quy huấn luyện theo quy chế Hồng Đức, kỷ luật nghiêm minh.',
    effects: []
  },
  {
    id: 'tho_ren_duc_kiem', name: 'Thợ Rèn Đúc Kiếm', kind: 'monster', sub: ['flip', 'effect'],
    element: 'kim', tribe: ['quan_che'], archetype: 'thang_long_van_hien',
    level: 3, atk: 1000, def: 1500, art: 'assets/cards/tho_ren_duc_kiem.jpg',
    text: 'Mỗi lượt 1 lần khi Lật: tìm 1 lá Phép Trang Bị từ Bộ bài lên tay.',
    effects: [{ on: 'flip', speed: 1, oncePerTurn: true, mandatory: true, do: [{ op: 'search', filter: { kind: 'spell', subs: ['equip'] } }] }]
  },
  {
    id: 'hoang_trieu_hong_duc_lenh', name: 'Hoàng Triều Hồng Đức Lệnh', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'kim', tribe: ['vuong_trieu'], archetype: 'thang_long_van_hien',
    level: 8, atk: 3000, def: 2600, materials: ['le_thanh_tong', 'dao_duy_tu_hien_si'],
    art: 'assets/cards/hoang_trieu_hong_duc_lenh.jpg',
    text: 'Dung hợp: Lê Thánh Tông + Đào Duy Từ · Hiền Sĩ. Mỗi lượt 1 lần khi Triệu hồi Dung hợp: tăng 200 ATK cho các quái phe mình cùng hệ/archetype đến hết lượt.',
    effects: [{
      on: 'fusionSummon', speed: 1, oncePerTurn: true, mandatory: true,
      do: [{ op: 'modifyStat', scope: 'sameElementOrArchetype', atk: 200, duration: 'endOfTurn' }]
    }]
  }
]);
