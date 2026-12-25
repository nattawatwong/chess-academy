import {
  BookOpen,
  Calculator,
  Compass,
  Crown,
  Flag,
  Footprints,
  LayoutGrid,
  Lightbulb,
  Repeat,
  Shield,
  Target,
  Zap,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  grid: LayoutGrid,
  footprints: Footprints,
  crown: Crown,
  repeat: Repeat,
  shield: Shield,
  compass: Compass,
  zap: Zap,
  calculator: Calculator,
  target: Target,
  flag: Flag,
  lightbulb: Lightbulb,
  book: BookOpen,
};

export function LessonIcon({ name, size = 18 }: { name: string; size?: number }) {
  const Icon = ICONS[name] ?? BookOpen;
  return <Icon size={size} strokeWidth={2.1} />;
}
