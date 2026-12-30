// AI cho chế độ 2vs2 Tag Duel: chỉ đọc trạng thái đã che (maskTagStateForPlayer), hỗ trợ đủ 185 lá (Ignition, Contact Fusion, Ritual, Thần, Ngũ Linh)

import { getCardDef } from '../data/cards.js';
import { normalizeDifficulty } from '../data/opponents.js';
import { getTagEffectiveStats } from './../engine/tag_effects.js';
import { getTagLegalActions } from './../engine/tag_actions.js';
import { maskTagStateForPlayer, partnerOf, teamOf } from './../engine/tag_state.js';

export function shouldAiYieldToHumanTeammate(state, aiSeat) {
  if (!state?.pending || state.pending.type !== 'CHAIN_RESPONSE') return false;
  if (state.pending.respondingTeam !== teamOf(aiSeat)) return false;
  const mate = state.players[partnerOf(aiSeat)];
  return Boolean(mate && !mate.eliminated && mate.seatType === 'human');
}

function findCardForAction(masked, seat, action) {
  const me = masked.players[seat], myB = masked.teams[teamOf(seat)];
  if (action.zone === 'hand') return me.hand.find((h) => h.uid === action.cardUid) || null;
  if (action.zone === 'monsters') return myB.monsters.find((m) => m?.uid === action.cardUid) || null;
  if (action.zone === 'field') return myB.field?.uid === action.cardUid ? myB.field : null;
  return myB.spells.find((s) => s?.uid === action.cardUid) || null;
}

function scoreTagAction(masked, seat, action, tier) {
  const me = masked.players[seat];
  const myT = teamOf(seat), oppT = 1 - myT;
  const myB = masked.teams[myT], oppB = masked.teams[oppT];
  const oppMaxAtk = Math.max(0, ...oppB.monsters.filter((m) => m && m.faceUp && m.position === 'ATK').map((m) => getTagEffectiveStats(masked, m).atk));

  switch (action.type) {
    case 'SURRENDER': return -99999;
    case 'CANCEL_PENDING': return -500;
    case 'SKIP_PENDING': return -50;
    case 'SPECIAL_SUMMON_DIVINE': return 9500;
    case 'ROLL_DICE': return 100000;
    case 'FLIP_COIN': return action.call === 'TAILS' ? 99990 : 100000;
    case 'CONTACT_FUSION': {
      const ex = me.extra.find((e) => e.uid === action.fusionUid), d = ex ? getCardDef(ex.id) : null;
      return 1250 + (d?.atk || 2200) * 0.25;
    }
    case 'SPECIAL_SUMMON_HAND': {
      const c = me.hand.find((h) => h.uid === action.cardUid), d = c ? getCardDef(c.id) : null;
      return d?.id === 'cu_linh_hoa_nguc' ? 1120 : 1220 + (d?.atk || 2500) * 0.2;
    }
    case 'NORMAL_SUMMON': {
      const c = me.hand.find((h) => h.uid === action.cardUid), def = c ? getCardDef(c.id) : null;
      if (def?.exodiaPiece && def.id !== 'ngu_linh_than_thu' && def.id !== 'ngu_linh_phuong_ta') return 120;
      return 600 + (def?.atk || 1200) * 0.4 + ((def?.effects?.length || 0) > 0 ? 180 : 0);
    }
    case 'NORMAL_SET': {
      const c = me.hand.find((h) => h.uid === action.cardUid), def = c ? getCardDef(c.id) : null;
      if (def?.exodiaPiece && def.id !== 'ngu_linh_lan_ta' && def.id !== 'ngu_linh_long_huu') return 100;
      const isFlip = (def?.sub || []).includes('flip');
      return 420 + (def?.def || 1000) * 0.35 + (isFlip ? 280 : 0) + (oppMaxAtk > (def?.atk || 0) ? 200 : 0);
    }
    case 'FLIP_SUMMON': {
      const m = myB.monsters.find((x) => x?.uid === action.cardUid), d = m ? getCardDef(m.id) : null;
      return 740 + ((d?.sub || []).includes('flip') ? 320 : 0);
    }
    case 'SET_SPELL_TRAP': {
      const c = me.hand.find((h) => h.uid === action.cardUid), def = c ? getCardDef(c.id) : null;
      return def?.kind === 'trap' ? 540 : (def?.sub || []).includes('quick') ? 460 : 120;
    }
    case 'ACTIVATE_EFFECT': {
      const c = findCardForAction(masked, seat, action);
      const def = c ? getCardDef(c.id) : null;
      if (def?.id === 'binh_ngo_dai_cao') return 9800;
      if (def?.id === 'cuong_phong_quet_trai') {
        const oppStCount = oppB.spells.filter(Boolean).length + (oppB.field ? 1 : 0);
        if (oppStCount >= 2) return 1480 + oppStCount * 200;
        const myAtkSum = myB.monsters.filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked).reduce((s, m) => s + getTagEffectiveStats(masked, m).atk, 0);
        const oppMinLp = Math.min(...[oppT, oppT + 2].filter((s) => masked.players[s] && !masked.players[s].eliminated).map((s) => masked.players[s].lp));
        return (oppStCount >= 1 && masked.turn > 3 && oppB.monsters.every((m) => !m) && myAtkSum >= oppMinLp) ? 2100 : -780;
      }
      if (def?.id === 'hac_phu_ky_si' && masked.pending?.type === 'CHAIN_RESPONSE') {
        const top = masked.chain?.[masked.chain.length - 1];
        return (top && teamOf(top.player) !== myT && getCardDef(top.cardId)?.kind === 'spell') ? 1520 : -980;
      }
      if (def?.id === 'ky_tich_dung_hop' || def?.id === 'hoi_khi_dung_hop') return 1320;
      if (def?.id === 'thien_kiem_phong_tran') return oppB.monsters.some(Boolean) ? 1280 : -320;
      if (def?.id === 'phan_kich_than_toc') {
        const oppAtkCount = oppB.monsters.filter((m) => m && m.faceUp && m.position === 'ATK').length;
        return oppAtkCount >= 1 ? 1200 + oppAtkCount * 220 : -300;
      }
      if (def?.id === 'dung_hop_hao_khi' || (def?.sub || []).includes('ritual')) return 1180;
      if (def?.id === 'hoi_sinh_hao_kiet' || def?.id === 'cuop_trai') return 1020;
      if (def?.id === 'ong_but_thoi_gian') return oppB.monsters.filter(Boolean).length >= myB.monsters.filter(Boolean).length ? 920 : 80;
      if (def?.id === 'xuc_xac_may_man') {
        if (masked.pending?.type === 'CHAIN_RESPONSE') return masked.pending.context?.event === 'ATTACK' ? 1480 : -260;
        if (masked.turn <= 3 || masked.phase === 'M2') return -760;
        const ready = myB.monsters.filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked);
        return ready.length > 0 ? 1080 : -420;
      }
      if (def?.id === 'xuc_xac_doat_menh') {
        if (masked.pending?.type === 'CHAIN_RESPONSE') return masked.pending.context?.event === 'ATTACK' ? 1560 : -280;
        return (masked.phase === 'BP' && masked.turn > 3 && oppMaxAtk > 0) ? 1120 : -580;
      }
      if (action.zone === 'monsters') return 940;
      if (def?.kind === 'spell') return 780;
      return tier === 'easy' ? 680 : 620;
    }
    case 'ACCEPT_TRIGGER': {
      const trigId = masked.pending?.trigger?.cardId;
      if (trigId === 'chu_dong_tu_dao_hanh') return me.lp >= 4000 ? 1100 : 120;
      return 920;
    }
    case 'DECLINE_TRIGGER': return 220;
    case 'DECLARE_ATTACK':
    case 'REPLAY_ATTACK': {
      const atkUid = action.attackerUid || masked.pending?.attackerUid;
      const atkM = myB.monsters.find((m) => m?.uid === atkUid);
      const aAtk = atkM ? getTagEffectiveStats(masked, atkM).atk : 1500;
      if (action.targetUid === null) {
        const tgtPl = masked.players[action.targetPlayer];
        const finishBonus = tgtPl && aAtk >= tgtPl.lp ? 3000 : 0;
        const lowLpBonus = tgtPl ? Math.max(0, (8000 - tgtPl.lp) * 0.2) : 0;
        return 1400 + aAtk * 0.3 + finishBonus + lowLpBonus;
      }
      const defM = oppB.monsters.find((m) => m?.uid === action.targetUid);
      if (!defM || defM.hidden || !defM.faceUp) return aAtk >= 1600 ? 780 : 350;
      const dSt = getTagEffectiveStats(masked, defM);
      if (defM.position === 'ATK') return aAtk > dSt.atk ? 1100 + (aAtk - dSt.atk) * 0.3 : (aAtk === dSt.atk ? 200 : -800);
      return aAtk > dSt.def ? 920 : -600;
    }
    case 'CANCEL_ATTACK': return 150;
    case 'CHANGE_PHASE': {
      if (action.phase === 'BP') {
        const ready = myB.monsters.filter((m) => m && m.faceUp && m.position === 'ATK' && !m.attacked);
        return ready.length > 0 ? 340 : -200;
      }
      if (action.phase === 'M2') return 160;
      return 80;
    }
    case 'PASS_CHAIN': return 300;
    case 'SELECT_OPPONENT': {
      const p = masked.players[action.targetPlayer];
      return 1000 - (p?.lp || 8000) * 0.1;
    }
    case 'SELECT_POSITION': return action.position === 'ATK' ? 820 : action.position === 'DEF' ? 620 : 480;
    case 'SELECT_TARGET': {
      const oppHit = oppB.monsters.find((m) => m?.uid === action.targetUid) || oppB.spells.find((s) => s?.uid === action.targetUid) || (oppB.field?.uid === action.targetUid ? oppB.field : null);
      if (oppHit) return 960 + (oppHit.faceUp ? getTagEffectiveStats(masked, oppHit).atk * 0.25 : 220);
      return 740;
    }
    case 'SELECT_RITUAL_MONSTER': {
      const c = (masked.pending?.candidates || []).find((x) => x.uid === action.monsterUid);
      return c?.id === 'than_kim_quy_tran_quoc' ? 980 : 920;
    }
    case 'SELECT_COST_FIELD_GRAVE': {
      const sHit = myB.spells.find((s) => s?.uid === action.targetUid);
      if (sHit) return sHit.id === 'thien_kiem_phong_tran' ? -200 : 880;
      const mHit = myB.monsters.find((m) => m?.uid === action.targetUid);
      return mHit ? 500 - getTagEffectiveStats(masked, mHit).atk * 0.25 : 400;
    }
    case 'SELECT_TRIBUTE':
    case 'SELECT_COST_TRIBUTE':
    case 'SELECT_RITUAL_TRIBUTE': {
      const m = myB.monsters.find((x) => x?.uid === (action.targetUid || action.tributeUid));
      return 700 - (m ? getTagEffectiveStats(masked, m).atk * 0.2 : 0);
    }
    case 'SELECT_OPP_TRIBUTE': {
      const m = oppB.monsters.find((x) => x?.uid === action.targetUid);
      return 700 + (m && m.faceUp ? getTagEffectiveStats(masked, m).atk * 0.3 : 300);
    }
    case 'SELECT_COST_DISCARD':
    case 'SELECT_EFFECT_DISCARD':
    case 'DISCARD_HAND_LIMIT': {
      const c = me.hand.find((h) => h.uid === action.cardUid), d = c ? getCardDef(c.id) : null;
      return d?.exodiaPiece ? -800 : 600 - (d?.atk || 1000) * 0.15;
    }
    case 'ORDER_TOP_DECK': {
      const top = masked.pending?.topCards || [];
      const s0 = getCardDef(top[0]?.id)?.exodiaPiece ? 1000 : (getCardDef(top[0]?.id)?.atk || 1200);
      const s1 = getCardDef(top[1]?.id)?.exodiaPiece ? 1000 : (getCardDef(top[1]?.id)?.atk || 1200);
      return (action.order === 'swap' ? s1 - s0 : s0 - s1) + 500;
    }
    default: return 500;
  }
}

export function chooseTagAiAction(fullOrMaskedState, aiSeat, difficulty = 'medium') {
  const masked = maskTagStateForPlayer(fullOrMaskedState, aiSeat);
  const legal = getTagLegalActions(fullOrMaskedState, aiSeat);
  if (legal.length === 0) return null;
  const tier = normalizeDifficulty(difficulty);

  let best = legal[0], bestScore = -Infinity;
  for (const act of legal) {
    const s = scoreTagAction(masked, aiSeat, act, tier);
    if (s > bestScore) { bestScore = s; best = act; }
  }
  return best;
}
