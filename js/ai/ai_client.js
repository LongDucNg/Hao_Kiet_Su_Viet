// Bộ điều phối bất đồng bộ gọi Web Worker cho AI (timeout tối đa 2000ms, tự hủy yêu cầu cũ & fallback đồng bộ khi chạy Node/không có Worker)

import { maskStateForPlayer } from '../engine/state.js';
import { getLegalActions, validateAction } from '../engine/actions.js';
import { chooseAiActionFromMasked } from './ai.js';

const MAX_DECISION_MS = 2000;

export function createAiWorkerClient() {
  let worker = null;
  let workerBroken = typeof Worker === 'undefined';
  let seq = 0;
  let activeReq = null;

  function ensureWorker() {
    if (workerBroken) return null;
    if (worker) return worker;
    try {
      const q = new URL(import.meta.url).search || '';
      worker = new Worker(new URL(`./ai_worker.js${q}`, import.meta.url), { type: 'module' });
      worker.onmessage = (ev) => {
        const { id, action } = ev?.data || {};
        if (!activeReq || activeReq.id !== id) return;
        const req = activeReq;
        activeReq = null;
        clearTimeout(req.timer);
        req.resolve(action || null);
      };
      worker.onerror = () => {
        workerBroken = true;
        terminateWorker();
        if (activeReq) {
          const req = activeReq;
          activeReq = null;
          clearTimeout(req.timer);
          req.resolve(null);
        }
      };
      return worker;
    } catch {
      workerBroken = true;
      return null;
    }
  }

  function terminateWorker() {
    if (worker) { try { worker.terminate(); } catch { /* noop */ } worker = null; }
  }

  function cancel() {
    if (!activeReq) return;
    const req = activeReq;
    activeReq = null;
    clearTimeout(req.timer);
    req.resolve(null);
  }

  async function chooseActionAsync(duelAi, fullState, aiIndex, { timeoutMs = MAX_DECISION_MS } = {}) {
    if (!duelAi || !fullState || fullState.winner !== null) return null;
    const masked = maskStateForPlayer(fullState, aiIndex);
    const legal = getLegalActions(fullState, aiIndex);
    if (legal.length === 0) return null;
    if (legal.length === 1) return legal[0];
    duelAi.observe?.(masked, aiIndex, []);

    const tier = duelAi.difficulty || 'medium';
    const w = (tier === 'hard' || tier === 'challenge') ? ensureWorker() : null;
    if (!w) {
      const act = duelAi.chooseActionFromMasked(masked, legal, aiIndex);
      return act && validateAction(fullState, act).valid ? act : legal.find((a) => a.type !== 'SURRENDER') || null;
    }

    cancel();
    const id = ++seq;
    const mem = duelAi.getMemory ? duelAi.getMemory() : null;
    const hardTimeout = Math.min(MAX_DECISION_MS, Math.max(400, timeoutMs));
    const searchLimit = Math.min(1750, Math.max(200, hardTimeout - 200));

    const picked = await new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (activeReq?.id !== id) return;
        activeReq = null;
        terminateWorker(); // Hủy worker đang kẹt nếu vượt trần 2 giây
        resolve(null);
      }, hardTimeout);
      activeReq = { id, resolve, timer };
      try {
        w.postMessage({ id, maskedState: masked, legalActions: legal, aiIndex, difficulty: tier, memory: mem, opts: { timeLimitMs: searchLimit } });
      } catch {
        clearTimeout(timer);
        activeReq = null;
        workerBroken = true;
        resolve(null);
      }
    });

    if (picked && validateAction(fullState, picked).valid) return picked;
    // Fallback an toàn nhanh nếu worker timeout/lỗi
    const fallback = chooseAiActionFromMasked(masked, legal, aiIndex, tier, mem, { timeLimitMs: 80, budget: 32, worlds: 1 });
    return fallback && validateAction(fullState, fallback).valid ? fallback : (legal.find((a) => a.type !== 'SURRENDER' && a.type !== 'CANCEL_PENDING') || null);
  }

  return {
    chooseActionAsync,
    cancel,
    dispose: () => { cancel(); terminateWorker(); },
    isWorkerSupported: () => !workerBroken
  };
}
