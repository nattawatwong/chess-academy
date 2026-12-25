#!/usr/bin/env node
/**
 * Downloads the official Stockfish 19 binary for this OS/CPU into engine/
 * so the server can run the native engine (fastest mode). Without it the app
 * automatically falls back to the bundled Stockfish 19 Lite WASM engine.
 *
 * Usage: npm run fetch-engine
 * Source: https://github.com/official-stockfish/Stockfish/releases/tag/sf_19 (GPLv3)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ENGINE_DIR = path.join(ROOT, 'engine');
const TAG = 'sf_19';

function pickAsset() {
  const platform = process.platform;
  const arch = process.arch;
  if (platform === 'win32' && arch === 'x64') {
    return { asset: 'stockfish-windows-x86-64-universal.zip', out: 'stockfish.exe' };
  }
  if (platform === 'win32' && arch === 'arm64') {
    return { asset: 'stockfish-windows-arm64-universal.zip', out: 'stockfish.exe' };
  }
  if (platform === 'darwin') {
    return { asset: 'stockfish-macos-universal.tar.gz', out: 'stockfish' };
  }
  if (platform === 'linux' && arch === 'x64') {
    return { asset: 'stockfish-linux-x86-64-universal.tar.gz', out: 'stockfish' };
  }
  if (platform === 'linux' && arch === 'arm64') {
    return { asset: 'stockfish-linux-arm64-universal.tar.gz', out: 'stockfish' };
  }
  throw new Error(`No official Stockfish 19 build for ${platform}/${arch}. Put a binary at engine/ manually (see README) or use the WASM fallback.`);
}

function extract(archive, dest) {
  // bsdtar (Windows 10+, macOS) and GNU tar cannot all read zip, so try both tools.
  const attempts =
    archive.endsWith('.zip')
      ? [
          ['tar', ['-xf', archive, '-C', dest]],
          ['unzip', ['-q', archive, '-d', dest]],
        ]
      : [
          ['tar', ['-xzf', archive, '-C', dest]],
        ];
  let lastErr = null;
  for (const [cmd, args] of attempts) {
    try {
      execFileSync(cmd, args, { stdio: 'ignore' });
      return;
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`Could not extract ${path.basename(archive)}: ${lastErr?.message ?? 'unknown error'}`);
}

function findBinary(dir) {
  let best = null;
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      const lower = entry.name.toLowerCase();
      if (/\.(txt|md|json|yml|yaml|png|zip|gz)$/.test(lower)) continue;
      if (lower.startsWith('stockfish') && (!best || full.length < best.length)) best = full;
    }
  };
  walk(dir);
  return best;
}

const { asset, out } = pickAsset();
const target = path.join(ENGINE_DIR, out);

if (fs.existsSync(target) && !process.argv.includes('--force')) {
  console.log(`✓ Native engine already present: ${path.relative(ROOT, target)} (use --force to replace)`);
  process.exit(0);
}

const url = `https://github.com/official-stockfish/Stockfish/releases/download/${TAG}/${asset}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stockfish19-'));
const archive = path.join(tmp, asset);

console.log(`↓ Downloading ${asset} (Stockfish 19 official, GPLv3)...`);
const res = await fetch(url, { redirect: 'follow' });
if (!res.ok || !res.body) throw new Error(`Download failed: HTTP ${res.status} ${url}`);
await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(archive));

const unpack = path.join(tmp, 'unpack');
fs.mkdirSync(unpack, { recursive: true });
extract(archive, unpack);
const binary = findBinary(unpack);
if (!binary) throw new Error('Stockfish binary not found inside the archive.');
fs.mkdirSync(ENGINE_DIR, { recursive: true });
fs.copyFileSync(binary, target);
if (process.platform !== 'win32') fs.chmodSync(target, 0o755);
fs.rmSync(tmp, { recursive: true, force: true });

console.log(`✓ Installed ${path.relative(ROOT, target)} — start the app with "npm start" (native engine, up to 12 threads).`);
