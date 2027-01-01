// The logo in each theme's colors, read from src/style.css so the two never drift apart.
const fs = require('fs');
const path = require('path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');
const THEMES = ['linen', 'matcha', 'graphite', 'clay', 'slate', 'walnut'];

function themed(theme) {
  const block = read('style.css').match(new RegExp(`\\[data-theme="${theme}"\\] \\{([^}]*)\\}`))[1];
  const value = (name) => block.match(new RegExp(`--${name}: (#[0-9a-f]{6})`))[1];
  return read('assets/logo.svg')
    .replace(/var\(--(c\d+),#[0-9a-f]{6}\)/g, (_, name) => value(name))
    .replace('fill="#ece5d8" class="backing"', `fill="${value('bg')}" class="backing"`);
}

module.exports = { THEMES, themed };
