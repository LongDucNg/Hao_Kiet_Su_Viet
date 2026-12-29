// Archetype 2: Hào Khí Đông A (dong_a — 12 lá)

export const DONG_A_CARDS = Object.freeze([
  {
    id: 'tran_hung_dao', name: 'Trần Hưng Đạo', kind: 'monster', sub: ['effect'],
    element: 'kim', tribe: ['danh_tuong'], archetype: 'dong_a',
    level: 8, atk: 3000, def: 2500, art: 'assets/cards/tran_hung_dao.jpg',
    text: 'Khi Triệu hồi Thường: bỏ 1 lá trên tay, chọn phá 1 quái ngửa trên sân địch.',
    effects: [{
      on: 'normalSummon', speed: 1, cost: { discard: 1 },
      target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 },
      do: [{ op: 'destroy' }]
    }]
  },
  {
    id: 'tran_quang_khai', name: 'Trần Quang Khải', kind: 'monster', sub: ['normal'],
    element: 'kim', tribe: ['van_vo'], archetype: 'dong_a',
    level: 6, atk: 2500, def: 2000, art: 'assets/cards/tran_quang_khai.jpg',
    text: 'Danh tướng văn võ song toàn nhà Trần, công phá sắc bén.',
    effects: []
  },
  {
    id: 'tran_binh_trong', name: 'Trần Bình Trọng', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['ve_binh'], archetype: 'dong_a',
    level: 5, atk: 2100, def: 2000, art: 'assets/cards/tran_binh_trong.jpg',
    text: 'Mỗi lượt 1 lần khi lá này bị phá hủy và vào Mộ: rút 1 lá bài.',
    effects: [{ on: 'destroyed', speed: 1, oncePerTurn: true, mandatory: true, do: [{ op: 'draw', side: 'self', count: 1 }] }]
  },
  {
    id: 'tran_quoc_toan', name: 'Trần Quốc Toản', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['xung_kich'], archetype: 'dong_a',
    level: 4, atk: 1800, def: 1200, art: 'assets/cards/tran_quoc_toan.jpg',
    text: 'Khi tuyên bố tấn công quái có ATK cao hơn lá này: tăng 200 ATK cho lá này đến hết lượt.',
    effects: [{
      on: 'attackDeclared', speed: 1, mandatory: true, condition: { targetHigherAtk: true },
      do: [{ op: 'modifyStat', scope: 'self', atk: 200, duration: 'endOfTurn' }]
    }]
  },
  {
    id: 'tran_quoc_toan_pha_dich', name: 'Trần Quốc Toản · Phá Địch', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['xung_kich'], archetype: 'dong_a',
    level: 5, atk: 2200, def: 1800, art: 'assets/cards/tran_quoc_toan_pha_dich.jpg',
    text: 'Mỗi lượt 1 lần khi tuyên bố tấn công quái có ATK cao hơn lá này: tăng 200 ATK cho lá này đến hết lượt.',
    effects: [{
      on: 'attackDeclared', speed: 1, oncePerTurn: true, mandatory: true, condition: { targetHigherAtk: true },
      do: [{ op: 'modifyStat', scope: 'self', atk: 200, duration: 'endOfTurn' }]
    }]
  },
  {
    id: 'pham_ngu_lao', name: 'Phạm Ngũ Lão', kind: 'monster', sub: ['effect'],
    element: 'kim', tribe: ['xung_kich'], archetype: 'dong_a',
    level: 4, atk: 1800, def: 1500, art: 'assets/cards/pham_ngu_lao.jpg',
    text: 'Liên tục: nếu trên sân phe mình có ít nhất 1 quái khác, lá này được tăng 100 ATK.',
    effects: [{ on: 'continuous', condition: { hasOtherMonster: true }, do: [{ op: 'modifyStat', scope: 'self', atk: 100 }] }]
  },
  {
    id: 'pham_ngu_lao_dong_a', name: 'Phạm Ngũ Lão · Đông A', kind: 'monster', sub: ['effect'],
    element: 'kim', tribe: ['xung_kich'], archetype: 'dong_a',
    level: 4, atk: 1800, def: 1500, art: 'assets/cards/pham_ngu_lao_dong_a.jpg',
    text: 'Liên tục: nếu trên sân phe mình có quái khác cùng Tộc, lá này được tăng 200 ATK.',
    effects: [{ on: 'continuous', condition: { sameTribeOnField: true }, do: [{ op: 'modifyStat', scope: 'self', atk: 200 }] }]
  },
  {
    id: 'hao_khi_dong_a', name: 'Hào Khí Đông A', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'kim', tribe: ['vuong_trieu'], archetype: 'dong_a',
    level: 8, atk: 3100, def: 2600, materials: ['tran_hung_dao', 'pham_ngu_lao'],
    art: 'assets/cards/hao_khi_dong_a.jpg',
    text: 'Dung hợp: Trần Hưng Đạo + Phạm Ngũ Lão. Mỗi lượt 1 lần khi Triệu hồi Dung hợp: chọn trục xuất 1 quái ngửa trên sân địch.',
    effects: [{
      on: 'fusionSummon', speed: 1, oncePerTurn: true,
      target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 },
      do: [{ op: 'banish' }]
    }]
  },
  {
    id: 'binh_thu_yeu_luoc', name: 'Binh Thư Yếu Lược', kind: 'spell', sub: ['equip'], archetype: 'dong_a',
    art: 'assets/cards/binh_thu_yeu_luoc.jpg',
    text: 'Phép Trang Bị: Gắn vào 1 quái ngửa phe mình: tăng 200 ATK và 200 DEF. Mỗi lượt 1 lần khi quái đó phá hủy quái địch trong chiến đấu: rút 1 lá.',
    effects: [
      { on: 'activate', speed: 1, target: { side: 'self', zone: 'monster', faceUp: true, count: 1 }, do: [{ op: 'equip', atk: 200, def: 200 }] },
      { on: 'equippedBattleDestroy', speed: 1, oncePerTurn: true, mandatory: true, do: [{ op: 'draw', side: 'self', count: 1 }] }
    ]
  },
  {
    id: 'hich_tuong_si', name: 'Hịch Tướng Sĩ', kind: 'spell', sub: ['continuous'], archetype: 'dong_a',
    art: 'assets/cards/hich_tuong_si.jpg',
    text: 'Phép Liên Tục: Mỗi lượt 1 lần (Giai đoạn Chính), trả 500 LP để chọn 1 quái ngửa phe mình tăng vĩnh viễn 200 ATK (không cộng dồn trên cùng 1 quái).',
    effects: [{
      on: 'ignition', speed: 1, oncePerTurn: true, cost: { lp: 500 },
      target: { side: 'self', zone: 'monster', faceUp: true, noDuplicateSpellBuff: true, count: 1 },
      do: [{ op: 'modifyStat', atk: 200, duration: 'permanent' }]
    }]
  },
  {
    id: 'dung_hop_hao_khi', name: 'Dung Hợp Hào Khí', kind: 'spell', sub: ['normal'], archetype: 'dong_a',
    art: 'assets/cards/dung_hop_hao_khi.jpg',
    text: 'Triệu hồi Dung hợp 1 quái Dung hợp từ Bộ bài Phụ, bằng cách gửi các Nguyên liệu Dung hợp của nó từ tay hoặc sân của bạn vào Mộ.',
    effects: [{ on: 'activate', speed: 1, do: [{ op: 'specialSummon', mode: 'fusion' }] }]
  },
  {
    id: 'vuon_khong_nha_trong', name: 'Vườn Không Nhà Trống', kind: 'trap', sub: ['normal'], archetype: 'dong_a',
    art: 'assets/cards/vuon_khong_nha_trong.jpg',
    text: 'Bẫy Thường: Khi quái địch tuyên bố tấn công: phá Phép Môi Trường địch (nếu có) và giảm 400 ATK toàn bộ quái địch đến hết lượt.',
    effects: [{
      on: 'oppAttackDeclared', speed: 2,
      do: [
        { op: 'destroy', scope: 'oppField' },
        { op: 'modifyStat', scope: 'allOppMonsters', atk: -400, duration: 'endOfTurn' }
      ]
    }]
  }
]);
