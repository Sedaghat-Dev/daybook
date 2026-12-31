// Renders src/assets/logo.svg into one icon per theme (icon.ico, used by the .exe, is linen). Run with: npx electron build/make-icon.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const { THEMES, themed } = require('./palette.cjs');

const SIZES = [16, 24, 32, 48, 64, 128, 256];

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('about:blank');
  for (const theme of THEMES) {
    const svg = Buffer.from(themed(theme)).toString('base64');
    const pngs = [];
    for (const size of SIZES) {
      const url = await win.webContents.executeJavaScript(`new Promise((done) => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = c.height = ${size};
          c.getContext('2d').drawImage(img, 0, 0, ${size}, ${size});
          done(c.toDataURL('image/png'));
        };
        img.src = 'data:image/svg+xml;base64,${svg}';
      })`);
      pngs.push(Buffer.from(url.split(',')[1], 'base64'));
    }
    // an .ico is a small directory followed by the PNG files
    const head = Buffer.alloc(6 + 16 * SIZES.length);
    head.writeUInt16LE(1, 2);
    head.writeUInt16LE(SIZES.length, 4);
    let offset = head.length;
    SIZES.forEach((size, i) => {
      const at = 6 + 16 * i;
      head.writeUInt8(size % 256, at);
      head.writeUInt8(size % 256, at + 1);
      head.writeUInt16LE(1, at + 4);
      head.writeUInt16LE(32, at + 6);
      head.writeUInt32LE(pngs[i].length, at + 8);
      head.writeUInt32LE(offset, at + 12);
      offset += pngs[i].length;
    });
    const ico = Buffer.concat([head, ...pngs]);
    fs.writeFileSync(path.join(__dirname, `icon-${theme}.ico`), ico);
    if (theme === 'linen') fs.writeFileSync(path.join(__dirname, 'icon.ico'), ico);
  }
  app.quit();
});
