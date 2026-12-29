// Khởi tạo hiệu ứng mượt toàn ứng dụng: Bụi vàng hoàng cung nền, Sóng chạm nút bấm & Chuyển màn hình êm

function isMotionReduced() {
  if (typeof document === 'undefined') return true;
  if (document.body?.classList.contains('reduce-motion')) return true;
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function mountAmbientEmbers() {
  if (typeof document === 'undefined' || !document.body) return;
  if (document.querySelector?.('.imperial-ambient-layer')) return;
  const layer = document.createElement('div');
  layer.className = 'imperial-ambient-layer';
  layer.setAttribute('aria-hidden', 'true');

  const count = 8;
  for (let i = 0; i < count; i++) {
    const mote = document.createElement('span');
    mote.className = 'ambient-mote';
    const left = ((i * 7.3 + 4) % 94).toFixed(1);
    const size = 3 + (i % 4);
    const dur = (11 + (i * 2.3) % 10).toFixed(1);
    const delay = (-((i * 1.9) % 13)).toFixed(1);
    const dx = ((i % 2 === 0 ? 1 : -1) * (12 + (i * 5) % 24)).toFixed(0);
    const op = (0.24 + (i % 4) * 0.08).toFixed(2);
    mote.style.left = `${left}%`;
    mote.style.width = `${size}px`;
    mote.style.height = `${size}px`;
    mote.style.setProperty?.('--mote-dur', `${dur}s`);
    mote.style.setProperty?.('--mote-delay', `${delay}s`);
    mote.style.setProperty?.('--mote-dx', `${dx}px`);
    mote.style.setProperty?.('--mote-op', op);
    layer.appendChild(mote);
  }
  document.body.prepend?.(layer);
}

function bindButtonRipples() {
  if (typeof document === 'undefined') return;
  const SEL = '.btn, .chain-orb-btn';
  document.addEventListener('pointerdown', (e) => {
    if (isMotionReduced()) return;
    const target = e.target?.closest?.(SEL);
    if (!target || target.disabled) return;
    const rect = target.getBoundingClientRect?.();
    if (!rect || !rect.width || !rect.height) return;
    const rip = document.createElement('span');
    rip.className = 'btn-ripple';
    rip.style.left = `${Math.round(e.clientX - rect.left)}px`;
    rip.style.top = `${Math.round(e.clientY - rect.top)}px`;
    target.appendChild(rip);
    setTimeout(() => rip.remove(), 520);
  }, { passive: true });
}

let motionReady = false;

export function initGlobalMotion() {
  if (motionReady) return;
  motionReady = true;
  mountAmbientEmbers();
  bindButtonRipples();
}

export function animateScreenEnter(screenEl) {
  if (!screenEl || isMotionReduced()) return;
  screenEl.classList.remove('screen-enter');
  void screenEl.offsetWidth;
  screenEl.classList.add('screen-enter');
}
