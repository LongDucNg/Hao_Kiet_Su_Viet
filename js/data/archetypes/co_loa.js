// Archetype 3: Thành Cổ Loa & Phòng Tuyến Hoa Lư (co_loa — 8 lá)

export const CO_LOA_CARDS = Object.freeze([
  {
    id: 'dinh_bo_linh', name: 'Đinh Bộ Lĩnh', kind: 'monster', sub: ['effect'],
    element: 'tho', tribe: ['vuong_trieu'], archetype: 'co_loa',
    level: 7, atk: 2600, def: 2300, art: 'assets/cards/dinh_bo_linh.jpg',
    text: 'Mỗi lượt 1 lần khi Triệu hồi Thường: chọn 1 quái cấp ≤ 4 trong Mộ phe mình, Triệu hồi Đặc biệt ở thế thủ ngửa.',
    effects: [{
      on: 'normalSummon', speed: 1, oncePerTurn: true,
      target: { side: 'self', zone: 'grave', kind: 'monster', maxLevel: 4, count: 1 },
      do: [{ op: 'specialSummon', from: 'grave', position: 'DEF' }]
    }]
  },
  {
    id: 'dinh_dien', name: 'Đinh Điền', kind: 'monster', sub: ['normal'],
    element: 'tho', tribe: ['ve_binh'], archetype: 'co_loa',
    level: 5, atk: 2100, def: 2400, art: 'assets/cards/dinh_dien.jpg',
    text: 'Cận thần Hoa Lư, phòng thủ vững chãi trước mọi đợt tấn công.',
    effects: []
  },
  {
    id: 'hao_kiet_hoa_lu', name: 'Hào Kiệt Hoa Lư', kind: 'monster', sub: ['normal'],
    element: 'tho', tribe: ['xung_kich'], archetype: 'co_loa',
    level: 4, atk: 1800, def: 1100, art: 'assets/cards/hao_kiet_hoa_lu.jpg',
    text: 'Chiến binh đất cố đô, thiện chiến trong mọi trận công thành.',
    effects: []
  },
  {
    id: 'cung_thu_co_loa', name: 'Cung Thủ Cổ Loa', kind: 'monster', sub: ['normal'],
    element: 'kim', tribe: ['ve_binh'], archetype: 'co_loa',
    level: 4, atk: 1700, def: 1300, art: 'assets/cards/cung_thu_co_loa.jpg',
    text: 'Xạ thủ nỏ liên châu canh giữ thành ốc Cổ Loa.',
    effects: []
  },
  {
    id: 'thuan_binh_dai_co_viet', name: 'Thuẫn Binh Đại Cồ Việt', kind: 'monster', sub: ['normal'],
    element: 'tho', tribe: ['ve_binh'], archetype: 'co_loa',
    level: 4, atk: 900, def: 2000, art: 'assets/cards/thuan_binh_dai_co_viet.jpg',
    text: 'Tường khiên kiên cố chặn đứng mọi mũi nhọn xung kích.',
    effects: []
  },
  {
    id: 'linh_gac_dai_la', name: 'Lính Gác Thành Đại La', kind: 'monster', sub: ['normal'],
    element: 'tho', tribe: ['ve_binh'], archetype: 'co_loa',
    level: 3, atk: 1000, def: 1800, art: 'assets/cards/linh_gac_dai_la.jpg',
    text: 'Vệ binh canh giữ cửa thành, khó bị khuất phục.',
    effects: []
  },
  {
    id: 'co_loa_tran_quoc_than', name: 'Cổ Loa Trấn Quốc Thần', kind: 'monster', sub: ['fusion', 'effect'],
    element: 'tho', tribe: ['than_thoai'], archetype: 'co_loa',
    level: 8, atk: 2600, def: 3100, materials: ['dinh_dien', 'thuan_binh_dai_co_viet'],
    art: 'assets/cards/co_loa_tran_quoc_than.jpg',
    text: 'Dung hợp: Đinh Điền + Thuẫn Binh Đại Cồ Việt. Mỗi lượt 1 lần khi Triệu hồi Dung hợp: chọn 1 quái ngửa địch chuyển sang thế thủ và hồi 300 LP.',
    effects: [{
      on: 'fusionSummon', speed: 1, oncePerTurn: true,
      target: { side: 'opp', zone: 'monster', faceUp: true, count: 1 },
      do: [{ op: 'changePosition', to: 'DEF' }, { op: 'heal', side: 'self', amount: 300 }]
    }]
  },
  {
    id: 'thanh_co_loa', name: 'Thành Cổ Loa', kind: 'spell', sub: ['field'], archetype: 'co_loa',
    art: 'assets/cards/thanh_co_loa.jpg',
    text: 'Phép Môi Trường: Toàn bộ quái phe mình tăng 200 DEF. Mỗi Giai đoạn Chuẩn bị của mình: nếu có ít nhất 1 quái, hồi 200 LP.',
    effects: [
      { on: 'continuous', do: [{ op: 'modifyStat', scope: 'allSelfMonsters', def: 200 }] },
      { on: 'standby', speed: 1, mandatory: true, condition: { minSelfMonsters: 1 }, do: [{ op: 'heal', side: 'self', amount: 200 }] }
    ]
  }
]);
