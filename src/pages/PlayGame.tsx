import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import {
  Bot,
  Flag,
  FlipVertical2,
  Handshake,
  Lightbulb,
  LineChart,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Undo2,
  User,
} from 'lucide-react';
import { Board } from '../components/Board';
import { EvalBar } from '../components/EvalBar';
import { Modal } from '../components/Modal';
import { useEngine } from '../context/EngineContext';
import { GOLD } from '../data/lesson-types';
import {
  QUALITY_META,
  START_FEN,
  classifyMove,
  evalToPawnsLabel,
  formatEval,
  gameOverInfo,
  getCapturedPieces,
  materialDiff,
  moveToUci,
  pieceImage,
  toWhiteScore,
  type MoveQuality,
  type WhiteScore,
} from '../lib/chess-utils';
import type { SearchHandle, SearchResult } from '../lib/engine';
import type { AiLevel } from '../lib/levels';
import { setPendingAnalysis, usePlayStats } from '../lib/progress';
import { pvToPretty, uciToSan } from '../lib/pv';
import { coachDepthFor, delay, findCheckSquare, qualityAdvice, terminalEval, winPctFor } from '../lib/review';
import { navigate } from '../lib/router';
import { playSound, soundForMove } from '../lib/sounds';

type Promo = 'q' | 'r' | 'b' | 'n';
type ResultCode = '1-0' | '0-1' | '1/2-1/2';

interface ResultInfo {
  title: string;
  detail: string;
  result: ResultCode;
}

interface PreEntry {
  fen: string;
  handle: SearchHandle | null;
  result: SearchResult | null;
}

interface CoachFeedback {
  san: string;
  playedUci: string;
  bestUci: string | null;
  bestSan: string | null;
  quality: MoveQuality;
  winBefore: number;
  winAfter: number;
  drop: number;
  pvPretty: string;
}

export interface PlayGameProps {
  level: AiLevel;
  playerColor: 'w' | 'b';
  coachEnabled: boolean;
  onToggleCoach: () => void;
  onExit: () => void;
  onRestart: () => void;
}

const RESULT_LABEL: Record<ResultCode, string> = {
  '1-0': 'ฝ่ายขาวชนะ (1-0)',
  '0-1': 'ฝ่ายดำชนะ (0-1)',
  '1/2-1/2': 'เสมอ (1/2-1/2)',
};

function PlayerStrip({
  name,
  sub,
  avatar,
  isPlayer,
  captured,
  capturedColor,
  advantage,
  isTurn,
  thinking,
  showTurnBadge,
}: {
  name: string;
  sub: string;
  avatar: 'ai' | 'player';
  isPlayer: boolean;
  captured: PieceSymbol[];
  capturedColor: Color;
  advantage: number;
  isTurn: boolean;
  thinking: boolean;
  showTurnBadge: boolean;
}) {
  return (
    <div className={`player-strip play-strip ${isTurn ? 'is-turn' : ''}`}>
      <span className={`avatar ${avatar === 'player' ? 'avatar-player' : 'avatar-ai'}`}>
        {avatar === 'ai' ? <Bot size={22} /> : <User size={20} />}
      </span>
      <div className="player-meta">
        <strong>{name}</strong>
        <span>{sub}</span>
      </div>
      <div className="captured-row" aria-label="หมากที่กินได้">
        {captured.map((p, i) => (
          <img key={i} src={pieceImage({ color: capturedColor, type: p })} alt="" />
        ))}
        {advantage > 0 && <span className="captured-adv">+{advantage}</span>}
      </div>
      {thinking ? (
        <span className="thinking-pill">
          กำลังคิด
          <span className="thinking-dots">
            <span />
            <span />
            <span />
          </span>
        </span>
      ) : showTurnBadge && isTurn ? (
        <span className={`pill ${isPlayer ? 'pill-green' : 'pill-gold'}`}>{isPlayer ? 'ถึงตาคุณ' : 'ตาของคู่ต่อสู้'}</span>
      ) : null}
    </div>
  );
}

export function PlayGame({ level, playerColor, coachEnabled, onToggleCoach, onExit, onRestart }: PlayGameProps) {
  const { engine, status } = useEngine();
  const [, updateStats] = usePlayStats();

  const chessRef = useRef<Chess | null>(null);
  if (!chessRef.current) chessRef.current = new Chess();
  const tokenRef = useRef(0);
  const preRef = useRef<PreEntry | null>(null);
  const lockedRef = useRef(false);
  const overRef = useRef(false);
  const recordedRef = useRef(false);
  const coachRef = useRef(coachEnabled);
  coachRef.current = coachEnabled;
  const statusRef = useRef(status);
  statusRef.current = status;

  const aiColor: Color = playerColor === 'w' ? 'b' : 'w';

  const [fen, setFen] = useState(START_FEN);
  const [turn, setTurn] = useState<Color>('w');
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [moves, setMoves] = useState<Move[]>([]);
  const [thinking, setThinking] = useState(false);
  const [locked, setLocked] = useState(false);
  const [coach, setCoach] = useState<CoachFeedback | null>(null);
  const [coachLoading, setCoachLoading] = useState(false);
  const [hint, setHint] = useState<{ from: string; to: string; san: string } | null>(null);
  const [hintThinking, setHintThinking] = useState(false);
  const [evalScore, setEvalScore] = useState<WhiteScore | null>(null);
  const [evalThinking, setEvalThinking] = useState(false);
  const [overInfo, setOverInfo] = useState<ResultInfo | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [resignOpen, setResignOpen] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const movesEndRef = useRef<HTMLDivElement | null>(null);

  /* ---------------- helpers (all read constant props/refs) ---------------- */

  function syncBoard() {
    const chess = chessRef.current!;
    setFen(chess.fen());
    setTurn(chess.turn());
    const hist = chess.history({ verbose: true });
    setMoves(hist);
    const last = hist[hist.length - 1];
    setLastMove(last ? { from: last.from, to: last.to } : null);
  }

  function recordResult(result: ResultCode) {
    if (recordedRef.current) return;
    recordedRef.current = true;
    const won = (result === '1-0' && playerColor === 'w') || (result === '0-1' && playerColor === 'b');
    const draw = result === '1/2-1/2';
    updateStats((prev) => ({
      ...prev,
      games: prev.games + 1,
      wins: prev.wins + (won ? 1 : 0),
      draws: prev.draws + (draw ? 1 : 0),
      losses: prev.losses + (!won && !draw ? 1 : 0),
    }));
    playSound(won ? 'win' : draw ? 'notify' : 'lose');
  }

  function finalize(info: ResultInfo) {
    overRef.current = true;
    lockedRef.current = true;
    setLocked(true);
    setThinking(false);
    setEvalThinking(false);
    setCoachLoading(false);
    setHint(null);
    setHintThinking(false);
    setOverInfo(info);
    setShowResult(true);
    recordResult(info.result);
  }

  function startPlayerTurn(token: number) {
    const chess = chessRef.current!;
    if (token !== tokenRef.current) return;
    lockedRef.current = false;
    setLocked(false);
    setThinking(false);
    setHint(null);
    setHintThinking(false);
    const side = chess.turn();
    if (side !== playerColor) return;
    const fenBefore = chess.fen();
    setEvalThinking(true);
    const handle = engine.analyze({
      fen: fenBefore,
      multipv: 2,
      depth: coachDepthFor(statusRef.current.backend),
      skill: 20,
      limitStrength: false,
      onInfo: (line, all) => {
        if (tokenRef.current !== token) return;
        const top = all[0] ?? line;
        if (top.score) setEvalScore(toWhiteScore(top.score, side));
      },
    });
    const entry: PreEntry = { fen: fenBefore, handle, result: null };
    preRef.current = entry;
    handle.promise.then((res) => {
      if (preRef.current === entry && !res.cancelled) entry.result = res;
      if (tokenRef.current !== token) return;
      if (res.cancelled) {
        setEvalThinking(false);
        return;
      }
      const top = res.lines[0];
      if (top?.score) setEvalScore(toWhiteScore(top.score, side));
      setEvalThinking(false);
    });
  }

  async function runAiTurn(token: number) {
    const chess = chessRef.current!;
    if (token !== tokenRef.current) return;
    if (chess.isGameOver()) {
      const info = gameOverInfo(chess);
      if (info.over && info.result) finalize({ title: info.title, detail: info.detail, result: info.result });
      return;
    }
    const legal = chess.moves({ verbose: true });
    if (!legal.length) return;
    lockedRef.current = true;
    setLocked(true);
    setThinking(true);
    setCoachLoading(false);
    const fenBefore = chess.fen();
    let chosen: { from: string; to: string; promotion?: string } | null = null;

    if (level.randomChance > 0 && Math.random() < level.randomChance) {
      await delay(420 + Math.random() * 420);
      if (token !== tokenRef.current) return;
      const pick = legal[Math.floor(Math.random() * legal.length)];
      chosen = { from: pick.from, to: pick.to, promotion: pick.promotion };
    } else {
      const res = await engine.analyze({
        fen: fenBefore,
        multipv: 1,
        depth: level.depth,
        movetime: level.movetime,
        skill: level.skill,
        limitStrength: level.limitStrength,
        elo: level.uciElo,
      }).promise;
      if (token !== tokenRef.current) return;
      if (res.cancelled) {
        setThinking(false);
        return;
      }
      const uci = res.bestmove ?? res.lines[0]?.pv[0] ?? null;
      if (uci) {
        chosen = { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined };
      }
    }
    if (token !== tokenRef.current) return;

    let mv: Move | null = null;
    if (chosen) {
      try {
        mv = chess.move({ from: chosen.from, to: chosen.to, promotion: chosen.promotion });
      } catch {
        mv = null;
      }
    }
    if (!mv) {
      const fallback = legal[Math.floor(Math.random() * legal.length)];
      try {
        mv = chess.move({ from: fallback.from, to: fallback.to, promotion: fallback.promotion });
      } catch {
        mv = null;
      }
    }
    setThinking(false);
    if (!mv) return;
    syncBoard();
    playSound(soundForMove(mv));

    if (chess.isGameOver()) {
      const info = gameOverInfo(chess);
      if (info.over && info.result) {
        const term = terminalEval(chess);
        if (term) setEvalScore(term);
        finalize({ title: info.title, detail: info.detail, result: info.result });
      }
      return;
    }
    startPlayerTurn(token);
  }

  function handlePlayerMove(raw: { from: Square; to: Square; promotion?: Promo }) {
    const chess = chessRef.current!;
    if (overRef.current || lockedRef.current) return;
    if (chess.turn() !== playerColor) return;
    let mv: Move;
    try {
      mv = chess.move({ from: raw.from, to: raw.to, promotion: raw.promotion });
    } catch {
      return;
    }
    if (!mv) return;

    const token = tokenRef.current;
    const fenBefore = mv.before;
    const pre = preRef.current && preRef.current.fen === fenBefore ? preRef.current : null;
    const playedColor = mv.color;
    const playedUci = moveToUci(mv);

    setHint(null);
    setHintThinking(false);
    setCoach(null);
    setEvalThinking(false);
    setCoachLoading(coachRef.current);
    lockedRef.current = true;
    setLocked(true);
    syncBoard();
    playSound(soundForMove(mv));

    void (async () => {
      // 1) Make sure the pre-move evaluation has finished.
      let preResult = pre?.result ?? null;
      if (!preResult && pre?.handle) {
        const r = await pre.handle.promise;
        if (token !== tokenRef.current) return;
        preResult = r.cancelled ? null : r;
      }
      if (token !== tokenRef.current) return;
      preRef.current = null;

      const bestLine = preResult?.lines[0];
      const rawBest = preResult?.bestmove ?? bestLine?.pv[0] ?? null;
      const bestUci = rawBest && uciToSan(fenBefore, rawBest) ? rawBest : null;

      // 2) Did the player's move end the game?
      if (chess.isGameOver()) {
        setCoachLoading(false);
        const info = gameOverInfo(chess);
        if (info.over && info.result) {
          const term = terminalEval(chess);
          if (term) setEvalScore(term);
          finalize({ title: info.title, detail: info.detail, result: info.result });
        }
        return;
      }

      // 3) Coach: evaluate the position after the move and classify it.
      if (coachRef.current && bestLine?.score && bestUci) {
        setEvalThinking(true);
        const post = await engine.analyze({
          fen: chess.fen(),
          multipv: 1,
          depth: coachDepthFor(statusRef.current.backend),
          skill: 20,
          limitStrength: false,
        }).promise;
        if (token !== tokenRef.current) return;
        setEvalThinking(false);
        setCoachLoading(false);
        const postLine = post.lines[0];
        if (!post.cancelled && postLine?.score) {
          const wsAfter = toWhiteScore(postLine.score, chess.turn());
          setEvalScore(wsAfter);
          const wsBefore = toWhiteScore(bestLine.score, playedColor);
          const winBefore = winPctFor(wsBefore, playedColor);
          const winAfter = winPctFor(wsAfter, playedColor);
          const quality = classifyMove({ playedUci, bestUci, winBefore, winAfter });
          setCoach({
            san: mv.san,
            playedUci,
            bestUci,
            bestSan: uciToSan(fenBefore, bestUci),
            quality,
            winBefore,
            winAfter,
            drop: Math.max(0, winBefore - winAfter),
            pvPretty: pvToPretty(fenBefore, bestLine.pv, 6),
          });
        }
      } else {
        setCoachLoading(false);
      }
      if (token !== tokenRef.current) return;

      // 4) Let the AI answer.
      await runAiTurn(token);
    })();
  }

  async function useHint() {
    if (overRef.current || lockedRef.current || hintThinking) return;
    const chess = chessRef.current!;
    if (chess.turn() !== playerColor) return;
    const token = tokenRef.current;
    const fenNow = chess.fen();
    const entry = preRef.current && preRef.current.fen === fenNow ? preRef.current : null;
    setHintThinking(true);
    let result = entry?.result ?? null;
    if (!result && entry?.handle) {
      const r = await entry.handle.promise;
      if (token !== tokenRef.current) {
        setHintThinking(false);
        return;
      }
      result = r.cancelled ? null : r;
    }
    if (token !== tokenRef.current) {
      setHintThinking(false);
      return;
    }
    setHintThinking(false);
    const uci = result?.bestmove ?? result?.lines[0]?.pv[0] ?? null;
    if (!uci) return;
    const san = uciToSan(fenNow, uci);
    if (!san) return;
    setHint({ from: uci.slice(0, 2), to: uci.slice(2, 4), san });
    playSound('click');
  }

  function undoMove() {
    if (overRef.current) return;
    const chess = chessRef.current!;
    const hist = chess.history({ verbose: true });
    let idx = -1;
    for (let i = hist.length - 1; i >= 0; i--) {
      if (hist[i].color === playerColor) {
        idx = i;
        break;
      }
    }
    if (idx < 0) return;
    tokenRef.current += 1;
    engine.stopAll();
    preRef.current = null;
    while (chess.history().length > idx) chess.undo();
    lockedRef.current = false;
    setLocked(false);
    setThinking(false);
    setEvalThinking(false);
    setCoach(null);
    setCoachLoading(false);
    setHint(null);
    setHintThinking(false);
    syncBoard();
    playSound('click');
    startPlayerTurn(tokenRef.current);
  }

  function confirmResign() {
    setResignOpen(false);
    tokenRef.current += 1;
    engine.stopAll();
    preRef.current = null;
    finalize({
      title: 'คุณยอมแพ้ในเกมนี้',
      detail: 'ไม่เป็นไร — ทุกเกมที่แพ้คือบทเรียน ลองย้อนดูว่าตาไหนพลาด แล้วสู้ใหม่ในเกมหน้า',
      result: playerColor === 'w' ? '0-1' : '1-0',
    });
  }

  function analyzeThisGame() {
    const chess = chessRef.current!;
    const playerName = 'คุณ';
    const aiName = `${level.name} (Stockfish 19)`;
    if (overInfo) {
      try {
        chess.header(
          'Event',
          'Chess Academy — เกมกับ AI',
          'White',
          playerColor === 'w' ? playerName : aiName,
          'Black',
          playerColor === 'b' ? playerName : aiName,
          'Result',
          overInfo.result,
        );
      } catch {
        /* headers are optional */
      }
    }
    setPendingAnalysis({ pgn: chess.pgn(), playerColor, label: `เกมของคุณกับ Stockfish 19 ระดับ ${level.name}` });
    navigate('/analysis');
  }

  /* ---------------- mount ---------------- */

  useEffect(() => {
    const token = tokenRef.current;
    if (playerColor === 'b') {
      void runAiTurn(token);
    } else {
      startPlayerTurn(token);
    }
    return () => {
      tokenRef.current += 1;
      engine.stopAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    movesEndRef.current?.scrollIntoView({ block: 'nearest' });
  }, [moves.length]);

  /* ---------------- derived ---------------- */

  const orientation: 'white' | 'black' = (playerColor === 'w') !== flipped ? 'white' : 'black';
  const checkSquare = useMemo(() => findCheckSquare(fen), [fen]);
  const captured = useMemo(() => getCapturedPieces(moves), [moves]);
  const mdiff = useMemo(() => materialDiff(fen), [fen]);
  const playerAdv = playerColor === 'w' ? mdiff : -mdiff;
  const aiAdv = -playerAdv;

  const isPlayerTurn = turn === playerColor && !overInfo;
  const canMove = !overInfo && !locked && isPlayerTurn && !thinking;
  const canUndo = !overInfo && moves.some((m) => m.color === playerColor);
  const canHint = !overInfo && !locked && isPlayerTurn && !hint && !hintThinking;

  const arrows = hint ? [{ from: hint.from, to: hint.to, color: GOLD }] : [];
  const highlights = hint
    ? [
        { square: hint.from, kind: 'focus' as const },
        { square: hint.to, kind: 'focus' as const },
      ]
    : [];

  const movePairs: Array<{ no: number; white?: Move; black?: Move; wIdx: number; bIdx: number }> = [];
  moves.forEach((m, i) => {
    if (m.color === 'w') {
      movePairs.push({ no: movePairs.length + 1, white: m, wIdx: i, bIdx: -1 });
    } else {
      const last = movePairs[movePairs.length - 1];
      if (last && !last.black) {
        last.black = m;
        last.bIdx = i;
      } else {
        movePairs.push({ no: movePairs.length + 1, black: m, wIdx: -1, bIdx: i });
      }
    }
  });

  const playerWon = overInfo ? (overInfo.result === '1-0' && playerColor === 'w') || (overInfo.result === '0-1' && playerColor === 'b') : false;
  const isDraw = overInfo?.result === '1/2-1/2';
  const resultTone = playerWon ? 'win' : isDraw ? 'draw' : 'loss';

  /* ---------------- render ---------------- */

  return (
    <div className="play-layout">
      {/* ============ Board column ============ */}
      <div className="play-board-col">
        {overInfo && !showResult && (
          <div className="play-over-banner">
            <span className={`result-dot tone-${resultTone}`} />
            <span>
              <strong>{overInfo.title}</strong> — {overInfo.detail}
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowResult(true)}>
              ดูผลอีกครั้ง
            </button>
          </div>
        )}

        <PlayerStrip
          name={`Stockfish 19 — ${level.name}`}
          sub={`${level.rank} • ${level.limitStrength ? `Elo ~${level.uciElo}` : level.elo} • ฝ่าย${aiColor === 'w' ? 'ขาว' : 'ดำ'}`}
          avatar="ai"
          isPlayer={false}
          captured={captured[aiColor]}
          capturedColor={playerColor}
          advantage={aiAdv}
          isTurn={turn === aiColor && !overInfo}
          thinking={thinking}
          showTurnBadge={!overInfo}
        />

        <div className="board-stage play-board-stage">
          <EvalBar score={evalScore} orientation={orientation} thinking={evalThinking} />
          <Board
            fen={fen}
            orientation={orientation}
            lastMove={lastMove}
            arrows={arrows}
            highlights={highlights}
            checkSquare={checkSquare}
            canMove={canMove}
            onMove={handlePlayerMove}
            interactiveHint={hint ? `คำใบ้: ลองเดิน ${hint.san}` : null}
          />
        </div>

        <PlayerStrip
          name="คุณ"
          sub={`ฝ่าย${playerColor === 'w' ? 'ขาว' : 'ดำ'}${coachEnabled ? ' • โหมดโค้ชเปิด' : ''}`}
          avatar="player"
          isPlayer
          captured={captured[playerColor]}
          capturedColor={aiColor}
          advantage={playerAdv}
          isTurn={isPlayerTurn}
          thinking={false}
          showTurnBadge={!overInfo && !locked}
        />

        <div className="play-controls">
          <button type="button" className="btn btn-secondary btn-sm" onClick={undoMove} disabled={!canUndo} title="ย้อนกลับก่อนหน้าตาของคุณ">
            <Undo2 size={15} /> ย้อนกลับ
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void useHint()} disabled={!canHint}>
            <Lightbulb size={15} /> {hintThinking ? 'กำลังหา...' : hint ? 'แสดงคำใบ้แล้ว' : 'ขอคำใบ้'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFlipped((f) => !f)} title="พลิกกระดาน">
            <FlipVertical2 size={15} /> พลิกกระดาน
          </button>
          <button type="button" className="btn btn-ghost btn-sm play-resign-btn" onClick={() => setResignOpen(true)} disabled={Boolean(overInfo)}>
            <Flag size={15} /> ยอมแพ้
          </button>
        </div>
      </div>

      {/* ============ Side panel ============ */}
      <aside className="play-panel">
        <div className="card play-status-card">
          <div className="play-status-top">
            <span className="avatar avatar-ai">
              <Bot size={22} />
            </span>
            <div className="player-meta">
              <strong>Stockfish 19</strong>
              <span>
                {level.name} • {level.elo}
              </span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRestart}>
              <RotateCcw size={14} /> เกมใหม่
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onExit}>
              ตั้งค่า
            </button>
          </div>
          <div className="play-status-line">
            {overInfo ? (
              <span className={`pill ${playerWon ? 'pill-green' : isDraw ? 'pill-gold' : 'pill-red'}`}>{RESULT_LABEL[overInfo.result]}</span>
            ) : thinking ? (
              <span className="thinking-pill">
                Stockfish 19 กำลังคิด
                <span className="thinking-dots">
                  <span />
                  <span />
                  <span />
                </span>
              </span>
            ) : isPlayerTurn ? (
              <span className="pill pill-green">
                <Sparkles size={13} /> ถึงตาคุณ — ฝ่าย{playerColor === 'w' ? 'ขาว' : 'ดำ'}
              </span>
            ) : (
              <span className="pill">กำลังดำเนินเกม...</span>
            )}
            {evalScore && (
              <span className="play-eval-chip" title={evalToPawnsLabel(evalScore)}>
                <small>ประเมิน</small> <strong>{formatEval(evalScore).replace('−', '-')}</strong>
              </span>
            )}
          </div>
          <p className="play-status-eval">{evalScore ? evalToPawnsLabel(evalScore) : 'Stockfish 19 กำลังประเมินสถานการณ์...'}</p>

          {status.state === 'error' && (
            <div className="engine-error-banner">
              <p>{status.error ?? 'การเชื่อมต่อกับเอนจินขาดหาย'}</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.location.reload()}>
                โหลดหน้าใหม่
              </button>
            </div>
          )}
        </div>

        {/* Coach card */}
        <div className={`card coach-card ${coach ? `quality-${coach.quality}` : ''}`}>
          <div className="coach-head">
            <div className="coach-title-row">
              <span className="coach-title-icon">
                <Lightbulb size={17} />
              </span>
              <h3 className="card-title">โค้ช Stockfish</h3>
            </div>
            <button
              type="button"
              className={`toggle-chip ${coachEnabled ? 'is-on' : ''}`}
              onClick={onToggleCoach}
              aria-pressed={coachEnabled}
            >
              <span className="toggle-chip-dot" />
              {coachEnabled ? 'เปิดอยู่' : 'ปิดอยู่'}
            </button>
          </div>

          {!coachEnabled ? (
            <p className="coach-idle">โหมดโค้ชปิดอยู่ — เปิดเพื่อให้ Stockfish วิเคราะห์ทุกตาที่คุณเดินพร้อมบอกตาที่ดีที่สุด</p>
          ) : coach ? (
            <>
              <div className="coach-result">
                <span
                  className="coach-quality-badge"
                  style={{ color: QUALITY_META[coach.quality].color, background: QUALITY_META[coach.quality].bg, borderColor: `${QUALITY_META[coach.quality].color}55` }}
                >
                  {QUALITY_META[coach.quality].short}
                </span>
                <div>
                  <p className="coach-move-line">
                    คุณเดิน <strong>{coach.san}</strong>
                  </p>
                  <p className="coach-quality-label" style={{ color: QUALITY_META[coach.quality].color }}>
                    {QUALITY_META[coach.quality].label}
                  </p>
                </div>
              </div>
              <p className="coach-text">{qualityAdvice(coach.quality, coach.bestSan)}</p>
              <div className="coach-stats">
                <div className="coach-stat">
                  <span>โอกาสชนะก่อนเดิน</span>
                  <strong>{Math.round(coach.winBefore * 100)}%</strong>
                </div>
                <div className="coach-stat">
                  <span>หลังเดิน</span>
                  <strong>{Math.round(coach.winAfter * 100)}%</strong>
                </div>
                {coach.bestSan && coach.bestUci && coach.playedUci.slice(0, 5) !== coach.bestUci.slice(0, 5) && (
                  <div className="coach-stat coach-stat-best">
                    <span>ตาที่ดีที่สุด</span>
                    <strong>{coach.bestSan}</strong>
                  </div>
                )}
              </div>
              {coach.pvPretty && (
                <p className="coach-pv">
                  <span>แนวทางของ Stockfish:</span> {coach.pvPretty}
                </p>
              )}
            </>
          ) : coachLoading ? (
            <p className="coach-idle">
              <span className="thinking-pill">
                กำลังวิเคราะห์ตาของคุณ
                <span className="thinking-dots">
                  <span />
                  <span />
                  <span />
                </span>
              </span>
            </p>
          ) : (
            <p className="coach-idle">เดินหมากบนกระดาน แล้วโค้ชจะวิเคราะห์ทันทีว่าตานั้นดีแค่ไหน และมีตาที่ดีกว่าหรือไม่</p>
          )}
        </div>

        {/* Moves card */}
        <div className="card play-moves-card">
          <div className="play-moves-head">
            <h3 className="card-title">
              <Play size={15} /> บันทึกการเดิน
            </h3>
            <span className="muted small">{moves.length} ตา</span>
          </div>
          {moves.length === 0 ? (
            <p className="coach-idle">ยังไม่มีการเดินหมาก — ลองเดินเบี้ยกลางหรือม้าก่อนก็ได้</p>
          ) : (
            <div className="move-list">
              <table className="move-table">
                <tbody>
                  {movePairs.map((pair) => (
                    <tr key={pair.no}>
                      <td className="move-no">{pair.no}.</td>
                      <td className={pair.wIdx === moves.length - 1 ? 'is-last' : ''}>{pair.white?.san ?? ''}</td>
                      <td className={pair.bIdx === moves.length - 1 ? 'is-last' : ''}>{pair.black?.san ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div ref={movesEndRef} />
            </div>
          )}
          {overInfo && (
            <div className="play-moves-actions">
              <button type="button" className="btn btn-primary btn-sm btn-block" onClick={analyzeThisGame}>
                <LineChart size={15} /> วิเคราะห์เกมนี้กับ Stockfish 19
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* ============ Result modal ============ */}
      <Modal open={showResult && Boolean(overInfo)} onClose={() => setShowResult(false)} size="md" title="จบเกม">
        {overInfo && (
          <div className={`result-hero tone-${resultTone}`}>
            <span className="result-icon">
              {playerWon ? <Trophy size={34} /> : isDraw ? <Handshake size={34} /> : <Flag size={34} />}
            </span>
            <p className="eyebrow">
              {level.rank} • {level.name}
            </p>
            <h3 className="result-title">{overInfo.title}</h3>
            <p className="result-detail">{overInfo.detail}</p>
            <div className="result-meta">
              <div>
                <span>ผลการแข่งขัน</span>
                <strong>{RESULT_LABEL[overInfo.result]}</strong>
              </div>
              <div>
                <span>จำนวนตา</span>
                <strong>{moves.length} ตา</strong>
              </div>
              <div>
                <span>คุณเล่นฝ่าย</span>
                <strong>{playerColor === 'w' ? 'ขาว' : 'ดำ'}</strong>
              </div>
            </div>
            <div className="result-actions">
              <button type="button" className="btn btn-primary btn-block btn-lg" onClick={analyzeThisGame}>
                <LineChart size={17} /> วิเคราะห์เกมนี้กับ Stockfish 19
              </button>
              <div className="result-actions-row">
                <button type="button" className="btn btn-secondary" onClick={onRestart}>
                  <RotateCcw size={15} /> เล่นอีกครั้ง
                </button>
                <button type="button" className="btn btn-secondary" onClick={onExit}>
                  เปลี่ยนระดับ / ตั้งค่า
                </button>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowResult(false)}>
                ปิดแล้วดูกระดานต่อ
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ============ Resign confirm ============ */}
      <Modal open={resignOpen} onClose={() => setResignOpen(false)} size="sm" title="ยอมแพ้ในเกมนี้?">
        <p className="resign-text">เกมนี้จะจบลงทันทีและบันทึกเป็นผลแพ้ให้คุณ — ต้องการยอมแพ้หรือไม่?</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setResignOpen(false)}>
            เล่นต่อ
          </button>
          <button type="button" className="btn btn-danger" onClick={confirmResign}>
            <Flag size={15} /> ยอมแพ้
          </button>
        </div>
      </Modal>
    </div>
  );
}
