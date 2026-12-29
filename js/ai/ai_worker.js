// Web Worker chạy nền thuật toán tìm kiếm AI để không bao giờ gây đơ giao diện (giới hạn tối đa ~2 giây/quyết định)

import { chooseAiActionFromMasked } from './ai.js';

self.onmessage = (event) => {
  const msg = event?.data || {};
  const { id, maskedState, legalActions, aiIndex, difficulty, memory, opts } = msg;
  try {
    const action = chooseAiActionFromMasked(maskedState, legalActions, aiIndex, difficulty, memory, opts || {});
    self.postMessage({ id, ok: true, action });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err?.message || String(err), action: null });
  }
};
