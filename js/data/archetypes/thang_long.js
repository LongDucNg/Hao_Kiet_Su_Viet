// Archetype 7: Hoàng Thành Thăng Long (thang_long — 7 lá)

export const THANG_LONG_CARDS = Object.freeze([
  {
    id: 'ly_thai_to', name: 'Lý Thái Tổ', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['vuong_trieu'], archetype: 'thang_long',
    level: 7, atk: 2500, def: 2600, art: 'assets/cards/ly_thai_to.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: rút 1 lá bài và hồi 400 LP.',
    effects: [{
      on: 'normalSummon', speed: 1, oncePerTurn: true,
      do: [{ op: 'draw', side: 'self', count: 1 }, { op: 'heal', side: 'self', amount: 400 }]
    }]
  },
  {
    id: 'ly_thuong_kiet', name: 'Lý Thường Kiệt', kind: 'monster', sub: ['effect'],
    element: 'kim', tribe: ['cam_quan'], archetype: 'thang_long',
    level: 6, atk: 2400, def: 2200, art: 'assets/cards/ly_thuong_kiet.jpg',
    text: 'Mỗi lượt 1 lần (Tức Thời, Tốc độ 2): trả 500 LP, chọn 1 quái ngửa phe mình tăng 200 ATK đến hết lượt.',
    effects: [{
      on: 'quick', speed: 2, oncePerTurn: true, cost: { lp: 500 },
      target: { side: 'self', zone: 'monster', faceUp: true, count: 1 },
      do: [{ op: 'modifyStat', atk: 200, duration: 'endOfTurn' }]
    }]
  },
  {
    id: 'cam_quan_thang_long', name: 'Cấm Quân Thăng Long', kind: 'monster', sub: ['normal'],
    element: 'kim', tribe: ['ve_binh'], archetype: 'thang_long',
    level: 4, atk: 1600, def: 1900, art: 'assets/cards/cam_quan_thang_long.jpg',
    text: 'Quân cận vệ kinh thành, giữ vững thế trận.',
    effects: []
  },
  {
    id: 'ky_binh_dai_viet', name: 'Kỵ Binh Đại Việt', kind: 'monster', sub: ['normal'],
    element: 'kim', tribe: ['ky_si'], archetype: 'thang_long',
    level: 3, atk: 1500, def: 1200, art: 'assets/cards/ky_binh_dai_viet.jpg',
    text: 'Kỵ binh nhẹ chuyên luồn sâu đánh tạt sườn.',
    effects: []
  },
  {
    id: 'hoang_thanh_thiet_giap', name: 'Hoàng Thành Thiết Giáp', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'kim', tribe: ['cam_quan'], archetype: 'thang_long',
    level: 7, atk: 2900, def: 2600, materials: ['le_thanh_tong', 'cam_quan_thang_long'],
    art: 'assets/cards/hoang_thanh_thiet_giap.jpg',
    text: 'Dung hợp: Lê Thánh Tông + Cấm Quân Thăng Long. Mỗi lượt 1 lần (Giai đoạn Chính): bỏ 1 lá trên tay, chọn phá 1 Phép/Bẫy địch.',
    effects: [{
      on: 'ignition', speed: 1, oncePerTurn: true, cost: { discard: 1 },
      target: { side: 'opp', zone: 'spellTrapField', count: 1 },
      do: [{ op: 'destroy' }]
    }]
  },
  {
    id: 'chieu_doi_do_thang_long', name: 'Chiếu Dời Đô Thăng Long', kind: 'spell', sub: ['field'], archetype: 'thang_long',
    art: 'assets/cards/chieu_doi_do_thang_long.jpg',
    text: 'Phép Môi Trường: Quái Thăng Long phe mình tăng 200 ATK và 200 DEF. Mỗi lượt 1 lần khi kích hoạt: rút 1 lá, sau đó bỏ 1 lá trên tay.',
    effects: [
      { on: 'continuous', do: [{ op: 'modifyStat', scope: 'archetype', archetype: 'thang_long', atk: 200, def: 200 }] },
      { on: 'activate', speed: 1, oncePerTurn: true, do: [{ op: 'draw', side: 'self', count: 1, thenDiscard: 1 }] }
    ]
  },
  {
    id: 'chien_luy_nhu_nguyet', name: 'Chiến Lũy Như Nguyệt', kind: 'trap', sub: ['continuous'], archetype: 'thang_long',
    art: 'assets/cards/chien_luy_nhu_nguyet.jpg',
    text: 'Bẫy Liên Tục: Toàn bộ quái trên sân địch bị giảm 200 ATK.',
    effects: [{ on: 'continuous', do: [{ op: 'modifyStat', scope: 'allOppMonsters', atk: -200 }] }]
  }
]);
