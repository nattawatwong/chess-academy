// Verifies shortlisted Lichess puzzles: legality of every scripted move and whether the
// solver's moves are the engine's top choice. Usage: node scripts/verify-selected-puzzles.mjs <candidates.json> <id,id,...>
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { Chess } from 'chess.js';

const candidatesPath = process.argv[2];
const ids = (process.argv[3] || '').split(',').filter(Boolean);
const data = JSON.parse(fs.readFileSync(candidatesPath, 'utf8'));
const byId = new Map();
for (const list of Object.values(data)) for (const p of list) byId.set(p.id, p);

const ENGINE = 'C:/Users/nattawat.w/chess-academy/engine/stockfish.exe';
const proc = spawn(ENGINE, [], { windowsHide: true });
let buf = '';
const lineHandlers = [];
proc.stdout.setEncoding('utf8');
proc.stdout.on('data', (chunk) => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).replace(/\r$/, '');
    buf = buf.slice(i + 1);
    for (const h of [...lineHandlers]) h(line);
  }
});
const send = (cmd) => proc.stdin.write(cmd + '\n');

function analyze(fen, depth = 14, multipv = 3) {
  return new Promise((resolve) => {
    send('setoption name MultiPV value ' + multipv);
    send('ucinewgame');
    send('position fen ' + fen);
    const lines = new Map();
    const handler = (line) => {
      if (line.startsWith('info ') && line.includes(' pv ') && line.includes(' score ')) {
        const t = line.split(/\s+/);
        const mp = Number(t[t.indexOf('multipv') + 1] || 1);
        const d = Number(t[t.indexOf('depth') + 1] || 0);
        const si = t.indexOf('score');
        const prev = lines.get(mp);
        if (!prev || d >= prev.depth) {
          lines.set(mp, {
            depth: d,
            score: t[si + 1] + ' ' + t[si + 2],
            pv: t.slice(t.indexOf('pv') + 1).join(' '),
          });
        }
      } else if (line.startsWith('bestmove')) {
        const idx = lineHandlers.indexOf(handler);
        if (idx >= 0) lineHandlers.splice(idx, 1);
        resolve([...lines.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v));
      }
    };
    lineHandlers.push(handler);
    send(`go depth ${depth}`);
  });
}

function waitReady() {
  return new Promise((resolve) => {
    const handler = (line) => {
      if (line.trim() === 'readyok') {
        lineHandlers.splice(lineHandlers.indexOf(handler), 1);
        resolve();
      }
    };
    lineHandlers.push(handler);
    send('uci');
    send('setoption name Threads value 8');
    send('setoption name Hash value 128');
    send('isready');
  });
}

await waitReady();
for (const id of ids) {
  const p = byId.get(id);
  if (!p) {
    console.log(`\n### ${id}: NOT FOUND`);
    continue;
  }
  console.log(`\n### ${id} [${p.motif}] r${p.rating} pop${p.popularity}`);
  try {
    const c = new Chess(p.fen);
    const solver = c.turn() === 'w' ? 'b' : 'w';
    const sanList = [];
    let ok = true;
    for (let i = 0; i < p.moves.length; i++) {
      const u = p.moves[i];
      const expectedTurn = i % 2 === 0 ? c.turn() : solver;
      if (c.turn() !== expectedTurn) {
        console.log(`  PLY ${i}: turn mismatch ${c.turn()} expected ${expectedTurn}`);
        ok = false;
      }
      const isUser = i % 2 === 1;
      if (isUser) {
        const fenBefore = c.fen();
        const top = await analyze(fenBefore, 14, 3);
        const moveUci = p.moves[i];
        const rank = top.findIndex((l) => l.pv.split(' ')[0] === moveUci);
        const note = top.map((l, k) => `#${k + 1} ${l.score} (${l.pv.split(' ')[0]})`).join(' | ');
        console.log(`  USER turn ${sanList.length - 1 < 0 ? 0 : ''}at ply ${i}: scripted=${moveUci} engineRank=${rank < 0 ? 'NOT-TOP3' : rank + 1} :: ${note}`);
        if (rank !== 0) ok = false;
      }
      const mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length > 4 ? u[4] : undefined });
      sanList.push(mv.san);
    }
    const f = c.fen();
    console.log(`  solver=${solver} | line: ${sanList.join(' ')} | mate=${c.isCheckmate()} over=${c.isGameOver()}`);
    console.log(`  start-after-opp FEN: ${(function(){ const x=new Chess(p.fen); x.move({from:p.moves[0].slice(0,2),to:p.moves[0].slice(2,4),promotion:p.moves[0].length>4?p.moves[0][4]:undefined}); return x.fen(); })()}`);
    if (!ok) console.log('  => CHECK NEEDED');
  } catch (e) {
    console.log('  INVALID:', e.message);
  }
}
send('quit');
setTimeout(() => process.exit(0), 300);
