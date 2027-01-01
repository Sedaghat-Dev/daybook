// Renders src/assets/logo.svg into one icon per theme (icon.ico, used by the .exe, is linen). Run with: node build/make-icon.cjs
const fs = require('fs');
const path = require('path');
const { THEMES, themed } = require('./palette.cjs');
const { withRenderer } = require('./render.cjs');

const SIZES = [16, 24, 32, 48, 64, 128, 256];

withRenderer(async (png) => {
  for (const theme of THEMES) {
    const pngs = [];
    for (const size of SIZES) pngs.push(await png(themed(theme), size));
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
});
