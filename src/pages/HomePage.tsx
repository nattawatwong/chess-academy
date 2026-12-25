import { useEffect, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowRight,
  BadgeCheck,
  Bot,
  ChevronRight,
  Clock,
  Cpu,
  GraduationCap,
  LineChart,
  Play,
  Puzzle,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { Board } from '../components/Board';
import { useEngine } from '../context/EngineContext';
import { LESSONS, MODULES, TOTAL_LESSON_STEPS, lessonsByModule } from '../data/lessons';
import { PUZZLES } from '../data/puzzles';
import { LessonIcon } from '../lib/icons';
import { AI_LEVELS } from '../lib/levels';
import {
  getLessonProgressInfo,
  pickResumeTarget,
  solvedPuzzleCount,
  summarizeLessonProgress,
  useLessonProgress,
  usePlayStats,
  usePuzzleProgress,
} from '../lib/progress';
import { handleLinkClick, withBase } from '../lib/router';

const OPERA_MOVES = [
  'e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4', 'dxe5', 'Bxf3', 'Qxf3', 'dxe5',
  'Bc4', 'Nf6', 'Qb3', 'Qe7', 'Nc3', 'c6', 'Bg5', 'b5', 'Nxb5', 'cxb5',
  'Bxb5+', 'Nbd7', 'O-O-O', 'Rd8', 'Rxd7', 'Rxd7', 'Rd1', 'Qe6', 'Bxd7+', 'Nxd7',
  'Qb8+', 'Nxb8', 'Rd8#',
];

interface OperaFrame {
  fen: string;
  from: string | null;
  to: string | null;
  san: string;
  moveNo: number;
}

const OPERA_FRAMES: OperaFrame[] = (() => {
  const chess = new Chess();
  const frames: OperaFrame[] = [{ fen: chess.fen(), from: null, to: null, san: '', moveNo: 0 }];
  OPERA_MOVES.forEach((san, i) => {
    const mv = chess.move(san);
    frames.push({ fen: chess.fen(), from: mv.from, to: mv.to, san: mv.san, moveNo: Math.floor(i / 2) + 1 });
  });
  return frames;
})();

function OperaShowcase() {
  const [frameIdx, setFrameIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const frame = OPERA_FRAMES[frameIdx];
  const atEnd = frameIdx >= OPERA_FRAMES.length - 1;

  useEffect(() => {
    if (paused) return;
    const delay = atEnd ? 3400 : 950;
    const t = window.setTimeout(() => {
      setFrameIdx(atEnd ? 0 : (i) => i + 1);
    }, delay);
    return () => window.clearTimeout(t);
  }, [frameIdx, atEnd, paused]);

  const isWhiteMove = frameIdx % 2 === 1;
  const moveLabel = frameIdx === 0 ? 'เริ่มเกม' : `${isWhiteMove ? frame.moveNo + '.' : `${frame.moveNo}...`} ${frame.san}`;

  return (
    <div
      className="hero-board-card"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="hero-board-head">
        <div>
          <p className="hero-board-eyebrow">เกมระดับตำนาน • ปารีส 1858</p>
          <p className="hero-board-title">Morphy vs Duke &amp; Count</p>
        </div>
        <span className="pill pill-gold">
          <Sparkles size={13} /> Opera Game
        </span>
      </div>
      <Board
        fen={frame.fen}
        orientation="white"
        lastMove={frame.from && frame.to ? { from: frame.from, to: frame.to } : null}
        canMove={false}
        hideCoords
        className="hero-mini-board"
      />
      <div className="hero-board-foot">
        <span className={`hero-move-chip ${atEnd ? 'is-mate' : ''}`}>{moveLabel}</span>
        <span className="hero-board-note">
          {atEnd ? 'รุกจนในตาเดินที่ 17 — เกมที่แสดงให้เห็นพลังของการพัฒนาและเสียสละ' : `ตาเดินที่ ${frameIdx} จาก ${OPERA_MOVES.length}`}
        </span>
      </div>
      <div className="hero-timeline" aria-hidden="true">
        {OPERA_FRAMES.map((_, i) => (
          <button
            key={i}
            type="button"
            tabIndex={-1}
            className={`hero-timeline-dot ${i === frameIdx ? 'active' : ''} ${i < frameIdx ? 'done' : ''}`}
            onClick={() => setFrameIdx(i)}
            aria-label={`ไปยังตาเดินที่ ${i}`}
          />
        ))}
      </div>
    </div>
  );
}

const FEATURES = [
  {
    icon: GraduationCap,
    title: 'เรียนทีละขั้น เข้าใจจริง',
    desc: '11 บทเรียน 73 ขั้นตอน ตั้งแต่กติกาพื้นฐานจนถึงแผนในเกมกลาง — อ่านแล้วลองเดินบนกระดานทันที พร้อมแบบทดสอบท้ายบท',
    to: '/learn',
    linkLabel: 'ดูหลักสูตร',
    tone: 'green',
  },
  {
    icon: Puzzle,
    title: 'โจทย์ tactic คัดเกรด',
    desc: '30 โจทย์จากฐานข้อมูล Lichess แบ่ง 3 ระดับความยาก ครอบคลุม fork, pin, skewer, รุกจน และการเสียสละ',
    to: '/puzzles',
    linkLabel: 'เริ่มฝึกโจทย์',
    tone: 'gold',
  },
  {
    icon: Bot,
    title: 'เล่นกับ Stockfish 19',
    desc: '8 ระดับความแข็งแกร่ง ตั้งแต่ระดับมือใหม่ ~500 ไปจนถึงเอนจินเต็มพลัง พร้อมโหมดโค้ชที่วิเคราะห์ทุกตาที่คุณเดิน',
    to: '/play',
    linkLabel: 'ท้าดวล AI',
    tone: 'blue',
  },
  {
    icon: LineChart,
    title: 'วิเคราะห์เกมอย่างลึกซึ้ง',
    desc: 'วาง PGN หรือ FEN เพื่อดูแนวเดินที่ดีที่สุด 3 แนวทาง พร้อมรีวิวทั้งเกม บอกจุดพลาดและค่าความแม่นยำของคุณ',
    to: '/analysis',
    linkLabel: 'เปิดหน้าวิเคราะห์',
    tone: 'orange',
  },
] as const;

export function HomePage() {
  const { status } = useEngine();
  const [lessonProgress] = useLessonProgress();
  const [puzzleProgress] = usePuzzleProgress();
  const [playStats] = usePlayStats();

  const overview = summarizeLessonProgress(lessonProgress);
  const donePuzzles = solvedPuzzleCount(puzzleProgress);
  const resume = pickResumeTarget(lessonProgress);
  const nextUp = resume.lesson;

  const heroCta = resume.continuing
    ? `เรียนต่อ: ${nextUp.title}`
    : overview.completedLessons === overview.totalLessons
      ? 'ทบทวนบทแรก'
      : overview.completedLessons > 0
        ? `เรียนบทถัดไป: ${nextUp.title}`
        : 'เริ่มเรียนบทแรก';
  const heroTo = `/learn/${nextUp.id}`;

  const backendReady = status.state === 'ready';
  const totalSteps = TOTAL_LESSON_STEPS;

  return (
    <div className="page home-page">
      {/* ============ HERO ============ */}
      <section className="hero">
        <div className="hero-copy">
          <div className="hero-badges">
            <span className="pill pill-gold">
              <Sparkles size={13} /> ขับเคลื่อนด้วย Stockfish 19
            </span>
            <span className="pill pill-green">
              <BadgeCheck size={13} /> เนื้อหาภาษาไทย 100%
            </span>
          </div>
          <h1 className="hero-title">
            เรียนหมากรุกจากศูนย์
            <br />
            <em>จนเล่นเป็นได้จริง</em>
          </h1>
          <p className="hero-lead">
            ห้องเรียนหมากรุกสากลครบวงจร — เรียนกติกาและกลยุทธ์ทีละขั้น ฝึกโจทย์แทกติก เล่นกับ AI
            ที่แข็งแกร่งที่สุดในโลก และวิเคราะห์ทุกเกมของคุณอย่างละเอียด
          </p>
          <div className="hero-actions">
            <a href={withBase(heroTo)} className="btn btn-primary btn-lg" onClick={(e) => handleLinkClick(e, heroTo)}>
              <Play size={18} /> {heroCta}
            </a>
            <a href={withBase('/play')} className="btn btn-secondary btn-lg" onClick={(e) => handleLinkClick(e, '/play')}>
              <Bot size={18} /> เล่นกับ AI
            </a>
            <a href={withBase('/puzzles')} className="btn btn-ghost btn-lg" onClick={(e) => handleLinkClick(e, '/puzzles')}>
              <Puzzle size={18} /> ฝึกโจทย์ tactic
            </a>
          </div>
          <div className="hero-stats">
            <div className="hero-stat">
              <strong>{LESSONS.length}</strong>
              <span>บทเรียน</span>
            </div>
            <div className="hero-stat">
              <strong>{totalSteps}</strong>
              <span>ขั้นตอนโต้ตอบ</span>
            </div>
            <div className="hero-stat">
              <strong>{PUZZLES.length}</strong>
              <span>โจทย์แทกติก</span>
            </div>
            <div className="hero-stat">
              <strong>{AI_LEVELS.length}</strong>
              <span>ระดับ AI</span>
            </div>
          </div>
          {(overview.started || donePuzzles > 0 || playStats.games > 0) && (
            <p className="hero-progress-note">
              ความคืบหน้าของคุณ: เรียนจบแล้ว {overview.completedLessons}/{overview.totalLessons} บท • ทำแล้ว{' '}
              {overview.completedSteps}/{overview.totalSteps} ขั้นตอน • แก้โจทย์แล้ว {donePuzzles}/{PUZZLES.length} ข้อ
              {resume.continuing ? ` • บทที่ค้างไว้: ${resume.lesson.title} (ขั้นที่ ${resume.info.currentStep + 1})` : ''}
              {playStats.games > 0 ? ` • เล่นกับ AI แล้ว ${playStats.games} เกม` : ''}
            </p>
          )}
        </div>
        <div className="hero-visual">
          <div className="hero-glow" aria-hidden="true" />
          <OperaShowcase />
        </div>
      </section>

      {/* ============ FEATURES ============ */}
      <section className="home-section">
        <div className="section-head">
          <p className="eyebrow">ทำไมต้อง Chess Academy</p>
          <h2 className="section-title">ครบทุกอย่างที่ต้องใช้ในการเก่งหมากรุก</h2>
          <p className="section-lead">เรียน → ฝึก → เล่น → วิเคราะห์ ครบในที่เดียว ด้วยเอนจินที่ดีที่สุดเท่าที่มีให้ใช้ฟรี</p>
        </div>
        <div className="feature-grid">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <a
                key={f.to}
                href={withBase(f.to)}
                className={`feature-card tone-${f.tone}`}
                onClick={(e) => handleLinkClick(e, f.to)}
              >
                <span className="feature-icon">
                  <Icon size={22} />
                </span>
                <h3 className="feature-title">{f.title}</h3>
                <p className="feature-desc">{f.desc}</p>
                <span className="feature-link">
                  {f.linkLabel} <ArrowRight size={15} />
                </span>
              </a>
            );
          })}
        </div>
      </section>

      {/* ============ CURRICULUM ============ */}
      <section className="home-section">
        <div className="section-head section-head-row">
          <div>
            <p className="eyebrow">หลักสูตร</p>
            <h2 className="section-title">เส้นทางการเรียนรู้ 3 ช่วง</h2>
            <p className="section-lead">เริ่มจากศูนย์ ค่อย ๆ ต่อยอดจากกติกา สู่แทกติก และการเล่นจริงอย่างมีแผน</p>
          </div>
          <a href={withBase('/learn')} className="btn btn-secondary btn-sm" onClick={(e) => handleLinkClick(e, '/learn')}>
            ดูหลักสูตรทั้งหมด <ChevronRight size={15} />
          </a>
        </div>
        <div className="module-preview-grid">
          {MODULES.map((mod, mi) => {
            const lessons = lessonsByModule(mod.name);
            return (
              <div key={mod.name} className="module-preview-card">
                <div className="module-preview-head">
                  <span className="module-icon" style={{ color: mod.accent }}>
                    <LessonIcon name={mod.icon} size={20} />
                  </span>
                  <div>
                    <p className="module-step-label">ช่วงที่ {mi + 1}</p>
                    <h3 className="module-preview-name">{mod.name}</h3>
                  </div>
                </div>
                <p className="module-preview-desc">{mod.description}</p>
                <ul className="module-preview-list">
                  {lessons.map((lesson) => {
                    const info = getLessonProgressInfo(lesson, lessonProgress[lesson.id]);
                    const globalIdx = LESSONS.findIndex((l) => l.id === lesson.id);
                    return (
                      <li key={lesson.id}>
                        <a
                          href={withBase(`/learn/${lesson.id}`)}
                          className={`module-lesson-row ${
                            info.status === 'completed' ? 'is-done' : info.status === 'in-progress' ? 'is-started' : ''
                          }`}
                          onClick={(e) => handleLinkClick(e, `/learn/${lesson.id}`)}
                        >
                          <span className="module-lesson-num">
                            {info.status === 'completed' ? <BadgeCheck size={17} /> : globalIdx + 1}
                          </span>
                          <span className="module-lesson-info">
                            <strong>{lesson.title}</strong>
                            <small>
                              <Clock size={12} /> {lesson.minutes} นาที • {lesson.steps.length} ขั้นตอน
                              {info.status === 'in-progress'
                                ? ` • ทำแล้ว ${info.doneCount}/${info.totalSteps} (${info.percent}%)`
                                : ''}
                            </small>
                          </span>
                          {info.status === 'in-progress' ? (
                            <span className="pill pill-gold pill-tiny">ขั้นที่ {info.currentStep + 1}/{info.totalSteps}</span>
                          ) : (
                            <ChevronRight size={16} className="module-lesson-chev" />
                          )}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* ============ ENGINE SHOWCASE ============ */}
      <section className="home-section engine-showcase">
        <div className="engine-showcase-copy">
          <p className="eyebrow">เอนจินเบื้องหลัง</p>
          <h2 className="section-title">
            ขับเคลื่อนด้วย <em className="gold">Stockfish 19</em>
            <br />
            เอนจินหมากรุกที่แข็งแกร่งที่สุดในโลก
          </h2>
          <p className="section-lead">
            Stockfish 19 คือเอนจินหมากรุกโอเพนซอร์สที่ครองอันดับ 1 ของโลก เว็บไซต์นี้รัน Stockfish 19 ตัวจริงบนเซิร์ฟเวอร์
            เพื่อความเร็วสูงสุด และมีเวอร์ชัน WASM สำรองไว้ทำงานในเบราว์เซอร์ของคุณโดยตรงหากเซิร์ฟเวอร์ไม่พร้อม
          </p>
          <ul className="engine-points">
            <li>
              <BadgeCheck size={17} /> โจทย์ tactic ทุกข้อถูกตรวจสอบด้วย Stockfish 19 ว่ามีคำตอบที่ดีที่สุดเพียงหนึ่งเดียว
            </li>
            <li>
              <BadgeCheck size={17} /> โหมดโค้ชในเกมเล่นกับ AI ใช้ MultiPV 2 เปรียบเทียบตาที่คุณเดินกับตาที่ดีที่สุด
            </li>
            <li>
              <BadgeCheck size={17} /> หน้าวิเคราะห์เกมแสดงแนวเดินที่ดีที่สุด 3 แนวทาง พร้อมรีวิวทั้งเกมและค่าความแม่นยำ
            </li>
            <li>
              <BadgeCheck size={17} /> ปรับระดับความแข็งแกร่งได้ 8 ระดับ ตั้งแต่ผู้เริ่มต้นจนถึงเอนจินเต็มพลัง
            </li>
          </ul>
          <div className="engine-showcase-actions">
            <a href={withBase('/play')} className="btn btn-primary" onClick={(e) => handleLinkClick(e, '/play')}>
              <Bot size={17} /> ลองเล่นกับ Stockfish 19
            </a>
            <a href={withBase('/analysis')} className="btn btn-secondary" onClick={(e) => handleLinkClick(e, '/analysis')}>
              <LineChart size={17} /> วิเคราะห์เกม
            </a>
          </div>
        </div>
        <div className="engine-panel">
          <div className="engine-panel-head">
            <span className={`engine-dot ${backendReady ? 'dot-on' : status.state === 'error' ? 'dot-err' : 'dot-wait'}`} />
            <div>
              <strong>{status.name}</strong>
              <span>
                {backendReady
                  ? status.backend === 'native'
                    ? 'กำลังทำงานแบบ Native บนเซิร์ฟเวอร์'
                    : 'กำลังทำงานแบบ WASM ในเบราว์เซอร์'
                  : status.state === 'error'
                    ? 'เชื่อมต่อเอนจินไม่สำเร็จ'
                    : 'กำลังเชื่อมต่อเอนจิน...'}
              </span>
            </div>
            <span className={`pill ${backendReady ? 'pill-green' : 'pill-gold'}`}>{backendReady ? 'พร้อมใช้งาน' : status.state === 'error' ? 'ข้อผิดพลาด' : 'กำลังโหลด'}</span>
          </div>
          <div className="engine-stat-grid">
            <div className="engine-stat">
              <Cpu size={18} />
              <strong>{status.backend === 'native' ? `${status.threads} เธรด` : backendReady ? '1 เธรด' : '—'}</strong>
              <span>ประมวลผลขนาน</span>
            </div>
            <div className="engine-stat">
              <Target size={18} />
              <strong>{backendReady ? `${status.hash} MB` : '—'}</strong>
              <span>หน่วยความจำ Hash</span>
            </div>
            <div className="engine-stat">
              <Trophy size={18} />
              <strong>อันดับ 1</strong>
              <span>เอนจินหมากรุกโลก</span>
            </div>
            <div className="engine-stat">
              <Sparkles size={18} />
              <strong>WASM สำรอง</strong>
              <span>ทำงานในเบราว์เซอร์</span>
            </div>
          </div>
          <div className="engine-panel-foot">
            <p>
              หากเซิร์ฟเวอร์ไม่พร้อมใช้งาน เอนจินจะสลับไปใช้เวอร์ชัน WASM ในเบราว์เซอร์ให้อัตโนมัติ — คุณยังเรียน เล่น และวิเคราะห์ต่อได้ไม่สะดุด
            </p>
          </div>
        </div>
      </section>

      {/* ============ CTA ============ */}
      <section className="cta-band">
        <div>
          <h2 className="cta-title">พร้อมเริ่มเดินหมากแรกหรือยัง?</h2>
          <p className="cta-lead">ไม่ต้องมีพื้นฐานมาก่อน — เริ่มจากบทแรกแล้วให้ Stockfish 19 ช่วยพาคุณไปทีละขั้น</p>
        </div>
        <div className="cta-actions">
          <a href={withBase('/learn/board-basics')} className="btn btn-primary btn-lg" onClick={(e) => handleLinkClick(e, '/learn/board-basics')}>
            <Play size={18} /> เริ่มเรียนบทแรก
          </a>
          <a href={withBase('/puzzles')} className="btn btn-secondary btn-lg" onClick={(e) => handleLinkClick(e, '/puzzles')}>
            <Puzzle size={18} /> ลองแก้โจทย์
          </a>
        </div>
      </section>
    </div>
  );
}
