// The reminder's sounds, built from sine waves and noise (nothing recorded or downloaded).
// node build/make-chime.cjs            writes the one the app uses
// node build/make-chime.cjs <folder>   writes every choice there, to listen to
const fs = require('fs');
const path = require('path');
const RATE = 44100;
const USE = 'pond';

// the same "random" every run, so a sound never changes by itself
let seed = 7;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const noise = () => random() * 2 - 1;

// takes the brightness off: everything above `cutoff` fades away
function muffle(sound, cutoff, times = 2) {
  const k = 1 - Math.exp((-2 * Math.PI * cutoff) / RATE);
  for (let n = 0; n < times; n++) {
    let held = 0;
    for (let i = 0; i < sound.length; i++) sound[i] = held += k * (sound[i] - held);
  }
  return sound;
}

const blank = (seconds) => new Float64Array(Math.round(RATE * seconds));
function add(out, at, seconds, wave) {
  let phase = 0;
  const start = Math.round(at * RATE);
  for (let i = 0; i < seconds * RATE && start + i < out.length; i++) {
    const [pitch, loud, hiss = 0] = wave(i / RATE);
    phase += (2 * Math.PI * pitch) / RATE;
    out[start + i] += loud * (Math.sin(phase) + hiss * noise());
  }
}

// a drop falling into still water: a small rising "plip"
const drop = (out, at, pitch, loud) => add(out, at, 0.5, (t) => [pitch * (1 + 0.9 * (1 - Math.exp(-t / 0.035))), loud * Math.min(1, t / 0.004) * Math.exp(-t / 0.07)]);

// noise that swells and sinks, its brightness following along
function swell(seconds, low, high, shape) {
  const out = blank(seconds);
  let held = 0;
  let held2 = 0;
  for (let i = 0; i < out.length; i++) {
    const s = shape(i / out.length, i / RATE);
    const k = 1 - Math.exp((-2 * Math.PI * (low + (high - low) * s)) / RATE);
    held += k * (noise() - held);
    held2 += k * (held - held2);
    out[i] = held2 * s;
  }
  return out;
}
const arc = (x) => Math.sin(Math.PI * x) ** 2;

const SOUNDS = {
  // one drop into a pond, and a fainter one after it
  pond: () => { const out = blank(1.2); drop(out, 0.02, 420, 1); drop(out, 0.34, 560, 0.35); return { out, peak: 0.12, cutoff: 1800 }; },
  // a light breeze passing once
  breeze: () => ({ out: swell(3.2, 120, 900, (x, t) => arc(x) * (0.85 + 0.15 * Math.sin(t * 7))), peak: 0.09, cutoff: 1500 }),
  // one slow wave reaching the shore
  wave: () => ({ out: swell(4, 90, 1100, (x) => (x < 0.55 ? arc(x / 1.1) : Math.exp(-(x - 0.55) / 0.12) * (1 - x) / 0.45)), peak: 0.1, cutoff: 1600 }),
  // a few seconds of soft rain
  rain: () => {
    const out = swell(3, 500, 1400, (x) => arc(x) * 0.5);
    for (let n = 0; n < 70; n++) { const at = 0.2 + random() * 2.4; drop(out, at, 500 + random() * 700, 0.06 * arc(at / 3) * random()); }
    return { out, peak: 0.09, cutoff: 2200 };
  },
  // a distant owl, twice
  owl: () => {
    const out = blank(1.9);
    for (const [at, long, loud] of [[0.05, 0.38, 0.8], [0.62, 0.8, 1]]) {
      add(out, at, long, (t) => [345 - 18 * (t / long), loud * Math.sin(Math.PI * Math.min(1, t / long)) ** 1.5, 0.12]);
    }
    return { out, peak: 0.11, cutoff: 700 };
  },
  // a single soft knock on wood
  wood: () => {
    const out = blank(0.7);
    add(out, 0.01, 0.6, (t) => [190, Math.min(1, t / 0.003) * Math.exp(-t / 0.075), 0.5 * Math.exp(-t / 0.006)]);
    add(out, 0.01, 0.3, (t) => [515, 0.25 * Math.min(1, t / 0.003) * Math.exp(-t / 0.035)]);
    return { out, peak: 0.14, cutoff: 1100 };
  },
};

function write(file, make) {
  seed = 7;
  const { out, peak, cutoff } = make();
  muffle(out, cutoff);
  const tail = Math.round(RATE * 0.12);
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
  const scale = peak / out.reduce((most, v) => Math.max(most, Math.abs(v)), 0);

  const data = Buffer.alloc(out.length * 2);
  out.forEach((v, i) => data.writeInt16LE(Math.round(v * scale * 32767), i * 2));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([head, data]));
}

const folder = process.argv[2];
if (folder) {
  fs.mkdirSync(folder, { recursive: true });
  Object.entries(SOUNDS).forEach(([name, make], i) => write(path.join(folder, `${i + 1}-${name}.wav`), make));
} else write(path.join(__dirname, '../android/app/src/main/res/raw/daybook_chime.wav'), SOUNDS[USE]);
