// The reminder's sounds, built from plain sine waves (nothing recorded or downloaded).
// node build/make-chime.cjs            writes the one the app uses
// node build/make-chime.cjs <folder>   writes every choice there, to listen to
const fs = require('fs');
const path = require('path');
const RATE = 44100;
const USE = 'felt';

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
    const [pitch, loud] = wave(i / RATE);
    phase += (2 * Math.PI * pitch) / RATE;
    out[start + i] += loud * Math.sin(phase);
  }
}

// a small soft room around the note
function room(dry, wet) {
  const out = Float64Array.from(dry);
  for (const [seconds, keep] of [[0.0297, 0.74], [0.0371, 0.72], [0.0411, 0.7], [0.0437, 0.68]]) {
    const gap = Math.round(seconds * RATE);
    const echo = new Float64Array(dry.length);
    let soft = 0;
    for (let i = gap; i < dry.length; i++) {
      soft = soft * 0.5 + (dry[i - gap] + echo[i - gap] * keep) * 0.5;
      echo[i] = soft;
      out[i] += (wet / 4) * soft;
    }
  }
  return out;
}

// one note: its partials are [times the pitch, share, seconds to fade]
function ding({ pitch, partials, rise, seconds, peak, cutoff, wet = 0.3 }) {
  const dry = blank(seconds);
  for (const [times, share, fade] of partials) {
    add(dry, 0.01, seconds, (t) => [pitch * times, share * Math.min(1, t / rise) * Math.exp(-t / fade)]);
  }
  return { out: room(dry, wet), peak, cutoff };
}

const SOUNDS = {
  // warm and round, like a felt mallet on a small bell
  felt: () => ding({ pitch: 523.25, rise: 0.012, seconds: 1.6, peak: 0.13, cutoff: 2200, partials: [[1, 1, 0.38], [2, 0.12, 0.16], [3, 0.03, 0.08]] }),
  // lower and darker
  dusk: () => ding({ pitch: 392, rise: 0.02, seconds: 2, peak: 0.13, cutoff: 1400, partials: [[1, 1, 0.5], [2, 0.1, 0.25]] }),
  // a touch of glass, still soft
  glass: () => ding({ pitch: 659.25, rise: 0.008, seconds: 1.8, peak: 0.11, cutoff: 3000, partials: [[1, 1, 0.45], [2.76, 0.07, 0.14]] }),
  // short and wooden
  marimba: () => ding({ pitch: 440, rise: 0.006, seconds: 1.1, peak: 0.14, cutoff: 1800, partials: [[1, 1, 0.22], [3.93, 0.1, 0.04]] }),
  // swells in gently, almost a hum
  hush: () => ding({ pitch: 440, rise: 0.09, seconds: 2.2, peak: 0.11, cutoff: 1600, wet: 0.45, partials: [[1, 1, 0.55], [1.003, 0.6, 0.55]] }),
};

function write(file, make) {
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
