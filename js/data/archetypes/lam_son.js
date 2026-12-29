// Archetype 1: Khởi Nghĩa Lam Sơn (lam_son — 14 lá)

export const LAM_SON_CARDS = Object.freeze([
  {
    id: 'le_loi', name: 'Lê Lợi', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['vuong_trieu'], archetype: 'lam_son',
    level: 6, atk: 2300, def: 2100, art: 'assets/cards/le_loi.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: tìm 1 lá Thuận Thiên Kiếm từ Bộ bài lên tay.',
    effects: [{ on: 'normalSummon', speed: 1, oncePerTurn: true, do: [{ op: 'search', filter: { ids: ['thuan_thien_kiem'] } }] }]
  },
  {
    id: 'le_loi_binh_dinh_vuong', name: 'Lê Lợi · Bình Định Vương', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['vuong_trieu'], archetype: 'lam_son',
    level: 7, atk: 2600, def: 2200, art: 'assets/cards/le_loi_binh_dinh_vuong.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: thu hồi 1 lá Thuận Thiên Kiếm từ Mộ lên tay.',
    effects: [{
      on: 'normalSummon', speed: 1, oncePerTurn: true,
      target: { side: 'self', zone: 'grave', ids: ['thuan_thien_kiem'], count: 1 },
      do: [{ op: 'returnToHand', from: 'grave' }]
    }]
  },
  {
    id: 'le_lai', name: 'Lê Lai', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['ve_binh'], archetype: 'lam_son',
    level: 4, atk: 1500, def: 1900, art: 'assets/cards/le_lai.jpg',
    text: 'Hiệu ứng Tức Thời (Tốc độ 2): hiến tế lá này trên sân, chọn 1 quái ngửa khác phe mình tăng 600 ATK và 600 DEF đến hết lượt.',
    effects: [{
      on: 'quick', speed: 2, cost: { tributeSelf: true },
      target: { side: 'self', zone: 'monster', faceUp: true, excludeSelf: true, count: 1 },
      do: [{ op: 'modifyStat', atk: 600, def: 600, duration: 'endOfTurn' }]
    }]
  },
  {
    id: 'nguyen_trai', name: 'Nguyễn Trãi', kind: 'monster', sub: ['effect'],
    element: 'moc', tribe: ['van_vo'], archetype: 'lam_son',
    level: 3, atk: 1200, def: 1800, art: 'assets/cards/nguyen_trai.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: tìm 1 lá Phép bất kỳ (trừ Bình Ngô Đại Cáo) từ Bộ bài lên tay.',
    effects: [{ on: 'normalSummon', speed: 1, oncePerTurn: true, do: [{ op: 'search', filter: { kind: 'spell', excludeIds: ['binh_ngo_dai_cao'] } }] }]
  },
  {
    id: 'nguyen_chich', name: 'Nguyễn Chích', kind: 'monster', sub: ['effect'],
    element: 'moc', tribe: ['danh_tuong'], archetype: 'lam_son',
    level: 4, atk: 1600, def: 1500, art: 'assets/cards/nguyen_chich.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: tìm 1 lá Phép Môi Trường từ Bộ bài lên tay.',
    effects: [{ on: 'normalSummon', speed: 1, oncePerTurn: true, do: [{ op: 'search', filter: { kind: 'spell', sub: 'field' } }] }]
  },
  {
    id: 'nguyen_xi', name: 'Nguyễn Xí', kind: 'monster', sub: ['normal'],
    element: 'hoa', tribe: ['xung_kich'], archetype: 'lam_son',
    level: 5, atk: 2300, def: 1700, art: 'assets/cards/nguyen_xi.jpg',
    text: 'Khai quốc công thần Lam Sơn, tiên phong xung trận phá vây.',
    effects: []
  },
  {
    id: 'nghia_quan_lam_son', name: 'Nghĩa Quân Lam Sơn', kind: 'monster', sub: ['normal'],
    element: 'moc', tribe: ['nghia_quan'], archetype: 'lam_son',
    level: 4, atk: 1800, def: 1200, art: 'assets/cards/nghia_quan_lam_son.jpg',
    text: 'Đội quân tinh nhuệ từ núi rừng Thanh Hóa, sức tiến công dũng mãnh.',
    effects: []
  },
  {
    id: 'luu_nhan_chu_lam_son', name: 'Lưu Nhân Chú', kind: 'monster', sub: ['effect'],
    element: 'moc', tribe: ['nghia_quan'], archetype: 'lam_son',
    level: 4, atk: 1700, def: 1500, art: 'assets/cards/luu_nhan_chu_lam_son.jpg',
    text: 'Mỗi lượt 1 lần khi lá này bị hiến tế: rút 1 lá bài.',
    effects: [{ on: 'tributed', speed: 1, oncePerTurn: true, mandatory: true, do: [{ op: 'draw', side: 'self', count: 1 }] }]
  },
  {
    id: 'binh_ngo_kiem_thanh', name: 'Bình Ngô Kiếm Thánh', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'kim', tribe: ['vuong_trieu'], archetype: 'lam_son',
    level: 8, atk: 3000, def: 2400, materials: ['le_loi', 'nguyen_trai'],
    art: 'assets/cards/binh_ngo_kiem_thanh.jpg',
    text: 'Dung hợp: Lê Lợi + Nguyễn Trãi. Liên tục bảo vệ Thuận Thiên Kiếm khỏi bị phá hủy 1 lần mỗi lượt. Khi được trang bị Thuận Thiên Kiếm, lá này tăng vĩnh viễn 200 ATK (ngoài chỉ số kiếm, không cộng dồn).',
    effects: [
      { on: 'continuous', do: [{ op: 'protectCard', targetId: 'thuan_thien_kiem', oncePerTurn: true }] },
      { on: 'equippedBy', equipId: 'thuan_thien_kiem', do: [{ op: 'modifyStat', scope: 'self', atk: 200, duration: 'permanent' }] }
    ]
  },
  {
    id: 'rung_lam_son', name: 'Rừng Lam Sơn', kind: 'spell', sub: ['field'], archetype: 'lam_son',
    art: 'assets/cards/rung_lam_son.jpg',
    text: 'Phép Môi Trường: Toàn bộ quái phe mình tăng 200 ATK và 100 DEF.',
    effects: [{ on: 'continuous', do: [{ op: 'modifyStat', scope: 'allSelfMonsters', atk: 200, def: 100 }] }]
  },
  {
    id: 'thuan_thien_kiem', name: 'Thuận Thiên Kiếm', kind: 'spell', sub: ['equip'], archetype: 'lam_son',
    art: 'assets/cards/thuan_thien_kiem.jpg',
    text: 'Phép Trang Bị: Gắn vào 1 quái ngửa phe mình: tăng 400 ATK và nhận kỹ năng Xuyên phá.',
    effects: [{ on: 'activate', speed: 1, target: { side: 'self', zone: 'monster', faceUp: true, count: 1 }, do: [{ op: 'equip', atk: 400, piercing: true }] }]
  },
  {
    id: 'binh_ngo_dai_cao', name: 'Bình Ngô Đại Cáo', kind: 'spell', sub: ['normal'], archetype: 'lam_son',
    art: 'assets/cards/binh_ngo_dai_cao.jpg',
    text: 'Phép Thường (Thắng đặc biệt): Chỉ kích hoạt khi trên sân phe mình có đồng thời Lê Lợi, Nguyễn Trãi và Thuận Thiên Kiếm đang ngửa: Bạn thắng ván đấu ngay lập tức!',
    effects: [{ on: 'activate', speed: 1, condition: { hasOnField: ['le_loi', 'nguyen_trai', 'thuan_thien_kiem'] }, do: [{ op: 'win', reason: 'SPECIAL_WIN' }] }]
  },
  {
    id: 'hoi_the_lung_nhai', name: 'Hội Thề Lũng Nhai', kind: 'spell', sub: ['normal'], archetype: 'lam_son',
    art: 'assets/cards/hoi_the_lung_nhai.jpg',
    text: 'Phép Thường (mỗi lượt 1 lần): Tìm 1 quái Lam Sơn cấp ≤ 4 từ Bộ bài lên tay.',
    effects: [{ on: 'activate', speed: 1, oncePerTurn: true, do: [{ op: 'search', filter: { kind: 'monster', archetype: 'lam_son', maxLevel: 4 } }] }]
  },
  {
    id: 'phuc_kich_chi_lang', name: 'Phục Kích Chi Lăng', kind: 'trap', sub: ['normal'], archetype: 'lam_son',
    art: 'assets/cards/phuc_kich_chi_lang.jpg',
    text: 'Bẫy Thường: Khi quái địch tuyên bố tấn công: chuyển quái đang tấn công sang thế thủ và giảm 700 ATK của nó đến hết lượt.',
    effects: [{
      on: 'oppAttackDeclared', speed: 2,
      do: [
        { op: 'changePosition', scope: 'attacker', to: 'DEF' },
        { op: 'modifyStat', scope: 'attacker', atk: -700, duration: 'endOfTurn' }
      ]
    }]
  }
]);
