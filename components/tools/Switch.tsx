'use client';

import { useEffect, useRef } from 'react';

type Spring = { x: number; v: number; t: number; k: number; c: number };

/**
 * Toggle switch (DesignBookmark "Toggle Switch", rebuilt 2026-12-28 with the same springs): the knob stretches toward
 * where it is going, then lands with a small bounce and rounds back up while the track fills with colour.
 * Position spring 320 / 18, stretch spring 300 / 20, kicked with v = 60 on every flip.
 */
export function Switch({ checked, onChange, label, testId }: { checked: boolean; onChange: (on: boolean) => void; label: string; testId?: string }) {
  const btn = useRef<HTMLButtonElement>(null);
  const knob = useRef<HTMLElement>(null);
  const springs = useRef<{ p: Spring; w: Spring } | null>(null);

  // springs start where the switch already is, so the first paint does not animate
  if (springs.current === null) springs.current = { p: { x: checked ? 1 : 0, v: 0, t: checked ? 1 : 0, k: 320, c: 18 }, w: { x: 0, v: 0, t: 0, k: 300, c: 20 } };

  useEffect(() => {
    const s = springs.current!;
    if (s.p.t === (checked ? 1 : 0)) return;
    s.p.t = checked ? 1 : 0;
    s.w.t = 0;
    s.w.v = 60;
  }, [checked]);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const s = springs.current!;
    // with reduced motion both springs are critically damped: no stretch overshoot, no bounce
    if (reduce) {
      s.p.c = 2 * Math.sqrt(s.p.k);
      s.w.c = 2 * Math.sqrt(s.w.k);
    }
    const step = (sp: Spring, dt: number) => {
      const a = -sp.k * (sp.x - sp.t) - sp.c * sp.v;
      sp.v += a * dt;
      sp.x += sp.v * dt;
    };
    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      for (let k = 0; k < 4; k++) {
        step(s.p, dt / 4);
        step(s.w, dt / 4);
      }
      const on = s.p.t === 1;
      const grow = (reduce ? 0 : clamp(s.w.x, 0, 1)) * 10;
      const x = s.p.x * 20;
      const p = clamp(s.p.x, 0, 1);
      if (knob.current) {
        knob.current.style.width = `${(26 + grow).toFixed(2)}px`;
        // the edge in front leads: when switching on, the knob grows to the right and its left edge catches up
        knob.current.style.transform = `translateX(${(on ? x - grow * p : x).toFixed(2)}px)`;
      }
      if (btn.current) btn.current.style.background = `color-mix(in srgb, #10b981 ${(p * 100).toFixed(1)}%, #475569)`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <button
      ref={btn}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="fp-switch"
      data-testid={testId}
      onClick={() => onChange(!checked)}
    >
      <i ref={knob} aria-hidden="true" />
    </button>
  );
}
