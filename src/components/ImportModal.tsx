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
import { CefrLevel, Deck, Flashcard, LookupResponse, ParsedEntry } from '@/lib/types';
import { buildCambridgeUrl, parseRawVocabularyText } from '@/lib/parser';

interface ImportModalProps {
  decks: Deck[];
  defaultDeckId: string;
  onClose: () => void;
  onCreateDeck: (name: string) => Deck;
  onImportCards: (newCards: Flashcard[], targetDeckId: string) => void;
}

type ImportTab = 'paste' | 'file' | 'single';

const SAMPLE_PASTE = `resilient
ubiquitous
pragmatic | Practical and sensible | thực tế, thực dụng | We need a pragmatic plan. | https://dictionary.cambridge.org/dictionary/english/pragmatic
ephemeral - ngắn ngủi, phù du`;

export default function ImportModal({
  decks,
  defaultDeckId,
  onClose,
  onCreateDeck,
  onImportCards,
}: ImportModalProps) {
  const [activeTab, setActiveTab] = useState<ImportTab>('paste');
  const [targetDeckId, setTargetDeckId] = useState<string>(
    defaultDeckId !== 'ALL' && decks.some((d) => d.id === defaultDeckId)
      ? defaultDeckId
      : decks[0]?.id || ''
  );
  const [isCreatingDeck, setIsCreatingDeck] = useState(false);
  const [newDeckName, setNewDeckName] = useState('');

  // Paste & File shared raw text
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('');
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [fileError, setFileError] = useState('');

  // Single entry state
  const [singleWord, setSingleWord] = useState('');
  const [singlePos, setSinglePos] = useState('');
  const [singleCefr, setSingleCefr] = useState<CefrLevel>('UNKNOWN');
  const [singleIpa, setSingleIpa] = useState('');
  const [singleAudio, setSingleAudio] = useState('');
  const [singleEn, setSingleEn] = useState('');
  const [singleExample, setSingleExample] = useState('');
  const [singleVi, setSingleVi] = useState('');
  const [singleLink, setSingleLink] = useState('');
  const [isSingleLookingUp, setIsSingleLookingUp] = useState(false);

  // Import execution state
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [progressText, setProgressText] = useState('');

  const parsedEntries = useMemo(() => parseRawVocabularyText(rawText), [rawText]);

  const completeCount = useMemo(
    () => parsedEntries.filter((e) => e.isComplete).length,
    [parsedEntries]
  );

  const ensureDeckId = (): string => {
    if (isCreatingDeck && newDeckName.trim()) {
      const created = onCreateDeck(newDeckName.trim());
      return created.id;
    }
    if (targetDeckId) return targetDeckId;
    if (decks[0]) return decks[0].id;
    const fallback = onCreateDeck('Từ vựng của tôi');
    return fallback.id;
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
        throw new Error(data?.error || 'Không thể đọc tệp');
      }
      setRawText(data.rawText || '');
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Lỗi đọc tệp tải lên.');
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
      if (!res.ok) throw new Error('Tra cứu thất bại');
      const data = (await res.json()) as LookupResponse;
      const item = data.entries?.[0];
      if (item) {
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
      setImportError('Không thể tra Cambridge lúc này. Bạn có thể tự nhập các trường còn lại.');
    } finally {
      setIsSingleLookingUp(false);
    }
  };

  const buildFlashcard = (entry: ParsedEntry, deckId: string, idx: number, now: number): Flashcard => ({
    id: `card-${now}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    deckId,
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
  });

  const handleConfirmBatchImport = async () => {
    if (parsedEntries.length === 0) return;
    setIsImporting(true);
    setImportError('');

    try {
      const deckId = ensureDeckId();
      const BATCH_SIZE = 16;
      const enrichedAll: ParsedEntry[] = [];

      for (let i = 0; i < parsedEntries.length; i += BATCH_SIZE) {
        const chunk = parsedEntries.slice(i, i + BATCH_SIZE);
        setProgressText(
          `Đang tra Cambridge & bổ sung nghĩa (${Math.min(i + chunk.length, parsedEntries.length)}/${parsedEntries.length} từ)...`
        );
        const res = await fetch('/api/lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entries: chunk }),
        });
        if (!res.ok) {
          throw new Error('Lỗi khi tra cứu từ vựng trên server');
        }
        const data = (await res.json()) as LookupResponse;
        enrichedAll.push(...(data.entries || chunk));
      }

      const now = Date.now();
      const newCards = enrichedAll.map((entry, idx) => buildFlashcard(entry, deckId, idx, now));
      onImportCards(newCards, deckId);
      onClose();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Có lỗi xảy ra khi nhập từ.');
    } finally {
      setIsImporting(false);
      setProgressText('');
    }
  };

  const handleConfirmSingleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleWord.trim()) return;
    setIsImporting(true);
    setImportError('');

    try {
      const deckId = ensureDeckId();
      const entry: ParsedEntry = {
        word: singleWord.trim(),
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
        setProgressText('Đang tự động bổ sung thông tin còn thiếu từ Cambridge...');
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

      const card = buildFlashcard(finalEntry, deckId, 0, Date.now());
      onImportCards([card], deckId);
      onClose();
    } catch {
      setImportError('Không thể lưu thẻ mới.');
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
            <h3 className="text-lg font-bold text-stone-900 dark:text-stone-50">
              Nhập từ vựng thông minh
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Tự động tách cú pháp — từ nào đủ nghĩa sẽ giữ nguyên, từ thiếu sẽ tự tra Cambridge & dịch Việt.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-100 dark:hover:text-stone-200 dark:hover:bg-stone-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs + Deck Selector */}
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
              <span>Dán danh sách</span>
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
              <span>Tải file (.docx/.txt)</span>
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
              <span>Nhập từng từ</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {isCreatingDeck ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newDeckName}
                  onChange={(e) => setNewDeckName(e.target.value)}
                  placeholder="Tên bộ thẻ mới..."
                  className="px-3 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-stone-900 text-xs font-medium focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingDeck(false);
                    setNewDeckName('');
                  }}
                  className="text-xs text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 px-2 py-1"
                >
                  Huỷ
                </button>
              </div>
            ) : (
              <>
                <select
                  value={targetDeckId}
                  onChange={(e) => setTargetDeckId(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-semibold text-stone-800 dark:text-stone-200"
                >
                  {decks.map((d) => (
                    <option key={d.id} value={d.id}>
                      Vào bộ: {d.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setIsCreatingDeck(true)}
                  title="Tạo bộ thẻ mới"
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
                  {fileName ? `Đã chọn: ${fileName}` : 'Chọn hoặc kéo thả file .docx, .txt, .md, .csv'}
                </span>
                <span className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                  Hệ thống sẽ trích xuất và chuẩn hoá cú pháp tự động bên dưới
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
                    {activeTab === 'paste'
                      ? 'Dán danh sách từ vựng (mỗi dòng 1 từ hoặc theo mẫu word | EN | VI | ví dụ | link)'
                      : 'Nội dung trích xuất từ file (có thể chỉnh sửa trước khi nhập)'}
                  </label>
                  {activeTab === 'paste' && (
                    <button
                      type="button"
                      onClick={() => setRawText(SAMPLE_PASTE)}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
                    >
                      Dán ví dụ mẫu
                    </button>
                  )}
                </div>

                <textarea
                  rows={6}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={`Hỗ trợ đa định dạng:\n• resilient\n• pragmatic | Practical and sensible | thực tế | We need a pragmatic plan. | https://dictionary.cambridge.org/...\n• ephemeral - phù du, ngắn ngủi\n• Hoặc khối nhãn Word: / EN: / VI: / Ex: / Link:`}
                  className="w-full rounded-2xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 p-3.5 text-sm text-stone-900 dark:text-stone-100 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Live Parsed Preview */}
              {parsedEntries.length > 0 && (
                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
                  <div className="px-4 py-2.5 bg-stone-100/80 dark:bg-stone-900/80 flex items-center justify-between text-xs font-semibold text-stone-700 dark:text-stone-300">
                    <span>Đã nhận diện {parsedEntries.length} từ vựng</span>
                    <span>
                      {completeCount} đủ thông tin • {parsedEntries.length - completeCount} sẽ tự tra Cambridge
                    </span>
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800">
                    {parsedEntries.map((item, idx) => (
                      <div
                        key={`${item.word}-${idx}`}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs bg-white dark:bg-[#181b22]"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-stone-900 dark:text-stone-100">
                            {item.word}
                          </span>
                          {(item.vietnameseMeaning || item.englishMeaning) && (
                            <span className="ml-2 text-stone-500 dark:text-stone-400 truncate">
                              — {item.vietnameseMeaning || item.englishMeaning}
                            </span>
                          )}
                        </div>
                        {item.isComplete ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-semibold shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            Đủ thông tin
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-semibold shrink-0">
                            <Sparkles className="w-3 h-3" />
                            Tự tra Cambridge
                          </span>
                        )}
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
                    Từ vựng *
                  </label>
                  <input
                    type="text"
                    required
                    value={singleWord}
                    onChange={(e) => setSingleWord(e.target.value)}
                    placeholder="Ví dụ: ubiquitous"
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
                    <span>Tra nhanh Cambridge</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                    Loại từ
                  </label>
                  <input
                    type="text"
                    value={singlePos}
                    onChange={(e) => setSinglePos(e.target.value)}
                    placeholder="adjective"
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
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm"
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
                    placeholder="/juːˈbɪk.wɪ.təs/"
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Nghĩa tiếng Việt (để trống nếu muốn tự dịch)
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
                  Nghĩa tiếng Anh (để trống nếu muốn tự tra Cambridge)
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
                  Ví dụ áp dụng
                </label>
                <textarea
                  rows={2}
                  value={singleExample}
                  onChange={(e) => setSingleExample(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Link Cambridge Dictionary
                </label>
                <input
                  type="url"
                  value={singleLink}
                  onChange={(e) => setSingleLink(e.target.value)}
                  placeholder="Tự động tạo nếu để trống"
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
            Đóng
          </button>

          {activeTab === 'single' ? (
            <button
              type="submit"
              form="single-import-form"
              disabled={isImporting || !singleWord.trim()}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white dark:bg-indigo-600 dark:hover:bg-indigo-500 text-sm font-semibold shadow-sm disabled:opacity-50"
            >
              {isImporting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Lưu vào bộ thẻ</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmBatchImport}
              disabled={isImporting || parsedEntries.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
            >
              {isImporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                Nhập {parsedEntries.length > 0 ? `${parsedEntries.length} từ` : ''} & Tự tra cứu
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
