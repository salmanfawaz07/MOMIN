export type DhikrCounterProgress = {
  count: number;
  target: number | null;
};

export function incrementDhikrCount(progress: DhikrCounterProgress): DhikrCounterProgress {
  return { ...progress, count: progress.count + 1 };
}

export function undoDhikrCount(progress: DhikrCounterProgress): DhikrCounterProgress {
  return { ...progress, count: Math.max(0, progress.count - 1) };
}

export function resetDhikrCount(progress: DhikrCounterProgress): DhikrCounterProgress {
  return { ...progress, count: 0 };
}

export function isDhikrTargetReached(progress: DhikrCounterProgress): boolean {
  return progress.target !== null && progress.count >= progress.target;
}

export function dhikrProgressPercent(progress: DhikrCounterProgress): number {
  if (progress.target === null) return 0;
  return Math.min(100, (progress.count / progress.target) * 100);
}

export function activeDhikrBead(count: number, beadCount: number): number {
  if (beadCount < 1) return -1;
  return count % beadCount;
}

export function tasbihBeadPositions(beadCount: number): Array<{ x: number; y: number }> {
  if (beadCount < 1) return [];
  return Array.from({ length: beadCount }, (_, index) => {
    const angle = (200 + (140 * index) / Math.max(1, beadCount - 1)) * (Math.PI / 180);
    return {
      x: 180 + 150 * Math.cos(angle),
      y: 8 - 150 * Math.sin(angle),
    };
  });
}
