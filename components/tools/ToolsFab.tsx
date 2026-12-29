'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useMetronome, type BeatsPerBar } from '@/components/practice/PracticeSession';
import { accentOf, MAX_BPM, MIN_BPM } from '@/lib/audio/metronome';
import { createGoo, type Goo } from './goo';
import { METRO_ICON, ToolPanel, TUNER_ICON } from './ToolPanel';
import { TunerPanel } from './TunerPanel';
import './tools.css';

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
      // design "Tools" (2026-12-28): ตั้งสายกีตาร์ straight above the +, เมโทรนอม to its left
      [
        { label: 'ตั้งสายกีตาร์', icon: TUNER_ICON },
        { label: 'เมโทรนอม', icon: METRO_ICON },
      ],
      (i) => setPanel(i === 0 ? 'tuner' : 'metronome'),
      (open) => {
        if (open) setPanel(null);
      },
      () => setPanel(null),
    );
    goo.current = g;
    return () => {
      g.destroy();
      goo.current = null;
    };
  }, [hidden]);

  // while a panel is open the + is an × that closes it
  useEffect(() => {
    goo.current?.setActive(panel !== null);
  }, [panel]);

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

/** What each speed suits, as in "ข้อควรรู้ของเมโทรนอม" (design "Tools", 2026-12-28). */
const METERS: [BeatsPerBar, string][] = [
  [2, '2/4'],
  [3, '3/4'],
  [4, '4/4'],
  [6, '6/8'],
];

const TEMPO_NAMES: [number, string][] = [
  [70, 'ช้า · เหมาะฝึกจับจังหวะ'],
  [90, 'ปานกลาง · เหมาะฝึกเปลี่ยนคอร์ด'],
  [110, 'ปานกลางค่อนข้างเร็ว · เหมาะฝึกดีดต่อเนื่อง'],
  [Infinity, 'เร็ว · เหมาะฝึกความคล่องตัว'],
];
const PRESETS = [60, 80, 100, 120];

function MetronomePanel({ onClose }: { onClose: () => void }) {
  const { supported, bpm, setBpm, running, beat, beatsPerBar, setBeatsPerBar, start, stop } = useMetronome();
  const name = TEMPO_NAMES.find(([max]) => bpm < max)![1];
  // the yellow square is the beat being played; at rest it marks the first beat of the bar
  const lit = running && beat >= 0 ? beat : 0;

  return (
    <ToolPanel title="เมโทรนอม" icon={METRO_ICON} onClose={onClose} testId="tool-metronome" guide={{ title: 'ข้อควรรู้ของเมโทรนอม', cards: <MetronomeGuideCards /> }}>
      <div className="mt-bpm">
        <button type="button" className="mt-round" onClick={() => setBpm(bpm - 5)} disabled={bpm <= MIN_BPM} aria-label="ลด 5 BPM">
          <Minus />
        </button>
        <p className="mt-num" aria-live="polite">
          <b data-testid="tool-bpm">{bpm}</b>
          <small>BPM</small>
        </p>
        <button type="button" className="mt-round" onClick={() => setBpm(bpm + 5)} disabled={bpm >= MAX_BPM} aria-label="เพิ่ม 5 BPM">
          <Plus />
        </button>
      </div>
      <p className="mt-name">{name}</p>
      {/* balanced layout (2026-12-28): each control gets a small label row, the values sit on the right */}
      {/* time signature (2026-12-28): 6/8 is six beats with the weight on 1 and 4 (lesson 21) */}
      <div className="mt-label">
        <span id="mt-meter">อัตราจังหวะ</span>
      </div>
      <div className="mt-meters" role="radiogroup" aria-labelledby="mt-meter">
        {METERS.map(([n, label]) => (
          <button key={n} type="button" role="radio" aria-checked={beatsPerBar === n} className={beatsPerBar === n ? 'on' : ''} onClick={() => setBeatsPerBar(n)}>
            {label}
          </button>
        ))}
      </div>
      <div className={`mt-beats n${beatsPerBar}`} role="img" aria-label={`${beatsPerBar} จังหวะต่อห้อง${beatsPerBar === 6 ? ' เน้นจังหวะ 1 และ 4' : ''}`} data-testid="tool-beats">
        {Array.from({ length: beatsPerBar }, (_, i) => (
          <i key={i} className={`${i === lit ? 'on' : ''}${accentOf(i, beatsPerBar) > 0 ? ' acc' : ''}`} />
        ))}
      </div>
      <div className="mt-label">
        <span>ความเร็ว</span>
        <span className="mt-ends" aria-hidden="true">
          {MIN_BPM}–{MAX_BPM} BPM
        </span>
      </div>
      <input
        type="range"
        className="mt-range"
        min={MIN_BPM}
        max={MAX_BPM}
        value={bpm}
        style={{ '--fill': `${((bpm - MIN_BPM) / (MAX_BPM - MIN_BPM)) * 100}%` } as React.CSSProperties}
        onChange={(e) => setBpm(Number(e.target.value))}
        aria-label="ความเร็ว (BPM)"
      />
      <div className="mt-presets" role="group" aria-label="ความเร็วแนะนำ">
        {PRESETS.map((p) => (
          <button key={p} type="button" className={bpm === p ? 'on' : ''} aria-pressed={bpm === p} onClick={() => setBpm(p)}>
            {p}
          </button>
        ))}
      </div>
      {supported ? (
        <button type="button" className={`tool-go${running ? ' stop' : ''}`} onClick={running ? stop : start}>
          {running ? 'หยุด' : 'เริ่มเคาะ'}
        </button>
      ) : (
        <p className="tool-note">เบราว์เซอร์นี้เล่นเสียงไม่ได้</p>
      )}
    </ToolPanel>
  );
}

const Minus = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 12h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);
const Plus = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 6v12M6 12h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

/** "ข้อควรรู้ของเมโทรนอม" (design "Tools", 2026-12-28). */
function MetronomeGuideCards() {
  // guide layout from the design "Property 1=Variant3" (2026-12-29); pictures and wording match the metronome as it works now
  return (
    <>
      <li>
        <h3>ปรับความเร็ว (BPM)</h3>
        <div className="tg-art tg-bpm" aria-hidden="true">
          <span className="tg-round">−</span>
          <span className="tg-bpm-n">
            80<small>BPM</small>
          </span>
          <span className="tg-round">+</span>
        </div>
        <p>
          กดปุ่ม <b className="tg-hl">+</b> เพื่อเพิ่มความเร็วทีละ 5 และ
          <br />
          กดปุ่ม <b className="tg-hl">−</b> เพื่อลดทีละ 5 BPM
          <br />
          คือจำนวนจังหวะต่อนาที ยิ่งตัวเลขสูง
          <br />
          เมโทรนอมจะยิ่งเคาะเร็วขึ้น
        </p>
      </li>
      <li>
        <h3>เลือกอัตราจังหวะ</h3>
        <div className="tg-art tg-meter-art" aria-hidden="true">
          <span className="tg-art-label">อัตราจังหวะ</span>
          <span className="tg-meters">
            {METERS.map(([n, label]) => (
              <span key={n} className={n === 4 ? 'on' : ''}>
                {label}
              </span>
            ))}
          </span>
          <span className="tg-beats">
            <i className="on acc" />
            <i />
            <i />
            <i />
          </span>
        </div>
        <p>
          เลือก <b className="tg-hl">2/4, 3/4, 4/4</b> <b>หรือ</b> <b className="tg-hl">6/8</b> ตามเพลง
          <br />
          ไม่แน่ใจให้ใช้ 4/4 ช่องสีเหลืองคือจังหวะที่
          <br />
          กำลังเคาะ จุดสีส้มใต้ช่องคือจังหวะเน้น
          <br />
          (6/8 เน้นจังหวะ 1 และ 4)
        </p>
      </li>
      <li>
        <h3>เลือกความเร็วแนะนำ</h3>
        <div className="tg-art tg-tempo" aria-hidden="true">
          <span className="tg-art-label">
            ความเร็ว<small>40–208 BPM</small>
          </span>
          <span className="tg-slider" />
          <span className="tg-pills">
            {PRESETS.map((p) => (
              <span key={p} className={p === 80 ? 'on' : ''}>
                {p}
              </span>
            ))}
          </span>
        </div>
        <p className="tg-sm">
          เลื่อนแถบหรือกดความเร็วที่เหมาะกับการฝึกได้
          <br />
          ปุ่มที่ตรงกับความเร็วตอนนี้จะเป็นสีส้ม
        </p>
        <dl className="tg-list tg-sm">
          <dt>60</dt>
          <dd>ช้า เหมาะสำหรับฝึกจับจังหวะ</dd>
          <dt>80</dt>
          <dd>ปานกลาง เหมาะสำหรับฝึกเปลี่ยนคอร์ด</dd>
          <dt>100</dt>
          <dd>
            ปานกลางค่อนข้างเร็ว
            <br />
            เหมาะสำหรับฝึกดีดต่อเนื่อง
          </dd>
          <dt>120</dt>
          <dd>เร็ว เหมาะสำหรับฝึกความคล่องตัว</dd>
        </dl>
      </li>
      <li>
        <h3>เริ่มต้นใช้งาน</h3>
        <p>
          กดปุ่ม <b className="tg-hl">“เริ่มเคาะ”</b>เพื่อให้เมโทรนอมเริ่ม
          <br />
          ส่งเสียงตามความเร็ว และอัตราจังหวะ
          <br />
          ที่เลือก แล้วใช้เสียงเคาะเป็นตัวช่วยฝึกดีด
          <br />
          ให้ตรงจังหวะ
        </p>
        <ul className="tg-bullets tg-tight">
          <li>
            กด <b className="tg-stop">“หยุด”</b> เมื่อต้องการให้เงียบ
          </li>
          <li>
            เปลี่ยนหน้าแล้วเมโทรนอมยังเคาะต่อ
            <br />
            ดูความเร็วได้ที่ป้ายข้าง<span className="tg-nowrap">ปุ่ม +</span>
          </li>
        </ul>
      </li>
    </>
  );
}
