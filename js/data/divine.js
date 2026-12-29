// Bộ độc lập Hệ Thần — Tứ Bất Tử (4 lá, chuẩn Battle City) — tách biệt khỏi ARCHETYPE_POOLS và UNIVERSAL_STAPLES

export const DIVINE_TRINITY_IDS = Object.freeze([
  'tan_vien_son_thanh',
  'phu_dong_thien_vuong',
  'chu_dong_tu_dao_hanh'
]);

export const DIVINE_CARDS = Object.freeze([
  {
    id: 'tan_vien_son_thanh',
    name: 'Tản Viên Sơn Thánh',
    kind: 'monster',
    sub: ['effect'],
    element: 'than',
    tribe: ['than_minh'],
    archetype: 'divine_independent',
    divine: true,
    requiredTributes: 3,
    level: 10,
    atk: 4000,
    def: 4000,
    art: 'assets/cards/tan_vien_son_thanh.jpg',
    text: 'Thần Minh (cần hiến tế 3 quái để Triệu hồi Thường; không bị Phép/Bẫy chọn mục tiêu hay phá hủy). Mỗi lượt 1 lần (Giai đoạn Chính): Hiến tế 2 quái khác phe mình để phá toàn bộ quái địch và gây 4000 sát thương; lượt đó lá này không tấn công.',
    effects: [{
      on: 'ignition',
      speed: 1,
      oncePerTurn: true,
      cost: { tributeMonsters: 2, excludeSelf: true },
      do: [
        { op: 'destroy', scope: 'allOppMonsters' },
        { op: 'damage', side: 'opp', amount: 4000 },
        { op: 'setFlag', scope: 'self', flag: 'cannotAttackThisTurn', value: true }
      ]
    }]
  },
  {
    id: 'phu_dong_thien_vuong',
    name: 'Phù Đổng Thiên Vương',
    kind: 'monster',
    sub: ['effect'],
    element: 'than',
    tribe: ['than_minh'],
    archetype: 'divine_independent',
    divine: true,
    requiredTributes: 3,
    questionStats: true,
    level: 10,
    atk: 0,
    def: 0,
    art: 'assets/cards/phu_dong_thien_vuong.jpg',
    text: 'Thần Minh (cần hiến tế 3 quái để Triệu hồi Thường; không bị Phép/Bẫy chọn mục tiêu hay phá hủy). ATK/DEF bằng số lá trên tay × 1000. Khi địch triệu hồi quái ngửa: giảm 2000 ATK (thế Công) hoặc DEF (thế Thủ) của quái đó; nếu về 0 thì phá hủy ngay.',
    effects: [
      {
        on: 'continuous',
        do: [{ op: 'handCountStats', scope: 'self', perCard: 1000 }]
      },
      {
        on: 'oppSummon',
        speed: 1,
        mandatory: true,
        condition: { summonedFaceUp: true },
        do: [{ op: 'sliferDrain', amount: 2000 }]
      }
    ]
  },
  {
    id: 'chu_dong_tu_dao_hanh',
    name: 'Chử Đồng Tử Đạo Hạnh',
    kind: 'monster',
    sub: ['effect'],
    element: 'than',
    tribe: ['than_minh'],
    archetype: 'divine_independent',
    divine: true,
    requiredTributes: 3,
    questionStats: true,
    level: 10,
    atk: 0,
    def: 0,
    art: 'assets/cards/chu_dong_tu_dao_hanh.jpg',
    text: 'Thần Minh (cần hiến tế 3 quái để Triệu hồi Thường; không bị Phép/Bẫy chọn mục tiêu hay phá hủy). Khi triệu hồi, có thể trả LP đến còn 100 để tăng ATK/DEF bằng đúng lượng LP đã trả. Giai đoạn Chính: Trả 1000 LP để chọn phá 1 quái địch.',
    effects: [
      {
        on: 'normalSummon',
        speed: 1,
        mandatory: false,
        condition: { minSelfLp: 200 },
        do: [{ op: 'payLpTo', leaveLp: 100 }]
      },
      {
        on: 'ignition',
        speed: 1,
        cost: { lp: 1000 },
        target: { side: 'opp', zone: 'monster', count: 1 },
        do: [{ op: 'destroy' }]
      }
    ]
  },
  {
    id: 'lieu_hanh_thanh_mau',
    name: 'Liễu Hạnh Thánh Mẫu',
    kind: 'monster',
    sub: ['effect'],
    element: 'than',
    tribe: ['than_minh'],
    archetype: 'divine_independent',
    divine: true,
    specialSummonOnly: true,
    noReviveFromGraveOrBanish: true,
    unnegatableSummonWin: true,
    questionStats: true,
    alwaysQuestionStats: true,
    oncePerTurn: true,
    summonTributes: ['tan_vien_son_thanh', 'phu_dong_thien_vuong', 'chu_dong_tu_dao_hanh'],
    level: 12,
    atk: 0,
    def: 0,
    art: 'assets/cards/lieu_hanh_thanh_mau.jpg',
    text: 'Thần Minh Tối Thượng (không bị Phép/Bẫy chọn mục tiêu hay phá hủy; không thể hồi sinh). Chỉ Triệu hồi Đặc biệt từ tay bằng cách hiến tế đồng thời Tản Viên Sơn Thánh, Phù Đổng Thiên Vương và Chử Đồng Tử Đạo Hạnh trên sân: Triệu hồi thành công thì thắng ván đấu ngay lập tức, không thể bị vô hiệu!',
    effects: [{
      on: 'specialSummon',
      speed: 1,
      oncePerTurn: true,
      mandatory: true,
      unnegatable: true,
      do: [{ op: 'win', reason: 'DIVINE_VICTORY' }]
    }]
  }
]);

export const DIVINE_BY_ID = Object.freeze(Object.fromEntries(DIVINE_CARDS.map((c) => [c.id, c])));
