import express from 'express';
import { WebSocketServer } from 'ws';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cpus } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';
const FORCE_WASM = process.env.ENGINE_MODE === 'wasm';
const ENGINE_REL = process.env.STOCKFISH_PATH || 'engine/stockfish.exe';
const ENGINE_PATH = path.resolve(ROOT, ENGINE_REL);
const NATIVE_AVAILABLE = !FORCE_WASM && existsSync(ENGINE_PATH);

const totalThreads = cpus().length || 4;
const ENGINE_THREADS = Math.max(1, Math.min(12, Math.floor(totalThreads * 0.6)));
const ENGINE_HASH = 256;

const app = express();
app.disable('x-powered-by');

app.get('/api/engine-info', (_req, res) => {
  res.json({
    native: NATIVE_AVAILABLE,
    engine: 'Stockfish 19',
    threads: ENGINE_THREADS,
    hash: ENGINE_HASH,
    totalThreads,
    reason: FORCE_WASM ? 'forced-wasm' : NATIVE_AVAILABLE ? 'native' : 'binary-missing',
  });
});

app.get('/api/health', (_req, res) => res.json({ ok: true, native: NATIVE_AVAILABLE }));

const distDir = path.join(ROOT, 'dist');
if (existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/^\/(?!api|ws).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res
      .status(200)
      .type('text/plain; charset=utf-8')
      .send('ยังไม่ได้ build หน้าเว็บ: รัน `npm run build` แล้วค่อย `npm start` หรือใช้ `npm run dev:all` ระหว่างพัฒนา');
  });
}

const server = app.listen(PORT, HOST, () => {
  console.log(`♞ Chess Academy server: http://${HOST}:${PORT}`);
  console.log(
    NATIVE_AVAILABLE
      ? `♟ Engine: Stockfish 19 native (${ENGINE_THREADS} threads, ${ENGINE_HASH} MB hash)`
      : '♟ Engine: browser WASM fallback (native binary unavailable or disabled)',
  );
});

const wss = new WebSocketServer({ server, path: '/ws/engine', maxPayload: 64 * 1024 });

wss.on('connection', (ws) => {
  if (!NATIVE_AVAILABLE) {
    ws.close(1013, 'native engine unavailable');
    return;
  }

  const proc = spawn(ENGINE_PATH, [], { cwd: path.dirname(ENGINE_PATH), windowsHide: true });
  let alive = true;

  const send = (data) => {
    if (ws.readyState === ws.OPEN) ws.send(data);
  };

  proc.stdout.setEncoding('utf8');
  let buf = '';
  proc.stdout.on('data', (chunk) => {
    buf += chunk;
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).replace(/\r$/, '');
      buf = buf.slice(idx + 1);
      if (line.length) send(line);
    }
  });

  proc.stderr.setEncoding('utf8');
  proc.stderr.on('data', (chunk) => {
    console.error('[stockfish stderr]', chunk.trim());
  });

  proc.on('error', (err) => {
    alive = false;
    console.error('Failed to start Stockfish:', err.message);
    if (ws.readyState === ws.OPEN) ws.close(1011, 'engine failed to start');
  });

  proc.on('exit', () => {
    alive = false;
    if (ws.readyState === ws.OPEN) ws.close(1012, 'engine exited');
  });

  ws.on('message', (data) => {
    if (!alive) return;
    const text = data.toString('utf8');
    for (const raw of text.split(/\r?\n/)) {
      const cmd = raw.trim();
      if (!cmd) continue;
      // Keep the local engine sandboxed to normal analysis commands.
      if (/^(setoption\s+name\s+(EvalFile|Debug Log File|SyzygyPath))/i.test(cmd)) continue;
      try {
        proc.stdin.write(cmd + '\n');
      } catch {
        /* engine already gone */
      }
    }
  });

  const shutdown = () => {
    if (!alive) return;
    alive = false;
    try {
      proc.stdin.write('quit\n');
    } catch {
      /* ignore */
    }
    setTimeout(() => {
      if (!proc.killed) proc.kill();
    }, 800).unref();
  };

  ws.on('close', shutdown);
  ws.on('error', shutdown);
});
