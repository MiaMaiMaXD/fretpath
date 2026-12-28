export const MIN_BPM = 40;
export const MAX_BPM = 208;
export const BEATS_PER_BAR = 4;

export function clampBpm(n: number): number {
  if (!Number.isFinite(n)) return MIN_BPM;
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(n)));
}

export function beatIntervalMs(bpm: number): number {
  return 60000 / bpm;
}

/**
 * How strong a beat is: 2 = the first beat of the bar, 1 = the second big beat of a 6/8 bar (beat 4, design 2026-12-28),
 * 0 = every other beat. 6/8 is counted 1 2 3 4 5 6 with the weight on 1 and 4, as lesson 21 teaches.
 */
export function accentOf(beat: number, beatsPerBar: number): 0 | 1 | 2 {
  const b = ((beat % beatsPerBar) + beatsPerBar) % beatsPerBar;
  if (b === 0) return 2;
  if (beatsPerBar === 6 && b === 3) return 1;
  return 0;
}

const CLICK = [
  { hz: 1000, gain: 0.2 },
  { hz: 1300, gain: 0.28 },
  { hz: 1600, gain: 0.35 },
];

/** Short click; a stronger beat is higher pitched and louder. */
function click(ctx: AudioContext, time: number, accent: 0 | 1 | 2): void {
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = CLICK[accent].hz;
    gain.gain.setValueAtTime(CLICK[accent].gain, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(time);
    osc.stop(time + 0.06);
  } catch {
    // Audio failures must never break the page.
  }
}

/**
 * Schedules `count` clicks on the AudioContext clock starting at `startTime` (seconds) and returns their times.
 * `firstBeat` is the beat index (0-based, counted from the start of a bar) of the first click.
 */
export function scheduleClicks(ctx: AudioContext, bpm: number, startTime: number, count: number, firstBeat = 0, beatsPerBar = BEATS_PER_BAR): number[] {
  const step = beatIntervalMs(bpm) / 1000;
  const times: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = startTime + i * step;
    times.push(t);
    click(ctx, t, accentOf(firstBeat + i, beatsPerBar));
  }
  return times;
}
