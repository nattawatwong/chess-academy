import { BadgeCheck, BookOpen, ChevronRight, Clock, Layers, Play, Puzzle, Target, Trophy } from 'lucide-react';
import { PageHeader } from '../components/Layout';
import { LESSONS } from '../data/lessons';
import { PUZZLES } from '../data/puzzles';
import { LessonIcon } from '../lib/icons';
import {
  moduleProgressSummaries,
  pickResumeTarget,
  solvedPuzzleCount,
  summarizeLessonProgress,
  useLessonProgress,
  usePlayStats,
  usePuzzleProgress,
} from '../lib/progress';
import { handleLinkClick, withBase } from '../lib/router';

export function LearnPage() {
  const [lessonProgress] = useLessonProgress();
  const [puzzleProgress] = usePuzzleProgress();
  const [playStats] = usePlayStats();

  const overview = summarizeLessonProgress(lessonProgress);
  const modules = moduleProgressSummaries(lessonProgress);
  const resume = pickResumeTarget(lessonProgress);
  const resumeLessonIndex = LESSONS.findIndex((l) => l.id === resume.lesson.id);
  const donePuzzles = solvedPuzzleCount(puzzleProgress);

  const resumeLabel = resume.continuing
    ? `เรียนต่อ บทที่ ${resumeLessonIndex + 1} • ขั้นที่ ${resume.info.currentStep + 1}`
    : overview.completedLessons === overview.totalLessons
      ? 'ทบทวนบทเรียน'
      : overview.completedLessons > 0
        ? `เริ่มบทถัดไป: ${resume.lesson.title}`
        : 'เริ่มเรียนบทแรก';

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
            href={withBase(`/learn/${resume.lesson.id}`)}
            className="btn btn-primary"
            onClick={(e) => handleLinkClick(e, `/learn/${resume.lesson.id}`)}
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
                เรียนจบแล้ว <span className="gold">{overview.completedLessons}</span> จาก {overview.totalLessons} บทเรียน
              </h2>
            </div>
            <span className="learn-overview-pct" title="เปอร์เซ็นต์ความคืบหน้ารวมจากทุกขั้นตอน">
              {overview.percent}%
            </span>
          </div>
          <div
            className="progress learn-overview-bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={overview.percent}
            aria-label="ความคืบหน้ารวมของหลักสูตร"
          >
            <div className="progress-fill" style={{ width: `${overview.percent}%` }} />
          </div>
          <div className="learn-progress-stats">
            <div className="learn-progress-stat">
              <strong>
                {overview.completedLessons}/{overview.totalLessons}
              </strong>
              <span>บทที่เรียนจบ</span>
            </div>
            <div className="learn-progress-stat">
              <strong>{overview.inProgressLessons}</strong>
              <span>บทที่กำลังเรียน</span>
            </div>
            <div className="learn-progress-stat">
              <strong>
                {overview.completedSteps}/{overview.totalSteps}
              </strong>
              <span>ขั้นตอนที่ทำแล้ว</span>
            </div>
          </div>
          {resume.continuing && (
            <a
              href={withBase(`/learn/${resume.lesson.id}`)}
              className="learn-resume"
              onClick={(e) => handleLinkClick(e, `/learn/${resume.lesson.id}`)}
            >
              <span className="learn-resume-icon">
                <Play size={15} />
              </span>
              <span className="learn-resume-text">
                <small>บทที่คุณค้างไว้</small>
                <strong>
                  {resume.lesson.title} — ขั้นที่ {resume.info.currentStep + 1} จาก {resume.info.totalSteps} • ทำแล้ว{' '}
                  {resume.info.doneCount} ขั้นตอน
                </strong>
              </span>
              <span className="learn-resume-go">
                เรียนต่อ <ChevronRight size={15} />
              </span>
            </a>
          )}
          <p className="learn-overview-note">
            {overview.started
              ? `ทำแล้ว ${overview.completedSteps} จาก ${overview.totalSteps} ขั้นตอน — เรียนวันละ 1 บท แค่ไม่กี่สัปดาห์คุณก็จะเข้าใจหมากรุกอย่างเป็นระบบ`
              : `หลักสูตรมีทั้งหมด ${overview.totalSteps} ขั้นตอนใน ${overview.totalLessons} บทเรียน — เรียนวันละ 1 บท แค่ไม่กี่สัปดาห์คุณก็จะเข้าใจหมากรุกอย่างเป็นระบบ`}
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
      {modules.map((mod, mi) => (
        <section key={mod.name} className="learn-module">
          <div className="learn-module-head">
            <span className="module-icon module-icon-lg" style={{ color: mod.accent }}>
              <LessonIcon name={mod.icon} size={24} />
            </span>
            <div className="learn-module-info">
              <p className="eyebrow">
                ช่วงที่ {mi + 1} • {mod.totalLessons} บทเรียน • {mod.totalSteps} ขั้นตอน
              </p>
              <h2 className="learn-module-title">{mod.name}</h2>
              <p className="learn-module-desc">{mod.description}</p>
            </div>
            <div className="learn-module-progress">
              <span>
                <BadgeCheck size={15} /> {mod.completedLessons}/{mod.totalLessons} บท
                {mod.inProgressLessons > 0 ? ` • กำลังเรียน ${mod.inProgressLessons}` : ''}
              </span>
              <div
                className="progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={mod.percent}
                aria-label={`ความคืบหน้าช่วง ${mod.name}`}
              >
                <div className="progress-fill" style={{ width: `${mod.percent}%` }} />
              </div>
              <small className="learn-module-progress-note">
                ทำแล้ว {mod.completedSteps}/{mod.totalSteps} ขั้นตอน • {mod.percent}%
              </small>
            </div>
          </div>

          <div className="lesson-card-grid">
            {mod.lessons.map((info) => {
              const { lesson, status, doneSteps, doneCount, totalSteps, percent, currentStep } = info;
              const globalIdx = LESSONS.findIndex((l) => l.id === lesson.id);
              const progressText =
                status === 'completed'
                  ? `เรียนจบครบ ${totalSteps} ขั้นตอน`
                  : status === 'in-progress'
                    ? `ขั้นที่ ${currentStep + 1} จาก ${totalSteps} • ทำแล้ว ${doneCount} ขั้นตอน`
                    : `ยังไม่เริ่ม • ${totalSteps} ขั้นตอน`;
              return (
                <a
                  key={lesson.id}
                  href={withBase(`/learn/${lesson.id}`)}
                  className={`lesson-card ${status === 'completed' ? 'is-done' : status === 'in-progress' ? 'is-started' : ''}`}
                  onClick={(e) => handleLinkClick(e, `/learn/${lesson.id}`)}
                >
                  <div className="lesson-card-top">
                    <span className="lesson-card-icon">
                      <LessonIcon name={lesson.icon} size={21} />
                    </span>
                    <span className="lesson-card-num">บทที่ {globalIdx + 1}</span>
                    {status === 'completed' ? (
                      <span className="pill pill-green pill-tiny">
                        <BadgeCheck size={13} /> เรียนจบแล้ว
                      </span>
                    ) : status === 'in-progress' ? (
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
                  <div className="lesson-card-progress">
                    <div className="lesson-card-progress-top">
                      <span>{progressText}</span>
                      <strong>{percent}%</strong>
                    </div>
                    <div className="lesson-step-segments" aria-hidden="true">
                      {lesson.steps.map((_, i) => (
                        <span
                          key={i}
                          className={`lesson-step-seg ${doneSteps.includes(i) ? 'is-done' : ''} ${
                            status === 'in-progress' && i === currentStep ? 'is-current' : ''
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="lesson-card-foot">
                    <span className="lesson-card-cta">
                      {status === 'completed' ? 'ทบทวนอีกครั้ง' : status === 'in-progress' ? 'เรียนต่อ' : 'เริ่มเรียน'}{' '}
                      <ChevronRight size={15} />
                    </span>
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
