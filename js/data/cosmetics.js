// Danh mục Sân Đấu (10 sân) & Lưng Bài (10 mẫu) cho Cửa Hàng Hoàng Triều — Hào Kiệt Sử Việt

export const DEFAULT_ARENA_ID = 'crimson';
export const DEFAULT_SLEEVE_ID = 'trong_dong';

export const ARENA_ITEMS = Object.freeze([
  { id: 'crimson', vi: 'Gấm Đỏ Đông Sơn', en: 'Đông Sơn Crimson', descVi: 'Thảm gấm đỏ son viền vàng kim cổ điển Hoàng Triều.', descEn: 'Classic imperial vermilion brocade with gold trim.', sw: 'linear-gradient(135deg,#7a1414,#2d0507)' },
  { id: 'bach_dang', vi: 'Bạch Đằng Giang', en: 'Bạch Đằng River', descVi: 'Sắc xanh ngọc sóng nước Bạch Đằng viền đồng cổ.', descEn: 'Deep jade naval waters framed in antique bronze.', sw: 'linear-gradient(135deg,#124a46,#071c1e)' },
  { id: 'thang_long', vi: 'Hoàng Thành Thăng Long', en: 'Thăng Long Citadel', descVi: 'Đá hắc diện cung đình ánh vàng rồng chầu.', descEn: 'Royal obsidian palace stone gilded in imperial gold.', sw: 'linear-gradient(135deg,#3a2c14,#140f08)' },
  { id: 'lam_son', vi: 'Lửa Trại Lam Sơn', en: 'Lam Sơn War Forge', descVi: 'Ánh lửa rừng núi Lam Sơn rực cháy khí thế khởi nghĩa.', descEn: 'Blazing crimson-amber war embers of Lam Sơn.', sw: 'linear-gradient(135deg,#7c240c,#260805)' },
  { id: 'ha_long', vi: 'Vịnh Hạ Long', en: 'Hạ Long Bay', descVi: 'Hoàng hôn kỳ quan vịnh biển đá vôi và thuyền buồm đỏ rực.', descEn: 'Sunset limestone karst waters with crimson junk sails.', sw: 'linear-gradient(135deg,#783424,#131b26)', img: './assets/arenas/arena_ha_long.jpg', border: '#e5a65e' },
  { id: 'tay_bac', vi: 'Ruộng Bậc Thang Tây Bắc', en: 'Northwest Terraces', descVi: 'Mùa vàng lúa chín uốn lượn giữa sương sớm và bình minh đại ngàn.', descEn: 'Golden terraced rice fields beneath misty highland dawn.', sw: 'linear-gradient(135deg,#84601c,#1e2412)', img: './assets/arenas/arena_tay_bac.jpg', border: '#f2cf66' },
  { id: 'trang_an', vi: 'Non Nước Tràng An', en: 'Tràng An Waters', descVi: 'Sơn thủy hữu tình Ninh Bình, hang động đá vôi và đầm sen hồng.', descEn: 'Emerald karst rivers, limestone caves, and pink lotus blooms.', sw: 'linear-gradient(135deg,#1f5c44,#0c1e1c)', img: './assets/arenas/arena_trang_an.jpg', border: '#6fd49e' },
  { id: 'kinh_thanh_hue', vi: 'Kinh Thành Huế', en: 'Huế Imperial Citadel', descVi: 'Ngọ Môn hoàng hôn tím mộng mơ bên dòng sông Hương và đầm sen.', descEn: 'Twilight purple skies over Ngọ Môn Gate and Perfume River.', sw: 'linear-gradient(135deg,#5a2c6b,#1b0d24)', img: './assets/arenas/arena_kinh_thanh_hue.jpg', border: '#d39cf2' },
  { id: 'hoi_an', vi: 'Đêm Hội An', en: 'Hội An Lantern Night', descVi: 'Chùa Cầu đêm trăng rằm lung linh đèn lồng và hoa đăng sông Hoài.', descEn: 'Moonlit Japanese Bridge glowing with lanterns along Hoài River.', sw: 'linear-gradient(135deg,#7c3a14,#1a0c0a)', img: './assets/arenas/arena_hoi_an.jpg', border: '#ffbe5c' },
  { id: 'son_doong', vi: 'Hang Sơn Đoòng', en: 'Sơn Đoòng Cavern', descVi: 'Kỳ quan thạch nhũ ánh kim, giếng trời rừng nguyên sinh và sông ngầm ngọc bích.', descEn: 'Colossal sunlit jungle cavern with gilded stalagmites and jade waters.', sw: 'linear-gradient(135deg,#15524e,#0b1c1f)', img: './assets/arenas/arena_son_doong.jpg', border: '#5ce0cb' }
]);

export const SLEEVE_ITEMS = Object.freeze([
  { id: 'trong_dong', vi: 'Trống Đồng Đông Sơn', en: 'Đông Sơn Bronze Drum', descVi: 'Họa tiết mặt Trống Đồng Ngọc Lũ ánh vàng 24K trên nền đỏ son.', descEn: '24K gold Đông Sơn Sun Drum over crimson lacquer.' },
  { id: 'long_phung', vi: 'Long Phụng Hoàng Triều', en: 'Imperial Dragon & Phoenix', descVi: 'Gấm thêu Song Long – Phụng Hoàng & Hạc Tiên cung đình.', descEn: 'Royal crimson silk embroidered with Dragon, Phoenix & Cranes.', img: './assets/card_back_imperial.jpg', border: '#f5d887' },
  { id: 'ngoc_bich', vi: 'Ngọc Bích Thủy Quân', en: 'Jade Naval Crest', descVi: 'Lụa ngọc bích thủy sư Bạch Đằng khắc Trống Đồng ánh ngọc.', descEn: 'Emerald naval silk embossed with the Đông Sơn Drum.' },
  { id: 'tu_kim', vi: 'Tử Kim Hoàng Gia', en: 'Royal Amethyst Gold', descVi: 'Sắc tím hoàng gia quý phái kết hợp Trống Đồng ánh kim.', descEn: 'Regal amethyst silk crowned with gilded bronze drum.' },
  { id: 'lac_long_quan', vi: 'Lạc Long Quân', en: 'Lạc Long Quân', descVi: 'Quốc Tổ Lạc Long Quân cùng Rồng Biển Đông trong vòng chim Lạc ánh vàng.', descEn: 'Dragon Lord Lạc Long Quân framed by golden Lạc birds over deep ocean blue.', img: './assets/sleeves/sleeve_lac_long_quan.jpg', border: '#f5d887' },
  { id: 'au_co', vi: 'Âu Cơ · Bọc Trăm Trứng', en: 'Âu Cơ · Mother of the Nation', descVi: 'Quốc Mẫu Âu Cơ nâng Bọc Trăm Trứng giữa hào quang chim Lạc sen hồng.', descEn: 'Fairy Mother Âu Cơ cradling the Hundred Eggs in imperial lotus rose.', img: './assets/sleeves/sleeve_au_co.jpg', border: '#f7c986' },
  { id: 'thanh_giong', vi: 'Thánh Gióng · Ngựa Sắt', en: 'Saint Gióng · Iron Steed', descVi: 'Phù Đổng Thiên Vương vung tre ngà cưỡi Ngựa Sắt phun lửa trên nền đỏ son.', descEn: 'Phù Đổng Thiên Vương charging on the fire-breathing Iron Steed.', img: './assets/sleeves/sleeve_thanh_giong.jpg', border: '#ffcf6e' },
  { id: 'thuy_tinh', vi: 'Thủy Tinh · Sóng Thần', en: 'Thủy Tinh · Storm Tide', descVi: 'Thủy Tinh cầm đinh ba gọi bão tố sấm sét dâng sóng biển đại dương.', descEn: 'Lord of the Waters summoning storm lightning and surging tides.', img: './assets/sleeves/sleeve_thuy_tinh.jpg', border: '#92d5ff' },
  { id: 'son_tinh', vi: 'Sơn Tinh · Tản Viên', en: 'Sơn Tinh · Mount Tản', descVi: 'Tản Viên Sơn Thánh dời núi nâng đồi giữa mây ngàn đại ngàn xanh thẳm.', descEn: 'Mount Tản Deity raising towering peaks amidst emerald highland clouds.', img: './assets/sleeves/sleeve_son_tinh.jpg', border: '#b6e88e' },
  { id: 'an_duong_vuong', vi: 'An Dương Vương · Nỏ Thần', en: 'An Dương Vương · Magic Crossbow', descVi: 'An Dương Vương, Thần Kim Quy và Nỏ Thần Linh Quang trước Cổ Loa thành.', descEn: 'King An Dương Vương with the Golden Turtle and Divine Crossbow.', img: './assets/sleeves/sleeve_an_duong_vuong.jpg', border: '#8ee6b0' }
]);

const ARENA_MAP = Object.fromEntries(ARENA_ITEMS.map((item) => [item.id, item]));
const SLEEVE_MAP = Object.fromEntries(SLEEVE_ITEMS.map((item) => [item.id, item]));

export const ARENA_IDS = Object.freeze(ARENA_ITEMS.map((item) => item.id));
export const SLEEVE_IDS = Object.freeze(SLEEVE_ITEMS.map((item) => item.id));

export const isValidArenaId = (id) => Boolean(id && Object.prototype.hasOwnProperty.call(ARENA_MAP, id));
export const isValidSleeveId = (id) => Boolean(id && Object.prototype.hasOwnProperty.call(SLEEVE_MAP, id));
export const getArenaById = (id) => (isValidArenaId(id) ? ARENA_MAP[id] : ARENA_MAP[DEFAULT_ARENA_ID]);
export const getSleeveById = (id) => (isValidSleeveId(id) ? SLEEVE_MAP[id] : null);
