// English spelling from a dictionary bundled with the app: no internet, same on any device.
import nspell from 'nspell';
import aff from '../node_modules/dictionary-en/index.aff?raw';
import dic from '../node_modules/dictionary-en/index.dic?raw';

// everyday slips the dictionary ranks badly
const COMMON = {
  teh: 'the', dont: "don't", doesnt: "doesn't", didnt: "didn't", isnt: "isn't", wasnt: "wasn't",
  im: "I'm", ive: "I've", wierd: 'weird',
};

let checker;
const load = () => (checker ??= nspell(aff, dic));

export const warmUp = (after) => setTimeout(load, after);

export function wrong(word) {
  const w = word.replaceAll('’', "'");
  return Object.hasOwn(COMMON, w.toLowerCase()) || !load().correct(w);
}

export function suggest(word) {
  const w = word.replaceAll('’', "'");
  const known = COMMON[w.toLowerCase()];
  if (!known) return load().suggest(w)[0];
  return w[0] === w[0].toUpperCase() ? known[0].toUpperCase() + known.slice(1) : known;
}
