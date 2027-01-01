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
  'what made you pause today?',
  'a small moment, before sleep',
  'how did the day feel?',
  'set the day down gently',
  'anything you’d like to remember?',
  'what was the best part?',
  'even one word counts',
  'something small made today yours',
  'before the lights go out',
  'what would you like to leave here?',
  'today happened once. keep a little',
  'who was in your day?',
  'slow down for a line',
  'what color was today?',
  'your page kept your place',
];

// Only the words, with room around them, and the year's five colors as small dots beneath.
function card(line, color) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 512 });
  const g = canvas.getContext('2d');
  g.fillStyle = color('--card');
  g.fillRect(0, 0, 1024, 512);

  const family = isFarsi() ? '"Vazirmatn"' : '"EB Garamond"';
  g.direction = isFarsi() ? 'rtl' : 'ltr'; // by the words, whatever the layout
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color('--text');
  let size = isFarsi() ? 52 : 60;
  do { g.font = `${size}px ${family}, serif`; size -= 2; } while (g.measureText(line).width > 860);
  g.fillText(line, 512, 236);

  [1, 3, 5, 7, 9].forEach((c, i) => {
    g.fillStyle = color(`--c${c}`);
    g.beginPath();
    g.arc(512 + (i - 2) * 30, 336, 6, 0, 2 * Math.PI);
    g.fill();
  });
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
