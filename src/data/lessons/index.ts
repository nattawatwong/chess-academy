import type { Lesson } from '../lesson-types';
import { lesson01 } from './l01';
import { lesson02 } from './l02';
import { lesson03 } from './l03';
import { lesson04 } from './l04';
import { lesson05 } from './l05';
import { lesson06 } from './l06';
import { lesson07 } from './l07';
import { lesson08 } from './l08';
import { lesson09 } from './l09';
import { lesson10 } from './l10';
import { lesson11 } from './l11';

export const LESSONS: Lesson[] = [
  lesson01,
  lesson02,
  lesson03,
  lesson04,
  lesson05,
  lesson06,
  lesson07,
  lesson08,
  lesson09,
  lesson10,
  lesson11,
];

export interface ModuleInfo {
  name: string;
  description: string;
  icon: string;
  accent: string;
}

export const MODULES: ModuleInfo[] = [
  {
    name: 'พื้นฐานที่ต้องรู้',
    description: 'กระดาน ตัวหมาก กติกา และจุดจบของเกม — ครบทุกอย่างที่คนเริ่มเล่นต้องรู้',
    icon: 'book',
    accent: '#74c39a',
  },
  {
    name: 'แทกติกและกลยุทธ์',
    description: 'หลักการเปิดเกม แทกติกทำลายคู่ต่อสู้ และแบบแผนรุกจนที่ต้องจำให้ขึ้นใจ',
    icon: 'zap',
    accent: '#e0b15e',
  },
  {
    name: 'ลงสนามจริง',
    description: 'เกมสิ้นสุดและแผนในเกมกลาง — สิ่งที่ทำให้คุณปิดเกมได้จริงเมื่อลงเล่น',
    icon: 'flag',
    accent: '#76aeea',
  },
];

export function getLesson(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id);
}

export function getLessonIndex(id: string): number {
  return LESSONS.findIndex((l) => l.id === id);
}

export function lessonsByModule(moduleName: string): Lesson[] {
  return LESSONS.filter((l) => l.module === moduleName);
}

export function nextLesson(id: string): Lesson | undefined {
  const idx = getLessonIndex(id);
  return idx >= 0 ? LESSONS[idx + 1] : undefined;
}

export function prevLesson(id: string): Lesson | undefined {
  const idx = getLessonIndex(id);
  return idx > 0 ? LESSONS[idx - 1] : undefined;
}

/** Total number of steps across all lessons. */
export const TOTAL_LESSON_STEPS = LESSONS.reduce((sum, l) => sum + l.steps.length, 0);
