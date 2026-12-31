// Suggests a fix above a misspelled word in any text box. The suggestion leaves
// after five seconds and comes back while the pointer rests on the word.
import { wrong as misspelled, suggest, warmUp } from './dictionary.js';

const WORD = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;
const IGNORED_AFTER = 5000;
const LEFT_AFTER = 700;

let bubble = null;
let hideTimer;
let idleTimer;

const wrong = (word) => word.length > 1 && misspelled(word);

function hide() {
  clearTimeout(hideTimer);
  bubble?.remove();
  bubble = null;
}

function hideIn(ms) {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(hide, ms);
}

// A textarea can't say where a word sits, so lay the same text out in a hidden copy.
function rectOf(area, start, end) {
  const style = getComputedStyle(area);
  const box = area.getBoundingClientRect();
  const copy = document.createElement('div');
  for (const p of ['font', 'letterSpacing', 'lineHeight', 'padding', 'borderWidth', 'borderStyle', 'boxSizing', 'textTransform', 'wordSpacing', 'tabSize', 'direction', 'unicodeBidi']) copy.style[p] = style[p];
  Object.assign(copy.style, {
    position: 'fixed', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word',
    left: box.x + 'px', top: box.y - area.scrollTop + 'px',
    width: area.clientWidth + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth) + 'px',
  });
  const mark = document.createElement('span');
  mark.textContent = area.value.slice(start, end);
  copy.append(area.value.slice(0, start), mark, area.value.slice(end));
  document.body.append(copy);
  const rect = mark.getBoundingClientRect();
  copy.remove();
  return rect;
}

// Centers the suggestion just above the word.
function place(area, start, end) {
  if (!bubble || !area.isConnected) return;
  const rect = rectOf(area, start, end);
  const size = bubble.getBoundingClientRect();
  bubble.style.left = Math.min(Math.max(8, rect.x + rect.width / 2 - size.width / 2), innerWidth - size.width - 8) + 'px';
  bubble.style.top = Math.max(8, rect.y - size.height - 4) + 'px';
}

function show(area, word, start) {
  const best = suggest(word);
  if (!best) return;
  const end = start + word.length;
  if (bubble?.dataset.at === start + word) return;
  hide();
  bubble = document.createElement('button');
  bubble.type = 'button';
  bubble.className = 'fix';
  bubble.popover = 'manual';
  bubble.textContent = best;
  bubble.dataset.at = start + word;
  bubble.onpointerdown = (e) => e.preventDefault(); // keep the caret in the text
  bubble.onpointerenter = () => clearTimeout(hideTimer);
  bubble.onpointerleave = () => hideIn(LEFT_AFTER);
  bubble.onclick = () => {
    if (area.value.slice(start, end) === word) {
      const caret = area.selectionStart;
      area.setRangeText(best, start, end);
      const moved = caret >= end ? caret + best.length - word.length : caret;
      area.setSelectionRange(moved, moved);
      area.dispatchEvent(new Event('input', { bubbles: true }));
      area.focus();
    }
    hide();
  };
  (area.closest('dialog') ?? document.body).append(bubble);
  bubble.showPopover();
  place(area, start, end);
  // if the pop-up is still sliding in, place it again once it has settled
  Promise.allSettled((area.closest('dialog')?.getAnimations() ?? []).map((a) => a.finished)).then(() => place(area, start, end));
  hideIn(IGNORED_AFTER);
}

const words = (text) => [...text.matchAll(WORD)].map((m) => ({ word: m[0], start: m.index, end: m.index + m[0].length }));

export function watchSpelling() {
  if (matchMedia('(pointer: coarse)').matches) return;
  // loading the dictionary stalls the app for a moment, so it waits until the opening is over
  addEventListener('opened', () => warmUp(900), { once: true });

  document.addEventListener('input', (e) => {
    const area = e.target;
    if (!(area instanceof HTMLTextAreaElement)) return;
    clearTimeout(idleTimer);
    const caret = area.selectionStart;
    // drop a suggestion whose word has been edited
    if (bubble && !words(area.value).some((w) => bubble.dataset.at === w.start + w.word)) hide();
    const check = () => {
      const last = words(area.value.slice(0, caret)).at(-1);
      // only the word just finished, and only if it ends at or next to the caret
      if (last && caret - last.end <= 1 && wrong(last.word)) show(area, last.word, last.start);
    };
    if (/[^A-Za-z'’]/.test(area.value[caret - 1] ?? '')) check();
    else idleTimer = setTimeout(() => { if (area.isConnected) check(); }, 1200);
  });

  let over = '';
  document.addEventListener('pointermove', (e) => {
    const area = e.target;
    if (!(area instanceof HTMLTextAreaElement)) {
      if (over && !e.target.closest?.('.fix')) { over = ''; if (bubble) hideIn(LEFT_AFTER); }
      return;
    }
    const hit = words(area.value).find((w) => {
      const r = rectOf(area, w.start, w.end);
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2;
    });
    const id = hit && wrong(hit.word) ? hit.start + hit.word : '';
    if (id) {
      if (id !== over) show(area, hit.word, hit.start);
      clearTimeout(hideTimer);
    } else if (over && bubble) hideIn(LEFT_AFTER);
    over = id;
  });
}
