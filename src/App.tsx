import { useEffect, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Layout } from './components/Layout';
import { getLesson } from './data/lessons';
import { handleLinkClick, useLocation, withBase } from './lib/router';
import { AnalysisPage } from './pages/AnalysisPage';
import { HomePage } from './pages/HomePage';
import { LearnPage } from './pages/LearnPage';
import { LessonPage } from './pages/LessonPage';
import { PlayPage } from './pages/PlayPage';
import { PuzzlesPage } from './pages/PuzzlesPage';

function NotFoundPage() {
  return (
    <div className="page">
      <div className="card empty-state">
        <p className="eyebrow">404</p>
        <h2>ไม่พบหน้าที่คุณกำลังหา</h2>
        <p>หน้านี้อาจถูกย้ายหรือไม่มีอยู่จริง — กลับไปเริ่มจากหน้าแรกได้เลย</p>
        <a href={withBase('/')} className="btn btn-primary" onClick={(e) => handleLinkClick(e, '/')}>
          <ArrowLeft size={16} /> กลับหน้าแรก
        </a>
      </div>
    </div>
  );
}

export function App() {
  const loc = useLocation();
  const path = loc.pathname.replace(/\/+$/, '') || '/';

  let page: ReactNode;
  let key = path;
  let title = 'Chess Academy — ห้องเรียนหมากรุกสากลกับ AI Stockfish 19';

  if (path === '/') {
    page = <HomePage />;
  } else if (path === '/learn') {
    page = <LearnPage />;
    title = 'หลักสูตรเรียนหมากรุก — Chess Academy';
  } else if (path.startsWith('/learn/')) {
    const id = decodeURIComponent(path.slice('/learn/'.length));
    key = `lesson:${id}`;
    page = <LessonPage id={id} />;
    const lesson = getLesson(id);
    if (lesson) title = `${lesson.title} — Chess Academy`;
  } else if (path === '/puzzles') {
    page = <PuzzlesPage />;
    title = 'โจทย์ tactic คัดเกรด — Chess Academy';
  } else if (path === '/play') {
    page = <PlayPage />;
    title = 'เล่นกับ Stockfish 19 — Chess Academy';
  } else if (path === '/analysis') {
    page = <AnalysisPage />;
    title = 'วิเคราะห์เกมด้วย Stockfish 19 — Chess Academy';
  } else {
    page = <NotFoundPage />;
    title = 'ไม่พบหน้า — Chess Academy';
  }

  useEffect(() => {
    document.title = title;
  }, [title]);

  return (
    <Layout>
      <div key={key} className="route-view">
        {page}
      </div>
    </Layout>
  );
}
