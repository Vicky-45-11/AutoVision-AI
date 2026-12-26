/* Synthesised UI sounds (Web Audio, no audio files). Off unless the user turns them on.
   click: a short machined "tick"; spool: a turbo whistle that rises while a scan runs;
   chime: a two-tone gauge chime when a result arrives. */

const KEY = "autovision.sound";
type Name = "click" | "spool" | "chime" | "toggle";
let ctx: AudioContext | null = null;
let spoolNodes: { osc: OscillatorNode; gain: GainNode; noise: AudioBufferSourceNode } | null = null;
const listeners = new Set<() => void>();

export const soundOn = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

export function setSound(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {}
  if (!on) stopSpool();
  listeners.forEach((l) => l());
  if (on) play("toggle");
}

export function subscribeSound(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

function ac() {
  if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function noiseBuffer(a: AudioContext, seconds: number) {
  const b = a.createBuffer(1, Math.ceil(a.sampleRate * seconds), a.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function log(name: Name) {
  // lets the demo recorder line up an audio track with the video
  (window as unknown as { __avSfx?: { name: Name; t: number }[] }).__avSfx?.push({ name, t: performance.now() });
}

export function play(name: Exclude<Name, "spool">) {
  if (typeof window === "undefined" || !soundOn()) return;
  log(name);
  const a = ac(), t = a.currentTime, out = a.destination;
  if (name === "click" || name === "toggle") {
    const src = a.createBufferSource();
    src.buffer = noiseBuffer(a, 0.04);
    const hp = a.createBiquadFilter();
    hp.type = "bandpass";
    hp.frequency.value = name === "toggle" ? 2400 : 3800;
    hp.Q.value = 6;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    src.connect(hp).connect(g).connect(out);
    src.start(t);
    const thunk = a.createOscillator();
    thunk.frequency.setValueAtTime(name === "toggle" ? 320 : 180, t);
    thunk.frequency.exponentialRampToValueAtTime(60, t + 0.05);
    const tg = a.createGain();
    tg.gain.setValueAtTime(0.18, t);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    thunk.connect(tg).connect(out);
    thunk.start(t);
    thunk.stop(t + 0.07);
  } else {
    [880, 1318.5].forEach((f, i) => {
      const o = a.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      const g = a.createGain();
      const s = t + i * 0.12;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.16, s + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.9);
      o.connect(g).connect(out);
      o.start(s);
      o.stop(s + 1);
    });
  }
}

export function startSpool() {
  if (typeof window === "undefined" || !soundOn() || spoolNodes) return;
  log("spool");
  const a = ac(), t = a.currentTime;
  const osc = a.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(220, t);
  osc.frequency.exponentialRampToValueAtTime(1900, t + 2.2);
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 9;
  bp.frequency.setValueAtTime(600, t);
  bp.frequency.exponentialRampToValueAtTime(3600, t + 2.2);
  const noise = a.createBufferSource();
  noise.buffer = noiseBuffer(a, 2);
  noise.loop = true;
  const nf = a.createBiquadFilter();
  nf.type = "highpass";
  nf.frequency.value = 3000;
  const gain = a.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.07, t + 0.4);
  osc.connect(bp).connect(gain);
  noise.connect(nf).connect(gain);
  gain.connect(a.destination);
  osc.start(t);
  noise.start(t);
  spoolNodes = { osc, gain, noise };
}

export function stopSpool() {
  if (!spoolNodes || !ctx) return;
  log("spool" as Name);
  const { osc, gain, noise } = spoolNodes;
  const t = ctx.currentTime;
  // blow-off: quick pitch drop and fade
  osc.frequency.cancelScheduledValues(t);
  osc.frequency.setValueAtTime(osc.frequency.value, t);
  osc.frequency.exponentialRampToValueAtTime(140, t + 0.35);
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(gain.gain.value, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
  osc.stop(t + 0.45);
  noise.stop(t + 0.45);
  spoolNodes = null;
}
