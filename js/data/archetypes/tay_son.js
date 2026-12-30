// Archetype 6: Đại Quân Tây Sơn (tay_son — 10 lá)

export const TAY_SON_CARDS = Object.freeze([
  {
    id: 'quang_trung', name: 'Quang Trung', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['vuong_trieu'], archetype: 'tay_son',
    level: 8, atk: 3000, def: 2200, piercing: true, art: 'assets/cards/quang_trung.jpg',
    text: 'Có Xuyên phá. Khi lá này phá hủy 1 quái địch trong chiến đấu: gây 200 sát thương lên LP địch.',
    effects: [{ on: 'battleDestroy', speed: 1, mandatory: true, do: [{ op: 'damage', side: 'opp', amount: 200 }] }]
  },
  {
    id: 'hoang_de_quang_trung_ngoc_hoi', name: 'Hoàng Đế Quang Trung · Ngọc Hồi', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['vuong_trieu'], archetype: 'tay_son',
    level: 8, atk: 3000, def: 2400, piercing: true, oncePerTurn: true,
    art: 'assets/cards/hoang_de_quang_trung_ngoc_hoi.jpg',
    text: 'Có Xuyên phá. Mỗi lượt 1 lần khi được triệu hồi ngửa: chọn phá 1 quái địch ở thế Thủ.',
    effects: [
      { on: 'normalSummon', optGroup: 'onSummon', speed: 1, oncePerTurn: true, target: { side: 'opp', zone: 'monster', position: 'DEF', count: 1 }, do: [{ op: 'destroy' }] },
      { on: 'specialSummon', optGroup: 'onSummon', speed: 1, oncePerTurn: true, target: { side: 'opp', zone: 'monster', position: 'DEF', count: 1 }, do: [{ op: 'destroy' }] },
      { on: 'flip', optGroup: 'onSummon', speed: 1, oncePerTurn: true, condition: { summonedKind: 'flip' }, target: { side: 'opp', zone: 'monster', position: 'DEF', count: 1 }, do: [{ op: 'destroy' }] }
    ]
  },
  {
    id: 'bui_thi_xuan', name: 'Bùi Thị Xuân', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['xung_kich'], archetype: 'tay_son',
    level: 5, atk: 2200, def: 1800, piercing: true, art: 'assets/cards/bui_thi_xuan.jpg',
    text: 'Có Xuyên phá. Khi tuyên bố tấn công: tăng 100 ATK cho lá này đến hết lượt.',
    effects: [{ on: 'attackDeclared', speed: 1, mandatory: true, do: [{ op: 'modifyStat', scope: 'self', atk: 100, duration: 'endOfTurn' }] }]
  },
  {
    id: 'nguyen_nhac_tay_son', name: 'Nguyễn Nhạc · Tây Sơn', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['vuong_trieu'], archetype: 'tay_son',
    level: 6, atk: 2400, def: 1900, art: 'assets/cards/nguyen_nhac_tay_son.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: thu hồi 1 lá Hành Quân Thần Tốc từ Mộ lên tay.',
    effects: [{
      on: 'normalSummon', speed: 1, oncePerTurn: true,
      target: { side: 'self', zone: 'grave', ids: ['hanh_quan_than_toc'], count: 1 },
      do: [{ op: 'returnToHand', from: 'grave' }]
    }]
  },
  {
    id: 'nguyen_lu_tay_son', name: 'Nguyễn Lữ · Tây Sơn', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['xung_kich'], archetype: 'tay_son',
    level: 5, atk: 2100, def: 1700, art: 'assets/cards/nguyen_lu_tay_son.jpg',
    text: 'Mỗi lượt 1 lần khi tuyên bố tấn công quái địch: giảm 200 ATK và 200 DEF của quái mục tiêu đến hết lượt.',
    effects: [{
      on: 'attackDeclared', speed: 1, oncePerTurn: true, mandatory: true,
      condition: { hasFaceUpBattleTarget: true },
      do: [{ op: 'modifyStat', scope: 'battleTarget', atk: -200, def: -200, duration: 'endOfTurn' }]
    }]
  },
  {
    id: 'tuong_binh_tay_son', name: 'Tượng Binh Tây Sơn', kind: 'monster', sub: ['normal'],
    element: 'tho', tribe: ['xung_kich'], archetype: 'tay_son',
    level: 4, atk: 1800, def: 1600, art: 'assets/cards/tuong_binh_tay_son.jpg',
    text: 'Đội voi chiến thiện nghệ càn quét đội hình địch.',
    effects: []
  },
  {
    id: 'phao_thu_than_cong', name: 'Pháo Thủ Thần Công', kind: 'monster', sub: ['normal'],
    element: 'hoa', tribe: ['phao_binh'], archetype: 'tay_son',
    level: 4, atk: 1800, def: 1000, art: 'assets/cards/phao_thu_than_cong.jpg',
    text: 'Binh chủng hỏa lực uy chấn chiến trường.',
    effects: []
  },
  {
    id: 'than_toc_tay_son', name: 'Thần Tốc Tây Sơn', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'hoa', tribe: ['xung_kich'], archetype: 'tay_son',
    level: 8, atk: 3200, def: 2500, piercing: true, materials: ['quang_trung', 'bui_thi_xuan'],
    art: 'assets/cards/than_toc_tay_son.jpg',
    text: 'Dung hợp: Quang Trung + Bùi Thị Xuân. Có Xuyên phá. Mỗi lượt 1 lần khi Triệu hồi Dung hợp: gây 600 sát thương lên LP địch.',
    effects: [{ on: 'fusionSummon', speed: 1, oncePerTurn: true, mandatory: true, do: [{ op: 'damage', side: 'opp', amount: 600 }] }]
  },
  {
    id: 'hanh_quan_than_toc', name: 'Hành Quân Thần Tốc', kind: 'spell', sub: ['quick'], archetype: 'tay_son',
    art: 'assets/cards/hanh_quan_than_toc.jpg',
    text: 'Phép Tức Thời: Chọn 1 quái ngửa phe mình tăng 300 ATK đến hết lượt.',
    effects: [{
      on: 'activate', speed: 2, damageStepOk: true,
      target: { side: 'self', zone: 'monster', faceUp: true, count: 1 },
      do: [{ op: 'modifyStat', atk: 300, duration: 'endOfTurn' }]
    }]
  },
  {
    id: 'trong_tran', name: 'Trống Trận', kind: 'spell', sub: ['continuous'], archetype: 'tay_son',
    art: 'assets/cards/trong_tran.jpg',
    text: 'Phép Liên Tục: Toàn bộ quái phe mình tăng 100 ATK. Mỗi Giai đoạn Chuẩn bị của mình: gây 100 sát thương lên LP địch.',
    effects: [
      { on: 'continuous', do: [{ op: 'modifyStat', scope: 'allSelfMonsters', atk: 100 }] },
      { on: 'standby', speed: 1, mandatory: true, do: [{ op: 'damage', side: 'opp', amount: 100 }] }
    ]
  }
]);
