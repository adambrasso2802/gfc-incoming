import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ANALYSIS_PATH, readJson } from '../lib/io.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.use(express.static(__dirname));

app.get('/api/data', async (_req, res) => {
  const data = await readJson(ANALYSIS_PATH, null);
  if (!data) return res.status(404).json({ error: 'analysis.json not found. Run npm run scrape && npm run analyse.' });
  res.json(data);
});

let refreshing = false;
let refreshLog = [];
app.post('/api/refresh', async (req, res) => {
  if (refreshing) return res.status(409).json({ error: 'refresh already in progress' });
  refreshing = true;
  refreshLog = [];
  res.json({ ok: true, started_at: new Date().toISOString() });

  const run = (cmd, args) => new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: ROOT, env: process.env });
    child.stdout.on('data', d => { const s = d.toString(); refreshLog.push(s); process.stdout.write(s); });
    child.stderr.on('data', d => { const s = d.toString(); refreshLog.push(s); process.stderr.write(s); });
    child.on('exit', code => code === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(' ')} exited ${code}`)));
  });

  try {
    await run('node', ['src/scrapers/index.js', '--force']);
    await run('node', ['src/analysis/synthesise.js']);
    console.log('[refresh] cycle complete');
  } catch (err) {
    console.error('[refresh] failed:', err.message);
  } finally {
    refreshing = false;
  }
});

app.get('/api/refresh/status', (_req, res) => {
  res.json({ refreshing, log: refreshLog.slice(-50) });
});

app.listen(PORT, () => {
  console.log(`[dashboard] http://localhost:${PORT}`);
});
