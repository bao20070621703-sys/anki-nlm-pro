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
} from 'lucide-react';
import { CefrLevel, Deck, Flashcard } from '@/lib/types';
import { getCefrBadgeClasses } from '@/lib/srs';
import { playWordAudio } from './Flashcard3D';

interface LibraryViewProps {
  decks: Deck[];
  cards: Flashcard[];
  selectedDeckId: string;
  onSelectDeck: (deckId: string) => void;
  onCreateDeck: (name: string) => Deck;
  onRenameDeck: (deckId: string, newName: string) => void;
  onDeleteDeck: (deckId: string) => void;
  onEditCard: (card: Flashcard) => void;
  onDeleteCard: (cardId: string) => void;
  onOpenImport: () => void;
  onRestoreBackup: (data: { decks: Deck[]; cards: Flashcard[] }) => void;
}

export default function LibraryView({
  decks,
  cards,
  selectedDeckId,
  onSelectDeck,
  onCreateDeck,
  onRenameDeck,
  onDeleteDeck,
  onEditCard,
  onDeleteCard,
  onOpenImport,
  onRestoreBackup,
}: LibraryViewProps) {
  const [search, setSearch] = useState('');
  const [cefrFilter, setCefrFilter] = useState<'ALL' | CefrLevel>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'due' | 'unlearned' | 'somewhat' | 'mastered' | 'new'>('ALL');
  const [newDeckName, setNewDeckName] = useState('');
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [editingDeckName, setEditingDeckName] = useState('');
  const backupInputRef = useRef<HTMLInputElement>(null);

  const now = Date.now();

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((card) => {
      if (selectedDeckId !== 'ALL' && card.deckId !== selectedDeckId) return false;
      if (cefrFilter !== 'ALL' && card.cefr !== cefrFilter) return false;

      if (statusFilter === 'due' && card.nextReviewAt > now) return false;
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
  }, [cards, selectedDeckId, cefrFilter, statusFilter, search, now]);

  const handleCreateDeckSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeckName.trim()) return;
    const created = onCreateDeck(newDeckName.trim());
    setNewDeckName('');
    onSelectDeck(created.id);
  };

  const handleExportJson = () => {
    const payload = JSON.stringify({ decks, cards, exportedAt: new Date().toISOString() }, null, 2);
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
        onRestoreBackup({ decks: parsed.decks, cards: parsed.cards });
      }
    } catch {
      // ignore invalid json
    }
  };

  const formatReviewBadge = (card: Flashcard) => {
    if (card.rating === null) {
      return { text: 'Thẻ mới', cls: 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300' };
    }
    if (card.rating === 'unlearned') {
      return { text: 'Chưa thuộc', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' };
    }
    if (card.rating === 'somewhat') {
      return { text: `Tạm nhớ (${card.intervalDays}d)`, cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' };
    }
    return { text: `Đã thuộc (${card.intervalDays}d)`, cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' };
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 py-6 sm:py-8 space-y-6">
      {/* Top Deck Bar & Backup Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Decks Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200/80 dark:border-stone-800 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-50">Bộ thẻ của bạn</h2>
              <span className="text-xs font-semibold text-stone-400">{decks.length} bộ</span>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => onSelectDeck('ALL')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  selectedDeckId === 'ALL'
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800/70'
                }`}
              >
                <span>Tất cả thẻ</span>
                <span className="text-xs opacity-75">{cards.length}</span>
              </button>

              {decks.map((deck) => {
                const count = cards.filter((c) => c.deckId === deck.id).length;
                const isEditing = editingDeckId === deck.id;

                return (
                  <div
                    key={deck.id}
                    className={`group flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl text-sm transition-colors ${
                      selectedDeckId === deck.id
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-semibold'
                        : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800/70'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-1 flex-1">
                        <input
                          type="text"
                          value={editingDeckName}
                          onChange={(e) => setEditingDeckName(e.target.value)}
                          className="flex-1 px-2 py-1 rounded-lg border border-indigo-300 bg-white dark:bg-stone-900 text-xs"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editingDeckName.trim()) {
                              onRenameDeck(deck.id, editingDeckName.trim());
                            }
                            setEditingDeckId(null);
                          }}
                          className="p-1 text-emerald-600"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingDeckId(null)}
                          className="p-1 text-stone-400"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onSelectDeck(deck.id)}
                          className="flex-1 text-left truncate"
                        >
                          {deck.name}
                        </button>
                        <div className="flex items-center gap-1">
                          <span className="text-xs opacity-70 mr-1">{count}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDeckId(deck.id);
                              setEditingDeckName(deck.name);
                            }}
                            title="Đổi tên bộ thẻ"
                            className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-stone-200 dark:hover:bg-stone-700 transition-opacity"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          {decks.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Xoá bộ thẻ "${deck.name}" và toàn bộ thẻ bên trong?`)) {
                                  onDeleteDeck(deck.id);
                                }
                              }}
                              title="Xoá bộ thẻ"
                              className="opacity-0 group-hover:opacity-100 p-1 rounded text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-950/60 transition-opacity"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleCreateDeckSubmit} className="flex gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
              <input
                type="text"
                value={newDeckName}
                onChange={(e) => setNewDeckName(e.target.value)}
                placeholder="Tên bộ thẻ mới..."
                className="flex-1 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                disabled={!newDeckName.trim()}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white dark:bg-indigo-600 dark:hover:bg-indigo-500 text-xs font-semibold disabled:opacity-40"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Tạo</span>
              </button>
            </form>
          </div>

          {/* Backup / Restore */}
          <div className="rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200/80 dark:border-stone-800 p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-stone-800 dark:text-stone-100">Sao lưu dữ liệu</h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-semibold text-stone-700 dark:text-stone-200"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Xuất JSON</span>
              </button>
              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-semibold text-stone-700 dark:text-stone-200"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Khôi phục JSON</span>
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
        </div>

        {/* Cards List Panel */}
        <div className="lg:col-span-8 space-y-4">
          {/* Search & Filters */}
          <div className="rounded-2xl bg-white dark:bg-[#181b22] border border-stone-200/80 dark:border-stone-800 p-3.5 shadow-sm flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm từ vựng, nghĩa Việt hoặc nghĩa Anh..."
                className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <select
              value={cefrFilter}
              onChange={(e) => setCefrFilter(e.target.value as 'ALL' | CefrLevel)}
              className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs font-semibold"
            >
              <option value="ALL">Mọi CEFR</option>
              {(['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'C2+', 'UNKNOWN'] as CefrLevel[]).map(
                (lvl) => (
                  <option key={lvl} value={lvl}>
                    CEFR {lvl}
                  </option>
                )
              )}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs font-semibold"
            >
              <option value="ALL">Mọi trạng thái</option>
              <option value="due">Đến hạn ôn</option>
              <option value="new">Thẻ mới</option>
              <option value="unlearned">Chưa thuộc</option>
              <option value="somewhat">Tạm nhớ</option>
              <option value="mastered">Đã thuộc</option>
            </select>
          </div>

          {/* Cards Grid */}
          {filteredCards.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200 dark:border-stone-800 p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-stone-700 dark:text-stone-300">
                Không tìm thấy thẻ nào phù hợp bộ lọc.
              </p>
              <button
                type="button"
                onClick={onOpenImport}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm từ mới</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCards.map((card) => {
                const reviewBadge = formatReviewBadge(card);
                return (
                  <div
                    key={card.id}
                    className="rounded-2xl bg-white dark:bg-[#181b22] border border-stone-200/80 dark:border-stone-800 p-4 sm:p-5 shadow-sm hover:border-indigo-300 dark:hover:border-indigo-800 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-lg font-bold text-stone-900 dark:text-stone-50">
                            {card.word}
                          </h4>
                          {card.ipa && (
                            <span className="font-mono text-xs text-stone-500 dark:text-stone-400">
                              {card.ipa}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => playWordAudio(card.word, card.audioUrl)}
                            className="p-1 rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-500"
                            title="Nghe phát âm"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${getCefrBadgeClasses(
                              card.cefr
                            )}`}
                          >
                            {card.cefr}
                          </span>
                          {card.partOfSpeech && (
                            <span className="text-xs text-stone-400">({card.partOfSpeech})</span>
                          )}
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${reviewBadge.cls}`}>
                            {reviewBadge.text}
                          </span>
                        </div>

                        {card.vietnameseMeaning && (
                          <p className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                            {card.vietnameseMeaning}
                          </p>
                        )}
                        {card.englishMeaning && (
                          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300">
                            {card.englishMeaning}
                          </p>
                        )}
                        {card.example && (
                          <p className="text-xs text-stone-500 dark:text-stone-400 italic">
                            “{card.example}”
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={card.cambridgeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Mở Cambridge Dictionary"
                          className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-600 hover:text-indigo-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onEditCard(card)}
                          title="Chỉnh sửa"
                          className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-600 hover:text-stone-900 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Xoá thẻ "${card.word}"?`)) {
                              onDeleteCard(card.id);
                            }
                          }}
                          title="Xoá thẻ"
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
      </div>
    </div>
  );
}
