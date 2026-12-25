import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, validateFen, type Color, type Move, type Square } from 'chess.js';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FlipVertical2,
  LineChart,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { Board } from '../components/Board';
import { EvalBar } from '../components/EvalBar';
import { PageHeader } from '../components/Layout';
import { Modal } from '../components/Modal';
import { useEngine } from '../context/EngineContext';
import { GOLD } from '../data/lesson-types';
import {
  START_FEN,
  gameOverInfo,
  moveToUci,
  pieceImage,
  toWhiteScore,
  type WhiteScore,
} from '../lib/chess-utils';
import type { EngineInfoLine, SearchHandle } from '../lib/engine';
import { takePendingAnalysis } from '../lib/progress';
import { playSound, soundForMove } from '../lib/sounds';
import {
  buildGameReview,
  buildPositionEval,
  findCheckSquare,
  liveDepthFor,
  reviewDepthFor,
  terminalEval,
  type GameReview,
  type PositionEval,
} from '../lib/review';
import { EnginePanel } from './analysis/EnginePanel';
import { ReviewPanel } from './analysis/ReviewPanel';

type Tab = 'engine' | 'review';
type Promo = 'q' | 'r' | 'b' | 'n';

const SAMPLE_PGN = `[Event "Paris Opera"]
[Site "Paris FRA"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

function parsePgnText(text: string): { startFen: string; moves: Move[] } {
  const chess = new Chess();
  try {
    chess.loadPgn(text);
  } catch (e) {
    throw new Error(`อ่าน PGN ไม่สำเร็จ: ${e instanceof Error ? e.message : String(e)}`);
  }
  const hist = chess.history({ verbose: true });
  if (!hist.length) throw new Error('ไม่พบรายการเดินใน PGN นี้ — ตรวจสอบว่าข้อความมีตาเดินของเกมอยู่จริง');
  return { startFen: hist[0].before, moves: hist };
}

export function AnalysisPage() {
  const { engine, status, reconnect } = useEngine();

  const [startFen, setStartFen] = useState(START_FEN);
  const [movesUci, setMovesUci] = useState<string[]>([]);
  const [viewPly, setViewPly] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [tab, setTab] = useState<Tab>('engine');
  const [sourceLabel, setSourceLabel] = useState<string | null>(null);

  const [liveLines, setLiveLines] = useState<EngineInfoLine[]>([]);
  const [liveDepth, setLiveDepth] = useState(0);
  const [liveNodes, setLiveNodes] = useState<number | undefined>(undefined);
  const [liveNps, setLiveNps] = useState<number | undefined>(undefined);
  const [liveDone, setLiveDone] = useState(false);
  const [selectedLine, setSelectedLine] = useState(0);

  const [review, setReview] = useState<GameReview | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [reviewProgress, setReviewProgress] = useState({ done: 0, total: 0 });
  const [reviewError, setReviewError] = useState<string | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pendingNote, setPendingNote] = useState<string | null>(null);

  const statusRef = useRef(status);
  statusRef.current = status;
  const liveHandleRef = useRef<SearchHandle | null>(null);
  const reviewTokenRef = useRef(0);
  const reviewHandleRef = useRef<SearchHandle | null>(null);
  const bootRef = useRef(false);

  /* ---------------- replay the current line ---------------- */

  const line = useMemo(() => {
    const chess = new Chess(startFen);
    const moves: Move[] = [];
    const fens = [chess.fen()];
    for (const uci of movesUci) {
      try {
        const mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined });
        if (!mv) break;
        moves.push(mv);
        fens.push(chess.fen());
      } catch {
        break;
      }
    }
    return { moves, fens };
  }, [startFen, movesUci]);

  const safePly = Math.max(0, Math.min(viewPly, line.moves.length));
  const fen = line.fens[safePly];
  const turn: Color = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const lastMove = safePly > 0 ? { from: line.moves[safePly - 1].from, to: line.moves[safePly - 1].to } : null;
  const checkSquare = useMemo(() => findCheckSquare(fen), [fen]);
  const orientation: 'white' | 'black' = flipped ? 'black' : 'white';

  const terminalText = useMemo(() => {
    try {
      const c = new Chess(fen);
      if (!c.isGameOver()) return null;
      const info = gameOverInfo(c);
      return `${info.title} — ${info.detail}`;
    } catch {
      return null;
    }
  }, [fen]);

  const terminalScore = useMemo<WhiteScore | null>(() => {
    try {
      const c = new Chess(fen);
      return c.isGameOver() ? terminalEval(c) : null;
    } catch {
      return null;
    }
  }, [fen]);

  const liveScore: WhiteScore | null = useMemo(() => {
    if (terminalScore) return terminalScore;
    const top = liveLines[0];
    if (!top?.score) return null;
    return toWhiteScore(top.score, turn);
  }, [liveLines, turn, terminalScore]);

  const boardArrows = useMemo(() => {
    if (tab === 'review' && review && safePly > 0) {
      const rm = review.moves[safePly - 1];
      if (rm?.bestUci) {
        return [{ from: rm.bestUci.slice(0, 2), to: rm.bestUci.slice(2, 4), color: GOLD }];
      }
      return [];
    }
    const l = liveLines[selectedLine] ?? liveLines[0];
    const u = l?.pv[0];
    if (!u) return [];
    return [{ from: u.slice(0, 2), to: u.slice(2, 4), color: GOLD }];
  }, [tab, review, safePly, liveLines, selectedLine]);

  /* ---------------- live engine analysis for the shown position ---------------- */

  useEffect(() => {
    if (reviewing) {
      setLiveLines([]);
      setLiveDone(false);
      setLiveDepth(0);
      return;
    }
    if (status.state !== 'ready') {
      setLiveLines([]);
      setLiveDone(false);
      return;
    }
    if (terminalText) {
      setLiveLines([]);
      setLiveDone(true);
      return;
    }
    setLiveLines([]);
    setLiveDone(false);
    setLiveDepth(0);
    setLiveNodes(undefined);
    setLiveNps(undefined);
    setSelectedLine(0);
    const depth = liveDepthFor(status.backend);
    const handle = engine.analyze({
      fen,
      multipv: 3,
      depth,
      skill: 20,
      limitStrength: false,
      onInfo: (info, all) => {
        if (liveHandleRef.current !== handle) return;
        setLiveLines(all);
        setLiveDepth(info.depth);
        setLiveNodes(info.nodes);
        setLiveNps(info.nps);
      },
    });
    liveHandleRef.current = handle;
    handle.promise.then((res) => {
      if (liveHandleRef.current !== handle) return;
      liveHandleRef.current = null;
      if (res.cancelled) return;
      if (res.lines.length) setLiveLines(res.lines);
      setLiveDone(true);
    });
    return () => {
      handle.cancel();
      if (liveHandleRef.current === handle) liveHandleRef.current = null;
    };
  }, [engine, fen, reviewing, status.state, status.backend, terminalText]);

  /* ---------------- review engine pipeline ---------------- */

  function cancelReview(silent = false) {
    reviewTokenRef.current += 1;
    const h = reviewHandleRef.current;
    reviewHandleRef.current = null;
    h?.cancel();
    setReviewing(false);
    if (!silent) setReviewProgress({ done: 0, total: 0 });
  }

  async function evaluateFen(fenToEval: string, depth: number, token: number): Promise<PositionEval | null> {
    const chess = new Chess(fenToEval);
    if (chess.isGameOver()) {
      return {
        fen: fenToEval,
        whiteScore: terminalEval(chess) ?? { type: 'cp', value: 0 },
        bestUci: null,
        bestSan: null,
        bestPvSan: [],
        depth: 0,
        terminal: true,
      };
    }
    const handle = engine.analyze({ fen: fenToEval, multipv: 1, depth, skill: 20, limitStrength: false });
    reviewHandleRef.current = handle;
    const res = await handle.promise;
    if (reviewHandleRef.current === handle) reviewHandleRef.current = null;
    if (token !== reviewTokenRef.current) return null;
    if (res.cancelled) return null;
    return buildPositionEval(fenToEval, res.lines[0], res.bestmove);
  }

  async function runReview(movesArg: Move[], depth: number) {
    if (!movesArg.length) return;
    const token = ++reviewTokenRef.current;
    const stale = reviewHandleRef.current;
    reviewHandleRef.current = null;
    stale?.cancel();
    setReviewError(null);
    setReview(null);
    setReviewing(true);
    setTab('review');
    const total = movesArg.length + 1;
    setReviewProgress({ done: 0, total });
    const fens = [...movesArg.map((m) => m.before), movesArg[movesArg.length - 1].after];
    const evals: PositionEval[] = [];
    for (let j = 0; j < fens.length; j++) {
      const ev = await evaluateFen(fens[j], depth, token);
      if (token !== reviewTokenRef.current) return;
      if (!ev) {
        setReviewing(false);
        setReviewError('การรีวิวหยุดลงก่อนเสร็จสิ้น — ตรวจสอบสถานะเอนจินแล้วลองใหม่อีกครั้ง');
        return;
      }
      evals.push(ev);
      setReviewProgress({ done: j + 1, total });
    }
    if (token !== reviewTokenRef.current) return;
    setReview(buildGameReview(movesArg, evals));
    setReviewing(false);
    setReviewProgress({ done: total, total });
    playSound('notify');
  }

  function handleStartReview() {
    if (!line.moves.length || reviewing) return;
    void runReview(line.moves, reviewDepthFor(statusRef.current.backend));
  }

  /* ---------------- loading games / positions ---------------- */

  function applyGame(nextStartFen: string, nextMoves: Move[], opts: { label: string | null; autoReview: boolean; flip?: boolean }) {
    cancelReview(true);
    setReview(null);
    setReviewError(null);
    setReviewProgress({ done: 0, total: 0 });
    setStartFen(nextStartFen);
    setMovesUci(nextMoves.map(moveToUci));
    setViewPly(nextMoves.length);
    setSourceLabel(opts.label);
    setFlipped(Boolean(opts.flip));
    setSelectedLine(0);
    setCopied(false);
    if (opts.autoReview && nextMoves.length > 0) {
      setTab('review');
      void runReview(nextMoves, reviewDepthFor(statusRef.current.backend));
    } else {
      setTab('engine');
    }
  }

  function applyFen(fenText: string, label: string | null) {
    cancelReview(true);
    setReview(null);
    setReviewError(null);
    setReviewProgress({ done: 0, total: 0 });
    setStartFen(fenText);
    setMovesUci([]);
    setViewPly(0);
    setSourceLabel(label);
    setFlipped(false);
    setTab('engine');
    setSelectedLine(0);
  }

  function openImport() {
    setImportError(null);
    setImportOpen(true);
  }

  function submitImport() {
    const raw = importText.trim();
    setImportError(null);
    if (!raw) {
      setImportError('กรุณาวาง PGN หรือ FEN ลงในช่องด้านบนก่อน');
      return;
    }
    const looksFen = !raw.includes('\n') && !raw.includes('[') && raw.includes('/') && /^[rnbqkpRNBQKP1-8/]+\s+[wb]\b/.test(raw);
    if (looksFen) {
      const parts = raw.split(/\s+/);
      const full = parts.length === 4 ? `${raw} 0 1` : raw;
      const v = validateFen(full);
      if (!v.ok) {
        setImportError(`FEN ไม่ถูกต้อง: ${v.error}`);
        return;
      }
      try {
        new Chess(full);
      } catch (e) {
        setImportError(`FEN ไม่ถูกต้อง: ${e instanceof Error ? e.message : String(e)}`);
        return;
      }
      applyFen(full, 'ตำแหน่งจาก FEN');
      setImportOpen(false);
      setImportText('');
      return;
    }
    try {
      const { startFen: sf, moves } = parsePgnText(raw);
      applyGame(sf, moves, { label: 'PGN ที่นำเข้า', autoReview: true });
      setImportOpen(false);
      setImportText('');
    } catch (e) {
      setImportError(e instanceof Error ? e.message : String(e));
    }
  }

  /* ---------------- boot: pick up a game sent from PlayPage ---------------- */

  useEffect(() => {
    if (bootRef.current) return;
    bootRef.current = true;
    const pending = takePendingAnalysis();
    if (!pending) return;
    const label = pending.label ?? 'เกมที่เพิ่งเล่น';
    try {
      const { startFen: sf, moves } = parsePgnText(pending.pgn);
      applyGame(sf, moves, { label, autoReview: true, flip: pending.playerColor === 'b' });
      setPendingNote('นำเข้าจากเกมที่คุณเพิ่งเล่นกับ Stockfish 19 โดยอัตโนมัติ');
    } catch (e) {
      setPendingNote(null);
      setImportError(e instanceof Error ? e.message : String(e));
      setSourceLabel(label);
      setImportOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      reviewTokenRef.current += 1;
      reviewHandleRef.current?.cancel();
      liveHandleRef.current?.cancel();
    };
  }, []);

  /* ---------------- board interaction ---------------- */

  function goToPly(ply: number) {
    const next = Math.max(0, Math.min(line.moves.length, ply));
    setViewPly(next);
  }

  function handleBoardMove(raw: { from: Square; to: Square; promotion?: Promo }) {
    if (reviewing) return;
    let chess: Chess;
    try {
      chess = new Chess(fen);
    } catch {
      return;
    }
    let mv: Move;
    try {
      mv = chess.move({ from: raw.from, to: raw.to, promotion: raw.promotion });
    } catch {
      return;
    }
    if (!mv) return;
    const nextUci = [...movesUci.slice(0, safePly), moveToUci(mv)];
    cancelReview(true);
    setReview(null);
    setReviewError(null);
    setReviewProgress({ done: 0, total: 0 });
    setMovesUci(nextUci);
    setViewPly(nextUci.length);
    setSourceLabel('ตำแหน่งที่คุณเดินทดลองเอง');
    setPendingNote(null);
    setTab('engine');
    playSound(soundForMove(mv));
  }

  function resetBoard() {
    cancelReview(true);
    setReview(null);
    setReviewError(null);
    setReviewProgress({ done: 0, total: 0 });
    setStartFen(START_FEN);
    setMovesUci([]);
    setViewPly(0);
    setSourceLabel(null);
    setFlipped(false);
    setTab('engine');
    setPendingNote(null);
    playSound('click');
  }

  async function copyFen() {
    try {
      await navigator.clipboard.writeText(fen);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  }

  const engineReady = status.state === 'ready';
  const canReview = line.moves.length > 0 && !reviewing;
  const liveThinking = engineReady && !reviewing && !liveDone && !terminalText && !terminalScore;

  /* ---------------- render ---------------- */

  return (
    <div className="page analysis-page">
      <PageHeader
        eyebrow="วิเคราะห์เกม"
        title={
          <>
            วิเคราะห์เกม<em>อย่างลึกซึ้ง</em>
          </>
        }
        subtitle="นำเข้า PGN หรือ FEN แล้วให้ Stockfish 19 ช่วยดูแนวเดินที่ดีที่สุด 3 แนวทาง — หรือกดรีวิวทั้งเกมเพื่อดูทุกจุดพลาดและค่าความแม่นยำของคุณ"
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={resetBoard} title="เริ่มจากกระดานตั้งต้น">
              <RotateCcw size={16} /> เริ่มใหม่
            </button>
            <button type="button" className="btn btn-primary" onClick={openImport}>
              <Upload size={16} /> นำเข้า PGN / FEN
            </button>
          </>
        }
      />

      {sourceLabel && (
        <div className="an-source-banner">
          <Sparkles size={16} />
          <span>
            กำลังดู: <strong>{sourceLabel}</strong>
            {pendingNote ? ` — ${pendingNote}` : ''}
          </span>
          <button type="button" className="icon-btn icon-btn-sm" onClick={() => { setSourceLabel(null); setPendingNote(null); }} aria-label="ล้างแหล่งที่มา">
            <X size={14} />
          </button>
        </div>
      )}

      {status.state === 'error' && (
        <div className="engine-error-banner">
          <p>{status.error ?? 'เชื่อมต่อเอนจินไม่สำเร็จ'}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={reconnect}>
            <RotateCw size={14} /> ลองเชื่อมต่อใหม่
          </button>
        </div>
      )}

      <div className="an-layout">
        {/* ============ Board column ============ */}
        <div className="an-board-col">
          <div className="board-stage">
            <EvalBar score={liveScore} orientation={orientation} thinking={liveThinking} />
            <Board
              fen={fen}
              orientation={orientation}
              lastMove={lastMove}
              arrows={boardArrows}
              checkSquare={checkSquare}
              canMove={!reviewing}
              onMove={handleBoardMove}
              interactiveHint={reviewing ? 'กำลังรีวิวทั้งเกม — รอสักครู่' : null}
            />
          </div>

          <div className="an-nav card card-tight">
            <div className="an-nav-group">
              <button type="button" className="icon-btn icon-btn-sm" onClick={() => goToPly(0)} disabled={safePly === 0} title="ไปจุดเริ่มต้น" aria-label="ไปจุดเริ่มต้น">
                <SkipBack size={16} />
              </button>
              <button type="button" className="icon-btn icon-btn-sm" onClick={() => goToPly(safePly - 1)} disabled={safePly === 0} title="ย้อนหนึ่งตา" aria-label="ย้อนหนึ่งตา">
                <ChevronLeft size={17} />
              </button>
              <span className="an-ply-label">
                ตาเดินที่ <strong>{safePly}</strong> / {line.moves.length}
              </span>
              <button type="button" className="icon-btn icon-btn-sm" onClick={() => goToPly(safePly + 1)} disabled={safePly >= line.moves.length} title="ไปหนึ่งตา" aria-label="ไปหนึ่งตา">
                <ChevronRight size={17} />
              </button>
              <button type="button" className="icon-btn icon-btn-sm" onClick={() => goToPly(line.moves.length)} disabled={safePly >= line.moves.length} title="ไปตาสุดท้าย" aria-label="ไปตาสุดท้าย">
                <SkipForward size={16} />
              </button>
            </div>
            <div className="an-nav-group">
              <button type="button" className={`icon-btn icon-btn-sm ${flipped ? 'active' : ''}`} onClick={() => setFlipped((f) => !f)} title="พลิกกระดาน" aria-label="พลิกกระดาน">
                <FlipVertical2 size={16} />
              </button>
            </div>
          </div>

          <div className="an-pos-card card card-tight">
            <div className="an-pos-top">
              <span className="an-turn-pill">
                <span className="an-turn-piece">
                  <img src={pieceImage({ color: 'w', type: 'k' })} alt="" />
                  <img src={pieceImage({ color: 'b', type: 'k' })} alt="" />
                </span>
                ถึงตา: <strong>{turn === 'w' ? 'ฝ่ายขาว' : 'ฝ่ายดำ'}</strong>
              </span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copyFen()}>
                {copied ? <Check size={14} /> : <Cpu size={14} />} {copied ? 'คัดลอกแล้ว' : 'คัดลอก FEN'}
              </button>
            </div>
            <code className="an-fen">{fen}</code>
          </div>
        </div>

        {/* ============ Side panel ============ */}
        <aside className="an-side card">
          <div className="an-tabs" role="tablist" aria-label="แผงวิเคราะห์">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'engine'}
              className={`an-tab ${tab === 'engine' ? 'is-active' : ''}`}
              onClick={() => setTab('engine')}
            >
              <Cpu size={15} /> เอนจิน
              {liveThinking && <span className="an-tab-live" aria-hidden="true" />}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'review'}
              className={`an-tab ${tab === 'review' ? 'is-active' : ''}`}
              onClick={() => setTab('review')}
            >
              <LineChart size={15} /> รายการเดิน &amp; รีวิว
              {reviewing && <span className="an-tab-live" aria-hidden="true" />}
            </button>
          </div>

          <div className="an-tab-body">
            {tab === 'engine' ? (
              <EnginePanel
                fen={fen}
                turn={turn}
                lines={liveLines}
                depth={liveDepth}
                nodes={liveNodes}
                nps={liveNps}
                done={liveDone}
                selected={selectedLine}
                onSelect={setSelectedLine}
                reviewing={reviewing}
                engineReady={engineReady}
                terminalText={terminalText}
              />
            ) : (
              <ReviewPanel
                moves={line.moves}
                viewPly={safePly}
                onGoTo={goToPly}
                review={review}
                reviewing={reviewing}
                progress={reviewProgress}
                reviewError={reviewError}
                onStartReview={handleStartReview}
                onCancelReview={() => cancelReview()}
                canReview={canReview}
              />
            )}
          </div>
        </aside>
      </div>

      {/* ============ Import modal ============ */}
      <Modal open={importOpen} onClose={() => setImportOpen(false)} size="lg" title="นำเข้า PGN หรือ FEN">
        <div className="import-form">
          <div className="import-intro">
            <p>
              <strong>PGN</strong> คือข้อความบันทึกเกมหมากรุก (มีหรือไม่มีหัวข้อเกมก็ได้) — ระบบจะรีวิวทั้งเกมให้อัตโนมัติ
            </p>
            <p>
              <strong>FEN</strong> คือรหัสตำแหน่งกระดาน (มี 6 ส่วน เช่น <code>rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1</code>) — เหมาะสำหรับวิเคราะห์ตำแหน่งใดตำแหน่งหนึ่ง
            </p>
          </div>
          <label className="field-label" htmlFor="import-text">
            วาง PGN หรือ FEN ที่นี่
          </label>
          <textarea
            id="import-text"
            className="textarea import-textarea"
            rows={8}
            value={importText}
            onChange={(e) => {
              setImportText(e.target.value);
              if (importError) setImportError(null);
            }}
            placeholder={'1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ...\nหรือ\nrnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'}
            spellCheck={false}
          />
          {importError && <p className="import-error">{importError}</p>}
          <div className="import-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setImportText(SAMPLE_PGN); setImportError(null); }}>
              ใช้ตัวอย่าง: The Opera Game
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setImportText(''); setImportError(null); }} disabled={!importText}>
              ล้างข้อความ
            </button>
          </div>
          <div className="modal-actions import-submit-row">
            <button type="button" className="btn btn-secondary" onClick={() => setImportOpen(false)}>
              ยกเลิก
            </button>
            <button type="button" className="btn btn-primary" onClick={submitImport}>
              <LineChart size={16} /> นำเข้าและวิเคราะห์
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
