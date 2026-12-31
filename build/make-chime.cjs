// The reminder's sounds, made from plain sine waves (nothing recorded or downloaded).
// node build/make-chime.cjs            writes the one the app uses
// node build/make-chime.cjs <folder>   writes every choice there, to listen to
const fs = require('fs');
const path = require('path');
const RATE = 44100;
const USE = 'kalimba';

// a note: partials are [times the pitch, share, seconds to fade]; `bend` slides the pitch up into place
function note(out, { at = 0, pitch, loud = 1, rise = 0.012, partials, bend = 0 }) {
  for (const [times, share, fade] of partials) {
    let phase = 0;
    for (let i = Math.round(at * RATE); i < out.length; i++) {
      const t = i / RATE - at;
      phase += (2 * Math.PI * pitch * times * (1 - bend * Math.exp(-t / 0.035))) / RATE;
      out[i] += loud * share * Math.min(1, t / rise) * Math.exp(-t / fade) * Math.sin(phase);
    }
  }
}

// a small room around it: a few short echoes that die away
function room(dry, wet) {
  const out = Float64Array.from(dry);
  for (const [seconds, keep] of [[0.0297, 0.72], [0.0371, 0.7], [0.0411, 0.68], [0.0437, 0.66]]) {
    const gap = Math.round(seconds * RATE);
    const echo = new Float64Array(dry.length);
    let soft = 0;
    for (let i = gap; i < dry.length; i++) {
      soft = soft * 0.45 + (dry[i - gap] + echo[i - gap] * keep) * 0.55;
      echo[i] = soft;
      out[i] += (wet / 4) * soft;
    }
  }
  return out;
}

const WOOD = [[1, 1, 0.35], [3.93, 0.12, 0.05], [9.2, 0.03, 0.02]];
const BELL = [[1, 1, 0.8], [2.76, 0.09, 0.25], [5.4, 0.02, 0.1]];
const SOUNDS = {
  // two plucks of a thumb piano
  kalimba: { seconds: 1.6, peak: 0.16, notes: [{ pitch: 659.25, partials: WOOD }, { at: 0.19, pitch: 880, loud: 0.8, partials: WOOD }] },
  // one drop of water
  drop: { seconds: 1.2, peak: 0.16, wet: 0.5, notes: [{ pitch: 740, bend: 0.45, rise: 0.004, partials: [[1, 1, 0.14]] }] },
  // a struck bowl, wavering slowly
  bowl: { seconds: 3, peak: 0.13, notes: [{ pitch: 392, rise: 0.06, partials: BELL }, { pitch: 394.2, loud: 0.7, rise: 0.06, partials: BELL }] },
  // a chord that breathes in and out
  breath: { seconds: 2.6, peak: 0.12, notes: [392, 493.88, 587.33].map((pitch, i) => ({ at: i * 0.08, pitch, rise: 0.5, partials: [[1, 1, 0.7], [2, 0.08, 0.4]] })) },
  // three wooden steps upward
  steps: { seconds: 1.8, peak: 0.15, notes: [523.25, 659.25, 783.99].map((pitch, i) => ({ at: i * 0.15, pitch, loud: 1 - i * 0.18, partials: WOOD })) },
};

function write(file, { seconds, peak, wet = 0.3, notes }) {
  const dry = new Float64Array(Math.round(RATE * seconds));
  for (const n of notes) note(dry, n);
  const out = room(dry, wet);
  const tail = Math.round(RATE * 0.3);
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
  Object.entries(SOUNDS).forEach(([name, sound], i) => write(path.join(folder, `${i + 1}-${name}.wav`), sound));
} else write(path.join(__dirname, '../android/app/src/main/res/raw/daybook_chime.wav'), SOUNDS[USE]);
