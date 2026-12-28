/**
 * The "Goo menu" (DesignBookmark, https://designbookmark.com/motion/goo-menu) rebuilt for FretPath, 2026-12-24.
 * A + that pours out liquid bubbles. Every moving part is a spring with the same stiffness / damping as the
 * original tokens; an SVG blur + alpha threshold (#fp-goo) fuses the shapes while they are close, so the bubbles
 * peel off like drops. The + can also stretch into a pill with a short status (e.g. "80 BPM").
 *
 * Plain DOM inside one root element, driven by one requestAnimationFrame loop; React only mounts and unmounts it.
 */

type Spring = { x: number; v: number; t: number; k: number; c: number };

/** Springs from the Goo Menu tokens, written as [stiffness, damping]. */
const OUT: [number, number] = [320, 36]; // bubbles flying out: damped so they land without wobbling (2026-12-28; the token was 230 15)
const IN: [number, number] = [520, 34]; // bubbles returning
const RELEASE: [number, number] = [300, 12]; // snap back after a drag
const PILL: [number, number] = [260, 17]; // + stretching into the status pill
const STAGGER = 0.045; // s between bubbles
/** Room for the bubbles to the left of and above the + (the layers are drawn from here). */
const BOX = 260;

export type GooItem = { label: string; icon: string };
export type Goo = {
  /** Show a short status in place of the + (html), or go back to the + with null. */
  setPill: (html: string | null) => void;
  /** A panel is open: the + stays an × and closes it (design "Tools", 2026-12-28). */
  setActive: (on: boolean) => void;
  close: () => void;
  destroy: () => void;
};

const svg = (paths: string, width = 1.9) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export function createGoo(
  root: HTMLElement,
  items: GooItem[],
  onPick: (index: number) => void,
  onOpenChange: (open: boolean) => void,
  onDismiss: () => void,
): Goo {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // sizes come from tools.css (--goo-main, --goo-bubble, --goo-radius) so the phone layout can use smaller ones (2026-12-28)
  const css = getComputedStyle(root);
  const px = (name: string, fallback: number) => parseFloat(css.getPropertyValue(name)) || fallback;
  const MAIN = px('--goo-main', 56); // the +
  const BUBBLE = px('--goo-bubble', 52);
  const RADIUS = px('--goo-radius', 92); // bubble distance from the +
  const S = (x: number, k = 400, c = 30): Spring => ({ x, v: 0, t: x, k, c });
  // with reduced motion every spring is critically damped: it still moves, but never overshoots
  const tune = (s: Spring, k: number, c: number) => {
    s.k = k;
    s.c = reduce ? 2 * Math.sqrt(k) : c;
  };
  const step = (s: Spring, dt: number) => {
    const a = -s.k * (s.x - s.t) - s.c * s.v;
    s.v += a * dt;
    s.x += s.v * dt;
  };
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

  const layer = document.createElement('div');
  layer.className = 'goo-layer';
  const ui = document.createElement('div');
  ui.className = 'goo-ui';
  root.append(layer, ui);

  // bottom-right corner (design "Tools", 2026-12-28): the first bubble straight up, the second to the left
  const angles = [-90, 180];
  const home = items.map((_, i) => {
    const a = ((angles[i] ?? -135) * Math.PI) / 180;
    return { x: Math.cos(a) * RADIUS, y: Math.sin(a) * RADIUS };
  });

  const mainBlob = document.createElement('div');
  mainBlob.className = 'goo-blob';
  mainBlob.style.height = `${MAIN}px`;
  const mainBtn = document.createElement('button');
  mainBtn.type = 'button';
  mainBtn.className = 'goo-btn goo-main';
  mainBtn.setAttribute('aria-label', 'เครื่องมือซ้อม: ตั้งสายกีตาร์ และเมโทรนอม');
  mainBtn.setAttribute('aria-expanded', 'false');
  mainBtn.dataset.testid = 'tools-fab';
  mainBtn.innerHTML = `<span class="goo-plus">${svg('<path d="M12 5v14M5 12h14"/>', 2.4)}</span><span class="goo-pill"></span>`;
  const plus = mainBtn.querySelector<HTMLElement>('.goo-plus')!;
  const pillEl = mainBtn.querySelector<HTMLElement>('.goo-pill')!;
  const main = { sc: S(1, 520, 16), w: S(MAIN, 300, 20), rot: S(0, 320, 20) };

  type Bubble = {
    blob: HTMLDivElement;
    btn: HTMLButtonElement;
    x: Spring;
    y: Spring;
    s: Spring;
    pending: { t: number; pos: { x: number; y: number }; k: number; c: number } | null;
    drag: { id: number; x0: number; y0: number; live: boolean } | null;
  };
  const bubs: Bubble[] = items.map(({ label, icon }) => {
    const blob = document.createElement('div');
    blob.className = 'goo-blob goo-blob-bub';
    blob.style.width = blob.style.height = `${BUBBLE}px`;
    layer.appendChild(blob);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'goo-btn goo-bub';
    btn.setAttribute('aria-label', label);
    btn.tabIndex = -1;
    btn.innerHTML = svg(icon) + `<span class="goo-tip">${label}</span>`;
    ui.appendChild(btn);
    return { blob, btn, x: S(0), y: S(0), s: S(0.5, 420, 22), pending: null, drag: null };
  });
  layer.appendChild(mainBlob);
  ui.appendChild(mainBtn);

  let open = false;
  let active = false;
  let pill: string | null = null;
  let clock = 0;
  const timers: { t: number; fn: () => void }[] = [];
  const after = (sec: number, fn: () => void) => timers.push({ t: sec, fn });
  const sendTo = (b: Bubble, delay: number, pos: { x: number; y: number }, [k, c]: [number, number]) => {
    b.pending = { t: delay, pos, k, c };
  };

  function setOpen(v: boolean) {
    if (v === open) return;
    open = v;
    root.classList.toggle('open', v);
    mainBtn.setAttribute('aria-expanded', String(v));
    if (v) showPill(null);
    main.rot.t = v || active ? 135 : 0;
    main.sc.v -= v ? 3 : 1.6;
    bubs.forEach((b, i) => {
      b.btn.tabIndex = v ? 0 : -1;
      if (v) {
        sendTo(b, i * STAGGER, home[i], OUT);
        b.s.t = 1;
        tune(b.s, 300, 35); // grow in without bouncing
      } else {
        sendTo(b, (bubs.length - 1 - i) * STAGGER * 0.66, { x: 0, y: 0 }, IN);
        b.s.t = 0.5;
        tune(b.s, 420, 30);
        b.btn.classList.remove('hover');
      }
    });
    onOpenChange(v);
  }

  /** Stretch the + into a pill with `html`, or shrink back to the + (null). Only while the menu is closed. */
  function showPill(html: string | null) {
    if (html && !open) {
      pillEl.innerHTML = html;
      pillEl.style.position = 'absolute';
      const w = pillEl.scrollWidth;
      pillEl.style.position = '';
      mainBtn.classList.add('has-pill');
      tune(main.w, ...PILL);
      main.w.t = w + 44;
      if (pill === null) main.sc.v -= 2;
    } else if (mainBtn.classList.contains('has-pill')) {
      mainBtn.classList.remove('has-pill');
      tune(main.w, 320, 22);
      main.w.t = MAIN;
      main.sc.v -= 1.5;
    }
  }

  const ac = new AbortController();
  const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window | Document, type: K, fn: (e: HTMLElementEventMap[K]) => void) =>
    el.addEventListener(type, fn as EventListener, { signal: ac.signal });

  on(mainBtn, 'click', (e) => {
    e.stopPropagation();
    if (active && !open) return onDismiss(); // the × of an open panel closes the panel
    setOpen(!open);
    if (!open) after(0.05, () => showPill(pill));
  });

  // a pulled bubble stretches like rubber and springs back
  const band = (r: number, d = 70) => d * (1 - 1 / ((r * 0.55) / d + 1));
  bubs.forEach((b, i) => {
    const btn = b.btn;
    const pick = () => {
      after(0.08, () => setOpen(false));
      after(0.2, () => onPick(i));
    };
    on(btn, 'pointerenter', () => {
      if (!open) return;
      btn.classList.add('hover');
      b.s.t = 1.14;
      tune(b.s, 500, 18);
    });
    on(btn, 'pointerleave', () => {
      btn.classList.remove('hover');
      if (open && !b.drag) b.s.t = 1;
    });
    on(btn, 'pointerdown', (e) => {
      if (!open) return;
      b.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, live: false };
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // some browsers refuse capture for synthetic events
      }
      b.s.t = 0.92;
    });
    on(btn, 'pointermove', (e) => {
      const d = b.drag;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x0;
      const dy = e.clientY - d.y0;
      const r = Math.hypot(dx, dy);
      if (!d.live && r > 4) {
        d.live = true;
        b.s.t = 1.08;
        btn.classList.remove('hover');
      }
      if (!d.live) return;
      const k = band(r) / (r || 1);
      b.pending = null;
      tune(b.x, 900, 50);
      tune(b.y, 900, 50);
      b.x.t = home[i].x + dx * k;
      b.y.t = home[i].y + dy * k;
    });
    const up = (e: PointerEvent) => {
      const d = b.drag;
      if (!d || d.id !== e.pointerId) return;
      b.drag = null;
      if (d.live) {
        tune(b.x, ...RELEASE);
        tune(b.y, ...RELEASE);
        b.x.t = home[i].x;
        b.y.t = home[i].y;
        b.s.t = 1;
      } else if (e.type === 'pointerup') {
        b.s.t = 1;
        b.s.v += 4;
        pick();
      }
    };
    on(btn, 'pointerup', up);
    on(btn, 'pointercancel', up);
    // keyboard: Enter / Space pick (a pointer pick is handled on pointerup, so plain clicks are ignored)
    on(btn, 'keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pick();
      }
    });
    on(btn, 'click', (e) => e.stopPropagation());
  });

  on(document, 'click', (e) => {
    if (open && !root.contains(e.target as Node)) setOpen(false);
  });
  on(window, 'keydown', (e) => {
    if (e.key === 'Escape' && open) {
      setOpen(false);
      mainBtn.focus();
    }
  });

  let raf = 0;
  let last = performance.now();
  const frame = (dt: number) => {
    clock += dt;
    bubs.forEach((b) => {
      if (b.pending && (b.pending.t -= dt) <= 0) {
        const p = b.pending;
        b.pending = null;
        tune(b.x, p.k, p.c);
        tune(b.y, p.k, p.c);
        b.x.t = p.pos.x;
        b.y.t = p.pos.y;
      }
      step(b.x, dt);
      step(b.y, dt);
      step(b.s, dt);
    });
    step(main.sc, dt);
    step(main.w, dt);
    step(main.rot, dt);
  };
  const render = () => {
    // the + breathes slightly while it waits
    const breathe = !open && !mainBtn.classList.contains('has-pill') && !reduce ? Math.sin(clock * 2.2) * 0.015 : 0;
    const w = main.w.x;
    const s = main.sc.x + breathe;
    // the right edge stays put, so a pill grows to the left
    const mt = `translate(${BOX - w + MAIN / 2}px,${BOX - MAIN / 2}px) scale(${s})`;
    for (const el of [mainBlob, mainBtn]) {
      el.style.width = `${w}px`;
      el.style.transform = mt;
      el.style.transformOrigin = `${w - MAIN / 2}px 50%`;
    }
    plus.style.transform = `rotate(${main.rot.x}deg)`;
    bubs.forEach((b) => {
      const x = BOX + b.x.x - BUBBLE / 2;
      const y = BOX + b.y.x - BUBBLE / 2;
      const sc = b.s.x;
      // squash and stretch along the direction of travel
      const sp = Math.hypot(b.x.v, b.y.v);
      const st = 1 + Math.min(sp / 2600, 0.32);
      const a = Math.atan2(b.y.v, b.x.v);
      b.blob.style.transform = `translate(${x}px,${y}px) rotate(${a}rad) scale(${sc * st},${sc / st})`;
      b.btn.style.transform = `translate(${x}px,${y}px) scale(${sc})`;
      b.btn.style.opacity = String(clamp((Math.hypot(b.x.x, b.y.x) - 18) / 40, 0, 1));
      b.btn.style.pointerEvents = open ? 'auto' : 'none';
    });
  };
  const loop = (now: number) => {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= dt) <= 0) timers.splice(i, 1)[0].fn();
    for (let k = 0; k < 4; k++) frame(dt / 4);
    render();
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    setPill(html) {
      pill = html;
      showPill(html);
    },
    setActive(on) {
      active = on;
      mainBtn.setAttribute('aria-label', on ? 'ปิดเครื่องมือ' : 'เครื่องมือซ้อม: ตั้งสายกีตาร์ และเมโทรนอม');
      if (!open) main.rot.t = on ? 135 : 0;
    },
    close: () => setOpen(false),
    destroy() {
      cancelAnimationFrame(raf);
      ac.abort();
      layer.remove();
      ui.remove();
    },
  };
}
