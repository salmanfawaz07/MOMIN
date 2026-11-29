import { Activity, Apple, Bed, BookOpen, Brain, Coffee, Droplet, Dumbbell, Footprints, Heart, Leaf, Moon, Music, Pencil, Sun, Target, Timer, Utensils, Wallet, Wind, type LucideIcon } from 'lucide-react';
/** Habit icon picker set (purely visual options; no content is authored here). */
export const HABIT_ICONS: Record<string, LucideIcon> = { activity: Activity, apple: Apple, bed: Bed, book: BookOpen, brain: Brain, coffee: Coffee, droplet: Droplet, dumbbell: Dumbbell, footprints: Footprints, heart: Heart, leaf: Leaf, moon: Moon, music: Music, pencil: Pencil, sun: Sun, target: Target, timer: Timer, utensils: Utensils, wallet: Wallet, wind: Wind };
export function HabitIcon({ name, className }: { name: string | null; className?: string }) {
  const I = (name && HABIT_ICONS[name]) || Target;
  return <I className={className} aria-hidden />;
}
