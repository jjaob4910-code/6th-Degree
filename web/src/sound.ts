// Short sounds for move feedback, made in the browser (no audio files). Off by default;
// the player's choice is kept in this browser.
const KEY = "sd.sound";
export const soundOn = () => localStorage.getItem(KEY) === "1";
export const setSoundOn = (on: boolean) => localStorage.setItem(KEY, on ? "1" : "0");

let ctx: AudioContext | null = null;
function audio() {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** One soft note: frequency glide from f0 to f1, starting `at` seconds from now. */
function note(f0: number, f1: number, at: number, len: number, type: OscillatorType = "sine", vol = 0.18) {
  const a = audio(), t = a.currentTime + at;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + len + 0.02);
}

export type Sound = "perfect" | "okay" | "bad" | "solved" | "failed";
const SOUNDS: Record<Sound, () => void> = {
  perfect: () => { note(660, 660, 0, 0.14, "triangle"); note(990, 990, 0.09, 0.22, "triangle"); },
  okay: () => note(520, 520, 0, 0.18, "sine", 0.14),
  bad: () => note(330, 196, 0, 0.32, "sine", 0.16),
  solved: () => [523, 659, 784, 1047].forEach((f, i) => note(f, f, i * 0.09, 0.3, "triangle", 0.15)),
  failed: () => { note(392, 370, 0, 0.25, "sine", 0.14); note(311, 262, 0.2, 0.45, "sine", 0.14); },
};

export function play(s: Sound, force = false) {
  if (!force && !soundOn()) return;
  try { SOUNDS[s](); } catch { /* audio not available */ }
}
