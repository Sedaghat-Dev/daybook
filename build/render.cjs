// Draws SVGs to PNGs with the Edge that ships with Windows, for the icon scripts.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function withRenderer(work) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'daybook-icons-'));
  const edge = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank']);
  try {
    let port;
    for (let i = 0; i < 100 && !port; i++) {
      await wait(100);
      try { port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { /* not up yet */ }
    }
    let page;
    for (let i = 0; i < 100 && !page; i++) {
      await wait(100);
      page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
    }
    const socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((done) => { socket.onopen = done; });
    let id = 0;
    const pending = new Map();
    socket.onmessage = (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d.result); };
    const run = (expression) => new Promise((done) => {
      pending.set(++id, (r) => done(r.result.value));
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }));
    });
    // `art` is how much of the square the drawing fills, centred
    const png = async (svg, size, art = size) => Buffer.from((await run(`new Promise((done) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = c.height = ${size};
        c.getContext('2d').drawImage(img, ${(size - art) / 2}, ${(size - art) / 2}, ${art}, ${art});
        done(c.toDataURL('image/png'));
      };
      img.src = 'data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}';
    })`)).split(',')[1], 'base64');
    await work(png);
    socket.close();
  } finally {
    edge.kill();
    await wait(500);
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

module.exports = { withRenderer };
