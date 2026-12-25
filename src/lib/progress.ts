import { LESSONS, MODULES, lessonsByModule } from '../data/lessons';
import type { Lesson } from '../data/lesson-types';
import { useSharedStore } from './storage';

export interface LessonProgress {
  /** Current step index (0-based). Equals steps.length when the lesson is completed. */
  step: number;
  completed: boolean;
  completedAt?: number;
  /** 0-based indices of steps that were actually finished. Optional for data saved by older versions. */
  completedSteps?: number[];
  /** Timestamp of the latest interaction, used to resume the most recent lesson. */
  updatedAt?: number;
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

/* ------------------------------------------------------------------ */
/*  Lesson progress helpers (per step, per lesson, per module)         */
/* ------------------------------------------------------------------ */

export type LessonStatus = 'not-started' | 'in-progress' | 'completed';

function clampInt(value: number, min: number, max: number): number {
  return Math.min(Math.max(Math.trunc(value), min), max);
}

export function lessonStatus(progress?: LessonProgress): LessonStatus {
  if (!progress) return 'not-started';
  if (progress.completed) return 'completed';
  if (progress.step > 0 || (progress.completedSteps?.length ?? 0) > 0 || typeof progress.updatedAt === 'number') {
    return 'in-progress';
  }
  return 'not-started';
}

/** 0-based indices of the steps the learner has finished (migrates older data that only stored `step`). */
export function lessonDoneStepIndices(lesson: Lesson, progress?: LessonProgress): number[] {
  const total = lesson.steps.length;
  if (!progress || total === 0) return [];
  if (progress.completed) return Array.from({ length: total }, (_, i) => i);
  if (Array.isArray(progress.completedSteps)) {
    const valid = progress.completedSteps.filter((i) => Number.isInteger(i) && i >= 0 && i < total);
    return Array.from(new Set(valid)).sort((a, b) => a - b);
  }
  // Older saved data only stored `step` (the current/furthest step index), so every earlier step was finished.
  const reached = clampInt(progress.step, 0, total);
  return Array.from({ length: reached }, (_, i) => i);
}

export interface LessonProgressInfo {
  lesson: Lesson;
  progress?: LessonProgress;
  status: LessonStatus;
  doneSteps: number[];
  doneCount: number;
  totalSteps: number;
  percent: number;
  /** 0-based step to show as the current position (0 for not-started and completed lessons). */
  currentStep: number;
}

export function getLessonProgressInfo(lesson: Lesson, progress?: LessonProgress): LessonProgressInfo {
  const totalSteps = lesson.steps.length;
  const status = lessonStatus(progress);
  const doneSteps = lessonDoneStepIndices(lesson, progress);
  const doneCount = doneSteps.length;
  let percent = 0;
  if (status === 'completed') percent = 100;
  else if (doneCount > 0 && totalSteps > 0) percent = Math.min(99, Math.round((doneCount / totalSteps) * 100));
  const currentStep =
    status === 'in-progress' ? clampInt(progress?.step ?? 0, 0, Math.max(0, totalSteps - 1)) : 0;
  return { lesson, progress, status, doneSteps, doneCount, totalSteps, percent, currentStep };
}

export function allLessonProgressInfo(map: LessonProgressMap): LessonProgressInfo[] {
  return LESSONS.map((lesson) => getLessonProgressInfo(lesson, map[lesson.id]));
}

export interface LessonOverviewStats {
  totalLessons: number;
  completedLessons: number;
  inProgressLessons: number;
  notStartedLessons: number;
  totalSteps: number;
  completedSteps: number;
  percent: number;
  started: boolean;
}

function summarizeInfos(infos: LessonProgressInfo[]): LessonOverviewStats {
  const totalLessons = infos.length;
  const completedLessons = infos.filter((i) => i.status === 'completed').length;
  const inProgressLessons = infos.filter((i) => i.status === 'in-progress').length;
  const totalSteps = infos.reduce((sum, i) => sum + i.totalSteps, 0);
  const completedSteps = infos.reduce(
    (sum, i) => sum + (i.status === 'completed' ? i.totalSteps : i.doneCount),
    0,
  );
  const rawPercent = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;
  const percent = totalLessons > 0 && completedLessons === totalLessons ? 100 : Math.min(99, rawPercent);
  return {
    totalLessons,
    completedLessons,
    inProgressLessons,
    notStartedLessons: totalLessons - completedLessons - inProgressLessons,
    totalSteps,
    completedSteps,
    percent,
    started: completedSteps > 0 || inProgressLessons > 0 || completedLessons > 0,
  };
}

export function summarizeLessonProgress(map: LessonProgressMap): LessonOverviewStats {
  return summarizeInfos(allLessonProgressInfo(map));
}

export interface ModuleProgressSummary extends LessonOverviewStats {
  name: string;
  description: string;
  icon: string;
  accent: string;
  lessons: LessonProgressInfo[];
}

export function moduleProgressSummaries(map: LessonProgressMap): ModuleProgressSummary[] {
  return MODULES.map((mod) => {
    const lessons = lessonsByModule(mod.name).map((lesson) => getLessonProgressInfo(lesson, map[lesson.id]));
    return { ...mod, lessons, ...summarizeInfos(lessons) };
  });
}

export interface ResumeTarget {
  lesson: Lesson;
  info: LessonProgressInfo;
  /** True when continuing a lesson that was started but not yet completed. */
  continuing: boolean;
}

/** Picks the most recently touched in-progress lesson, otherwise the next unfinished lesson. */
export function pickResumeTarget(map: LessonProgressMap): ResumeTarget {
  const infos = allLessonProgressInfo(map);
  const inProgress = infos.filter((i) => i.status === 'in-progress');
  if (inProgress.length > 0) {
    const mostRecent = [...inProgress].sort(
      (a, b) => (b.progress?.updatedAt ?? 0) - (a.progress?.updatedAt ?? 0),
    )[0];
    return { lesson: mostRecent.lesson, info: mostRecent, continuing: true };
  }
  const next = infos.find((i) => i.status !== 'completed') ?? infos[0];
  return { lesson: next.lesson, info: next, continuing: false };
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
