// Dữ liệu 4 nhân vật đối thủ máy (song ngữ VI/EN: easy | medium | hard | challenge — không gắn cứng deck/archetype)

export const DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard', 'challenge']);

export function normalizeDifficulty(difficulty) {
  const key = String(difficulty || '').toLowerCase().trim();
  if (key === 'normal' || key === 'medium') return 'medium';
  if (key === 'easy' || key === 'hard' || key === 'challenge') return key;
  return 'medium';
}

export const OPPONENTS = Object.freeze([
  {
    id: 'co_loa_guardian',
    name: 'Tướng Quân Cổ Loa',
    nameEn: 'Cổ Loa Guardian',
    title: 'Thủ Thành Cổ Loa · Dễ',
    titleEn: 'Citadel Warden · Easy',
    difficulty: 'easy',
    difficultyLabel: 'Dễ',
    difficultyLabelEn: 'Easy',
    emblem: 'THÀNH',
    emblemEn: 'FORT',
    accent: '#2a6e5b',
    bio: 'Mỗi trận mang một bộ bài cơ bản ngẫu nhiên, lối đánh đơn giản, phù hợp rèn luyện.',
    bioEn: 'Brings a randomized beginner deck each match with straightforward tactics, ideal for practice.'
  },
  {
    id: 'bach_dang_admiral',
    name: 'Thủy Sư Bạch Đằng',
    nameEn: 'Bạch Đằng Admiral',
    title: 'Đô Đốc Giang Hải · Thường',
    titleEn: 'River Fleet Admiral · Medium',
    difficulty: 'medium',
    difficultyLabel: 'Thường',
    difficultyLabelEn: 'Medium',
    emblem: 'SÓNG',
    emblemEn: 'TIDE',
    accent: '#2b5d7a',
    bio: 'Đổi chiến thuật mỗi trận với các bộ bài nhịp trung, dùng hiệu ứng đúng lúc, đúng điều kiện.',
    bioEn: 'Shifts strategy every match with balanced mid-tempo decks, activating effects on timing and condition.'
  },
  {
    id: 'tay_son_marshal',
    name: 'Thống Soái Tây Sơn',
    nameEn: 'Tây Sơn Marshal',
    title: 'Đại Quân Thần Tốc · Khó',
    titleEn: 'Lightning Commander · Hard',
    difficulty: 'hard',
    difficultyLabel: 'Khó',
    difficultyLabelEn: 'Hard',
    emblem: 'HỎA',
    emblemEn: 'FIRE',
    accent: '#b82920',
    bio: 'Cầm những bộ bài combo mạnh, biết giữ bẫy phản công, nhớ bài đã lộ và tính đòn kết liễu.',
    bioEn: 'Wields high-synergy combo decks, holds counter traps for key threats, tracks revealed cards, and calculates lethal.'
  },
  {
    id: 'dai_viet_challenge',
    name: 'Quốc Công Đại Việt',
    nameEn: 'Grand Marshal of Đại Việt',
    title: 'Long Mạch Hoàng Triều · Thử thách',
    titleEn: 'Imperial Dragon Vein · Challenge',
    difficulty: 'challenge',
    difficultyLabel: 'Thử thách',
    difficultyLabelEn: 'Challenge',
    emblem: 'LONG',
    emblemEn: 'DRAGON',
    accent: '#6a1b9a',
    bio: 'Tinh thông cả 18 bộ chủ đề, đổi Side Deck thích ứng và bảo vệ điều kiện thắng chặt chẽ.',
    bioEn: 'Masters all 18 archetypes, adapts with Side Deck swaps between games, and fiercely protects win conditions.'
  }
]);

export const OPPONENTS_BY_ID = Object.freeze(
  Object.fromEntries(OPPONENTS.map((o) => [o.id, o]))
);

export function getOpponentById(id) {
  return OPPONENTS_BY_ID[id] || OPPONENTS[0];
}

export function getOpponentsByDifficulty(difficulty = 'all') {
  if (!difficulty || difficulty === 'all') return OPPONENTS;
  const norm = normalizeDifficulty(difficulty);
  return OPPONENTS.filter((o) => normalizeDifficulty(o.difficulty) === norm);
}
