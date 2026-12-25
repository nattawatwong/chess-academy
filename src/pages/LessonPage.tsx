import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Chess, type Move, type Square } from 'chess.js';
import {
  ArrowLeft,
  BadgeCheck,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  HelpCircle,
  Info,
  Lightbulb,
  ListChecks,
  PencilLine,
  Puzzle,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { Board } from '../components/Board';
import { Modal } from '../components/Modal';
import { LESSONS, getLesson, getLessonIndex, nextLesson, prevLesson } from '../data/lessons';
import type { Lesson, MoveStep, QuizStep, ReadStep } from '../data/lesson-types';
import { LessonIcon } from '../lib/icons';
import {
  lessonDoneStepIndices,
  summarizeLessonProgress,
  useLessonProgress,
  type LessonProgress,
} from '../lib/progress';
import { handleLinkClick, navigate, withBase } from '../lib/router';
import { playSound, soundForMove } from '../lib/sounds';

type StepKind = 'read' | 'move' | 'quiz';

const KIND_META: Record<StepKind, { label: string; icon: typeof BookOpen; tone: string }> = {
  read: { label: 'อ่านทำความเข้าใจ', icon: BookOpen, tone: 'green' },
  move: { label: 'ลงมือปฏิบัติ', icon: PencilLine, tone: 'gold' },
  quiz: { label: 'แบบทดสอบ', icon: HelpCircle, tone: 'blue' },
};

const OPTION_LETTERS = ['ก', 'ข', 'ค', 'ง', 'จ'];

/* ------------------------------------------------------------------ */
/*  Read step                                                          */
/* ------------------------------------------------------------------ */
function ReadStepView({ step }: { step: ReadStep }) {
  return (
    <div className="lesson-step-grid">
      <div className="lesson-board-col">
        <Board
          fen={step.fen}
          orientation={step.orientation ?? 'white'}
          arrows={step.arrows}
          highlights={step.highlights}
          canMove={false}
        />
      </div>
      <div className="lesson-text-col">
        {step.body?.map((p, i) => (
          <p key={i} className="lesson-para">
            {p}
          </p>
        ))}
        {step.bullets && (
          <ul className="lesson-bullets">
            {step.bullets.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
        )}
        {step.tip && (
          <div className="lesson-tip">
            <Lightbulb size={17} />
            <p>{step.tip}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Move step                                                          */
/* ------------------------------------------------------------------ */
function MoveStepView({
  step,
  alreadyDone,
  onDone,
}: {
  step: MoveStep;
  alreadyDone: boolean;
  onDone: () => void;
}) {
  const gameRef = useRef<{
    chess: Chess;
    initialFen: string;
    fen: string;
    ply: number;
    lastMove: { from: string; to: string } | null;
    solved: boolean;
  } | null>(null);

  if (!gameRef.current) {
    const chess = new Chess(step.fen);
    let lastMove: { from: string; to: string } | null = null;
    if (alreadyDone) {
      for (const san of step.line) {
        const mv = chess.move(san);
        lastMove = { from: mv.from, to: mv.to };
      }
    }
    gameRef.current = {
      chess,
      initialFen: step.fen,
      fen: chess.fen(),
      ply: alreadyDone ? step.line.length : 0,
      lastMove,
      solved: alreadyDone,
    };
  }

  const [fen, setFen] = useState(gameRef.current.fen);
  const [ply, setPly] = useState(gameRef.current.ply);
  const [lastMove, setLastMove] = useState(gameRef.current.lastMove);
  const [solved, setSolved] = useState(gameRef.current.solved);
  const [busy, setBusy] = useState(false);
  const [hintOn, setHintOn] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'bad' | 'info'; text: string } | null>(
    alreadyDone ? { tone: 'ok', text: step.success } : null,
  );
  const [caption, setCaption] = useState<string | null>(null);
  const [shake, setShake] = useState<string | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const t of timersRef.current) window.clearTimeout(t);
    };
  }, []);

  function markSolved() {
    setSolved(true);
    setMessage({ tone: 'ok', text: step.success });
    playSound('correct');
    onDone();
  }

  function handleMove(raw: { from: Square; to: Square; promotion?: 'q' | 'r' | 'b' | 'n' }) {
    if (solved || busy) return;
    const state = gameRef.current!;
    const chess = state.chess;
    const expected = step.line[state.ply];
    const test = new Chess(chess.fen());
    let mv: Move;
    try {
      mv = test.move({ from: raw.from, to: raw.to, promotion: raw.promotion });
    } catch {
      return;
    }
    if (!mv) return;

    if (mv.san !== expected) {
      playSound('wrong');
      setMessage({
        tone: 'bad',
        text: step.fail ?? 'ยังไม่ใช่ตาที่ถูกต้อง — ลองสังเกตตำแหน่งอีกครั้ง แล้วเลือกเดินใหม่',
      });
      setShake(raw.from);
      const t = window.setTimeout(() => setShake(null), 430);
      timersRef.current.push(t);
      return;
    }

    // Play the learner's correct move on the real game.
    chess.move(expected);
    state.ply += 1;
    state.fen = chess.fen();
    state.lastMove = { from: mv.from, to: mv.to };
    setFen(state.fen);
    setLastMove(state.lastMove);
    setPly(state.ply);
    setMessage(null);
    setCaption(null);
    playSound(soundForMove({ san: mv.san, captured: mv.captured, promotion: mv.promotion }));

    if (state.ply >= step.line.length) {
      state.solved = true;
      markSolved();
      return;
    }

    // Scripted opponent reply.
    setBusy(true);
    const replyIdx = state.ply;
    const t = window.setTimeout(() => {
      const reply = chess.move(step.line[replyIdx]);
      state.ply += 1;
      state.fen = chess.fen();
      state.lastMove = { from: reply.from, to: reply.to };
      setFen(state.fen);
      setLastMove(state.lastMove);
      setPly(state.ply);
      setCaption(step.captions?.[replyIdx] ?? null);
      playSound(soundForMove({ san: reply.san, captured: reply.captured, promotion: reply.promotion }));
      setBusy(false);
      if (state.ply >= step.line.length) {
        state.solved = true;
        markSolved();
      }
    }, 650);
    timersRef.current.push(t);
  }

  function resetTask() {
    for (const t of timersRef.current) window.clearTimeout(t);
    timersRef.current = [];
    const state = gameRef.current!;
    state.chess = new Chess(state.initialFen);
    state.fen = state.initialFen;
    state.ply = 0;
    state.lastMove = null;
    state.solved = false;
    setFen(state.fen);
    setPly(0);
    setLastMove(null);
    setSolved(false);
    setBusy(false);
    setHintOn(false);
    setMessage(null);
    setCaption(null);
    setShake(null);
  }

  const showArrows = hintOn || solved ? step.arrows : undefined;
  const interactive = !solved && !busy && !alreadyDone;

  return (
    <div className="lesson-step-grid">
      <div className="lesson-board-col">
        <Board
          fen={fen}
          orientation={step.orientation ?? 'white'}
          lastMove={lastMove}
          arrows={showArrows}
          highlights={step.highlights}
          canMove={interactive}
          onMove={handleMove}
          shakeSquare={shake}
          interactiveHint={solved ? 'สำเร็จแล้ว!' : busy ? 'ฝ่ายตรงข้ามกำลังตอบโต้...' : hintOn ? step.hint : null}
        />
        <div className="lesson-board-under">
          {step.orientation === 'black' && <span className="pill">คุณเล่นฝ่ายดำ (กระดานกลับด้าน)</span>}
          {!solved && !alreadyDone && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetTask} disabled={busy || ply === 0}>
              <RotateCcw size={14} /> เริ่มข้อนี้ใหม่
            </button>
          )}
        </div>
      </div>

      <div className="lesson-text-col">
        {step.body?.map((p, i) => (
          <p key={i} className="lesson-para">
            {p}
          </p>
        ))}
        {step.bullets && (
          <ul className="lesson-bullets">
            {step.bullets.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
        )}

        {!solved && !busy && (
          <div className="lesson-hint-row">
            {!hintOn ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setHintOn(true)}>
                <Lightbulb size={15} /> ขอคำใบ้
              </button>
            ) : (
              <div className="lesson-hint">
                <Lightbulb size={17} />
                <p>{step.hint}</p>
              </div>
            )}
          </div>
        )}

        {caption && !solved && (
          <div className="lesson-caption">
            <Sparkles size={16} />
            <p>{caption}</p>
          </div>
        )}

        {message && message.tone === 'bad' && (
          <div className="lesson-feedback tone-bad">
            <XCircle size={18} />
            <p>{message.text}</p>
          </div>
        )}
        {message && message.tone === 'ok' && (
          <div className="lesson-feedback tone-ok">
            <CheckCircle2 size={18} />
            <p>{message.text}</p>
          </div>
        )}

        {solved && step.tip && (
          <div className="lesson-tip">
            <Lightbulb size={17} />
            <p>{step.tip}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Quiz step                                                          */
/* ------------------------------------------------------------------ */
function QuizStepView({
  step,
  alreadyDone,
  onDone,
}: {
  step: QuizStep;
  alreadyDone: boolean;
  onDone: () => void;
}) {
  const [selected, setSelected] = useState<number | null>(alreadyDone ? step.answer : null);
  const [wrongPicks, setWrongPicks] = useState<number[]>([]);
  const solved = selected === step.answer;

  function pick(i: number) {
    if (solved) return;
    setSelected(i);
    if (i === step.answer) {
      playSound('correct');
      onDone();
    } else {
      setWrongPicks((prev) => (prev.includes(i) ? prev : [...prev, i]));
      playSound('wrong');
    }
  }

  return (
    <div className="lesson-step-grid">
      <div className="lesson-board-col">
        <Board
          fen={step.fen}
          orientation={step.orientation ?? 'white'}
          arrows={step.arrows}
          highlights={step.highlights}
          canMove={false}
        />
      </div>
      <div className="lesson-text-col">
        <p className="quiz-question">{step.question}</p>
        <div className="quiz-options" role="group" aria-label="ตัวเลือกคำตอบ">
          {step.options.map((opt, i) => {
            const isWrongPick = wrongPicks.includes(i) && selected !== i;
            const isPickedWrong = selected === i && !solved;
            const isCorrect = solved && i === step.answer;
            return (
              <button
                key={i}
                type="button"
                className={[
                  'quiz-option',
                  isCorrect ? 'is-correct' : '',
                  isPickedWrong || (isWrongPick && selected === i) ? 'is-wrong' : '',
                  selected === i ? 'is-selected' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => pick(i)}
                disabled={solved}
              >
                <span className="quiz-option-letter">{OPTION_LETTERS[i] ?? i + 1}</span>
                <span className="quiz-option-text">{opt}</span>
                {isCorrect && <CheckCircle2 size={18} />}
                {isPickedWrong && <XCircle size={18} />}
              </button>
            );
          })}
        </div>
        {selected !== null && !solved && (
          <div className="lesson-feedback tone-bad">
            <XCircle size={18} />
            <p>ยังไม่ถูกต้อง — ลองอ่านโจทย์และตัวเลือกอื่นใหม่อีกครั้ง</p>
          </div>
        )}
        {solved && (
          <div className="lesson-feedback tone-ok">
            <CheckCircle2 size={18} />
            <p>{step.explain}</p>
          </div>
        )}
        {step.tip && solved && (
          <div className="lesson-tip">
            <Lightbulb size={17} />
            <p>{step.tip}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Lesson page                                                        */
/* ------------------------------------------------------------------ */
export function LessonPage({ id }: { id: string }) {
  const lesson = getLesson(id);
  const [progressMap, updateProgress] = useLessonProgress();

  if (!lesson) {
    return (
      <div className="page">
        <div className="card empty-state">
          <h2>ไม่พบบทเรียนนี้</h2>
          <p>บทเรียนที่คุณกำลังหาอาจถูกย้ายหรือไม่มีอยู่จริง</p>
          <a href={withBase('/learn')} className="btn btn-primary" onClick={(e) => handleLinkClick(e, '/learn')}>
            <ArrowLeft size={16} /> กลับหน้าหลักสูตร
          </a>
        </div>
      </div>
    );
  }

  return <LessonWorkspace key={lesson.id} lesson={lesson} progressMap={progressMap} updateProgress={updateProgress} />;
}

function LessonWorkspace({
  lesson,
  progressMap,
  updateProgress,
}: {
  lesson: Lesson;
  progressMap: Record<string, LessonProgress>;
  updateProgress: (updater: (prev: Record<string, LessonProgress>) => Record<string, LessonProgress>) => void;
}) {
  const saved = progressMap[lesson.id];
  const completedBefore = Boolean(saved?.completed);
  const steps = lesson.steps;
  const lessonsIndex = getLessonIndex(lesson.id);
  const next = nextLesson(lesson.id);
  const prev = prevLesson(lesson.id);
  const overall = summarizeLessonProgress(progressMap);

  const initialStep = saved && !saved.completed ? Math.min(Math.max(0, saved.step), steps.length - 1) : 0;
  const [stepIdx, setStepIdx] = useState(initialStep);
  const [doneSteps, setDoneSteps] = useState<number[]>(() => lessonDoneStepIndices(lesson, saved));
  const [taskDone, setTaskDone] = useState(false);
  const [showComplete, setShowComplete] = useState(false);
  const [stepNotice, setStepNotice] = useState<string | null>(null);

  const step = steps[stepIdx];
  const alreadyDone = completedBefore || doneSteps.includes(stepIdx);
  const isLast = stepIdx === steps.length - 1;
  const canAdvance = step.kind === 'read' || alreadyDone || taskDone;
  const kindMeta = KIND_META[step.kind];
  const KindIcon = kindMeta.icon;
  const doneCount = completedBefore ? steps.length : doneSteps.length;
  const progressPct = completedBefore ? 100 : Math.min(99, Math.round((doneCount / steps.length) * 100));
  const doneAfterCurrent = doneCount + (doneSteps.includes(stepIdx) ? 0 : 1);
  const remainingSteps = steps.length - doneAfterCurrent;

  function persist(nextStep: number, nextDone: number[], markCompleted = false) {
    updateProgress((prevMap) => {
      const cur = prevMap[lesson.id];
      const isCompleted = markCompleted || Boolean(cur?.completed);
      const now = Date.now();
      const sortedDone = isCompleted
        ? steps.map((_, i) => i)
        : Array.from(new Set(nextDone)).sort((a, b) => a - b);
      return {
        ...prevMap,
        [lesson.id]: {
          step: isCompleted ? steps.length : Math.max(0, Math.min(steps.length - 1, nextStep)),
          completed: isCompleted,
          completedAt: isCompleted ? cur?.completedAt ?? now : cur?.completedAt,
          completedSteps: sortedDone,
          updatedAt: now,
        },
      };
    });
  }

  function markStepDone(index: number) {
    if (doneSteps.includes(index)) return;
    const nextDone = [...doneSteps, index].sort((a, b) => a - b);
    setDoneSteps(nextDone);
    if (!completedBefore) persist(stepIdx, nextDone);
  }

  function handleTaskDone() {
    setTaskDone(true);
    markStepDone(stepIdx);
  }

  function goToStep(target: number) {
    const clamped = Math.max(0, Math.min(steps.length - 1, target));
    if (clamped === stepIdx) return;
    playSound('click');
    setStepIdx(clamped);
    setTaskDone(false);
    setStepNotice(null);
    if (!completedBefore) persist(clamped, doneSteps);
  }

  function finishLesson() {
    const finalDone = doneSteps.includes(stepIdx) ? doneSteps : [...doneSteps, stepIdx].sort((a, b) => a - b);
    if (!completedBefore && finalDone.length < steps.length) {
      const missing = steps.findIndex((_, i) => !finalDone.includes(i));
      setDoneSteps(finalDone);
      setStepIdx(missing);
      setTaskDone(false);
      setStepNotice(
        `เยี่ยมมาก! ยังเหลืออีก ${steps.length - finalDone.length} ขั้นตอนที่ยังไม่ได้ทำ — ระบบพามาที่ขั้นที่ ${missing + 1} ให้แล้ว`,
      );
      persist(missing, finalDone);
      playSound('click');
      return;
    }
    playSound('win');
    const all = steps.map((_, i) => i);
    setDoneSteps(all);
    setStepNotice(null);
    persist(steps.length, all, true);
    setShowComplete(true);
  }

  function advance() {
    if (!canAdvance) return;
    if (isLast) {
      finishLesson();
      return;
    }
    const nextIdx = stepIdx + 1;
    const nextDone = doneSteps.includes(stepIdx) ? doneSteps : [...doneSteps, stepIdx].sort((a, b) => a - b);
    playSound('click');
    setDoneSteps(nextDone);
    setStepIdx(nextIdx);
    setTaskDone(false);
    setStepNotice(null);
    if (!completedBefore) persist(nextIdx, nextDone);
  }

  let stepView: ReactNode;
  if (step.kind === 'read') {
    stepView = <ReadStepView step={step} />;
  } else if (step.kind === 'move') {
    stepView = <MoveStepView key={stepIdx} step={step} alreadyDone={alreadyDone} onDone={handleTaskDone} />;
  } else {
    stepView = <QuizStepView key={stepIdx} step={step} alreadyDone={alreadyDone} onDone={handleTaskDone} />;
  }

  return (
    <div className="page lesson-page">
      <div className="lesson-topbar">
        <a href={withBase('/learn')} className="btn btn-ghost btn-sm" onClick={(e) => handleLinkClick(e, '/learn')}>
          <ArrowLeft size={15} /> กลับหน้าหลักสูตร
        </a>
        <span className="lesson-topbar-meta">
          บทที่ {lessonsIndex + 1} จาก {LESSONS.length} • {lesson.module}
        </span>
      </div>

      <header className="lesson-header">
        <span className="lesson-header-icon">
          <LessonIcon name={lesson.icon} size={26} />
        </span>
        <div className="lesson-header-copy">
          <h1 className="lesson-title">{lesson.title}</h1>
          <p className="lesson-subtitle">{lesson.subtitle}</p>
          <div className="lesson-header-meta">
            <span className="pill">
              <Clock size={13} /> {lesson.minutes} นาที
            </span>
            <span className="pill">
              <ListChecks size={13} /> {steps.length} ขั้นตอน
            </span>
            <span className="pill pill-gold">{lesson.level}</span>
            {completedBefore && (
              <span className="pill pill-green">
                <BadgeCheck size={13} /> เรียนจบแล้ว
              </span>
            )}
          </div>
        </div>
        <div className="lesson-header-progress">
          <div className="lesson-header-progress-top">
            <span>
              ทำแล้ว {doneCount} จาก {steps.length} ขั้นตอน
            </span>
            <strong>{progressPct}%</strong>
          </div>
          <div className="progress">
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </header>

      {stepIdx === 0 && !alreadyDone && lesson.intro && (
        <div className="lesson-intro-banner">
          <Sparkles size={18} />
          <p>{lesson.intro}</p>
        </div>
      )}

      <div className="lesson-layout">
        <aside className="lesson-side card card-tight">
          <p className="card-title lesson-side-title">
            <ListChecks size={16} /> ขั้นตอนในบทนี้
          </p>
          <div className="lesson-side-progress">
            <div className="lesson-side-progress-top">
              <span>
                ทำแล้ว {doneCount} จาก {steps.length} ขั้นตอน
              </span>
              <strong>{progressPct}%</strong>
            </div>
            <div className="lesson-step-segments" aria-hidden="true">
              {steps.map((_, i) => (
                <span
                  key={i}
                  className={`lesson-step-seg ${completedBefore || doneSteps.includes(i) ? 'is-done' : ''} ${
                    i === stepIdx ? 'is-current' : ''
                  }`}
                />
              ))}
            </div>
          </div>
          <ol className="lesson-step-list">
            {steps.map((s, i) => {
              const meta = KIND_META[s.kind];
              const Icon = meta.icon;
              const isCurrent = i === stepIdx;
              const isDone = completedBefore || doneSteps.includes(i);
              return (
                <li key={i}>
                  <button
                    type="button"
                    className={`lesson-step-btn ${isCurrent ? 'is-current' : ''} ${isDone ? 'is-done' : ''}`}
                    aria-current={isCurrent ? 'step' : undefined}
                    onClick={() => goToStep(i)}
                  >
                    <span className={`lesson-step-state tone-${meta.tone}`}>
                      {isDone ? <CheckCircle2 size={17} /> : isCurrent ? <Icon size={16} /> : <Circle size={15} />}
                    </span>
                    <span className="lesson-step-label">
                      <small>
                        ขั้นที่ {i + 1} • {meta.label}
                      </small>
                      <strong>{s.title}</strong>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="lesson-side-foot">
            {prev ? (
              <a
                href={withBase(`/learn/${prev.id}`)}
                className="lesson-side-link"
                onClick={(e) => handleLinkClick(e, `/learn/${prev.id}`)}
              >
                <ChevronLeft size={14} /> บทก่อนหน้า
              </a>
            ) : (
              <span />
            )}
            {next && (
              <a
                href={withBase(`/learn/${next.id}`)}
                className="lesson-side-link"
                onClick={(e) => handleLinkClick(e, `/learn/${next.id}`)}
              >
                {completedBefore ? 'บทถัดไป' : 'ข้ามไปบทถัดไป'} <ChevronRight size={14} />
              </a>
            )}
          </div>
        </aside>

        <section className="lesson-stage card">
          <div className="step-head">
            <div className="step-head-main">
              <span className={`step-kind-pill tone-${kindMeta.tone}`}>
                <KindIcon size={14} /> {kindMeta.label}
              </span>
              <span className="step-counter">
                ขั้นตอนที่ {stepIdx + 1} จาก {steps.length}
              </span>
            </div>
            <h2 className="step-title">{step.title}</h2>
          </div>

          {stepNotice && (
            <div className="lesson-step-notice" role="status">
              <Info size={17} />
              <p>{stepNotice}</p>
            </div>
          )}

          {stepView}

          <div className="lesson-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => goToStep(stepIdx - 1)}
              disabled={stepIdx === 0}
            >
              <ChevronLeft size={16} /> ย้อนกลับ
            </button>
            <div className="lesson-footer-mid">
              {!canAdvance && <span className="muted small">ทำขั้นตอนนี้ให้สำเร็จก่อนจึงจะไปต่อได้</span>}
              {canAdvance && isLast && !completedBefore && remainingSteps === 0 && (
                <span className="muted small">คุณทำครบทุกขั้นตอนแล้ว — กดเพื่อจบบทเรียน</span>
              )}
              {canAdvance && isLast && !completedBefore && remainingSteps > 0 && (
                <span className="muted small">
                  ยังเหลืออีก {remainingSteps} ขั้นตอน — กดจบบทเรียนแล้วระบบจะพาไปขั้นที่ยังไม่ได้ทำ
                </span>
              )}
            </div>
            <button type="button" className="btn btn-primary" onClick={advance} disabled={!canAdvance}>
              {isLast ? (
                <>
                  <Trophy size={16} /> จบบทเรียน
                </>
              ) : (
                <>
                  {step.kind === 'read' ? 'เข้าใจแล้ว ถัดไป' : 'ถัดไป'} <ChevronRight size={16} />
                </>
              )}
            </button>
          </div>
        </section>
      </div>

      <Modal open={showComplete} onClose={() => setShowComplete(false)} size="md" title="เรียนจบบทเรียน!">
        <div className="lesson-complete">
          <span className="lesson-complete-icon">
            <Trophy size={34} />
          </span>
          <h3 className="lesson-complete-title">{lesson.title}</h3>
          <p className="lesson-complete-text">
            เยี่ยมมาก! คุณผ่านครบทั้ง {steps.length} ขั้นตอนของบทนี้แล้ว ความรู้เหล่านี้จะติดตัวไปทุกเกมที่คุณเล่น
          </p>
          <div className="lesson-complete-summary">
            <div className="lesson-complete-summary-top">
              <span>ความคืบหน้ารวมของหลักสูตร</span>
              <strong>{overall.percent}%</strong>
            </div>
            <div className="progress">
              <div className="progress-fill" style={{ width: `${overall.percent}%` }} />
            </div>
            <p>
              เรียนจบแล้ว {overall.completedLessons}/{overall.totalLessons} บท • ทำแล้ว {overall.completedSteps}/
              {overall.totalSteps} ขั้นตอน
            </p>
          </div>
          <div className="lesson-complete-actions">
            {next ? (
              <a
                href={withBase(`/learn/${next.id}`)}
                className="btn btn-primary"
                onClick={(e) => {
                  handleLinkClick(e, `/learn/${next.id}`);
                  setShowComplete(false);
                }}
              >
                ไปบทถัดไป: {next.title} <ChevronRight size={16} />
              </a>
            ) : (
              <a
                href={withBase('/puzzles')}
                className="btn btn-primary"
                onClick={(e) => {
                  handleLinkClick(e, '/puzzles');
                  setShowComplete(false);
                }}
              >
                <Puzzle size={16} /> ไปฝึกโจทย์ tactic
              </a>
            )}
            <div className="lesson-complete-row">
              <a
                href={withBase('/learn')}
                className="btn btn-secondary"
                onClick={(e) => {
                  handleLinkClick(e, '/learn');
                  setShowComplete(false);
                }}
              >
                <ArrowLeft size={15} /> กลับหน้าหลักสูตร
              </a>
              <button type="button" className="btn btn-ghost" onClick={() => setShowComplete(false)}>
                ทบทวนบทนี้ต่อ
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
