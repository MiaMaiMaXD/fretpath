'use client';

import { useRef, useState } from 'react';
import { MetronomeInfo, TEMPO_GUIDE } from '@/components/practice/MetronomeInfo';
import { useMetronome } from '@/components/practice/PracticeSession';
import { MAX_BPM, MIN_BPM } from '@/lib/audio/metronome';

const STEP = 5;

const TEMPOS = TEMPO_GUIDE.map((t) => ({ bpm: t.bpm, label: t.name }));

/** Stage metronome on /practice; the engine lives in PracticeSessionProvider, shared with the + button on every page. */
export function Metronome() {
  const { supported, bpm, setBpm, running, beat, beatsPerBar, start, stop } = useMetronome();
  const [draft, setDraft] = useState(String(bpm));
  // keep the text box in step when the tempo changes elsewhere (buttons, slider, the + button)
  const [shown, setShown] = useState(bpm);
  const [info, setInfo] = useState(false);
  // a pointing hint on every visit, until the guide is opened or the hint is closed (like the practical quiz, 2026-12-25)
  const [seen, setSeen] = useState(false);
  const infoRef = useRef<HTMLButtonElement>(null);
  if (shown !== bpm) {
    setShown(bpm);
    setDraft(String(bpm));
  }

  function commit(n: number) {
    setDraft(String(setBpm(n)));
  }

  return (
    <section aria-label="เมโทรนอม" className={`stage-metro${running ? ' is-running' : ''}`}>
      <div className="metro-top">
        <div className="metro-title">
          <p className="kicker">เมโทรนอม</p>
          <span className="metro-info-wrap">
          <button
            ref={infoRef}
            type="button"
            className={`metro-info-btn${seen ? '' : ' pulse'}`}
            aria-label="วิธีใช้เมโทรนอม"
            aria-haspopup="dialog"
            aria-expanded={info}
            aria-describedby={seen ? undefined : 'metro-info-hint'}
            onClick={() => {
              setSeen(true);
              setInfo(true);
            }}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path d="M12 11v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <circle cx="12" cy="7.6" r="1.2" fill="currentColor" />
            </svg>
          </button>
          {!seen ? (
            <span className="metro-info-hint" id="metro-info-hint" role="note">
              <span>กดดูวิธีใช้เมโทรนอมตรงนี้</span>
              <button type="button" className="metro-info-hint-x" aria-label="ปิดคำแนะนำ" onClick={() => setSeen(true)}>
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                </svg>
              </button>
            </span>
          ) : null}
          </span>
        </div>
        {running ? (
          <button type="button" className="metro-toggle on" onClick={stop}>
            หยุดเสียงเคาะ
          </button>
        ) : (
          <button type="button" className="metro-toggle" disabled={!supported} onClick={start}>
            เปิดเสียงเคาะ
          </button>
        )}
      </div>

      <div className="pulse">
        <label className={`ring${beat === 0 ? ' hit' : ''}`}>
          <span className="sr-only">จังหวะ (BPM)</span>
          <input
            type="number"
            min={MIN_BPM}
            max={MAX_BPM}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              const n = e.target.valueAsNumber;
              if (Number.isFinite(n)) {
                const v = setBpm(n);
                setShown(v);
              }
            }}
            onBlur={() => commit(Number(draft))}
          />
          <small aria-hidden="true">BPM</small>
        </label>
        <div className="beat-bars" aria-hidden="true">
          {Array.from({ length: beatsPerBar }, (_, i) => (
            <span key={i} className={`${i === 0 ? 'accent' : ''}${beat === i ? ' lit' : ''}`} />
          ))}
        </div>
      </div>

      <div className="metro-slider">
        <button type="button" className="step" aria-label={`ลดจังหวะ ${STEP} BPM`} onClick={() => commit(bpm - STEP)} disabled={bpm <= MIN_BPM}>
          −
        </button>
        <input
          type="range"
          className="metro-range"
          aria-label="จังหวะ (BPM)"
          min={MIN_BPM}
          max={MAX_BPM}
          value={bpm}
          style={{ '--fill': `${((bpm - MIN_BPM) / (MAX_BPM - MIN_BPM)) * 100}%` } as React.CSSProperties}
          onChange={(e) => commit(Number(e.target.value))}
        />
        <button type="button" className="step" aria-label={`เพิ่มจังหวะ ${STEP} BPM`} onClick={() => commit(bpm + STEP)} disabled={bpm >= MAX_BPM}>
          +
        </button>
      </div>

      <div className="tempos" role="group" aria-label="ความเร็วสำเร็จรูป">
        {TEMPOS.map((t) => (
          // only the number shows (design 2026-12-06); the label stays for screen readers
          <button key={t.bpm} type="button" aria-pressed={bpm === t.bpm} aria-label={`${t.bpm} BPM ${t.label}`} onClick={() => commit(t.bpm)}>
            {t.bpm}
          </button>
        ))}
      </div>
      {!supported ? <p role="status" className="no-audio">เบราว์เซอร์นี้เล่นเสียงไม่ได้</p> : null}
      {info ? (
        <MetronomeInfo
          step={STEP}
          onClose={() => {
            setInfo(false);
            infoRef.current?.focus();
          }}
        />
      ) : null}
    </section>
  );
}
