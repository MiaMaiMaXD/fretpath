/**
 * Short feedback sounds for the practical check (design "B — โน้ตไล่ขึ้น", picked 2026-12-15):
 * every right string plays a marimba note one step higher than the last, and a passed chord
 * plays a short C major chord with a bell on top.
 */

/** C major scale from C5: the n-th right string plays the n-th note. */
const SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5];
const CHORD = [523.25, 659.25, 783.99, 1046.5];

/** How long the microphone should ignore what it hears after a cue, so the cue is not taken for a string. */
export const CUE_MUTE_MS = 450;

function tone(ctx: AudioContext, out: AudioNode, hz: number, at: number, len: number, peak: number): void {
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = hz;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(peak, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
  osc.connect(gain);
  gain.connect(out);
  osc.start(t);
  osc.stop(t + len + 0.05);
}

/** A marimba-like note: the tone plus a short, bright fourth harmonic. */
function marimba(ctx: AudioContext, out: AudioNode, hz: number, at: number, peak: number): void {
  tone(ctx, out, hz, at, 0.35, peak);
  tone(ctx, out, hz * 4, at, 0.08, peak * 0.3);
}

function output(ctx: AudioContext, volume: number): GainNode {
  const g = ctx.createGain();
  g.gain.value = volume;
  g.connect(ctx.destination);
  return g;
}

/** The n-th right string (0 = first) of a chord. */
export function playStringCue(ctx: AudioContext, n: number, volume = 0.6): void {
  try {
    marimba(ctx, output(ctx, volume), SCALE[Math.min(Math.max(n, 0), SCALE.length - 1)], 0, 0.5);
  } catch {
    // no sound is fine: the screen already shows the tick
  }
}

/** Every string of the chord right. */
export function playChordCue(ctx: AudioContext, volume = 0.6): void {
  try {
    const out = output(ctx, volume);
    for (const hz of CHORD) marimba(ctx, out, hz, 0, 0.3);
    tone(ctx, out, 1046.5, 0.02, 1, 0.2);
    tone(ctx, out, 2093, 0.02, 0.5, 0.05);
  } catch {
    // no sound is fine: the screen already shows the pass
  }
}

/** How long the tuner ignores the microphone after the bell, so the bell is not read as a string. */
export const TUNED_MUTE_MS = 900;

/** Tuner: a string just came in tune (design "A — ติ๊ง! ระฆังเล็ก", picked 2026-12-28): one small, clear bell. */
export function playTunedCue(ctx: AudioContext, volume = 0.6): void {
  try {
    const out = output(ctx, volume);
    tone(ctx, out, 1318.5, 0, 0.9, 0.25);
    tone(ctx, out, 2637, 0, 0.4, 0.06);
    tone(ctx, out, 3951, 0, 0.15, 0.03);
  } catch {
    // no sound is fine: the screen already shows the tick
  }
}
