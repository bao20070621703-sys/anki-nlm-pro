'use client';

import React, { useCallback } from 'react';
import { Volume2, ExternalLink, Pencil, RotateCw, BookOpen, FolderOpen } from 'lucide-react';
import { AppLanguage, Flashcard } from '@/lib/types';
import { getCefrBadgeClasses } from '@/lib/srs';
import { getEntryTypeBadgeClasses, UI_TEXT } from '@/lib/i18n';
import { sanitizeExternalUrl } from '@/lib/security';

interface Flashcard3DProps {
  card: Flashcard;
  topicName?: string;
  lang: AppLanguage;
  isFlipped: boolean;
  onFlip: () => void;
  onEdit: (card: Flashcard) => void;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightedExample({
  sentence,
  word,
  emptyLabel,
}: {
  sentence: string;
  word: string;
  emptyLabel: string;
}) {
  if (!sentence) {
    return <span className="italic text-stone-500 dark:text-stone-400">{emptyLabel}</span>;
  }

  const cleanWord = word.trim();
  if (!cleanWord) return <span>{sentence}</span>;

  const pattern = new RegExp(`(${escapeRegExp(cleanWord)}\\w*)`, 'gi');
  const parts = sentence.split(pattern);

  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase().startsWith(cleanWord.toLowerCase()) ? (
          <strong
            key={idx}
            className="font-semibold text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/70 px-1 py-0.5 rounded"
          >
            {part}
          </strong>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

export function playWordAudio(word: string, audioUrl?: string) {
  if (typeof window === 'undefined') return;

  const speakFallback = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = 'en-US';
      utterance.rate = 0.94;
      window.speechSynthesis.speak(utterance);
    }
  };

  if (audioUrl) {
    const audio = new Audio(audioUrl);
    audio.play().catch(() => {
      speakFallback();
    });
  } else {
    speakFallback();
  }
}

export default function Flashcard3D({
  card,
  topicName,
  lang,
  isFlipped,
  onFlip,
  onEdit,
}: Flashcard3DProps) {
  const t = UI_TEXT[lang];

  const handleAudioClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      playWordAudio(card.word, card.audioUrl);
    },
    [card.word, card.audioUrl]
  );

  const handleEditClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onEdit(card);
    },
    [card, onEdit]
  );

  const cefrClass = getCefrBadgeClasses(card.cefr);
  const entryTypeClass = getEntryTypeBadgeClasses(card.entryType);

  return (
    <div
      className="perspective-1200 w-full max-w-2xl mx-auto select-none cursor-pointer"
      onClick={onFlip}
      role="button"
      tabIndex={0}
      aria-label={`${card.word}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          onFlip();
        }
      }}
    >
      <div
        className={`relative w-full min-h-[400px] sm:min-h-[440px] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] transform-style-3d ${
          isFlipped ? 'rotate-y-180' : ''
        }`}
      >
        {/* FRONT FACE */}
        <div
          aria-hidden={isFlipped}
          className={`backface-hidden absolute inset-0 rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200/90 dark:border-stone-800 shadow-[0_12px_40px_-12px_rgba(28,25,23,0.12)] dark:shadow-[0_16px_48px_-12px_rgba(0,0,0,0.6)] p-6 sm:p-8 flex flex-col justify-between transition-[visibility] duration-300 ${
            isFlipped ? 'invisible pointer-events-none' : 'visible'
          }`}
        >
          {/* Top metadata */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold tracking-wide border ${cefrClass}`}
              >
                {card.cefr === 'UNKNOWN' ? 'CEFR ?' : `CEFR ${card.cefr}`}
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${entryTypeClass}`}
              >
                {t.entryTypes[card.entryType]}
              </span>
              {card.partOfSpeech && card.entryType === 'word' && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-200 border border-stone-200/80 dark:border-stone-700">
                  {card.partOfSpeech}
                </span>
              )}
              {topicName && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200 border border-teal-200/70 dark:border-teal-800/60">
                  <FolderOpen className="w-3.5 h-3.5" />
                  {topicName}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleEditClick}
              title={t.editCardTooltip}
              className="p-2 rounded-full text-stone-500 hover:text-stone-800 hover:bg-stone-100 dark:text-stone-300 dark:hover:text-white dark:hover:bg-stone-800 transition-colors shrink-0"
            >
              <Pencil className="w-4 h-4" />
            </button>
          </div>

          {/* Center word + IPA + audio */}
          <div className="flex flex-col items-center justify-center text-center my-auto py-6">
            <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-stone-950 dark:text-stone-50 break-words max-w-full leading-tight">
              {card.word}
            </h2>

            {card.ipa && (
              <p className="mt-3 font-mono text-base sm:text-lg text-stone-600 dark:text-stone-300">
                {card.ipa}
              </p>
            )}

            <button
              type="button"
              onClick={handleAudioClick}
              className="mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-stone-100 hover:bg-teal-50 text-stone-800 hover:text-teal-800 dark:bg-stone-800 dark:hover:bg-teal-950/70 dark:text-stone-100 dark:hover:text-teal-200 border border-stone-200 dark:border-stone-700 transition-all text-sm font-medium active:scale-95"
            >
              <Volume2 className="w-4 h-4" />
              <span>{t.listenAudio}</span>
            </button>
          </div>

          {/* Footer hint (WCAG AA contrast >= 4.5:1) */}
          <div className="flex items-center justify-between text-xs text-stone-600 dark:text-stone-300 pt-3 border-t border-stone-100 dark:border-stone-800/80">
            <span>
              {card.repetitions === 0
                ? t.newCard
                : `${t.reviewedTimes} ${card.repetitions} ${t.timesUnit}`}
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-stone-700 dark:text-stone-200">
              <RotateCw className="w-3.5 h-3.5" />
              {t.flipHint}
            </span>
          </div>
        </div>

        {/* BACK FACE (No nested card box; crisp editorial hierarchy) */}
        <div
          aria-hidden={!isFlipped}
          className={`backface-hidden rotate-y-180 absolute inset-0 rounded-3xl bg-white dark:bg-[#181b22] border border-teal-200/80 dark:border-teal-900/60 shadow-[0_14px_44px_-12px_rgba(15,118,110,0.14)] dark:shadow-[0_16px_48px_-12px_rgba(0,0,0,0.7)] p-6 sm:p-8 flex flex-col justify-between overflow-y-auto transition-[visibility] duration-300 ${
            !isFlipped ? 'invisible pointer-events-none' : 'visible'
          }`}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-stone-100 dark:border-stone-800">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display text-2xl font-bold text-stone-950 dark:text-stone-50">
                {card.word}
              </h3>
              {card.ipa && (
                <span className="font-mono text-sm text-stone-600 dark:text-stone-300">
                  {card.ipa}
                </span>
              )}
              <button
                type="button"
                onClick={handleAudioClick}
                title={t.listenAudio}
                className="p-1.5 rounded-full bg-stone-100 hover:bg-teal-100 text-stone-700 hover:text-teal-800 dark:bg-stone-800 dark:hover:bg-teal-950 dark:text-stone-200 transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${entryTypeClass}`}
              >
                {t.entryTypes[card.entryType]}
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${cefrClass}`}
              >
                {card.cefr === 'UNKNOWN' ? 'CEFR ?' : card.cefr}
              </span>
            </div>

            <button
              type="button"
              onClick={handleEditClick}
              title={t.editCardTooltip}
              className="p-2 rounded-full text-stone-500 hover:text-stone-800 hover:bg-stone-100 dark:text-stone-300 dark:hover:text-white dark:hover:bg-stone-800 transition-colors shrink-0"
            >
              <Pencil className="w-4 h-4" />
            </button>
          </div>

          {/* Meanings & Example — clean editorial dividers, no nested card */}
          <div className="my-auto py-4 space-y-4">
            <div className="border-l-4 border-teal-600 dark:border-teal-400 pl-4 py-0.5">
              <div className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300 mb-1">
                {t.viMeaning}
              </div>
              <p className="text-base sm:text-lg font-semibold text-stone-950 dark:text-stone-50 leading-snug text-pretty">
                {card.vietnameseMeaning || (
                  <span className="italic text-stone-500 dark:text-stone-400 font-normal">
                    {t.noViMeaning}
                  </span>
                )}
              </p>
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300 mb-1">
                {t.enMeaning} {card.partOfSpeech ? `(${card.partOfSpeech})` : ''}
              </div>
              <p className="text-sm sm:text-[15px] text-stone-700 dark:text-stone-200 leading-relaxed text-pretty">
                {card.englishMeaning || (
                  <span className="italic text-stone-500 dark:text-stone-400">{t.noEnMeaning}</span>
                )}
              </p>
            </div>

            <div className="pl-3.5 border-l-2 border-stone-300 dark:border-stone-600">
              <div className="text-xs font-bold uppercase tracking-wider text-stone-600 dark:text-stone-300 mb-1">
                {t.exampleLabel}
              </div>
              <p className="text-sm sm:text-[15px] text-stone-700 dark:text-stone-200 leading-relaxed text-pretty">
                <HighlightedExample
                  sentence={card.example}
                  word={card.word}
                  emptyLabel={t.noExample}
                />
              </p>
            </div>
          </div>

          {/* Footer: Cambridge link */}
          <div className="flex items-center justify-between gap-3 pt-3 border-t border-stone-100 dark:border-stone-800">
            <a
              href={sanitizeExternalUrl(card.cambridgeUrl, 'https://dictionary.cambridge.org')}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:hover:bg-white dark:text-stone-900 text-xs sm:text-sm font-semibold transition-colors shadow-sm"
            >
              <BookOpen className="w-4 h-4" />
              <span>{t.openCambridge}</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </a>

            <span className="text-xs text-stone-600 dark:text-stone-300 hidden sm:inline-flex items-center gap-1">
              <RotateCw className="w-3.5 h-3.5" />
              {t.flipBackHint}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
