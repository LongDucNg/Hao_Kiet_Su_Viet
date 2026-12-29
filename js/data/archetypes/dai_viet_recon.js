// Archetype 11: Mật Thám & Trinh Sát Đại Việt (dai_viet_recon — 8 lá)

export const DAI_VIET_RECON_CARDS = Object.freeze([
  {
    id: 'mat_tham_dai_viet', name: 'Mật Thám Đại Việt', kind: 'monster', sub: ['flip', 'effect'],
    element: 'thuy', tribe: ['mat_tham'], archetype: 'dai_viet_recon',
    level: 2, atk: 700, def: 1300, art: 'assets/cards/mat_tham_dai_viet.jpg',
    text: 'Lật: chọn phá 1 lá Phép/Bẫy trên sân địch.',
    effects: [{ on: 'flip', speed: 1, mandatory: true, target: { side: 'opp', zone: 'spellTrapField', count: 1 }, do: [{ op: 'destroy' }] }]
  },
  {
    id: 'cam_tu_xuong_giang', name: 'Đội Cảm Tử Xương Giang', kind: 'monster', sub: ['flip', 'effect'],
    element: 'hoa', tribe: ['mat_tham'], archetype: 'dai_viet_recon',
    level: 2, atk: 600, def: 1000, art: 'assets/cards/cam_tu_xuong_giang.jpg',
    text: 'Lật: chọn phá 1 quái trên sân địch.',
    effects: [{ on: 'flip', speed: 1, mandatory: true, target: { side: 'opp', zone: 'monster', count: 1 }, do: [{ op: 'destroy' }] }]
  },
  {
    id: 'su_gia_binh_ngo', name: 'Sứ Giả Bình Ngô', kind: 'monster', sub: ['flip', 'effect'],
    element: 'moc', tribe: ['su_gia'], archetype: 'dai_viet_recon',
    level: 2, atk: 800, def: 1200, art: 'assets/cards/su_gia_binh_ngo.jpg',
    text: 'Mỗi lượt 1 lần khi Lật: rút 1 lá bài.',
    effects: [{ on: 'flip', speed: 1, oncePerTurn: true, mandatory: true, do: [{ op: 'draw', side: 'self', count: 1 }] }]
  },
  {
    id: 'trinh_sat_bien_ai', name: 'Trinh Sát Biên Ải', kind: 'monster', sub: ['normal'],
    element: 'moc', tribe: ['mat_tham'], archetype: 'dai_viet_recon',
    level: 3, atk: 1400, def: 1400, art: 'assets/cards/trinh_sat_bien_ai.jpg',
    text: 'Quân do thám bền bỉ, cân bằng công và thủ.',
    effects: []
  },
  {
    id: 'mat_vu_dai_viet', name: 'Mật Vụ Đại Việt', kind: 'monster', sub: ['flip', 'effect'],
    element: 'thuy', tribe: ['mat_tham'], archetype: 'dai_viet_recon',
    level: 2, atk: 700, def: 1300, art: 'assets/cards/mat_vu_dai_viet.jpg',
    text: 'Mỗi lượt 1 lần khi Lật: chọn 1 quái ngửa địch chuyển sang thế thủ.',
    effects: [{ on: 'flip', speed: 1, oncePerTurn: true, mandatory: true, target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 }, do: [{ op: 'changePosition', to: 'DEF' }] }]
  },
  {
    id: 'su_gia_thong_hieu', name: 'Sứ Giả Thông Hiểu', kind: 'monster', sub: ['effect'],
    element: 'moc', tribe: ['su_gia'], archetype: 'dai_viet_recon',
    level: 3, atk: 1300, def: 1600, art: 'assets/cards/su_gia_thong_hieu.jpg',
    text: 'Mỗi lượt 1 lần (Giai đoạn Chính): bỏ 1 lá trên tay để tìm 1 lá Phép Tức Thời từ Bộ bài lên tay.',
    effects: [{ on: 'ignition', speed: 1, oncePerTurn: true, cost: { discard: 1 }, do: [{ op: 'search', filter: { kind: 'spell', sub: 'quick' } }] }]
  },
  {
    id: 'ke_phan_gian', name: 'Kế Phản Gián', kind: 'trap', sub: ['normal'], archetype: 'dai_viet_recon',
    art: 'assets/cards/ke_phan_gian.jpg',
    text: 'Bẫy Thường (mỗi lượt 1 lần): Chọn 1 quái ngửa của địch, giảm 400 ATK của nó đến hết lượt và bạn rút 1 lá bài.',
    effects: [{
      on: 'activate', speed: 2, oncePerTurn: true, damageStepOk: true,
      target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 },
      do: [{ op: 'modifyStat', atk: -400, duration: 'endOfTurn' }, { op: 'draw', side: 'self', count: 1 }]
    }]
  },
  {
    id: 'mang_luoi_mat_tham', name: 'Mạng Lưới Mật Thám', kind: 'trap', sub: ['continuous'], archetype: 'dai_viet_recon',
    art: 'assets/cards/mang_luoi_mat_tham.jpg',
    text: 'Bẫy Liên Tục: Mỗi Giai đoạn Chuẩn bị của địch: gây 200 sát thương lên LP địch.',
    effects: [{ on: 'oppStandby', speed: 1, mandatory: true, do: [{ op: 'damage', side: 'opp', amount: 200 }] }]
  }
]);
