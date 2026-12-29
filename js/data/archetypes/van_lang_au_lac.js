// Archetype 10: Văn Lang · Âu Lạc & Hai Bà Trưng (van_lang_au_lac — 10 lá)

export const VAN_LANG_AU_LAC_CARDS = Object.freeze([
  {
    id: 'hai_ba_trung', name: 'Hai Bà Trưng', kind: 'monster', sub: ['effect'],
    element: 'moc', tribe: ['vuong_trieu'], archetype: 'van_lang_au_lac',
    level: 6, atk: 2400, def: 2000, art: 'assets/cards/hai_ba_trung.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: có thể Triệu hồi Đặc biệt 1 quái cấp ≤ 4 từ trên tay ở thế tùy chọn (Công, Thủ ngửa, hoặc Thủ úp).',
    effects: [{
      on: 'normalSummon', speed: 1, oncePerTurn: true,
      do: [{ op: 'specialSummon', from: 'hand', choosePositions: ['ATK', 'DEF', 'SET'], filter: { kind: 'monster', maxLevel: 4 }, optional: true }]
    }]
  },
  {
    id: 'trieu_thi_trinh', name: 'Triệu Thị Trinh', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['xung_kich'], archetype: 'van_lang_au_lac',
    level: 4, atk: 1800, def: 1400, piercing: true, art: 'assets/cards/trieu_thi_trinh.jpg',
    text: 'Có Xuyên phá.',
    effects: []
  },
  {
    id: 'nu_tuong_me_linh', name: 'Nữ Tướng Mê Linh', kind: 'monster', sub: ['normal'],
    element: 'moc', tribe: ['nghia_quan'], archetype: 'van_lang_au_lac',
    level: 3, atk: 1500, def: 1300, art: 'assets/cards/nu_tuong_me_linh.jpg',
    text: 'Thủ lĩnh nghĩa quân Mê Linh. (Nguyên liệu Dung hợp Nhị Trưng Xuất Trận)',
    effects: []
  },
  {
    id: 'giao_binh_giao_chi', name: 'Giáo Binh Giao Chỉ', kind: 'monster', sub: ['normal'],
    element: 'moc', tribe: ['nghia_quan'], archetype: 'van_lang_au_lac',
    level: 3, atk: 1500, def: 1000, art: 'assets/cards/giao_binh_giao_chi.jpg',
    text: 'Binh sĩ trường thương cơ động, ra trận nhanh gọn.',
    effects: []
  },
  {
    id: 'an_duong_vuong_au_lac', name: 'An Dương Vương · Âu Lạc', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['vuong_trieu'], archetype: 'van_lang_au_lac',
    level: 6, atk: 2400, def: 2300, art: 'assets/cards/an_duong_vuong_au_lac.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: tìm 1 lá Thành Cổ Loa từ Bộ bài lên tay.',
    effects: [{ on: 'normalSummon', speed: 1, oncePerTurn: true, do: [{ op: 'search', filter: { ids: ['thanh_co_loa'] } }] }]
  },
  {
    id: 'lac_hau_au_co', name: 'Lạc Hầu Âu Cơ', kind: 'monster', sub: ['effect'],
    element: 'moc', tribe: ['uu_si'], archetype: 'van_lang_au_lac',
    level: 4, atk: 1500, def: 1800, art: 'assets/cards/lac_hau_au_co.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: hồi 300 LP.',
    effects: [{ on: 'normalSummon', speed: 1, oncePerTurn: true, mandatory: true, do: [{ op: 'heal', side: 'self', amount: 300 }] }]
  },
  {
    id: 'nghia_si_van_lang', name: 'Nghĩa Sĩ Văn Lang', kind: 'monster', sub: ['normal'],
    element: 'moc', tribe: ['nghia_quan'], archetype: 'van_lang_au_lac',
    level: 3, atk: 1500, def: 1300, art: 'assets/cards/nghia_si_van_lang.jpg',
    text: 'Chiến sĩ đất tổ Văn Lang bền bỉ giữ gìn bờ cõi.',
    effects: []
  },
  {
    id: 'nhi_trung_xuat_tran', name: 'Nhị Trưng Xuất Trận', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'moc', tribe: ['xung_kich'], archetype: 'van_lang_au_lac',
    level: 7, atk: 2700, def: 2300, piercing: true, materials: ['hai_ba_trung', 'nu_tuong_me_linh'],
    art: 'assets/cards/nhi_trung_xuat_tran.jpg',
    text: 'Dung hợp: Hai Bà Trưng + Nữ Tướng Mê Linh. Có Xuyên phá. Mỗi lượt 1 lần khi lá này phá hủy quái địch trong chiến đấu: rút 1 lá bài.',
    effects: [{ on: 'battleDestroy', speed: 1, oncePerTurn: true, mandatory: true, do: [{ op: 'draw', side: 'self', count: 1 }] }]
  },
  {
    id: 'than_kim_quy_tran_quoc', name: 'Thần Kim Quy Trấn Quốc', kind: 'monster', sub: ['ritual', 'effect'],
    element: 'tho', tribe: ['than_thoai'], archetype: 'van_lang_au_lac',
    level: 8, atk: 2800, def: 3000, ritualSpell: 'truyen_thuyet_nui_tan',
    art: 'assets/cards/than_kim_quy_tran_quoc.jpg',
    text: 'Triệu hồi Nghi lễ bằng Truyền Thuyết Núi Tản. Mỗi lượt 1 lần khi Triệu hồi Nghi lễ: bảo vệ Phép Môi Trường và Trang Bị phe mình khỏi bị phá hủy đến Giai đoạn Kết thúc.',
    effects: [{ on: 'ritualSummon', speed: 1, oncePerTurn: true, mandatory: true, do: [{ op: 'protectZone', scope: 'selfFieldEquip', duration: 'endOfTurn' }] }]
  },
  {
    id: 'ao_giap_lac_viet', name: 'Áo Giáp Lạc Việt', kind: 'spell', sub: ['equip'], archetype: 'van_lang_au_lac',
    art: 'assets/cards/ao_giap_lac_viet.jpg',
    text: 'Phép Trang Bị: Gắn vào 1 quái ngửa phe mình: tăng 100 ATK và 500 DEF.',
    effects: [{ on: 'activate', speed: 1, target: { side: 'self', zone: 'monster', faceUp: true, count: 1 }, do: [{ op: 'equip', atk: 100, def: 500 }] }]
  }
]);
