// Writes the reminder's sound: two soft bell notes, a fifth apart. Run with: node build/make-chime.cjs
const fs = require('fs');
const path = require('path');
const RATE = 44100;
const samples = new Float64Array(Math.round(RATE * 2.4));
// [start, frequency, loudness]; each note eases in, then rings away
for (const [start, pitch, loud] of [[0, 523.25, 0.3], [0.32, 783.99, 0.22]]) {
  for (let i = Math.round(start * RATE); i < samples.length; i++) {
    const at = i / RATE - start;
    const rise = Math.min(1, at / 0.045);
    for (const [times, share, fade] of [[1, 1, 0.55], [2, 0.14, 0.3], [3, 0.04, 0.18]]) {
      samples[i] += loud * share * rise * Math.exp(-at / fade) * Math.sin(2 * Math.PI * pitch * times * at);
    }
  }
}
const tail = Math.round(RATE * 0.25);
for (let i = 0; i < tail; i++) samples[samples.length - 1 - i] *= i / tail;

const data = Buffer.alloc(samples.length * 2);
samples.forEach((v, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
const head = Buffer.alloc(44);
head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8);
head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
head.write('data', 36); head.writeUInt32LE(data.length, 40);
fs.writeFileSync(path.join(__dirname, '../android/app/src/main/res/raw/daybook_chime.wav'), Buffer.concat([head, data]));
