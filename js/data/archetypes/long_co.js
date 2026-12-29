// Archetype: Bạch Long Cơ Quan (long_co — 13 lá, lấy cảm hứng từ Kaiba Battle City)

export const LONG_CO_CARDS = Object.freeze([
  {
    id: 'bach_long_giang', name: 'Bạch Long Giang', kind: 'monster', sub: ['normal'],
    element: 'kim', tribe: ['than_thoai'], archetype: 'long_co', level: 8, atk: 3000, def: 2500,
    art: 'assets/cards/bach_long_giang.jpg',
    text: 'Bạch long huyền thoại tung hoành giữa mây trời Đại Việt, sở hữu uy lực hủy diệt tối thượng ở cấp 8 (tối đa 3 bản).'
  },
  {
    id: 'tam_dau_bach_long', name: 'Tam Đầu Bạch Long', kind: 'monster', sub: ['fusion'],
    element: 'kim', tribe: ['than_thoai'], archetype: 'long_co', level: 12, atk: 4500, def: 3800,
    ultimateDragonException: true,
    materials: ['bach_long_giang', 'bach_long_giang', 'bach_long_giang'],
    art: 'assets/cards/tam_dau_bach_long.jpg',
    text: 'Dung hợp: "Bạch Long Giang" + "Bạch Long Giang" + "Bạch Long Giang". Hợp thể ba đầu tối thượng với sức công phá 4500 ATK.'
  },
  {
    id: 'xa_co_than_no', name: 'Xạ Cơ Thần Nỏ', kind: 'monster', sub: ['normal'],
    element: 'kim', tribe: ['quan_che'], archetype: 'long_co', level: 4, atk: 1800, def: 1500,
    art: 'assets/cards/xa_co_than_no.jpg',
    text: 'Cơ quan nỏ thần hạng X — mảnh chủ lực có thể Dung hợp liên kết trực tiếp trên sân với Long Đầu Cơ và Thiết Giáp Xa.'
  },
  {
    id: 'long_dau_co', name: 'Long Đầu Cơ', kind: 'monster', sub: ['effect'],
    element: 'kim', tribe: ['quan_che'], archetype: 'long_co', level: 4, atk: 1500, def: 1600,
    art: 'assets/cards/long_dau_co.jpg',
    text: 'Cơ quan đầu rồng hạng Y. Mỗi lượt 1 lần (Giai đoạn Chính): chọn 1 quái Quân Chế khác ngửa trên sân bạn, tăng 400 ATK và 400 DEF đến hết lượt.',
    effects: [{
      on: 'ignition', speed: 1, oncePerTurn: true,
      target: { side: 'self', zone: 'monster', faceUp: true, excludeSelf: true, tribe: 'quan_che', count: 1 },
      do: [{ op: 'modifyStat', atk: 400, def: 400, duration: 'endOfTurn' }]
    }]
  },
  {
    id: 'thiet_giap_xa', name: 'Thiết Giáp Xa', kind: 'monster', sub: ['effect'],
    element: 'kim', tribe: ['quan_che'], archetype: 'long_co', level: 4, atk: 1500, def: 1300,
    art: 'assets/cards/thiet_giap_xa.jpg',
    text: 'Chiến xa bọc thép hạng Z. Mỗi lượt 1 lần (Giai đoạn Chính): chọn 1 quái Quân Chế khác ngửa trên sân bạn, tăng 600 ATK đến hết lượt.',
    effects: [{
      on: 'ignition', speed: 1, oncePerTurn: true,
      target: { side: 'self', zone: 'monster', faceUp: true, excludeSelf: true, tribe: 'quan_che', count: 1 },
      do: [{ op: 'modifyStat', atk: 600, duration: 'endOfTurn' }]
    }]
  },
  {
    id: 'co_quan_xy', name: 'Cơ Quan Hợp Thể XY', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'kim', tribe: ['quan_che'], archetype: 'long_co', contactFusion: true,
    materials: ['xa_co_than_no', 'long_dau_co'], level: 6, atk: 2200, def: 1900,
    art: 'assets/cards/co_quan_xy.jpg',
    text: 'Dung hợp liên kết (không cần Phép Dung hợp): trục xuất "Xạ Cơ Thần Nỏ" + "Long Đầu Cơ" ngửa trên sân. Mỗi lượt 1 lần: bỏ 1 lá trên tay để phá 1 Phép/Bẫy ngửa địch.',
    effects: [{
      on: 'ignition', speed: 1, oncePerTurn: true, cost: { discard: 1 },
      target: { side: 'opp', zone: 'spellTrapField', faceUp: true, count: 1 }, do: [{ op: 'destroy' }]
    }]
  },
  {
    id: 'co_quan_xz', name: 'Cơ Quan Hợp Thể XZ', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'kim', tribe: ['quan_che'], archetype: 'long_co', contactFusion: true,
    materials: ['xa_co_than_no', 'thiet_giap_xa'], level: 6, atk: 2400, def: 2100,
    art: 'assets/cards/co_quan_xz.jpg',
    text: 'Dung hợp liên kết (không cần Phép Dung hợp): trục xuất "Xạ Cơ Thần Nỏ" + "Thiết Giáp Xa" ngửa trên sân. Mỗi lượt 1 lần: bỏ 1 lá trên tay để phá 1 Phép/Bẫy úp địch.',
    effects: [{
      on: 'ignition', speed: 1, oncePerTurn: true, cost: { discard: 1 },
      target: { side: 'opp', zone: 'spellTrapField', faceDown: true, count: 1 }, do: [{ op: 'destroy' }]
    }]
  },
  {
    id: 'co_quan_yz', name: 'Cơ Quan Hợp Thể YZ', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'kim', tribe: ['quan_che'], archetype: 'long_co', contactFusion: true,
    materials: ['long_dau_co', 'thiet_giap_xa'], level: 6, atk: 2100, def: 2200,
    art: 'assets/cards/co_quan_yz.jpg',
    text: 'Dung hợp liên kết (không cần Phép Dung hợp): trục xuất "Long Đầu Cơ" + "Thiết Giáp Xa" ngửa trên sân. Mỗi lượt 1 lần: bỏ 1 lá trên tay để phá 1 quái úp địch.',
    effects: [{
      on: 'ignition', speed: 1, oncePerTurn: true, cost: { discard: 1 },
      target: { side: 'opp', zone: 'monster', faceDown: true, count: 1 }, do: [{ op: 'destroy' }]
    }]
  },
  {
    id: 'co_quan_xyz', name: 'Thần Pháo Hợp Thể XYZ', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'kim', tribe: ['quan_che'], archetype: 'long_co', contactFusion: true,
    materials: ['xa_co_than_no', 'long_dau_co', 'thiet_giap_xa'], level: 8, atk: 2800, def: 2600,
    art: 'assets/cards/co_quan_xyz.jpg',
    text: 'Dung hợp liên kết (không cần Phép Dung hợp): trục xuất đủ X + Y + Z ngửa trên sân. Mỗi lượt 1 lần: bỏ 1 lá trên tay để chọn phá 1 lá bài bất kỳ trên sân địch.',
    effects: [{
      on: 'ignition', speed: 1, oncePerTurn: true, cost: { discard: 1 },
      target: { side: 'opp', zone: 'anyField', count: 1 }, do: [{ op: 'destroy' }]
    }]
  },
  {
    id: 'chua_te_long_toc', name: 'Chúa Tể Long Tộc', kind: 'monster', sub: ['effect'],
    element: 'kim', tribe: ['uu_si'], archetype: 'long_co', protectTribeTarget: 'than_thoai',
    level: 4, atk: 1200, def: 1100, art: 'assets/cards/chua_te_long_toc.jpg',
    text: 'Liên tục: khi lá này còn ngửa trên sân, cả hai bên không thể chọn quái tộc Thần Thoại làm mục tiêu cho hiệu ứng.'
  },
  {
    id: 'sao_goi_rong', name: 'Sáo Gọi Rồng', kind: 'spell', sub: ['normal'],
    element: 'kim', tribe: [], archetype: 'long_co', art: 'assets/cards/sao_goi_rong.jpg',
    text: 'Mỗi lượt 1 lần (khi có "Chúa Tể Long Tộc" ngửa trên sân bạn): Triệu hồi Đặc biệt tối đa 2 quái tộc Thần Thoại từ trên tay bạn.',
    effects: [{
      on: 'activate', speed: 1, oncePerTurn: true,
      condition: { hasOnField: ['chua_te_long_toc'], minEmptyMonsterSlots: 1 },
      do: [{ op: 'specialSummon', from: 'hand', count: 2, optional: true, filter: { kind: 'monster', tribe: 'than_thoai' } }]
    }]
  },
  {
    id: 'bao_liet_long_tuc', name: 'Bạo Liệt Long Tức', kind: 'spell', sub: ['normal'],
    element: 'kim', tribe: [], archetype: 'long_co', art: 'assets/cards/bao_liet_long_tuc.jpg',
    text: 'Chỉ kích hoạt khi có "Bạch Long Giang" ngửa trên sân bạn: phá hủy toàn bộ quái vật trên sân đối thủ; "Bạch Long Giang" không thể tấn công trong lượt này.',
    effects: [{
      on: 'activate', speed: 1, condition: { hasOnField: ['bach_long_giang'], minOppMonsters: 1 },
      do: [
        { op: 'destroy', scope: 'allOppMonsters' },
        { op: 'setFlagById', cardId: 'bach_long_giang', flag: 'cannotAttackThisTurn', value: true }
      ]
    }]
  },
  {
    id: 'doc_trung_diet_binh', name: 'Độc Trùng Diệt Binh', kind: 'trap', sub: ['normal'],
    element: 'kim', tribe: [], archetype: 'long_co', art: 'assets/cards/doc_trung_diet_binh.jpg',
    text: 'Hiến tế 1 quái ngửa của bạn có ATK ≤ 1500: phá toàn bộ quái ngửa địch có ATK ≥ 1500 và bỏ toàn bộ quái có ATK ≥ 1500 trên tay địch xuống Mộ.',
    effects: [{
      on: 'activate', speed: 2, cost: { tributeMonsters: 1, maxAtk: 1500 },
      do: [{ op: 'crushCardVirus', minAtk: 1500 }]
    }]
  }
]);
