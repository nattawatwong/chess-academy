import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Move } from 'chess.js';
import {
  BadgeCheck,
  Eye,
  Flame,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  PartyPopper,
  RotateCcw,
  Sparkles,
  Sprout,
  Target,
  Trophy,
} from 'lucide-react';
import { Board } from '../components/Board';
import { PageHeader } from '../components/Layout';
import { PUZZLES, PUZZLE_TIERS, type Puzzle, type PuzzleTier } from '../data/puzzles';
import { GOLD, GREEN } from '../data/lesson-types';
import { solvedPuzzleCount, usePuzzleProgress } from '../lib/progress';
import { playSound, soundForMove } from '../lib/sounds';

type Promo = 'q' | 'r' | 'b' | 'n';
type TierFilter = 'all' | PuzzleTier;

const TIER_TONE: Record<PuzzleTier, string> = { easy: 'green', medium: 'gold', hard: 'red' };
const TIER_ICON: Record<PuzzleTier, typeof Sprout> = { easy: Sprout, medium: Flame, hard: Trophy };
const PROMO_RE = /^[qrbn]$/;

interface PlayedMove {
  san: string;
  color: 'w' | 'b';
  actor: 'player' | 'opponent';
}

function PuzzlePlay({
  puzzle,
  indexLabel,
  onNext,
  onPrev,
  onRetry,
  onSelect,
  tierFilter,
}: {
  puzzle: Puzzle;
  indexLabel: string;
  onNext: () => void;
  onPrev: () => void;
  onRetry: () => void;
  onSelect: (id: string) => void;
  tierFilter: TierFilter;
}) {
  const [progress, setProgress] = usePuzzleProgress();

  const stateRef = useRef<{
    chess: Chess;
    ply: number;
    solved: boolean;
    revealed: boolean;
    busy: boolean;
    hintCount: number;
    wrongCount: number;
  } | null>(null);
  if (!stateRef.current) {
    stateRef.current = {
      chess: new Chess(puzzle.fen),
      ply: 0,
      solved: false,
      revealed: false,
      busy: false,
      hintCount: 0,
      wrongCount: 0,
    };
  }

  const setupFrom = puzzle.setupUci.slice(0, 2);
  const setupTo = puzzle.setupUci.slice(2, 4);
  const opponentColor: 'w' | 'b' = puzzle.playerColor === 'w' ? 'b' : 'w';

  const [fen, setFen] = useState(puzzle.fen);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>({ from: setupFrom, to: setupTo });
  const [ply, setPly] = useState(0);
  const [solved, setSolved] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [revealDone, setRevealDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hintOn, setHintOn] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const [shake, setShake] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'bad' | 'info'; text: string } | null>(null);
  const [played, setPlayed] = useState<PlayedMove[]>([
    { san: puzzle.setupSan, color: opponentColor, actor: 'opponent' },
  ]);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
  }, []);

  const record = progress[puzzle.id];
  const wasSolvedBefore = Boolean(record?.solved);
  const tierMeta = PUZZLE_TIERS[puzzle.tier];
  const TierIcon = TIER_ICON[puzzle.tier];

  const checkSquare = useMemo(() => {
    try {
      const c = new Chess(fen);
      if (!c.isCheck()) return null;
      const turn = c.turn();
      for (const row of c.board()) {
        for (const sq of row) {
          if (sq && sq.type === 'k' && sq.color === turn) return sq.square as string;
        }
      }
    } catch {
      /* ignore */
    }
    return null;
  }, [fen]);

  function applyPuzzleMove(uci: string, actor: 'player' | 'opponent'): Move | null {
    const state = stateRef.current!;
    const promotion = uci.length > 4 && PROMO_RE.test(uci[4]) ? (uci[4] as Promo) : undefined;
    let mv: Move;
    try {
      mv = state.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion });
    } catch {
      return null;
    }
    if (!mv) return null;
    state.ply += 1;
    setFen(state.chess.fen());
    setLastMove({ from: mv.from, to: mv.to });
    setPly(state.ply);
    setPlayed((prev) => [...prev, { san: mv.san, color: mv.color, actor }]);
    playSound(soundForMove({ san: mv.san, captured: mv.captured, promotion: mv.promotion }));
    return mv;
  }

  function completeSolved() {
    const state = stateRef.current!;
    state.solved = true;
    setSolved(true);
    setBusy(false);
    setFeedback({ tone: 'ok', text: 'ยอดเยี่ยม! คุณแก้โจทย์ข้อนี้ได้สำเร็จ' });
    playSound(puzzle.endsInMate ? 'win' : 'correct');
    setProgress((prev) => {
      const cur = prev[puzzle.id];
      return {
        ...prev,
        [puzzle.id]: {
          ...cur,
          solved: true,
          solvedAt: cur?.solvedAt ?? Date.now(),
          hints: state.hintCount,
          failed: state.wrongCount,
        },
      };
    });
  }

  function scheduleOpponentReply() {
    const state = stateRef.current!;
    if (state.ply >= puzzle.solution.length) {
      completeSolved();
      return;
    }
    setBusy(true);
    const replyIdx = state.ply;
    const t = window.setTimeout(() => {
      if (state.revealed || state.solved) return;
      applyPuzzleMove(puzzle.solution[replyIdx], 'opponent');
      setBusy(false);
      if (state.ply >= puzzle.solution.length) completeSolved();
    }, 620);
    timersRef.current.push(t);
  }

  function handleMove(raw: { from: string; to: string; promotion?: Promo }) {
    const state = stateRef.current!;
    if (state.solved || state.revealed || state.busy) return;
    const expectedSan = puzzle.solutionSan[state.ply];
    const test = new Chess(state.chess.fen());
    let mv: Move;
    try {
      mv = test.move({ from: raw.from, to: raw.to, promotion: raw.promotion });
    } catch {
      return;
    }
    if (!mv) return;

    if (mv.san !== expectedSan) {
      state.wrongCount += 1;
      setWrongCount(state.wrongCount);
      playSound('wrong');
      setShake(raw.from);
      const t = window.setTimeout(() => setShake(null), 430);
      timersRef.current.push(t);
      setFeedback({
        tone: 'bad',
        text:
          state.wrongCount >= 2
            ? 'ยังไม่ใช่ — ลองใช้ปุ่มคำใบ้ หรือกด "ดูเฉลย" เพื่อศึกษาวิธีแก้ก็ได้'
            : 'ยังไม่ใช่ตาที่ถูกต้อง ลองมองหาแทกติกในตำแหน่งนี้อีกครั้ง',
      });
      return;
    }

    setFeedback(null);
    applyPuzzleMove(puzzle.solution[state.ply], 'player');
    if (state.ply >= puzzle.solution.length) {
      completeSolved();
      return;
    }
    scheduleOpponentReply();
  }

  function useHint() {
    const state = stateRef.current!;
    if (state.solved || state.revealed || state.busy) return;
    if (!state.hintCount) state.hintCount += 1;
    setHintOn(true);
    playSound('click');
    setFeedback({ tone: 'info', text: `คำใบ้: ลองขยับหมากจากช่อง ${puzzle.hintFrom} ไปยังช่อง ${puzzle.hintTo} (ดูลูกศรบนกระดาน)` });
  }

  function revealSolution() {
    const state = stateRef.current!;
    if (state.solved || state.revealed) return;
    state.revealed = true;
    setRevealed(true);
    setHintOn(false);
    setFeedback({ tone: 'info', text: 'กำลังแสดงแนวทางแก้ที่ถูกต้องบนกระดาน...' });

    const step = () => {
      if (state.ply >= puzzle.solution.length) {
        setBusy(false);
        setRevealDone(true);
        setFeedback(null);
        playSound('notify');
        return;
      }
      const actor: 'player' | 'opponent' = state.ply % 2 === 0 ? 'player' : 'opponent';
      setBusy(true);
      applyPuzzleMove(puzzle.solution[state.ply], actor);
      if (state.ply >= puzzle.solution.length) {
        setBusy(false);
        setRevealDone(true);
        setFeedback(null);
        playSound('notify');
        return;
      }
      const t = window.setTimeout(step, actor === 'player' ? 900 : 620);
      timersRef.current.push(t);
    };
    const start = window.setTimeout(step, 450);
    timersRef.current.push(start);
  }

  const showSolution = solved || revealDone;
  const interactive = !solved && !revealed && !busy;

  const arrows = hintOn
    ? [{ from: puzzle.hintFrom, to: puzzle.hintTo, color: GOLD }]
    : showSolution
      ? [{ from: puzzle.hintFrom, to: puzzle.hintTo, color: GREEN }]
      : [];
  const highlights = hintOn
    ? [
        { square: puzzle.hintFrom, kind: 'focus' as const },
        { square: puzzle.hintTo, kind: 'focus' as const },
      ]
    : [];

  const pool = tierFilter === 'all' ? PUZZLES : PUZZLES.filter((p) => p.tier === tierFilter);
  const poolIndex = pool.findIndex((p) => p.id === puzzle.id);
  const prevPuzzle = poolIndex > 0 ? pool[poolIndex - 1] : pool[pool.length - 1];
  const nextPuzzle = poolIndex >= 0 && poolIndex < pool.length - 1 ? pool[poolIndex + 1] : pool[0];

  return (
    <>
      <div className="puzzle-layout">
        <div className="puzzle-board-col">
          <div className="puzzle-board-top">
            <span className="pill pill-gold">
              <Sparkles size={13} /> {puzzle.theme}
            </span>
            <span className="pill">ระดับเรตติ้ง {puzzle.rating}</span>
          </div>
          <div className="board-stage">
            <Board
              fen={fen}
              orientation={puzzle.playerColor === 'w' ? 'white' : 'black'}
              lastMove={lastMove}
              arrows={arrows}
              highlights={highlights}
              checkSquare={checkSquare}
              canMove={interactive}
              onMove={handleMove}
              shakeSquare={shake}
            />
          </div>
          <div className="puzzle-board-controls">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onPrev} title="โจทย์ก่อนหน้า">
              <ChevronLeft size={15} /> ข้อก่อนหน้า
            </button>
            <div className="puzzle-board-controls-mid">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={useHint}
                disabled={!interactive || hintOn}
              >
                <Lightbulb size={15} /> คำใบ้
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={revealSolution} disabled={!interactive}>
                <Eye size={15} /> ดูเฉลย
              </button>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onNext} title="โจทย์ถัดไป">
              ข้อถัดไป <ChevronRight size={15} />
            </button>
          </div>
        </div>

        <aside className="puzzle-panel card">
          <div className="puzzle-panel-head">
            <div>
              <p className="eyebrow">{indexLabel}</p>
              <h2 className="puzzle-title">{puzzle.title}</h2>
            </div>
            <span className={`pill tier-pill tone-${TIER_TONE[puzzle.tier]}`}>
              <TierIcon size={13} /> {tierMeta.label}
            </span>
          </div>

          <div className="puzzle-turn-row">
            <span className={`pill ${puzzle.playerColor === 'w' ? 'pill-gold' : 'pill-blue'}`}>
              ถึงตาคุณ — ฝ่าย{puzzle.playerColor === 'w' ? 'ขาว' : 'ดำ'}
            </span>
            {wasSolvedBefore && !solved && (
              <span className="pill pill-green">
                <BadgeCheck size={13} /> เคยแก้ได้แล้ว
              </span>
            )}
            {!wasSolvedBefore && wrongCount > 0 && !solved && (
              <span className="pill pill-red">พลาดแล้ว {wrongCount} ครั้ง</span>
            )}
          </div>

          <div className="puzzle-moves-row">
            <span className="puzzle-moves-label">คู่ต่อสู้เพิ่งเดิน {puzzle.setupSan}</span>
            <div className="puzzle-move-chips">
              {played.map((m, i) => (
                <span
                  key={i}
                  className={`puzzle-move-chip ${m.actor === 'player' ? 'is-player' : 'is-opponent'}`}
                >
                  {m.san}
                </span>
              ))}
              {busy && !revealed && <span className="puzzle-move-chip is-opponent">…</span>}
            </div>
          </div>

          {feedback && !showSolution && (
            <div className={`lesson-feedback tone-${feedback.tone === 'bad' ? 'bad' : feedback.tone === 'ok' ? 'ok' : 'info'}`}>
              {feedback.tone === 'bad' ? <Target size={18} /> : <Lightbulb size={18} />}
              <p>{feedback.text}</p>
            </div>
          )}

          {solved && (
            <div className="puzzle-success-banner">
              <PartyPopper size={20} />
              <div>
                <strong>แก้โจทย์สำเร็จ!</strong>
                <span>
                  {puzzle.endsInMate ? 'ปิดฉากด้วยการรุกจน' : 'ได้เปรียบอย่างชัดเจน'} — อ่านคำอธิบายด้านล่างเพื่อเก็บเป็นความรู้ติดตัว
                </span>
              </div>
            </div>
          )}
          {revealDone && !solved && (
            <div className="lesson-feedback tone-info">
              <Eye size={18} />
              <p>นี่คือแนวทางแก้ที่ถูกต้อง — ข้อนี้ยังไม่นับว่าแก้ได้ ลองอ่านคำอธิบายแล้วนำไปใช้กับข้อถัดไป</p>
            </div>
          )}

          {showSolution ? (
            <div className="puzzle-explanation">
              <div className="puzzle-solution-line">
                <span>แนวทางแก้</span>
                <div className="puzzle-move-chips">
                  {puzzle.solutionSan.map((san, i) => (
                    <span key={i} className={`puzzle-move-chip ${i % 2 === 0 ? 'is-player' : 'is-opponent'}`}>
                      {san}
                    </span>
                  ))}
                </div>
              </div>
              <div className="puzzle-explain-body">
                {puzzle.explanation.map((p, i) => (
                  <p key={i} className="lesson-para">
                    {p}
                  </p>
                ))}
              </div>
              <div className="lesson-tip">
                <Lightbulb size={17} />
                <p>{puzzle.takeaway}</p>
              </div>
              <div className="puzzle-panel-actions">
                <button type="button" className="btn btn-primary" onClick={onNext}>
                  โจทย์ข้อถัดไป <ChevronRight size={16} />
                </button>
                <button type="button" className="btn btn-secondary" onClick={onRetry}>
                  <RotateCcw size={15} /> ลองใหม่อีกครั้ง
                </button>
              </div>
              <p className="puzzle-source muted small">
                ตำแหน่งหมากจากฐานข้อมูลโจทย์ Lichess (CC0) • หมายเลข {puzzle.id}
              </p>
            </div>
          ) : (
            <div className="puzzle-thinking-tips">
              <h3 className="puzzle-tips-title">วิธีคิดก่อนเดิน</h3>
              <ul className="lesson-bullets">
                <li>สำรวจก่อนว่ามีหมากใดถูกโจมตีหรือไม่มีใครคุ้มบ้าง</li>
                <li>มองหาการรุก (Check), การกิน (Capture) และการคุกคาม (Threat) ทุกตา</li>
                <li>อย่าเพิ่งรีบเดิน — โจทย์ส่วนใหญ่ต้องการให้คิดล่วงหน้าอย่างน้อย 2 ตา</li>
              </ul>
              <div className="puzzle-next-preview">
                <span className="muted small">ข้อถัดไปในคิว:</span>
                <button type="button" className="puzzle-next-link" onClick={() => onSelect(nextPuzzle.id)}>
                  {nextPuzzle.title} <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>

      <PuzzleList currentId={puzzle.id} tierFilter={tierFilter} onSelect={onSelect} />
    </>
  );
}

function PuzzleList({
  currentId,
  tierFilter,
  onSelect,
}: {
  currentId: string;
  tierFilter: TierFilter;
  onSelect: (id: string) => void;
}) {
  const [progress] = usePuzzleProgress();
  const list = tierFilter === 'all' ? PUZZLES : PUZZLES.filter((p) => p.tier === tierFilter);
  return (
    <section className="puzzle-list-card card">
      <div className="puzzle-list-head">
        <div>
          <h3 className="card-title">
            <Target size={17} /> รายการโจทย์ในหมวดนี้
          </h3>
          <p className="card-sub">เลือกโจทย์ที่ต้องการฝึกได้ตามใจชอบ — เครื่องหมายถูกหมายถึงข้อที่คุณแก้ได้แล้ว</p>
        </div>
      </div>
      <div className="puzzle-list-grid">
        {list.map((p) => {
          const done = Boolean(progress[p.id]?.solved);
          const globalNo = PUZZLES.findIndex((x) => x.id === p.id) + 1;
          const ToneIcon = TIER_ICON[p.tier];
          return (
            <button
              key={p.id}
              type="button"
              className={`puzzle-list-item ${p.id === currentId ? 'is-current' : ''} ${done ? 'is-done' : ''}`}
              onClick={() => onSelect(p.id)}
            >
              <span className="puzzle-list-no">{done ? <BadgeCheck size={18} /> : String(globalNo).padStart(2, '0')}</span>
              <span className="puzzle-list-info">
                <strong>{p.title}</strong>
                <small>
                  <ToneIcon size={12} /> {PUZZLE_TIERS[p.tier].label} • เรตติ้ง {p.rating}
                </small>
              </span>
              {p.id === currentId && <span className="pill pill-gold pill-tiny">กำลังทำ</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function PuzzlesPage() {
  const [progress] = usePuzzleProgress();
  const totalSolved = solvedPuzzleCount(progress);
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [currentId, setCurrentId] = useState<string>(() => {
    return PUZZLES.find((p) => !progress[p.id]?.solved)?.id ?? PUZZLES[0].id;
  });
  const [playKey, setPlayKey] = useState(0);

  const puzzle = PUZZLES.find((p) => p.id === currentId) ?? PUZZLES[0];
  const pool = tierFilter === 'all' ? PUZZLES : PUZZLES.filter((p) => p.tier === tierFilter);
  const poolIndex = pool.findIndex((p) => p.id === puzzle.id);

  function selectPuzzle(id: string) {
    setCurrentId(id);
    setPlayKey((k) => k + 1);
    playSound('click');
  }

  function goNext() {
    const idx = poolIndex >= 0 ? poolIndex : 0;
    const next = pool[(idx + 1) % pool.length];
    selectPuzzle(next.id);
  }

  function goPrev() {
    const idx = poolIndex >= 0 ? poolIndex : 0;
    const prev = pool[(idx - 1 + pool.length) % pool.length];
    selectPuzzle(prev.id);
  }

  function changeTier(t: TierFilter) {
    setTierFilter(t);
    if (t === 'all') return;
    if (puzzle.tier !== t) {
      const inTier = PUZZLES.filter((p) => p.tier === t);
      const first = inTier.find((p) => !progress[p.id]?.solved) ?? inTier[0];
      setCurrentId(first.id);
      setPlayKey((k) => k + 1);
    }
  }

  const tierCounts = useMemo(() => {
    const counts: Record<PuzzleTier, { total: number; solved: number }> = {
      easy: { total: 0, solved: 0 },
      medium: { total: 0, solved: 0 },
      hard: { total: 0, solved: 0 },
    };
    for (const p of PUZZLES) {
      counts[p.tier].total += 1;
      if (progress[p.id]?.solved) counts[p.tier].solved += 1;
    }
    return counts;
  }, [progress]);

  const tabs: Array<{ key: TierFilter; label: string; icon: typeof Sprout; total: number; solved: number }> = [
    { key: 'all', label: 'ทั้งหมด', icon: Target, total: PUZZLES.length, solved: totalSolved },
    ...(['easy', 'medium', 'hard'] as PuzzleTier[]).map((t) => ({
      key: t,
      label: PUZZLE_TIERS[t].label,
      icon: TIER_ICON[t],
      total: tierCounts[t].total,
      solved: tierCounts[t].solved,
    })),
  ];

  const nextTier: TierFilter = tierFilter === 'all' ? 'easy' : tierFilter === 'easy' ? 'medium' : tierFilter === 'medium' ? 'hard' : 'all';
  void nextTier;

  return (
    <div className="page puzzles-page">
      <PageHeader
        eyebrow="ฝึกแทกติก"
        title={
          <>
            โจทย์ tactic <em>คัดเกรด</em>
          </>
        }
        subtitle="โจทย์ทั้งหมดคัดเลือกจากฐานข้อมูล Lichess และผ่านการตรวจสอบด้วย Stockfish 19 ว่าทุกตามีคำตอบที่ดีที่สุดเพียงหนึ่งเดียว — ฝึกคิดให้เห็นแทกติกก่อนคู่ต่อสู้"
        actions={
          <div className="puzzle-progress-pill">
            <span className="puzzle-progress-num">
              {totalSolved}
              <small>/{PUZZLES.length}</small>
            </span>
            <div>
              <strong>แก้โจทย์ได้แล้ว</strong>
              <span>ฝึกต่อเนื่องวันละ 2–3 ข้อ สายตาแทกติกจะคมขึ้นเร็วมาก</span>
            </div>
          </div>
        }
      />

      <div className="puzzle-tabs" role="tablist" aria-label="ระดับความยากของโจทย์">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tierFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              className={`puzzle-tab ${active ? 'is-active' : ''}`}
              onClick={() => changeTier(tab.key)}
            >
              <Icon size={16} />
              <span className="puzzle-tab-label">{tab.label}</span>
              <span className="puzzle-tab-count">
                {tab.solved}/{tab.total}
              </span>
            </button>
          );
        })}
      </div>

      <PuzzlePlay
        key={`${puzzle.id}:${playKey}`}
        puzzle={puzzle}
        indexLabel={`โจทย์ข้อที่ ${PUZZLES.findIndex((p) => p.id === puzzle.id) + 1} จาก ${PUZZLES.length}`}
        onNext={goNext}
        onPrev={goPrev}
        onRetry={() => setPlayKey((k) => k + 1)}
        onSelect={selectPuzzle}
        tierFilter={tierFilter}
      />
    </div>
  );
}
