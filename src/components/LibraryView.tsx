'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Trash2,
  Pencil,
  ExternalLink,
  Volume2,
  Download,
  Upload,
  FolderPlus,
  Check,
  X,
  ArrowLeft,
  Sparkles,
  Play,
  LayoutGrid,
  CheckSquare,
  Square,
  Wand2,
} from 'lucide-react';
import { AppLanguage, CefrLevel, DailyStudyLog, Deck, EntryType, Flashcard, Topic } from '@/lib/types';
import { getCefrBadgeClasses } from '@/lib/srs';
import { getEntryTypeBadgeClasses, UI_TEXT } from '@/lib/i18n';
import { getTopicDescription, getTopicName } from '@/lib/topics';
import { isMalformedCardWord, sanitizeExternalUrl } from '@/lib/security';
import { playWordAudio } from './Flashcard3D';

interface LibraryViewProps {
  topics: Topic[];
  decks: Deck[];
  cards: Flashcard[];
  dailyLogs: Record<string, DailyStudyLog>;
  lang: AppLanguage;
  onCreateTopic: (name: string) => Topic;
  onRenameTopic: (topicId: string, newName: string) => void;
  onDeleteTopic: (topicId: string) => void;
  onAutoClassifyAll: () => { total: number; updated: number };
  onStudyTopic: (topicId: string) => void;
  onEditCard: (card: Flashcard) => void;
  onDeleteCard: (cardId: string) => void;
  onDeleteCards: (cardIds: string[]) => void;
  onOpenImport: () => void;
  onRestoreBackup: (data: {
    decks: Deck[];
    cards: Flashcard[];
    topics?: Topic[];
    dailyLogs?: Record<string, DailyStudyLog>;
  }) => void;
}

export default function LibraryView({
  topics,
  decks,
  cards,
  dailyLogs,
  lang,
  onCreateTopic,
  onRenameTopic,
  onDeleteTopic,
  onAutoClassifyAll,
  onStudyTopic,
  onEditCard,
  onDeleteCard,
  onDeleteCards,
  onOpenImport,
  onRestoreBackup,
}: LibraryViewProps) {
  const t = UI_TEXT[lang];

  // null = Topic Visual Cards Grid; 'ALL' = All cards list; topicId = Cards inside that topic
  const [activeTopicView, setActiveTopicView] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [entryTypeFilter, setEntryTypeFilter] = useState<'ALL' | EntryType>('ALL');
  const [cefrFilter, setCefrFilter] = useState<'ALL' | CefrLevel>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'unlearned' | 'somewhat' | 'mastered' | 'new'>('ALL');

  const [newTopicName, setNewTopicName] = useState('');
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [editingTopicName, setEditingTopicName] = useState('');
  const [classifyNotice, setClassifyNotice] = useState('');
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const malformedCards = useMemo(
    () => cards.filter((c) => isMalformedCardWord(c.word)),
    [cards]
  );

  const toggleSelectCard = (cardId: string) => {
    setSelectedCardIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId]
    );
  };

  const handleCleanMalformed = () => {
    if (malformedCards.length === 0) return;
    const msg =
      lang === 'en'
        ? `Delete ${malformedCards.length} malformed/corrupted card(s) automatically?`
        : `Tự động xóa ${malformedCards.length} thẻ bị lỗi định dạng (chứa ghi chú/URL/tiếng Việt trong ô từ)?`;
    if (window.confirm(msg)) {
      onDeleteCards(malformedCards.map((c) => c.id));
      const doneMsg =
        lang === 'en'
          ? `Cleaned ${malformedCards.length} malformed card(s).`
          : `Đã dọn sạch ${malformedCards.length} thẻ bị lỗi.`;
      setClassifyNotice(doneMsg);
      window.setTimeout(() => setClassifyNotice((prev) => (prev === doneMsg ? '' : prev)), 4000);
    }
  };

  const handleBulkDeleteSelected = () => {
    if (selectedCardIds.length === 0) return;
    const msg =
      lang === 'en'
        ? `Delete ${selectedCardIds.length} selected card(s)?`
        : `Xóa ${selectedCardIds.length} thẻ đã chọn?`;
    if (window.confirm(msg)) {
      onDeleteCards(selectedCardIds);
      setSelectedCardIds([]);
      setIsSelectMode(false);
    }
  };

  const handleTriggerAutoClassify = () => {
    const result = onAutoClassifyAll();
    const msg =
      result.updated > 0
        ? lang === 'en'
          ? `Reclassified ${result.updated}/${result.total} items into matching topics.`
          : `Đã phân loại lại ${result.updated}/${result.total} thẻ vào chủ đề phù hợp.`
        : lang === 'en'
          ? `Checked all ${result.total} items — every card is already in its best topic.`
          : `Đã kiểm tra ${result.total} thẻ — tất cả đều đã nằm đúng chủ đề.`;
    setClassifyNotice(msg);
    window.setTimeout(() => {
      setClassifyNotice((prev) => (prev === msg ? '' : prev));
    }, 4500);
  };

  const activeTopicObj = useMemo(
    () => (activeTopicView && activeTopicView !== 'ALL' ? topics.find((tp) => tp.id === activeTopicView) || null : null),
    [topics, activeTopicView]
  );

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((card) => {
      if (activeTopicView && activeTopicView !== 'ALL' && card.topicId !== activeTopicView) {
        return false;
      }
      if (entryTypeFilter !== 'ALL' && card.entryType !== entryTypeFilter) return false;
      if (cefrFilter !== 'ALL' && card.cefr !== cefrFilter) return false;

      if (statusFilter === 'new' && card.rating !== null) return false;
      if (
        (statusFilter === 'unlearned' ||
          statusFilter === 'somewhat' ||
          statusFilter === 'mastered') &&
        card.rating !== statusFilter
      ) {
        return false;
      }

      if (q) {
        const haystack = `${card.word} ${card.vietnameseMeaning} ${card.englishMeaning}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [cards, activeTopicView, entryTypeFilter, cefrFilter, statusFilter, search]);

  const handleCreateTopicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopicName.trim()) return;
    onCreateTopic(newTopicName.trim());
    setNewTopicName('');
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(
      { decks, cards, topics, dailyLogs, exportedAt: new Date().toISOString() },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anki-nlm-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed?.decks) && Array.isArray(parsed?.cards)) {
        onRestoreBackup({
          decks: parsed.decks,
          cards: parsed.cards,
          topics: Array.isArray(parsed?.topics) ? parsed.topics : undefined,
          dailyLogs: parsed?.dailyLogs && typeof parsed.dailyLogs === 'object' ? parsed.dailyLogs : undefined,
        });
      }
    } catch {
      // ignore invalid json
    }
  };

  const formatReviewBadge = (card: Flashcard) => {
    if (card.rating === null) {
      return { text: t.statusNew, cls: 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300' };
    }
    if (card.rating === 'unlearned') {
      return { text: t.rateUnlearned, cls: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' };
    }
    if (card.rating === 'somewhat') {
      return { text: `${t.rateSomewhat} (${card.intervalDays}d)`, cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' };
    }
    return { text: `${t.rateMastered} (${card.intervalDays}d)`, cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' };
  };

  // ==================== TOPIC GRID VIEW ====================
  if (activeTopicView === null) {
    return (
      <div className="w-full max-w-6xl mx-auto px-4 py-6 sm:py-8 space-y-6">
        {/* Header & Quick Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-[#181b22] border border-stone-200/80 dark:border-stone-800 rounded-3xl p-5 shadow-sm">
          <div>
            <h2 className="text-xl font-extrabold text-stone-900 dark:text-stone-50">
              {t.libraryTitle}
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 mt-0.5">
              {t.librarySub}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {malformedCards.length > 0 && (
              <button
                type="button"
                onClick={handleCleanMalformed}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition-colors"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>
                  {lang === 'en'
                    ? `Clean ${malformedCards.length} Broken`
                    : `Dọn nhanh ${malformedCards.length} thẻ lỗi`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleTriggerAutoClassify}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:hover:bg-teal-900/60 dark:text-teal-200 text-xs font-semibold transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t.autoClassifyBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTopicView('ALL')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-semibold text-stone-700 dark:text-stone-200"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>
                {t.viewAllCards} ({cards.length})
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-semibold text-stone-700 dark:text-stone-200"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.exportJson}</span>
            </button>

            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-semibold text-stone-700 dark:text-stone-200"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{t.importJson}</span>
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImportJson(file);
              }}
            />
          </div>
        </div>

        {/* Auto-classify feedback notice */}
        {classifyNotice && (
          <div className="rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 px-4 py-2.5 text-xs font-semibold text-teal-900 dark:text-teal-200 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <span>{classifyNotice}</span>
          </div>
        )}

        {/* Visual Topic Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {topics.map((topic) => {
            const topicCards = cards.filter((c) => c.topicId === topic.id);
            const count = topicCards.length;
            const isEditing = editingTopicId === topic.id;
            const topicTitle = getTopicName(topic, lang);
            const topicDesc = getTopicDescription(topic, lang);

            // Count entry types inside this topic
            const typeCounts = {
              word: topicCards.filter((c) => c.entryType === 'word').length,
              phrasal_verb: topicCards.filter((c) => c.entryType === 'phrasal_verb').length,
              idiom: topicCards.filter((c) => c.entryType === 'idiom').length,
              phrase: topicCards.filter((c) => c.entryType === 'phrase').length,
            };

            return (
              <div
                key={topic.id}
                onClick={() => {
                  if (!isEditing) setActiveTopicView(topic.id);
                }}
                className="group cursor-pointer rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200/80 dark:border-stone-800 overflow-hidden shadow-sm hover:shadow-md hover:border-teal-400 dark:hover:border-teal-700 transition-all flex flex-col"
              >
                {/* Topic Cover Illustration */}
                <div className="relative h-36 w-full overflow-hidden bg-stone-100 dark:bg-stone-900">
                  <img
                    src={topic.imageUrl}
                    alt={topicTitle}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md text-white text-xs font-bold">
                    {count} {t.wordsUnit}
                  </div>
                  <div
                    className="absolute top-3 right-3 flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTopicId(topic.id);
                        setEditingTopicName(topicTitle);
                      }}
                      title={t.renameTopicTooltip}
                      className="p-1.5 rounded-full bg-black/45 hover:bg-black/70 text-white backdrop-blur-md transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {topic.isCustom && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(t.confirmDeleteTopic)) {
                            onDeleteTopic(topic.id);
                          }
                        }}
                        className="p-1.5 rounded-full bg-rose-600/80 hover:bg-rose-600 text-white backdrop-blur-md transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Topic Body */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    {isEditing ? (
                      <div
                        className="flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={editingTopicName}
                          onChange={(e) => setEditingTopicName(e.target.value)}
                          className="flex-1 px-2.5 py-1.5 rounded-xl border border-indigo-400 bg-stone-50 dark:bg-stone-900 text-sm font-semibold focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editingTopicName.trim()) {
                              onRenameTopic(topic.id, editingTopicName.trim());
                            }
                            setEditingTopicId(null);
                          }}
                          className="p-1.5 rounded-lg bg-emerald-600 text-white"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTopicId(null)}
                          className="p-1.5 rounded-lg bg-stone-200 dark:bg-stone-700 text-stone-600 dark:text-stone-300"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <h3 className="text-base font-bold text-stone-900 dark:text-stone-50 group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors">
                        {topicTitle}
                      </h3>
                    )}
                    <p className="text-xs text-stone-600 dark:text-stone-300 mt-1 line-clamp-2 text-pretty">
                      {topicDesc}
                    </p>
                  </div>

                  {/* Entry Type mini breakdown + Quick Study CTA */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800/80">
                    <div className="flex items-center gap-1.5 flex-wrap text-xs">
                      {typeCounts.word > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 font-semibold">
                          {typeCounts.word} {t.entryTypes.word}
                        </span>
                      )}
                      {typeCounts.phrasal_verb > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200 font-semibold">
                          {typeCounts.phrasal_verb} PV
                        </span>
                      )}
                      {typeCounts.idiom > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-fuchsia-100 dark:bg-fuchsia-950/60 text-fuchsia-800 dark:text-fuchsia-200 font-semibold">
                          {typeCounts.idiom} Idiom
                        </span>
                      )}
                      {typeCounts.phrase > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 font-semibold">
                          {typeCounts.phrase} Phrase
                        </span>
                      )}
                    </div>

                    {count > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onStudyTopic(topic.id);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold shrink-0 transition-colors"
                      >
                        <Play className="w-3 h-3" />
                        <span>{t.studyThisTopic}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Add Custom Topic Card (clean inline heading, no stacked icon tile) */}
          <form
            onSubmit={handleCreateTopicSubmit}
            className="rounded-3xl border-2 border-dashed border-stone-300 dark:border-stone-700 bg-stone-50/60 dark:bg-stone-900/30 p-6 flex flex-col items-center justify-center text-center gap-3.5 min-h-[240px]"
          >
            <h3 className="inline-flex items-center gap-2 text-base font-bold text-stone-800 dark:text-stone-100">
              <FolderPlus className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>{t.createTopicBtn}</span>
            </h3>
            <input
              type="text"
              value={newTopicName}
              onChange={(e) => setNewTopicName(e.target.value)}
              placeholder={t.newTopicPlaceholder}
              className="w-full max-w-[230px] px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs text-center focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button
              type="submit"
              disabled={!newTopicName.trim()}
              className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white dark:bg-teal-700 dark:hover:bg-teal-600 text-xs font-semibold disabled:opacity-40"
            >
              + {t.createTopicBtn}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ==================== TOPIC DETAIL / FULL CARDS LIST VIEW ====================
  return (
    <div className="w-full max-w-6xl mx-auto px-4 py-6 sm:py-8 space-y-5">
      {/* Top Breadcrumb Banner */}
      <div className="rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200/80 dark:border-stone-800 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => setActiveTopicView(null)}
            className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300"
            title={t.backToTopics}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {activeTopicObj && (
            <img
              src={activeTopicObj.imageUrl}
              alt={getTopicName(activeTopicObj, lang)}
              className="w-14 h-14 rounded-2xl object-cover shrink-0 border border-stone-200 dark:border-stone-700"
            />
          )}

          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-stone-900 dark:text-stone-50">
              {activeTopicObj ? getTopicName(activeTopicObj, lang) : t.allTopics}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {activeTopicObj
                ? getTopicDescription(activeTopicObj, lang)
                : `${cards.length} ${t.wordsUnit}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {malformedCards.length > 0 && (
            <button
              type="button"
              onClick={handleCleanMalformed}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>
                {lang === 'en'
                  ? `Clean ${malformedCards.length} Broken`
                  : `Dọn ${malformedCards.length} thẻ lỗi`}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setIsSelectMode((prev) => !prev);
              setSelectedCardIds([]);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
              isSelectMode
                ? 'bg-stone-900 text-white border-stone-900 dark:bg-stone-100 dark:text-stone-900'
                : 'border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>{isSelectMode ? (lang === 'en' ? 'Done' : 'Xong') : lang === 'en' ? 'Select Multiple' : 'Chọn nhiều'}</span>
          </button>
          <button
            type="button"
            onClick={() => onStudyTopic(activeTopicObj ? activeTopicObj.id : 'ALL')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs sm:text-sm font-semibold shadow-sm"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{t.studyThisTopic}</span>
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs sm:text-sm font-semibold text-stone-700 dark:text-stone-200"
          >
            <Plus className="w-4 h-4" />
            <span>{t.btnImport}</span>
          </button>
        </div>
      </div>

      {/* Search + EntryType + CEFR + Status Filters */}
      <div className="rounded-2xl bg-white dark:bg-[#181b22] border border-stone-200/80 dark:border-stone-800 p-3.5 shadow-sm flex flex-col md:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <select
          value={entryTypeFilter}
          onChange={(e) => setEntryTypeFilter(e.target.value as 'ALL' | EntryType)}
          className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs font-semibold"
        >
          <option value="ALL">{t.allTypes}</option>
          <option value="word">{t.entryTypes.word}</option>
          <option value="phrasal_verb">{t.entryTypes.phrasal_verb}</option>
          <option value="idiom">{t.entryTypes.idiom}</option>
          <option value="phrase">{t.entryTypes.phrase}</option>
        </select>

        <select
          value={cefrFilter}
          onChange={(e) => setCefrFilter(e.target.value as 'ALL' | CefrLevel)}
          className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs font-semibold"
        >
          <option value="ALL">{t.allCefr}</option>
          {(['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'C2+', 'UNKNOWN'] as CefrLevel[]).map((lvl) => (
            <option key={lvl} value={lvl}>
              CEFR {lvl}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs font-semibold"
        >
          <option value="ALL">{t.allStatus}</option>
          <option value="new">{t.statusNew}</option>
          <option value="unlearned">{t.rateUnlearned}</option>
          <option value="somewhat">{t.rateSomewhat}</option>
          <option value="mastered">{t.rateMastered}</option>
        </select>
      </div>

      {/* Multi-select Bulk Action Bar */}
      {isSelectMode && filteredCards.length > 0 && (
        <div className="rounded-2xl bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedCardIds(filteredCards.map((c) => c.id))}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50"
            >
              {lang === 'en'
                ? `Select all visible (${filteredCards.length})`
                : `Chọn tất cả đang hiện (${filteredCards.length})`}
            </button>
            {selectedCardIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedCardIds([])}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-stone-600 dark:text-stone-300 hover:underline"
              >
                {lang === 'en' ? 'Clear selection' : 'Bỏ chọn'}
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={selectedCardIds.length === 0}
            onClick={handleBulkDeleteSelected}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>
              {lang === 'en'
                ? `Delete Selected (${selectedCardIds.length})`
                : `Xóa đã chọn (${selectedCardIds.length})`}
            </span>
          </button>
        </div>
      )}

      {/* Cards List */}
      {filteredCards.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200 dark:border-stone-800 p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-stone-700 dark:text-stone-300">
            {t.noMatchingCards}
          </p>
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>{t.btnImport}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredCards.map((card) => {
            const reviewBadge = formatReviewBadge(card);
            const topicOfCard = topics.find((tp) => tp.id === card.topicId);
            const isSelected = selectedCardIds.includes(card.id);
            return (
              <div
                key={card.id}
                onClick={() => {
                  if (isSelectMode) toggleSelectCard(card.id);
                }}
                className={`rounded-2xl bg-white dark:bg-[#181b22] border p-4 sm:p-5 shadow-sm transition-colors ${
                  isSelectMode ? 'cursor-pointer' : ''
                } ${
                  isSelected
                    ? 'border-rose-500 ring-2 ring-rose-500/30 dark:border-rose-500'
                    : 'border-stone-200/80 dark:border-stone-800 hover:border-teal-400 dark:hover:border-teal-700'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {isSelectMode && (
                        <span className="text-rose-600 dark:text-rose-400 shrink-0">
                          {isSelected ? (
                            <CheckSquare className="w-5 h-5" />
                          ) : (
                            <Square className="w-5 h-5 text-stone-400" />
                          )}
                        </span>
                      )}
                      <h3 className="font-display text-lg font-bold text-stone-900 dark:text-stone-50">
                        {card.word}
                      </h3>
                      {card.ipa && (
                        <span className="font-mono text-xs text-stone-600 dark:text-stone-300">
                          {card.ipa}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => playWordAudio(card.word, card.audioUrl)}
                        className="p-1 rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300"
                        title={t.listenAudio}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getEntryTypeBadgeClasses(
                          card.entryType
                        )}`}
                      >
                        {t.entryTypes[card.entryType]}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getCefrBadgeClasses(
                          card.cefr
                        )}`}
                      >
                        {card.cefr}
                      </span>
                      {activeTopicView === 'ALL' && topicOfCard && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
                          {getTopicName(topicOfCard, lang)}
                        </span>
                      )}
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${reviewBadge.cls}`}>
                        {reviewBadge.text}
                      </span>
                    </div>

                    {card.vietnameseMeaning && (
                      <p className="text-sm font-semibold text-teal-800 dark:text-teal-300 text-pretty">
                        {card.vietnameseMeaning}
                      </p>
                    )}
                    {card.englishMeaning && (
                      <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-200 text-pretty">
                        {card.englishMeaning}
                      </p>
                    )}
                    {card.example && (
                      <p className="text-xs text-stone-600 dark:text-stone-300 italic text-pretty">
                        “{card.example}”
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={sanitizeExternalUrl(card.cambridgeUrl, 'https://dictionary.cambridge.org')}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={t.openCambridge}
                      className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-600 hover:text-indigo-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onEditCard(card)}
                      title={t.editCardTooltip}
                      className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-600 hover:text-stone-900 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`${t.confirmDeleteCard} "${card.word}"?`)) {
                          onDeleteCard(card.id);
                        }
                      }}
                      className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
