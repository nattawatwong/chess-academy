#!/usr/bin/env node
/**
 * Builds the static site for GitHub Pages (WASM engine, no server required).
 * Derives the base path from the git "origin" remote, e.g.:
 *   https://github.com/<user>/chess-academy.git  →  BASE_PATH=/chess-academy/
 *   https://github.com/<user>/<user>.github.io.git → BASE_PATH=/
 *
 * Usage: npm run build:pages   (override with BASE_PATH=/anything/ if needed)
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function repoNameFromGit() {
  try {
    const url = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: ROOT, encoding: 'utf8' }).trim();
    const name = url.replace(/\/+$/, '').replace(/\.git$/, '').split(/[/:]/).pop();
    return name || '';
  } catch {
    return '';
  }
}

const repo = repoNameFromGit();
const basePath = process.env.BASE_PATH || (repo ? (/\.github\.io$/i.test(repo) ? '/' : `/${repo}/`) : '/');

console.log(`Building static site for GitHub Pages • BASE_PATH=${basePath}`);
const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const result = spawnSync(process.execPath, [viteBin, 'build'], {
  cwd: ROOT,
  stdio: 'inherit',
  env: { ...process.env, BASE_PATH: basePath, STATIC_HOST: '1' },
});
if (result.status !== 0) process.exit(result.status ?? 1);

// Skip Jekyll processing on GitHub Pages so every built file is served as-is.
fs.writeFileSync(path.join(ROOT, 'dist', '.nojekyll'), '');
console.log('✓ Static build ready in dist/ (with .nojekyll and 404.html fallback)');
