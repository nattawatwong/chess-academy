import { BadgeCheck, BookOpen, ChevronRight, Clock, Layers, Play, Puzzle, Target, Trophy } from 'lucide-react';
import { PageHeader } from '../components/Layout';
import { LESSONS, MODULES, TOTAL_LESSON_STEPS, lessonsByModule } from '../data/lessons';
import { PUZZLES } from '../data/puzzles';
import { LessonIcon } from '../lib/icons';
import {
  completedLessonCount,
  solvedPuzzleCount,
  useLessonProgress,
  usePlayStats,
  usePuzzleProgress,
} from '../lib/progress';
import { handleLinkClick, withBase } from '../lib/router';

export function LearnPage() {
  const [lessonProgress] = useLessonProgress();
  const [puzzleProgress] = usePuzzleProgress();
  const [playStats] = usePlayStats();

  const doneLessons = completedLessonCount(lessonProgress);
  const donePuzzles = solvedPuzzleCount(puzzleProgress);
  const overallPct = Math.round((doneLessons / LESSONS.length) * 100);

  const stepsDone = LESSONS.reduce((sum, l) => {
    const p = lessonProgress[l.id];
    if (!p) return sum;
    return sum + (p.completed ? l.steps.length : Math.min(p.step, l.steps.length));
  }, 0);

  const inProgress = LESSONS.find((l) => {
    const p = lessonProgress[l.id];
    return p && !p.completed && p.step > 0;
  });
  const firstIncomplete = LESSONS.find((l) => !lessonProgress[l.id]?.completed) ?? LESSONS[0];
  const resumeLesson = inProgress ?? firstIncomplete;
  const resumeLabel = inProgress ? 'เรียนต่อจากบทที่ค้างไว้' : doneLessons > 0 ? 'ทบทวนบทเรียน' : 'เริ่มเรียนบทแรก';

  return (
    <div className="page learn-page">
      <PageHeader
        eyebrow="หลักสูตรทั้งหมด"
        title={
          <>
            เรียนหมากรุก<em>จากศูนย์</em>
          </>
        }
        subtitle="หลักสูตรภาษาไทยที่ออกแบบให้เรียนรู้ได้ด้วยตัวเอง ตั้งแต่รู้จักกระดานไปจนถึงการวางแผนในเกมกลาง — ทุกขั้นตอนมีกระดานให้ลองเดินจริง"
        actions={
          <a
            href={withBase(`/learn/${resumeLesson.id}`)}
            className="btn btn-primary"
            onClick={(e) => handleLinkClick(e, `/learn/${resumeLesson.id}`)}
          >
            <Play size={17} /> {resumeLabel}
          </a>
        }
      />

      {/* Overview */}
      <section className="learn-overview card">
        <div className="learn-overview-main">
          <div className="learn-overview-head">
            <div>
              <p className="eyebrow">ความคืบหน้าของคุณ</p>
              <h2 className="learn-overview-title">
                เรียนจบแล้ว <span className="gold">{doneLessons}</span> จาก {LESSONS.length} บทเรียน
              </h2>
            </div>
            <span className="learn-overview-pct">{overallPct}%</span>
          </div>
          <div className="progress learn-overview-bar">
            <div className="progress-fill" style={{ width: `${overallPct}%` }} />
          </div>
          <p className="learn-overview-note">
            ผ่านไปแล้ว {stepsDone} จาก {TOTAL_LESSON_STEPS} ขั้นตอน — เรียนวันละ 1 บท แค่ไม่กี่สัปดาห์คุณก็จะเข้าใจหมากรุกอย่างเป็นระบบ
          </p>
        </div>
        <div className="learn-overview-stats">
          <a href={withBase('/puzzles')} className="overview-stat" onClick={(e) => handleLinkClick(e, '/puzzles')}>
            <span className="overview-stat-icon tone-gold">
              <Puzzle size={19} />
            </span>
            <div>
              <strong>
                {donePuzzles}/{PUZZLES.length}
              </strong>
              <span>โจทย์ tactic ที่แก้ได้</span>
            </div>
          </a>
          <a href={withBase('/play')} className="overview-stat" onClick={(e) => handleLinkClick(e, '/play')}>
            <span className="overview-stat-icon tone-blue">
              <Target size={19} />
            </span>
            <div>
              <strong>{playStats.games} เกม</strong>
              <span>
                ชนะ {playStats.wins} • เสมอ {playStats.draws} • แพ้ {playStats.losses}
              </span>
            </div>
          </a>
          <a href={withBase('/analysis')} className="overview-stat" onClick={(e) => handleLinkClick(e, '/analysis')}>
            <span className="overview-stat-icon tone-green">
              <Trophy size={19} />
            </span>
            <div>
              <strong>วิเคราะห์เกม</strong>
              <span>ตรวจทุกตาที่คุณเดินกับ Stockfish 19</span>
            </div>
          </a>
        </div>
      </section>

      {/* Modules */}
      {MODULES.map((mod, mi) => {
        const lessons = lessonsByModule(mod.name);
        const modDone = lessons.filter((l) => lessonProgress[l.id]?.completed).length;
        const modPct = Math.round((modDone / lessons.length) * 100);
        return (
          <section key={mod.name} className="learn-module">
            <div className="learn-module-head">
              <span className="module-icon module-icon-lg" style={{ color: mod.accent }}>
                <LessonIcon name={mod.icon} size={24} />
              </span>
              <div className="learn-module-info">
                <p className="eyebrow">
                  ช่วงที่ {mi + 1} • {lessons.length} บทเรียน
                </p>
                <h2 className="learn-module-title">{mod.name}</h2>
                <p className="learn-module-desc">{mod.description}</p>
              </div>
              <div className="learn-module-progress">
                <span>
                  <BadgeCheck size={15} /> {modDone}/{lessons.length} บท
                </span>
                <div className="progress">
                  <div className="progress-fill" style={{ width: `${modPct}%` }} />
                </div>
              </div>
            </div>

            <div className="lesson-card-grid">
              {lessons.map((lesson) => {
                const globalIdx = LESSONS.findIndex((l) => l.id === lesson.id);
                const p = lessonProgress[lesson.id];
                const completed = Boolean(p?.completed);
                const started = !completed && Boolean(p && p.step > 0);
                const stepPct = completed ? 100 : Math.round((Math.min(p?.step ?? 0, lesson.steps.length) / lesson.steps.length) * 100);
                return (
                  <a
                    key={lesson.id}
                    href={withBase(`/learn/${lesson.id}`)}
                    className={`lesson-card ${completed ? 'is-done' : started ? 'is-started' : ''}`}
                    onClick={(e) => handleLinkClick(e, `/learn/${lesson.id}`)}
                  >
                    <div className="lesson-card-top">
                      <span className="lesson-card-icon">
                        <LessonIcon name={lesson.icon} size={21} />
                      </span>
                      <span className="lesson-card-num">บทที่ {globalIdx + 1}</span>
                      {completed ? (
                        <span className="pill pill-green pill-tiny">
                          <BadgeCheck size={13} /> เรียนจบแล้ว
                        </span>
                      ) : started ? (
                        <span className="pill pill-gold pill-tiny">กำลังเรียน</span>
                      ) : (
                        <span className="pill pill-tiny">{lesson.level}</span>
                      )}
                    </div>
                    <h3 className="lesson-card-title">{lesson.title}</h3>
                    <p className="lesson-card-sub">{lesson.subtitle}</p>
                    <div className="lesson-card-meta">
                      <span>
                        <Clock size={13} /> {lesson.minutes} นาที
                      </span>
                      <span>
                        <Layers size={13} /> {lesson.steps.length} ขั้นตอน
                      </span>
                      <span>
                        <BookOpen size={13} /> {lesson.level}
                      </span>
                    </div>
                    {started && (
                      <div className="lesson-card-progress">
                        <div className="progress">
                          <div className="progress-fill" style={{ width: `${stepPct}%` }} />
                        </div>
                        <small>เรียนไปแล้ว {stepPct}%</small>
                      </div>
                    )}
                    <div className="lesson-card-foot">
                      <span className="lesson-card-cta">
                        {completed ? 'ทบทวนอีกครั้ง' : started ? 'เรียนต่อ' : 'เริ่มเรียน'} <ChevronRight size={15} />
                      </span>
                    </div>
                  </a>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
