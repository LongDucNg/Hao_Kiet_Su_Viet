// Archetype 9: Huyền Thoại Sơn Nam (son_nam_myth — 7 lá)

export const SON_NAM_MYTH_CARDS = Object.freeze([
  {
    id: 'lac_long_quan', name: 'Lạc Long Quân', kind: 'monster', sub: ['effect'],
    element: 'thuy', tribe: ['than_thoai'], archetype: 'son_nam_myth',
    level: 8, atk: 2900, def: 2600, art: 'assets/cards/lac_long_quan.jpg',
    text: 'Khi Triệu hồi Thường: chọn trục xuất 1 lá trong Mộ địch (nếu có) và tăng 200 ATK cho các quái phe mình cùng hệ/archetype đến hết lượt.',
    effects: [{
      on: 'normalSummon', speed: 1, allowZeroTargets: true,
      target: { side: 'opp', zone: 'grave', count: 1, optional: true },
      do: [{ op: 'banish' }, { op: 'modifyStat', scope: 'sameElementOrArchetype', atk: 200, duration: 'endOfTurn' }]
    }]
  },
  {
    id: 'thanh_giong', name: 'Thánh Gióng', kind: 'monster', sub: ['ritual', 'effect'],
    element: 'kim', tribe: ['than_thoai'], archetype: 'son_nam_myth',
    level: 8, atk: 3000, def: 2600, piercing: true, ritualSpell: 'thanh_giong_hien_linh',
    art: 'assets/cards/thanh_giong.jpg',
    text: 'Triệu hồi Nghi lễ bằng Thánh Gióng Hiển Linh. Có Xuyên phá. Mỗi lượt 1 lần khi Triệu hồi Nghi lễ: chọn phá 1 quái địch và/hoặc 1 lá Phép/Bẫy địch (có mục tiêu nào thì phá mục tiêu đó).',
    effects: [{
      on: 'ritualSummon', speed: 1, oncePerTurn: true, requireAllTargets: false,
      targets: [
        { side: 'opp', zone: 'monster', count: 1, optional: true },
        { side: 'opp', zone: 'spellTrapField', count: 1, optional: true }
      ],
      do: [{ op: 'destroy' }]
    }]
  },
  {
    id: 'son_tinh', name: 'Sơn Tinh', kind: 'monster', sub: ['ritual', 'effect'],
    element: 'tho', tribe: ['than_thoai'], archetype: 'son_nam_myth',
    level: 7, atk: 2700, def: 2800, ritualSpell: 'le_te_tan_vien',
    art: 'assets/cards/son_tinh.jpg',
    text: 'Triệu hồi Nghi lễ bằng Lễ Tế Tản Viên. Mỗi lượt 1 lần khi Triệu hồi Nghi lễ: phá Phép Môi Trường địch (nếu có) và tăng 200 ATK/DEF toàn bộ quái phe mình đến hết lượt.',
    effects: [{
      on: 'ritualSummon', speed: 1, oncePerTurn: true, mandatory: true,
      do: [
        { op: 'destroy', scope: 'oppField' },
        { op: 'modifyStat', scope: 'allSelfMonsters', atk: 200, def: 200, duration: 'endOfTurn' }
      ]
    }]
  },
  {
    id: 'au_co_tien_rong', name: 'Âu Cơ · Tiên Rồng', kind: 'monster', sub: ['ritual', 'effect'],
    element: 'moc', tribe: ['than_thoai'], archetype: 'son_nam_myth',
    level: 7, atk: 2700, def: 2500, ritualSpell: 'truyen_thuyet_nui_tan',
    art: 'assets/cards/au_co_tien_rong.jpg',
    text: 'Triệu hồi Nghi lễ bằng Truyền Thuyết Núi Tản. Mỗi lượt 1 lần khi Triệu hồi Nghi lễ: hồi 400 LP và tăng 200 DEF cho toàn bộ quái phe mình đến hết lượt đối thủ.',
    effects: [{
      on: 'ritualSummon', speed: 1, oncePerTurn: true, mandatory: true,
      do: [
        { op: 'heal', side: 'self', amount: 400 },
        { op: 'modifyStat', scope: 'allSelfMonsters', def: 200, duration: 'untilOppTurnEnd' }
      ]
    }]
  },
  {
    id: 'thanh_giong_hien_linh', name: 'Thánh Gióng Hiển Linh', kind: 'spell', sub: ['ritual'],
    archetype: 'son_nam_myth', ritualMonster: 'thanh_giong', art: 'assets/cards/thanh_giong_hien_linh.jpg',
    text: 'Phép Nghi Lễ (mỗi lượt 1 lần): Hiến tế quái từ tay/sân có tổng cấp ≥ 8 để Triệu hồi Nghi lễ Thánh Gióng từ trên tay.',
    effects: [{ on: 'activate', speed: 1, oncePerTurn: true, do: [{ op: 'specialSummon', mode: 'ritual', monsterId: 'thanh_giong' }] }]
  },
  {
    id: 'le_te_tan_vien', name: 'Lễ Tế Tản Viên', kind: 'spell', sub: ['ritual'],
    archetype: 'son_nam_myth', ritualMonster: 'son_tinh', art: 'assets/cards/le_te_tan_vien.jpg',
    text: 'Phép Nghi Lễ (mỗi lượt 1 lần): Hiến tế quái từ tay/sân có tổng cấp ≥ 7 để Triệu hồi Nghi lễ Sơn Tinh từ trên tay.',
    effects: [{ on: 'activate', speed: 1, oncePerTurn: true, do: [{ op: 'specialSummon', mode: 'ritual', monsterId: 'son_tinh' }] }]
  },
  {
    id: 'truyen_thuyet_nui_tan', name: 'Truyền Thuyết Núi Tản', kind: 'spell', sub: ['ritual'],
    archetype: 'son_nam_myth', ritualMonster: 'au_co_tien_rong', ritualMonsters: ['au_co_tien_rong', 'than_kim_quy_tran_quoc'], art: 'assets/cards/truyen_thuyet_nui_tan.jpg',
    text: 'Phép Nghi Lễ (mỗi lượt 1 lần): Hiến tế quái từ tay/sân để Triệu hồi Nghi lễ từ tay Âu Cơ · Tiên Rồng (tổng cấp ≥ 7) hoặc Thần Kim Quy Trấn Quốc (tổng cấp ≥ 8).',
    effects: [{ on: 'activate', speed: 1, oncePerTurn: true, do: [{ op: 'specialSummon', mode: 'ritual', monsterIds: ['au_co_tien_rong', 'than_kim_quy_tran_quoc'] }] }]
  }
]);
