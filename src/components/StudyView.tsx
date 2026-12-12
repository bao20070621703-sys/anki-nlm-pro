'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Sparkles,
  RotateCcw,
  Plus,
  Layers,
  Keyboard,
  TrendingUp,
  ArrowRight,
  Tag,
  Repeat,
  Lock,
  LogIn,
} from 'lucide-react';
import {
  AppLanguage,
  DailyStudyLog,
  EntryType,
  Flashcard,
  RatingLevel,
  Topic,
  TurnBonusOption,
} from '@/lib/types';
import { formatIntervalLabel, getCefrBadgeClasses, getSuggestedRating } from '@/lib/srs';
import { getEntryTypeBadgeClasses, UI_TEXT } from '@/lib/i18n';
import { getTopicName } from '@/lib/topics';
import Flashcard3D, { playWordAudio } from './Flashcard3D';
import DailyProgressBoard from './DailyProgressBoard';

interface StudyViewProps {
  topics: Topic[];
  cards: Flashcard[];
  dailyLogs: Record<string, DailyStudyLog>;
  lang: AppLanguage;
  isGuest: boolean;
  selectedTopicId: string;
  onSelectTopic: (topicId: string) => void;
  onRateCard: (cardId: string, rating: RatingLevel) => void;
  onEditCard: (card: Flashcard) => void;
  onOpenImport: () => void;
  onPromptSignIn: () => void;
  isModalOpen: boolean;
}

const TURN_BONUS_OPTIONS: TurnBonusOption[] = [0, 10, 20, 30, 40, 50];

interface CardSessionRecord {
  cardId: string;
  word: string;
  entryType: EntryType;
  cefr: Flashcard['cefr'];
  previousRating: RatingLevel | null;
  ratings: RatingLevel[];
}

function ratingScore(r: RatingLevel | null): number {
  if (r === 'mastered') return 3;
  if (r === 'somewhat') return 2;
  if (r === 'unlearned') return 1;
  return 0;
}

function pickNextWeightedCardId(
  pool: Flashcard[],
  history: Record<string, CardSessionRecord>,
  lastCardId: string
): string | null {
  if (pool.length === 0) return null;
  if (pool.length === 1) return pool[0].id;

  const candidates = pool.filter((c) => c.id !== lastCardId);
  const weighted: { id: string; weight: number }[] = candidates.map((c) => {
    const rec = history[c.id];
    const latestRating = rec?.ratings[rec.ratings.length - 1] ?? c.rating;
    let weight = 2;
    if (latestRating === 'unlearned') weight = 6;
    else if (latestRating === 'somewhat') weight = 3;
    else if (latestRating === 'mastered') weight = 1;
    return { id: c.id, weight };
  });

  const totalWeight = weighted.reduce((sum, w) => sum + w.weight, 0);
  let rand = Math.random() * totalWeight;
  for (const item of weighted) {
    rand -= item.weight;
    if (rand <= 0) return item.id;
  }
  return candidates[0].id;
}

export default function StudyView({
  topics,
  cards,
  dailyLogs,
  lang,
  isGuest,
  selectedTopicId,
  onSelectTopic,
  onRateCard,
  onEditCard,
  onOpenImport,
  onPromptSignIn,
  isModalOpen,
}: StudyViewProps) {
  const t = UI_TEXT[lang];

  const [entryTypeFilter, setEntryTypeFilter] = useState<'ALL' | EntryType>('ALL');
  const [turnBonus, setTurnBonus] = useState<TurnBonusOption>(0);

  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [completedTurns, setCompletedTurns] = useState(0);
  const [targetTurns, setTargetTurns] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [sessionComplete, setSessionComplete] = useState(false);

  const [sessionHistory, setSessionHistory] = useState<Record<string, CardSessionRecord>>({});
  const [sessionStats, setSessionStats] = useState({
    unlearned: 0,
    somewhat: 0,
    mastered: 0,
  });

  const scopeCards = useMemo(() => {
    return cards.filter((c) => {
      if (selectedTopicId !== 'ALL' && c.topicId !== selectedTopicId) return false;
      if (entryTypeFilter !== 'ALL' && c.entryType !== entryTypeFilter) return false;
      return true;
    });
  }, [cards, selectedTopicId, entryTypeFilter]);

  const startNewSession = useCallback(
    (bonus: TurnBonusOption = turnBonus) => {
      const sorted = [...scopeCards].sort((a, b) => ratingScore(a.rating) - ratingScore(b.rating));
      const ids = sorted.map((c) => c.id);
      const total = ids.length > 0 ? ids.length + bonus : 0;

      setQueueIds(ids);
      setCompletedTurns(0);
      setTargetTurns(total);
      setIsFlipped(false);
      setSessionComplete(false);
      setSessionHistory({});
      setSessionStats({ unlearned: 0, somewhat: 0, mastered: 0 });
    },
    [scopeCards, turnBonus]
  );

  // Rebuild session whenever topic, entryType filter, or turnBonus changes
  useEffect(() => {
    startNewSession(turnBonus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTopicId, entryTypeFilter, turnBonus]);

  // Sync queue if cards were added or removed externally while session hasn't started
  useEffect(() => {
    const idSet = new Set(scopeCards.map((c) => c.id));
    setQueueIds((prev) => {
      const filtered = prev.filter((id) => idSet.has(id));
      if (filtered.length === 0 && scopeCards.length > 0 && completedTurns === 0 && !sessionComplete) {
        setTargetTurns(scopeCards.length + turnBonus);
        return scopeCards.map((c) => c.id);
      }
      return filtered;
    });
  }, [scopeCards, completedTurns, sessionComplete, turnBonus]);

  const currentCardId = queueIds[0];
  const currentCard = useMemo(
    () => (!sessionComplete ? cards.find((c) => c.id === currentCardId) || null : null),
    [cards, currentCardId, sessionComplete]
  );

  const handleRate = useCallback(
    (rating: RatingLevel) => {
      if (!currentCard || sessionComplete) return;

      onRateCard(currentCard.id, rating);

      const nextHistory: Record<string, CardSessionRecord> = {
        ...sessionHistory,
        [currentCard.id]: sessionHistory[currentCard.id]
          ? {
              ...sessionHistory[currentCard.id],
              ratings: [...sessionHistory[currentCard.id].ratings, rating],
            }
          : {
              cardId: currentCard.id,
              word: currentCard.word,
              entryType: currentCard.entryType,
              cefr: currentCard.cefr,
              previousRating: currentCard.rating,
              ratings: [rating],
            },
      };

      setSessionHistory(nextHistory);
      setSessionStats((prev) => ({
        ...prev,
        [rating]: prev[rating] + 1,
      }));
      setIsFlipped(false);

      const nextCompleted = completedTurns + 1;
      setCompletedTurns(nextCompleted);

      // In Full Set (bonus === 0), if user marks "unlearned" we add 1 extra turn to reinforce weak words
      let nextTarget = targetTurns;
      if (turnBonus === 0 && rating === 'unlearned') {
        nextTarget = targetTurns + 1;
        setTargetTurns(nextTarget);
      }

      if (nextCompleted >= nextTarget) {
        setQueueIds([]);
        setSessionComplete(true);
        return;
      }

      setQueueIds((prev) => {
        const [, ...rest] = prev;
        const nextQueue = [...rest];

        if (rating === 'unlearned' && scopeCards.length > 1) {
          const insertIdx = Math.min(nextQueue.length, 2);
          nextQueue.splice(insertIdx, 0, currentCard.id);
        }

        // If queue is empty before reaching targetTurns, pick the next difficulty-weighted card
        if (nextQueue.length === 0) {
          const picked = pickNextWeightedCardId(scopeCards, nextHistory, currentCard.id);
          if (picked) nextQueue.push(picked);
        }

        return nextQueue;
      });
    },
    [
      currentCard,
      sessionComplete,
      onRateCard,
      sessionHistory,
      completedTurns,
      targetTurns,
      turnBonus,
      scopeCards,
    ]
  );

  // Keyboard shortcuts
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
  const effectiveTarget = Math.max(targetTurns, 1);
  const progressPercent = Math.min(100, Math.round((completedTurns / effectiveTarget) * 100));

  const reportItems = useMemo(() => {
    return Object.values(sessionHistory).map((rec) => {
      const firstInSession = rec.ratings[0];
      const finalInSession = rec.ratings[rec.ratings.length - 1];
      const baseline = rec.previousRating ?? firstInSession;
      const delta = ratingScore(finalInSession) - ratingScore(baseline);

      let status: 'improved' | 'mastered' | 'steady' | 'needs_work' = 'steady';
      if (delta > 0 || (rec.ratings.length > 1 && ratingScore(finalInSession) > ratingScore(firstInSession))) {
        status = 'improved';
      } else if (finalInSession === 'mastered') {
        status = 'mastered';
      } else if (finalInSession === 'unlearned' || delta < 0) {
        status = 'needs_work';
      }

      return { ...rec, status };
    });
  }, [sessionHistory]);

  const improvedCount = reportItems.filter(
    (item) => item.status === 'improved' || item.status === 'mastered'
  ).length;

  const currentTopicObj = currentCard
    ? topics.find((tp) => tp.id === currentCard.topicId)
    : undefined;

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-6 sm:py-8 space-y-6">
      {/* Control Bar: Topic + Entry Type + Scalable Turn Selector */}
      <div className="bg-white dark:bg-[#181b22] border border-stone-200/80 dark:border-stone-800 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Topic Selector */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 dark:text-stone-400">
              <Layers className="w-4 h-4" />
              {t.topicLabel}
            </span>
            <select
              value={selectedTopicId}
              onChange={(e) => onSelectTopic(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="ALL">
                {t.allTopics} ({cards.length})
              </option>
              {topics.map((topic) => {
                const count = cards.filter((c) => c.topicId === topic.id).length;
                return (
                  <option key={topic.id} value={topic.id}>
                    {getTopicName(topic, lang)} ({count})
                  </option>
                );
              })}
            </select>

            {/* Entry Type Filter */}
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 dark:text-stone-400 ml-1">
              <Tag className="w-3.5 h-3.5" />
              {t.entryTypeLabel}
            </span>
            <select
              value={entryTypeFilter}
              onChange={(e) => setEntryTypeFilter(e.target.value as 'ALL' | EntryType)}
              className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="ALL">{t.allTypes}</option>
              <option value="word">{t.entryTypes.word}</option>
              <option value="phrasal_verb">{t.entryTypes.phrasal_verb}</option>
              <option value="idiom">{t.entryTypes.idiom}</option>
              <option value="phrase">{t.entryTypes.phrase}</option>
            </select>
          </div>
        </div>

        {/* Turn Scale Picker: Full Set -> +10 / +20 / +30 / +40 / +50 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2.5 border-t border-stone-100 dark:border-stone-800/80">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 dark:text-stone-300">
            <Repeat className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            <span>{t.turnScaleLabel}</span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {TURN_BONUS_OPTIONS.map((bonus) => {
              const totalPreview = scopeCards.length > 0 ? scopeCards.length + bonus : 0;
              const isActive = turnBonus === bonus;
              return (
                <button
                  key={bonus}
                  type="button"
                  onClick={() => setTurnBonus(bonus)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all border ${
                    isActive
                      ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                      : 'bg-stone-50 dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:border-teal-500'
                  }`}
                >
                  {bonus === 0 ? `${t.fullSet} (${totalPreview})` : `+${bonus} (${totalPreview})`}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Turn Progress Bar */}
      {scopeCards.length > 0 && !sessionComplete && (
        <div className="space-y-1.5 max-w-2xl mx-auto">
          <div className="flex items-center justify-between text-xs font-medium text-stone-600 dark:text-stone-300">
            <span>
              {t.turnProgress}{' '}
              <strong className="text-stone-900 dark:text-stone-100">
                {Math.min(completedTurns + 1, effectiveTarget)} / {effectiveTarget}
              </strong>{' '}
              ({Object.keys(sessionHistory).length} {t.uniqueWordsStudied})
            </span>
            <span>{progressPercent}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-stone-200/80 dark:bg-stone-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-teal-600 dark:bg-teal-500 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Main Stage: Empty / Session Report / Active Flashcard */}
      {scopeCards.length === 0 ? (
        <div className="max-w-2xl mx-auto rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200 dark:border-stone-800 p-10 text-center space-y-4 shadow-sm">
          <p className="text-lg font-bold text-stone-800 dark:text-stone-100">{t.emptyTopicTitle}</p>
          <p className="text-sm text-stone-500 dark:text-stone-400">{t.emptyTopicDesc}</p>
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-sm font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addBulkBtn}</span>
          </button>
        </div>
      ) : sessionComplete || !currentCard ? (
        /* END-OF-SESSION DETAILED PROGRESS REPORT */
        <div className="max-w-2xl mx-auto rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200 dark:border-stone-800 p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-2xl font-bold text-stone-900 dark:text-stone-50">
              {t.sessionDoneTitle}
            </h3>
            <p className="text-sm text-stone-500 dark:text-stone-400">{t.sessionDoneSub}</p>
          </div>

          {/* Summary KPIs */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/40 p-3 text-center">
              <div className="text-xl font-bold text-indigo-600 dark:text-indigo-400">
                {completedTurns}
              </div>
              <div className="text-xs text-stone-600 dark:text-stone-400">{t.statTotalTurns}</div>
            </div>
            <div className="rounded-2xl bg-stone-50 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 p-3 text-center">
              <div className="text-xl font-bold text-stone-800 dark:text-stone-100">
                {reportItems.length}
              </div>
              <div className="text-xs text-stone-600 dark:text-stone-400">{t.statUniqueWords}</div>
            </div>
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/40 p-3 text-center">
              <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {improvedCount}/{reportItems.length}
              </div>
              <div className="text-xs text-stone-600 dark:text-stone-400">{t.statImproved}</div>
            </div>
          </div>

          {/* Rating counts */}
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/30 py-2 px-3 text-rose-700 dark:text-rose-300 font-semibold">
              {t.rateUnlearned}: {sessionStats.unlearned}
            </div>
            <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 py-2 px-3 text-amber-700 dark:text-amber-300 font-semibold">
              {t.rateSomewhat}: {sessionStats.somewhat}
            </div>
            <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 py-2 px-3 text-emerald-700 dark:text-emerald-300 font-semibold">
              {t.rateMastered}: {sessionStats.mastered}
            </div>
          </div>

          {/* Per-Word Progress Breakdown */}
          {reportItems.length > 0 && (
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
              <div className="grid grid-cols-12 gap-2 px-4 py-2.5 bg-stone-100/80 dark:bg-stone-900 text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                <div className="col-span-4">{t.reportWordCol}</div>
                <div className="col-span-5">{t.reportHistoryCol}</div>
                <div className="col-span-3 text-right">{t.reportProgressCol}</div>
              </div>
              <div className="divide-y divide-stone-100 dark:divide-stone-800 max-h-72 overflow-y-auto">
                {reportItems.map((item) => {
                  const statusBadge = {
                    improved: {
                      text: t.progressImproved,
                      cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
                    },
                    mastered: {
                      text: t.progressMastered,
                      cls: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
                    },
                    steady: {
                      text: t.progressSteady,
                      cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
                    },
                    needs_work: {
                      text: t.progressNeedsWork,
                      cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
                    },
                  }[item.status];

                  return (
                    <div
                      key={item.cardId}
                      className="grid grid-cols-12 gap-2 px-4 py-2.5 items-center text-xs bg-white dark:bg-[#181b22]"
                    >
                      <div className="col-span-4 min-w-0">
                        <div className="font-bold text-stone-900 dark:text-stone-100 truncate">
                          {item.word}
                        </div>
                        <div className="flex items-center gap-1 mt-0.5">
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-semibold border ${getEntryTypeBadgeClasses(
                              item.entryType
                            )}`}
                          >
                            {t.entryTypes[item.entryType]}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-bold border ${getCefrBadgeClasses(
                              item.cefr
                            )}`}
                          >
                            {item.cefr}
                          </span>
                        </div>
                      </div>

                      <div className="col-span-5 flex items-center gap-1 flex-wrap">
                        {item.ratings.map((r, idx) => (
                          <React.Fragment key={idx}>
                            {idx > 0 && <ArrowRight className="w-3 h-3 text-stone-400 shrink-0" />}
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
                                r === 'mastered'
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : r === 'somewhat'
                                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              }`}
                            >
                              {t.ratings[r]}
                            </span>
                          </React.Fragment>
                        ))}
                      </div>

                      <div className="col-span-3 flex justify-end">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadge.cls}`}
                        >
                          {item.status === 'improved' && <TrendingUp className="w-3 h-3" />}
                          {statusBadge.text}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-center gap-3 flex-wrap pt-2">
            <button
              type="button"
              onClick={() => startNewSession(turnBonus)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white dark:bg-indigo-600 dark:hover:bg-indigo-500 text-sm font-semibold shadow-sm"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.studyAgainBtn}</span>
            </button>
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addMoreWordsBtn}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* 3D NotebookLM Flashcard */}
          <Flashcard3D
            card={currentCard}
            topicName={currentTopicObj ? getTopicName(currentTopicObj, lang) : undefined}
            lang={lang}
            isFlipped={isFlipped}
            onFlip={() => setIsFlipped((prev) => !prev)}
            onEdit={onEditCard}
          />

          {/* 3 Rating Buttons ALWAYS visible below the card */}
          <div className="max-w-2xl mx-auto space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <RatingButton
                shortcut="1"
                label={t.rateUnlearned}
                sublabel={t.repeatSoon}
                isSuggested={suggestedRating === 'unlearned'}
                suggestedPrefix={t.suggested}
                cefr={currentCard.cefr}
                tone="rose"
                onClick={() => handleRate('unlearned')}
              />

              <RatingButton
                shortcut="2"
                label={t.rateSomewhat}
                sublabel={
                  isGuest
                    ? t.guestSessionOnly
                    : `${t.reviewIn} ${formatIntervalLabel(currentCard, 'somewhat')}`
                }
                isSuggested={suggestedRating === 'somewhat'}
                suggestedPrefix={t.suggested}
                cefr={currentCard.cefr}
                tone="amber"
                onClick={() => handleRate('somewhat')}
              />

              <RatingButton
                shortcut="3"
                label={t.rateMastered}
                sublabel={
                  isGuest
                    ? t.guestSessionOnly
                    : `${t.reviewIn} ${formatIntervalLabel(currentCard, 'mastered')}`
                }
                isSuggested={suggestedRating === 'mastered'}
                suggestedPrefix={t.suggested}
                cefr={currentCard.cefr}
                tone="emerald"
                onClick={() => handleRate('mastered')}
              />
            </div>

            <div className="flex items-center justify-center gap-4 text-xs text-stone-600 dark:text-stone-300 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <Keyboard className="w-3.5 h-3.5" />
                {t.shortcutsHint}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Daily Learning Progress Board (disabled & locked in Guest Mode!) */}
      {isGuest ? (
        <section className="max-w-2xl mx-auto rounded-3xl bg-stone-100/80 dark:bg-[#151820] border border-dashed border-stone-300 dark:border-stone-700 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-800 dark:text-stone-100">
                {t.guestLockedDailyTitle}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
                {t.guestLockedDailyDesc}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onPromptSignIn}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold shrink-0 shadow-sm"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{t.guestSignInCta}</span>
          </button>
        </section>
      ) : (
        <DailyProgressBoard dailyLogs={dailyLogs} lang={lang} />
      )}
    </div>
  );
}

interface RatingButtonProps {
  shortcut: string;
  label: string;
  sublabel: string;
  isSuggested: boolean;
  suggestedPrefix: string;
  cefr: string;
  tone: 'rose' | 'amber' | 'emerald';
  onClick: () => void;
}

function RatingButton({
  shortcut,
  label,
  sublabel,
  isSuggested,
  suggestedPrefix,
  cefr,
  tone,
  onClick,
}: RatingButtonProps) {
  const toneStyles = {
    rose: {
      base: 'border-rose-200/90 hover:border-rose-400 bg-white hover:bg-rose-50/70 dark:bg-[#181b22] dark:border-rose-900/50 dark:hover:border-rose-700 dark:hover:bg-rose-950/30',
      ring: 'ring-2 ring-rose-600/80 border-rose-500 bg-rose-50/60 dark:bg-rose-950/35 dark:border-rose-600',
      title: 'text-rose-700 dark:text-rose-300',
      badge: 'bg-rose-700 text-white',
    },
    amber: {
      base: 'border-amber-200/90 hover:border-amber-400 bg-white hover:bg-amber-50/70 dark:bg-[#181b22] dark:border-amber-900/50 dark:hover:border-amber-700 dark:hover:bg-amber-950/30',
      ring: 'ring-2 ring-amber-500/80 border-amber-400 bg-amber-50/60 dark:bg-amber-950/35 dark:border-amber-600',
      title: 'text-amber-800 dark:text-amber-300',
      badge: 'bg-amber-300 text-stone-950 dark:bg-amber-400 dark:text-stone-950',
    },
    emerald: {
      base: 'border-emerald-200/90 hover:border-emerald-400 bg-white hover:bg-emerald-50/70 dark:bg-[#181b22] dark:border-emerald-900/50 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/30',
      ring: 'ring-2 ring-emerald-600/80 border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/35 dark:border-emerald-600',
      title: 'text-emerald-800 dark:text-emerald-300',
      badge: 'bg-emerald-700 text-white',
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
          className={`absolute -top-3 right-3 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold shadow-sm ${toneStyles.badge}`}
        >
          <Sparkles className="w-3 h-3" />
          {suggestedPrefix} ({cefr})
        </span>
      )}

      <div className="flex items-center justify-between w-full gap-2">
        <span className={`text-sm sm:text-base font-bold ${toneStyles.title}`}>{label}</span>
        <span className="px-2 py-0.5 rounded-md text-xs font-mono font-semibold bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
          {shortcut}
        </span>
      </div>
      <span className="mt-1 text-xs text-stone-600 dark:text-stone-300">{sublabel}</span>
    </button>
  );
}
