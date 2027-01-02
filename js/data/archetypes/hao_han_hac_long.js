// 20 lá mới thuộc archetype Hảo Hán Đỏ Đen (hao_han) — nhánh Hắc Long Dạ Trạch (series: 'hac_long') & hỗ trợ

export const WARRIOR_TRIBES = Object.freeze([
  'xung_kich', 'nghia_quan', 'danh_tuong', 've_binh', 'ky_si', 'cam_quan'
]);

export const HAO_HAN_HAC_LONG_CARDS = Object.freeze([
  // === QUÁI CHÍNH (8 lá) ===
  {
    id: 'trung_rong_da_trach', name: 'Trứng Rồng Dạ Trạch', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['than_thoai'], archetype: 'hao_han', series: 'hac_long',
    level: 1, atk: 0, def: 0, art: 'assets/cards/trung_rong_da_trach.jpg',
    text: 'Mỗi lượt chỉ dùng 1 trong 2 hiệu ứng: (1) Hiến tế lá này để Triệu hồi Đặc biệt 1 "Rồng Con" hoặc quái Hắc Long cấp ≤ 7 từ Bộ bài (quái đó không tấn công lượt này). (2) Ở Mộ: trả 1 quái Hắc Long cấp ≤ 7 khác trong Mộ về Bộ bài để lấy lá này về tay.',
    effects: [
      {
        on: 'ignition', speed: 1, oncePerTurn: true, optGroup: 'trung_rong_da_trach',
        labelVi: 'Hiến tế → Gọi Rồng Con / Hắc Long', labelEn: 'Tribute → Summon Hatchling / Black Dragon',
        cost: { tributeSelf: true },
        do: [{ op: 'specialSummonFromDeck', filter: { anyOf: [{ id: 'rong_con' }, { kind: 'monster', series: 'hac_long', maxLevel: 7 }] }, cannotAttackThisTurn: true }]
      },
      {
        zone: 'grave', on: 'ignition', speed: 1, oncePerTurn: true, optGroup: 'trung_rong_da_trach',
        labelVi: 'Mộ: Trả Hắc Long về Bộ bài → Lấy về tay', labelEn: 'GY: Return Black Dragon → Recover Self',
        target: { side: 'self', zone: 'grave', kind: 'monster', series: 'hac_long', maxLevel: 7, excludeSelf: true, count: 1 },
        do: [{ op: 'returnGraveToDeckAndRecoverSelf' }]
      }
    ]
  },
  {
    id: 'xich_diem_long', name: 'Xích Diệm Long', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['than_thoai'], archetype: 'hao_han', series: 'hac_long',
    level: 6, atk: 2200, def: 1800, noTributeIfFaceUpId: 'rong_con',
    art: 'assets/cards/xich_diem_long.jpg',
    text: 'Nếu bạn đang có "Rồng Con" ngửa trên sân, có thể Triệu hồi Thường lá này mà không cần Hiến tế.'
  },
  {
    id: 'hac_long_dien_anh', name: 'Hắc Long Điện Ảnh', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['than_thoai'], archetype: 'hao_han', series: 'hac_long',
    level: 7, atk: 2400, def: 2000, specialSummonOnly: true,
    summonTributeFilter: { kind: 'monster', series: 'hac_long' }, summonOncePerTurn: true,
    art: 'assets/cards/hac_long_dien_anh.jpg',
    text: 'Chỉ Triệu hồi Đặc biệt từ tay bằng cách hiến tế 1 quái Hắc Long (1 lần/lượt). Nếu bị phá bởi chiến đấu hoặc hiệu ứng đối thủ: hồi sinh 1 quái Hắc Long cấp ≤ 7 khác tên từ Mộ của bạn.',
    effects: [{
      on: 'destroyed', speed: 1, condition: { destroyedByBattleOrOppEffect: true },
      target: { side: 'self', zone: 'grave', kind: 'monster', series: 'hac_long', maxLevel: 7, excludeIds: ['hac_long_dien_anh'], count: 1 },
      do: [{ op: 'specialSummon', from: 'grave', position: 'ATK' }]
    }]
  },
  {
    id: 'thiet_si_hac_long', name: 'Thiết Sĩ Hắc Long', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['xung_kich'], archetype: 'hao_han', series: 'hac_long',
    level: 4, atk: 1800, def: 1600, art: 'assets/cards/thiet_si_hac_long.jpg',
    text: 'Mỗi lượt 1 lần: gửi 1 lá Trang Bị đang gắn trên lá này vào Mộ để hồi sinh 1 quái Hắc Long cấp ≤ 7, hoặc phá 1 Phép/Bẫy địch.',
    effects: [
      {
        on: 'ignition', speed: 1, oncePerTurn: true, optGroup: 'thiet_si_hac_long',
        labelVi: 'Gửi Trang Bị → Hồi sinh Hắc Long', labelEn: 'Send Equip → Revive Black Dragon',
        cost: { sendEquippedToGrave: 1 },
        target: { side: 'self', zone: 'grave', kind: 'monster', series: 'hac_long', maxLevel: 7, count: 1 },
        do: [{ op: 'specialSummon', from: 'grave', position: 'ATK' }]
      },
      {
        on: 'ignition', speed: 1, oncePerTurn: true, optGroup: 'thiet_si_hac_long',
        labelVi: 'Gửi Trang Bị → Phá 1 Phép/Bẫy địch', labelEn: 'Send Equip → Destroy 1 Opp S/T',
        cost: { sendEquippedToGrave: 1 },
        target: { side: 'opp', zone: 'spellTrapField', count: 1 },
        do: [{ op: 'destroy' }]
      }
    ]
  },
  {
    id: 'hac_thiet_long', name: 'Hắc Thiết Long', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['than_thoai'], archetype: 'hao_han', series: 'hac_long',
    level: 1, atk: 600, def: 600, hasFieldToGraveTrigger: true,
    art: 'assets/cards/hac_thiet_long.jpg',
    text: 'Giai đoạn Chính: gắn lá này từ tay hoặc sân làm Trang Bị cho 1 quái Hắc Long của bạn (+600 ATK). Từ sân vào Mộ: tìm 1 lá nhóm Hắc Long từ Bộ bài lên tay.',
    effects: [
      {
        on: 'ignition', zone: 'handOrField', speed: 1,
        labelVi: 'Gắn làm Trang Bị (+600 ATK)', labelEn: 'Equip to Black Dragon (+600 ATK)',
        target: { side: 'self', zone: 'monster', faceUp: true, series: 'hac_long', excludeSelf: true, count: 1 },
        do: [{ op: 'equipMonsterSelf', atk: 600 }]
      },
      {
        on: 'fieldToGrave', speed: 1,
        do: [{ op: 'search', filter: { series: 'hac_long' } }]
      }
    ]
  },
  {
    id: 'au_long_lua', name: 'Ấu Long Lửa', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['than_thoai'], archetype: 'hao_han', series: 'hac_long',
    level: 3, atk: 1200, def: 700, art: 'assets/cards/au_long_lua.jpg',
    text: 'Khi bị phá hủy trong chiến đấu: Triệu hồi Đặc biệt 1 quái Hắc Long cấp ≤ 7 từ Bộ bài và gắn lá này từ Mộ làm Trang Bị cho nó (+300 ATK).',
    effects: [{
      on: 'destroyed', speed: 1, condition: { destroyedByBattle: true },
      do: [{ op: 'specialSummonFromDeck', filter: { kind: 'monster', series: 'hac_long', maxLevel: 7 }, equipSelfFromGraveAtk: 300 }]
    }]
  },
  {
    id: 'hac_viem_long', name: 'Hắc Viêm Long', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['than_thoai'], archetype: 'hao_han', series: 'hac_long',
    level: 7, atk: 2400, def: 2000, art: 'assets/cards/hac_viem_long.jpg',
    text: 'Mỗi lượt 1 lần: sau khi lá này giao chiến, vào cuối Giai đoạn Chiến đấu gây 1200 sát thương cho đối thủ.',
    effects: [{
      on: 'endOfBattlePhase', speed: 1, oncePerTurn: true, condition: { battledThisTurn: true },
      do: [{ op: 'damage', side: 'opp', amount: 1200 }]
    }]
  },
  {
    id: 'quy_loi_vuong', name: 'Quỷ Lôi Vương', kind: 'monster', sub: ['normal'],
    element: 'hoa', tribe: ['uu_si'], archetype: 'hao_han',
    level: 6, atk: 2500, def: 1200, art: 'assets/cards/quy_loi_vuong.jpg',
    text: 'Quỷ vương triệu sấm mang uy lực kinh thiên — nguyên liệu Dung hợp để thức tỉnh Quỷ Long Hắc Cốt.'
  },

  // === PHÉP (5 lá) ===
  {
    id: 'hac_long_linh_thi', name: 'Hắc Long Linh Thị', kind: 'spell', sub: ['normal'],
    element: 'hoa', tribe: [], archetype: 'hao_han', series: 'hac_long',
    art: 'assets/cards/hac_long_linh_thi.jpg',
    text: 'Mỗi lượt 1 lần: gửi 1 quái Hắc Long từ tay hoặc Bộ bài vào Mộ để tìm 1 Phép/Bẫy nhóm Hắc Long khác tên từ Bộ bài lên tay.',
    effects: [{
      on: 'activate', speed: 1, oncePerTurn: true,
      do: [{ op: 'sendHandOrDeckToGrave', filter: { kind: 'monster', series: 'hac_long' }, thenSearchFilter: { kinds: ['spell', 'trap'], series: 'hac_long', excludeIds: ['hac_long_linh_thi'] } }]
    }]
  },
  {
    id: 'long_vuong_hoi_trieu', name: 'Long Vương Hồi Triệu', kind: 'spell', sub: ['normal'],
    element: 'hoa', tribe: [], archetype: 'hao_han', graveProtectTribeDestroy: 'than_thoai',
    art: 'assets/cards/long_vuong_hoi_trieu.jpg',
    text: 'Hồi sinh 1 quái Thần Thoại cấp 7–8 từ Mộ của bạn. Khi ở Mộ: loại bỏ lá này để cứu 1 quái Thần Thoại của bạn sắp bị phá hủy.',
    effects: [{
      on: 'activate', speed: 1,
      target: { side: 'self', zone: 'grave', kind: 'monster', tribe: 'than_thoai', minLevel: 7, maxLevel: 8, count: 1 },
      do: [{ op: 'specialSummon', from: 'grave', position: 'ATK' }]
    }]
  },
  {
    id: 'hong_ngoc_phu', name: 'Hồng Ngọc Phù', kind: 'spell', sub: ['normal'],
    element: 'hoa', tribe: [], archetype: 'hao_han',
    art: 'assets/cards/hong_ngoc_phu.jpg',
    text: 'Mỗi lượt 1 lần: gửi 1 quái Hắc Long cấp 7 trên tay vào Mộ để rút 2 lá.',
    effects: [{
      on: 'activate', speed: 1, oncePerTurn: true,
      cost: { discard: 1, discardFilter: { kind: 'monster', series: 'hac_long', minLevel: 7, maxLevel: 7 } },
      condition: { minDeckCards: 2 },
      do: [{ op: 'draw', count: 2 }]
    }]
  },
  {
    id: 'mot_doi_mot', name: 'Nhất Đổi Nhất', kind: 'spell', sub: ['normal'],
    element: 'hoa', tribe: [], archetype: 'hao_han', maxCopies: 1,
    art: 'assets/cards/mot_doi_mot.jpg',
    text: 'Phép Thường (tối đa 1 bản): gửi 1 quái trên tay vào Mộ để Triệu hồi Đặc biệt 1 quái cấp 1 từ tay hoặc Bộ bài.',
    effects: [{
      on: 'activate', speed: 1,
      cost: { discard: 1, discardFilter: { kind: 'monster' } },
      do: [{ op: 'specialSummonFromDeck', includeHand: true, filter: { kind: 'monster', maxLevel: 1 } }]
    }]
  },
  {
    id: 'long_trao', name: 'Long Trảo', kind: 'spell', sub: ['equip'],
    element: 'hoa', tribe: [], archetype: 'hao_han', series: 'hac_long',
    equipImmuneToOppEffectDestroy: true, art: 'assets/cards/long_trao.jpg',
    text: 'Phép Trang Bị: Chỉ gắn cho 1 quái Hắc Long của bạn: tăng 600 ATK và không bị hiệu ứng đối thủ phá hủy.',
    effects: [{
      on: 'activate', speed: 1,
      target: { side: 'self', zone: 'monster', faceUp: true, series: 'hac_long', count: 1 },
      do: [{ op: 'equip', atk: 600 }]
    }]
  },

  // === BẪY (4 lá) ===
  {
    id: 'long_hon_troi_day', name: 'Long Hồn Trỗi Dậy', kind: 'trap', sub: ['normal'],
    element: 'hoa', tribe: [], archetype: 'hao_han', series: 'hac_long', maxCopies: 2,
    art: 'assets/cards/long_hon_troi_day.jpg',
    text: 'Bẫy Thường (tối đa 2 bản, 1 lần/lượt): Hồi sinh 1 quái Hắc Long từ Mộ của bạn.',
    effects: [{
      on: 'activate', speed: 2, oncePerTurn: true,
      target: { side: 'self', zone: 'grave', kind: 'monster', series: 'hac_long', count: 1 },
      do: [{ op: 'specialSummon', from: 'grave', position: 'ATK' }]
    }]
  },
  {
    id: 'hac_long_tro_lai', name: 'Hắc Long Trở Lại', kind: 'trap', sub: ['continuous'],
    element: 'hoa', tribe: [], archetype: 'hao_han', series: 'hac_long',
    art: 'assets/cards/hac_long_tro_lai.jpg',
    text: 'Bẫy Liên Tục (1 lần/lượt): Khi có quái Hắc Long trên sân, hồi sinh 1 Quái Thường từ Mộ của bạn.',
    effects: [
      {
        on: 'activate', speed: 2, oncePerTurn: true, optGroup: 'hac_long_tro_lai',
        condition: { hasSeriesFaceUp: 'hac_long' },
        target: { side: 'self', zone: 'grave', kind: 'monster', sub: 'normal', count: 1 },
        do: [{ op: 'specialSummon', from: 'grave', position: 'ATK' }]
      },
      {
        on: 'quick', zone: 'spellsFaceUp', speed: 2, oncePerTurn: true, optGroup: 'hac_long_tro_lai',
        condition: { hasSeriesFaceUp: 'hac_long' },
        target: { side: 'self', zone: 'grave', kind: 'monster', sub: 'normal', count: 1 },
        do: [{ op: 'specialSummon', from: 'grave', position: 'ATK' }]
      }
    ]
  },
  {
    id: 'xich_long_toa', name: 'Xích Long Tỏa', kind: 'trap', sub: ['normal'],
    element: 'hoa', tribe: [], archetype: 'hao_han', series: 'hac_long',
    staysOnFieldAsEquipTrap: true, grantsDoubleMonsterAttack: true,
    art: 'assets/cards/xich_long_toa.jpg',
    text: 'Bẫy Thường: Gắn cho 1 quái Hắc Long của bạn; quái đó được tấn công quái địch tối đa 2 lần mỗi Giai đoạn Chiến đấu.',
    effects: [{
      on: 'activate', speed: 2,
      target: { side: 'self', zone: 'monster', faceUp: true, series: 'hac_long', count: 1 },
      do: [{ op: 'equip' }]
    }]
  },
  {
    id: 'phong_an_than_luc', name: 'Phong Ấn Thần Lực', kind: 'trap', sub: ['normal'],
    element: 'hoa', tribe: [], archetype: 'hao_han', maxCopies: 2,
    activatableFromHandIfNoFieldCards: true, art: 'assets/cards/phong_an_than_luc.jpg',
    text: 'Bẫy Thường (tối đa 2 bản): Vô hiệu hiệu ứng 1 quái ngửa đối thủ đến hết lượt; dùng được từ tay nếu bạn không có lá nào trên sân.',
    effects: [{
      on: 'activate', speed: 2,
      target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 },
      do: [{ op: 'negateMonsterEffects', duration: 'endOfTurn' }]
    }]
  },

  // === BỘ BÀI PHỤ — DUNG HỢP (3 lá, dùng dung_hop_hao_khi) ===
  {
    id: 'hac_long_sao_bang', name: 'Hắc Long Sao Băng', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'hoa', tribe: ['than_thoai'], archetype: 'hao_han', series: 'hac_long',
    materials: [{ kind: 'monster', series: 'hac_long', minLevel: 7, maxLevel: 7 }, 'xich_diem_long'],
    level: 8, atk: 3500, def: 2000, hasFieldToGraveTrigger: true,
    art: 'assets/cards/hac_long_sao_bang.jpg',
    text: 'Dung hợp: 1 quái Hắc Long cấp 7 + "Xích Diệm Long". Khi Dung hợp: gửi 1 quái Hắc Long từ tay hoặc Bộ bài vào Mộ, gây sát thương bằng nửa ATK gốc (tối đa 1200). Từ sân vào Mộ: hồi sinh 1 Quái Thường.',
    effects: [
      {
        on: 'fusionSummon', speed: 1,
        do: [{ op: 'sendHandOrDeckToGrave', filter: { kind: 'monster', series: 'hac_long' }, burnHalfOrigAtkCap: 1200 }]
      },
      {
        on: 'fieldToGrave', speed: 1,
        target: { side: 'self', zone: 'grave', kind: 'monster', sub: 'normal', count: 1 },
        do: [{ op: 'specialSummon', from: 'grave', position: 'ATK' }]
      }
    ]
  },
  {
    id: 'hac_long_kiem_khach', name: 'Hắc Long Kiếm Khách', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'hoa', tribe: ['than_thoai'], archetype: 'hao_han', series: 'hac_long',
    materials: ['hac_long_da_trach', { kind: 'monster', tribes: WARRIOR_TRIBES }],
    level: 7, atk: 2800, def: 2400, art: 'assets/cards/hac_long_kiem_khach.jpg',
    text: 'Dung hợp: "Hắc Long Dạ Trạch" + 1 quái tộc chiến binh. Mỗi lượt 1 lần: gửi 1 Trang Bị của bạn vào Mộ để vô hiệu hiệu ứng nhắm vào lá bạn.',
    effects: [{
      on: 'chainRespond', speed: 2, oncePerTurn: true,
      cost: { sendSelfEquipToGrave: 1 },
      condition: { respondKind: 'any', respondTargetsOwnCard: true },
      do: [{ op: 'negate', destroy: false }]
    }]
  },
  {
    id: 'quy_long_hac_cot', name: 'Quỷ Long Hắc Cốt', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'hoa', tribe: ['than_thoai'], archetype: 'hao_han', series: 'hac_long',
    materials: ['quy_loi_vuong', 'hac_long_da_trach'],
    level: 9, atk: 3200, def: 2500, sealOppDuringBattle: true,
    art: 'assets/cards/quy_long_hac_cot.jpg',
    text: 'Dung hợp: "Quỷ Lôi Vương" + "Hắc Long Dạ Trạch". Khi lá này giao chiến, đối thủ không thể kích hoạt lá bài hoặc hiệu ứng đến hết Damage Step.'
  }
]);
