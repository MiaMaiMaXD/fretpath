'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useMetronome, type BeatsPerBar } from '@/components/practice/PracticeSession';
import { MAX_BPM, MIN_BPM } from '@/lib/audio/metronome';
import { createGoo, type Goo } from './goo';
import { ToolPanel } from './ToolPanel';
import { TunerPanel } from './TunerPanel';
import './tools.css';

const METRO_ICON = '<path d="M8 21h8l-2.6-16h-2.8z"/><path d="M12 15l5-8"/>';
const TUNER_ICON = '<path d="M4 16a8 8 0 0 1 16 0"/><path d="M12 16l4-5"/><circle cx="12" cy="16" r="1.2" fill="currentColor"/>';

type Panel = 'metronome' | 'tuner' | null;

/**
 * The + button at the bottom right of every learner page (2026-12-24, replacing the floating practice timer).
 * It pours out two bubbles: เมโทรนอม and จูนเนอร์. While the metronome clicks and no panel is open, the + shows
 * "● 80 BPM" so the learner knows it is still on; tapping it opens the menu again.
 */
export function ToolsFab() {
  const root = useRef<HTMLDivElement>(null);
  const goo = useRef<Goo | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const metro = useMetronome();
  // not on admin pages (2026-12-25): they are not for practising, and on phones the + covered the page list
  const hidden = usePathname().startsWith('/admin');
  const { running, stop } = metro;

  // entering admin with the metronome on: stop it, since there is no + to turn it off there
  useEffect(() => {
    if (hidden && running) stop();
  }, [hidden, running, stop]);

  useEffect(() => {
    if (hidden || !root.current) return;
    const g = createGoo(
      root.current,
      [
        { label: 'เมโทรนอม', icon: METRO_ICON },
        { label: 'จูนเนอร์', icon: TUNER_ICON },
      ],
      (i) => setPanel(i === 0 ? 'metronome' : 'tuner'),
      (open) => {
        if (open) setPanel(null);
      },
    );
    goo.current = g;
    return () => {
      g.destroy();
      goo.current = null;
    };
  }, [hidden]);

  // the + turns into a BPM pill while the metronome runs with no panel open
  useEffect(() => {
    const beat = Math.round(60000 / metro.bpm);
    goo.current?.setPill(metro.running && panel === null ? `<span class="goo-dot" style="--beat:${beat}ms"></span>${metro.bpm} BPM` : null);
  }, [metro.running, metro.bpm, panel]);

  if (hidden) return null;
  return (
    <>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
        <filter id="fp-goo" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="b" />
          <feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" result="g" />
          <feComposite in="SourceGraphic" in2="g" operator="atop" />
        </filter>
      </svg>
      {panel === 'metronome' ? <MetronomePanel onClose={() => setPanel(null)} /> : null}
      {panel === 'tuner' ? (
        <TunerPanel
          onClose={() => setPanel(null)}
          // the clicks would reach the microphone: tuning and the metronome do not go together
          onOpen={() => metro.stop()}
        />
      ) : null}
      <div className="goo" ref={root} />
    </>
  );
}

const TEMPO_NAMES: [number, string][] = [
  [70, 'ช้า · เหมาะฝึกจับคอร์ดใหม่'],
  [100, 'ปานกลาง · เหมาะฝึกเปลี่ยนคอร์ด'],
  [130, 'เร็วขึ้น · เพลงจังหวะสนุก'],
  [Infinity, 'เร็ว · ท้าทายความแม่น'],
];
const PRESETS = [60, 80, 100, 120];

function MetronomePanel({ onClose }: { onClose: () => void }) {
  const { supported, bpm, setBpm, running, beat, beatsPerBar, setBeatsPerBar, start, stop } = useMetronome();
  const taps = useRef<number[]>([]);
  const name = TEMPO_NAMES.find(([max]) => bpm < max)![1];

  function tap() {
    const now = performance.now();
    const t = taps.current;
    if (t.length && now - t[t.length - 1] > 2000) t.length = 0;
    t.push(now);
    if (t.length > 6) t.shift();
    if (t.length >= 2) setBpm(60000 / ((t[t.length - 1] - t[0]) / (t.length - 1)));
  }

  return (
    <ToolPanel title="เมโทรนอม" icon={METRO_ICON} onClose={onClose} testId="tool-metronome">
      <div className="mt-bpm">
        <button type="button" className="mt-round" onClick={() => setBpm(bpm - 5)} disabled={bpm <= MIN_BPM} aria-label="ลด 5 BPM">
          −
        </button>
        <p className="mt-num" aria-live="polite">
          <b data-testid="tool-bpm">{bpm}</b>
          <small>BPM</small>
        </p>
        <button type="button" className="mt-round" onClick={() => setBpm(bpm + 5)} disabled={bpm >= MAX_BPM} aria-label="เพิ่ม 5 BPM">
          +
        </button>
      </div>
      <p className="mt-name">{name}</p>
      <input type="range" className="mt-range" min={MIN_BPM} max={MAX_BPM} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} aria-label="ความเร็ว (BPM)" />
      <div className="mt-beats" aria-hidden="true">
        {Array.from({ length: beatsPerBar }, (_, i) => (
          <i key={i} className={`${i === 0 ? 'first' : ''} ${running && beat === i ? 'hit' : ''}`} />
        ))}
      </div>
      <p className="tool-lbl" id="mt-sig">
        จังหวะต่อห้อง
      </p>
      <div className="tool-seg" role="group" aria-labelledby="mt-sig">
        {([2, 3, 4] as BeatsPerBar[]).map((n) => (
          <button key={n} type="button" className={beatsPerBar === n ? 'on' : ''} aria-pressed={beatsPerBar === n} onClick={() => setBeatsPerBar(n)}>
            {n}/4
          </button>
        ))}
      </div>
      <p className="tool-lbl">ทางลัด</p>
      <div className="mt-row">
        <button type="button" className="tool-ghost" onClick={tap}>
          แตะตามจังหวะ (Tap)
        </button>
        <button type="button" className="tool-ghost" onClick={() => setBpm(PRESETS[(PRESETS.indexOf(bpm) + 1) % PRESETS.length])}>
          60 · 80 · 100 · 120
        </button>
      </div>
      {supported ? (
        <button type="button" className={`tool-go${running ? ' stop' : ''}`} onClick={running ? stop : start}>
          {running ? 'หยุดเคาะ' : 'เริ่มเคาะ'}
        </button>
      ) : (
        <p className="tool-note">เบราว์เซอร์นี้เล่นเสียงไม่ได้</p>
      )}
    </ToolPanel>
  );
}
