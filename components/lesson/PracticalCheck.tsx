'use client';

import { useEffect, useRef, useState } from 'react';
import type { ChordName } from '@/lib/audio/chords';
import { chordStringNotes, midiName } from '@/lib/audio/detect';
import { CUE_MUTE_MS, playChordCue, playStringCue } from '@/lib/audio/cues';
import { getAudioContext } from '@/lib/audio/strings';
import { ChordVerifier, DEFAULT_PARAMS, FFT_SIZE, LEVEL_WINDOW, TICK_MS, playedStrings } from '@/lib/audio/verifier';
import { PracticalGuide } from './PracticalGuide';

/** `wrong.n` counts wrong notes, so the string shakes again when the same one is wrong twice. */
type Check = { step: number; wrong: { string: number; heard: number; expected: number; n: number } | null };
const FRESH: Check = { step: 0, wrong: null };

const GATE_MIN = -60;
const GATE_MAX = -20;
/** "ปรับความไวอัตโนมัติ": wait this long for the room to go quiet, then listen this long (seconds) */
const QUIET_COUNTDOWN = 5;
const MEASURE_SECONDS = 5;
/** the gate is set this far above the loudest steady background noise */
const GATE_MARGIN_DB = 6;

type Calibration =
  | { phase: 'idle' }
  | { phase: 'countdown'; left: number }
  | { phase: 'measuring'; left: number }
  | { phase: 'done'; noiseDb: number; gateDb: number };

const AUDIO: MediaStreamConstraints = {
  // the browser's voice processing would change the guitar's harmonics: switch it off
  audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
};

function rms(samples: Float32Array): number {
  let sum = 0;
  for (const v of samples) sum += v * v;
  return Math.sqrt(sum / samples.length);
}
const toDb = (level: number) => (level > 0 ? 20 * Math.log10(level) : -100);

function micError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  return name === 'NotAllowedError'
    ? 'ไม่ได้รับอนุญาตให้ใช้ไมโครโฟน — อนุญาตไมโครโฟนให้เว็บนี้ในการตั้งค่าเบราว์เซอร์ แล้วกดเริ่มใหม่'
    : name === 'NotFoundError'
      ? 'ไม่พบไมโครโฟนในเครื่องนี้'
      : `เปิดไมโครโฟนไม่สำเร็จ (${name || String(e)})`;
}

/** A string row's look: its number, the string line and the status pill on the right. */
function StatusIcon({ state }: { state: string }) {
  const common = { width: 14, height: 14, viewBox: '0 0 24 24', 'aria-hidden': true } as const;
  if (state === 'ok')
    return (
      <svg {...common} fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    );
  if (state === 'muted' || state === 'bad')
    return (
      <svg {...common} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    );
  if (state === 'now')
    // a play arrow, as in the guide's symbol legend (2026-12-15)
    return (
      <svg {...common} fill="currentColor">
        <path d="M7 5l12 7-12 7z" />
      </svg>
    );
  return (
    <svg {...common} fill="currentColor">
      <rect x="8" y="7" width="2.6" height="10" rx="1" />
      <rect x="13.4" y="7" width="2.6" height="10" rx="1" />
    </svg>
  );
}

/**
 * The practical question (design "Learning" — แบบทดสอบ, 2026-12-13): hold each chord and pluck its strings one at
 * a time, thick to thin. The instructor's string-by-string verifier (lib/audio/verifier.ts) judges every 50 ms
 * tick in the browser; no audio leaves the device. "ปรับความไวอัตโนมัติ" listens to the quiet room for 5 s (after a 5 s
 * countdown) and sets the sensitivity just above the background noise. `onPassed` fires once every chord has passed.
 */
export function PracticalCheck({
  prompt,
  chords,
  passed,
  onPassed,
}: {
  prompt: string;
  chords: ChordName[];
  /** already passed (e.g. before going back to the intro) */
  passed: boolean;
  onPassed: () => void;
}) {
  const last = chords.length - 1;
  const [index, setIndex] = useState(passed ? last : 0);
  const [check, setCheck] = useState<Check>(() => (passed ? { step: playedStrings(chords[last]).length, wrong: null } : FRESH));
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gateDb, setGateDb] = useState(DEFAULT_PARAMS.gateDb);
  const [levelDb, setLevelDb] = useState<number | null>(null);
  const [calib, setCalib] = useState<Calibration>({ phase: 'idle' });

  const streamRef = useRef<MediaStream | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const timerRef = useRef<number | null>(null);
  const calibTimerRef = useRef<number | null>(null);
  const verifierRef = useRef(new ChordVerifier(chords[index]));
  const gateRef = useRef(gateDb);
  const wrongCount = useRef(0);
  const onPassedRef = useRef(onPassed);

  useEffect(() => {
    gateRef.current = gateDb;
  }, [gateDb]);
  useEffect(() => {
    onPassedRef.current = onPassed;
  }, [onPassed]);

  const target = chords[index];
  const strings = chordStringNotes(target);
  const played = playedStrings(target);
  const chordDone = check.step >= played.length;
  const allDone = chordDone && index === last;
  // a chord passed once stays counted, also while the learner tries it again
  const [reached, setReached] = useState(passed ? chords.length : 0);
  const passedCount = Math.max(reached, index + (chordDone ? 1 : 0));
  const current = played[check.step];
  const calibrating = calib.phase === 'countdown' || calib.phase === 'measuring';

  /** Release the microphone and every timer (check and calibration alike). */
  function stop() {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    if (calibTimerRef.current !== null) window.clearInterval(calibTimerRef.current);
    calibTimerRef.current = null;
    sourceRef.current?.disconnect();
    sourceRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setRunning(false);
    setLevelDb(null);
  }

  useEffect(() => () => stop(), []);

  function goTo(i: number) {
    setIndex(i);
    verifierRef.current = new ChordVerifier(chords[i]);
    setCheck(FRESH);
  }

  // a passed chord releases the microphone: the last one finishes the question; any other waits for
  // "ต่อไป" (next chord) or "ลองอีกครั้ง" (the same chord again) — design 2026-12-14
  useEffect(() => {
    if (!chordDone) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- releasing the microphone
    stop();
    setReached((r) => Math.max(r, index + 1));
    if (index === last && !passed) onPassedRef.current();
  }, [chordDone, index, last, passed]);

  /** "ต่อไป" / "ลองอีกครั้ง" after a passed chord: go to that chord and listen again straight away. */
  function playChord(i: number) {
    goTo(i);
    void start();
  }

  /** Open the microphone; null (and a message) when it cannot be used. */
  async function openMic(): Promise<{ ctx: AudioContext; analyser: AnalyserNode } | null> {
    setError(null);
    const ctx = getAudioContext();
    if (!ctx || !navigator.mediaDevices?.getUserMedia) {
      setError('เบราว์เซอร์นี้ใช้ไมโครโฟนไม่ได้ (ต้องเปิดเว็บผ่าน https)');
      return null;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(AUDIO);
    } catch (e) {
      setError(micError(e));
      return null;
    }
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    analyser.smoothingTimeConstant = 0;
    source.connect(analyser);
    streamRef.current = stream;
    sourceRef.current = source;
    return { ctx, analyser };
  }

  async function start() {
    if (allDone) goTo(0); // ลองอีกครั้ง
    const mic = await openMic();
    if (!mic) return;
    const { ctx, analyser } = mic;
    const time = new Float32Array(FFT_SIZE);
    let mutedUntil = 0; // while a cue sounds the microphone could hear it, so it is not checked then
    timerRef.current = window.setInterval(() => {
      analyser.getFloatTimeDomainData(time);
      const v = verifierRef.current;
      if (performance.now() < mutedUntil) return;
      v.params = { ...DEFAULT_PARAMS, gateDb: gateRef.current };
      const before = v.step;
      const r = v.tick(time.subarray(FFT_SIZE - LEVEL_WINDOW), ctx.sampleRate);
      setLevelDb(toDb(r.level));
      if (v.step > before) {
        // a right string: a note one step higher each time, a short chord when all are right (design B, 2026-12-15)
        if (v.passed) playChordCue(ctx);
        else playStringCue(ctx, v.step - 1);
        mutedUntil = performance.now() + CUE_MUTE_MS;
      }
      if (r.gated || !r.verdict) return;
      const d = r.verdict;
      const n = d.kind === 'wrong' ? ++wrongCount.current : 0;
      setCheck({ step: v.step, wrong: d.kind === 'wrong' ? { string: d.string, heard: d.heard, expected: d.expected, n } : null });
    }, TICK_MS);
    setRunning(true);
  }

  /** "ปรับความไวอัตโนมัติ": 5 s to go quiet, 5 s of listening, then the gate goes just above the background noise. */
  function calibrate() {
    let left = QUIET_COUNTDOWN;
    setError(null);
    setCalib({ phase: 'countdown', left });
    calibTimerRef.current = window.setInterval(() => {
      left -= 1;
      if (left > 0) {
        setCalib({ phase: 'countdown', left });
        return;
      }
      window.clearInterval(calibTimerRef.current!);
      calibTimerRef.current = null;
      void measureNoise();
    }, 1000);
  }

  async function measureNoise() {
    const mic = await openMic();
    if (!mic) {
      setCalib({ phase: 'idle' });
      return;
    }
    const { analyser } = mic;
    const time = new Float32Array(FFT_SIZE);
    const levels: number[] = [];
    const ticks = (MEASURE_SECONDS * 1000) / TICK_MS;
    setCalib({ phase: 'measuring', left: MEASURE_SECONDS });
    timerRef.current = window.setInterval(() => {
      analyser.getFloatTimeDomainData(time);
      const db = toDb(rms(time.subarray(FFT_SIZE - LEVEL_WINDOW)));
      levels.push(db);
      setLevelDb(db);
      const remaining = Math.ceil((ticks - levels.length) * (TICK_MS / 1000));
      if (levels.length < ticks) {
        setCalib({ phase: 'measuring', left: Math.max(1, remaining) });
        return;
      }
      stop();
      // the loudest steady noise: the 95th percentile, so one click or cough does not set the level
      const sorted = [...levels].sort((a, b) => a - b);
      const noiseDb = Math.round(sorted[Math.floor(sorted.length * 0.95)]);
      const next = Math.min(GATE_MAX, Math.max(GATE_MIN, noiseDb + GATE_MARGIN_DB));
      setGateDb(next);
      setCalib({ phase: 'done', noiseDb, gateDb: next });
    }, TICK_MS);
  }

  function cancelCalibration() {
    stop();
    setCalib({ phase: 'idle' });
  }

  const fillPct = (Math.min(check.step, played.length) / played.length) * 100;
  const meterPct = (db: number) => Math.min(100, Math.max(0, ((db - GATE_MIN) / (GATE_MAX - GATE_MIN)) * 100));
  const gatePct = ((gateDb - GATE_MIN) / (GATE_MAX - GATE_MIN)) * 100;

  return (
    <div className="pc" data-testid="practical">
      <div className="pc-head">
        <h3 className="pc-prompt" title={prompt}>
          ให้ดีดคอร์ดทีละสาย {chords.join(', ')}
        </h3>
        {/* "i" first, the score chip at the far right (design "Chord Card", 2026-12-14) */}
        <PracticalGuide />
        <span className={`pc-count ${allDone ? 'ok' : ''}`} data-testid="pc-count" aria-label={`ผ่าน ${passedCount} จาก ${chords.length} คอร์ด`}>
          คะแนน: {passedCount}/{chords.length}
        </span>
      </div>

      <section className="pc-box pc-check" aria-label="ตรวจทีละสาย">
        {/* green dot while the microphone listens (same as the tuner, 2026-12-29); gone after หยุด */}
        {running ? <span className="pc-live" role="img" aria-label="กำลังฟังจากไมโครโฟน" data-testid="pc-live" /> : null}
        <div className="pc-neck">
          <span className="pc-board" aria-hidden="true" />
          <ol className="pc-strings" aria-label={`สายของคอร์ด ${target}`}>
            {strings.map((s) => {
              const order = played.findIndex((p) => p.string === s.string);
              const done = order >= 0 && order < check.step;
              const isCurrent = order === check.step && running;
              const isWrong = !done && check.wrong?.string === s.string;
              const state = s.midi === null ? 'muted' : done ? 'ok' : isWrong ? 'bad' : isCurrent ? 'now' : '';
              const label = s.midi === null ? 'ไม่ต้องดีด' : done ? 'ผ่าน' : isWrong ? 'ผิด' : isCurrent ? 'ดีดตอนนี้' : 'รอ';
              return (
                <li key={s.string} className={`pc-row s${s.string} ${state}`} data-testid={`pc-string-${s.string}`} data-state={state || 'wait'}>
                  <span className="pc-row-n">
                    <span className="sr-only">สาย </span>
                    {s.string}
                  </span>
                  {/* a new key restarts the shake (.pc-row.bad) on every wrong note */}
                  <span key={isWrong ? `wrong-${check.wrong?.n}` : 'line'} className="pc-row-line" aria-hidden="true" />
                  <span className="pc-row-mark">
                    <StatusIcon state={state} />
                    <span className="sr-only">{label}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="pc-side">
          <p className={`pc-chord ${chordDone ? 'ok' : ''}`}>{target}</p>
          <div
            className="pc-bar"
            role="progressbar"
            aria-label={chordDone ? `ผ่าน: ${target}` : `${target}: ผ่าน ${check.step} จาก ${played.length} สาย`}
            aria-valuemin={0}
            aria-valuemax={played.length}
            aria-valuenow={Math.min(check.step, played.length)}
          >
            <div className="pc-bar-fill" style={{ width: `${fillPct}%` }} />
          </div>
          <p
            role="status"
            aria-live="polite"
            className={`pc-msg ${allDone ? 'all-done' : chordDone ? 'ok' : check.wrong ? 'bad' : ''}`}
            data-testid="pc-msg"
          >
            {chordDone
              ? allDone
                ? `ถูกต้อง! ผ่านครบทุกคอร์ดแล้ว`
                : `ถูกต้อง! คอร์ด ${target} ผ่านแล้ว`
              : check.wrong
                ? `สาย ${check.wrong.string}: ได้ยินเสียง ${midiName(check.wrong.heard)} แต่ควรเป็น ${midiName(check.wrong.expected)} — ตรวจตำแหน่งนิ้ว แล้วดีดสายนี้ใหม่`
                : running && current
                  ? `จับคอร์ด ${target} ค้างไว้ แล้วดีดสาย ${current.string}`
                  : `กด "เริ่ม" แล้วดีดทีละสาย จากสายหนา (สาย 6) ไปสายบาง (สาย 1)`}
          </p>
          {/* the last chord passed: the message above says so, no "ผ่าน" button (2026-12-14) */}
          {allDone ? null : chordDone ? (
            <div className="pc-next">
              <button type="button" className="pc-btn again" onClick={() => playChord(index)} data-testid="pc-retry">
                ลองอีกครั้ง
              </button>
              <button type="button" className="pc-btn" onClick={() => playChord(index + 1)} data-testid="pc-next">
                ต่อไป
              </button>
            </div>
          ) : running ? (
            <button type="button" className="pc-btn stop" onClick={stop} data-testid="pc-stop">
              หยุด
            </button>
          ) : (
            <button type="button" className="pc-btn" onClick={() => void start()} disabled={calibrating} data-testid="pc-start">
              เริ่ม
            </button>
          )}
          {allDone ? (
            <button type="button" className="pc-again" onClick={() => void start()}>
              ลองดีดอีกครั้ง
            </button>
          ) : null}
          {error ? (
            <p role="alert" className="pc-error">
              {error}
            </p>
          ) : null}
        </div>
      </section>

      <section className="pc-gate" aria-label="ความไวไมค์">
        <div className="pc-gate-head">
          <label htmlFor="pc-gate" className="pc-box-title">
            ความไวไมค์ (เกณฑ์เสียง {gateDb} dB)
          </label>
          {calib.phase === 'countdown' ? (
            <button type="button" className="pc-measure" onClick={cancelCalibration} aria-label={`ยกเลิกการปรับความไวอัตโนมัติ (เริ่มใน ${calib.left} วินาที)`}>
              ({calib.left})
            </button>
          ) : calib.phase === 'measuring' ? (
            <button type="button" className="pc-measure stop" onClick={cancelCalibration}>
              หยุด
            </button>
          ) : (
            <button type="button" className="pc-measure" onClick={calibrate} disabled={running} data-testid="pc-measure">
              ปรับความไวอัตโนมัติ
            </button>
          )}
        </div>
        {calib.phase !== 'idle' ? (
          <div className={`pc-calib ${calib.phase}`} data-testid="pc-calib">
            <p role="status" aria-live="polite">
              {calib.phase === 'countdown'
                ? `กรุณางดส่งเสียงและอยู่ในที่เงียบ ๆ ระบบจะเริ่มวัดเสียงรบกวนใน ${calib.left} วินาที`
                : calib.phase === 'measuring'
                  ? `กำลังวัดเสียงรบกวน… อย่าดีดหรือพูด อีก ${calib.left} วินาที`
                  : `ปรับความไวให้อัตโนมัติแล้ว: เกณฑ์ ${calib.gateDb} dB (เสียงรบกวนในห้อง ${calib.noiseDb} dB)`}
            </p>
            {/* the result can be closed once it has been read (2026-12-14) */}
            {calib.phase === 'done' ? (
              <button type="button" className="pc-calib-x" aria-label="ปิดข้อความ" onClick={() => setCalib({ phase: 'idle' })} data-testid="pc-calib-close">
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                </svg>
              </button>
            ) : null}
          </div>
        ) : null}
        <input
          id="pc-gate"
          type="range"
          min={GATE_MIN}
          max={GATE_MAX}
          step={1}
          value={gateDb}
          onChange={(e) => setGateDb(Number(e.target.value))}
          style={{ ['--pc-fill' as string]: `${gatePct}%` }}
        />
        <div className="pc-gate-scale">
          <span>ไวมาก (-60)</span>
          <span>ไวน้อย (-20)</span>
        </div>
        <div className="pc-meter" aria-hidden="true">
          <div className={levelDb !== null && levelDb >= gateDb ? 'on' : ''} style={{ width: `${levelDb === null ? 0 : meterPct(levelDb)}%` }} />
          <span style={{ left: `${gatePct}%` }} />
        </div>
        <p className="pc-gate-now">
          {levelDb === null
            ? 'กด “เริ่ม” เพื่อดูระดับเสียง'
            : calibrating
              ? `ระดับเสียงตอนนี้ ${Math.round(levelDb)} dB`
              : `ระดับเสียงตอนนี้ ${Math.round(levelDb)} dB: ${levelDb >= gateDb ? 'ดังพอ กำลังฟัง' : 'เบากว่าเกณฑ์ ยังไม่ฟัง'}`}
        </p>
        <p className="pc-gate-hint">ถ้าห้องมีเสียงรบกวนจนระบบฟังตลอด ให้เลื่อนไปทางขวา ถ้าดีดแล้วระบบไม่ฟัง ให้เลื่อนไปทางซ้าย หรือกด “ปรับความไวอัตโนมัติ” ให้ระบบตั้งให้</p>
      </section>
    </div>
  );
}
