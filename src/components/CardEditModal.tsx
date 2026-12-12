'use client';

import React, { useState } from 'react';
import { X, Sparkles, Loader2, Save } from 'lucide-react';
import { CefrLevel, Deck, Flashcard, LookupResponse } from '@/lib/types';
import { buildCambridgeUrl } from '@/lib/parser';

interface CardEditModalProps {
  card: Flashcard;
  decks: Deck[];
  onClose: () => void;
  onSave: (updated: Flashcard) => void;
}

const CEFR_OPTIONS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'C2+', 'UNKNOWN'];

export default function CardEditModal({ card, decks, onClose, onSave }: CardEditModalProps) {
  const [form, setForm] = useState<Flashcard>({ ...card });
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState('');

  const handleAutoLookup = async () => {
    if (!form.word.trim()) return;
    setIsLookingUp(true);
    setLookupError('');
    try {
      const res = await fetch('/api/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entries: [
            {
              word: form.word.trim(),
              isComplete: false,
            },
          ],
        }),
      });
      if (!res.ok) throw new Error('Lookup failed');
      const data = (await res.json()) as LookupResponse;
      const item = data.entries?.[0];
      if (item) {
        setForm((prev) => ({
          ...prev,
          partOfSpeech: item.partOfSpeech || prev.partOfSpeech,
          ipa: item.ipa || prev.ipa,
          audioUrl: item.audioUrl || prev.audioUrl,
          cefr: item.cefr || prev.cefr,
          englishMeaning: item.englishMeaning || prev.englishMeaning,
          example: item.example || prev.example,
          vietnameseMeaning: item.vietnameseMeaning || prev.vietnameseMeaning,
          cambridgeUrl: item.cambridgeUrl || buildCambridgeUrl(form.word),
        }));
      }
    } catch {
      setLookupError('Không thể tra cứu lúc này. Bạn có thể tự điền thông tin.');
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.word.trim()) return;
    onSave({
      ...form,
      word: form.word.trim(),
      cambridgeUrl: form.cambridgeUrl.trim() || buildCambridgeUrl(form.word.trim()),
      updatedAt: Date.now(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-100 dark:border-stone-800">
          <h3 className="text-lg font-bold text-stone-900 dark:text-stone-50">Chỉnh sửa thẻ</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-100 dark:hover:text-stone-200 dark:hover:bg-stone-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                Từ vựng *
              </label>
              <input
                type="text"
                required
                value={form.word}
                onChange={(e) => setForm({ ...form, word: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={handleAutoLookup}
                disabled={isLookingUp || !form.word.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 dark:text-indigo-300 text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {isLookingUp ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>Tra lại Cambridge</span>
              </button>
            </div>
          </div>

          {lookupError && <p className="text-xs text-rose-600 dark:text-rose-400">{lookupError}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                Bộ thẻ
              </label>
              <select
                value={form.deckId}
                onChange={(e) => setForm({ ...form, deckId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-sm"
              >
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                Cấp độ CEFR
              </label>
              <select
                value={form.cefr}
                onChange={(e) => setForm({ ...form, cefr: e.target.value as CefrLevel })}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-sm"
              >
                {CEFR_OPTIONS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                Loại từ
              </label>
              <input
                type="text"
                value={form.partOfSpeech}
                placeholder="noun, verb, adj..."
                onChange={(e) => setForm({ ...form, partOfSpeech: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
              Phiên âm IPA
            </label>
            <input
              type="text"
              value={form.ipa}
              placeholder="/juːˈbɪk.wɪ.təs/"
              onChange={(e) => setForm({ ...form, ipa: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 font-mono text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
              Nghĩa tiếng Việt
            </label>
            <input
              type="text"
              value={form.vietnameseMeaning}
              onChange={(e) => setForm({ ...form, vietnameseMeaning: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
              Nghĩa tiếng Anh
            </label>
            <textarea
              rows={2}
              value={form.englishMeaning}
              onChange={(e) => setForm({ ...form, englishMeaning: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
              Ví dụ áp dụng
            </label>
            <textarea
              rows={2}
              value={form.example}
              onChange={(e) => setForm({ ...form, example: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
              Link Cambridge Dictionary
            </label>
            <input
              type="url"
              value={form.cambridgeUrl}
              onChange={(e) => setForm({ ...form, cambridgeUrl: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
            >
              Huỷ
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white dark:bg-indigo-600 dark:hover:bg-indigo-500 text-sm font-semibold shadow-sm"
            >
              <Save className="w-4 h-4" />
              <span>Lưu thay đổi</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
