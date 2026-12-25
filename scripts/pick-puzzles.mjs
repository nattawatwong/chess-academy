// Streams the Lichess puzzle database (CC0) and collects high-quality training candidates.
// Usage: node scripts/pick-puzzles.mjs <path-to-lichess_db_puzzle.csv.zst> <out.json>
import fs from 'node:fs';
import zlib from 'node:zlib';
import readline from 'node:readline';

const srcPath = process.argv[2];
const outPath = process.argv[3];
if (!srcPath || !outPath) {
  console.error('usage: node scripts/pick-puzzles.mjs <csv.zst> <out.json>');
  process.exit(1);
}

const MOTIFS = {
  mateIn1: { min: 600, max: 950, require: ['mateIn1'], forbid: ['long', 'veryLong'], maxMoves: 2 },
  hangingPiece: { min: 650, max: 1050, require: ['hangingPiece'], forbid: ['mate', 'mateIn1', 'mateIn2', 'long', 'veryLong', 'crushing'], maxMoves: 4 },
  fork: { min: 800, max: 1300, require: ['fork'], forbid: ['mate', 'mateIn1', 'mateIn2', 'mateIn3', 'long', 'veryLong', 'crushing', 'pin', 'skewer'], maxMoves: 4 },
  mateIn2: { min: 950, max: 1400, require: ['mateIn2', 'mate'], forbid: ['mateIn1', 'long', 'veryLong'], maxMoves: 4 },
  backRankMate: { min: 950, max: 1500, require: ['backRankMate'], forbid: ['long', 'veryLong'], maxMoves: 4 },
  pin: { min: 1000, max: 1450, require: ['pin'], forbid: ['mate', 'mateIn1', 'mateIn2', 'mateIn3', 'long', 'veryLong', 'crushing', 'fork', 'skewer', 'discoveredAttack'], maxMoves: 4 },
  promotion: { min: 950, max: 1450, require: ['promotion'], forbid: ['mateIn1', 'long', 'veryLong'], maxMoves: 4 },
  discoveredAttack: { min: 1100, max: 1550, require: ['discoveredAttack'], forbid: ['mateIn1', 'mateIn2', 'long', 'veryLong', 'crushing'], maxMoves: 4 },
  skewer: { min: 1100, max: 1650, require: ['skewer'], forbid: ['mate', 'mateIn1', 'mateIn2', 'mateIn3', 'long', 'veryLong', 'crushing', 'fork', 'pin'], maxMoves: 4 },
  deflection: { min: 1150, max: 1600, require: ['deflection'], forbid: ['mateIn3', 'long', 'veryLong', 'crushing'], maxMoves: 4 },
  sacrifice: { min: 1100, max: 1550, require: ['sacrifice'], forbid: ['mateIn3', 'long', 'veryLong', 'crushing', 'mateIn1', 'mateIn2'], maxMoves: 4 },
  smotheredMate: { min: 1000, max: 1700, require: ['smotheredMate'], forbid: ['long', 'veryLong'], maxMoves: 6 },
  doubleCheck: { min: 1050, max: 1600, require: ['doubleCheck'], forbid: ['long', 'veryLong', 'crushing', 'mateIn1'], maxMoves: 4 },
  trappedPiece: { min: 900, max: 1400, require: ['trappedPiece'], forbid: ['mate', 'mateIn1', 'mateIn2', 'long', 'veryLong', 'crushing'], maxMoves: 4 },
};

const buckets = new Map();
for (const key of Object.keys(MOTIFS)) buckets.set(key, []);
const PER_BUCKET = 45;

const src = fs.createReadStream(srcPath);
const unz = zlib.createZstdDecompress();
const rl = readline.createInterface({ input: src.pipe(unz), crlfDelay: Infinity });

let count = 0;
for await (const line of rl) {
  count++;
  if (count === 1) continue;
  // PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate
  const parts = line.split(',');
  if (parts.length < 10) continue;
  const [id, fen, movesStr, ratingStr, rdStr, popStr, playsStr, themesStr, gameUrl, openingTags] = parts;
  const rating = Number(ratingStr);
  const rd = Number(rdStr);
  const pop = Number(popStr);
  const plays = Number(playsStr);
  if (!(rating >= 600 && rating <= 1700)) continue;
  if (rd > 95 || pop < 90 || plays < 900) continue;
  const moves = movesStr.split(' ');
  if (moves.length < 2 || moves.length > 6) continue;
  const themes = themesStr.split(' ');
  const opening = openingTags ? openingTags.split(' ')[0].replace(/_/g, ' ') : '';
  for (const [key, rule] of Object.entries(MOTIFS)) {
    const bucket = buckets.get(key);
    if (bucket.length >= PER_BUCKET) continue;
    if (rating < rule.min || rating > rule.max) continue;
    if (moves.length > rule.maxMoves) continue;
    if (!rule.require.every((t) => themes.includes(t))) continue;
    if (rule.forbid.some((t) => themes.includes(t))) continue;
    bucket.push({
      id,
      fen,
      moves,
      rating,
      rd,
      popularity: pop,
      plays,
      themes,
      gameUrl,
      opening,
      motif: key,
    });
  }
}

src.destroy();
unz.destroy();
rl.close();

const summary = {};
for (const [k, v] of buckets) summary[k] = v.length;
console.log('scanned rows:', count - 1);
console.log('candidates per motif:', summary);
fs.writeFileSync(outPath, JSON.stringify(Object.fromEntries(buckets), null, 1));
console.log('written', outPath);
