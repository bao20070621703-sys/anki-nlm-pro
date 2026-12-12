'use client';

import React, { useMemo, useState } from 'react';
import {
  X,
  ClipboardPaste,
  FileUp,
  PlusCircle,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertCircle,
  FolderPlus,
} from 'lucide-react';
import {
  AppLanguage,
  CefrLevel,
  EntryType,
  Flashcard,
  LookupResponse,
  ParsedEntry,
  Topic,
} from '@/lib/types';
import { buildCambridgeUrl, parseVocabularyDetailed } from '@/lib/parser';
import { classifyTopic, detectEntryType } from '@/lib/classifier';
import { DEFAULT_TOPIC_ID, getTopicName } from '@/lib/topics';
import { DEFAULT_DECK_ID } from '@/lib/sampleData';
import { getEntryTypeBadgeClasses, UI_TEXT } from '@/lib/i18n';

interface ImportModalProps {
  topics: Topic[];
  existingWords: string[];
  defaultTopicId: string;
  lang: AppLanguage;
  onClose: () => void;
  onCreateTopic: (name: string) => Topic;
  onImportCards: (newCards: Flashcard[], focusTopicId: string | 'ALL') => void;
}

type ImportTab = 'paste' | 'file' | 'single';

const SAMPLE_PASTE = `resilient
carry out
break the ice
in the long run
pragmatic | Practical and sensible | thực tế, thực dụng | We need a pragmatic plan. | https://dictionary.cambridge.org/dictionary/english/pragmatic`;

export default function ImportModal({
  topics,
  existingWords,
  defaultTopicId,
  lang,
  onClose,
  onCreateTopic,
  onImportCards,
}: ImportModalProps) {
  const t = UI_TEXT[lang];
  const [activeTab, setActiveTab] = useState<ImportTab>('paste');
  // 'AUTO' means automatically classify every card into its semantic topic!
  const [targetTopicId, setTargetTopicId] = useState<string>(
    defaultTopicId !== 'ALL' && topics.some((tp) => tp.id === defaultTopicId)
      ? defaultTopicId
      : 'AUTO'
  );
  const [isCreatingTopic, setIsCreatingTopic] = useState(false);
  const [newTopicName, setNewTopicName] = useState('');

  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('');
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [fileError, setFileError] = useState('');

  // Single entry state
  const [singleWord, setSingleWord] = useState('');
  const [singleEntryType, setSingleEntryType] = useState<'AUTO' | EntryType>('AUTO');
  const [singlePos, setSinglePos] = useState('');
  const [singleCefr, setSingleCefr] = useState<CefrLevel>('UNKNOWN');
  const [singleIpa, setSingleIpa] = useState('');
  const [singleAudio, setSingleAudio] = useState('');
  const [singleEn, setSingleEn] = useState('');
  const [singleExample, setSingleExample] = useState('');
  const [singleVi, setSingleVi] = useState('');
  const [singleLink, setSingleLink] = useState('');
  const [isSingleLookingUp, setIsSingleLookingUp] = useState(false);

  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [progressText, setProgressText] = useState('');

  const existingWordSet = useMemo(
    () => new Set(existingWords.map((w) => w.trim().toLowerCase())),
    [existingWords]
  );

  const parseResult = useMemo(() => parseVocabularyDetailed(rawText), [rawText]);
  const parsedEntries = parseResult.entries;
  const skippedItems = parseResult.skipped;

  const newEntries = useMemo(
    () => parsedEntries.filter((e) => !existingWordSet.has(e.word.trim().toLowerCase())),
    [parsedEntries, existingWordSet]
  );

  const duplicateCount = parsedEntries.length - newEntries.length;

  const completeCount = useMemo(
    () => newEntries.filter((e) => e.isComplete).length,
    [newEntries]
  );

  const resolveForcedTopicId = (): string | null => {
    if (isCreatingTopic && newTopicName.trim()) {
      const created = onCreateTopic(newTopicName.trim());
      return created.id;
    }
    if (targetTopicId === 'AUTO') return null;
    return targetTopicId;
  };

  const handleFileUpload = async (file: File) => {
    setIsParsingFile(true);
    setFileError('');
    setFileName(file.name);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/parse-file', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not read file');
      }
      setRawText(data.rawText || '');
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'File upload error.');
    } finally {
      setIsParsingFile(false);
    }
  };

  const handleSingleLookup = async () => {
    if (!singleWord.trim()) return;
    setIsSingleLookingUp(true);
    setImportError('');
    try {
      const res = await fetch('/api/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entries: [{ word: singleWord.trim(), isComplete: false }],
        }),
      });
      if (!res.ok) throw new Error('Lookup failed');
      const data = (await res.json()) as LookupResponse;
      const item = data.entries?.[0];
      if (item) {
        if (singleEntryType === 'AUTO' && item.entryType) {
          setSingleEntryType(item.entryType);
        }
        setSinglePos((prev) => prev || item.partOfSpeech || '');
        setSingleCefr((prev) => (prev !== 'UNKNOWN' ? prev : item.cefr || 'UNKNOWN'));
        setSingleIpa((prev) => prev || item.ipa || '');
        setSingleAudio((prev) => prev || item.audioUrl || '');
        setSingleEn((prev) => prev || item.englishMeaning || '');
        setSingleExample((prev) => prev || item.example || '');
        setSingleVi((prev) => prev || item.vietnameseMeaning || '');
        setSingleLink((prev) => prev || item.cambridgeUrl || buildCambridgeUrl(singleWord));
      }
    } catch {
      setImportError(
        lang === 'en'
          ? 'Could not look up right now. You can fill in the fields manually.'
          : 'Không thể tra cứu lúc này. Bạn có thể tự nhập các trường còn lại.'
      );
    } finally {
      setIsSingleLookingUp(false);
    }
  };

  const buildFlashcard = (
    entry: ParsedEntry,
    forcedTopicId: string | null,
    idx: number,
    now: number
  ): Flashcard => {
    const entryType =
      entry.entryType || detectEntryType(entry.word, entry.partOfSpeech, entry.englishMeaning);
    const topicId =
      forcedTopicId ||
      entry.topicId ||
      classifyTopic({
        word: entry.word,
        englishMeaning: entry.englishMeaning,
        vietnameseMeaning: entry.vietnameseMeaning,
        example: entry.example,
        partOfSpeech: entry.partOfSpeech,
        entryType,
      }) ||
      DEFAULT_TOPIC_ID;

    return {
      id: `card-${now}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      deckId: DEFAULT_DECK_ID,
      topicId,
      entryType,
      word: entry.word.trim(),
      partOfSpeech: entry.partOfSpeech || '',
      ipa: entry.ipa || '',
      audioUrl: entry.audioUrl || '',
      cefr: entry.cefr || 'UNKNOWN',
      englishMeaning: entry.englishMeaning || '',
      example: entry.example || '',
      vietnameseMeaning: entry.vietnameseMeaning || '',
      cambridgeUrl: entry.cambridgeUrl || buildCambridgeUrl(entry.word),
      rating: null,
      intervalDays: 0,
      easeFactor: 2.5,
      repetitions: 0,
      nextReviewAt: now,
      createdAt: now,
      updatedAt: now,
    };
  };

  const handleConfirmBatchImport = async () => {
    if (newEntries.length === 0) {
      setImportError(
        lang === 'en'
          ? 'All detected words already exist in your library (skipped).'
          : 'Tất cả các từ nhận diện được đều đã có sẵn trong thư viện (đã bỏ qua).'
      );
      return;
    }
    setIsImporting(true);
    setImportError('');

    try {
      const forcedTopicId = resolveForcedTopicId();
      const BATCH_SIZE = 16;
      const enrichedAll: ParsedEntry[] = [];

      for (let i = 0; i < newEntries.length; i += BATCH_SIZE) {
        const chunk = newEntries.slice(i, i + BATCH_SIZE);
        setProgressText(
          lang === 'en'
            ? `Filling missing fields & classifying (${Math.min(i + chunk.length, newEntries.length)}/${newEntries.length})...`
            : `Đang bổ sung thông tin còn thiếu & phân loại (${Math.min(i + chunk.length, newEntries.length)}/${newEntries.length} từ mới)...`
        );
        const res = await fetch('/api/lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entries: chunk }),
        });
        if (!res.ok) {
          throw new Error('Server lookup failed');
        }
        const data = (await res.json()) as LookupResponse;
        enrichedAll.push(...(data.entries || chunk));
      }

      const validEnriched = enrichedAll.filter((e) => !e.invalid);
      const invalidEnriched = enrichedAll.filter((e) => e.invalid);

      if (validEnriched.length > 0) {
        const now = Date.now();
        const newCards = validEnriched.map((entry, idx) =>
          buildFlashcard(entry, forcedTopicId, idx, now)
        );
        onImportCards(newCards, forcedTopicId || 'ALL');
      }

      if (invalidEnriched.length > 0) {
        const badWords = invalidEnriched.map((e) => e.word).join(', ');
        setImportError(
          lang === 'en'
            ? `Imported ${validEnriched.length} valid word(s). Ignored ${invalidEnriched.length} unrecognized/misspelled word(s): ${badWords}`
            : `Đã thêm ${validEnriched.length} từ hợp lệ. Bỏ qua ${invalidEnriched.length} từ không nhận diện được / sai chính tả: ${badWords}`
        );
        return;
      }

      onClose();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import error.');
    } finally {
      setIsImporting(false);
      setProgressText('');
    }
  };

  const handleConfirmSingleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSingle = singleWord.trim();
    if (!cleanedSingle) return;
    if (existingWordSet.has(cleanedSingle.toLowerCase())) {
      setImportError(
        lang === 'en'
          ? `"${cleanedSingle}" already exists in your library (skipped).`
          : `Từ "${cleanedSingle}" đã có trong thư viện của bạn (bỏ qua không thêm trùng).`
      );
      return;
    }
    setIsImporting(true);
    setImportError('');

    try {
      const forcedTopicId = resolveForcedTopicId();
      const chosenType =
        singleEntryType === 'AUTO'
          ? detectEntryType(singleWord.trim(), singlePos.trim(), singleEn.trim())
          : singleEntryType;

      const entry: ParsedEntry = {
        word: singleWord.trim(),
        entryType: chosenType,
        partOfSpeech: singlePos.trim(),
        cefr: singleCefr,
        ipa: singleIpa.trim(),
        audioUrl: singleAudio.trim(),
        englishMeaning: singleEn.trim(),
        example: singleExample.trim(),
        vietnameseMeaning: singleVi.trim(),
        cambridgeUrl: singleLink.trim() || buildCambridgeUrl(singleWord),
        isComplete: Boolean(singleEn.trim() && singleVi.trim() && singleExample.trim()),
      };

      let finalEntry = entry;
      if (!entry.isComplete) {
        setProgressText(
          lang === 'en'
            ? 'Auto-filling missing fields & classifying topic...'
            : 'Đang tự động bổ sung nghĩa & phân loại chủ đề...'
        );
        const res = await fetch('/api/lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entries: [entry] }),
        });
        if (res.ok) {
          const data = (await res.json()) as LookupResponse;
          if (data.entries?.[0]) {
            finalEntry = data.entries[0];
          }
        }
      }

      const card = buildFlashcard(finalEntry, forcedTopicId, 0, Date.now());
      onImportCards([card], forcedTopicId || card.topicId);
      onClose();
    } catch {
      setImportError(lang === 'en' ? 'Could not save card.' : 'Không thể lưu thẻ mới.');
    } finally {
      setIsImporting(false);
      setProgressText('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 sm:p-5">
      <div className="w-full max-w-3xl rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-100 dark:border-stone-800">
          <div>
            <h3 className="text-lg font-bold text-stone-900 dark:text-stone-50">{t.importTitle}</h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">{t.importSub}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-100 dark:hover:text-stone-200 dark:hover:bg-stone-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs + Topic Assignment Selector */}
        <div className="px-6 pt-4 pb-3 border-b border-stone-100 dark:border-stone-800 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-stone-50/70 dark:bg-stone-900/40">
          <div className="flex items-center gap-1 bg-stone-200/70 dark:bg-stone-800 p-1 rounded-xl self-start">
            <button
              type="button"
              onClick={() => setActiveTab('paste')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'paste'
                  ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-white shadow-sm'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>{t.tabPaste}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('file')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'file'
                  ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-white shadow-sm'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>{t.tabFile}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('single')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'single'
                  ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-white shadow-sm'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>{t.tabSingle}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {isCreatingTopic ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newTopicName}
                  onChange={(e) => setNewTopicName(e.target.value)}
                  placeholder={t.newTopicPlaceholder}
                  className="px-3 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-stone-900 text-xs font-medium focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingTopic(false);
                    setNewTopicName('');
                  }}
                  className="text-xs text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 px-2 py-1"
                >
                  {t.closeBtn}
                </button>
              </div>
            ) : (
              <>
                <select
                  value={targetTopicId}
                  onChange={(e) => setTargetTopicId(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-semibold text-stone-800 dark:text-stone-200 max-w-[210px]"
                >
                  <option value="AUTO">{t.autoTopicOption}</option>
                  {topics.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {getTopicName(tp, lang)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setIsCreatingTopic(true)}
                  title={t.createTopicBtn}
                  className="p-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-600 hover:text-indigo-600 dark:text-stone-300"
                >
                  <FolderPlus className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {activeTab === 'file' && (
            <div className="space-y-3">
              <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-stone-300 dark:border-stone-700 hover:border-indigo-400 dark:hover:border-indigo-600 bg-stone-50/70 dark:bg-stone-900/40 p-6 cursor-pointer transition-colors">
                {isParsingFile ? (
                  <Loader2 className="w-7 h-7 animate-spin text-indigo-600 mb-2" />
                ) : (
                  <FileUp className="w-7 h-7 text-indigo-600 dark:text-indigo-400 mb-2" />
                )}
                <span className="text-sm font-semibold text-stone-800 dark:text-stone-100">
                  {fileName
                    ? fileName
                    : lang === 'en'
                      ? 'Drop or pick a .docx, .txt, .md, or .csv file'
                      : 'Chọn hoặc kéo thả file .docx, .txt, .md, .csv'}
                </span>
                <input
                  type="file"
                  accept=".docx,.txt,.md,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileUpload(f);
                  }}
                />
              </label>

              {fileError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4" />
                  {fileError}
                </p>
              )}
            </div>
          )}

          {(activeTab === 'paste' || activeTab === 'file') && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                    {lang === 'en'
                      ? 'Paste words, phrasal verbs, idioms, or phrases (one per line or delimited)'
                      : 'Dán danh sách từ đơn, phrasal verb, idiom hoặc phrase (mỗi dòng 1 mục)'}
                  </label>
                  {activeTab === 'paste' && (
                    <button
                      type="button"
                      onClick={() => setRawText(SAMPLE_PASTE)}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
                    >
                      {t.pasteSampleBtn}
                    </button>
                  )}
                </div>

                <textarea
                  rows={6}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={`resilient\ncarry out\nbreak the ice\nin the long run\npragmatic | Practical and sensible | thực tế | We need a pragmatic plan.`}
                  className="w-full rounded-2xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 p-3.5 text-sm text-stone-900 dark:text-stone-100 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {parsedEntries.length > 0 && (
                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
                  <div className="px-4 py-2.5 bg-stone-100/80 dark:bg-stone-900/80 flex items-center justify-between gap-2 flex-wrap text-xs font-semibold text-stone-700 dark:text-stone-300">
                    <span>
                      {lang === 'en'
                        ? `Detected ${parsedEntries.length} items (${newEntries.length} new${duplicateCount > 0 ? `, ${duplicateCount} duplicates skipped` : ''})`
                        : `Nhận diện ${parsedEntries.length} mục (${newEntries.length} mới${duplicateCount > 0 ? `, ${duplicateCount} trùng sẽ bỏ qua` : ''})`}
                    </span>
                    <span>
                      {completeCount} {lang === 'en' ? 'complete' : 'đủ nghĩa'} •{' '}
                      {newEntries.length - completeCount}{' '}
                      {lang === 'en' ? 'fill missing' : 'tự bổ sung thiếu'}
                    </span>
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800">
                    {parsedEntries.map((item, idx) => {
                      const et = item.entryType || 'word';
                      const isDup = existingWordSet.has(item.word.trim().toLowerCase());
                      return (
                        <div
                          key={`${item.word}-${idx}`}
                          className={`px-4 py-2.5 flex items-center justify-between gap-3 text-xs ${
                            isDup
                              ? 'bg-stone-50/70 dark:bg-stone-900/40 opacity-65'
                              : 'bg-white dark:bg-[#181b22]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-bold text-stone-900 dark:text-stone-100 truncate">
                              {item.word}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-xs font-semibold border shrink-0 ${getEntryTypeBadgeClasses(
                                et
                              )}`}
                            >
                              {t.entryTypes[et]}
                            </span>
                          </div>
                          {isDup ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300 font-semibold shrink-0">
                              {lang === 'en' ? 'Exists — skip' : 'Đã có — bỏ qua'}
                            </span>
                          ) : item.isComplete ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200 font-semibold shrink-0">
                              <CheckCircle2 className="w-3 h-3" />
                              {lang === 'en' ? 'Complete' : 'Đủ thông tin'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200 font-semibold shrink-0">
                              <Sparkles className="w-3 h-3" />
                              {lang === 'en' ? 'Fill missing' : 'Bổ sung thiếu'}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Explicit Skipped / Invalid Lines Report */}
              {skippedItems.length > 0 && (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/25 overflow-hidden">
                  <div className="px-4 py-2 text-xs font-bold text-amber-900 dark:text-amber-200 border-b border-amber-200/70 dark:border-amber-900/50">
                    {lang === 'en'
                      ? `Ignored ${skippedItems.length} unrecognized line(s)`
                      : `Bỏ qua ${skippedItems.length} dòng không hợp lệ / không nhận diện được`}
                  </div>
                  <div className="max-h-32 overflow-y-auto divide-y divide-amber-200/50 dark:divide-amber-900/40">
                    {skippedItems.map((sk, idx) => (
                      <div key={idx} className="px-4 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <span className="font-mono text-stone-800 dark:text-stone-200 truncate">
                          {sk.raw}
                        </span>
                        <span className="text-amber-800 dark:text-amber-300 font-medium shrink-0">
                          {lang === 'en' ? sk.reasonEn : sk.reasonVi}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'single' && (
            <form id="single-import-form" onSubmit={handleConfirmSingleImport} className="space-y-3.5">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                    {lang === 'en' ? 'Word / Idiom / Phrasal Verb / Phrase *' : 'Từ / Idiom / Phrasal Verb / Phrase *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={singleWord}
                    onChange={(e) => setSingleWord(e.target.value)}
                    placeholder="e.g. ubiquitous, carry out, break the ice..."
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleSingleLookup}
                    disabled={isSingleLookingUp || !singleWord.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 text-sm font-semibold disabled:opacity-50"
                  >
                    {isSingleLookingUp ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>{lang === 'en' ? 'Quick Lookup' : 'Tra nhanh'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                    {lang === 'en' ? 'Type' : 'Phân loại'}
                  </label>
                  <select
                    value={singleEntryType}
                    onChange={(e) => setSingleEntryType(e.target.value as 'AUTO' | EntryType)}
                    className="w-full px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs font-semibold"
                  >
                    <option value="AUTO">{lang === 'en' ? 'Auto' : 'Tự nhận diện'}</option>
                    <option value="word">{t.entryTypes.word}</option>
                    <option value="phrasal_verb">{t.entryTypes.phrasal_verb}</option>
                    <option value="idiom">{t.entryTypes.idiom}</option>
                    <option value="phrase">{t.entryTypes.phrase}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                    {lang === 'en' ? 'POS' : 'Loại từ'}
                  </label>
                  <input
                    type="text"
                    value={singlePos}
                    onChange={(e) => setSinglePos(e.target.value)}
                    placeholder="adj, idiom..."
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                    CEFR
                  </label>
                  <select
                    value={singleCefr}
                    onChange={(e) => setSingleCefr(e.target.value as CefrLevel)}
                    className="w-full px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm"
                  >
                    {(['UNKNOWN', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'C2+'] as CefrLevel[]).map(
                      (lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                    IPA
                  </label>
                  <input
                    type="text"
                    value={singleIpa}
                    onChange={(e) => setSingleIpa(e.target.value)}
                    placeholder="/.../"
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  {t.viMeaning}
                </label>
                <input
                  type="text"
                  value={singleVi}
                  onChange={(e) => setSingleVi(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  {t.enMeaning}
                </label>
                <textarea
                  rows={2}
                  value={singleEn}
                  onChange={(e) => setSingleEn(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  {t.exampleLabel}
                </label>
                <textarea
                  rows={2}
                  value={singleExample}
                  onChange={(e) => setSingleExample(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm"
                />
              </div>
            </form>
          )}

          {importError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              {importError}
            </div>
          )}

          {progressText && (
            <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 px-4 py-2.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{progressText}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-stone-100 dark:border-stone-800 flex items-center justify-end gap-2.5 bg-stone-50/50 dark:bg-stone-900/30">
          <button
            type="button"
            onClick={onClose}
            disabled={isImporting}
            className="px-4 py-2 rounded-xl text-sm font-medium text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
          >
            {t.closeBtn}
          </button>

          {activeTab === 'single' ? (
            <button
              type="submit"
              form="single-import-form"
              disabled={isImporting || !singleWord.trim()}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white dark:bg-indigo-600 dark:hover:bg-indigo-500 text-sm font-semibold shadow-sm disabled:opacity-50"
            >
              {isImporting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t.saveCardBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmBatchImport}
              disabled={isImporting || newEntries.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
            >
              {isImporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {t.importSubmit} {newEntries.length > 0 ? `(${newEntries.length})` : ''}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
