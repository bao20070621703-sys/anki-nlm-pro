import { CefrLevel, Flashcard, RatingLevel } from './types';

const DAY_MS = 86_400_000;
const TEN_MINUTES_MS = 10 * 60 * 1000;

/**
 * Returns the suggested rating level based on CEFR difficulty:
 * - A1 / A2 / B1 (< B2): 'mastered' (Đã thuộc)
 * - B2 / C1: 'somewhat' (Tạm nhớ)
 * - C2 / C2+ (> C1): 'unlearned' (Chưa thuộc)
 */
export function getSuggestedRating(cefr: CefrLevel): RatingLevel | null {
  switch (cefr) {
    case 'A1':
    case 'A2':
    case 'B1':
      return 'mastered';
    case 'B2':
    case 'C1':
      return 'somewhat';
    case 'C2':
    case 'C2+':
      return 'unlearned';
    default:
      return null;
  }
}

export function getNextIntervalDays(card: Pick<Flashcard, 'intervalDays'>, rating: RatingLevel): number {
  if (rating === 'unlearned') {
    return 0;
  }
  if (rating === 'somewhat') {
    return card.intervalDays < 1 ? 1 : Math.max(1, Math.round(card.intervalDays * 1.4));
  }
  return card.intervalDays < 1 ? 4 : Math.max(4, Math.round(card.intervalDays * 2.3));
}

export function calculateNextReview(
  card: Flashcard,
  rating: RatingLevel,
  now: number = Date.now()
): Partial<Flashcard> {
  if (rating === 'unlearned') {
    return {
      rating,
      intervalDays: 0,
      easeFactor: Math.max(1.3, card.easeFactor - 0.15),
      repetitions: 0,
      nextReviewAt: now + TEN_MINUTES_MS,
      updatedAt: now,
    };
  }

  const intervalDays = getNextIntervalDays(card, rating);
  const easeDelta = rating === 'mastered' ? 0.1 : -0.02;

  return {
    rating,
    intervalDays,
    easeFactor: Math.min(3.5, Math.max(1.3, Number((card.easeFactor + easeDelta).toFixed(2)))),
    repetitions: card.repetitions + 1,
    nextReviewAt: now + intervalDays * DAY_MS,
    updatedAt: now,
  };
}

export function formatIntervalLabel(card: Pick<Flashcard, 'intervalDays'>, rating: RatingLevel): string {
  if (rating === 'unlearned') {
    return 'Lặp lại ngay';
  }
  const days = getNextIntervalDays(card, rating);
  if (days === 1) return '1 ngày';
  return `${days} ngày`;
}

export function getCefrBadgeClasses(cefr: CefrLevel): string {
  switch (cefr) {
    case 'A1':
    case 'A2':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60';
    case 'B1':
      return 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/60';
    case 'B2':
      return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60';
    case 'C1':
      return 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/60';
    case 'C2':
    case 'C2+':
      return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60';
    default:
      return 'bg-stone-100 text-stone-600 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700';
  }
}
