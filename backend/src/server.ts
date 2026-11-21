import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { docker, dockerAvailable } from './docker';
import { LANGUAGES } from './languages';
import { Session } from './session';

const PORT = Number(process.env.PORT ?? 3001);
const here = dirname(fileURLToPath(import.meta.url));
const app = express();

app.get('/api/health', async (_req, res) => {
  res.json({ docker: await dockerAvailable() });
});

app.get('/api/languages', (_req, res) => {
  res.json(Object.values(LANGUAGES).map(({ runner: _r, ...info }) => info));
});

// En production, le backend sert aussi le frontend compilé.
const dist = resolve(here, '../../frontend/dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(resolve(dist, 'index.html')));
}

const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 * 1024 });
wss.on('connection', (ws) => new Session(ws));

server.listen(PORT, async () => {
  console.log(`AlgoViz backend sur http://localhost:${PORT}`);
  const d = await dockerAvailable();
  console.log(d.ok ? `✓ ${d.detail}` : `✗ Docker indisponible : ${d.detail}`);
});

// Nettoyage des conteneurs orphelins à l'arrêt du serveur.
async function shutdown() {
  const r = await docker(['ps', '-q', '--filter', 'label=algoviz=1']);
  const ids = r.stdout.split('\n').filter(Boolean);
  if (ids.length) await docker(['rm', '-f', ...ids]);
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
