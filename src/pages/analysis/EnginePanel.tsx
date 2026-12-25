import type { Color } from 'chess.js';
import { Cpu, Gauge } from 'lucide-react';
import { evalToPawnsLabel, formatEval, toWhiteScore, whiteWinProbability } from '../../lib/chess-utils';
import type { EngineInfoLine } from '../../lib/engine';
import { pvToPretty } from '../../lib/pv';

export interface EnginePanelProps {
  fen: string;
  turn: Color;
  lines: EngineInfoLine[];
  depth: number;
  nodes?: number;
  nps?: number;
  done: boolean;
  selected: number;
  onSelect: (i: number) => void;
  reviewing: boolean;
  engineReady: boolean;
  terminalText: string | null;
}

function fmtNum(n?: number): string {
  if (!n) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return String(n);
}

export function EnginePanel({
  fen,
  turn,
  lines,
  depth,
  nodes,
  nps,
  done,
  selected,
  onSelect,
  reviewing,
  engineReady,
  terminalText,
}: EnginePanelProps) {
  const top = lines[0];
  const topScore = top?.score ? toWhiteScore(top.score, turn) : null;
  const whitePct = topScore ? Math.round(whiteWinProbability(topScore) * 100) : null;

  return (
    <div className="an-engine">
      {terminalText ? (
        <div className="an-terminal-box">
          <p className="eyebrow">จบเกม</p>
          <strong>{terminalText}</strong>
          <span>ตำแหน่งนี้ไม่มีตาเดินที่ถูกกติกาให้วิเคราะห์ต่อ — กดย้อนกลับเพื่อดูตำแหน่งก่อนหน้าได้</span>
        </div>
      ) : reviewing ? (
        <div className="an-wait-box">
          <span className="thinking-pill">
            กำลังรีวิวเกม
            <span className="thinking-dots">
              <span />
              <span />
              <span />
            </span>
          </span>
          <p>เมื่อรีวิวเสร็จ เอนจินจะกลับมาแสดงแนวเดินที่ดีที่สุดของตำแหน่งนี้อีกครั้ง</p>
        </div>
      ) : !engineReady ? (
        <div className="an-wait-box">
          <span className="thinking-pill">
            กำลังเชื่อมต่อ Stockfish 19
            <span className="thinking-dots">
              <span />
              <span />
              <span />
            </span>
          </span>
          <p>รอสักครู่ เอนจินกำลังเตรียมพร้อม</p>
        </div>
      ) : (
        <>
          <div className="an-eval-head">
            <div className="an-eval-main">
              <span className="an-eval-label">การประเมิน (มุมมองฝ่ายขาว)</span>
              {topScore ? (
                <>
                  <strong className="an-eval-value">{formatEval(topScore)}</strong>
                  <span className="an-eval-desc">
                    {evalToPawnsLabel(topScore)} • โอกาสชนะฝ่ายขาว {whitePct}%
                  </span>
                </>
              ) : (
                <strong className="an-eval-value an-eval-wait">…</strong>
              )}
            </div>
            <div className="an-eval-stats">
              <span>
                <Gauge size={13} /> Depth <strong>{depth || '—'}</strong>
              </span>
              <span>
                <Cpu size={13} /> {fmtNum(nps)} nps
              </span>
              <span>{fmtNum(nodes)} ตำแหน่ง</span>
            </div>
          </div>

          <div className="an-lines-head">
            <span>แนวเดินที่ดีที่สุด</span>
            {done ? <span className="pill pill-green pill-tiny">วิเคราะห์เสร็จ</span> : <span className="pill pill-gold pill-tiny">กำลังคิด...</span>}
          </div>

          {lines.length === 0 ? (
            <div className="an-line-skeleton">
              <span className="an-skeleton-bar" />
              <span className="an-skeleton-bar short" />
              <span className="an-skeleton-bar" />
            </div>
          ) : (
            <div className="an-lines" role="list">
              {lines.map((line, i) => {
                const ws = line.score ? toWhiteScore(line.score, turn) : null;
                const pretty = pvToPretty(fen, line.pv, 9);
                const active = (selected ?? 0) === i;
                return (
                  <button
                    key={`${line.multipv}-${i}`}
                    type="button"
                    role="listitem"
                    className={`an-line ${active ? 'is-active' : ''}`}
                    onClick={() => onSelect(i)}
                    title="คลิกเพื่อแสดงแนวเดินนี้บนกระดาน"
                  >
                    <span className="an-line-rank">{line.multipv ?? i + 1}</span>
                    <span className="an-line-score">{ws ? formatEval(ws) : '—'}</span>
                    <span className="an-line-pv">{pretty || '...'}</span>
                  </button>
                );
              })}
            </div>
          )}
          <p className="an-engine-note">คลิกที่แนวเดินเพื่อดูลูกศรบนกระดาน • คะแนนแสดงในมุมมองฝ่ายขาว (+ คือขาวได้เปรียบ)</p>
        </>
      )}
    </div>
  );
}
