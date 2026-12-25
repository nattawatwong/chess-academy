import { Chess } from 'chess.js';
import { START_FEN } from '../lib/chess-utils';

export interface StepArrow {
  from: string;
  to: string;
  color?: string;
  width?: number;
}

export interface StepHighlight {
  square: string;
  kind: 'focus' | 'good' | 'bad' | 'warn';
}

interface StepBase {
  title: string;
  body?: string[];
  bullets?: string[];
  fen: string;
  orientation?: 'white' | 'black';
  arrows?: StepArrow[];
  highlights?: StepHighlight[];
  tip?: string;
}

export interface ReadStep extends StepBase {
  kind: 'read';
}

export interface MoveStep extends StepBase {
  kind: 'move';
  /** SAN moves. Even indices are played by the learner, odd indices are auto-replies. */
  line: string[];
  hint: string;
  success: string;
  fail?: string;
  /** Optional captions shown after each auto reply (indexed by ply). */
  captions?: Record<number, string>;
}

export interface QuizStep extends StepBase {
  kind: 'quiz';
  question: string;
  options: string[];
  answer: number;
  explain: string;
}

export type LessonStep = ReadStep | MoveStep | QuizStep;

export interface Lesson {
  id: string;
  title: string;
  subtitle: string;
  module: string;
  minutes: number;
  level: 'เริ่มต้น' | 'พื้นฐาน' | 'ปานกลาง';
  icon: string;
  intro: string;
  steps: LessonStep[];
}

/** Build a FEN by playing SAN moves from a starting position. */
export function fenAfter(moves: string[], from: string = START_FEN): string {
  const chess = new Chess(from);
  for (const san of moves) chess.move(san);
  return chess.fen();
}

export const GOLD = '#f0c56a';
export const GREEN = '#7fd3a8';
export const BLUE = '#7fb3f0';
