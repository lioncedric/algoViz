import './env';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { aiStatus } from './claude';
import { docker, dockerAvailable } from './docker';
import { LANGUAGES } from './languages';
import { createProject, deleteProject, getProject, listProjects, updateProject } from './projects';
import { Session } from './session';
import { MAX_UPLOAD_BYTES, saveUpload } from './uploads';

const PORT = Number(process.env.PORT ?? 3001);
const here = dirname(fileURLToPath(import.meta.url));
const app = express();

app.get('/api/health', async (_req, res) => {
  res.json({ docker: await dockerAvailable() });
});

app.get('/api/languages', (_req, res) => {
  res.json(Object.values(LANGUAGES).map(({ runner: _r, ...info }) => info));
});

// Adaptation par IA : état de la configuration Claude et modèles disponibles pour le compte.
app.get('/api/ai', async (req, res) => {
  res.json(await aiStatus(req.query.refresh === '1'));
});

// Projets enregistrés (dossier projects/).
const json = express.json({ limit: '1mb' });
app.get('/api/projects', (_req, res) => {
  res.json(listProjects());
});
app.get('/api/projects/:id', (req, res) => {
  const p = getProject(req.params.id);
  if (p) res.json(p);
  else res.status(404).json({ error: 'Projet introuvable' });
});
app.post('/api/projects', json, (req, res) => {
  try {
    res.status(201).json(createProject(req.body ?? {}));
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});
app.put('/api/projects/:id', json, (req, res) => {
  try {
    const p = updateProject(req.params.id, req.body ?? {});
    if (p) res.json(p);
    else res.status(404).json({ error: 'Projet introuvable' });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});
app.delete('/api/projects/:id', (req, res) => {
  if (deleteProject(req.params.id)) res.status(204).end();
  else res.status(404).json({ error: 'Projet introuvable' });
});

// Zip d'un projet à adapter (trop gros pour le WebSocket). L'adaptation le référence par son id.
app.post('/api/uploads', express.raw({ type: () => true, limit: MAX_UPLOAD_BYTES }), (req, res) => {
  try {
    res.json({ id: saveUpload(req.body as Buffer) });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});
app.use('/api', ((err, _req, res, _next) => {
  const tooLarge = (err as { type?: string }).type === 'entity.too.large';
  res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? `Archive trop volumineuse (max ${MAX_UPLOAD_BYTES / 1024 / 1024} Mo).` : (err as Error).message });
}) as express.ErrorRequestHandler);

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
