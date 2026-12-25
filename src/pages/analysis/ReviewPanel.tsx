import { useEffect, useRef } from 'react';
import type { Move } from 'chess.js';
import { BarChart3, Lightbulb, ListChecks, Play, Square, X } from 'lucide-react';
import { QUALITY_META, type MoveQuality as Q } from '../../lib/chess-utils';
import { qualityAdvice, type GameReview, type ReviewedMove } from '../../lib/review';

export interface ReviewPanelProps {
  moves: Move[];
  viewPly: number;
  onGoTo: (ply: number) => void;
  review: GameReview | null;
  reviewing: boolean;
  progress: { done: number; total: number };
  reviewError: string | null;
  onStartReview: () => void;
  onCancelReview: () => void;
  canReview: boolean;
}

const QUALITY_ORDER: Q[] = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'];

function accuracyTone(acc: number): string {
  if (acc >= 90) return 'tone-green';
  if (acc >= 75) return 'tone-gold';
  if (acc >= 55) return 'tone-orange';
  return 'tone-red';
}

function SideSummary({ title, color, accuracy, counts, moves }: { title: string; color: 'w' | 'b'; accuracy: number; counts: Record<Q, number>; moves: number }) {
  return (
    <div className={`rv-side ${color === 'w' ? 'side-white' : 'side-black'}`}>
      <div className="rv-side-top">
        <span className={`rv-side-dot side-dot-${color}`} />
        <span>{title}</span>
        <strong>{moves} ตา</strong>
      </div>
      <div className="rv-side-acc">
        <strong className={accuracyTone(accuracy).replace('tone-', 'acc-')}>{Math.round(accuracy)}%</strong>
        <span>ความแม่นยำ</span>
      </div>
      <div className="rv-side-counts">
        {QUALITY_ORDER.map((q) => (
          <span key={q} className="rv-count" title={QUALITY_META[q].label} style={{ color: QUALITY_META[q].color }}>
            {QUALITY_META[q].short} {counts[q] ?? 0}
          </span>
        ))}
      </div>
    </div>
  );
}

export function ReviewPanel({
  moves,
  viewPly,
  onGoTo,
  review,
  reviewing,
  progress,
  reviewError,
  onStartReview,
  onCancelReview,
  canReview,
}: ReviewPanelProps) {
  const currentRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Scroll only the inner lists (never the window) so the selected move stays visible.
  useEffect(() => {
    const el = currentRef.current;
    const list = listRef.current;
    if (!el || !list) return;
    const scrollers: HTMLElement[] = [list];
    const body = list.closest('.an-tab-body') as HTMLElement | null;
    if (body) scrollers.push(body);
    for (const box of scrollers) {
      const boxRect = box.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      if (elRect.top < boxRect.top) box.scrollTop -= boxRect.top - elRect.top + 6;
      else if (elRect.bottom > boxRect.bottom) box.scrollTop += elRect.bottom - boxRect.bottom + 6;
    }
  }, [viewPly, review]);

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
  const selectedMove: ReviewedMove | null = review && viewPly > 0 ? review.moves[viewPly - 1] ?? null : null;

  const pairs: Array<{ no: number; white?: { idx: number; san: string }; black?: { idx: number; san: string } }> = [];
  moves.forEach((m, i) => {
    if (m.color === 'w') {
      pairs.push({ no: pairs.length + 1, white: { idx: i, san: m.san } });
    } else {
      const last = pairs[pairs.length - 1];
      if (last && !last.black) last.black = { idx: i, san: m.san };
      else pairs.push({ no: pairs.length + 1, black: { idx: i, san: m.san } });
    }
  });

  function moveReview(i: number): ReviewedMove | undefined {
    return review?.moves[i];
  }

  return (
    <div className="an-review">
      <div className="an-review-head">
        <div>
          <h3 className="card-title">
            <BarChart3 size={17} /> รีวิวทั้งเกม
          </h3>
          <p className="card-sub">ให้ Stockfish 19 ตรวจทุกตาที่เดินในเกมนี้ พร้อมบอกจุดพลาดและความแม่นยำ</p>
        </div>
        {reviewing ? (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onCancelReview}>
            <X size={14} /> ยกเลิก
          </button>
        ) : (
          <button type="button" className="btn btn-primary btn-sm" onClick={onStartReview} disabled={!canReview}>
            <Play size={14} /> {review ? 'รีวิวใหม่อีกครั้ง' : 'เริ่มรีวิวทั้งเกม'}
          </button>
        )}
      </div>

      {reviewing && (
        <div className="rv-progress">
          <div className="rv-progress-top">
            <span>
              กำลังวิเคราะห์ตำแหน่งที่ {progress.done} จาก {progress.total}
            </span>
            <strong>{pct}%</strong>
          </div>
          <div className="progress">
            <div className="progress-fill" style={{ width: `${pct}%` }} />
          </div>
          <p className="muted small">ระหว่างรีวิวคุณยังเลื่อนดูตำแหน่งและเดินหมากต่อได้ตามปกติ</p>
        </div>
      )}

      {reviewError && !reviewing && (
        <div className="lesson-feedback tone-bad">
          <X size={17} />
          <p>{reviewError}</p>
        </div>
      )}

      {review && !reviewing && (
        <>
          <div className="rv-summary">
            <SideSummary title="ฝ่ายขาว" color="w" accuracy={review.white.accuracy} counts={review.white.counts} moves={review.white.moves} />
            <SideSummary title="ฝ่ายดำ" color="b" accuracy={review.black.accuracy} counts={review.black.counts} moves={review.black.moves} />
          </div>
          <div className="rv-legend">
            {QUALITY_ORDER.map((q) => (
              <span key={q} style={{ color: QUALITY_META[q].color }}>
                <b>{QUALITY_META[q].short}</b> {QUALITY_META[q].label}
              </span>
            ))}
          </div>
        </>
      )}

      {selectedMove && review && (
        <div className={`rv-detail quality-${selectedMove.quality}`}>
          <div className="rv-detail-head">
            <span className="rv-detail-move">
              {selectedMove.moveNo}
              {selectedMove.color === 'w' ? '.' : '...'} {selectedMove.san}
            </span>
            <span
              className="rv-detail-badge"
              style={{
                color: QUALITY_META[selectedMove.quality].color,
                background: QUALITY_META[selectedMove.quality].bg,
                borderColor: `${QUALITY_META[selectedMove.quality].color}55`,
              }}
            >
              {QUALITY_META[selectedMove.quality].short} {QUALITY_META[selectedMove.quality].label}
            </span>
          </div>
          <p className="rv-detail-text">{qualityAdvice(selectedMove.quality, selectedMove.bestSan)}</p>
          <div className="rv-detail-meta">
            <span>
              โอกาสชนะก่อนเดิน <strong>{Math.round(selectedMove.winBefore * 100)}%</strong>
            </span>
            <span>
              หลังเดิน <strong>{Math.round(selectedMove.winAfter * 100)}%</strong>
            </span>
          </div>
          {selectedMove.bestSan && selectedMove.bestSan !== selectedMove.san && (
            <div className="rv-detail-best">
              <Lightbulb size={15} />
              <div>
                <span>
                  ตาที่ดีที่สุดคือ <strong>{selectedMove.bestSan}</strong>
                </span>
                {selectedMove.bestPvSan.length > 0 && (
                  <p className="rv-detail-pv">แนวทาง: {selectedMove.bestPvSan.slice(0, 6).join(' ')}</p>
                )}
              </div>
            </div>
          )}
          {selectedMove.isCheckmate && (
            <p className="rv-detail-mate">
              <strong>รุกจน!</strong> ตานี้จบเกมทันที
            </p>
          )}
        </div>
      )}

      <div className="rv-moves-head">
        <span className="card-title">
          <ListChecks size={15} /> รายการเดิน
        </span>
        <span className="muted small">
          {moves.length > 0 ? `${moves.length} ตา • คลิกเพื่อดูตำแหน่งนั้น` : 'ยังไม่มีการเดิน'}
        </span>
      </div>

      {moves.length === 0 ? (
        <div className="rv-empty">
          <Square size={22} />
          <p>ยังไม่มีรายการเดินในเกมนี้ — เดินหมากบนกระดาน หรือนำเข้า PGN เพื่อเริ่มวิเคราะห์</p>
        </div>
      ) : (
        <div className="rv-moves" ref={listRef}>
          {pairs.map((pair) => {
            const wRv = pair.white ? moveReview(pair.white.idx) : undefined;
            const bRv = pair.black ? moveReview(pair.black.idx) : undefined;
            return (
              <div className="rv-move-row" key={pair.no}>
                <span className="rv-move-no">{pair.no}.</span>
                {[
                  { item: pair.white, rv: wRv },
                  { item: pair.black, rv: bRv },
                ].map(({ item, rv }, k) => {
                  if (!item) return <span key={k} className="rv-move-empty" />;
                  const isCurrent = item.idx === viewPly - 1;
                  return (
                    <button
                      key={k}
                      ref={isCurrent ? currentRef : undefined}
                      type="button"
                      className={`rv-move-btn ${isCurrent ? 'is-current' : ''}`}
                      onClick={() => onGoTo(item.idx + 1)}
                    >
                      <span className="rv-move-san">{item.san}</span>
                      {rv && (
                        <span
                          className="rv-q-badge"
                          style={{ color: QUALITY_META[rv.quality].color, background: QUALITY_META[rv.quality].bg }}
                          title={`${QUALITY_META[rv.quality].label} • โอกาสชนะ ${Math.round(rv.winBefore * 100)}% → ${Math.round(rv.winAfter * 100)}%`}
                        >
                          {QUALITY_META[rv.quality].short}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
