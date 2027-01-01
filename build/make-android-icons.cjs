// Draws the foreground of the phone's launcher icon in each theme. Run with: node build/make-android-icons.cjs
const fs = require('fs');
const path = require('path');
const { THEMES, themed } = require('./palette.cjs');
const { withRenderer } = require('./render.cjs');

const res = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

withRenderer(async (draw) => {
  for (const theme of THEMES) {
    const tiles = themed(theme).replace(/<rect[^>]*class="backing"\/>/, '');
    for (const [name, scale] of Object.entries(DENSITIES)) {
      const size = 108 * scale;
      // launchers crop this to a circle or squircle, so the tiles stay well inside it
      const png = await draw(tiles, size, size * 0.64);
      fs.writeFileSync(path.join(res, `mipmap-${name}`, `ic_launcher_foreground_${theme}.png`), png);
      if (theme === 'linen') fs.writeFileSync(path.join(res, `mipmap-${name}`, 'ic_launcher_foreground.png'), png);
    }
  }
});
