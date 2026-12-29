// Bộ sinh số ngẫu nhiên tất định (Mulberry32) lưu trạng thái thuần JSON

const FNV_OFFSET_BASIS = 2166136261;
const FNV_PRIME = 16777619;
const FALLBACK_SEED = 0x9e3779b9;
const MULBERRY_STEP = 0x6d2b79f5;
const UINT32_RANGE = 4294967296;

export function seedToInt(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    const normalized = Math.floor(seed) >>> 0;
    return normalized === 0 ? FALLBACK_SEED : normalized;
  }
  const text = String(seed ?? 'hao_kiet_su_viet');
  let hash = FNV_OFFSET_BASIS;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME);
  }
  const normalized = hash >>> 0;
  return normalized === 0 ? FALLBACK_SEED : normalized;
}

export function createRngState(seed) {
  return seedToInt(seed);
}

export function nextFloat(rngState) {
  const nextState = ((rngState >>> 0) + MULBERRY_STEP) >>> 0;
  let t = Math.imul(nextState ^ (nextState >>> 15), 1 | nextState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE;
  return { value, rngState: nextState };
}

export function nextInt(rngState, max) {
  if (!Number.isInteger(max) || max <= 0) {
    throw new Error(`Giới hạn ngẫu nhiên không hợp lệ: ${max}`);
  }
  const step = nextFloat(rngState);
  return {
    value: Math.floor(step.value * max),
    rngState: step.rngState
  };
}

export function shuffleArray(items, rngState) {
  const result = items.slice();
  let currentRng = rngState;
  for (let i = result.length - 1; i > 0; i--) {
    const step = nextInt(currentRng, i + 1);
    currentRng = step.rngState;
    const j = step.value;
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }
  return { items: result, rngState: currentRng };
}

let randomSeedNonce = 0;

export function createRandomSeed() {
  randomSeedNonce = (randomSeedNonce + 1) >>> 0;
  let entropy = ((Date.now() ^ (randomSeedNonce * 2654435761)) >>> 0);
  try {
    if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buf);
      entropy = (entropy ^ buf[0]) >>> 0;
    } else {
      entropy = (entropy ^ Math.floor(Math.random() * UINT32_RANGE)) >>> 0;
    }
  } catch {
    entropy = (entropy ^ Math.floor(Math.random() * UINT32_RANGE)) >>> 0;
  }
  return entropy === 0 ? FALLBACK_SEED : entropy;
}

export function flipCoin(rngState) {
  const step = nextInt(rngState, 2);
  return { result: step.value, rngState: step.rngState };
}

export function rollDie(rngState, sides = 6) {
  const step = nextInt(rngState, sides);
  return { result: step.value + 1, rngState: step.rngState };
}
