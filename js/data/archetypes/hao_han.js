// Archetype: Hảo Hán Đỏ Đen (hao_han — 33 lá: 13 gốc + 20 nhánh Hắc Long Dạ Trạch)

import { HAO_HAN_HAC_LONG_CARDS } from './hao_han_hac_long.js';

export const HAO_HAN_CARDS = Object.freeze([
  {
    id: 'thach_nhan_pha_tran', name: 'Thạch Nhân Phá Trận', kind: 'monster', sub: ['effect'],
    element: 'kim', tribe: ['cam_quan'], archetype: 'hao_han', trapLock: true,
    level: 6, atk: 2400, def: 1500, art: 'assets/cards/thach_nhan_pha_tran.jpg',
    text: 'Liên tục: khi lá này còn ngửa trên sân, cấm kích hoạt mọi lá Bẫy và vô hiệu hóa toàn bộ Bẫy đang ngửa trên sân cả hai bên.'
  },
  {
    id: 'hac_long_da_trach', name: 'Hắc Long Dạ Trạch', kind: 'monster', sub: ['normal'],
    element: 'hoa', tribe: ['than_thoai'], archetype: 'hao_han', series: 'hac_long', level: 7, atk: 2400, def: 2000,
    art: 'assets/cards/hac_long_da_trach.jpg',
    text: 'Hắc long ẩn mình nơi đầm Dạ Trạch, mang ngọn lửa bất khuất và tiềm năng xoay chuyển cục diện.'
  },
  {
    id: 'rong_con', name: 'Rồng Con', kind: 'monster', sub: ['normal'],
    element: 'hoa', tribe: ['than_thoai'], archetype: 'hao_han', level: 3, atk: 1200, def: 700,
    art: 'assets/cards/rong_con.jpg',
    text: 'Ấu long non trẻ nhưng giàu nội lực — có thể tiến hóa thành Thiên Niên Long nhờ phép màu thời gian.'
  },
  {
    id: 'ong_but_thoi_gian', name: 'Ông Bụt Thời Gian', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['uu_si'], archetype: 'hao_han', level: 2, atk: 500, def: 400,
    art: 'assets/cards/ong_but_thoi_gian.jpg',
    text: 'Mỗi lượt 1 lần (Giai đoạn Chính): đoán sấp hoặc ngửa rồi tung 1 đồng xu. Đoán đúng: phá toàn bộ quái địch (nếu có Rồng Con sẽ tiến hóa thành Thiên Niên Long từ Extra). Đoán sai: phá toàn bộ quái mình và mất LP bằng nửa tổng ATK các quái ngửa bị phá.',
    effects: [{ on: 'ignition', speed: 1, oncePerTurn: true, do: [{ op: 'timeWizardCoin' }] }]
  },
  {
    id: 'thien_nien_long', name: 'Thiên Niên Long', kind: 'monster', sub: ['fusion'],
    element: 'hoa', tribe: ['than_thoai'], archetype: 'hao_han',
    materials: ['rong_con', 'ong_but_thoi_gian'], level: 7, atk: 2400, def: 2000,
    art: 'assets/cards/thien_nien_long.jpg',
    text: 'Dung hợp: "Rồng Con" + "Ông Bụt Thời Gian". Lão long nghìn năm thức tỉnh giữa dòng chảy thời gian.'
  },
  {
    id: 'hoa_kiem_si', name: 'Hỏa Kiếm Sĩ', kind: 'monster', sub: ['fusion'],
    element: 'hoa', tribe: ['xung_kich'], archetype: 'hao_han',
    materials: ['hoa_linh', 'dao_khach_son_lam'], level: 5, atk: 1800, def: 1600,
    art: 'assets/cards/hoa_kiem_si.jpg',
    text: 'Dung hợp: "Hỏa Linh" + "Đao Khách Sơn Lâm". Kiếm khách rực lửa xung phong phá tan đội hình tiền tuyến.'
  },
  {
    id: 'hoa_linh', name: 'Hỏa Linh', kind: 'monster', sub: ['normal'],
    element: 'hoa', tribe: ['uu_si'], archetype: 'hao_han', level: 3, atk: 900, def: 1000,
    art: 'assets/cards/hoa_linh.jpg',
    text: 'Tinh linh điều khiển hỏa diệm cổ truyền, nguyên liệu Dung hợp của Hỏa Kiếm Sĩ.'
  },
  {
    id: 'dao_khach_son_lam', name: 'Đao Khách Sơn Lâm', kind: 'monster', sub: ['normal'],
    element: 'moc', tribe: ['nghia_quan'], archetype: 'hao_han', level: 4, atk: 1100, def: 1100,
    art: 'assets/cards/dao_khach_son_lam.jpg',
    text: 'Lãng khách múa đại đao chốn rừng sâu, nguyên liệu Dung hợp của Hỏa Kiếm Sĩ.'
  },
  {
    id: 'dan_trau_co_lau', name: 'Đàn Trâu Cờ Lau', kind: 'spell', sub: ['quick'],
    element: 'tho', tribe: [], archetype: 'hao_han', art: 'assets/cards/dan_trau_co_lau.jpg',
    text: 'Phép Tức Thời: Triệu hồi Đặc biệt 4 "Trâu Cờ Lau Ảo Ảnh" (Thổ · Cấp 1 · ATK 0/DEF 0) ở thế Thủ (cần 4 ô quái trống). Các Ảo Ảnh này không thể dùng làm Hiến tế cho Triệu hồi Hiến tế. Bạn không thể Triệu hồi quái khác trong lượt kích hoạt lá này (nhưng vẫn có thể Úp Thường).',
    effects: [{
      on: 'activate', speed: 2, condition: { minEmptyMonsterSlots: 4, noMonsterSummonedThisTurn: true },
      do: [{ op: 'spawnTokens', tokenId: 'token_trau_co_lau', count: 4, position: 'DEF', cannotTribute: true, lockOtherSummons: true }]
    }]
  },
  {
    id: 'xuc_xac_may_man', name: 'Xúc Xắc May Mắn', kind: 'spell', sub: ['quick'],
    element: 'hoa', tribe: [], archetype: 'hao_han', art: 'assets/cards/xuc_xac_may_man.jpg',
    text: 'Phép Tức Thời: tung xúc xắc 6 mặt, tăng cho toàn bộ quái ngửa của bạn lượng ATK và DEF bằng kết quả × 100 đến hết lượt.',
    effects: [{
      on: 'activate', speed: 2, damageStepOk: true, condition: { minSelfFaceUpMonsters: 1 },
      do: [{ op: 'diceStatAll', side: 'self', sign: 1, perPip: 100, duration: 'endOfTurn' }]
    }]
  },
  {
    id: 'xuc_xac_doat_menh', name: 'Xúc Xắc Đoạt Mệnh', kind: 'trap', sub: ['normal'],
    element: 'hoa', tribe: [], archetype: 'hao_han', art: 'assets/cards/xuc_xac_doat_menh.jpg',
    text: 'Bẫy Thường: tung xúc xắc 6 mặt, giảm của toàn bộ quái ngửa đối thủ lượng ATK và DEF bằng kết quả × 100 đến hết lượt.',
    effects: [{
      on: 'activate', speed: 2, damageStepOk: true, condition: { minOppFaceUpMonsters: 1 },
      do: [{ op: 'diceStatAll', side: 'opp', sign: -1, perPip: 100, duration: 'endOfTurn' }]
    }]
  },
  {
    id: 'cuop_trai', name: 'Cướp Trại', kind: 'spell', sub: ['normal'],
    element: 'hoa', tribe: [], archetype: 'hao_han', art: 'assets/cards/cuop_trai.jpg',
    text: 'Mỗi lượt 1 lần: trả 500 LP, chọn 1 quái vật cấp ≤ 6 trong Mộ đối thủ và Triệu hồi Đặc biệt sang sân bạn ở thế Công.',
    effects: [{
      on: 'activate', speed: 1, oncePerTurn: true, cost: { lp: 500 },
      target: { side: 'opp', zone: 'grave', kind: 'monster', maxLevel: 6, count: 1 },
      do: [{ op: 'stealGraveMonster', position: 'ATK' }]
    }]
  },
  {
    id: 'loi_dao', name: 'Lôi Đao', kind: 'spell', sub: ['equip'],
    element: 'hoa', tribe: [], archetype: 'hao_han', art: 'assets/cards/loi_dao.jpg',
    text: 'Phép Trang Bị: Chỉ trang bị cho quái tộc chiến binh (Xung Kích, Nghĩa Quân, Danh Tướng, Vệ Binh, Kỵ Sĩ, Cấm Quân): tăng 800 ATK. Khi lá này còn ngửa, mọi quái Hệ Thủy trên sân giảm 500 ATK.',
    effects: [
      { on: 'activate', speed: 1, target: { side: 'self', zone: 'monster', faceUp: true, tribes: ['xung_kich', 'nghia_quan', 'danh_tuong', 've_binh', 'ky_si', 'cam_quan'], count: 1 }, do: [{ op: 'equip', atk: 800 }] },
      { on: 'continuous', do: [{ op: 'modifyStat', scope: 'allElementMonsters', element: 'thuy', atk: -500 }] }
    ]
  },
  ...HAO_HAN_HAC_LONG_CARDS
]);
