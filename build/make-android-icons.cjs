// Draws the foreground of the phone's launcher icon in each theme. Run with: npx electron build/make-android-icons.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const { THEMES, themed } = require('./palette.cjs');

const res = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('about:blank');
  for (const theme of THEMES) {
    const tiles = themed(theme).replace(/<rect[^>]*class="backing"\/>/, '');
    for (const [name, scale] of Object.entries(DENSITIES)) {
      const size = 108 * scale;
      // launchers crop this to a circle or squircle, so the tiles stay well inside it
      const art = size * 0.64;
      const data = await win.webContents.executeJavaScript(`new Promise((done) => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = c.height = ${size};
          c.getContext('2d').drawImage(img, (${size} - ${art}) / 2, (${size} - ${art}) / 2, ${art}, ${art});
          done(c.toDataURL('image/png'));
        };
        img.src = 'data:image/svg+xml;base64,${Buffer.from(tiles).toString('base64')}';
      })`);
      const png = Buffer.from(data.split(',')[1], 'base64');
      fs.writeFileSync(path.join(res, `mipmap-${name}`, `ic_launcher_foreground_${theme}.png`), png);
      if (theme === 'linen') fs.writeFileSync(path.join(res, `mipmap-${name}`, 'ic_launcher_foreground.png'), png);
    }
  }
  app.quit();
});
