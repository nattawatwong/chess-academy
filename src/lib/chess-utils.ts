import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { withBase } from './router';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export const PIECE_THAI: Record<PieceSymbol, string> = {
  k: 'ราชา',
  q: 'ราชินี',
  r: 'เรือ',
  b: 'โคน',
  n: 'ม้า',
  p: 'เบี้ย',
};

export const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export function pieceImage(piece: { color: Color; type: PieceSymbol }): string {
  return withBase(`/pieces/${piece.color}${piece.type.toUpperCase()}.svg`);
}

export function squareName(file: number, rank: number): Square {
  return `${FILES[file]}${rank + 1}` as Square;
}

export function parseSquare(sq: string): { file: number; rank: number } {
  return { file: sq.charCodeAt(0) - 97, rank: Number(sq[1]) - 1 };
}

export type RawScore = { type: 'cp' | 'mate'; value: number }; // side-to-move perspective
export type WhiteScore = { type: 'cp'; value: number } | { type: 'mate'; value: number }; // white perspective

export function toWhiteScore(score: RawScore, turn: Color): WhiteScore {
  if (score.type === 'mate') {
    return { type: 'mate', value: turn === 'w' ? score.value : -score.value };
  }
  return { type: 'cp', value: turn === 'w' ? score.value : -score.value };
}

/** Convert a score to centipawns for win-probability math. */
function toCp(score: WhiteScore): number {
  if (score.type === 'cp') return Math.max(-1500, Math.min(1500, score.value));
  if (score.value === 0) return score.value > 0 ? 0 : 0;
  const sign = Math.sign(score.value);
  return sign * (2000 - Math.min(19, Math.abs(score.value)) * 10);
}

/** Win probability for White (0..1), lichess-style logistic curve. */
export function whiteWinProbability(score: WhiteScore): number {
  if (score.type === 'mate') return score.value > 0 ? 1 : 0;
  const cp = Math.max(-1000, Math.min(1000, score.value));
  return 1 / (1 + Math.exp(-0.00368208 * cp));
}

export function formatEval(score: WhiteScore): string {
  if (score.type === 'mate') {
    const n = Math.abs(score.value);
    return `${score.value > 0 ? '+' : '−'}M${n}`;
  }
  const pawns = score.value / 100;
  const sign = pawns > 0 ? '+' : pawns < 0 ? '−' : '';
  return `${sign}${Math.abs(pawns).toFixed(Math.abs(pawns) >= 10 ? 1 : 2)}`;
}

export function evalToPawnsLabel(score: WhiteScore): string {
  if (score.type === 'mate') return score.value > 0 ? `รุกจนใน ${Math.abs(score.value)}` : `ถูกรุกจนใน ${Math.abs(score.value)}`;
  const pawns = score.value / 100;
  if (Math.abs(pawns) < 0.05) return 'เสมอกัน';
  return `${pawns > 0 ? 'ขาว' : 'ดำ'}ได้เปรียบ ${Math.abs(pawns).toFixed(1)} เบี้ย`;
}

export type MoveQuality = 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export const QUALITY_META: Record<MoveQuality, { label: string; short: string; color: string; bg: string }> = {
  best: { label: 'ดีที่สุด', short: '★', color: '#f0c56a', bg: 'rgba(240,197,106,.16)' },
  excellent: { label: 'ยอดเยี่ยม', short: '!', color: '#7fd3a8', bg: 'rgba(127,211,168,.14)' },
  good: { label: 'ดี', short: '✓', color: '#a7c7a0', bg: 'rgba(167,199,160,.13)' },
  inaccuracy: { label: 'ไม่แม่นยำ', short: '?!', color: '#e9c46a', bg: 'rgba(233,196,106,.14)' },
  mistake: { label: 'พลาด', short: '?', color: '#f0a05a', bg: 'rgba(240,160,90,.16)' },
  blunder: { label: 'พลาดร้ายแรง', short: '??', color: '#ef7a6d', bg: 'rgba(239,122,109,.16)' },
};

export function classifyMove(params: {
  playedUci: string;
  bestUci?: string;
  winBefore: number; // mover's win probability before the move (0..1)
  winAfter: number; // mover's win probability after the move (0..1)
}): MoveQuality {
  const { playedUci, bestUci, winBefore, winAfter } = params;
  const drop = Math.max(0, winBefore - winAfter);
  if (bestUci && playedUci.slice(0, 4) === bestUci.slice(0, 4) && playedUci.slice(0, 5) === bestUci.slice(0, 5)) {
    return 'best';
  }
  if (drop < 0.02) return 'excellent';
  if (drop < 0.05) return 'good';
  if (drop < 0.1) return 'inaccuracy';
  if (drop < 0.2) return 'mistake';
  return 'blunder';
}

/** Accuracy 0..100 from average win% drop (approximation of lichess accuracy). */
export function accuracyFromDrops(drops: number[]): number {
  if (!drops.length) return 100;
  const avgLoss = drops.reduce((a, b) => a + b, 0) / drops.length;
  const acc = 103.1668 * Math.exp(-0.04354 * (avgLoss * 100)) - 3.1669;
  return Math.max(0, Math.min(100, acc));
}

export function moveToUci(move: Pick<Move, 'from' | 'to' | 'promotion'>): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`;
}

export function describeMove(move: { from: string; to: string; san?: string; piece?: PieceSymbol; captured?: PieceSymbol; promotion?: string }): string {
  const from = move.from;
  const to = move.to;
  const piece = move.piece ? PIECE_THAI[move.piece] : 'ตัวหมาก';
  let text = `เดิน${piece}จาก ${from} ไป ${to}`;
  if (move.captured) text += ` กิน${PIECE_THAI[move.captured]}`;
  if (move.promotion) text += ` และเลื่อนขั้นเป็น${PIECE_THAI[move.promotion as PieceSymbol]}`;
  return `${text} (${move.san ?? from + to})`;
}

export function materialDiff(fen: string): number {
  const board = fen.split(' ')[0];
  let diff = 0;
  for (const ch of board) {
    const lower = ch.toLowerCase();
    if (!(lower in PIECE_VALUE)) continue;
    const v = PIECE_VALUE[lower as PieceSymbol];
    diff += ch === lower ? -v : v;
  }
  return diff;
}

/** Captured pieces by color: pieces that were captured FROM that color. */
export function getCapturedPieces(moves: Move[]): { w: PieceSymbol[]; b: PieceSymbol[] } {
  const out: { w: PieceSymbol[]; b: PieceSymbol[] } = { w: [], b: [] };
  for (const m of moves) {
    if (m.captured) out[m.color].push(m.captured);
  }
  const order: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];
  out.w.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  out.b.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return out;
}

export function gameOverInfo(chess: Chess): { over: boolean; title: string; detail: string; result: '1-0' | '0-1' | '1/2-1/2' | null } {
  if (chess.isCheckmate()) {
    const loser = chess.turn();
    const winner = loser === 'w' ? 'ดำ' : 'ขาว';
    return {
      over: true,
      title: loser === 'w' ? 'ดำชนะโดยการรุกจน!' : 'ขาวชนะโดยการรุกจน!',
      detail: `ฝ่าย${winner}รุกจนราชาของอีกฝ่าย — เกมจบลงแล้ว`,
      result: loser === 'w' ? '0-1' : '1-0',
    };
  }
  if (chess.isStalemate()) {
    return { over: true, title: 'เสมอ (อับเฉา)', detail: 'ฝ่ายที่ต้องเดินไม่มีตาเดินที่ถูกกติกา แต่ราชาไม่ได้ถูกรุก', result: '1/2-1/2' };
  }
  if (chess.isInsufficientMaterial()) {
    return { over: true, title: 'เสมอ', detail: 'หมากที่เหลือไม่พอจะรุกจนได้ (insufficient material)', result: '1/2-1/2' };
  }
  if (chess.isThreefoldRepetition()) {
    return { over: true, title: 'เสมอ', detail: 'ตำแหน่งเดิมเกิดขึ้นซ้ำสามครั้ง (threefold repetition)', result: '1/2-1/2' };
  }
  if (chess.isDrawByFiftyMoves()) {
    return { over: true, title: 'เสมอ', detail: 'ครบ 50 ตาโดยไม่มีการกินหมากหรือเดินเบี้ย (fifty-move rule)', result: '1/2-1/2' };
  }
  if (chess.isDraw()) {
    return { over: true, title: 'เสมอ', detail: 'เกมจบด้วยผลเสมอ', result: '1/2-1/2' };
  }
  return { over: false, title: '', detail: '', result: null };
}

export function throttle<T extends (...args: never[]) => void>(fn: T, ms: number): T {
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastArgs: Parameters<T> | null = null;
  return ((...args: Parameters<T>) => {
    const now = Date.now();
    lastArgs = args;
    if (now - last >= ms) {
      last = now;
      fn(...args);
    } else if (!timer) {
      timer = setTimeout(() => {
        timer = null;
        last = Date.now();
        if (lastArgs) fn(...lastArgs);
      }, ms - (now - last));
    }
  }) as T;
}
