// Runs the engine API server + Vite dev server together for development.
import { spawn } from 'node:child_process';

const API_PORT = process.env.API_PORT || '8787';
const children = [];

function run(cmd, args, extraEnv = {}) {
  const child = spawn(cmd, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ...extraEnv },
  });
  children.push(child);
  child.on('exit', (code) => {
    if (code && code !== 0) process.exitCode = code;
  });
  return child;
}

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
run(npx, ['vite'], { API_PORT });
run(process.execPath, ['server/index.mjs'], { PORT: API_PORT });

const stop = () => {
  for (const c of children) {
    if (!c.killed) c.kill();
  }
  process.exit();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
