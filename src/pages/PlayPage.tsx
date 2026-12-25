import { useState, type ReactNode } from 'react';
import { Bot, Check, Lightbulb, Play, RotateCw, Shuffle, Sparkles, Swords, Trophy } from 'lucide-react';
import { PageHeader } from '../components/Layout';
import { useEngine } from '../context/EngineContext';
import { AI_LEVELS, getLevel } from '../lib/levels';
import { usePlayStats } from '../lib/progress';
import { withBase } from '../lib/router';
import { useStoredState } from '../lib/storage';
import { PlayGame } from './PlayGame';

type SideChoice = 'w' | 'b' | 'random';

interface PlaySettings {
  levelId: string;
  side: SideChoice;
  coach: boolean;
}

const DEFAULT_SETTINGS: PlaySettings = { levelId: 'beginner', side: 'w', coach: true };

const TIPS = [
  'เปิดเกมด้วยการควบคุมช่องกลาง (e4, d4) และรีบนำม้ากับโคนออกมา',
  'ทุกครั้งที่คู่ต่อสู้เดิน ให้ถามตัวเองว่า "มันขู่อะไรอยู่?"',
  'ก่อนเดินทุกตา มองหาหมากที่ไม่มีใครคุ้มของทั้งสองฝ่าย',
  'ถ้าเดินพลาด กด "ย้อนกลับ" แล้วลองแก้ใหม่ได้ทันที โดยไม่เสียสถิติ',
];

function SideOption({
  active,
  onClick,
  children,
  label,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      className={`side-option ${active ? 'is-active' : ''}`}
      onClick={onClick}
      role="radio"
      aria-checked={active}
    >
      <span className="side-option-art">{children}</span>
      <span className="side-option-label">{label}</span>
    </button>
  );
}

export function PlayPage() {
  const { status, reconnect } = useEngine();
  const [stats] = usePlayStats();
  const [settings, setSettings] = useStoredState<PlaySettings>('play-settings', DEFAULT_SETTINGS);
  const [game, setGame] = useState<{ color: 'w' | 'b'; key: number } | null>(null);

  const level = getLevel(settings.levelId);
  const side: SideChoice = settings.side === 'b' ? 'b' : settings.side === 'random' ? 'random' : 'w';
  const coachEnabled = settings.coach !== false;
  const engineReady = status.state === 'ready';
  const connecting = status.state === 'idle' || status.state === 'connecting';

  function startGame() {
    if (!engineReady) return;
    const color: 'w' | 'b' = side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side;
    setGame({ color, key: Date.now() });
  }

  if (game) {
    return (
      <div className="page play-page is-playing">
        <PlayGame
          key={game.key}
          level={level}
          playerColor={game.color}
          coachEnabled={coachEnabled}
          onToggleCoach={() => setSettings((s) => ({ ...s, coach: !(s.coach !== false) }))}
          onExit={() => setGame(null)}
          onRestart={() => setGame((g) => (g ? { ...g, key: g.key + 1 } : g))}
        />
      </div>
    );
  }

  const played = stats.games;
  const winRate = played > 0 ? Math.round((stats.wins / played) * 100) : 0;

  return (
    <div className="page play-page">
      <PageHeader
        eyebrow="เล่นกับ Stockfish 19"
        title={
          <>
            ท้าดวล <em>Stockfish 19</em>
          </>
        }
        subtitle="เลือกความแข็งแกร่งของคู่ต่อสู้ได้ 8 ระดับ ตั้งแต่หัดเดินหมากจนถึงเอนจินเต็มพลัง พร้อมโหมดโค้ชที่วิเคราะห์ทุกตาที่คุณเดินเหมือนมีครูสอนข้าง ๆ"
        actions={
          <div className="play-record-pill">
            <Trophy size={18} />
            <div>
              <strong>
                {stats.wins} ชนะ • {stats.draws} เสมอ • {stats.losses} แพ้
              </strong>
              <span>
                เล่นไปแล้ว {played} เกม{played > 0 ? ` • อัตราชนะ ${winRate}%` : ''}
              </span>
            </div>
          </div>
        }
      />

      <div className="play-setup-layout">
        {/* ============ Level picker ============ */}
        <section className="card play-setup-main">
          <div className="setup-section-head">
            <div>
              <p className="eyebrow">ขั้นที่ 1</p>
              <h2 className="setup-title">เลือกระดับคู่ต่อสู้</h2>
              <p className="setup-sub">
                ทุกระดับใช้เอนจิน Stockfish 19 ตัวเดียวกัน แต่ปรับความแข็งแกร่งและเวลาคิดต่างกัน — เริ่มจากระดับที่ท้าทายพอดีแล้วค่อยขยับขึ้น
              </p>
            </div>
          </div>
          <div className="level-grid" role="radiogroup" aria-label="ระดับความแข็งแกร่งของ AI">
            {AI_LEVELS.map((l, i) => {
              const selected = l.id === level.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`level-card ${selected ? 'is-selected' : ''}`}
                  onClick={() => setSettings((s) => ({ ...s, levelId: l.id }))}
                >
                  <div className="level-card-top">
                    <span className="level-rank">{l.rank}</span>
                    <span className="level-elo">{l.elo}</span>
                    <span className="level-radio">{selected && <Check size={13} strokeWidth={3} />}</span>
                  </div>
                  <strong className="level-name">{l.name}</strong>
                  <p className="level-desc">{l.description}</p>
                  <div className="level-meter" aria-hidden="true">
                    {Array.from({ length: 8 }).map((_, seg) => (
                      <span key={seg} className={`level-meter-seg ${seg <= i ? 'is-on' : ''}`} />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* ============ Side panel ============ */}
        <aside className="play-setup-side">
          <section className="card setup-card">
            <p className="eyebrow">ขั้นที่ 2</p>
            <h2 className="setup-title">ตั้งค่าก่อนเริ่ม</h2>

            <div className="setup-field">
              <span className="field-label">คุณจะเล่นฝ่ายไหน</span>
              <div className="side-picker" role="radiogroup" aria-label="เลือกฝ่ายที่คุณจะเล่น">
                <SideOption active={side === 'w'} onClick={() => setSettings((s) => ({ ...s, side: 'w' }))} label="ขาว">
                  <img src={withBase('/pieces/wK.svg')} alt="" />
                </SideOption>
                <SideOption active={side === 'b'} onClick={() => setSettings((s) => ({ ...s, side: 'b' }))} label="ดำ">
                  <img src={withBase('/pieces/bK.svg')} alt="" />
                </SideOption>
                <SideOption active={side === 'random'} onClick={() => setSettings((s) => ({ ...s, side: 'random' }))} label="สุ่ม">
                  <Shuffle size={24} />
                </SideOption>
              </div>
              <p className="setup-hint">ฝ่ายขาวเดินก่อน — ถ้าเลือกฝ่ายดำ Stockfish จะเดินหมากแรกให้ก่อน</p>
            </div>

            <div className="setup-field">
              <span className="field-label">ตัวช่วยระหว่างเล่น</span>
              <button
                type="button"
                className={`setup-toggle ${coachEnabled ? 'is-on' : ''}`}
                onClick={() => setSettings((s) => ({ ...s, coach: !(s.coach !== false) }))}
                aria-pressed={coachEnabled}
              >
                <span className="setup-toggle-icon">
                  <Lightbulb size={18} />
                </span>
                <span className="setup-toggle-copy">
                  <strong>โหมดโค้ช Stockfish</strong>
                  <small>วิเคราะห์ทุกตาที่คุณเดิน บอกโอกาสชนะก่อน–หลังเดิน และแนะนำตาที่ดีที่สุด</small>
                </span>
                <span className={`switch ${coachEnabled ? 'is-on' : ''}`} aria-hidden="true">
                  <span />
                </span>
              </button>
            </div>

            <div className="setup-summary">
              <div>
                <span>คู่ต่อสู้ของคุณ</span>
                <strong>
                  <Bot size={15} /> Stockfish 19 — {level.name}
                </strong>
              </div>
              <div>
                <span>ระดับความแข็งแกร่ง</span>
                <strong>{level.rank} • {level.limitStrength ? `Elo ~${level.uciElo}` : level.elo}</strong>
              </div>
            </div>

            <button type="button" className="btn btn-primary btn-lg btn-block setup-start" onClick={startGame} disabled={!engineReady}>
              {engineReady ? (
                <>
                  <Play size={18} /> เริ่มเล่นเลย
                </>
              ) : connecting ? (
                <>
                  <span className="thinking-dots">
                    <span />
                    <span />
                    <span />
                  </span>
                  กำลังเชื่อมต่อ Stockfish 19...
                </>
              ) : (
                'เอนจินยังไม่พร้อม'
              )}
            </button>

            {engineReady ? (
              <p className="setup-engine-note">
                <span className="engine-dot dot-on" />
                {status.name} พร้อมทำงาน
                {status.backend === 'native' ? ` แบบ Native (${status.threads} เธรด, Hash ${status.hash} MB)` : ' แบบ WASM ในเบราว์เซอร์'}
              </p>
            ) : status.state === 'error' ? (
              <div className="engine-error-banner">
                <p>{status.error ?? 'เชื่อมต่อเอนจินไม่สำเร็จ'}</p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={reconnect}>
                  <RotateCw size={14} /> ลองเชื่อมต่อใหม่
                </button>
              </div>
            ) : (
              <p className="setup-engine-note">
                <span className="engine-dot dot-wait" />
                กำลังเตรียมเอนจิน Stockfish 19...
              </p>
            )}
          </section>

          <section className="card setup-tips-card">
            <h3 className="card-title">
              <Swords size={17} /> เคล็ดลับก่อนลงสนาม
            </h3>
            <ul className="lesson-bullets setup-tips-list">
              {TIPS.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
            <div className="setup-tips-foot">
              <Sparkles size={15} />
              <span>หลังจบเกม กด "วิเคราะห์เกมนี้" เพื่อดูรีวิวทุกตาพร้อมค่าความแม่นยำของคุณ</span>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
