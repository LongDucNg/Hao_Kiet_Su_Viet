// Hướng dẫn tương tác từng bước (6 bài thực hành chạy trực tiếp trên Duel Engine thật)

import { getCardDef } from '../data/cards.js';
import { STARTER_DECK } from '../data/decks.js';
import { createCardInstance, maskStateForPlayer } from '../engine/state.js';
import { applyAction, createInitialState, getLegalActions } from '../engine/actions.js';
import { getCardName, getLangToggleLabel, getPhaseLabel, tr } from '../i18n.js';
import { escapeHtml, renderCardDetail } from './cardview.js';

function makeBaseState(turn = 3, phase = 'M1') {
  const state = createInitialState({ seed: 707, decks: [STARTER_DECK, STARTER_DECK], startingPlayer: 0 });
  state.turn = turn; state.active = 0; state.phase = phase;
  state.players[0].hand = []; state.players[0].extra = [];
  state.players[0].monsters = [null, null, null, null, null];
  state.players[0].spells = [null, null, null, null, null];
  state.players[1].monsters = [null, null, null, null, null];
  state.players[1].spells = [null, null, null, null, null];
  state.players[1].hand = [createCardInstance('trinh_sat_bien_ai', 1, 'tut_opp_h1')];
  return state;
}

export const TUTORIAL_LESSONS = Object.freeze([
  {
    id: 'summon_phase',
    title: 'Bài 1: 6 Pha Lượt Đấu & Triệu Hồi Thường', titleEn: 'Lesson 1: 6 Turn Phases & Normal Summon',
    goal: 'Triệu hồi Thường "Nghĩa Quân Lam Sơn" ra sân, sau đó bấm chuyển sang Pha Kết thúc (EP).',
    goalEn: 'Normal Summon "Lam Sơn Rebel" to the field, then switch to the End Phase (EP).',
    hint: 'Quái cấp 1–4 không cần hiến tế. Bấm "Triệu hồi Nghĩa Quân Lam Sơn" rồi bấm "Chuyển sang EP · Kết thúc".',
    hintEn: 'Level 1–4 monsters need no tribute. Click "Normal Summon: Lam Sơn Rebel", then "Go to EP · End".',
    setup() {
      const s = makeBaseState(1, 'M1');
      s.players[0].hand = [createCardInstance('nghia_quan_lam_son', 0, 'tut_1_m1')];
      return s;
    },
    isDone: (s) => s.turn >= 2 && s.players[0].monsters.some((m) => m && m.id === 'nghia_quan_lam_son')
  },
  {
    id: 'tribute',
    title: 'Bài 2: Triệu Hồi Hiến Tế (Cấp 5–8)', titleEn: 'Lesson 2: Tribute Summon (Level 5–8)',
    goal: 'Hiến tế "Nghĩa Quân Lam Sơn" đang có trên sân để triệu hồi "Lý Thường Kiệt" (Cấp 6).',
    goalEn: 'Tribute "Lam Sơn Rebel" on your field to summon "Lý Thường Kiệt" (Level 6).',
    hint: 'Bấm "Triệu hồi Lý Thường Kiệt" → chọn "Hiến tế Nghĩa Quân Lam Sơn". Cấp 5–6 cần 1 quái, cấp 7+ cần 2 quái.',
    hintEn: 'Click "Normal Summon: Lý Thường Kiệt" → choose "Tribute: Lam Sơn Rebel". Lv.5–6 needs 1, Lv.7+ needs 2.',
    setup() {
      const s = makeBaseState(3, 'M1');
      const fodder = createCardInstance('nghia_quan_lam_son', 0, 'tut_2_fodder');
      fodder.faceUp = true; fodder.position = 'ATK'; fodder.summonTurn = 1;
      s.players[0].monsters[0] = fodder;
      s.players[0].hand = [createCardInstance('ly_thuong_kiet', 0, 'tut_2_boss')];
      return s;
    },
    isDone: (s) => s.players[0].monsters.some((m) => m && m.id === 'ly_thuong_kiet')
  },
  {
    id: 'battle_pierce',
    title: 'Bài 3: Chiến Đấu & Xuyên Phá Phòng Thủ', titleEn: 'Lesson 3: Battle & Piercing Damage',
    goal: 'Vào Pha Chiến đấu (BP) và dùng "Quang Trung" tấn công quái thủ địch để gây sát thương xuyên phá!',
    goalEn: 'Enter the Battle Phase (BP) and attack the enemy Defense monster with "Quang Trung" for piercing damage!',
    hint: 'Chuyển sang BP → bấm "Tấn công Giáo Binh Giao Chỉ". Quang Trung (CÔNG 3100) xuyên qua THỦ 1000 gây sát thương trực tiếp!',
    hintEn: 'Switch to BP → attack "Giao Chỉ Spearman". Quang Trung (3100 ATK) pierces 1000 DEF to inflict direct damage!',
    setup() {
      const s = makeBaseState(3, 'M1');
      const hero = createCardInstance('quang_trung', 0, 'tut_3_hero');
      hero.faceUp = true; hero.position = 'ATK'; hero.summonTurn = 1;
      s.players[0].monsters[0] = hero;
      const def = createCardInstance('giao_binh_giao_chi', 1, 'tut_3_def');
      def.faceUp = true; def.position = 'DEF'; def.summonTurn = 2;
      s.players[1].monsters[0] = def;
      return s;
    },
    isDone: (s) => s.players[1].lp < 8000 && !s.players[1].monsters[0]
  },
  {
    id: 'spell_chain',
    title: 'Bài 4: Phép, Bẫy & Chuỗi Phản Ứng (Chain)', titleEn: 'Lesson 4: Spells, Traps & Chain',
    goal: 'Kích hoạt Phép Tức Thời "Hành Quân Thần Tốc", chọn mục tiêu tăng 350 CÔNG rồi cho Chuỗi thực thi.',
    goalEn: 'Activate Quick-Play Spell "Lightning March", target a monster (+350 ATK), and let the Chain resolve.',
    hint: 'Bấm "Kích hoạt Hành Quân Thần Tốc" → chọn mục tiêu "Nghĩa Quân Lam Sơn" → bấm "Bỏ qua chuỗi".',
    hintEn: 'Activate "Lightning March" → target "Lam Sơn Rebel" → click "Pass Chain".',
    setup() {
      const s = makeBaseState(3, 'M1');
      const hero = createCardInstance('nghia_quan_lam_son', 0, 'tut_4_m');
      hero.faceUp = true; hero.position = 'ATK'; hero.summonTurn = 1;
      s.players[0].monsters[0] = hero;
      s.players[0].hand = [createCardInstance('hanh_quan_than_toc', 0, 'tut_4_sp')];
      return s;
    },
    isDone: (s) => s.players[0].grave.some((c) => c.id === 'hanh_quan_than_toc') && !s.pending
  },
  {
    id: 'flip_summon',
    title: 'Bài 5: Triệu Hồi Lật (Flip Summon)', titleEn: 'Lesson 5: Flip Summon',
    goal: 'Thực hiện Triệu hồi Lật cho "Thợ Rèn Đúc Kiếm" đang úp để kích hoạt hiệu ứng tìm Phép Trang Bị.',
    goalEn: 'Flip Summon your face-down "Royal Swordsmith" to trigger its effect and search an Equip Spell.',
    hint: 'Quái úp từ lượt trước có thể Triệu hồi Lật không tốn lượt Triệu hồi Thường. Sau khi lật, chọn 1 Phép Trang Bị từ bộ bài!',
    hintEn: 'A monster Set last turn can Flip Summon without using your Normal Summon. Then pick an Equip Spell from your deck!',
    setup() {
      const s = makeBaseState(3, 'M1');
      const smith = createCardInstance('tho_ren_duc_kiem', 0, 'tut_5_flip');
      smith.faceUp = false; smith.position = 'DEF'; smith.setTurn = 1;
      s.players[0].monsters[0] = smith;
      s.players[0].deck.unshift(createCardInstance('thuan_thien_kiem', 0, 'tut_5_eq'));
      return s;
    },
    isDone: (s) => s.players[0].monsters.some((m) => m && m.id === 'tho_ren_duc_kiem' && m.faceUp)
      && s.players[0].hand.some((c) => c.id === 'thuan_thien_kiem') && !s.pending
  },
  {
    id: 'fusion_summon',
    title: 'Bài 6: Triệu Hồi Dung Hợp (Extra Deck)', titleEn: 'Lesson 6: Fusion Summon (Extra Deck)',
    goal: 'Kích hoạt "Dung Hợp Hào Khí" để dung hợp "Yết Kiêu" + "Dã Tượng" gọi "Song Tướng Thủy Chiến"!',
    goalEn: 'Activate "Heroic Spirit Fusion" to fuse "Yết Kiêu" + "Dã Tượng" into "Twin Naval Generals"!',
    hint: 'Bấm "Kích hoạt Dung Hợp Hào Khí" → bấm "Bỏ qua chuỗi" → chọn "Song Tướng Thủy Chiến" → chọn đủ 2 nguyên liệu.',
    hintEn: 'Activate "Heroic Spirit Fusion" → "Pass Chain" → pick "Twin Naval Generals" → select both materials.',
    setup() {
      const s = makeBaseState(3, 'M1');
      s.players[0].hand = [
        createCardInstance('dung_hop_hao_khi', 0, 'tut_6_poly'),
        createCardInstance('yet_kieu', 0, 'tut_6_mat1'),
        createCardInstance('da_tuong', 0, 'tut_6_mat2')
      ];
      s.players[0].extra = [createCardInstance('song_tuong_thuy_chien', 0, 'tut_6_fus')];
      return s;
    },
    isDone: (s) => s.players[0].monsters.some((m) => m && m.id === 'song_tuong_thuy_chien') && !s.pending
  }
]);

export function createTutorialSession(lessonIndex = 0) {
  const idx = Math.max(0, Math.min(TUTORIAL_LESSONS.length - 1, lessonIndex));
  const lesson = TUTORIAL_LESSONS[idx];
  const state = lesson.setup();
  return {
    lessonIndex: idx, lesson, state, completed: false, showHint: false,
    selectedCardId: state.players[0].hand[0]?.id || state.players[0].monsters[0]?.id || null,
    lastNote: tr('Thực hiện nước đi hợp lệ bên dưới để hoàn thành bài thực hành.', 'Perform a legal action below to complete this lesson.')
  };
}

export function stepTutorialSession(session, action) {
  let state = applyAction(session.state, action).state;
  let guard = 0;
  while (state.pending && state.pending.player === 1 && guard < 6) {
    guard += 1;
    const oppActs = getLegalActions(state, 1);
    const pass = oppActs.find((a) => a.type === 'PASS_CHAIN' || a.type === 'SKIP_PENDING') || oppActs[0];
    if (!pass) break;
    state = applyAction(state, pass).state;
  }
  const done = Boolean(session.lesson.isDone(state));
  return {
    ...session, state, completed: session.completed || done,
    lastNote: done ? tr('Xuất sắc! Bạn đã nắm vững kỹ năng này!', 'Excellent! You mastered this skill!') : tr('Tiếp tục bước kế tiếp theo hướng dẫn.', 'Continue to the next step following the goal.')
  };
}

function formatTutorialActionLabel(action, state) {
  const nm = (uid) => {
    for (const p of state.players) {
      for (const z of [p.hand, p.monsters, p.spells, p.extra, p.grave, p.deck]) {
        const hit = (z || []).find((c) => c && c.uid === uid);
        if (hit) return getCardName(getCardDef(hit.id) || hit.id);
      }
    }
    return uid;
  };
  switch (action.type) {
    case 'NORMAL_SUMMON': return `${tr('Triệu hồi Thường', 'Normal Summon')}: ${nm(action.cardUid)}`;
    case 'NORMAL_SET': return `${tr('Úp phòng thủ', 'Set Monster')}: ${nm(action.cardUid)}`;
    case 'FLIP_SUMMON': return `${tr('Triệu hồi Lật', 'Flip Summon')}: ${nm(action.cardUid)}`;
    case 'SET_SPELL_TRAP': return `${tr('Úp Phép/Bẫy', 'Set Spell/Trap')}: ${nm(action.cardUid)}`;
    case 'CHANGE_POSITION': return `${tr('Đổi thế chiến đấu', 'Change Position')}: ${nm(action.cardUid)}`;
    case 'ACTIVATE_EFFECT': return `${tr('Kích hoạt', 'Activate')}: ${nm(action.cardUid)}`;
    case 'SELECT_TRIBUTE': return `${tr('Hiến tế', 'Tribute')}: ${nm(action.targetUid)}`;
    case 'SELECT_RITUAL_TRIBUTE': return `${tr('Hiến tế Nghi lễ', 'Ritual Tribute')}: ${nm(action.targetUid)}`;
    case 'SELECT_FUSION_MONSTER': return `${tr('Chọn quái Dung hợp', 'Choose Fusion')}: ${nm(action.fusionUid ?? action.cardUid)}`;
    case 'SELECT_FUSION_MATERIAL': return `${tr('Chọn nguyên liệu', 'Choose Material')}: ${nm(action.materialUid ?? action.targetUid)}`;
    case 'SELECT_SEARCH': return `${tr('Tìm vào tay', 'Add to Hand')}: ${nm(action.cardUid)}`;
    case 'SELECT_TARGET': return `${tr('Chọn mục tiêu', 'Select Target')}: ${nm(action.targetUid)}`;
    case 'SELECT_DISCARD':
    case 'SELECT_COST_DISCARD':
    case 'SELECT_EFFECT_DISCARD': return `${tr('Bỏ lá bài', 'Discard')}: ${nm(action.cardUid)}`;
    case 'SELECT_HAND_SUMMON': return `${tr('Triệu hồi Đặc biệt', 'Special Summon')}: ${nm(action.cardUid)}`;
    case 'DECLARE_ATTACK': return `${tr('Tấn công', 'Attack')} ${action.targetUid ? nm(action.targetUid) : tr('trực tiếp', 'Directly')} ${tr('bằng', 'with')} ${nm(action.attackerUid)}`;
    case 'ACCEPT_TRIGGER': return `${tr('Kích hoạt hiệu ứng', 'Activate Trigger')}: ${nm(action.cardUid)}`;
    case 'DECLINE_TRIGGER': return tr('Từ chối kích hoạt', 'Decline Trigger');
    case 'PASS_CHAIN': return tr('Bỏ qua chuỗi (Cho chuỗi chạy)', 'Pass Chain (Resolve)');
    case 'SKIP_PENDING': return tr('Bỏ qua', 'Skip');
    case 'CANCEL_PENDING': return tr('Hủy thao tác', 'Cancel');
    case 'END_TURN': return tr('Kết thúc lượt', 'End Turn');
    case 'CHANGE_PHASE': return `${tr('Chuyển sang', 'Go to')} ${action.phase} · ${getPhaseLabel(action.phase)}`;
    default: return tr('Thực hiện nước đi', 'Perform Action');
  }
}

export function renderTutorialScreen(container, session, handlers) {
  if (!container || !session) return;
  const { lessonIndex, lesson, state, completed, showHint } = session;
  const view = maskStateForPlayer(state, 0);
  const legal = completed ? [] : getLegalActions(state, 0).filter((a) => a.type !== 'SURRENDER');
  const note = completed ? tr('Xuất sắc! Bạn đã nắm vững kỹ năng này!', 'Excellent! You mastered this skill!') : tr('Thực hiện nước đi hợp lệ bên dưới để hoàn thành bài thực hành.', 'Perform a legal action below to complete this lesson.');

  const stepsNav = TUTORIAL_LESSONS.map((_, i) =>
    `<button type="button" class="btn ${i === lessonIndex ? 'btn-gold' : 'btn-bronze'} deck-mini-btn" data-tut-go="${i}">${tr('Bài', 'Lesson')} ${i + 1}</button>`
  ).join('');
  const chip = (c, tag = '') => !c ? '' : `<button type="button" class="btn btn-bronze deck-mini-btn" data-tut-inspect="${escapeHtml(c.id)}">${escapeHtml(getCardName(getCardDef(c.id) || c.id))}${tag ? ` (${tag})` : ''}</button>`;
  const emptyTxt = `<span class="muted small">${tr('Trống', 'Empty')}</span>`;
  const selfMons = view.players[0].monsters.filter(Boolean).map((m) => chip(m, m.faceUp ? m.position : tr('Úp', 'Set'))).join('') || emptyTxt;
  const oppMons = view.players[1].monsters.filter(Boolean).map((m) => chip(m, m.faceUp ? m.position : tr('Úp', 'Set'))).join('') || emptyTxt;
  const handChips = view.players[0].hand.map((c) => chip(c)).join('') || emptyTxt;

  const actionBtns = completed
    ? (lessonIndex < TUTORIAL_LESSONS.length - 1
      ? `<button type="button" class="btn btn-gold" data-tut="next">${tr('Sang bài kế tiếp →', 'Next Lesson →')}</button>`
      : `<button type="button" class="btn btn-gold" data-tut="finish">${tr('Hoàn thành khóa huấn luyện!', 'Finish Tutorial!')}</button>`)
    : legal.map((act, idx) => `<button type="button" class="btn ${idx === 0 ? 'btn-gold' : 'btn-bronze'}" data-tut-act="${idx}">${escapeHtml(formatTutorialActionLabel(act, state))}</button>`).join('');

  container.innerHTML = `
    <div class="screen-shell">
      <header class="deck-toolbar imperial-panel">
        <div class="deck-brand-head">
          <button type="button" class="hub-brand-btn" data-tut="back" title="${tr('Về trang chủ', 'Return to Home')}"><span class="hub-title screen-brand-title">${tr('Hào Kiệt Sử Việt', 'Vietnamese Historical Heroes')}</span></button>
          <div><h2>${tr('Hướng Dẫn Thực Hành', 'Interactive Tutorial')} (${lessonIndex + 1}/${TUTORIAL_LESSONS.length})</h2>
          <p class="muted small">${tr('Chạy trực tiếp trên Duel Engine chuẩn luật Hoàng Triều', 'Running live on the Imperial Duel Engine')}</p></div>
        </div>
        <div class="deck-toolbar-group">${stepsNav}<button type="button" class="btn btn-bronze" data-tut="back">${tr('Về Menu', 'Main Menu')}</button><button type="button" class="btn btn-gold lang-toggle-btn" data-tut="lang">${getLangToggleLabel()}</button></div>
      </header>
      <div class="tut-layout">
        <aside class="detail-column"><div id="tut-card-detail" class="scroll-viewer"></div></aside>
        <section class="deck-panel imperial-panel">
          <div class="match-result-banner ${completed ? 'win' : 'draw'}">
            <strong>${escapeHtml(tr(lesson.title, lesson.titleEn))}</strong> — ${escapeHtml(tr(lesson.goal, lesson.goalEn))}
          </div>
          <p class="muted small">${escapeHtml(note)}${showHint ? `<br><strong style="color:var(--gold-bright)">${tr('Gợi ý:', 'Hint:')}</strong> ${escapeHtml(tr(lesson.hint, lesson.hintEn))}` : ''}</p>
          <div class="tut-board-summary">
            <div><strong>${tr('Pha:', 'Phase:')}</strong> ${escapeHtml(state.phase)} · ${escapeHtml(getPhaseLabel(state.phase))} · <strong>${tr('LP Đối thủ:', 'Opponent LP:')}</strong> ${view.players[1].lp}</div>
            <div><strong>${tr('Sân đối thủ:', 'Opponent Field:')}</strong> ${oppMons}</div>
            <div><strong>${tr('Sân của bạn:', 'Your Field:')}</strong> ${selfMons}</div>
            <div><strong>${tr('Trên tay bạn:', 'Your Hand:')}</strong> ${handChips}</div>
          </div>
          <div class="match-actions">${actionBtns}
            <button type="button" class="btn btn-bronze" data-tut="hint">${showHint ? tr('Ẩn gợi ý', 'Hide Hint') : tr('Xem gợi ý', 'Show Hint')}</button>
            <button type="button" class="btn btn-bronze" data-tut="reset">${tr('Làm lại bài này', 'Reset Lesson')}</button>
          </div>
        </section>
      </div>
    </div>`;

  renderCardDetail(container.querySelector('#tut-card-detail'), getCardDef(session.selectedCardId), {});
  container.querySelectorAll('[data-tut="back"]').forEach((b) => b.addEventListener('click', () => handlers.onBack?.()));
  container.querySelector('[data-tut="lang"]')?.addEventListener('click', () => handlers.onToggleLang?.());
  container.querySelector('[data-tut="hint"]')?.addEventListener('click', () => handlers.onToggleHint?.());
  container.querySelector('[data-tut="reset"]')?.addEventListener('click', () => handlers.onSelectLesson?.(lessonIndex));
  container.querySelector('[data-tut="next"]')?.addEventListener('click', () => handlers.onSelectLesson?.(lessonIndex + 1));
  container.querySelector('[data-tut="finish"]')?.addEventListener('click', () => handlers.onFinishAll?.());
  container.querySelectorAll('[data-tut-go]').forEach((b) => b.addEventListener('click', () => handlers.onSelectLesson?.(Number(b.dataset.tutGo))));
  container.querySelectorAll('[data-tut-inspect]').forEach((b) => b.addEventListener('click', () => handlers.onInspect?.(b.dataset.tutInspect)));
  container.querySelectorAll('[data-tut-act]').forEach((b) => b.addEventListener('click', () => handlers.onAction?.(legal[Number(b.dataset.tutAct)])));
}
