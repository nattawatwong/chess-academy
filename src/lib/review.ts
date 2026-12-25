import { Chess, type Color, type Move } from 'chess.js';
import type { EngineBackend } from './engine';
import {
  accuracyFromDrops,
  classifyMove,
  moveToUci,
  toWhiteScore,
  whiteWinProbability,
  type MoveQuality,
  type WhiteScore,
} from './chess-utils';
import { pvToSan, uciToSan } from './pv';

/** Win probability (0..1) for a given color from a white-perspective score. */
export function winPctFor(score: WhiteScore, color: Color): number {
  const wp = whiteWinProbability(score);
  return color === 'w' ? wp : 1 - wp;
}

/** Win probability (0..1) for White. */
export function whiteWinPct(score: WhiteScore): number {
  return whiteWinProbability(score);
}

export const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export function findCheckSquare(fen: string): string | null {
  try {
    const chess = new Chess(fen);
    if (!chess.isCheck()) return null;
    const turn = chess.turn();
    for (const row of chess.board()) {
      for (const sq of row) {
        if (sq && sq.type === 'k' && sq.color === turn) return sq.square;
      }
    }
  } catch {
    /* ignore */
  }
  return null;
}

/* ------------------------------------------------------------------ */
/*  Depth presets per backend                                          */
/* ------------------------------------------------------------------ */
export function liveDepthFor(backend: EngineBackend | null): number {
  return backend === 'native' ? 18 : 10;
}
export function reviewDepthFor(backend: EngineBackend | null): number {
  return backend === 'native' ? 13 : 8;
}
export function coachDepthFor(backend: EngineBackend | null): number {
  return backend === 'native' ? 12 : 7;
}

/* ------------------------------------------------------------------ */
/*  Game review                                                        */
/* ------------------------------------------------------------------ */
export interface PositionEval {
  fen: string;
  whiteScore: WhiteScore;
  bestUci: string | null;
  bestSan: string | null;
  bestPvSan: string[];
  depth: number;
  terminal: boolean;
}

export interface ReviewedMove {
  index: number;
  moveNo: number;
  color: Color;
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  quality: MoveQuality;
  /** Win probability lost by the mover (0..1). */
  drop: number;
  winBefore: number;
  winAfter: number;
  bestUci: string | null;
  bestSan: string | null;
  bestPvSan: string[];
  evalBefore: WhiteScore;
  evalAfter: WhiteScore;
  isCheckmate: boolean;
}

export interface SideAccuracy {
  accuracy: number;
  counts: Record<MoveQuality, number>;
  moves: number;
}

export interface GameReview {
  moves: ReviewedMove[];
  /** White-perspective evaluation after 0..N plies (N+1 entries). */
  evalByPly: WhiteScore[];
  white: SideAccuracy;
  black: SideAccuracy;
}

export function emptyQualityCounts(): Record<MoveQuality, number> {
  return { best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
}

/** Evaluation of a finished position (checkmate / stalemate / draw). */
export function terminalEval(chess: Chess): WhiteScore | null {
  if (chess.isCheckmate()) {
    return { type: 'mate', value: chess.turn() === 'w' ? -1 : 1 };
  }
  if (chess.isStalemate() || chess.isInsufficientMaterial() || chess.isThreefoldRepetition() || chess.isDrawByFiftyMoves() || chess.isDraw()) {
    return { type: 'cp', value: 0 };
  }
  return null;
}

/** Convert an engine eval (side-to-move perspective) to a white-perspective score. */
export function evalFromEngine(line: { score?: { type: 'cp' | 'mate'; value: number } }, fen: string): WhiteScore | null {
  if (!line.score) return null;
  const turn: Color = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  return toWhiteScore(line.score, turn);
}

export function buildPositionEval(fen: string, line: { score?: { type: 'cp' | 'mate'; value: number }; pv: string[]; depth: number } | undefined, bestUci: string | null): PositionEval {
  const chess = new Chess(fen);
  let whiteScore: WhiteScore = { type: 'cp', value: 0 };
  const terminal = chess.isGameOver();
  const term = terminal ? terminalEval(chess) : null;
  if (term) whiteScore = term;
  else if (line) whiteScore = evalFromEngine(line, fen) ?? { type: 'cp', value: 0 };
  const pv = line?.pv ?? [];
  const best = bestUci ?? pv[0] ?? null;
  return {
    fen,
    whiteScore,
    bestUci: terminal ? null : best,
    bestSan: !terminal && best ? uciToSan(fen, best) : null,
    bestPvSan: !terminal && pv.length ? pvToSan(fen, pv, 8) : [],
    depth: line?.depth ?? 0,
    terminal,
  };
}

/** Build a full-game review from the played moves and N+1 position evaluations. */
export function buildGameReview(moves: Move[], evals: PositionEval[]): GameReview {
  const reviewed: ReviewedMove[] = [];
  const dropsW: number[] = [];
  const dropsB: number[] = [];
  const white = { accuracy: 100, counts: emptyQualityCounts(), moves: 0 };
  const black = { accuracy: 100, counts: emptyQualityCounts(), moves: 0 };

  moves.forEach((m, i) => {
    const before = evals[i];
    const after = evals[i + 1];
    if (!before || !after) return;
    const mover = m.color;
    const uci = moveToUci(m);
    const winBefore = winPctFor(before.whiteScore, mover);
    const winAfter = winPctFor(after.whiteScore, mover);
    const drop = Math.max(0, Math.min(1, winBefore - winAfter));
    const quality = classifyMove({ playedUci: uci, bestUci: before.bestUci ?? undefined, winBefore, winAfter });
    const side = mover === 'w' ? white : black;
    side.moves += 1;
    side.counts[quality] += 1;
    (mover === 'w' ? dropsW : dropsB).push(drop);
    const moveNo = Number(m.before.split(' ')[5] ?? 1) || Math.floor(i / 2) + 1;
    reviewed.push({
      index: i,
      moveNo,
      color: mover,
      san: m.san,
      uci,
      from: m.from,
      to: m.to,
      fenBefore: m.before,
      quality,
      drop,
      winBefore,
      winAfter,
      bestUci: before.bestUci,
      bestSan: before.bestSan,
      bestPvSan: before.bestPvSan,
      evalBefore: before.whiteScore,
      evalAfter: after.whiteScore,
      isCheckmate: m.san.includes('#'),
    });
  });

  white.accuracy = accuracyFromDrops(dropsW);
  black.accuracy = accuracyFromDrops(dropsB);

  return {
    moves: reviewed,
    evalByPly: evals.map((e) => e.whiteScore),
    white,
    black,
  };
}

/** Thai explanation for a move quality. */
export function qualityAdvice(q: MoveQuality, bestSan: string | null): string {
  switch (q) {
    case 'best':
      return 'เยี่ยมที่สุด! คุณเดินตรงตามตาที่ Stockfish เห็นว่าดีที่สุดในตำแหน่งนี้';
    case 'excellent':
      return 'ตานี้ยอดเยี่ยม แทบไม่ต่างจากตาที่ดีที่สุดเลย';
    case 'good':
      return 'ตานี้ใช้ได้ แต่ยังมีทางเลือกที่ดีกว่าเล็กน้อย ลองเทียบกับแนวทางของ Stockfish ดู';
    case 'inaccuracy':
      return 'เริ่มคลาดเคลื่อน — ตานี้ทำให้โอกาสชนะของคุณลดลงพอสมควร';
    case 'mistake':
      return 'พลาดแล้ว — ตานี้เสียเปรียบอย่างชัดเจน ลองย้อนกลับไปดูว่ามีหมากตัวไหนถูกโจมตีหรือไม่';
    case 'blunder':
      return 'พลาดร้ายแรง! ตานี้เปลี่ยนสถานะของเกมทันที ใช้ปุ่มย้อนกลับเพื่อลองแก้ดูได้';
  }
  void bestSan;
}
