// The evening reminder. The app draws its cards, in its own type and the theme's colors, and
// Android or Windows shows one at the chosen time.
import { isFarsi, t } from './i18n.js';
import { data } from './store.js';
import { phone } from './phone.js';

const LINES = [
  'how was today?',
  'a line or two, before it slips away',
  'the page is waiting, no rush',
  'one thing worth keeping from today?',
  'a quiet minute for your day',
];

// the nine squares of the logo, by the rating color of each
const MARK = [0, 3, 5, 3, 5, 7, 5, 7, 9];

function card(line, color) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 512 });
  const g = canvas.getContext('2d');
  const box = (x, y, size, radius, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, size, size, radius); g.fill(); };
  g.fillStyle = color('--card');
  g.fillRect(0, 0, 1024, 512);

  MARK.forEach((c, i) => box(467 + (i % 3) * 32, 70 + Math.floor(i / 3) * 32, 26, 7, color(`--c${c}`)));

  const family = isFarsi() ? '"Vazirmatn"' : '"EB Garamond"';
  g.direction = isFarsi() ? 'rtl' : 'ltr'; // by the words, whatever the layout
  g.textAlign = 'center';
  g.fillStyle = color('--text');
  let size = 62;
  do { g.font = `${size}px ${family}, serif`; size -= 2; } while (g.measureText(line).width > 900);
  g.fillText(line, 512, 288);

  // the year's five colors, as a quiet thread along the bottom
  [1, 3, 5, 7, 9].forEach((c, i) => box(512 - 5 * 22 + i * 44 + 4, 400, 36, 10, color(`--c${c}`)));
  return canvas.toDataURL('image/png').split(',')[1];
}

// whichever of the two can do the reminding
export const remind = phone ? (reminder) => phone.setReminder(reminder) : window.shell?.reminder ?? null;

let sent = '';
export async function applyReminder() {
  if (!remind) return;
  const now = JSON.stringify([data.reminder, data.reminderTime, data.theme, data.lang]);
  if (now === sent) return;
  sent = now;
  const [hour, minute] = data.reminderTime.split(':').map(Number);
  const reminder = { on: data.reminder, hour, minute, theme: data.theme };
  if (data.reminder) {
    await document.fonts.load(`62px ${isFarsi() ? 'Vazirmatn' : '"EB Garamond"'}`, t(LINES[0])).catch(() => {});
    const style = getComputedStyle(document.documentElement);
    const color = (name) => style.getPropertyValue(name).trim();
    reminder.channel = t('evening reminder');
    reminder.accent = color('--c3');
    reminder.lines = LINES.map((line) => t(line));
    reminder.cards = reminder.lines.map((line) => card(line, color));
  }
  remind(reminder).catch(() => { sent = ''; });
}
