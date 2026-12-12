'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Sparkles,
  RotateCcw,
  Plus,
  Layers,
  Clock,
  Keyboard,
} from 'lucide-react';
import { Deck, Flashcard, RatingLevel } from '@/lib/types';
import {
  formatIntervalLabel,
  getSuggestedRating,
} from '@/lib/srs';
import Flashcard3D, { playWordAudio } from './Flashcard3D';

interface StudyViewProps {
  decks: Deck[];
  cards: Flashcard[];
  selectedDeckId: string;
  onSelectDeck: (deckId: string) => void;
  onRateCard: (cardId: string, rating: RatingLevel) => void;
  onEditCard: (card: Flashcard) => void;
  onOpenImport: () => void;
  isModalOpen: boolean;
}

type StudyMode = 'due' | 'all';

export default function StudyView({
  decks,
  cards,
  selectedDeckId,
  onSelectDeck,
  onRateCard,
  onEditCard,
  onOpenImport,
  isModalOpen,
}: StudyViewProps) {
  const [studyMode, setStudyMode] = useState<StudyMode>('due');
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [isFlipped, setIsFlipped] = useState(false);
  const [sessionStats, setSessionStats] = useState({
    unlearned: 0,
    somewhat: 0,
    mastered: 0,
  });
  const [initialQueueLength, setInitialQueueLength] = useState(0);

  const deckCards = useMemo(() => {
    if (selectedDeckId === 'ALL') return cards;
    return cards.filter((c) => c.deckId === selectedDeckId);
  }, [cards, selectedDeckId]);

  const dueCount = useMemo(() => {
    const now = Date.now();
    return deckCards.filter((c) => c.nextReviewAt <= now).length;
  }, [deckCards]);

  const startNewSession = useCallback(
    (mode: StudyMode = studyMode) => {
      const now = Date.now();
      const targetCards =
        mode === 'due'
          ? deckCards.filter((c) => c.nextReviewAt <= now)
          : deckCards;

      // Sort due cards so unlearned / older due cards appear first
      const sorted = [...targetCards].sort((a, b) => a.nextReviewAt - b.nextReviewAt);
      const ids = sorted.map((c) => c.id);

      setQueueIds(ids);
      setInitialQueueLength(ids.length);
      setIsFlipped(false);
      setSessionStats({ unlearned: 0, somewhat: 0, mastered: 0 });
    },
    [deckCards, studyMode]
  );

  // Rebuild session when deck or studyMode changes
  useEffect(() => {
    startNewSession(studyMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDeckId, studyMode]);

  // Keep queue in sync if cards were added or deleted externally
  useEffect(() => {
    const existingIdSet = new Set(deckCards.map((c) => c.id));
    setQueueIds((prev) => {
      const filtered = prev.filter((id) => existingIdSet.has(id));
      // If queue was empty before and new cards arrived in deck, seed them
      if (prev.length === 0 && deckCards.length > 0 && sessionStats.unlearned + sessionStats.somewhat + sessionStats.mastered === 0) {
        const now = Date.now();
        const eligible = studyMode === 'due' ? deckCards.filter((c) => c.nextReviewAt <= now) : deckCards;
        return eligible.map((c) => c.id);
      }
      return filtered;
    });
  }, [deckCards, studyMode, sessionStats]);

  const currentCardId = queueIds[0];
  const currentCard = useMemo(
    () => cards.find((c) => c.id === currentCardId) || null,
    [cards, currentCardId]
  );

  const handleRate = useCallback(
    (rating: RatingLevel) => {
      if (!currentCard) return;

      onRateCard(currentCard.id, rating);
      setSessionStats((prev) => ({
        ...prev,
        [rating]: prev[rating] + 1,
      }));
      setIsFlipped(false);

      setQueueIds((prev) => {
        const [, ...rest] = prev;
        if (rating === 'unlearned') {
          // Re-insert 2-3 slots ahead in the current session so the user reviews it again soon
          const insertIndex = Math.min(rest.length, 2);
          const nextQueue = [...rest];
          nextQueue.splice(insertIndex, 0, currentCard.id);
          return nextQueue;
        }
        return rest;
      });
    },
    [currentCard, onRateCard]
  );

  // Keyboard shortcuts: Space (flip), 1/2/3 (rate), A (audio)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isModalOpen || !currentCard) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.key === '1') {
        e.preventDefault();
        handleRate('unlearned');
      } else if (e.key === '2') {
        e.preventDefault();
        handleRate('somewhat');
      } else if (e.key === '3') {
        e.preventDefault();
        handleRate('mastered');
      } else if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        playWordAudio(currentCard.word, currentCard.audioUrl);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentCard, handleRate, isModalOpen]);

  const suggestedRating = currentCard ? getSuggestedRating(currentCard.cefr) : null;
  const completedCount = sessionStats.somewhat + sessionStats.mastered;
  const totalDenominator = Math.max(initialQueueLength, completedCount + queueIds.length, 1);
  const progressPercent = Math.min(100, Math.round((completedCount / totalDenominator) * 100));

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-6 sm:py-8 space-y-6">
      {/* Control Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#181b22] border border-stone-200/80 dark:border-stone-800 rounded-2xl p-3.5 shadow-sm">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 dark:text-stone-400 pl-1">
            <Layers className="w-4 h-4" />
            <span>Bộ thẻ:</span>
          </div>
          <select
            value={selectedDeckId}
            onChange={(e) => onSelectDeck(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">Tất cả bộ thẻ ({cards.length})</option>
            {decks.map((deck) => {
              const count = cards.filter((c) => c.deckId === deck.id).length;
              return (
                <option key={deck.id} value={deck.id}>
                  {deck.name} ({count})
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex items-center gap-1.5 bg-stone-100 dark:bg-stone-900 p-1 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setStudyMode('due')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              studyMode === 'due'
                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Đến hạn ({dueCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setStudyMode('all')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              studyMode === 'all'
                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
            }`}
          >
            <span>Ôn toàn bộ ({deckCards.length})</span>
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      {deckCards.length > 0 && (
        <div className="space-y-1.5 max-w-2xl mx-auto">
          <div className="flex items-center justify-between text-xs font-medium text-stone-500 dark:text-stone-400">
            <span>
              Còn lại trong lượt: <strong className="text-stone-800 dark:text-stone-200">{queueIds.length}</strong> thẻ
            </span>
            <span>Tiến độ: {progressPercent}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-stone-200/80 dark:bg-stone-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Main Flashcard Stage or Empty/Completion State */}
      {deckCards.length === 0 ? (
        <div className="max-w-2xl mx-auto rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200 dark:border-stone-800 p-10 text-center space-y-4 shadow-sm">
          <p className="text-lg font-bold text-stone-800 dark:text-stone-100">
            Bộ thẻ này chưa có từ vựng nào
          </p>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Hãy dán danh sách từ hoặc tải file .docx / .txt để web tự động tạo thẻ và tra Cambridge Dictionary cho bạn.
          </p>
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm từ hàng loạt ngay</span>
          </button>
        </div>
      ) : !currentCard ? (
        <div className="max-w-2xl mx-auto rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200 dark:border-stone-800 p-8 sm:p-10 text-center space-y-5 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-2xl font-bold text-stone-900 dark:text-stone-50">
              Hoàn thành lượt ôn tập!
            </h3>
            <p className="mt-1.5 text-sm text-stone-500 dark:text-stone-400">
              {studyMode === 'due'
                ? 'Không còn thẻ nào đến hạn ôn tập lúc này.'
                : 'Bạn đã đi qua toàn bộ thẻ trong bộ thẻ này.'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 max-w-md mx-auto pt-2">
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-900/40 p-3">
              <div className="text-xl font-bold text-rose-600 dark:text-rose-400">
                {sessionStats.unlearned}
              </div>
              <div className="text-xs text-stone-600 dark:text-stone-400">Lượt chưa thuộc</div>
            </div>
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-100 dark:border-amber-900/40 p-3">
              <div className="text-xl font-bold text-amber-600 dark:text-amber-400">
                {sessionStats.somewhat}
              </div>
              <div className="text-xs text-stone-600 dark:text-stone-400">Tạm nhớ</div>
            </div>
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/40 p-3">
              <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {sessionStats.mastered}
              </div>
              <div className="text-xs text-stone-600 dark:text-stone-400">Đã thuộc</div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 flex-wrap pt-2">
            <button
              type="button"
              onClick={() => {
                if (studyMode === 'due') {
                  setStudyMode('all');
                } else {
                  startNewSession('all');
                }
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white dark:bg-indigo-600 dark:hover:bg-indigo-500 text-sm font-semibold shadow-sm"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Học lại toàn bộ bộ thẻ</span>
            </button>

            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm từ mới</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* 3D NotebookLM Flashcard */}
          <Flashcard3D
            card={currentCard}
            isFlipped={isFlipped}
            onFlip={() => setIsFlipped((prev) => !prev)}
            onEdit={onEditCard}
          />

          {/* 3 Rating Buttons (ALWAYS visible below the card for fast-pass workflow) */}
          <div className="max-w-2xl mx-auto space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* 1: Chưa thuộc */}
              <RatingButton
                shortcut="1"
                label="Chưa thuộc"
                sublabel={formatIntervalLabel(currentCard, 'unlearned')}
                isSuggested={suggestedRating === 'unlearned'}
                cefr={currentCard.cefr}
                tone="rose"
                onClick={() => handleRate('unlearned')}
              />

              {/* 2: Tạm nhớ */}
              <RatingButton
                shortcut="2"
                label="Tạm nhớ"
                sublabel={`Ôn lại sau ${formatIntervalLabel(currentCard, 'somewhat')}`}
                isSuggested={suggestedRating === 'somewhat'}
                cefr={currentCard.cefr}
                tone="amber"
                onClick={() => handleRate('somewhat')}
              />

              {/* 3: Đã thuộc */}
              <RatingButton
                shortcut="3"
                label="Đã thuộc"
                sublabel={`Ôn lại sau ${formatIntervalLabel(currentCard, 'mastered')}`}
                isSuggested={suggestedRating === 'mastered'}
                cefr={currentCard.cefr}
                tone="emerald"
                onClick={() => handleRate('mastered')}
              />
            </div>

            <div className="flex items-center justify-center gap-4 text-[11px] text-stone-400 dark:text-stone-500 pt-1">
              <span className="inline-flex items-center gap-1">
                <Keyboard className="w-3.5 h-3.5" />
                Phím tắt: <strong>Space</strong> lật thẻ • <strong>1 / 2 / 3</strong> chọn mức • <strong>A</strong> nghe phát âm
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface RatingButtonProps {
  shortcut: string;
  label: string;
  sublabel: string;
  isSuggested: boolean;
  cefr: string;
  tone: 'rose' | 'amber' | 'emerald';
  onClick: () => void;
}

function RatingButton({
  shortcut,
  label,
  sublabel,
  isSuggested,
  cefr,
  tone,
  onClick,
}: RatingButtonProps) {
  const toneStyles = {
    rose: {
      base: 'border-rose-200/90 hover:border-rose-400 bg-white hover:bg-rose-50/70 dark:bg-[#181b22] dark:border-rose-900/50 dark:hover:border-rose-700 dark:hover:bg-rose-950/30',
      ring: 'ring-2 ring-rose-500/80 border-rose-400 bg-rose-50/60 dark:bg-rose-950/35 dark:border-rose-600',
      title: 'text-rose-700 dark:text-rose-300',
      badge: 'bg-rose-600 text-white',
    },
    amber: {
      base: 'border-amber-200/90 hover:border-amber-400 bg-white hover:bg-amber-50/70 dark:bg-[#181b22] dark:border-amber-900/50 dark:hover:border-amber-700 dark:hover:bg-amber-950/30',
      ring: 'ring-2 ring-amber-500/80 border-amber-400 bg-amber-50/60 dark:bg-amber-950/35 dark:border-amber-600',
      title: 'text-amber-700 dark:text-amber-300',
      badge: 'bg-amber-600 text-white',
    },
    emerald: {
      base: 'border-emerald-200/90 hover:border-emerald-400 bg-white hover:bg-emerald-50/70 dark:bg-[#181b22] dark:border-emerald-900/50 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/30',
      ring: 'ring-2 ring-emerald-500/80 border-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/35 dark:border-emerald-600',
      title: 'text-emerald-700 dark:text-emerald-300',
      badge: 'bg-emerald-600 text-white',
    },
  }[tone];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex flex-col items-start justify-center rounded-2xl border p-3.5 sm:p-4 text-left transition-all active:scale-[0.98] shadow-sm ${
        isSuggested ? toneStyles.ring : toneStyles.base
      }`}
    >
      {isSuggested && (
        <span
          className={`absolute -top-2.5 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shadow-sm ${toneStyles.badge}`}
        >
          <Sparkles className="w-2.5 h-2.5" />
          Gợi ý ({cefr})
        </span>
      )}

      <div className="flex items-center justify-between w-full gap-2">
        <span className={`text-sm sm:text-base font-bold ${toneStyles.title}`}>{label}</span>
        <span className="px-1.5 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400">
          {shortcut}
        </span>
      </div>
      <span className="mt-1 text-xs text-stone-500 dark:text-stone-400">{sublabel}</span>
    </button>
  );
}
