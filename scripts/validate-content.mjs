// Validates every lesson step and puzzle solution with chess.js.
// Uses Vite's SSR module loader so the TypeScript content files load directly.
// Usage: node scripts/validate-content.mjs
import { createServer } from 'vite';
import { Chess, validateFen } from 'chess.js';

const SQUARE_RE = /^[a-h][1-8]$/;

async function load() {
  const server = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const lessonsMod = await server.ssrLoadModule('/src/data/lessons/index.ts');
    const puzzlesMod = await server.ssrLoadModule('/src/data/puzzles.ts');
    return { ...lessonsMod, ...puzzlesMod };
  } finally {
    await server.close();
  }
}

const { LESSONS, MODULES, PUZZLES } = await load();
let errors = 0;
let checks = 0;

function fail(where, msg) {
  errors += 1;
  console.error(`✗ ${where}: ${msg}`);
}

function checkSquare(where, sq, label) {
  checks += 1;
  if (typeof sq !== 'string' || !SQUARE_RE.test(sq)) fail(where, `${label} "${sq}" is not a square`);
}

function checkLine(where, fen, line) {
  let chess;
  try {
    chess = new Chess(fen);
  } catch (e) {
    fail(where, `bad FEN: ${fen} (${e.message})`);
    return;
  }
  if (!Array.isArray(line) || line.length === 0) {
    fail(where, 'move step has empty line');
    return;
  }
  // Lines normally end on a learner move, but may include a final scripted reply.
  for (let i = 0; i < line.length; i++) {
    checks += 1;
    let mv;
    try {
      mv = chess.move(line[i]);
    } catch (e) {
      fail(where, `illegal SAN "${line[i]}" at ply ${i} in line [${line.join(' ')}] (${e.message})`);
      return;
    }
    if (!mv) {
      fail(where, `illegal SAN "${line[i]}" at ply ${i}`);
      return;
    }
  }
}

// ---- Lessons ----
const seenLessonIds = new Set();
for (const lesson of LESSONS) {
  const L = `lesson ${lesson.id}`;
  if (seenLessonIds.has(lesson.id)) fail(L, 'duplicate lesson id');
  seenLessonIds.add(lesson.id);
  if (!MODULES.some((m) => m.name === lesson.module)) fail(L, `unknown module "${lesson.module}"`);
  if (!lesson.steps.length) fail(L, 'no steps');
  lesson.steps.forEach((step, idx) => {
    const W = `${L} step ${idx + 1} (${step.kind}) "${step.title}"`;
    const v = validateFen(step.fen);
    if (!v.ok) {
      fail(W, `invalid FEN: ${v.error}`);
      return;
    }
    new Chess(step.fen); // throws if square/king issues
    for (const a of step.arrows ?? []) {
      checkSquare(W, a.from, 'arrow.from');
      checkSquare(W, a.to, 'arrow.to');
      if (a.from === a.to) fail(W, 'arrow from == to');
    }
    for (const h of step.highlights ?? []) checkSquare(W, h.square, 'highlight');
    if (step.kind === 'move') {
      checkLine(W, step.fen, step.line);
      if (!step.hint) fail(W, 'move step without hint');
      if (!step.success) fail(W, 'move step without success message');
      for (const key of Object.keys(step.captions ?? {})) {
        const ply = Number(key);
        if (!Number.isInteger(ply) || ply < 1 || ply >= step.line.length || ply % 2 === 0) {
          fail(W, `caption key ${key} must be an odd reply ply within line`);
        }
      }
    }
    if (step.kind === 'quiz') {
      checks += 1;
      if (!Array.isArray(step.options) || step.options.length < 2) fail(W, 'quiz needs options');
      if (!(step.answer >= 0 && step.answer < step.options.length)) fail(W, `quiz answer ${step.answer} out of range`);
      if (!step.explain) fail(W, 'quiz without explain');
    }
  });
}

// ---- Puzzles ----
const seenPuzzleIds = new Set();
const tierCount = { easy: 0, medium: 0, hard: 0 };
for (const p of PUZZLES) {
  const W = `puzzle ${p.id} "${p.title}"`;
  if (seenPuzzleIds.has(p.id)) fail(W, 'duplicate puzzle id');
  seenPuzzleIds.add(p.id);
  tierCount[p.tier] += 1;
  const v = validateFen(p.fen);
  if (!v.ok) {
    fail(W, `invalid FEN: ${v.error}`);
    continue;
  }
  const chess = new Chess(p.fen);
  if (chess.turn() !== p.playerColor) fail(W, `FEN turn ${chess.turn()} != playerColor ${p.playerColor}`);
  checkSquare(W, p.hintFrom, 'hintFrom');
  checkSquare(W, p.hintTo, 'hintTo');
  if (p.solution[0]?.slice(0, 2) !== p.hintFrom || p.solution[0]?.slice(2, 4) !== p.hintTo) {
    fail(W, `hint ${p.hintFrom}->${p.hintTo} does not match first solution move ${p.solution[0]}`);
  }
  if (p.solution.length % 2 === 0) fail(W, 'solution should have odd length');
  if (chess.isGameOver()) fail(W, 'puzzle starts in a finished game');
  const sans = [];
  for (let i = 0; i < p.solution.length; i++) {
    checks += 1;
    const u = p.solution[i];
    const expectedTurn = i % 2 === 0 ? p.playerColor : p.playerColor === 'w' ? 'b' : 'w';
    if (chess.turn() !== expectedTurn) fail(W, `turn mismatch at ply ${i}`);
    let mv;
    try {
      mv = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length > 4 ? u[4] : undefined });
    } catch (e) {
      fail(W, `illegal solution move ${u} at ply ${i} (${e.message})`);
      break;
    }
    sans.push(mv.san);
  }
  if (sans.join(' ') !== p.solutionSan.join(' ')) {
    fail(W, `solutionSan mismatch:\n    stored: ${p.solutionSan.join(' ')}\n    actual: ${sans.join(' ')}`);
  }
  if (p.endsInMate && !chess.isCheckmate()) fail(W, 'endsInMate=true but final position is not checkmate');
  if (!p.explanation?.length) fail(W, 'missing explanation');
  if (!/^https?:\/\//.test(p.gameUrl)) fail(W, 'missing gameUrl');
  if (!Number.isFinite(p.rating)) fail(W, 'missing rating');
}

console.log(`Lessons: ${LESSONS.length} • Steps: ${LESSONS.reduce((s, l) => s + l.steps.length, 0)}`);
console.log(`Puzzles: ${PUZZLES.length} (easy ${tierCount.easy}, medium ${tierCount.medium}, hard ${tierCount.hard})`);
console.log(`Checks run: ${checks}`);
if (errors) {
  console.error(`\n${errors} problem(s) found.`);
  process.exit(1);
}
console.log('All content is valid ✓');
