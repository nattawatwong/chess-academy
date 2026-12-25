import { useEffect, useState, type ReactNode } from 'react';
import { BookOpen, Bot, Home, LineChart, Puzzle, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { useEngine } from '../context/EngineContext';
import { handleLinkClick, navigate, useLocation, withBase } from '../lib/router';
import { isSoundEnabled, setSoundEnabled } from '../lib/sounds';

const NAV = [
  { to: '/', label: 'หน้าแรก', icon: Home, match: (p: string) => p === '/' },
  { to: '/learn', label: 'เรียน', icon: BookOpen, match: (p: string) => p === '/learn' || p.startsWith('/learn/') },
  { to: '/puzzles', label: 'โจทย์ tactic', icon: Puzzle, match: (p: string) => p.startsWith('/puzzles') },
  { to: '/play', label: 'เล่นกับ AI', icon: Bot, match: (p: string) => p.startsWith('/play') },
  { to: '/analysis', label: 'วิเคราะห์เกม', icon: LineChart, match: (p: string) => p.startsWith('/analysis') },
];

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <a href={withBase('/')} className="logo" onClick={(e) => handleLinkClick(e, '/')}>
      <span className="logo-mark">
        <img src={withBase('/pieces/wN.svg')} alt="" />
      </span>
      {!compact && (
        <span className="logo-text">
          <strong>Chess Academy</strong>
          <small>ห้องเรียนหมากรุกสากล</small>
        </span>
      )}
    </a>
  );
}

function EngineStatusCard() {
  const { status, reconnect } = useEngine();
  const ready = status.state === 'ready';
  const connecting = status.state === 'connecting' || status.state === 'idle';
  const detail = ready
    ? status.backend === 'native'
      ? `Native • ${status.threads} เธรด`
      : 'WASM • ทำงานในเบราว์เซอร์'
    : connecting
      ? 'กำลังเชื่อมต่อ...'
      : 'เชื่อมต่อไม่สำเร็จ';

  return (
    <div className={`engine-card ${ready ? 'is-ready' : connecting ? 'is-connecting' : 'is-error'}`}>
      <div className="engine-card-top">
        <span className={`engine-dot ${ready ? 'dot-on' : connecting ? 'dot-wait' : 'dot-err'}`} />
        <div className="engine-card-name">
          <strong>{status.name}</strong>
          <span>{detail}</span>
        </div>
        {!ready && !connecting && (
          <button type="button" className="icon-btn icon-btn-sm" onClick={reconnect} title="ลองเชื่อมต่อใหม่" aria-label="ลองเชื่อมต่อใหม่">
            <RotateCw size={14} />
          </button>
        )}
      </div>
      {ready && <p className="engine-card-note">เอนจินหมากรุกที่แข็งแกร่งที่สุดในโลก</p>}
      {status.state === 'error' && status.error && <p className="engine-card-note engine-card-error">{status.error}</p>}
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const loc = useLocation().pathname;
  const [sound, setSound] = useState(isSoundEnabled());

  useEffect(() => {
    setSound(isSoundEnabled());
  }, [loc]);

  function toggleSound() {
    const next = !sound;
    setSound(next);
    setSoundEnabled(next);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-top">
          <Logo />
        </div>
        <nav className="side-nav" aria-label="เมนูหลัก">
          <p className="nav-caption">เมนู</p>
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = item.match(loc);
            return (
              <a
                key={item.to}
                href={withBase(item.to)}
                className={`nav-item ${active ? 'active' : ''}`}
                onClick={(e) => handleLinkClick(e, item.to)}
              >
                <Icon size={18} strokeWidth={2.1} />
                <span>{item.label}</span>
              </a>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <EngineStatusCard />
          <button type="button" className="sound-toggle" onClick={toggleSound} aria-label={sound ? 'ปิดเสียง' : 'เปิดเสียง'}>
            {sound ? <Volume2 size={15} /> : <VolumeX size={15} />}
            <span>{sound ? 'เสียงเปิดอยู่' : 'เสียงปิดอยู่'}</span>
          </button>
        </div>
      </aside>

      <header className="mobile-top">
        <Logo />
        <button type="button" className="icon-btn" onClick={toggleSound} aria-label={sound ? 'ปิดเสียง' : 'เปิดเสียง'}>
          {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
      </header>

      <main className="app-main">{children}</main>

      <nav className="mobile-nav" aria-label="เมนูมือถือ">
        {NAV.map((item) => {
          const Icon = item.icon;
          const active = item.match(loc);
          return (
            <a
              key={item.to}
              href={withBase(item.to)}
              className={`mobile-nav-item ${active ? 'active' : ''}`}
              onClick={(e) => handleLinkClick(e, item.to)}
            >
              <Icon size={19} />
              <span>{item.label.replace(' tactic', '')}</span>
            </a>
          );
        })}
      </nav>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function go(to: string) {
  navigate(to);
}
