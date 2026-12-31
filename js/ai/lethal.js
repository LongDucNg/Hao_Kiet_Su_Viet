// Phase 7: Bộ phát hiện kết liễu (Guaranteed vs Conditional Lethal, xuyên khiên battleDestroyImmuneOpt & M1 Combo Lethal)

import { getCardDef } from '../data/cards.js';
import { getEffectiveStats } from '../engine/effects.js';
import { getRequiredTributesForState } from '../engine/card_mechanics.js';

function getBattleDestroyBurn(attackerId, defenderDef) {
  if (attackerId === 'quang_trung') return 200;
  if (attackerId === 'hoa_than_tuong') return 300;
  if (attackerId === 'hoa_duc_than_tuong') return defenderDef?.atk || 0;
  return 0;
}

// Tính sát thương kết liễu đa đòn (hỗ trợ xuyên khiên battleDestroyImmuneOpt, xuyên phá DEF & burn khi diệt quái)
export function estimateGuaranteedBoardLethal(maskedState, aiIndex, extraReady = []) {
  const me = maskedState.players[aiIndex], opp = maskedState.players[1 - aiIndex];
  const ready = [
    ...(me.monsters || []).filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked && !m.cannotAttackThisTurn && !m.cannotAttackForever)
      .map((m) => ({ uid: m.uid, id: m.id, st: getEffectiveStats(maskedState, m) })),
    ...extraReady
  ].sort((a, b) => a.st.atk - b.st.atk);
  if (!ready.length) return { lethal: false, guaranteed: false, firstAttack: null, damage: 0 };

  const oppMons = (opp.monsters || []).filter(Boolean);
  if (oppMons.some((m) => m.hidden || !m.faceUp)) return { lethal: false, guaranteed: false, firstAttack: null, damage: 0 };

  const blockers = oppMons.map((m) => {
    const st = getEffectiveStats(maskedState, m), def = getCardDef(m.id);
    return { m, st, def, req: m.position === 'ATK' ? st.atk : st.def, hitsNeeded: (def?.battleDestroyImmuneOpt && !m.battleImmuneUsedThisTurn) ? 2 : 1 };
  });

  const hasOppBackrow = (opp.spells || []).some((s) => s && (s.hidden || !s.faceUp));
  const hasTrapLock = (me.monsters || []).some((m) => m?.faceUp && getCardDef(m.id)?.trapLock);

  // Trường hợp nhanh: sân địch trống
  if (blockers.length === 0) {
    const total = ready.reduce((s, r) => s + r.st.atk, 0);
    if (total < opp.lp) return { lethal: false, guaranteed: false, firstAttack: null, damage: total };
    const oneShot = ready.find((r) => r.st.atk >= opp.lp);
    const first = (hasOppBackrow && !hasTrapLock) ? ready[0] : (oneShot || ready[0]);
    return { lethal: true, guaranteed: !hasOppBackrow || hasTrapLock, firstAttack: { attackerUid: first.uid, targetUid: null }, damage: total };
  }

  // DFS tìm phân công (tối đa 5v5) tối đa hóa tổng sát thương (gồm cả phá khiên 2 lần + burn + direct sau khi dọn sân!)
  const remHits = blockers.map((b) => b.hitsNeeded);
  const usedA = new Array(ready.length).fill(false);
  let bestDmg = -1, bestFirst = null;
  const seq = [];

  function dfs(dmgSoFar, aliveBlockers) {
    if (aliveBlockers === 0) {
      let tot = dmgSoFar, firstDir = null;
      for (let i = 0; i < ready.length; i += 1) {
        if (!usedA[i]) { tot += ready[i].st.atk; if (!firstDir) firstDir = { attackerUid: ready[i].uid, targetUid: null }; }
      }
      if (tot > bestDmg) { bestDmg = tot; bestFirst = seq[0] || firstDir; }
      return;
    }
    if (dmgSoFar > bestDmg) { bestDmg = dmgSoFar; bestFirst = seq[0] || null; }
    // Chọn 1 blocker còn sống để đánh (thử từng attacker chưa đánh đủ vượt stat)
    let progressed = false;
    for (let j = 0; j < blockers.length; j += 1) {
      if (remHits[j] <= 0) continue;
      const b = blockers[j];
      for (let i = 0; i < ready.length; i += 1) {
        if (usedA[i] || ready[i].st.atk <= b.req) continue;
        progressed = true;
        const killsNow = remHits[j] === 1;
        const bDmg = b.m.position === 'ATK' ? (ready[i].st.atk - b.st.atk) : (ready[i].st.piercing ? (ready[i].st.atk - b.st.def) : 0);
        const burn = killsNow ? getBattleDestroyBurn(ready[i].id, b.def) : 0;
        usedA[i] = true; remHits[j] -= 1;
        seq.push({ attackerUid: ready[i].uid, targetUid: b.m.uid });
        dfs(dmgSoFar + bDmg + burn, aliveBlockers - (killsNow ? 1 : 0));
        seq.pop();
        remHits[j] += 1; usedA[i] = false;
        if (bestDmg >= opp.lp && seq.length === 0) return; // Đã đủ lethal -> cắt nhanh!
      }
      if (progressed) break; // Cố định thứ tự xử lý từng blocker tránh hoán vị trùng lặp O(5!)
    }
  }
  dfs(0, blockers.length);
  return {
    lethal: bestDmg >= opp.lp,
    guaranteed: bestDmg >= opp.lp && (!hasOppBackrow || hasTrapLock),
    firstAttack: bestFirst,
    damage: Math.max(0, bestDmg)
  };
}

// Kiểm tra M1 có thể gọi thêm 1 quái từ tay để đạt Guaranteed Lethal ngay trong lượt không
function findM1SummonLethal(maskedState, legalActions, aiIndex) {
  const me = maskedState.players[aiIndex];
  const opp = maskedState.players[1 - aiIndex];
  if (maskedState.phase !== 'M1' || me.normalSummonUsed) return null;
  if ((opp.spells || []).some((s) => s && (s.hidden || !s.faceUp)) && !(me.monsters || []).some((m) => m?.faceUp && getCardDef(m.id)?.trapLock)) return null;
  const summons = legalActions.filter((a) => a.type === 'NORMAL_SUMMON' || a.type === 'SPECIAL_SUMMON_HAND');
  for (const act of summons) {
    const c = me.hand.find((h) => h.uid === act.cardUid);
    const d = c ? getCardDef(c.id) : null;
    if (!d || d.kind !== 'monster' || (act.type === 'NORMAL_SUMMON' && getRequiredTributesForState(maskedState, aiIndex, d) > 0)) continue;
    if (d.id === 'cu_linh_hoa_nguc') continue;
    const chk = estimateGuaranteedBoardLethal(maskedState, aiIndex, [{ uid: c.uid, id: d.id, st: { atk: d.atk || 0, def: d.def || 0, piercing: Boolean(d.piercing) } }]);
    if (chk.lethal) return act;
  }
  return null;
}

export function findLethalAction(maskedState, legalActions, aiIndex, multiAttacker = true) {
  if (!maskedState || maskedState.winner !== null || maskedState.pending) return null;
  const me = maskedState.players[aiIndex], opp = maskedState.players[1 - aiIndex];
  const winAct = legalActions.find((a) => a.type === 'SPECIAL_SUMMON_DIVINE'
    || (a.type === 'ACTIVATE_EFFECT' && getCardDef(me.hand.find((c) => c.uid === a.cardUid)?.id)?.effects?.some((e) => (e.do || []).some((d) => d.op === 'win'))));
  if (winAct) return winAct;

  // Đòn đốt LP kết liễu ngay lập tức (Hỏa Công Phá Trại 100, Đoạt Lương 200...)
  if (multiAttacker) {
    const burnKill = legalActions.find((a) => {
      if (a.type !== 'ACTIVATE_EFFECT') return false;
      const c = me.hand.find((h) => h.uid === a.cardUid) || me.monsters.find((m) => m?.uid === a.cardUid) || me.spells.find((s) => s?.uid === a.cardUid);
      const eff = (getCardDef(c?.id)?.effects || [])[a.effectIndex ?? 0];
      return eff?.do?.some((op) => op.op === 'damage' && op.side !== 'self' && op.amount >= opp.lp);
    });
    if (burnKill) return burnKill;
  }

  if (maskedState.active !== aiIndex || maskedState.turn <= 1) return null;
  const hasTrapLock = (me.monsters || []).some((m) => m?.faceUp && getCardDef(m.id)?.trapLock);
  const oppHasSetBackrow = !hasTrapLock && (opp.spells || []).some((s) => s && (s.hidden || !s.faceUp));

  if (!multiAttacker) {
    if (maskedState.phase !== 'BP') return null;
    const ready = me.monsters.filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked && !m.cannotAttackThisTurn);
    for (const a of legalActions) {
      if (a.type !== 'DECLARE_ATTACK' && a.type !== 'REPLAY_ATTACK') continue;
      const atkM = ready.find((m) => m.uid === a.attackerUid); if (!atkM) continue;
      if (a.targetUid === null && getEffectiveStats(maskedState, atkM).atk >= opp.lp) return a;
    }
    return null;
  }

  const check = estimateGuaranteedBoardLethal(maskedState, aiIndex);
  if (check.lethal && maskedState.phase === 'BP' && check.firstAttack) {
    // Ưu tiên 1 đòn kết liễu ngay (nếu không có bẫy úp); nếu có bẫy úp vẫn theo thứ tự an toàn nhất
    if (!oppHasSetBackrow) {
      const ready = me.monsters.filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked && !m.cannotAttackThisTurn);
      for (const a of legalActions) {
        if (a.type !== 'DECLARE_ATTACK' && a.type !== 'REPLAY_ATTACK') continue;
        const atkM = ready.find((m) => m.uid === a.attackerUid); if (!atkM) continue;
        const aSt = getEffectiveStats(maskedState, atkM);
        if (a.targetUid === null && aSt.atk >= opp.lp) return a;
        const defM = opp.monsters.find((m) => m && m.uid === a.targetUid && !m.hidden && m.faceUp);
        if (!defM) continue;
        const dDef = getCardDef(defM.id), dSt = getEffectiveStats(maskedState, defM);
        const kills = !(dDef?.battleDestroyImmuneOpt && !defM.battleImmuneUsedThisTurn) && aSt.atk > (defM.position === 'ATK' ? dSt.atk : dSt.def);
        const dmg = (defM.position === 'ATK' ? Math.max(0, aSt.atk - dSt.atk) : (aSt.piercing ? Math.max(0, aSt.atk - dSt.def) : 0))
          + (kills ? getBattleDestroyBurn(atkM.id, dDef) : 0);
        if (dmg >= opp.lp) return a;
      }
    }
    const exact = legalActions.find((a) => (a.type === 'DECLARE_ATTACK' || a.type === 'REPLAY_ATTACK') && a.attackerUid === check.firstAttack.attackerUid && a.targetUid === check.firstAttack.targetUid);
    if (exact) return exact;
  }

  if (maskedState.phase === 'M1') {
    if (check.guaranteed) {
      const bp = legalActions.find((a) => a.type === 'CHANGE_PHASE' && a.phase === 'BP');
      if (bp) return bp;
    } else if (!check.lethal) {
      const m1Sum = findM1SummonLethal(maskedState, legalActions, aiIndex);
      if (m1Sum) return m1Sum;
    }
  }
  return null;
}
