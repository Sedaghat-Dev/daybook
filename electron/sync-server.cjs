// Listens on the home network so the phone can sync, even while the window is closed.
const http = require('http');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const load = (name) => import(pathToFileURL(path.join(__dirname, '..', 'shared', name)).href);

const addresses = () => Object.values(os.networkInterfaces()).flat()
  .filter((n) => n && n.family === 'IPv4' && !n.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address))
  .map((n) => n.address);

async function start({ port, host, code, readData, writeData, onSynced }) {
  const { merge, content } = await load('merge.js');
  const { seal, unseal } = await load('wire.js');
  let wantedUntil = 0;

  const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'content-type');
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    if (req.method === 'GET' && req.url === '/hello') {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ app: 'tessera', wants: Date.now() < wantedUntil }));
    }
    if (req.method !== 'POST' || req.url !== '/sync') return res.writeHead(404).end();

    const parts = [];
    let size = 0;
    req.on('data', (part) => {
      size += part.length;
      if (size > 20e6) req.destroy();
      else parts.push(part);
    });
    req.on('end', async () => {
      let theirs;
      try { theirs = await unseal(Buffer.concat(parts), code); } catch { return res.writeHead(403).end(); }
      try {
        // no pause between reading and writing, so a save from the window can't slip in
        const mine = merge(readData() ?? {}, theirs);
        writeData(mine);
        wantedUntil = 0;
        onSynced(content(mine));
        res.end(Buffer.from(await seal(content(mine), code)));
      } catch (error) {
        console.error(error);
        res.writeHead(500).end();
      }
    });
  });
  server.on('error', (error) => console.error('sync is unavailable:', error.message));
  server.listen(port, host);

  const close = () => { server.close(); server.closeAllConnections(); };
  return { want: () => { wantedUntil = Date.now() + 30000; }, addresses, close };
}

module.exports = { start };
