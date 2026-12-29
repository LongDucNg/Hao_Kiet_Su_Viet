// Lời thoại đặc trưng phong cách cổ điển cho 4 nhân vật đối thủ (song ngữ Việt / Anh)

import { getLang } from '../i18n.js';

export const OPPONENT_LINES = Object.freeze({
  co_loa_guardian: {
    intro: 'Thành Cổ Loa muôn năm vững chãi! Hãy xem ngươi phá nổi trận địa của ta không.',
    draw: 'Rút bài! Trận tuyến phòng thủ càng thêm kiên cố.',
    summonBoss: 'Hào kiệt đất Việt xuất trận! Hãy chiêm ngưỡng uy danh!',
    attack: 'Tất cả cung thủ khai hỏa! Tiến công!',
    trap: 'Ngươi đã sa vào cơ quan phòng thành của ta rồi!',
    takeDamage: 'Hừ... Một đòn không tệ, nhưng thành vẫn chưa vỡ!',
    lowLp: 'Nguy rồi... Nhưng quân Cổ Loa tuyệt không lùi bước!',
    win: 'Phòng thủ vững vàng ắt thắng! Hẹn ngày tái đấu.',
    lose: 'Thật đáng khâm phục! Ngươi đã xuyên thủng phòng tuyến Cổ Loa.'
  },
  bach_dang_admiral: {
    intro: 'Sóng nước Bạch Đằng đang dâng cao. Ngươi đã chuẩn bị đối mặt thủy quân chưa?',
    draw: 'Thủy triều đã lên — nước cờ quyết định nằm trong tay ta!',
    summonBoss: 'Sóng gió nổi lên! Song tướng thủy chiến và danh tướng nhà Trần hiện diện!',
    attack: 'Lợi dụng con nước mà đánh thẳng vào trung quân!',
    trap: 'Cọc ngầm Bạch Đằng đã đợi sẵn từ lâu! Kích hoạt!',
    takeDamage: 'Chút sóng gió này không làm nghiêng chiến thuyền của ta được!',
    lowLp: 'Thủy triều đang rút... Ta phải lật ngược thế cờ ngay bây giờ!',
    win: 'Lại một lần nữa sóng Bạch Đằng nhấn chìm đối thủ!',
    lose: 'Kỳ phùng địch thủ! Chiến thuật của ngươi vượt xa dự tính của ta.'
  },
  tay_son_marshal: {
    intro: 'Đánh cho để dài tóc, đánh cho để đen răng! Hãy dốc toàn lực ra đây!',
    draw: 'Mỗi lá bài là một đạo quân thần tốc!',
    summonBoss: 'Đất trời rung chuyển! Đại quân thần tốc và Thánh Gióng hiển linh!',
    attack: 'Xung phong! Quét sạch mọi chướng ngại phía trước!',
    trap: 'Ta đã đoán trước nước đi đó của ngươi! Phản công!',
    takeDamage: 'Khá lắm! Đòn đánh đó làm máu chiến binh sôi sục hơn đấy!',
    lowLp: 'Đừng vội mừng! Chỉ cần một lượt phản kích là cục diện đảo ngược!',
    win: 'Khí thế thần tốc không gì cản nổi! Chiến thắng thuộc về Đại Việt!',
    lose: 'Tuyệt vời! Tài cầm quân của ngươi xứng danh hào kiệt thiên hạ!'
  },
  dai_viet_challenge: {
    intro: 'Long mạch Đại Việt hội tụ! Không ưu ái chỉ số — chỉ có binh pháp thuần túy định thắng bại!',
    draw: 'Mọi tài nguyên đều đã được tính toán. Lượt ta!',
    summonBoss: 'Hào Khí Đông A giáng lâm! Toàn quân khép chặt vòng vây!',
    attack: 'Sai lầm nhỏ nhất cũng phải trả giá. Công kích toàn lực!',
    trap: 'Thiên Mệnh đã định — nước bài then chốt của ngươi bị phong tỏa!',
    takeDamage: 'Một nước đánh sắc sảo! Để xem ngươi giữ nổi nhịp trận bao lâu.',
    lowLp: 'Thế trận càng hiểm, binh pháp càng sáng. Chưa ngã ngũ đâu!',
    win: 'Binh pháp tối thượng lấy trí thắng lực! Hãy rèn bộ bài rồi tái đấu.',
    lose: 'Xuất sắc! Ngươi đã vượt qua cửa ải Thử thách bằng bản lĩnh thực sự!'
  }
});

export const OPPONENT_LINES_EN = Object.freeze({
  co_loa_guardian: {
    intro: 'Cổ Loa Fortress stands eternal! Show me if you can breach my formation.',
    draw: 'Draw! My defensive line grows even stronger.',
    summonBoss: 'A great Vietnamese champion enters the field! Behold our might!',
    attack: 'Crossbowmen, loose your bolts! Advance!',
    trap: 'You walked straight into my citadel trap!',
    takeDamage: 'Hmph... A sharp blow, yet these walls still stand!',
    lowLp: 'Perilous... Yet the garrison of Cổ Loa never retreats!',
    win: 'A steadfast defense always prevails! Until our next duel.',
    lose: 'Impressive! You truly pierced the walls of Cổ Loa.'
  },
  bach_dang_admiral: {
    intro: 'The tides of Bạch Đằng are rising. Are you ready to face the river fleet?',
    draw: 'The tide turns — the decisive move is in my hand!',
    summonBoss: 'Let the waters roar! The Twin Naval Generals and Trần legends arrive!',
    attack: 'Ride the current and strike straight into their center!',
    trap: 'The hidden stakes of Bạch Đằng were waiting for this! Activate!',
    takeDamage: 'A mere ripple cannot rock my flagship!',
    lowLp: 'The tide is ebbing... I must turn the tables right now!',
    win: 'Once again, the waves of Bạch Đằng claim victory!',
    lose: 'A worthy rival! Your strategy surpassed my calculations.'
  },
  tay_son_marshal: {
    intro: 'Fight with all your spirit! Bring every ounce of your strength to this arena!',
    draw: 'Every card drawn is a lightning division on the march!',
    summonBoss: 'Heaven and earth tremble! The Lightning Host and Saint Gióng descend!',
    attack: 'Charge! Sweep away every obstacle in our path!',
    trap: 'I predicted that exact play! Counterattack!',
    takeDamage: 'Well struck! That blow only fuels a warrior’s fire!',
    lowLp: 'Do not celebrate yet! One counter-turn is all I need!',
    win: 'Unstoppable lightning momentum! Victory belongs to Đại Việt!',
    lose: 'Magnificent! Your command truly earns the title of Imperial Hero!'
  },
  dai_viet_challenge: {
    intro: 'The Imperial Dragon Vein awakens! Zero stat cheats — pure tactical strategy decides the victor!',
    draw: 'Every resource is accounted for. My turn!',
    summonBoss: 'Đông A Heroic Spirit descends! Seal every escape route!',
    attack: 'Every misplay comes with a price. Strike with full precision!',
    trap: 'Imperial Decree — your key play ends right here!',
    takeDamage: 'A sharp line of play! Let us see if you can hold the tempo.',
    lowLp: 'The narrower the margin, the sharper the tactics. Far from over!',
    win: 'Strategy triumphs over haste! Refine your deck and challenge me again.',
    lose: 'Extraordinary! You conquered the Challenge tier through true mastery!'
  }
});

export function getOpponentLine(opponentId, key, lang = null) {
  const activeLang = lang || getLang();
  const map = activeLang === 'en' ? OPPONENT_LINES_EN : OPPONENT_LINES;
  const bank = map[opponentId] || map.co_loa_guardian;
  return bank[key] || bank.intro;
}
