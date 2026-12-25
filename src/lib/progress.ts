import { useSharedStore } from './storage';

export interface LessonProgress {
  /** Furthest step index the learner has reached (0-based). */
  step: number;
  completed: boolean;
  completedAt?: number;
}

export type LessonProgressMap = Record<string, LessonProgress>;

const EMPTY_LESSON_PROGRESS: LessonProgressMap = {};
export const LESSON_PROGRESS_KEY = 'lesson-progress';

export function useLessonProgress() {
  return useSharedStore<LessonProgressMap>(LESSON_PROGRESS_KEY, EMPTY_LESSON_PROGRESS);
}

export function completedLessonCount(map: LessonProgressMap): number {
  return Object.values(map).filter((p) => p.completed).length;
}

export interface PuzzleRecord {
  solved: boolean;
  solvedAt?: number;
  hints?: number;
  failed?: number;
}

export type PuzzleProgressMap = Record<string, PuzzleRecord>;

const EMPTY_PUZZLE_PROGRESS: PuzzleProgressMap = {};
export const PUZZLE_PROGRESS_KEY = 'puzzle-progress';

export function usePuzzleProgress() {
  return useSharedStore<PuzzleProgressMap>(PUZZLE_PROGRESS_KEY, EMPTY_PUZZLE_PROGRESS);
}

export function solvedPuzzleCount(map: PuzzleProgressMap): number {
  return Object.values(map).filter((p) => p.solved).length;
}

export interface PlayStats {
  games: number;
  wins: number;
  draws: number;
  losses: number;
}

const EMPTY_PLAY_STATS: PlayStats = { games: 0, wins: 0, draws: 0, losses: 0 };
export const PLAY_STATS_KEY = 'play-stats';

export function usePlayStats() {
  return useSharedStore<PlayStats>(PLAY_STATS_KEY, EMPTY_PLAY_STATS);
}

/** sessionStorage bridge: PlayPage → AnalysisPage */
export const PENDING_ANALYSIS_KEY = 'chess-academy:pending-analysis';

export interface PendingAnalysis {
  pgn: string;
  playerColor?: 'w' | 'b';
  label?: string;
}

export function setPendingAnalysis(payload: PendingAnalysis) {
  try {
    window.sessionStorage.setItem(PENDING_ANALYSIS_KEY, JSON.stringify(payload));
  } catch {
    /* ignore */
  }
}

export function takePendingAnalysis(): PendingAnalysis | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_ANALYSIS_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_ANALYSIS_KEY);
    return JSON.parse(raw) as PendingAnalysis;
  } catch {
    return null;
  }
}
