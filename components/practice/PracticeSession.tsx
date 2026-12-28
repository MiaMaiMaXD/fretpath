'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useAudioSupported } from '@/components/StringPlayer';
import { BEATS_PER_BAR, beatIntervalMs, clampBpm, scheduleClicks } from '@/lib/audio/metronome';

/** Beats in a bar the metronome can count: 2/4, 3/4 or 4/4. */
/** beats in a bar: 2/4, 3/4, 4/4, or 6/8 (six beats, weight on 1 and 4) */
export type BeatsPerBar = 2 | 3 | 4 | 6;
import { getAudioContext } from '@/lib/audio/strings';

/* ------------------------------------------------------------------ timer store
   Lives outside React and is mirrored to localStorage, so the time is still there after leaving /practice,
   a refresh or a closed tab. Since 2026-12-24 the timer only runs while /practice is open: leaving pauses it
   (usePauseOnLeave), and coming back shows the time it was left at. Elapsed time is derived from timestamps. */

type TimerState = { startedAt: number | null; accumulatedMs: number };

const KEY = 'fp.practice.timer';
const EMPTY: TimerState = { startedAt: null, accumulatedMs: 0 };
let timer: TimerState | null = null;
const listeners = new Set<() => void>();

function load(): TimerState {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const v = JSON.parse(raw) as Partial<TimerState>;
    const startedAt = typeof v.startedAt === 'number' && v.startedAt <= Date.now() ? v.startedAt : null;
    const accumulatedMs = typeof v.accumulatedMs === 'number' && v.accumulatedMs >= 0 ? v.accumulatedMs : 0;
    return { startedAt, accumulatedMs };
  } catch {
    return EMPTY; // storage blocked or corrupt: behave like a fresh timer
  }
}

function getTimer(): TimerState {
  if (timer === null) timer = load();
  return timer;
}

function setTimer(next: TimerState) {
  timer = next;
  try {
    if (next.startedAt === null && next.accumulatedMs === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage unavailable: the timer still works for this page visit
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // keep two open tabs in step
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    timer = load();
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export const timerActions = {
  start() {
    const t = getTimer();
    if (t.startedAt === null) setTimer({ ...t, startedAt: Date.now() });
  },
  pause() {
    const t = getTimer();
    if (t.startedAt !== null) setTimer({ startedAt: null, accumulatedMs: t.accumulatedMs + Date.now() - t.startedAt });
  },
  reset() {
    setTimer(EMPTY);
  },
  resetIfPaused() {
    const t = getTimer();
    if (t.startedAt === null && t.accumulatedMs > 0) setTimer(EMPTY);
  },
};

/** Current timer state; re-renders four times a second while it runs so the clock stays live. */
export function usePracticeTimer() {
  const t = useSyncExternalStore(subscribe, getTimer, () => EMPTY);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (t.startedAt === null) return;
    const id = setInterval(() => setTick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [t.startedAt]);
  // eslint-disable-next-line react-hooks/purity
  const elapsed = t.accumulatedMs + (t.startedAt === null ? 0 : Date.now() - t.startedAt);
  return { running: t.startedAt !== null, elapsed, ...timerActions };
}

/**
 * Pause the timer when the learner leaves /practice: going to another page, refreshing or closing the tab
 * (2026-12-24, replacing the floating mini player). Switching to another browser tab does not count, so a learner can
 * keep a song or a video open next to it. The metronome keeps going: the + button (ToolsFab) controls it on every page.
 */
export function usePauseOnLeave() {
  useEffect(() => {
    const leave = () => timerActions.pause();
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, []);
}

export function formatClock(ms: number): [string, string] {
  const total = Math.floor(ms / 1000);
  return [String(Math.floor(total / 60)).padStart(2, '0'), String(total % 60).padStart(2, '0')];
}

/* ------------------------------------------------------------------ metronome
   Owned by the learner layout, so it keeps clicking on every page; the + button (ToolsFab) shows and controls it. */

const LOOKAHEAD_MS = 100;
const TICK_MS = 25;

type Metro = {
  supported: boolean;
  bpm: number;
  setBpm: (n: number) => number;
  running: boolean;
  beat: number;
  beatsPerBar: BeatsPerBar;
  setBeatsPerBar: (n: BeatsPerBar) => void;
  start: () => void;
  stop: () => void;
};

const MetroContext = createContext<Metro | null>(null);

export function useMetronome(): Metro {
  const m = useContext(MetroContext);
  if (!m) throw new Error('useMetronome must be used inside <PracticeSessionProvider>');
  return m;
}

export function PracticeSessionProvider({ children }: { children: React.ReactNode }) {
  const supported = useAudioSupported();
  const [bpm, setBpmState] = useState(80);
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(-1);
  const bpmRef = useRef(bpm);
  const [beatsPerBar, setBeatsState] = useState<BeatsPerBar>(BEATS_PER_BAR);
  const beatsRef = useRef<BeatsPerBar>(BEATS_PER_BAR);
  const setBeatsPerBar = useCallback((n: BeatsPerBar) => {
    beatsRef.current = n;
    setBeatsState(n);
  }, []);
  const pumpId = useRef<ReturnType<typeof setInterval> | null>(null);
  const lights = useRef<ReturnType<typeof setTimeout>[]>([]);

  const stop = useCallback(() => {
    if (pumpId.current !== null) clearInterval(pumpId.current);
    pumpId.current = null;
    lights.current.forEach(clearTimeout);
    lights.current = [];
    setRunning(false);
    setBeat(-1);
  }, []);

  useEffect(() => stop, [stop]);

  const setBpm = useCallback((n: number) => {
    const v = clampBpm(n);
    bpmRef.current = v;
    setBpmState(v);
    return v;
  }, []);

  // Click timing comes from the AudioContext clock; the 25 ms interval only schedules the next 100 ms of clicks.
  const start = useCallback(() => {
    const ctx = getAudioContext();
    if (!ctx || pumpId.current !== null) return;
    let nextTime = ctx.currentTime + 0.05;
    let next = 0;
    const pump = () => {
      // after a throttled/backgrounded tab, skip missed beats instead of firing them all at once
      if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
      const horizon = ctx.currentTime + LOOKAHEAD_MS / 1000;
      while (nextTime < horizon) {
        if (next >= beatsRef.current) next = 0; // the bar got shorter while running
        scheduleClicks(ctx, bpmRef.current, nextTime, 1, next, beatsRef.current);
        // Light the beat indicator when the click actually sounds (visual only, so setTimeout precision is fine).
        const b = next;
        const t = setTimeout(() => setBeat(b), Math.max(0, (nextTime - ctx.currentTime) * 1000));
        lights.current = [...lights.current.slice(-8), t];
        nextTime += beatIntervalMs(bpmRef.current) / 1000;
        next = (next + 1) % beatsRef.current;
      }
    };
    pump();
    pumpId.current = setInterval(pump, TICK_MS);
    setRunning(true);
  }, []);

  const value = useMemo(
    () => ({ supported, bpm, setBpm, running, beat, beatsPerBar, setBeatsPerBar, start, stop }),
    [supported, bpm, setBpm, running, beat, beatsPerBar, setBeatsPerBar, start, stop],
  );
  return <MetroContext.Provider value={value}>{children}</MetroContext.Provider>;
}
