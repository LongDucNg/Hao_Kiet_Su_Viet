// Trình chạy kiểm thử chung cho cả trình duyệt (test.html) và dòng lệnh (Node.js)

import { registerStage1Tests } from './stage1.test.js';
import { registerStage2Tests } from './stage2.test.js';
import { registerStage3Tests } from './stage3.test.js';
import { registerStage3ExtraTests } from './stage3b.test.js';
import { registerStage4Tests } from './stage4.test.js';
import { registerStage4ExtraTests } from './stage4b.test.js';
import { registerStage5Tests } from './stage5.test.js';
import { registerStage6Tests } from './stage6.test.js';
import { registerStage7Tests } from './stage7.test.js';
import { registerStage8Tests } from './stage8.test.js';
import { registerStage9Tests } from './stage9.test.js';
import { registerI18nTests } from './stage10_i18n.test.js';
import { registerRefactorStage1Tests } from './refactor_stage1.test.js';
import { registerRefactorStage2Tests } from './refactor_stage2.test.js';
import { registerRefactorStage3And4Tests } from './refactor_stage3_4.test.js';
import { registerRefactorStage5Tests } from './refactor_stage5.test.js';
import { registerAuthTests } from './auth.test.js';
import { registerExpansion116Tests } from './expansion_116.test.js';
import { registerBattleCityDivineTests } from './battle_city_divine.test.js';
import { registerBattleCityMechanicsTests } from './battle_city_mechanics.test.js';
import { registerBattleCityDeckTests } from './battle_city_decks.test.js';
import { registerBatchATests } from './batch_a.test.js';
import { registerBatchBTests } from './batch_b.test.js';
import { registerBatchCTests } from './batch_c.test.js';
import { registerBatchDTests } from './batch_d.test.js';
import { registerBatchETests } from './batch_e.test.js';
import { registerBatchFTests } from './batch_f.test.js';
import { registerTagP2P3Tests } from './tag_p2_p3.test.js';
import { registerStageACardsTests } from './stage_a_cards.test.js';
import { registerStageAAll185Tests } from './stage_a_all185.test.js';
import { registerStageAMatrix185Tests } from './stage_a_matrix_185.test.js';
import { registerStageBAiTests } from './stage_b_ai.test.js';
import { registerCosmeticsTests } from './cosmetics.test.js';
import { registerDiceSystemTests } from './dice_system.test.js';
import { registerBalanceAbc208Tests } from './balance_abc_208.test.js';
import { registerExpansionE1Tests } from './expansion_e_208.test.js';
import { registerExpansionE2Tests } from './expansion_e2_208.test.js';
import { registerUxEquipPopupTests } from './ux_equip_popup.test.js';
import { registerTagSurrenderVoteTests } from './tag_surrender_vote.test.js';
import { registerClockDiceScapegoatTests } from './clock_dice_scapegoat.test.js';
import { registerActionPickerTests } from './action_picker.test.js';
import { registerAiCompetitiveTests } from './ai_competitive.test.js';
import { registerHacLong20Tests } from './hac_long_20.test.js';
import { registerHacLong20BTests } from './hac_long_20b.test.js';

const tests = [];

function test(name, fn) {
  tests.push({ name, fn });
}

const assert = {
  ok(cond, msg = 'Điều kiện mong đợi là đúng') {
    if (!cond) throw new Error(msg);
  },
  equal(actual, expected, msg = '') {
    if (actual !== expected) {
      throw new Error(`${msg ? msg + ': ' : ''}nhận ${JSON.stringify(actual)}, mong đợi ${JSON.stringify(expected)}`);
    }
  },
  deepEqual(actual, expected, msg = '') {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a !== b) {
      throw new Error(`${msg ? msg + ': ' : ''}khác nhau.\nThực tế: ${a}\nMong đợi: ${b}`);
    }
  }
};

registerStage1Tests(test, assert);
registerStage2Tests(test, assert);
registerStage3Tests(test, assert);
registerStage3ExtraTests(test, assert);
registerStage4Tests(test, assert);
registerStage4ExtraTests(test, assert);
registerStage5Tests(test, assert);
registerStage6Tests(test, assert);
registerStage7Tests(test, assert);
registerStage8Tests(test, assert);
registerStage9Tests(test, assert);
registerI18nTests(test, assert);
registerRefactorStage1Tests(test, assert);
registerRefactorStage2Tests(test, assert);
registerRefactorStage3And4Tests(test, assert);
registerRefactorStage5Tests(test, assert);
registerAuthTests(test, assert);
registerExpansion116Tests(test, assert);
registerBattleCityDivineTests(test, assert);
registerBattleCityMechanicsTests(test, assert);
registerBattleCityDeckTests(test, assert);
registerBatchATests(test, assert);
registerBatchBTests(test, assert);
registerBatchCTests(test, assert);
registerBatchDTests(test, assert);
registerBatchETests(test, assert);
registerBatchFTests(test, assert);
registerTagP2P3Tests(test, assert);
registerStageACardsTests(test, assert);
registerStageAAll185Tests(test, assert);
registerStageAMatrix185Tests(test, assert);
registerStageBAiTests(test, assert);
registerCosmeticsTests(test, assert);
registerDiceSystemTests(test, assert);
registerBalanceAbc208Tests(test, assert);
registerExpansionE1Tests(test, assert);
registerExpansionE2Tests(test, assert);
registerUxEquipPopupTests(test, assert);
registerTagSurrenderVoteTests(test, assert);
registerClockDiceScapegoatTests(test, assert);
registerActionPickerTests(test, assert);
registerAiCompetitiveTests(test, assert);
registerHacLong20Tests(test, assert);
registerHacLong20BTests(test, assert);

export async function runAllTests() {
  const results = [];
  let passed = 0;

  for (const item of tests) {
    try {
      await item.fn();
      passed += 1;
      results.push({ name: item.name, ok: true });
    } catch (err) {
      results.push({ name: item.name, ok: false, error: err.message });
    }
  }

  return { total: tests.length, passed, failed: tests.length - passed, results };
}

function renderInBrowser(report) {
  const summaryEl = document.getElementById('summary');
  const listEl = document.getElementById('results');
  if (!summaryEl || !listEl) return;

  summaryEl.textContent = `Kết quả: ${report.passed}/${report.total} bài kiểm thử đạt (${report.failed} lỗi)`;
  summaryEl.className = report.failed === 0 ? 'summary pass' : 'summary fail';

  listEl.innerHTML = '';
  for (const r of report.results) {
    const li = document.createElement('li');
    li.className = r.ok ? 'pass' : 'fail';
    li.textContent = r.ok ? `✓ ${r.name}` : `✗ ${r.name} — ${r.error}`;
    listEl.appendChild(li);
  }
}

runAllTests().then((report) => {
  if (typeof document !== 'undefined') {
    renderInBrowser(report);
  } else {
    for (const r of report.results) {
      console.log(r.ok ? `PASS: ${r.name}` : `FAIL: ${r.name} -> ${r.error}`);
    }
    console.log(`\nTổng kết: ${report.passed}/${report.total} đạt (${report.failed} lỗi)`);
    if (report.failed > 0 && typeof process !== 'undefined') {
      process.exitCode = 1;
    }
  }
});
