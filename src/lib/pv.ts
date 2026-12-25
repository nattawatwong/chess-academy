import { Chess } from 'chess.js';

/** Convert a UCI principal variation into SAN moves. Stops at the first illegal move. */
export function pvToSan(fen: string, pv: string[], max = 8): string[] {
  const out: string[] = [];
  const chess = new Chess(fen);
  for (const uci of pv.slice(0, max)) {
    try {
      const mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined });
      if (!mv) break;
      out.push(mv.san);
    } catch {
      break;
    }
  }
  return out;
}

/** Pretty PV line with move numbers, starting from the side to move in `fen`. */
export function pvToPretty(fen: string, pv: string[], max = 8): string {
  const sans = pvToSan(fen, pv, max);
  if (!sans.length) return '';
  const parts = fen.split(' ');
  let turn = parts[1] === 'b' ? 'b' : 'w';
  let num = Number(parts[5] ?? 1) || 1;
  const chunks: string[] = [];
  sans.forEach((san, i) => {
    if (turn === 'w') {
      chunks.push(`${num}. ${san}`);
    } else {
      if (i === 0) chunks.push(`${num}... ${san}`);
      else chunks.push(san);
    }
    if (turn === 'b') num += 1;
    turn = turn === 'w' ? 'b' : 'w';
  });
  return chunks.join(' ');
}

export function uciToSan(fen: string, uci: string): string | null {
  try {
    const chess = new Chess(fen);
    const mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined });
    return mv ? mv.san : null;
  } catch {
    return null;
  }
}

/** All legal UCI moves for a position. */
export function legalUciMoves(fen: string): string[] {
  try {
    const chess = new Chess(fen);
    return chess.moves({ verbose: true }).map((m) => `${m.from}${m.to}${m.promotion ?? ''}`);
  } catch {
    return [];
  }
}
