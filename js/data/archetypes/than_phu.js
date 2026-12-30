// Archetype: Thần Phù Đại Việt (than_phu — 18 lá, lấy cảm hứng từ Yugi Battle City)

export const THAN_PHU_CARDS = Object.freeze([
  {
    id: 'phap_su_nguyen_minh_khong', name: 'Pháp Sư Nguyễn Minh Không', kind: 'monster', sub: ['normal'],
    element: 'kim', tribe: ['uu_si'], archetype: 'than_phu', level: 7, atk: 2500, def: 2100,
    art: 'assets/cards/phap_su_nguyen_minh_khong.jpg',
    text: 'Quốc sư bậc nhất thời Lý tinh thông thần phù và đồng chú, là trụ cột công thủ toàn diện của đạo pháp Đại Việt.'
  },
  {
    id: 'tien_nu_giang_huong', name: 'Tiên Nữ Giáng Hương', kind: 'monster', sub: ['effect'],
    element: 'moc', tribe: ['uu_si'], archetype: 'than_phu', level: 6, atk: 2000, def: 1700,
    art: 'assets/cards/tien_nu_giang_huong.jpg',
    text: 'Liên tục tăng 300 ATK cho mỗi "Pháp Sư Nguyễn Minh Không" có trong Mộ bài của cả hai bên.',
    effects: [{ on: 'continuous', do: [{ op: 'graveCountStat', scope: 'self', ids: ['phap_su_nguyen_minh_khong'], side: 'both', atkPerCard: 300 }] }]
  },
  {
    id: 'thach_sanh_tram_yeu', name: 'Thạch Sanh Trảm Yêu', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['xung_kich'], archetype: 'than_phu', level: 7, atk: 2600, def: 2300,
    art: 'assets/cards/thach_sanh_tram_yeu.jpg',
    text: 'Liên tục tăng 500 ATK cho mỗi quái tộc Thần Thoại của đối thủ đang ngửa trên sân và trong Mộ đối thủ.',
    effects: [{ on: 'continuous', do: [{ op: 'fieldAndGraveCountStat', scope: 'self', side: 'opp', tribe: 'than_thoai', atkPerCard: 500 }] }]
  },
  {
    id: 'tu_thach_giap', name: 'Chiến Binh Từ Thạch Giáp', kind: 'monster', sub: ['normal'],
    element: 'tho', tribe: ['ve_binh'], archetype: 'than_phu', level: 4, atk: 1400, def: 1700,
    art: 'assets/cards/tu_thach_giap.jpg',
    text: 'Hộ vệ đá từ thạch Giáp — một trong ba mảnh linh thạch để triệu hồi Từ Thạch Hợp Thể.'
  },
  {
    id: 'tu_thach_at', name: 'Chiến Binh Từ Thạch Ất', kind: 'monster', sub: ['normal'],
    element: 'tho', tribe: ['ve_binh'], archetype: 'than_phu', level: 4, atk: 1500, def: 1600,
    art: 'assets/cards/tu_thach_at.jpg',
    text: 'Hộ vệ đá từ thạch Ất — một trong ba mảnh linh thạch để triệu hồi Từ Thạch Hợp Thể.'
  },
  {
    id: 'tu_thach_binh', name: 'Chiến Binh Từ Thạch Bính', kind: 'monster', sub: ['normal'],
    element: 'tho', tribe: ['ve_binh'], archetype: 'than_phu', level: 4, atk: 1700, def: 1600,
    art: 'assets/cards/tu_thach_binh.jpg',
    text: 'Hộ vệ đá từ thạch Bính — một trong ba mảnh linh thạch để triệu hồi Từ Thạch Hợp Thể.'
  },
  {
    id: 'tu_thach_hop_the', name: 'Từ Thạch Hợp Thể', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['ve_binh'], archetype: 'than_phu', specialSummonOnly: true, valkyrionException: true,
    summonTributesHandOrField: ['tu_thach_giap', 'tu_thach_at', 'tu_thach_binh'],
    level: 8, atk: 3500, def: 2800, art: 'assets/cards/tu_thach_hop_the.jpg',
    text: 'Chỉ Triệu hồi Đặc biệt từ tay bằng cách hiến tế đủ 3 Chiến Binh Từ Thạch (Giáp, Ất, Bính) từ tay/sân. Mỗi lượt 1 lần (Giai đoạn Chính): tự hiến tế lá này để Triệu hồi Đặc biệt đủ 3 lá Từ Thạch từ Mộ lên sân.',
    effects: [{
      on: 'ignition', speed: 1, oncePerTurn: true, cost: { tributeSelf: true },
      condition: { exactGraveIds: ['tu_thach_giap', 'tu_thach_at', 'tu_thach_binh'] },
      do: [{ op: 'specialSummonExactFromGrave', ids: ['tu_thach_giap', 'tu_thach_at', 'tu_thach_binh'], position: 'ATK' }]
    }]
  },
  {
    id: 'coc_tia_cau_mua', name: 'Cóc Tía Cầu Mưa', kind: 'monster', sub: ['effect'],
    element: 'thuy', tribe: ['than_thoai'], archetype: 'than_phu', level: 1, atk: 300, def: 200,
    art: 'assets/cards/coc_tia_cau_mua.jpg',
    text: 'Khi đối thủ tuyên bố tấn công: bỏ lá này từ trên tay xuống Mộ để chặn toàn bộ sát thương LP bạn nhận từ đòn đánh đó.',
    effects: [{ on: 'oppAttackDeclared', zone: 'hand', speed: 2, cost: { discardSelf: true }, do: [{ op: 'negateBattleDamage' }] }]
  },
  {
    id: 'than_phu_cong_kich', name: 'Thần Phù Công Kích', kind: 'spell', sub: ['normal'],
    element: 'kim', tribe: [], archetype: 'than_phu', art: 'assets/cards/than_phu_cong_kich.jpg',
    text: 'Chỉ kích hoạt khi có "Pháp Sư Nguyễn Minh Không" ngửa trên sân bạn: phá hủy toàn bộ Phép và Bẫy trên sân đối thủ.',
    effects: [{ on: 'activate', speed: 1, condition: { hasOnField: ['phap_su_nguyen_minh_khong'] }, do: [{ op: 'destroy', scope: 'allOppSpellTraps' }] }]
  },
  {
    id: 'ngan_mui_phi_dao', name: 'Ngàn Mũi Phi Đao', kind: 'spell', sub: ['normal'],
    element: 'kim', tribe: [], archetype: 'than_phu', art: 'assets/cards/ngan_mui_phi_dao.jpg',
    text: 'Chỉ kích hoạt khi có "Pháp Sư Nguyễn Minh Không" ngửa trên sân bạn: chọn phá hủy 1 quái vật trên sân đối thủ.',
    effects: [{
      on: 'activate', speed: 1, condition: { hasOnField: ['phap_su_nguyen_minh_khong'] },
      target: { side: 'opp', zone: 'monster', count: 1 }, do: [{ op: 'destroy' }]
    }]
  },
  {
    id: 'non_la_an_than', name: 'Nón Lá Ẩn Thân', kind: 'trap', sub: ['normal'],
    element: 'moc', tribe: [], archetype: 'than_phu', art: 'assets/cards/non_la_an_than.jpg',
    text: 'Mỗi lượt 1 lần khi đối thủ tuyên bố tấn công: vô hiệu hóa đòn đánh đó và gọi tối đa 2 Nón Lá Ảo Ảnh (0/0, thế Thủ, tự hủy cuối lượt).',
    effects: [{
      on: 'oppAttackDeclared', speed: 2, oncePerTurn: true,
      do: [
        { op: 'negateAttack' },
        { op: 'spawnTokens', tokenId: 'token_non_la', count: 2, position: 'DEF', destroyAtEndPhase: true }
      ]
    }]
  },
  {
    id: 'vong_kim_toa', name: 'Vòng Kim Tỏa', kind: 'trap', sub: ['continuous'],
    element: 'kim', tribe: [], archetype: 'than_phu', boundAtkDelta: -500, art: 'assets/cards/vong_kim_toa.jpg',
    text: 'Chọn 1 quái ngửa đối thủ: khi lá Bẫy này còn ngửa, quái đó giảm 500 ATK, không thể tấn công và không thể đổi thế chiến đấu. Khi quái đó rời sân, hủy lá này.',
    effects: [{
      on: 'activate', speed: 2,
      target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 },
      do: [{ op: 'bindTarget', cannotAttack: true, cannotChangePos: true }]
    }]
  },
  {
    id: 'thiet_thuan_ho_ve', name: 'Thiết Thuẫn Hộ Vệ', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['ve_binh'], archetype: 'than_phu', bigShieldGardna: true,
    level: 4, atk: 100, def: 2600, art: 'assets/cards/thiet_thuan_ho_ve.jpg',
    text: 'Khi đang úp mà bị lá Phép chọn làm mục tiêu duy nhất: lật thành thế Thủ ngửa và vô hiệu Phép đó. Nếu bị tấn công, chuyển sang thế Công sau bước tính sát thương.',
    effects: []
  },
  {
    id: 'thien_kiem_phong_tran', name: 'Thiên Kiếm Phong Trận', kind: 'spell', sub: ['normal'],
    element: 'kim', tribe: [], archetype: 'than_phu', maxCopies: 1, stayOnFieldTurns: 3,
    art: 'assets/cards/thien_kiem_phong_tran.jpg',
    text: 'Phép Thường (tối đa 1 bản): Lật ngửa toàn bộ quái địch; lá này ở lại sân trong 3 lượt của đối thủ, ngăn đối thủ tuyên bố tấn công, sau đó tự phá hủy.',
    effects: [{ on: 'activate', speed: 1, do: [{ op: 'swordsOfRevealingLight', turns: 3 }] }]
  },
  {
    id: 'song_ong_phan_chu', name: 'Song Ống Phản Chú', kind: 'trap', sub: ['normal'],
    element: 'kim', tribe: [], archetype: 'than_phu', maxCopies: 1,
    art: 'assets/cards/song_ong_phan_chu.jpg',
    text: 'Bẫy Thường (tối đa 1 bản): Khi quái địch tuyên bố tấn công: vô hiệu đòn tấn công đó và gây sát thương bằng ATK của nó lên LP đối thủ.',
    effects: [{ on: 'oppAttackDeclared', speed: 2, do: [{ op: 'negateAttack' }, { op: 'damageAttackerAtk' }] }]
  },
  {
    id: 'linh_cau_bat_hoai', name: 'Linh Cầu Bất Hoại', kind: 'monster', sub: ['effect'],
    element: 'kim', tribe: ['than_thoai'], archetype: 'than_phu', battleDestroyImmune: true, faceDownAttackedBurn: 1000,
    level: 3, atk: 300, def: 500, art: 'assets/cards/linh_cau_bat_hoai.jpg',
    text: 'Không thể bị phá hủy trong chiến đấu. Nếu bị tấn công khi đang úp: người điều khiển quái tấn công nhận 1000 sát thương sau bước tính sát thương.',
    effects: []
  },
  {
    id: 'bi_kip_than_chu', name: 'Bí Kíp Thần Chú', kind: 'spell', sub: ['equip'],
    element: 'kim', tribe: [], archetype: 'than_phu', graveHealFromField: 1000,
    art: 'assets/cards/bi_kip_than_chu.jpg',
    text: 'Phép Trang Bị: Chỉ trang bị cho "Pháp Sư Nguyễn Minh Không" hoặc "Tiên Nữ Giáng Hương": tăng 700 ATK. Khi đi từ sân xuống Mộ: hồi 1000 LP.',
    effects: [{ on: 'activate', speed: 1, target: { side: 'self', zone: 'monster', faceUp: true, ids: ['phap_su_nguyen_minh_khong', 'tien_nu_giang_huong'], count: 1 }, do: [{ op: 'equip', atk: 700 }] }]
  },
  {
    id: 'hac_phu_ky_si', name: 'Hắc Phù Kỵ Sĩ', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'kim', tribe: ['uu_si'], archetype: 'than_phu',
    materials: ['phap_su_nguyen_minh_khong', 'thach_sanh_tram_yeu'], level: 8, atk: 2900, def: 2400,
    art: 'assets/cards/hac_phu_ky_si.jpg',
    text: 'Dung hợp: "Pháp Sư Nguyễn Minh Không" + "Thạch Sanh Trảm Yêu". Khi có Phép được kích hoạt: bỏ 1 lá trên tay để vô hiệu và phá hủy Phép đó. Tăng 500 ATK cho mỗi quái tộc Thần Thoại trên sân và trong Mộ cả hai bên.',
    effects: [
      { on: 'continuous', do: [{ op: 'fieldAndGraveCountStat', scope: 'self', side: 'any', tribe: 'than_thoai', atkPerCard: 500 }] },
      { on: 'chainRespond', speed: 2, cost: { discard: 1 }, condition: { respondKind: 'spell', respondAnySide: true }, do: [{ op: 'negate', destroy: true }] }
    ]
  }
]);
