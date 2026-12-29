// Tổng hợp âm thanh Web Audio riêng cho 4 lá Thần Minh (Tản Viên · Phù Đổng · Chử Đồng Tử · Liễu Hạnh)

function getAudioCtxCtor() {
  if (typeof globalThis === 'undefined') return null;
  return globalThis.AudioContext || globalThis.webkitAudioContext || null;
}

let sharedCtx = null;

function ensureAudioCtx() {
  const Ctor = getAudioCtxCtor();
  if (!Ctor) return null;
  try {
    if (!sharedCtx) sharedCtx = new Ctor();
    if (sharedCtx.state === 'suspended' && typeof sharedCtx.resume === 'function') {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function playDivineAudio(cardId, opts = {}) {
  const muted = Boolean(opts.muted);
  const sfxEnabled = opts.sfxEnabled !== false;
  const masterVol = Number.isFinite(Number(opts.volume)) ? Math.max(0, Math.min(1, Number(opts.volume))) : 0.7;
  const sfxVol = Number.isFinite(Number(opts.sfxVolume)) ? Math.max(0, Math.min(1, Number(opts.sfxVolume))) : 1;
  const speed = Math.max(0.25, Math.min(2, Number(opts.speed) || 1));
  const gainScale = masterVol * sfxVol;
  const noop = { stop() {} };
  if (muted || !sfxEnabled || gainScale <= 0.001) return noop;
  const ac = ensureAudioCtx();
  if (!ac) return noop;

  let stopped = false;
  const nodes = [];
  const baseTime = ac.currentTime + 0.02;
  const T = (sec) => sec / speed;

  const tone = (freq, { type = 'sine', start = 0, dur = 0.3, gain = 0.2, slideTo = null } = {}) => {
    if (stopped) return;
    try {
      const osc = ac.createOscillator();
      const amp = ac.createGain();
      const t0 = baseTime + T(start);
      const d = Math.max(0.03, T(dur));
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(24, freq), t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(24, slideTo), t0 + d);
      const pk = Math.max(0.0005, gain * gainScale);
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.linearRampToValueAtTime(pk, t0 + Math.min(0.04, d * 0.25));
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      osc.connect(amp);
      amp.connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + d + 0.03);
      nodes.push(osc, amp);
    } catch { /* bỏ qua trên thiết bị không hỗ trợ */ }
  };

  const noise = ({ start = 0, dur = 0.4, gain = 0.16, filterFreq = 600, filterEnd = null, filterType = 'bandpass', q = 1.6 } = {}) => {
    if (stopped) return;
    try {
      const d = Math.max(0.05, T(dur));
      const len = Math.max(128, Math.floor(ac.sampleRate * d));
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const ch = buf.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        prev = (prev + 0.08 * w) / 1.08;
        ch[i] = filterType === 'lowpass' ? prev * 2.4 : w;
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      const flt = ac.createBiquadFilter();
      const amp = ac.createGain();
      const t0 = baseTime + T(start);
      flt.type = filterType;
      flt.Q.value = q;
      flt.frequency.setValueAtTime(Math.max(40, filterFreq), t0);
      if (filterEnd) flt.frequency.exponentialRampToValueAtTime(Math.max(40, filterEnd), t0 + d);
      const pk = Math.max(0.0005, gain * gainScale);
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.linearRampToValueAtTime(pk, t0 + Math.min(0.08, d * 0.25));
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      src.connect(flt);
      flt.connect(amp);
      amp.connect(ac.destination);
      src.start(t0);
      src.stop(t0 + d + 0.03);
      nodes.push(src, flt, amp);
    } catch { /* bỏ qua */ }
  };

  if (opts.reducedMotion) {
    tone(293.66, { type: 'triangle', start: 0, dur: 0.35, gain: 0.16 });
    tone(440, { type: 'sine', start: 0.08, dur: 0.35, gain: 0.14 });
  } else if (cardId === 'tan_vien_son_thanh') {
    // Trầm, sóng lũ dâng, đá núi Tản Viên trồi lên, cồng đồng uy nghiêm
    tone(62, { type: 'sawtooth', start: 0, dur: 1.5, gain: 0.2, slideTo: 42 });
    noise({ start: 0.05, dur: 1.05, gain: 0.22, filterFreq: 260, filterEnd: 920, filterType: 'bandpass', q: 1.2 });
    noise({ start: 0.72, dur: 0.85, gain: 0.26, filterFreq: 180, filterEnd: 85, filterType: 'lowpass', q: 1 });
    tone(110, { type: 'triangle', start: 0.85, dur: 0.65, gain: 0.24, slideTo: 73.4 });
    [146.83, 220, 293.66, 440].forEach((f, i) => tone(f, { type: 'triangle', start: 1.35 + i * 0.06, dur: 1.05, gain: 0.14 }));
    noise({ start: 1.25, dur: 0.9, gain: 0.16, filterFreq: 760, filterEnd: 180, filterType: 'bandpass', q: 1.4 });
  } else if (cardId === 'phu_dong_thien_vuong') {
    // Vó ngựa sắt dồn dập, lửa rực, bụi tre quét, trống trận & kèn bay lên trời
    [0.05, 0.2, 0.34, 0.47, 0.6, 0.72, 0.84].forEach((t, i) => {
      tone(190 + (i % 2) * 70, { type: 'square', start: t, dur: 0.08, gain: 0.16, slideTo: 72 });
      noise({ start: t, dur: 0.07, gain: 0.14, filterFreq: 1400, filterEnd: 500, q: 2.2 });
    });
    noise({ start: 0.25, dur: 1.1, gain: 0.24, filterFreq: 450, filterEnd: 1650, filterType: 'bandpass', q: 1.1 });
    noise({ start: 0.95, dur: 0.45, gain: 0.18, filterFreq: 2200, filterEnd: 700, filterType: 'bandpass', q: 2.4 });
    [1.15, 1.38, 1.58].forEach((t) => tone(125, { type: 'triangle', start: t, dur: 0.22, gain: 0.28, slideTo: 52 }));
    [293.66, 392, 440, 587.33].forEach((f, i) => tone(f, { type: 'sawtooth', start: 1.45 + i * 0.08, dur: 0.95, gain: 0.1, slideTo: f * 1.12 }));
  } else if (cardId === 'chu_dong_tu_dao_hanh') {
    // Chuông chùa, khánh đá ngũ cung & hào quang mặt trời lan tỏa
    const bell = (start, base) => {
      [1, 2.02, 2.98, 4.1].forEach((m, i) => tone(base * m, { type: 'sine', start, dur: 1.2 - i * 0.18, gain: 0.16 / (i + 1) }));
    };
    bell(0.08, 523.25);
    [587.33, 659.25, 783.99, 880, 1046.5, 1174.66].forEach((f, i) => {
      tone(f, { type: 'triangle', start: 0.55 + i * 0.14, dur: 0.65, gain: 0.13 });
    });
    bell(1.45, 392);
    tone(293.66, { type: 'sine', start: 1.2, dur: 1.2, gain: 0.14 });
    tone(440, { type: 'sine', start: 1.3, dur: 1.1, gain: 0.12 });
  } else if (cardId === 'lieu_hanh_thanh_mau') {
    // Đàn tranh ngũ cung, chuông ngân hội tụ 3 Thần & hợp âm cao trào giáng thế
    const zither = [293.66, 349.23, 392, 440, 523.25, 587.33, 698.46, 783.99, 880, 1046.5, 1174.66];
    zither.forEach((f, i) => {
      tone(f, { type: 'triangle', start: 0.08 + i * 0.13, dur: 0.85, gain: 0.13 });
      tone(f * 2, { type: 'sine', start: 0.08 + i * 0.13, dur: 0.45, gain: 0.05 });
    });
    [0.9, 1.55, 2.15].forEach((t, i) => {
      const f = [440, 523.25, 587.33][i];
      tone(f, { type: 'sine', start: t, dur: 1.1, gain: 0.14 });
      tone(f * 2.01, { type: 'sine', start: t, dur: 0.7, gain: 0.07 });
    });
    // Hợp âm cao trào (D major / ngũ cung sáng rực)
    [146.83, 293.66, 369.99, 440, 587.33, 739.99, 880, 1174.66].forEach((f, i) => {
      tone(f, { type: i < 2 ? 'triangle' : 'sine', start: 2.35 + i * 0.04, dur: 1.55, gain: 0.11 });
    });
  }

  return {
    stop() {
      if (stopped) return;
      stopped = true;
      for (const n of nodes) {
        try { if (typeof n.stop === 'function') n.stop(); } catch { /* đã dừng */ }
        try { if (typeof n.disconnect === 'function') n.disconnect(); } catch { /* đã ngắt */ }
      }
      nodes.length = 0;
    }
  };
}
