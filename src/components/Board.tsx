import { useEffect, useMemo, useState } from 'react';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { FILES, pieceImage } from '../lib/chess-utils';

export interface BoardArrow {
  from: string;
  to: string;
  color?: string;
  width?: number;
}

export interface BoardHighlight {
  square: string;
  kind: 'focus' | 'good' | 'bad' | 'warn';
}

export interface BoardProps {
  fen: string;
  orientation?: 'white' | 'black';
  lastMove?: { from: string; to: string } | null;
  arrows?: BoardArrow[];
  highlights?: BoardHighlight[];
  checkSquare?: string | null;
  canMove?: boolean;
  canMovePiece?: (piece: { color: Color; type: PieceSymbol }, square: Square) => boolean;
  onMove?: (move: { from: Square; to: Square; promotion?: 'q' | 'r' | 'b' | 'n' }) => void;
  hideCoords?: boolean;
  shakeSquare?: string | null;
  interactiveHint?: string | null;
  className?: string;
}

const PROMO_PIECES: Array<'q' | 'r' | 'b' | 'n'> = ['q', 'r', 'b', 'n'];
const PROMO_THAI: Record<string, string> = { q: 'ราชินี', r: 'เรือ', b: 'โคน', n: 'ม้า' };

export function Board({
  fen,
  orientation = 'white',
  lastMove,
  arrows = [],
  highlights = [],
  checkSquare,
  canMove = true,
  canMovePiece,
  onMove,
  hideCoords = false,
  shakeSquare,
  interactiveHint,
  className = '',
}: BoardProps) {
  const game = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const [selected, setSelected] = useState<Square | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [dragOver, setDragOver] = useState<Square | null>(null);

  useEffect(() => {
    setSelected(null);
    setPromo(null);
    setDragOver(null);
  }, [fen]);

  const isWhiteView = orientation === 'white';
  const turn = game.turn();

  // Map of legal destination squares for the selected piece.
  const legal = useMemo(() => {
    const map = new Map<Square, { capture: boolean; promotion: boolean }>();
    if (!selected) return map;
    try {
      const moves = game.moves({ square: selected, verbose: true });
      for (const m of moves) {
        const prev = map.get(m.to);
        map.set(m.to, {
          capture: Boolean(m.captured),
          promotion: Boolean(prev?.promotion || m.promotion),
        });
      }
    } catch {
      /* ignore */
    }
    return map;
  }, [game, selected]);

  function pieceAllowed(square: Square, color: Color, type: PieceSymbol): boolean {
    if (!canMove) return false;
    if (color !== turn) return false;
    if (canMovePiece) return canMovePiece({ color, type }, square);
    return true;
  }

  function finishMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') {
    setSelected(null);
    setPromo(null);
    onMove?.({ from, to, promotion });
  }

  function attemptMove(from: Square, to: Square) {
    if (from === to) {
      setSelected(null);
      return;
    }
    const options = legal.size
      ? legal
      : (() => {
          // Support direct drag without prior click: compute destinations on the fly.
          const m = new Map<Square, { capture: boolean; promotion: boolean }>();
          try {
            for (const mv of game.moves({ square: from, verbose: true })) {
              const prev = m.get(mv.to);
              m.set(mv.to, { capture: Boolean(mv.captured), promotion: Boolean(prev?.promotion || mv.promotion) });
            }
          } catch {
            /* ignore */
          }
          return m;
        })();
    const target = options.get(to);
    if (!target) {
      // Clicking another own piece re-selects it.
      const p = game.get(to);
      if (p && pieceAllowed(to, p.color, p.type)) {
        setSelected(to);
      } else {
        setSelected(null);
      }
      return;
    }
    if (target.promotion) {
      setPromo({ from, to });
      return;
    }
    finishMove(from, to);
  }

  function handleSquareClick(square: Square) {
    if (promo) return;
    const piece = game.get(square);
    if (selected) {
      if (square === selected) {
        setSelected(null);
        return;
      }
      attemptMove(selected, square);
      return;
    }
    if (!piece) return;
    if (!pieceAllowed(square, piece.color, piece.type)) return;
    setSelected(square);
  }

  function handleDragStart(e: React.DragEvent, square: Square, color: Color, type: PieceSymbol) {
    if (!pieceAllowed(square, color, type)) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', square);
    setSelected(square);
  }

  function handleDrop(e: React.DragEvent, square: Square) {
    e.preventDefault();
    setDragOver(null);
    const from = (e.dataTransfer.getData('text/plain') || selected) as Square | null;
    if (!from) return;
    attemptMove(from, square);
  }

  function arrowCoords(sq: string) {
    const file = sq.charCodeAt(0) - 97;
    const rank = Number(sq[1]) - 1;
    const col = isWhiteView ? file : 7 - file;
    const row = isWhiteView ? 7 - rank : rank;
    return { x: col + 0.5, y: row + 0.5 };
  }

  const highlightMap = new Map<string, BoardHighlight['kind']>();
  for (const h of highlights) highlightMap.set(h.square, h.kind);

  const rows = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const file = isWhiteView ? col : 7 - col;
      const rank = isWhiteView ? 7 - row : row;
      const square = `${FILES[file]}${rank + 1}` as Square;
      const piece = game.get(square);
      const isLight = (file + rank) % 2 === 1;
      const isSelected = selected === square;
      const dest = legal.get(square);
      const isLast = lastMove && (lastMove.from === square || lastMove.to === square);
      const isCheck = checkSquare === square;
      const hl = highlightMap.get(square);
      const showFile = !hideCoords && row === 7;
      const showRank = !hideCoords && col === 0;

      rows.push(
        <div
          key={square}
          data-square={square}
          className={[
            'sq',
            isLight ? 'sq-light' : 'sq-dark',
            isSelected ? 'sq-selected' : '',
            isLast ? 'sq-last' : '',
            isCheck ? 'sq-check' : '',
            dest ? 'sq-dest' : '',
            dest?.capture ? 'sq-dest-capture' : '',
            hl ? `sq-hl-${hl}` : '',
            dragOver === square ? 'sq-dragover' : '',
            shakeSquare === square ? 'sq-shake' : '',
            piece && pieceAllowed(square, piece.color, piece.type) ? 'sq-movable' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          onClick={() => handleSquareClick(square)}
          onDragOver={(e) => {
            if (!selected) return;
            const allowed = legal.get(square);
            if (!allowed) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            if (dragOver !== square) setDragOver(square);
          }}
          onDragLeave={() => {
            if (dragOver === square) setDragOver(null);
          }}
          onDrop={(e) => handleDrop(e, square)}
        >
          {showRank && <span className="coord coord-rank">{rank + 1}</span>}
          {showFile && <span className="coord coord-file">{FILES[file]}</span>}
          {dest && !piece && <span className="move-dot" />}
          {dest && piece && <span className="move-capture-ring" />}
          {piece && (
            <img
              src={pieceImage(piece)}
              alt={`${piece.color === 'w' ? 'ขาว' : 'ดำ'} ${piece.type}`}
              className={`piece${isSelected ? ' piece-selected' : ''}`}
              draggable={pieceAllowed(square, piece.color, piece.type)}
              onDragStart={(e) => handleDragStart(e, square, piece.color, piece.type)}
              onDragEnd={() => {
                setDragOver(null);
              }}
              onClick={(e) => {
                // Let the square click handler deal with selection/moves.
                e.stopPropagation();
                handleSquareClick(square);
              }}
            />
          )}
        </div>,
      );
    }
  }

  return (
    <div className={`board-wrap ${className}`} data-orientation={orientation}>
      <div className="board-frame">
        <div className="board-grid" role="grid" aria-label="กระดานหมากรุก">
          {rows}
        </div>
        <svg className="board-arrows" viewBox="0 0 8 8" aria-hidden="true">
          {arrows.map((a, i) => {
            const from = arrowCoords(a.from);
            const to = arrowCoords(a.to);
            const dx = to.x - from.x;
            const dy = to.y - from.y;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;
            const color = a.color ?? '#f0c56a';
            const width = a.width ?? 0.13;
            const head = Math.min(0.34, Math.max(0.22, len * 0.36));
            const sx = from.x + ux * 0.22;
            const sy = from.y + uy * 0.22;
            const tx = to.x - ux * (head * 0.86);
            const ty = to.y - uy * (head * 0.86);
            const bx = to.x - ux * head;
            const by = to.y - uy * head;
            const px = -uy;
            const py = ux;
            const hw = width * 1.9;
            const points = `${to.x},${to.y} ${bx + px * hw},${by + py * hw} ${bx - px * hw},${by - py * hw}`;
            return (
              <g key={i} opacity={0.92}>
                <line x1={sx} y1={sy} x2={tx} y2={ty} stroke={color} strokeWidth={width} strokeLinecap="round" />
                <polygon points={points} fill={color} />
              </g>
            );
          })}
        </svg>
        {promo && (
          <div className="promo-backdrop" onClick={() => setPromo(null)}>
            <div className="promo-card" onClick={(e) => e.stopPropagation()}>
              <p className="promo-title">เลือกตัวหมากที่จะเลื่อนขั้น</p>
              <div className="promo-options">
                {PROMO_PIECES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="promo-btn"
                    onClick={() => finishMove(promo.from, promo.to, p)}
                    title={PROMO_THAI[p]}
                  >
                    <img src={pieceImage({ color: turn, type: p as PieceSymbol })} alt={PROMO_THAI[p]} />
                    <span>{PROMO_THAI[p]}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        {interactiveHint && !promo && <div className="board-hint-chip">{interactiveHint}</div>}
      </div>
    </div>
  );
}
