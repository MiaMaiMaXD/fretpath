'use client';

import { useEffect, useRef, useState } from 'react';
import { detectPitch, hzToMidi, midiName } from '@/lib/audio/detect';
import { getAudioContext } from '@/lib/audio/strings';
import { ToolPanel } from './ToolPanel';

const TUNER_ICON = '<path d="M4 16a8 8 0 0 1 16 0"/><path d="M12 16l4-5"/><circle cx="12" cy="16" r="1.2" fill="currentColor"/>';

/** Standard tuning, thick to thin. */
const STRINGS = [
  { string: 6, note: 'E', octave: 2, hz: 82.41 },
  { string: 5, note: 'A', octave: 2, hz: 110.0 },
  { string: 4, note: 'D', octave: 3, hz: 146.83 },
  { string: 3, note: 'G', octave: 3, hz: 196.0 },
  { string: 2, note: 'B', octave: 3, hz: 246.94 },
  { string: 1, note: 'E', octave: 4, hz: 329.63 },
] as const;

/** Within this many cents counts as in tune. */
const IN_TUNE = 5;
/** Further than this from every open string: not an open string, so the tuner names the note it hears instead. */
const FAR = 100;
const FFT = 4096;
/** quieter than this (RMS) is treated as silence */
const GATE = 0.008;

const AUDIO: MediaStreamConstraints = {
  // the browser's voice processing would bend the guitar's pitch: switch it off
  audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
};

type Reading = { index: number; hz: number; cents: number } | null;

const cents = (hz: number, target: number) => 1200 * Math.log2(hz / target);
/** In auto mode the string whose open note is closest (in cents) to what is heard. */
function nearest(hz: number): number {
  let best = 0;
  STRINGS.forEach((s, i) => {
    if (Math.abs(cents(hz, s.hz)) < Math.abs(cents(hz, STRINGS[best].hz))) best = i;
  });
  return best;
}

/**
 * Guitar tuner (2026-12-24): listens through the microphone, finds the pitch with the same detector as the practical
 * quiz (YIN), and shows how far the string is from standard tuning. "ฟังอัตโนมัติ" picks the closest string;
 * "เลือกสายเอง" always measures against the chosen one.
 */
export function TunerPanel({ onClose, onOpen }: { onClose: () => void; onOpen: () => void }) {
  const [mode, setMode] = useState<'auto' | 'pick'>('auto');
  const [picked, setPicked] = useState(1);
  const [reading, setReading] = useState<Reading>(null);
  const [done, setDone] = useState<Set<number>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const modeRef = useRef(mode);
  const pickedRef = useRef(picked);
  useEffect(() => {
    modeRef.current = mode;
    pickedRef.current = picked;
  }, [mode, picked]);

  const onOpenRef = useRef(onOpen);
  useEffect(() => {
    onOpenRef.current();
  }, []);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let timer: number | null = null;
    let cancelled = false;
    const recent: number[] = [];
    (async () => {
      const ctx = getAudioContext();
      if (!ctx || !navigator.mediaDevices?.getUserMedia) {
        setError('เบราว์เซอร์นี้ใช้ไมโครโฟนไม่ได้ (ต้องเปิดเว็บผ่าน https)');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia(AUDIO);
      } catch {
        setError('ใช้ไมโครโฟนไม่ได้ กด “อนุญาต” ให้เว็บใช้ไมค์ แล้วเปิดจูนเนอร์ใหม่');
        return;
      }
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = FFT;
      source.connect(analyser);
      setListening(true);
      const buf = new Float32Array(FFT);
      timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += v * v;
        if (Math.sqrt(sum / buf.length) < GATE) {
          recent.length = 0;
          return; // silence: keep showing the last reading
        }
        const p = detectPitch(buf, ctx.sampleRate);
        if (!p || p.clarity < 0.85 || p.hz < 70 || p.hz > 420) return;
        // the median of the last few readings keeps the needle from jumping
        recent.push(p.hz);
        if (recent.length > 5) recent.shift();
        const hz = [...recent].sort((a, b) => a - b)[Math.floor(recent.length / 2)];
        const index = modeRef.current === 'auto' ? nearest(hz) : pickedRef.current;
        const c = cents(hz, STRINGS[index].hz);
        setReading({ index, hz, cents: c });
        if (Math.abs(c) <= IN_TUNE) setDone((d) => (d.has(index) ? d : new Set(d).add(index)));
      }, 80);
    })();
    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
      source?.disconnect();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const shown = reading ?? null;
  const target = STRINGS[shown?.index ?? (mode === 'pick' ? picked : 1)];
  // auto mode, and the note is far from every open string (a fretted note, a voice…): name what is heard
  const far = Boolean(shown) && mode === 'auto' && Math.abs(shown!.cents) > FAR;
  const heard = shown ? midiName(Math.round(hzToMidi(shown.hz))) : '';
  // the needle stops at the end of the dial, and rests in the middle while the note is not an open string
  const c = shown && !far ? Math.max(-50, Math.min(50, shown.cents)) : 0;
  const status = !shown
    ? { cls: '', text: listening ? 'ดีดสายเปล่าทีละเส้น แล้วดูเข็ม' : 'กำลังเปิดไมโครโฟน…' }
    : far
      ? { cls: 'off', text: `ได้ยินโน้ต ${heard} · ดีดสายเปล่า (ไม่กดนิ้ว) ทีละเส้น` }
      : Math.abs(shown.cents) <= IN_TUNE
      ? { cls: 'ok', text: 'ตรงแล้ว! ดีดสายถัดไปได้เลย' }
      : shown.cents < 0
        ? { cls: 'off', text: 'ต่ำไป · ขันลูกบิดให้สายตึงขึ้น' }
        : { cls: 'off', text: 'สูงไป · คลายลูกบิดให้สายหย่อนลง' };

  return (
    <ToolPanel title="จูนเนอร์" icon={TUNER_ICON} onClose={onClose} testId="tool-tuner">
      <div className="tool-seg" role="group" aria-label="วิธีหาสาย">
        <button type="button" className={mode === 'auto' ? 'on' : ''} aria-pressed={mode === 'auto'} onClick={() => setMode('auto')}>
          ฟังอัตโนมัติ
        </button>
        <button type="button" className={mode === 'pick' ? 'on' : ''} aria-pressed={mode === 'pick'} onClick={() => setMode('pick')}>
          เลือกสายเอง
        </button>
      </div>
      <svg className="tn-gauge" viewBox="0 0 300 160" aria-hidden="true">
        <path d="M40 150 A110 110 0 0 1 260 150" fill="none" stroke="#2a3a5a" strokeWidth="14" strokeLinecap="round" />
        <path d="M137 41 A110 110 0 0 1 163 41" fill="none" stroke="#10b981" strokeWidth="14" strokeLinecap="round" />
        {Array.from({ length: 11 }, (_, i) => {
          const a = ((-90 + i * 18) * Math.PI) / 180;
          const r1 = i % 5 ? 94 : 88;
          return <line key={i} x1={150 + Math.sin(a) * r1} y1={150 - Math.cos(a) * r1} x2={150 + Math.sin(a) * 100} y2={150 - Math.cos(a) * 100} stroke="#475569" strokeWidth="2" />;
        })}
        <g fill="#94a3b8" fontSize="12" textAnchor="middle">
          <text x="32" y="156">−50</text>
          <text x="150" y="28">0</text>
          <text x="268" y="156">+50</text>
        </g>
        <g className="tn-needle" style={{ transform: `rotate(${c * 1.8}deg)` }}>
          <line x1="150" y1="150" x2="150" y2="52" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
          <circle cx="150" cy="150" r="9" fill="#fff" />
        </g>
      </svg>
      <p className="tn-note" data-testid="tuner-note">
        {far ? (
          <b>{heard.replace(/\d+$/, '')}<sub>{heard.match(/\d+$/)?.[0]}</sub></b>
        ) : (
          <b>
            {target.note}
            <sub>{target.octave}</sub>
          </b>
        )}
        <span>{shown ? `${shown.hz.toFixed(1)} Hz · ${shown.cents > 0 ? '+' : shown.cents < 0 ? '−' : ''}${Math.abs(Math.round(shown.cents))} cents` : `เป้าหมาย ${target.hz} Hz`}</span>
      </p>
      <p className={`tn-status ${status.cls}`} role="status">
        {status.text}
      </p>
      <div className="tn-strings" role="group" aria-label="สายกีตาร์">
        {STRINGS.map((s, i) => (
          <button
            key={s.string}
            type="button"
            className={`${(far ? -1 : (shown?.index ?? (mode === 'pick' ? picked : -1))) === i ? 'on' : ''} ${done.has(i) ? 'done' : ''}`}
            aria-pressed={mode === 'pick' ? picked === i : undefined}
            aria-label={`สาย ${s.string} (${s.note})${done.has(i) ? ' ตรงแล้ว' : ''}`}
            onClick={() => {
              setMode('pick');
              setPicked(i);
              setReading(null);
            }}
          >
            <b>{s.note}</b>
            <small>สาย {s.string}</small>
          </button>
        ))}
      </div>
      {error ? (
        <p className="tool-note err" role="alert">
          {error}
        </p>
      ) : (
        <p className="tool-note">
          <i className={listening ? 'live' : ''} aria-hidden="true" />
          {listening ? 'กำลังฟังจากไมโครโฟน เสียงไม่ถูกส่งออกไปไหน' : 'ขออนุญาตใช้ไมโครโฟน…'}
        </p>
      )}
    </ToolPanel>
  );
}
