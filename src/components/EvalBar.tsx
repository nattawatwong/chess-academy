import { formatEval, whiteWinProbability, type WhiteScore } from '../lib/chess-utils';

interface EvalBarProps {
  score: WhiteScore | null;
  orientation?: 'white' | 'black';
  thinking?: boolean;
  className?: string;
}

export function EvalBar({ score, orientation = 'white', thinking = false, className = '' }: EvalBarProps) {
  const wp = score ? Math.max(0.04, Math.min(0.96, whiteWinProbability(score))) : 0.5;
  const whitePct = wp * 100;
  const label = score ? formatEval(score).replace('−', '-') : '0.00';
  const whiteAhead = wp >= 0.5;
  const flipped = orientation === 'black';

  return (
    <div
      className={`evalbar ${flipped ? 'evalbar-flipped' : ''} ${thinking ? 'evalbar-thinking' : ''} ${className}`}
      title={score ? `การประเมินจาก Stockfish: ${label}` : 'กำลังประเมิน...'}
      aria-label="แถบประเมินสถานการณ์"
    >
      <div className="evalbar-fill evalbar-fill-white" style={{ height: `${whitePct}%` }} />
      <div className="evalbar-fill evalbar-fill-black" style={{ height: `${100 - whitePct}%` }} />
      <span className={`evalbar-label ${whiteAhead ? 'label-bottom label-on-white' : 'label-top label-on-black'}`}>{label}</span>
    </div>
  );
}
