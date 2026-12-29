// Chuẩn hóa state.pendingPrompt, hành động RESOLVE_PROMPT, nút Chain ON/OFF và huy hiệu Chain/Target

export const CHAIN_TOGGLE_VALUES = Object.freeze(['ON', 'OFF']);

export function isChainToggleOn(state, playerIndex) {
  const arr = state?.chainToggle;
  if (!Array.isArray(arr)) return true;
  return arr[playerIndex] !== 'OFF';
}

export function normalizeChainToggle(value) {
  return value === 'OFF' || value === false ? 'OFF' : 'ON';
}

export function getActiveBattleTarget(state) {
  const ctx = state?.battleContext;
  if (!ctx || state.winner !== null) return null;
  return {
    attackerPlayer: ctx.attackerPlayer,
    attackerUid: ctx.attackerUid,
    targetUid: ctx.targetUid ?? null,
    isDirect: ctx.targetUid === null
  };
}

export function getChainLinkBadges(state) {
  const list = state?.chain?.length > 0 ? state.chain : (state?.resolvingChain || []);
  return list.map((link) => ({
    cardUid: link.cardUid,
    cardId: link.cardId,
    linkNumber: link.linkNumber,
    speed: link.speed,
    player: link.player,
    negated: Boolean(link.negated)
  }));
}

export function buildPendingPrompt(state, legalActions = []) {
  const p = state?.pending;
  if (!p) return null;
  if (p.waiting) {
    return {
      kind: p.type,
      player: p.player,
      waiting: true,
      required: 0,
      selectedCount: 0,
      cancelable: false,
      options: []
    };
  }

  const options = (legalActions || []).filter((a) => a.type !== 'SURRENDER' && a.type !== 'SET_CHAIN_TOGGLE');
  const selectedCount = Array.isArray(p.currentSpecSelected)
    ? p.currentSpecSelected.length
    : Array.isArray(p.selectedUids) ? p.selectedUids.length : 0;
  const required = Number(p.required || p.count || p.materialsNeeded?.length || p.requiredLevel || 1);

  return {
    kind: p.type,
    player: p.player,
    waiting: false,
    required,
    selectedCount,
    cancelable: options.some((a) => a.type === 'CANCEL_PENDING' || a.type === 'SKIP_PENDING' || a.type === 'CANCEL_ATTACK' || a.type === 'PASS_CHAIN' || a.type === 'DECLINE_TRIGGER'),
    sourceCardId: p.trigger?.cardId || p.activation?.cardId || p.fusionId || p.monsterId || p.cardId || null,
    battleTargetUid: state.battleContext?.targetUid ?? null,
    options
  };
}

export function maskPendingPromptForPlayer(prompt, viewerIndex) {
  if (!prompt) return null;
  if (prompt.player === viewerIndex) return prompt;
  return {
    kind: prompt.kind,
    player: prompt.player,
    waiting: true,
    required: 0,
    selectedCount: 0,
    cancelable: false,
    options: []
  };
}

export function unwrapResolvePromptAction(action) {
  if (!action || action.type !== 'RESOLVE_PROMPT') return action;
  const choice = action.choice;
  if (!choice || typeof choice !== 'object' || !choice.type) return null;
  if (choice.type === 'SURRENDER' || choice.type === 'SET_CHAIN_TOGGLE' || choice.type === 'RESOLVE_PROMPT') {
    return null;
  }
  return { ...choice, player: action.player };
}
