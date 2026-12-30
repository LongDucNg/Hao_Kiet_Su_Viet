// Bộ lá bài Đa Dụng (UNIVERSAL_STAPLES — 15 lá) tách biệt hoàn toàn khỏi 18 ARCHETYPE_POOLS và DIVINE_CARDS

export const UNIVERSAL_STAPLES = Object.freeze([
  {
    id: 'tap_kich_dem',
    name: 'Tập Kích Đêm',
    kind: 'spell',
    sub: ['quick'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'removal',
    art: 'assets/cards/tap_kich_dem.jpg',
    text: 'Phép Tức Thời: Chọn phá 1 lá Phép/Bẫy trên sân địch.',
    effects: [{ on: 'activate', speed: 2, target: { side: 'opp', zone: 'spellTrapField', count: 1 }, do: [{ op: 'destroy' }] }]
  },
  {
    id: 'ke_nghi_binh',
    name: 'Kế Nghi Binh',
    kind: 'spell',
    sub: ['quick'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'defense',
    art: 'assets/cards/ke_nghi_binh.jpg',
    text: 'Phép Tức Thời: Chọn 1 quái ngửa trên sân, chuyển sang thế Thủ ngửa hoặc Thủ úp.',
    effects: [{ on: 'activate', speed: 2, target: { side: 'any', zone: 'monster', faceUp: true, count: 1 }, do: [{ op: 'changePosition', choosePositions: ['DEF', 'SET'] }] }]
  },
  {
    id: 'hoa_cong_pha_trai',
    name: 'Hỏa Công Phá Trại',
    kind: 'spell',
    sub: ['normal'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'removal',
    art: 'assets/cards/hoa_cong_pha_trai.jpg',
    text: 'Phép Thường: Chọn phá 1 lá Phép/Bẫy trên sân địch, rồi gây 100 sát thương lên LP địch.',
    effects: [{
      on: 'activate', speed: 1,
      target: { side: 'opp', zone: 'spellTrapField', count: 1 },
      do: [{ op: 'destroy' }, { op: 'damage', side: 'opp', amount: 100 }]
    }]
  },
  {
    id: 'loi_dinh_dot_kich',
    name: 'Lôi Đình Đột Kích',
    kind: 'spell',
    sub: ['normal'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'removal',
    art: 'assets/cards/loi_dinh_dot_kich.jpg',
    text: 'Phép Thường: Bỏ 1 lá trên tay (chi phí): chọn phá 1 quái ngửa có ATK ≤ 1900 trên sân địch.',
    effects: [{
      on: 'activate', speed: 1, cost: { discard: 1 },
      target: { side: 'opp', zone: 'monster', faceUp: true, maxAtk: 1900, count: 1 },
      do: [{ op: 'destroy' }]
    }]
  },
  {
    id: 'chieu_hien_dai_si',
    name: 'Chiêu Hiền Đãi Sĩ',
    kind: 'spell',
    sub: ['normal'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'draw',
    art: 'assets/cards/chieu_hien_dai_si.jpg',
    text: 'Phép Thường (mỗi lượt 1 lần): Rút 2 lá bài, sau đó tự chọn bỏ 1 lá từ trên tay vào Mộ.',
    effects: [{ on: 'activate', speed: 1, oncePerTurn: true, do: [{ op: 'draw', side: 'self', count: 2, thenDiscard: 1 }] }]
  },
  {
    id: 'hoi_sinh_hao_kiet',
    name: 'Hồi Sinh Hào Kiệt',
    kind: 'spell',
    sub: ['normal'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'recovery',
    art: 'assets/cards/hoi_sinh_hao_kiet.jpg',
    text: 'Phép Thường (mỗi lượt 1 lần): Chọn 1 quái vật (không phải Thần Minh) trong Mộ bất kỳ bên nào, Triệu hồi Đặc biệt về sân mình ở thế Công hoặc Thủ ngửa. Quái Dung hợp/Nghi lễ chỉ hồi sinh được nếu đã từng triệu hồi hợp lệ.',
    effects: [{
      on: 'activate', speed: 1, oncePerTurn: true,
      target: { side: 'any', zone: 'grave', kind: 'monster', count: 1 },
      do: [{ op: 'specialSummon', from: 'grave', choosePositions: ['ATK', 'DEF'] }]
    }]
  },
  {
    id: 'doat_luong_thao',
    name: 'Đoạt Lương Thảo',
    kind: 'trap',
    sub: ['normal'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'removal',
    art: 'assets/cards/doat_luong_thao.jpg',
    text: 'Bẫy Thường: Chọn phá 1 lá Phép/Bẫy trên sân địch, sau đó gây 200 sát thương lên LP địch.',
    effects: [{ on: 'activate', speed: 2, target: { side: 'opp', zone: 'spellTrapField', count: 1 }, do: [{ op: 'destroy' }, { op: 'damage', side: 'opp', amount: 200 }] }]
  },
  {
    id: 'hao_sau_thanh_cao',
    name: 'Hào Sâu Thành Cao',
    kind: 'trap',
    sub: ['normal'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'defense',
    art: 'assets/cards/hao_sau_thanh_cao.jpg',
    text: 'Bẫy Thường (mỗi lượt 1 lần): Khi quái địch tuyên bố tấn công trực tiếp: Triệu hồi Đặc biệt 1 quái cấp ≤ 4 từ Mộ phe mình ở thế Thủ ngửa và tăng vĩnh viễn 200 DEF cho toàn bộ quái ngửa phe mình.',
    effects: [{
      on: 'oppDirectAttack', speed: 2, oncePerTurn: true,
      target: { side: 'self', zone: 'grave', kind: 'monster', maxLevel: 4, count: 1 },
      do: [{ op: 'specialSummon', from: 'grave', position: 'DEF' }, { op: 'modifyStat', scope: 'allSelfMonsters', def: 200, duration: 'permanent' }]
    }]
  },
  {
    id: 'luu_day_ngoai_xam',
    name: 'Lưu Đày Ngoại Xâm',
    kind: 'trap',
    sub: ['normal'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'removal',
    art: 'assets/cards/luu_day_ngoai_xam.jpg',
    text: 'Bẫy Thường: Khi quái địch tuyên bố tấn công: trả 800 LP, chọn trục xuất tạm thời 1 quái ngửa trên sân địch đến Giai đoạn Kết thúc.',
    effects: [{
      on: 'oppAttackDeclared', speed: 2, cost: { lp: 800 },
      target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 },
      do: [{ op: 'banish', untilEndPhase: true }]
    }]
  },
  {
    id: 'hon_thieng_song_nui',
    name: 'Hồn Thiêng Sông Núi',
    kind: 'trap',
    sub: ['normal'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'recovery',
    art: 'assets/cards/hon_thieng_song_nui.jpg',
    text: 'Bẫy Thường (mỗi lượt 1 lần): Khi kích hoạt, chọn 1 quái cấp ≤ 4 trong Mộ phe mình Triệu hồi Đặc biệt ra sân.',
    effects: [{
      on: 'activate', speed: 2, oncePerTurn: true,
      target: { side: 'self', zone: 'grave', kind: 'monster', maxLevel: 4, count: 1 },
      do: [{ op: 'specialSummon', from: 'grave', position: 'ATK' }]
    }]
  },
  {
    id: 'thien_menh_chieu',
    name: 'Thiên Mệnh Chiếu',
    kind: 'trap',
    sub: ['counter'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'negate',
    art: 'assets/cards/thien_menh_chieu.jpg',
    text: 'Bẫy Phản Công (mỗi lượt 1 lần): Khi địch kích hoạt lá Bẫy: trả 500 LP, vô hiệu kích hoạt và phá hủy lá Bẫy đó.',
    effects: [{
      on: 'chainRespond', speed: 3, oncePerTurn: true, cost: { lp: 500 },
      condition: { respondKind: 'trap' },
      do: [{ op: 'negate', destroy: true }]
    }]
  },
  {
    id: 'pha_tran_than_phao',
    name: 'Phá Trận Thần Pháo',
    kind: 'trap',
    sub: ['counter'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'negate',
    art: 'assets/cards/pha_tran_than_phao.jpg',
    text: 'Bẫy Phản Công (mỗi lượt 1 lần): Khi địch kích hoạt lá Phép: bỏ 1 lá trên tay, vô hiệu kích hoạt và phá hủy lá Phép đó.',
    effects: [{
      on: 'chainRespond', speed: 3, oncePerTurn: true, cost: { discard: 1 },
      condition: { respondKind: 'spell' },
      do: [{ op: 'negate', destroy: true }]
    }]
  },
  {
    id: 'chan_dung_tien_quan',
    name: 'Chặn Đứng Tiến Quân',
    kind: 'trap',
    sub: ['counter'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'negate',
    art: 'assets/cards/chan_dung_tien_quan.jpg',
    text: 'Bẫy Phản Công (mỗi lượt 1 lần): Khi địch kích hoạt lá bài/hiệu ứng bất kỳ: trả 1500 LP, vô hiệu kích hoạt và phá hủy lá đó.',
    effects: [{
      on: 'chainRespond', speed: 3, oncePerTurn: true, cost: { lp: 1500 },
      condition: { respondKind: 'any' },
      do: [{ op: 'negate', destroy: true }]
    }]
  },
  {
    id: 'phan_kich_than_toc',
    name: 'Phản Kích Thần Tốc',
    kind: 'trap',
    sub: ['normal'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'removal',
    art: 'assets/cards/phan_kich_than_toc.jpg',
    text: 'Bẫy Thường: Khi quái đối thủ tuyên bố tấn công: phá hủy toàn bộ quái ở thế Công trên sân đối thủ.',
    effects: [{
      on: 'oppAttackDeclared', speed: 2,
      do: [{ op: 'destroy', scope: 'allOppAttackMonsters' }]
    }]
  },
  {
    id: 'cuong_phong_quet_trai',
    name: 'Cuồng Phong Quét Trại',
    kind: 'spell',
    sub: ['normal'],
    archetype: 'universal',
    staple: true,
    stapleRole: 'removal',
    maxCopies: 1,
    art: 'assets/cards/cuong_phong_quet_trai.jpg',
    text: 'Phép Thường (tối đa 1 bản): Phá hủy toàn bộ Phép và Bẫy trên sân đối thủ.',
    effects: [{
      on: 'activate', speed: 1,
      condition: { minOppSpellTraps: 1 },
      do: [{ op: 'destroy', scope: 'allOppSpellTraps' }]
    }]
  }
]);

export const STAPLES_BY_ID = Object.freeze(Object.fromEntries(UNIVERSAL_STAPLES.map((c) => [c.id, c])));
