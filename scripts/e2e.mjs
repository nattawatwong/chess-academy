#!/usr/bin/env node
/**
 * End-to-end tests for Chess Academy.
 *
 * Usage:
 *   npm run build
 *   npm run e2e
 *
 * Requires a local Chrome/Edge (set CHROME_PATH to override the browser binary).
 * The script starts its own production server on port 8799 (override with E2E_PORT)
 * so it never interferes with a dev server. Set E2E_BASE_URL to test an already
 * running deployment instead (the script will not spawn a server in that case).
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const EXTERNAL_BASE = process.env.E2E_BASE_URL;
const PORT = Number(process.env.E2E_PORT || 8799);
const BASE = (EXTERNAL_BASE || `http://127.0.0.1:${PORT}`).replace(/\/+$/, '');
const FAIL_DIR = path.join(os.tmpdir(), 'chess-academy-e2e');

const PREMIUM = '★';
const PREFIX = 'chess-academy:v1:';

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  throw new Error('ไม่พบ Chrome/Edge สำหรับรัน E2E — ตั้งค่าตัวแปรแวดล้อม CHROME_PATH ให้ชี้ไปที่เบราว์เซอร์');
}

async function fetchOk(url, timeoutMs = 1500) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureServer() {
  if (EXTERNAL_BASE) {
    assert.ok(await fetchOk(`${BASE}/api/health`, 4000), `เชื่อมต่อ E2E_BASE_URL ไม่ได้: ${BASE}`);
    return null;
  }
  if (await fetchOk(`${BASE}/api/health`)) {
    // Something is already listening on the test port; reuse it.
    return null;
  }
  assert.ok(existsSync(path.join(ROOT, 'dist', 'index.html')), 'ยังไม่ได้ build — รัน `npm run build` ก่อน `npm run e2e`');
  const proc = spawn(process.execPath, ['server/index.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
    stdio: 'ignore',
    windowsHide: true,
  });
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (await fetchOk(`${BASE}/api/health`)) {
      if (proc.exitCode !== null) throw new Error(`เซิร์ฟเวอร์ทดสอบหยุดทำงานทันที (exit ${proc.exitCode})`);
      return proc;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  try {
    proc.kill();
  } catch {
    /* ignore */
  }
  throw new Error(`เซิร์ฟเวอร์ทดสอบไม่ตอบสนองภายใน 20 วินาทีที่ ${BASE}`);
}

/* ------------------------------------------------------------------ */
/*  Test runner                                                        */
/* ------------------------------------------------------------------ */

const results = [];
let browser = null;
const openPages = new Set();

function attachErrorCollector(page) {
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

async function openPage(viewport = { width: 1440, height: 950 }, extra = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ...extra });
  const page = await ctx.newPage();
  const errors = attachErrorCollector(page);
  openPages.add(page);
  return { ctx, page, errors };
}

async function afterTest() {
  for (const p of [...openPages]) {
    openPages.delete(p);
    try {
      await p.context().close();
    } catch {
      /* ignore */
    }
  }
}

async function step(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    await afterTest();
    const ms = Date.now() - t0;
    results.push({ name, ok: true, ms });
    console.log(`  ✓ ${name} (${(ms / 1000).toFixed(1)}s)`);
  } catch (err) {
    const ms = Date.now() - t0;
    results.push({ name, ok: false, ms, error: err });
    console.log(`  ✗ ${name} (${(ms / 1000).toFixed(1)}s)`);
    console.log(`    ${String(err && err.message ? err.message : err).split('\n')[0]}`);
    try {
      mkdirSync(FAIL_DIR, { recursive: true });
      const slug = name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
      for (const p of [...openPages]) {
        const shot = path.join(FAIL_DIR, `${slug}.png`);
        await p.screenshot({ path: shot, fullPage: false });
        console.log(`    ภาพหน้าจอ: ${shot}`);
      }
    } catch {
      /* ignore */
    }
    await afterTest();
  }
}

/* ------------------------------------------------------------------ */
/*  Page helpers                                                       */
/* ------------------------------------------------------------------ */

const sq = (page, s) => page.locator(`.board-grid [data-square="${s}"]`).first();

function waitAiReply(page, timeout = 45000) {
  return page.waitForFunction(
    () => {
      const tds = [...document.querySelectorAll('.move-table td:nth-child(3)')];
      return tds.length > 0 && (tds[tds.length - 1].textContent || '').trim().length > 0;
    },
    null,
    { timeout },
  );
}

function waitMoves(page, count) {
  return page.waitForFunction((n) => document.querySelectorAll('.rv-moves .rv-move-btn').length === n, count, {
    timeout: 120000,
  });
}

async function importWithModal(page, text, useExample = false) {
  await page.getByRole('button', { name: /นำเข้า PGN \/ FEN/ }).click();
  await page.waitForSelector('.modal-card');
  if (useExample) {
    await page.getByRole('button', { name: /ใช้ตัวอย่าง/ }).click();
  } else {
    await page.locator('#import-text').fill(text);
  }
  await page.getByRole('button', { name: /นำเข้าและวิเคราะห์/ }).click();
  await page.waitForSelector('.modal-card', { state: 'detached', timeout: 5000 });
}

/* ------------------------------------------------------------------ */
/*  Tests                                                              */
/* ------------------------------------------------------------------ */

async function run() {
  let serverInfo = null;
  try {
    const res = await fetch(`${BASE}/api/engine-info`, { signal: AbortSignal.timeout(3000) });
    serverInfo = await res.json();
  } catch {
    serverInfo = null;
  }
  console.log(`E2E • ${BASE} • engine: ${serverInfo?.engine ?? 'unknown'} (${serverInfo?.native ? 'native' : 'wasm fallback'})`);

  /* ---------- 1. Route smoke tests ---------- */
  await step('routes: หน้าเว็บหลักทั้ง 6 เส้นทาง + 404 ทำงานได้', async () => {
    const { page, errors } = await openPage();
    const cases = [
      { path: '/', title: /ห้องเรียนหมากรุกสากล/, selector: '.hero-title' },
      { path: '/learn', title: /หลักสูตรเรียนหมากรุก/, selector: '.lesson-card' },
      { path: '/learn/board-basics', title: /กระดานและเป้าหมายของเกม/, selector: '.lesson-stage' },
      { path: '/puzzles', title: /โจทย์ tactic คัดเกรด/, selector: '.puzzle-layout' },
      { path: '/play', title: /เล่นกับ Stockfish 19/, selector: '.play-setup-layout' },
      { path: '/analysis', title: /วิเคราะห์เกมด้วย Stockfish 19/, selector: '.an-layout' },
    ];
    for (const c of cases) {
      await page.goto(BASE + c.path, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector(c.selector, { timeout: 15000 });
      assert.match(await page.title(), c.title, `title ไม่ถูกต้องที่ ${c.path}`);
    }
    await page.goto(BASE + '/does-not-exist', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.empty-state');
    assert.match(await page.locator('.empty-state').innerText(), /ไม่พบหน้าที่คุณกำลังหา/);
    await page.waitForTimeout(300);
    assert.deepEqual(errors, [], 'ต้องไม่มี console/page error');
  });

  /* ---------- 2. Lesson flow ---------- */
  await step('บทเรียน: อ่าน → ตอบคำถาม → เดินหมาก → จบบทเรียน และบันทึกความคืบหน้า', async () => {
    const { page, errors } = await openPage();
    await page.goto(`${BASE}/learn/board-basics`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.lesson-stage');
    const next = page.locator('.lesson-footer .btn-primary');

    // step 1 (read) → step 2 (quiz)
    await next.click();
    await page.waitForSelector('.quiz-question');
    await page.locator('.quiz-option').filter({ hasText: 'h1' }).first().click();
    await page.waitForSelector('.lesson-feedback.tone-ok', { timeout: 5000 });
    await next.click();

    // step 3 (read) → step 4 (quiz)
    await page.waitForSelector('.step-title:has-text("กองทัพสองฝ่าย")');
    await next.click();
    await page.waitForSelector('.quiz-question');
    await page.locator('.quiz-option').filter({ hasText: 'รุกจนราชาของคู่ต่อสู้ (checkmate)' }).first().click();
    await page.waitForSelector('.lesson-feedback.tone-ok', { timeout: 5000 });
    await next.click();

    // step 5 (read) → step 6 (move)
    await page.waitForSelector('.step-title:has-text("ทำไมต้องควบคุมศูนย์กลาง")');
    await next.click();
    await page.waitForSelector('.step-title:has-text("เปิดเกมด้วยเบี้ย")');
    await sq(page, 'e2').click();
    await sq(page, 'e4').click();
    await page.waitForSelector('.lesson-feedback.tone-ok', { timeout: 6000 });
    await page.waitForFunction(() => {
      const b = document.querySelector('.lesson-footer .btn-primary');
      return b && !b.disabled && /จบบทเรียน/.test(b.textContent || '');
    });
    await next.click();
    await page.waitForSelector('.lesson-complete', { timeout: 5000 });
    const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), PREFIX + 'lesson-progress');
    assert.equal(stored?.['board-basics']?.completed, true, 'ต้องบันทึกว่าจบบทเรียนแล้ว');
    await page.waitForTimeout(300);
    assert.deepEqual(errors, []);
  });

  /* ---------- 2b. Lesson progress system ---------- */
  await step('ความคืบหน้าบทเรียน: บันทึกรายขั้น แสดงในหน้าหลักสูตร/หน้าแรก และรองรับข้อมูลรูปแบบเก่า', async () => {
    const { page, errors } = await openPage();
    const flat = (s) => s.replace(/\s+/g, ' ').trim();
    await page.goto(`${BASE}/learn/board-basics`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.lesson-stage');
    const next = page.locator('.lesson-footer .btn-primary');
    const sideCount = page.locator('.lesson-side-progress-top span');
    const headerCount = page.locator('.lesson-header-progress-top span');
    const sideDone = () => page.locator('.lesson-side-progress .lesson-step-seg.is-done').count();

    assert.match(flat(await sideCount.innerText()), /ทำแล้ว 0 จาก 6 ขั้นตอน/);
    assert.equal(await sideDone(), 0);

    // Finish step 1 (read) → progress should be saved per step.
    await next.click();
    await page.waitForSelector('.quiz-question');
    assert.match(flat(await sideCount.innerText()), /ทำแล้ว 1 จาก 6 ขั้นตอน/);
    assert.match(flat(await headerCount.innerText()), /ทำแล้ว 1 จาก 6 ขั้นตอน/);
    assert.equal(await sideDone(), 1);
    assert.match(await page.locator('.lesson-header-progress-top strong').innerText(), /17%/);
    const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), PREFIX + 'lesson-progress');
    assert.deepEqual(saved?.['board-basics']?.completedSteps, [0], 'ต้องบันทึกขั้นที่ทำแล้วเป็นรายขั้น');
    assert.equal(saved?.['board-basics']?.step, 1);
    assert.equal(saved?.['board-basics']?.completed, false);

    // Reload → resume at step 2 with saved progress intact.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.quiz-question');
    assert.match(flat(await sideCount.innerText()), /ทำแล้ว 1 จาก 6 ขั้นตอน/);

    // Jump to the last step, solve it, then press finish: must route to the first unfinished step.
    await page.locator('.lesson-step-btn').nth(5).click();
    await page.waitForSelector('.step-title:has-text("เปิดเกมด้วยเบี้ย")');
    await sq(page, 'e2').click();
    await sq(page, 'e4').click();
    await page.waitForSelector('.lesson-feedback.tone-ok', { timeout: 6000 });
    await page.waitForFunction(() => {
      const b = document.querySelector('.lesson-footer .btn-primary');
      return b && !b.disabled && /จบบทเรียน/.test(b.textContent || '');
    });
    await next.click();
    await page.waitForSelector('.lesson-step-notice');
    assert.match(flat(await page.locator('.lesson-step-notice').innerText()), /ยังเหลืออีก 4 ขั้นตอน/);
    assert.equal(await page.locator('.lesson-complete').count(), 0, 'ยังไม่ครบทุกขั้นตอนต้องยังไม่จบบทเรียน');
    assert.match(flat(await page.locator('.step-counter').innerText()), /ขั้นตอนที่ 2 จาก 6/);
    assert.match(flat(await sideCount.innerText()), /ทำแล้ว 2 จาก 6 ขั้นตอน/);
    assert.equal(await sideDone(), 2);

    // Learn page dashboard reflects partial progress.
    await page.goto(`${BASE}/learn`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.lesson-card');
    assert.match(flat(await page.locator('.learn-overview-title').innerText()), /เรียนจบแล้ว 0 จาก 11 บทเรียน/);
    assert.match(await page.locator('.learn-overview-pct').innerText(), /3%/);
    const statText = flat(await page.locator('.learn-progress-stats').innerText());
    assert.match(statText, /0\/11 บทที่เรียนจบ/);
    assert.match(statText, /1 บทที่กำลังเรียน/);
    assert.match(statText, /2\/73 ขั้นตอนที่ทำแล้ว/);
    const firstModule = page.locator('.learn-module').first();
    const firstModuleProgress = flat(await firstModule.locator('.learn-module-progress').innerText());
    assert.match(firstModuleProgress, /0\/5 บท • กำลังเรียน 1/);
    assert.match(firstModuleProgress, /ทำแล้ว 2\/34 ขั้นตอน • 6%/);
    const firstCard = firstModule.locator('.lesson-card').first();
    assert.match((await firstCard.getAttribute('class')) || '', /is-started/);
    const firstCardText = flat(await firstCard.innerText());
    assert.match(firstCardText, /ขั้นที่ 2 จาก 6 • ทำแล้ว 2 ขั้นตอน/);
    assert.match(firstCardText, /33%/);
    assert.equal(await firstCard.locator('.lesson-step-seg.is-done').count(), 2);
    assert.equal(await firstCard.locator('.lesson-step-seg').count(), 6);
    assert.match(flat(await page.locator('.learn-resume').innerText()), /ขั้นที่ 2 จาก 6 • ทำแล้ว 2 ขั้นตอน/);
    assert.match(flat(await page.locator('.page-actions .btn-primary').innerText()), /เรียนต่อ บทที่ 1 • ขั้นที่ 2/);

    // Home page reflects the same partial progress.
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.hero-title');
    assert.match(flat(await page.locator('.hero-actions .btn-primary').innerText()), /เรียนต่อ: กระดานและเป้าหมายของเกม/);
    const note = flat(await page.locator('.hero-progress-note').innerText());
    assert.match(note, /เรียนจบแล้ว 0\/11 บท • ทำแล้ว 2\/73 ขั้นตอน/);
    assert.match(note, /บทที่ค้างไว้: กระดานและเป้าหมายของเกม \(ขั้นที่ 2\)/);
    assert.match(flat(await page.locator('.module-lesson-row.is-started').first().innerText()), /ขั้นที่ 2\/6/);

    // Legacy saved shape (step + completed only, no completedSteps/updatedAt) must keep working.
    await page.evaluate((k) => {
      localStorage.setItem(
        k + 'lesson-progress',
        JSON.stringify({
          'board-basics': { step: 3, completed: false },
          'pawn-knight': { step: 7, completed: true, completedAt: 1700000000000 },
        }),
      );
    }, PREFIX);
    await page.goto(`${BASE}/learn`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.lesson-card');
    assert.match(flat(await page.locator('.learn-overview-title').innerText()), /เรียนจบแล้ว 1 จาก 11 บทเรียน/);
    assert.match(await page.locator('.learn-overview-pct').innerText(), /14%/);
    const legacyStats = flat(await page.locator('.learn-progress-stats').innerText());
    assert.match(legacyStats, /1\/11 บทที่เรียนจบ/);
    assert.match(legacyStats, /1 บทที่กำลังเรียน/);
    assert.match(legacyStats, /10\/73 ขั้นตอนที่ทำแล้ว/);
    const legacyModule = page.locator('.learn-module').first();
    const legacyModuleProgress = flat(await legacyModule.locator('.learn-module-progress').innerText());
    assert.match(legacyModuleProgress, /1\/5 บท • กำลังเรียน 1/);
    assert.match(legacyModuleProgress, /ทำแล้ว 10\/34 ขั้นตอน • 29%/);
    const legacyFirstCard = legacyModule.locator('.lesson-card').first();
    assert.match(flat(await legacyFirstCard.innerText()), /ขั้นที่ 4 จาก 6 • ทำแล้ว 3 ขั้นตอน/);
    assert.match(flat(await legacyFirstCard.innerText()), /50%/);
    const legacyDoneCard = legacyModule.locator('.lesson-card').nth(1);
    assert.match((await legacyDoneCard.getAttribute('class')) || '', /is-done/);
    assert.match(flat(await legacyDoneCard.innerText()), /เรียนจบครบ 7 ขั้นตอน/);
    assert.match(flat(await legacyDoneCard.innerText()), /100%/);
    assert.equal(await legacyDoneCard.locator('.lesson-step-seg.is-done').count(), 7);
    assert.match(flat(await page.locator('.learn-resume').innerText()), /ขั้นที่ 4 จาก 6 • ทำแล้ว 3 ขั้นตอน/);
    assert.match(flat(await page.locator('.page-actions .btn-primary').innerText()), /เรียนต่อ บทที่ 1 • ขั้นที่ 4/);
    await page.waitForTimeout(200);
    assert.deepEqual(errors, []);
  });

  /* ---------- 3. Puzzle flow ---------- */
  await step('โจทย์ tactic: ขอคำใบ้ → เดินถูก → ขึ้นสถานะสำเร็จและบันทึกสถิติ', async () => {
    const { page, errors } = await openPage();
    await page.goto(`${BASE}/puzzles`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.puzzle-layout .board-grid');
    await page.locator('.puzzle-board-controls .btn').filter({ hasText: 'คำใบ้' }).click();
    await page.waitForSelector('.puzzle-panel .lesson-feedback.tone-info', { timeout: 5000 });
    assert.match(
      (await page.locator('.puzzle-panel .lesson-feedback.tone-info').innerText()).replace(/\s+/g, ' '),
      /คำใบ้: ลองขยับหมากจากช่อง d1 ไปยังช่อง d8/,
    );
    assert.ok((await page.locator('.board-frame svg.board-arrows line').count()) > 0, 'ต้องแสดงลูกศรคำใบ้บนกระดาน');

    await sq(page, 'd1').click();
    await sq(page, 'd8').click();
    await page.waitForSelector('.puzzle-success-banner', { timeout: 10000 });
    assert.match(await page.locator('.puzzle-success-banner').innerText(), /แก้โจทย์สำเร็จ/);
    const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), PREFIX + 'puzzle-progress');
    assert.equal(stored?.['0Au3L']?.solved, true, 'ต้องบันทึกว่าแก้โจทย์ข้อแรกได้');
    await page.waitForTimeout(300);
    assert.deepEqual(errors, []);
  });

  /* ---------- 4. Play vs AI ---------- */
  await step('เล่นกับ AI: คำใบ้ → เดินหมาก/โค้ชวิเคราะห์ → ย้อนกลับ → ยอมแพ้ → ส่งเกมไปวิเคราะห์', async () => {
    const { page, errors } = await openPage();
    await page.goto(`${BASE}/play`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.setup-start:not([disabled])', { timeout: 60000 });
    await page.locator('.level-card').first().click();
    await page.getByRole('button', { name: /เริ่มเล่นเลย/ }).click();
    await page.waitForSelector('.play-layout');

    // Hint from the pre-analysis of the starting position.
    await page.getByRole('button', { name: /ขอคำใบ้/ }).click();
    await page.waitForSelector('.board-hint-chip', { timeout: 30000 });
    assert.match(await page.locator('.board-hint-chip').innerText(), /ลองเดิน/);

    // Play e4, wait for the AI answer, then verify the coach card.
    await sq(page, 'e2').click();
    await sq(page, 'e4').click();
    await waitAiReply(page);
    await page.waitForFunction(
      () => {
        const c = document.querySelector('.coach-card');
        return c && /โอกาสชนะก่อนเดิน/.test(c.textContent || '');
      },
      null,
      { timeout: 30000 },
    );
    const firstLine = (await page.locator('.move-table').innerText()).replace(/\s+/g, ' ').trim();
    assert.match(firstLine, /^1\.\s*e4\s+\S+/, `AI ต้องตอบกลับหลัง e4 (ได้: ${firstLine})`);
    const coachText = (await page.locator('.coach-card').innerText()).replace(/\s+/g, ' ');
    assert.match(coachText, /คุณเดิน\s*e4/);
    assert.match(coachText, /โอกาสชนะก่อนเดิน\s*\d+%/);

    // Undo removes the player's last move (and the AI reply).
    await page.getByRole('button', { name: /ย้อนกลับ/ }).click();
    await page.waitForFunction(() => document.querySelectorAll('.move-table td').length === 0, null, { timeout: 5000 });

    // Play again, then resign.
    await sq(page, 'e2').click();
    await sq(page, 'e4').click();
    await waitAiReply(page);
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: /ยอมแพ้/ }).first().click();
    await page.waitForSelector('.modal-card');
    await page.locator('.modal-card .btn-danger').click();
    await page.waitForSelector('.result-hero', { timeout: 5000 });
    const resultText = (await page.locator('.result-hero').innerText()).replace(/\s+/g, ' ');
    assert.match(resultText, /คุณยอมแพ้ในเกมนี้/);
    assert.match(resultText, /ฝ่ายดำชนะ \(0-1\)/);
    const stats = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), PREFIX + 'play-stats');
    assert.deepEqual(stats, { games: 1, wins: 0, draws: 0, losses: 1 });

    // Hand the game over to the analysis page (auto review).
    await page.locator('.result-hero .btn-primary').click();
    await page.waitForURL('**/analysis', { timeout: 10000 });
    await page.waitForSelector('.rv-summary', { timeout: 120000 });
    assert.match((await page.locator('.an-source-banner').innerText()).replace(/\s+/g, ' '), /เกมของคุณกับ Stockfish 19/);
    await waitMoves(page, 2);
    assert.match((await page.locator('.rv-summary').innerText()).replace(/\s+/g, ' '), /ความแม่นยำ/);
    await page.waitForTimeout(300);
    assert.deepEqual(errors, []);
  });

  /* ---------- 5. Analysis: PGN review + FEN live analysis ---------- */
  await step('วิเคราะห์เกม: นำเข้า PGN → รีวิวทั้งเกม → ดูรายตาที่พลาด → นำเข้า FEN → เดินหมากสด', async () => {
    const { page, errors } = await openPage();
    await page.goto(`${BASE}/analysis`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.an-lines .an-line', { timeout: 30000 });
    assert.ok((await page.locator('.an-lines .an-line').count()) >= 1, 'ต้องมีแนวเดินเริ่มต้นอย่างน้อย 1 แนว');

    await importWithModal(page, '', true);
    await page.waitForSelector('.rv-progress', { timeout: 10000 });
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await page.waitForSelector('.rv-summary', { timeout: 240000 });
    const summary = (await page.locator('.rv-summary').innerText()).replace(/\s+/g, ' ');
    assert.match(summary, /ฝ่ายขาว\s*17 ตา/);
    assert.match(summary, /ฝ่ายดำ\s*16 ตา/);
    assert.match(summary, /\d+% ความแม่นยำ/);
    const scrollAfter = await page.evaluate(() => window.scrollY);
    assert.equal(scrollAfter, scrollBefore, 'หลังรีวิวเสร็จต้องไม่เลื่อนหน้าจออัตโนมัติ');

    // Review list: 33 plies with quality badges; open move 6... and read the detail.
    await waitMoves(page, 33);
    assert.ok((await page.locator('.rv-q-badge').count()) === 33, 'ทุกตาต้องมีป้ายคุณภาพ');
    await page.locator('.rv-moves .rv-move-btn').nth(11).click();
    await page.waitForSelector('.rv-detail');
    const detail = (await page.locator('.rv-detail').innerText()).replace(/\s+/g, ' ');
    assert.match(detail, /6\.\.\.\s*Nf6/);
    assert.match(detail, /โอกาสชนะก่อนเดิน/);

    // Engine tab on the final checkmate position shows the terminal state.
    await page.locator('.rv-moves .rv-move-btn').nth(32).click();
    await page.getByRole('tab', { name: /เอนจิน/ }).click();
    await page.waitForSelector('.an-terminal-box', { timeout: 10000 });
    assert.match(await page.locator('.an-terminal-box').innerText(), /จบเกม/);

    // Reset, then import a FEN and make a live move (castling).
    await page.getByRole('button', { name: /เริ่มใหม่/ }).click();
    await page.waitForTimeout(400);
    await importWithModal(page, 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4');
    await page.waitForFunction(() => document.querySelectorAll('.an-lines .an-line').length >= 3, null, { timeout: 30000 });
    const evalText = await page.locator('.an-eval-value').innerText();
    assert.match(evalText, /[+-]\d+\.\d+|M\d+/, `ค่าประเมินต้องปรากฏ (ได้: ${evalText})`);
    assert.match(await page.locator('.an-source-banner').innerText(), /ตำแหน่งจาก FEN/);

    await sq(page, 'e1').click();
    await sq(page, 'g1').click();
    await page.waitForFunction(() => /1\s*\/\s*1/.test(document.querySelector('.an-ply-label')?.textContent || ''), null, {
      timeout: 5000,
    });
    assert.match(await page.locator('.an-fen').innerText(), /RNBQ1RK1 b/);
    await page.waitForTimeout(500);
    assert.deepEqual(errors, []);
  });

  /* ---------- 6. WASM fallback ---------- */
  await step('WASM fallback: ?engine=wasm โหลด Stockfish 19 Lite ในเบราว์เซอร์และเล่นได้', async () => {
    const { page, errors } = await openPage();
    await page.goto(`${BASE}/play?engine=wasm`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.setup-start:not([disabled])', { timeout: 120000 });
    const note = (await page.locator('.setup-engine-note').innerText()).replace(/\s+/g, ' ');
    assert.match(note, /WASM/);
    assert.match(note, /Lite/);
    await page.locator('.level-card').nth(1).click();
    await page.getByRole('button', { name: /เริ่มเล่นเลย/ }).click();
    await page.waitForSelector('.play-layout');
    await sq(page, 'e2').click();
    await sq(page, 'e4').click();
    await waitAiReply(page, 120000);
    await page.waitForFunction(
      () => /คุณเดิน/.test(document.querySelector('.coach-card')?.textContent || ''),
      null,
      { timeout: 60000 },
    );
    assert.match((await page.locator('.move-table').innerText()).replace(/\s+/g, ' '), /^1\.\s*e4\s+\S+/);
    assert.deepEqual(errors, []);
  });

  /* ---------- 7. Mobile layout ---------- */
  await step('มือถือ 390px: ทุกหน้าไม่ล้นแนวนอน และเล่นเกม/เดินหมากได้', async () => {
    const { page, errors } = await openPage({ width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    for (const [route, selector] of [
      ['/', '.hero-title'],
      ['/learn', '.lesson-card'],
      ['/learn/board-basics', '.lesson-stage'],
      ['/puzzles', '.puzzle-layout'],
      ['/analysis', '.an-layout'],
    ]) {
      await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector(selector, { timeout: 15000 });
      await page.waitForTimeout(300);
      assert.ok((await overflow()) <= 1, `หน้า ${route} ล้นแนวนอนบนมือถือ (${await overflow()}px)`);
    }
    await page.goto(`${BASE}/play`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.setup-start:not([disabled])', { timeout: 60000 });
    assert.ok((await overflow()) <= 1, 'หน้าตั้งค่าเล่นเกมล้นแนวนอนบนมือถือ');
    await page.getByRole('button', { name: /เริ่มเล่นเลย/ }).click();
    await page.waitForSelector('.play-layout');
    await page.waitForTimeout(400);
    assert.ok((await overflow()) <= 1, 'หน้ากระดานเล่นเกมล้นแนวนอนบนมือถือ');
    await sq(page, 'e2').click();
    await sq(page, 'e4').click();
    await waitAiReply(page, 60000);
    assert.match((await page.locator('.move-table').innerText()).replace(/\s+/g, ' '), /^1\.\s*e4\s+\S+/);
    assert.deepEqual(errors, []);
  });
}

/* ------------------------------------------------------------------ */
/*  Main                                                               */
/* ------------------------------------------------------------------ */

let serverProc = null;
let exitCode = 0;
try {
  serverProc = await ensureServer();
  const executablePath = findBrowser();
  console.log(`Browser: ${executablePath}`);
  browser = await chromium.launch({ executablePath, headless: true });
  await run();
} catch (err) {
  console.error('\nE2E ล้มเหลวก่อนเริ่มทดสอบ:', err && err.message ? err.message : err);
  exitCode = 1;
} finally {
  if (browser) {
    try {
      await browser.close();
    } catch {
      /* ignore */
    }
  }
  if (serverProc) {
    // Give open WebSockets a moment to tell Stockfish to quit, then stop the test server.
    await new Promise((r) => setTimeout(r, 400));
    try {
      serverProc.kill();
    } catch {
      /* ignore */
    }
  }
}

const failed = results.filter((r) => !r.ok);
const passed = results.filter((r) => r.ok);
console.log('');
console.log(`ผลการทดสอบ: ผ่าน ${passed.length}/${results.length}${failed.length ? ` • ล้มเหลว ${failed.length}` : ''}`);
if (failed.length) {
  for (const f of failed) console.log(`  ✗ ${f.name}: ${f.error && f.error.message ? f.error.message : f.error}`);
  exitCode = 1;
}
process.exit(exitCode);
