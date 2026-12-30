// Archetype: Âm Ty Địa Phủ (am_ty — 13 lá, lấy cảm hứng từ Marik Battle City, kèm bộ thắng D-E-A-T-H)

export const AM_TY_CARDS = Object.freeze([
  {
    id: 'cu_linh_hoa_nguc', name: 'Cự Linh Hỏa Ngục', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['than_thoai'], archetype: 'am_ty',
    specialSummonOnly: true, noReviveFromGraveOrBanish: true, summonTributeOpp: 2, summonToOppField: true,
    level: 8, atk: 3000, def: 2500, art: 'assets/cards/cu_linh_hoa_nguc.jpg',
    text: 'Chỉ Triệu hồi Đặc biệt từ tay sang sân ĐỐI THỦ bằng cách hiến tế 2 quái trên sân đối thủ (tốn lượt Triệu hồi Thường). Mỗi Giai đoạn Chuẩn bị của chủ sân hiện tại: chủ sân mất 1000 LP.',
    effects: [{ on: 'standby', speed: 1, mandatory: true, do: [{ op: 'damage', side: 'self', amount: 1000 }] }]
  },
  {
    id: 'thuong_luong_bat_tu', name: 'Thuồng Luồng Bất Tử', kind: 'monster', sub: ['effect'],
    element: 'thuy', tribe: ['than_thoai'], archetype: 'am_ty', level: 4, atk: 1500, def: 500,
    art: 'assets/cards/thuong_luong_bat_tu.jpg',
    text: 'Mỗi lượt 1 lần khi bị phá hủy và gửi xuống Mộ: trả 1000 LP để Triệu hồi Đặc biệt lá này từ Mộ ở thế Thủ.',
    effects: [{ on: 'destroyed', speed: 1, oncePerTurn: true, cost: { lp: 1000 }, do: [{ op: 'reviveSelfFromGrave', position: 'DEF' }] }]
  },
  {
    id: 'quy_su_doi_no', name: 'Quỷ Sứ Đòi Nợ', kind: 'monster', sub: ['effect'],
    element: 'hoa', tribe: ['mat_tham'], archetype: 'am_ty', level: 5, atk: 2000, def: 1400,
    art: 'assets/cards/quy_su_doi_no.jpg',
    text: 'Mỗi lượt 1 lần khi bị phá hủy xuống Mộ: buộc đối thủ bỏ ngẫu nhiên 1 lá bài trên tay xuống Mộ.',
    effects: [{ on: 'destroyed', speed: 1, oncePerTurn: true, mandatory: true, do: [{ op: 'oppRandomDiscard', count: 1 }] }]
  },
  {
    id: 'da_xoa_khoan_hon', name: 'Dạ Xoa Khoan Hồn', kind: 'monster', sub: ['effect'],
    element: 'kim', tribe: ['xung_kich'], archetype: 'am_ty', directAttackRule: 'allOppAtkMin1600',
    level: 4, atk: 1600, def: 1100, art: 'assets/cards/da_xoa_khoan_hon.jpg',
    text: 'Nếu toàn bộ quái trên sân đối thủ đều đang ngửa và có ATK ≥ 1600, lá này có thể tấn công trực tiếp kỳ thủ đối phương.'
  },
  {
    id: 'hang_quan_tai', name: 'Hàng Quan Tài', kind: 'spell', sub: ['continuous'],
    element: 'tho', tribe: [], archetype: 'am_ty', coffinBurn: 300,
    art: 'assets/cards/hang_quan_tai.jpg',
    text: 'Phép Liên Tục: mỗi khi quái vật của đối thủ bị gửi xuống Mộ bài, gây 300 sát thương LP cho đối thủ.'
  },
  {
    id: 'banh_xe_luan_hoi', name: 'Bánh Xe Luân Hồi', kind: 'trap', sub: ['continuous'],
    element: 'hoa', tribe: [], archetype: 'am_ty', art: 'assets/cards/banh_xe_luan_hoi.jpg',
    text: 'Bẫy Liên Tục: chọn 1 quái ngửa địch — quái đó không thể tấn công và đổi thế; mỗi Giai đoạn Chuẩn bị của bạn, gây 500 sát thương cho địch. Rời sân thì tự hủy.',
    effects: [
      { on: 'activate', speed: 2, target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 }, do: [{ op: 'bindTarget', cannotAttack: true, cannotChangePos: true }] },
      { on: 'standby', speed: 1, mandatory: true, condition: { hasBoundTarget: true }, do: [{ op: 'damage', side: 'opp', amount: 500 }] }
    ]
  },
  {
    id: 'xich_am_hon', name: 'Xích Âm Hồn', kind: 'trap', sub: ['continuous'],
    element: 'thuy', tribe: [], archetype: 'am_ty', art: 'assets/cards/xich_am_hon.jpg',
    text: 'Bẫy Liên Tục: Triệu hồi Đặc biệt lá này lên ô quái của bạn ở thế Thủ (Cấp 4, ATK 0 / DEF 2000, không thể tấn công).',
    effects: [{ on: 'activate', speed: 2, do: [{ op: 'summonAsTrapMonster', atk: 0, def: 2000, level: 4, position: 'DEF', cannotAttack: true }] }]
  },
  {
    id: 'so_sinh_tu_d', name: 'Sổ Sinh Tử · Chữ D', kind: 'trap', sub: ['continuous'],
    element: 'tho', tribe: [], archetype: 'am_ty', destinyLetter: 'D',
    art: 'assets/cards/so_sinh_tu_d.jpg',
    text: 'Bẫy Liên Tục (D-E-A-T-H): cuối mỗi lượt của đối thủ, tự động đặt ngửa Tử Phù E, A, T, H theo thứ tự từ tay/Bộ bài của chủ lá. Đủ 5 chữ thì thắng ngay! Một lá rời sân thì cả bộ xuống Mộ.'
  },
  {
    id: 'tu_phu_e', name: 'Tử Phù · Chữ E', kind: 'spell', sub: ['continuous'],
    element: 'tho', tribe: [], archetype: 'am_ty', destinyLetter: 'E', cannotPlayManually: true, maxCopies: 1,
    art: 'assets/cards/tu_phu_e.jpg',
    text: 'Tử Phù thứ 2 của Sổ Sinh Tử (tối đa 1 bản). Không thể tự đánh ra; chỉ được đặt ngửa tự động bởi "Sổ Sinh Tử · Chữ D".'
  },
  {
    id: 'tu_phu_a', name: 'Tử Phù · Chữ A', kind: 'spell', sub: ['continuous'],
    element: 'tho', tribe: [], archetype: 'am_ty', destinyLetter: 'A', cannotPlayManually: true, maxCopies: 1,
    art: 'assets/cards/tu_phu_a.jpg',
    text: 'Tử Phù thứ 3 của Sổ Sinh Tử (tối đa 1 bản). Không thể tự đánh ra; chỉ được đặt ngửa tự động bởi "Sổ Sinh Tử · Chữ D".'
  },
  {
    id: 'tu_phu_t', name: 'Tử Phù · Chữ T', kind: 'spell', sub: ['continuous'],
    element: 'tho', tribe: [], archetype: 'am_ty', destinyLetter: 'T', cannotPlayManually: true, maxCopies: 1,
    art: 'assets/cards/tu_phu_t.jpg',
    text: 'Tử Phù thứ 4 của Sổ Sinh Tử (tối đa 1 bản). Không thể tự đánh ra; chỉ được đặt ngửa tự động bởi "Sổ Sinh Tử · Chữ D".'
  },
  {
    id: 'tu_phu_h', name: 'Tử Phù · Chữ H', kind: 'spell', sub: ['continuous'],
    element: 'tho', tribe: [], archetype: 'am_ty', destinyLetter: 'H', cannotPlayManually: true, maxCopies: 1,
    art: 'assets/cards/tu_phu_h.jpg',
    text: 'Tử Phù thứ 5 hoàn tất D-E-A-T-H (tối đa 1 bản). Không thể tự đánh ra; khi đủ 5 chữ trên sân thì thắng ván đấu ngay lập tức!'
  },
  {
    id: 'phan_quan_giu_so', name: 'Phán Quan Giữ Sổ', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['than_thoai'], archetype: 'am_ty',
    specialSummonOnly: true, noReviveFromGraveOrBanish: true,
    summonBanishGrave: { archetype: 'am_ty', kind: 'monster', count: 3 },
    level: 8, atk: 2200, def: 2800, art: 'assets/cards/phan_quan_giu_so.jpg',
    text: 'Chỉ Triệu hồi Đặc biệt từ tay bằng cách trục xuất 3 quái Âm Ty trong Mộ bạn. Mỗi lượt 1 lần khi bị phá hủy xuống Mộ: đoạt quyền kiểm soát 1 quái ngửa đối thủ.',
    effects: [{
      on: 'destroyed', speed: 1, oncePerTurn: true,
      target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 },
      do: [{ op: 'takeControl' }]
    }]
  }
]);
