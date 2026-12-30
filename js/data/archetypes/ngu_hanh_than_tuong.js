// Archetype 17: Ngũ Hành Thần Tướng (ngu_hanh_than_tuong — 22 lá: 7 quái nền, 10 Dung hợp, 5 hỗ trợ — phong cách Elemental HERO)

export const NGU_HANH_THAN_TUONG_CARDS = Object.freeze([
  {
    id: 'kim_than_tuong', name: 'Kim Thần Tướng', kind: 'monster', sub: ['effect'],
    element: 'kim', tribe: ['danh_tuong'], archetype: 'ngu_hanh_than_tuong',
    level: 4, atk: 1600, def: 1400, art: 'assets/cards/kim_than_tuong.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: tìm 1 lá Dung Hợp Hào Khí từ Bộ bài lên tay.',
    effects: [{ on: 'normalSummon', speed: 1, oncePerTurn: true, do: [{ op: 'search', filter: { ids: ['dung_hop_hao_khi'] } }] }]
  },
  {
    id: 'moc_than_tuong', name: 'Mộc Thần Tướng', kind: 'monster', sub: ['effect'],
    element: 'moc', tribe: ['ve_binh'], archetype: 'ngu_hanh_than_tuong',
    level: 4, atk: 1200, def: 1600, art: 'assets/cards/moc_than_tuong.jpg',
    text: 'Mỗi lượt 1 lần khi bị phá hủy: có thể Triệu hồi Đặc biệt 1 quái Ngũ Hành Thần Tướng cấp ≤ 4 từ trên tay.',
    effects: [{
      on: 'destroyed', speed: 1, oncePerTurn: true,
      do: [{ op: 'specialSummon', from: 'hand', optional: true, filter: { kind: 'monster', archetype: 'ngu_hanh_than_tuong', maxLevel: 4 } }]
    }]
  },
  {
    id: 'thuy_than_tuong', name: 'Thủy Thần Tướng', kind: 'monster', sub: ['effect'],
    element: 'thuy', tribe: ['van_vo'], archetype: 'ngu_hanh_than_tuong',
    level: 4, atk: 800, def: 1200, art: 'assets/cards/thuy_than_tuong.jpg',
    text: 'Mỗi lượt 1 lần khi triệu hồi: rút 1 lá bài, sau đó bỏ 1 lá trên tay vào Mộ.',
    effects: [
      { on: 'normalSummon', optGroup: 'onSummon', speed: 1, oncePerTurn: true, do: [{ op: 'draw', side: 'self', count: 1, thenDiscard: 1 }] },
      { on: 'specialSummon', optGroup: 'onSummon', speed: 1, oncePerTurn: true, do: [{ op: 'draw', side: 'self', count: 1, thenDiscard: 1 }] }
    ]
  },
  {
    id: 'hoa_than_tuong', name: 'Hỏa Thần Tướng', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['xung_kich'], archetype: 'ngu_hanh_than_tuong',
    level: 4, atk: 1800, def: 1000, art: 'assets/cards/hoa_than_tuong.jpg',
    text: 'Khi phá hủy quái địch trong chiến đấu: gây thêm 300 sát thương lên LP đối thủ.',
    effects: [{ on: 'battleDestroy', speed: 1, mandatory: true, do: [{ op: 'damage', side: 'opp', amount: 300 }] }]
  },
  {
    id: 'tho_than_tuong', name: 'Thổ Thần Tướng', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['ve_binh'], archetype: 'ngu_hanh_than_tuong',
    level: 3, atk: 800, def: 2000, battleDestroyImmuneOpt: true, art: 'assets/cards/tho_than_tuong.jpg',
    text: 'Mỗi lượt 1 lần, lá này không bị phá hủy trong chiến đấu.',
    effects: []
  },
  {
    id: 'loi_kiem_than_tuong', name: 'Lôi Kiếm Thần Tướng', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'kim', tribe: ['xung_kich'], archetype: 'ngu_hanh_than_tuong',
    level: 7, atk: 2400, def: 1800, piercing: true, materials: ['kim_than_tuong', 'hoa_than_tuong'],
    art: 'assets/cards/loi_kiem_than_tuong.jpg',
    text: 'Dung hợp: Kim Thần Tướng + Hỏa Thần Tướng. Có Xuyên phá. Liên tục: tăng 300 ATK cho mỗi quái Ngũ Hành Thần Tướng KHÁC đang ngửa trên sân (cả 2 bên).',
    effects: [{ on: 'continuous', do: [{ op: 'otherArchetypeFieldCountStat', scope: 'self', archetype: 'ngu_hanh_than_tuong', atkPerCard: 300 }] }]
  },
  {
    id: 'sam_lam_than_tuong', name: 'Sâm Lâm Thần Tướng', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'moc', tribe: ['uu_si'], archetype: 'ngu_hanh_than_tuong',
    level: 7, atk: 2000, def: 2400, materials: ['moc_than_tuong', 'thuy_than_tuong'],
    art: 'assets/cards/sam_lam_than_tuong.jpg',
    text: 'Dung hợp: Mộc Thần Tướng + Thủy Thần Tướng. Đầu lượt của chủ lá (Chuẩn bị): chủ lá hồi 300 LP.',
    effects: [{ on: 'standby', speed: 1, mandatory: true, do: [{ op: 'heal', side: 'self', amount: 300 }] }]
  },
  {
    id: 'dung_nham_than_tuong', name: 'Dung Nham Thần Tướng', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'hoa', tribe: ['phao_binh'], archetype: 'ngu_hanh_than_tuong',
    level: 7, atk: 2200, def: 2200, materials: ['hoa_than_tuong', 'tho_than_tuong'],
    art: 'assets/cards/dung_nham_than_tuong.jpg',
    text: 'Dung hợp: Hỏa Thần Tướng + Thổ Thần Tướng. Mỗi lượt 1 lần khi triệu hồi: chọn phá hủy 1 quái ở thế Thủ trên sân đối thủ.',
    effects: [
      { on: 'fusionSummon', optGroup: 'onSummon', speed: 1, oncePerTurn: true, target: { side: 'opp', zone: 'monster', position: 'DEF', count: 1 }, do: [{ op: 'destroy' }] },
      { on: 'specialSummon', optGroup: 'onSummon', speed: 1, oncePerTurn: true, target: { side: 'opp', zone: 'monster', position: 'DEF', count: 1 }, do: [{ op: 'destroy' }] }
    ]
  },
  {
    id: 'hoa_duc_than_tuong', name: 'Hỏa Dực Thần Tướng', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'hoa', tribe: ['xung_kich'], archetype: 'ngu_hanh_than_tuong',
    level: 6, atk: 2100, def: 1200, materials: ['moc_than_tuong', 'hoa_than_tuong'],
    art: 'assets/cards/hoa_duc_than_tuong.jpg',
    text: 'Dung hợp: Mộc Thần Tướng + Hỏa Thần Tướng. Khi phá hủy quái địch trong chiến đấu và đưa vào Mộ: gây sát thương lên LP đối thủ bằng đúng ATK gốc của quái bị phá.',
    effects: [{ on: 'battleDestroy', speed: 1, mandatory: true, do: [{ op: 'damageDestroyedOrigAtk' }] }]
  },
  {
    id: 'ngu_hanh_chi_ton', name: 'Ngũ Hành Chí Tôn', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'kim', tribe: ['vuong_trieu'], archetype: 'ngu_hanh_than_tuong',
    level: 10, atk: 3500, def: 3000, immuneToOppEffectDestroy: true,
    materials: ['kim_than_tuong', 'moc_than_tuong', 'thuy_than_tuong', 'hoa_than_tuong', 'tho_than_tuong'],
    art: 'assets/cards/ngu_hanh_chi_ton.jpg',
    text: 'Dung hợp: Kim + Mộc + Thủy + Hỏa + Thổ Thần Tướng. Liên tục: không thể bị hiệu ứng của đối thủ phá hủy. Khi Triệu hồi Dung hợp: phá hủy toàn bộ quái vật trên sân đối thủ.',
    effects: [{ on: 'fusionSummon', speed: 1, oncePerTurn: true, mandatory: true, do: [{ op: 'destroy', scope: 'allOppMonsters' }] }]
  },
  {
    id: 'hieu_trieu_than_tuong', name: 'Hiệu Triệu Thần Tướng', kind: 'spell', sub: ['normal'], archetype: 'ngu_hanh_than_tuong',
    art: 'assets/cards/hieu_trieu_than_tuong.jpg',
    text: 'Phép Thường (mỗi lượt 1 lần): Tìm 1 quái Ngũ Hành Thần Tướng từ Bộ bài lên tay.',
    effects: [{ on: 'activate', speed: 1, oncePerTurn: true, do: [{ op: 'search', filter: { kind: 'monster', archetype: 'ngu_hanh_than_tuong' } }] }]
  },
  {
    id: 'ngu_hanh_tran', name: 'Ngũ Hành Trận', kind: 'spell', sub: ['field'], archetype: 'ngu_hanh_than_tuong',
    art: 'assets/cards/ngu_hanh_tran.jpg',
    text: 'Phép Môi Trường: Quái Ngũ Hành Thần Tướng phe mình được tăng 500 ATK trong giao chiến khi tấn công quái địch có ATK cao hơn.',
    effects: []
  },
  {
    id: 'ho_tuong', name: 'Hộ Tướng', kind: 'trap', sub: ['normal'], archetype: 'ngu_hanh_than_tuong',
    art: 'assets/cards/ho_tuong.jpg',
    text: 'Bẫy Thường: Khi quái Ngũ Hành Thần Tướng phe mình bị chọn làm mục tiêu tấn công: hủy đòn tấn công đó.',
    effects: [{
      on: 'oppAttackDeclared', speed: 2,
      condition: { targetArchetype: 'ngu_hanh_than_tuong' },
      do: [{ op: 'negateAttack' }]
    }]
  },
  {
    id: 'da_tam_than_tuong', name: 'Dã Tâm Thần Tướng', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['nghia_quan'], archetype: 'ngu_hanh_than_tuong', trapImmune: true,
    level: 4, atk: 1500, def: 1600, art: 'assets/cards/da_tam_than_tuong.jpg',
    text: 'Liên tục: Không chịu tác dụng của bất kỳ hiệu ứng lá Bẫy nào.',
    effects: []
  },
  {
    id: 'dao_phong_than_tuong', name: 'Đao Phong Thần Tướng', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['xung_kich'], archetype: 'ngu_hanh_than_tuong', piercing: true,
    level: 7, atk: 2600, def: 1800, art: 'assets/cards/dao_phong_than_tuong.jpg',
    text: 'Có Xuyên phá: khi tấn công quái ở thế Thủ, gây sát thương chênh lệch ATK - DEF lên LP đối thủ.',
    effects: []
  },
  {
    id: 'quang_duc_than_tuong', name: 'Quang Dực Thần Tướng', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'kim', tribe: ['xung_kich'], archetype: 'ngu_hanh_than_tuong',
    level: 8, atk: 2500, def: 2100, materials: ['hoa_duc_than_tuong', 'kim_than_tuong'],
    art: 'assets/cards/quang_duc_than_tuong.jpg',
    text: 'Dung hợp: Hỏa Dực Thần Tướng + Kim Thần Tướng. Liên tục: tăng 300 ATK cho mỗi quái Ngũ Hành Thần Tướng trong Mộ mình. Khi phá quái địch trong chiến đấu: gây sát thương bằng ATK gốc của quái đó.',
    effects: [
      { on: 'continuous', do: [{ op: 'graveArchetypeCountStat', scope: 'self', side: 'self', archetype: 'ngu_hanh_than_tuong', kind: 'monster', atkPerCard: 300 }] },
      { on: 'battleDestroy', speed: 1, mandatory: true, do: [{ op: 'damageDestroyedOrigAtk' }] }
    ]
  },
  {
    id: 'cuong_phong_than_tuong', name: 'Cuồng Phong Thần Tướng', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'moc', tribe: ['danh_tuong'], archetype: 'ngu_hanh_than_tuong',
    level: 8, atk: 2800, def: 2800, materials: ['moc_than_tuong', 'kim_than_tuong', 'thuy_than_tuong'],
    art: 'assets/cards/cuong_phong_than_tuong.jpg',
    text: 'Dung hợp: Mộc + Kim + Thủy Thần Tướng. Giai đoạn Chính: gửi 1 lá khác phe mình trên sân xuống Mộ, chọn 1 quái mình: quái đó không bị phá trong chiến đấu khi lá này còn ngửa trên sân.',
    effects: [{ on: 'ignition', speed: 1, cost: { sendOtherFieldCardToGrave: 1 }, target: { side: 'self', zone: 'monster', count: 1 }, do: [{ op: 'protectBattleWhileSourceFaceUp' }] }]
  },
  {
    id: 'kim_loi_than_tuong', name: 'Kìm Lôi Thần Tướng', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'tho', tribe: ['xung_kich'], archetype: 'ngu_hanh_than_tuong', piercing: true,
    level: 8, atk: 2600, def: 2300, materials: ['dao_phong_than_tuong', 'kim_than_tuong'],
    art: 'assets/cards/kim_loi_than_tuong.jpg',
    text: 'Dung hợp: Đao Phong Thần Tướng + Kim Thần Tướng. Có Xuyên phá. Mỗi lượt 1 lần (Giai đoạn Chính): bỏ 1 lá trên tay, chọn phá 1 quái địch ở thế Công.',
    effects: [{ on: 'ignition', speed: 1, oncePerTurn: true, cost: { discard: 1 }, target: { side: 'opp', zone: 'monster', position: 'ATK', count: 1 }, do: [{ op: 'destroy' }] }]
  },
  {
    id: 'da_dao_than_tuong', name: 'Dã Đao Thần Tướng', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'tho', tribe: ['xung_kich'], archetype: 'ngu_hanh_than_tuong', multiAttackAllOppMonsters: true,
    level: 8, atk: 2600, def: 2300, materials: ['da_tam_than_tuong', 'dao_phong_than_tuong'],
    art: 'assets/cards/da_dao_than_tuong.jpg',
    text: 'Dung hợp: Dã Tâm Thần Tướng + Đao Phong Thần Tướng. Có thể tấn công toàn bộ quái vật trên sân đối thủ, mỗi quái 1 lần.',
    effects: []
  },
  {
    id: 'loi_thach_cu_than', name: 'Lôi Thạch Cự Thần', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'kim', tribe: ['ve_binh'], archetype: 'ngu_hanh_than_tuong',
    level: 6, atk: 2400, def: 1500, materials: ['kim_than_tuong', 'tho_than_tuong'],
    art: 'assets/cards/loi_thach_cu_than.jpg',
    text: 'Dung hợp: Kim Thần Tướng + Thổ Thần Tướng. Mỗi lượt 1 lần (Giai đoạn Chính): bỏ 1 lá trên tay, chọn phá 1 quái ngửa trên sân có ATK gốc thấp hơn ATK của lá này.',
    effects: [{ on: 'ignition', speed: 1, oncePerTurn: true, cost: { discard: 1 }, target: { side: 'any', zone: 'monster', faceUp: true, origAtkLessThanSourceAtk: true, count: 1 }, do: [{ op: 'destroy' }] }]
  },
  {
    id: 'hoi_khi_dung_hop', name: 'Hồi Khí Dung Hợp', kind: 'spell', sub: ['normal'],
    element: 'kim', tribe: [], archetype: 'ngu_hanh_than_tuong',
    art: 'assets/cards/hoi_khi_dung_hop.jpg',
    text: 'Phép Thường: Chọn lấy từ Mộ bạn về tay 1 lá "Dung Hợp Hào Khí" và 1 quái vật đã dùng làm nguyên liệu Dung hợp.',
    effects: [{
      on: 'activate', speed: 1, requireAllTargets: true,
      targets: [
        { side: 'self', zone: 'grave', id: 'dung_hop_hao_khi', count: 1 },
        { side: 'self', zone: 'grave', kind: 'monster', usedAsFusionMaterial: true, count: 1 }
      ],
      do: [{ op: 'returnTargetsToHand' }]
    }]
  },
  {
    id: 'ky_tich_dung_hop', name: 'Kỳ Tích Dung Hợp', kind: 'spell', sub: ['normal'],
    element: 'kim', tribe: [], archetype: 'ngu_hanh_than_tuong',
    art: 'assets/cards/ky_tich_dung_hop.jpg',
    text: 'Phép Thường: Triệu hồi Dung hợp 1 quái Ngũ Hành Thần Tướng từ Bộ bài Phụ bằng cách trục xuất nguyên liệu trên sân hoặc trong Mộ của bạn.',
    effects: [{ on: 'activate', speed: 1, do: [{ op: 'specialSummon', mode: 'miracleFusion', archetype: 'ngu_hanh_than_tuong' }] }]
  }
]);
