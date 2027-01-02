// Âm thanh Web Audio API (nhạc nền ngũ cung Việt Nam nhẹ & hiệu ứng SFX theo sự kiện Engine)

export const AUDIO_SFX_KEYS = Object.freeze([
  'draw', 'summon', 'tribute', 'flip', 'attack', 'destroy',
  'damage', 'heal', 'chain', 'win', 'lose', 'click'
]);

// Ngũ cung Việt Nam (Hò - Xự - Xang - Xê - Cống: D4, F4, G4, A4, C5, D5)
const PENTATONIC_BGM = [
  293.66, 349.23, 392.0, 440.0, 523.25, 440.0, 392.0, 349.23,
  392.0, 440.0, 587.33, 523.25, 440.0, 392.0, 349.23, 293.66
];

export function mapEventsToSounds(events, viewer = 0, is2v2 = false) {
  if (!Array.isArray(events) || events.length === 0) return [];
  const sounds = [];
  const pushUnique = (key) => { if (!sounds.includes(key)) sounds.push(key); };
  const myTeam = viewer % 2;

  for (const ev of events) {
    if (!ev || !ev.type) continue;
    switch (ev.type) {
      case 'CARD_DRAWN':
      case 'INITIAL_HAND_DRAWN':
        pushUnique('draw');
        break;
      case 'MONSTER_SUMMONED':
      case 'CARD_SET':
        pushUnique('summon');
        break;
      case 'TRIBUTE_PAID':
      case 'MONSTER_TRIBUTED':
        pushUnique('tribute');
        break;
      case 'MONSTER_FLIPPED':
      case 'DICE_ROLLED':
      case 'COIN_FLIPPED':
        pushUnique('flip');
        break;
      case 'ATTACK_DECLARED':
        pushUnique('attack');
        break;
      case 'MONSTER_DESTROYED':
      case 'SPELL_TRAP_DESTROYED':
      case 'CARD_BANISHED':
      case 'PLAYER_ELIMINATED':
        pushUnique('destroy');
        break;
      case 'CHAIN_LINK_ADDED':
      case 'CARD_ACTIVATED':
      case 'ATTACK_NEGATED':
        pushUnique('chain');
        break;
      case 'LP_CHANGED':
        if (ev.delta < 0) pushUnique('damage');
        else if (ev.delta > 0) pushUnique('heal');
        break;
      case 'EXODIA_ASSEMBLED':
        pushUnique('win');
        break;
      case 'GAME_OVER':
        pushUnique((is2v2 ? ev.winner === myTeam : ev.winner === viewer) ? 'win' : 'lose');
        break;
      default:
        break;
    }
  }
  return sounds;
}

function getAudioContextCtor() {
  if (typeof globalThis === 'undefined') return null;
  return globalThis.AudioContext || globalThis.webkitAudioContext || null;
}

export function createAudioController(initial = {}) {
  const settings = {
    muted: Boolean(initial.muted),
    bgmEnabled: initial.bgmEnabled !== false,
    sfxEnabled: initial.sfxEnabled !== false,
    volume: Number.isFinite(Number(initial.volume)) ? Math.max(0, Math.min(1, Number(initial.volume))) : 0.65,
    musicVolume: Number.isFinite(Number(initial.musicVolume)) ? Math.max(0, Math.min(1, Number(initial.musicVolume))) : 1,
    sfxVolume: Number.isFinite(Number(initial.sfxVolume)) ? Math.max(0, Math.min(1, Number(initial.sfxVolume))) : 1
  };

  let ctx = null;
  let bgmTimer = null;
  let bgmStep = 0;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
      return ctx;
    } catch {
      return null;
    }
  }

  function playTone(freq, { type = 'triangle', start = 0, duration = 0.16, gain = 0.22, slideTo = null, channel = 'sfx' } = {}) {
    const chVol = channel === 'bgm' ? settings.musicVolume : settings.sfxVolume;
    if (settings.muted || settings.volume <= 0 || chVol <= 0) return;
    const ac = ensureContext();
    if (!ac) return;
    try {
      const now = ac.currentTime + start;
      const osc = ac.createOscillator();
      const amp = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
      const peak = Math.max(0.001, gain * settings.volume * chVol);
      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.linearRampToValueAtTime(peak, now + Math.min(0.025, duration * 0.25));
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(amp);
      amp.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch { /* bỏ qua lỗi Web Audio trên thiết bị không hỗ trợ */ }
  }

  function playSfx(name) {
    if (settings.muted || !settings.sfxEnabled || settings.volume <= 0) return false;
    if (!AUDIO_SFX_KEYS.includes(name)) return false;

    switch (name) {
      case 'click':
        playTone(520, { type: 'triangle', duration: 0.05, gain: 0.14, slideTo: 360 });
        break;
      case 'draw':
        playTone(620, { type: 'sine', duration: 0.09, gain: 0.16, slideTo: 920 });
        break;
      case 'summon':
        playTone(196, { type: 'triangle', duration: 0.28, gain: 0.26, slideTo: 293.66 });
        playTone(440, { type: 'sine', start: 0.07, duration: 0.24, gain: 0.18, slideTo: 587.33 });
        break;
      case 'tribute':
        playTone(150, { type: 'sawtooth', duration: 0.24, gain: 0.16, slideTo: 90 });
        playTone(330, { type: 'triangle', start: 0.08, duration: 0.2, gain: 0.16, slideTo: 520 });
        break;
      case 'flip':
        playTone(380, { type: 'triangle', duration: 0.1, gain: 0.18, slideTo: 760 });
        break;
      case 'attack':
        playTone(680, { type: 'sawtooth', duration: 0.15, gain: 0.2, slideTo: 180 });
        break;
      case 'destroy':
        playTone(180, { type: 'sawtooth', duration: 0.26, gain: 0.24, slideTo: 55 });
        playTone(110, { type: 'square', start: 0.05, duration: 0.18, gain: 0.14, slideTo: 48 });
        break;
      case 'damage':
        playTone(260, { type: 'square', duration: 0.18, gain: 0.2, slideTo: 120 });
        break;
      case 'heal':
        playTone(440, { type: 'sine', duration: 0.16, gain: 0.16 });
        playTone(587.33, { type: 'sine', start: 0.09, duration: 0.22, gain: 0.18 });
        break;
      case 'chain':
        playTone(587.33, { type: 'triangle', duration: 0.14, gain: 0.18, slideTo: 880 });
        break;
      case 'win':
        [293.66, 392.0, 440.0, 587.33].forEach((n, i) =>
          playTone(n, { type: 'triangle', start: i * 0.11, duration: 0.32, gain: 0.22 })
        );
        break;
      case 'lose':
        [392.0, 349.23, 293.66, 220.0].forEach((n, i) =>
          playTone(n, { type: 'sine', start: i * 0.13, duration: 0.34, gain: 0.2 })
        );
        break;
      default:
        break;
    }
    return true;
  }

  function startBgm() {
    if (bgmTimer !== null || settings.muted || !settings.bgmEnabled) return;
    if (!getAudioContextCtor()) return;
    bgmTimer = setInterval(() => {
      if (settings.muted || !settings.bgmEnabled || !ctx || ctx.state !== 'running') return;
      const note = PENTATONIC_BGM[bgmStep % PENTATONIC_BGM.length];
      bgmStep += 1;
      playTone(note, { type: 'sine', duration: 0.55, gain: 0.055, channel: 'bgm' });
      if (bgmStep % 4 === 1) playTone(note * 0.5, { type: 'triangle', duration: 0.7, gain: 0.035, channel: 'bgm' });
    }, 680);
  }

  function stopBgm() {
    if (bgmTimer !== null) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function unlockFromGesture() {
    const ac = ensureContext();
    if (ac && !settings.muted && settings.bgmEnabled) startBgm();
  }

  function playEventsAudio(events, viewer = 0, is2v2 = false) {
    const keys = mapEventsToSounds(events, viewer, is2v2);
    keys.slice(0, 3).forEach((k) => playSfx(k));
    return keys;
  }

  function setMuted(flag) {
    settings.muted = Boolean(flag);
    if (settings.muted) stopBgm();
    else if (settings.bgmEnabled) startBgm();
    return { ...settings };
  }

  function setVolume(vol) {
    const v = Number(vol);
    if (Number.isFinite(v)) settings.volume = Math.max(0, Math.min(1, v));
    return { ...settings };
  }

  function setBgmEnabled(flag) {
    settings.bgmEnabled = Boolean(flag);
    if (!settings.bgmEnabled) stopBgm();
    else if (!settings.muted) startBgm();
    return { ...settings };
  }

  function setSfxEnabled(flag) {
    settings.sfxEnabled = Boolean(flag);
    return { ...settings };
  }

  function setMusicVolume(vol) {
    const v = Number(vol);
    if (Number.isFinite(v)) {
      settings.musicVolume = Math.max(0, Math.min(1, v));
      settings.bgmEnabled = settings.musicVolume > 0;
      if (!settings.bgmEnabled) stopBgm();
      else if (!settings.muted) startBgm();
    }
    return { ...settings };
  }

  function setSfxVolume(vol) {
    const v = Number(vol);
    if (Number.isFinite(v)) {
      settings.sfxVolume = Math.max(0, Math.min(1, v));
      settings.sfxEnabled = settings.sfxVolume > 0;
    }
    return { ...settings };
  }

  return {
    playSfx,
    playEventsAudio,
    startBgm,
    stopBgm,
    unlockFromGesture,
    setMuted,
    setVolume,
    setBgmEnabled,
    setSfxEnabled,
    setMusicVolume,
    setSfxVolume,
    getSettings: () => ({ ...settings })
  };
}

export function bindAudioControls(audio, ui, onChange) {
  const sync = () => {
    const s = audio.getSettings();
    if (ui.btnAudioMute) ui.btnAudioMute.textContent = s.muted || s.volume <= 0 ? '🔇' : '🔊';
    if (ui.audioVolume) ui.audioVolume.value = String(Math.round(s.volume * 100));
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', () => audio.unlockFromGesture(), { once: true });
  }
  ui.btnAudioMute?.addEventListener('click', () => {
    const s = audio.setMuted(!audio.getSettings().muted);
    onChange?.({ muted: s.muted });
    sync();
  });
  ui.audioVolume?.addEventListener('input', (e) => {
    const s = audio.setVolume(Number(e.target.value) / 100);
    onChange?.({ volume: s.volume });
    sync();
  });
  sync();
}
