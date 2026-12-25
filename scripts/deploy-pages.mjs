#!/usr/bin/env node
/**
 * Builds the static site and publishes it to the `gh-pages` branch,
 * which GitHub Pages serves at https://<user>.github.io/<repo>/.
 *
 * The working tree and `main` branch are left untouched: the built `dist/`
 * folder is committed as a single fresh commit on `gh-pages` using a
 * temporary git index.
 *
 * Usage: npm run deploy
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

function git(args, opts = {}) {
  return execFileSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...opts,
  }).trim();
}

let remoteUrl = '';
try {
  remoteUrl = git(['remote', 'get-url', 'origin']);
} catch {
  console.error('✗ No git remote "origin". Create a GitHub repository and add it with: git remote add origin <url>');
  process.exit(1);
}

// 1. Build the static site (WASM engine, base path derived from the repo name).
const build = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-pages.mjs')], {
  cwd: ROOT,
  stdio: 'inherit',
});
if (build.status !== 0) process.exit(build.status ?? 1);

// 2. Turn dist/ into a commit on the gh-pages branch without touching main or the working tree.
//    Treating dist/ as the work-tree root makes its files land at the root of gh-pages
//    (so index.html is at https://<user>.github.io/<repo>/index.html).
const gitDir = git(['rev-parse', '--absolute-git-dir']);
const tmpIndex = path.join(os.tmpdir(), `chess-academy-gh-pages-${process.pid}.index`);
fs.rmSync(tmpIndex, { force: true });
const pageEnv = {
  ...process.env,
  GIT_DIR: gitDir,
  GIT_WORK_TREE: DIST,
  GIT_INDEX_FILE: tmpIndex,
};
let commit = '';
try {
  execFileSync('git', ['-C', DIST, 'add', '-A', '-f', '.'], {
    env: pageEnv,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  const tree = execFileSync('git', ['-C', DIST, 'write-tree'], {
    env: pageEnv,
    encoding: 'utf8',
  }).trim();
  const message = `Deploy static site (${new Date().toISOString()})`;
  commit = execFileSync('git', ['-C', DIST, 'commit-tree', tree, '-m', message], {
    env: pageEnv,
    encoding: 'utf8',
  }).trim();
} catch (err) {
  console.error('✗ Could not create the gh-pages commit. Make sure git user.name and user.email are configured.');
  console.error(String(err?.stderr || err?.message || err).trim());
  process.exit(1);
} finally {
  fs.rmSync(tmpIndex, { force: true });
}

// 3. Force-push the fresh orphan commit to gh-pages (history stays one commit).
console.log(`↑ Publishing ${commit.slice(0, 7)} to origin/gh-pages ...`);
const push = spawnSync('git', ['push', '--force', 'origin', `${commit}:refs/heads/gh-pages`], {
  cwd: ROOT,
  stdio: 'inherit',
});
if (push.status !== 0) process.exit(push.status ?? 1);

const cleaned = remoteUrl.replace(/\.git$/i, '').replace(/\/+$/, '');
const match = cleaned.match(/github\.com[/:]([^/]+)\/([^/]+)$/i);
if (match && !match[1].startsWith('file:')) {
  const [, owner, repo] = match;
  const url = /\.github\.io$/i.test(repo)
    ? `https://${owner}.github.io/`
    : `https://${owner}.github.io/${repo}/`;
  console.log(`✓ Published! If GitHub Pages is enabled for the gh-pages branch, the site is at: ${url}`);
  console.log('  (The first deployment can take a minute to go live; later pushes update in under a minute.)');
}
