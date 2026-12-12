'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpenCheck,
  Library,
  Plus,
  Moon,
  Sun,
  Cloud,
  HardDrive,
  LogIn,
  LogOut,
  Loader2,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '@/lib/firebase';
import { calculateNextReview } from '@/lib/srs';
import {
  deleteCardInCloud,
  deleteDeckInCloud,
  loadCloudData,
  loadLocalData,
  saveLocalData,
  syncWorkspaceToCloud,
  upsertCardsInCloud,
  upsertDeckInCloud,
} from '@/lib/storage';
import { Deck, Flashcard, RatingLevel } from '@/lib/types';
import StudyView from '@/components/StudyView';
import LibraryView from '@/components/LibraryView';
import ImportModal from '@/components/ImportModal';
import CardEditModal from '@/components/CardEditModal';

type AppTab = 'study' | 'library';

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<AppTab>('study');
  const [decks, setDecks] = useState<Deck[]>([]);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState<string>('ALL');
  const [isHydrated, setIsHydrated] = useState(false);

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);
  const [isDark, setIsDark] = useState(false);

  // Firebase Auth state
  const [user, setUser] = useState<User | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Initial load from localStorage & dark mode preference
  useEffect(() => {
    const local = loadLocalData();
    setDecks(local.decks);
    setCards(local.cards);

    const savedTheme = window.localStorage.getItem('anki_nlm_theme');
    const prefersDark =
      savedTheme === 'dark' ||
      (!savedTheme && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    setIsDark(prefersDark);
    document.documentElement.classList.toggle('dark', prefersDark);
    setIsHydrated(true);
  }, []);

  // Listen to Firebase Auth when configured
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setIsSyncing(true);
        try {
          const cloud = await loadCloudData(nextUser.uid);
          setDecks(cloud.decks);
          setCards(cloud.cards);
        } catch {
          // Keep local data if offline
        } finally {
          setIsSyncing(false);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    window.localStorage.setItem('anki_nlm_theme', next ? 'dark' : 'light');
  };

  const handleSignIn = async () => {
    if (!auth || !googleProvider) return;
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      // Ignore popup closed by user
    }
  };

  const handleSignOut = async () => {
    if (!auth) return;
    await signOut(auth);
  };

  const persistState = useCallback((nextDecks: Deck[], nextCards: Flashcard[]) => {
    setDecks(nextDecks);
    setCards(nextCards);
    saveLocalData(nextDecks, nextCards);
  }, []);

  const handleCreateDeck = useCallback(
    (name: string): Deck => {
      const deck: Deck = {
        id: `deck-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        description: '',
        createdAt: Date.now(),
      };
      const nextDecks = [...decks, deck];
      persistState(nextDecks, cards);
      if (user) {
        upsertDeckInCloud(user.uid, deck).catch(() => {});
      }
      return deck;
    },
    [decks, cards, persistState, user]
  );

  const handleRenameDeck = useCallback(
    (deckId: string, newName: string) => {
      const nextDecks = decks.map((d) => (d.id === deckId ? { ...d, name: newName } : d));
      persistState(nextDecks, cards);
      const updated = nextDecks.find((d) => d.id === deckId);
      if (user && updated) {
        upsertDeckInCloud(user.uid, updated).catch(() => {});
      }
    },
    [decks, cards, persistState, user]
  );

  const handleDeleteDeck = useCallback(
    (deckId: string) => {
      const nextDecks = decks.filter((d) => d.id !== deckId);
      const removedCardIds = cards.filter((c) => c.deckId === deckId).map((c) => c.id);
      const nextCards = cards.filter((c) => c.deckId !== deckId);
      persistState(nextDecks, nextCards);
      if (selectedDeckId === deckId) {
        setSelectedDeckId('ALL');
      }
      if (user) {
        deleteDeckInCloud(user.uid, deckId, removedCardIds).catch(() => {});
      }
    },
    [decks, cards, selectedDeckId, persistState, user]
  );

  const handleRateCard = useCallback(
    (cardId: string, rating: RatingLevel) => {
      let updatedCard: Flashcard | null = null;
      const nextCards = cards.map((card) => {
        if (card.id !== cardId) return card;
        const patch = calculateNextReview(card, rating);
        updatedCard = { ...card, ...patch };
        return updatedCard;
      });
      persistState(decks, nextCards);
      if (user && updatedCard) {
        upsertCardsInCloud(user.uid, [updatedCard]).catch(() => {});
      }
    },
    [cards, decks, persistState, user]
  );

  const handleSaveEditedCard = useCallback(
    (updated: Flashcard) => {
      const nextCards = cards.map((c) => (c.id === updated.id ? updated : c));
      persistState(decks, nextCards);
      setEditingCard(null);
      if (user) {
        upsertCardsInCloud(user.uid, [updated]).catch(() => {});
      }
    },
    [cards, decks, persistState, user]
  );

  const handleDeleteCard = useCallback(
    (cardId: string) => {
      const nextCards = cards.filter((c) => c.id !== cardId);
      persistState(decks, nextCards);
      if (user) {
        deleteCardInCloud(user.uid, cardId).catch(() => {});
      }
    },
    [cards, decks, persistState, user]
  );

  const handleImportCards = useCallback(
    (incomingCards: Flashcard[], targetDeckId: string) => {
      const existingByWord = new Map<string, Flashcard>();
      for (const card of cards) {
        if (card.deckId === targetDeckId) {
          existingByWord.set(card.word.toLowerCase(), card);
        }
      }

      const upsertedList: Flashcard[] = [];
      const updatedMap = new Map<string, Flashcard>(cards.map((c) => [c.id, c]));

      for (const incoming of incomingCards) {
        const key = incoming.word.toLowerCase();
        const existing = existingByWord.get(key);
        if (existing) {
          const merged: Flashcard = {
            ...existing,
            partOfSpeech: incoming.partOfSpeech || existing.partOfSpeech,
            ipa: incoming.ipa || existing.ipa,
            audioUrl: incoming.audioUrl || existing.audioUrl,
            cefr: incoming.cefr !== 'UNKNOWN' ? incoming.cefr : existing.cefr,
            englishMeaning: incoming.englishMeaning || existing.englishMeaning,
            example: incoming.example || existing.example,
            vietnameseMeaning: incoming.vietnameseMeaning || existing.vietnameseMeaning,
            cambridgeUrl: incoming.cambridgeUrl || existing.cambridgeUrl,
            updatedAt: Date.now(),
          };
          updatedMap.set(existing.id, merged);
          upsertedList.push(merged);
        } else {
          updatedMap.set(incoming.id, incoming);
          existingByWord.set(key, incoming);
          upsertedList.push(incoming);
        }
      }

      const nextCards = Array.from(updatedMap.values());
      persistState(decks, nextCards);
      setSelectedDeckId(targetDeckId);
      setActiveTab('study');

      if (user && upsertedList.length > 0) {
        upsertCardsInCloud(user.uid, upsertedList).catch(() => {});
      }
    },
    [cards, decks, persistState, user]
  );

  const handleRestoreBackup = useCallback(
    (backup: { decks: Deck[]; cards: Flashcard[] }) => {
      persistState(backup.decks, backup.cards);
      if (user) {
        syncWorkspaceToCloud(user.uid, backup.decks, backup.cards).catch(() => {});
      }
    },
    [persistState, user]
  );

  const dueTotal = cards.filter((c) => c.nextReviewAt <= Date.now()).length;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#f8f7f4]/85 dark:bg-[#0f1115]/85 border-b border-stone-200/80 dark:border-stone-800">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-sm font-extrabold text-sm">
              A
            </div>
            <div className="hidden sm:block">
              <div className="text-sm font-extrabold tracking-tight text-stone-900 dark:text-stone-50 leading-none">
                Anki NLM
              </div>
              <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                Flashcard Cambridge & CEFR
              </div>
            </div>
          </div>

          {/* Center Tabs */}
          <nav className="flex items-center gap-1 bg-stone-200/70 dark:bg-stone-800/80 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('study')}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                activeTab === 'study'
                  ? 'bg-white dark:bg-[#181b22] text-stone-900 dark:text-stone-50 shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <BookOpenCheck className="w-4 h-4" />
              <span>Học tập</span>
              {dueTotal > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 text-[10px] font-bold">
                  {dueTotal}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                activeTab === 'library'
                  ? 'bg-white dark:bg-[#181b22] text-stone-900 dark:text-stone-50 shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <Library className="w-4 h-4" />
              <span>Thư viện ({cards.length})</span>
            </button>
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nhập từ</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
              className="p-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#181b22] text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {isFirebaseConfigured ? (
              user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  title={`Đang đồng bộ với ${user.email || 'Google'} — Ấn để đăng xuất`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
                >
                  {isSyncing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Cloud className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden md:inline max-w-[100px] truncate">
                    {user.displayName || 'Cloud'}
                  </span>
                  <LogOut className="w-3.5 h-3.5 opacity-70" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#181b22] text-stone-700 dark:text-stone-200 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Đăng nhập Google</span>
                </button>
              )
            ) : (
              <span
                title="Đang lưu trên trình duyệt (Local Mode). Thêm biến môi trường Firebase để đồng bộ Cloud."
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#181b22] text-stone-500 dark:text-stone-400 text-xs font-medium"
              >
                <HardDrive className="w-3.5 h-3.5" />
                <span>Local</span>
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {!isHydrated ? (
          <div className="flex items-center justify-center py-24 text-stone-400">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : activeTab === 'study' ? (
          <StudyView
            decks={decks}
            cards={cards}
            selectedDeckId={selectedDeckId}
            onSelectDeck={setSelectedDeckId}
            onRateCard={handleRateCard}
            onEditCard={(card) => setEditingCard(card)}
            onOpenImport={() => setIsImportOpen(true)}
            isModalOpen={isImportOpen || Boolean(editingCard)}
          />
        ) : (
          <LibraryView
            decks={decks}
            cards={cards}
            selectedDeckId={selectedDeckId}
            onSelectDeck={setSelectedDeckId}
            onCreateDeck={handleCreateDeck}
            onRenameDeck={handleRenameDeck}
            onDeleteDeck={handleDeleteDeck}
            onEditCard={(card) => setEditingCard(card)}
            onDeleteCard={handleDeleteCard}
            onOpenImport={() => setIsImportOpen(true)}
            onRestoreBackup={handleRestoreBackup}
          />
        )}
      </main>

      {/* Modals */}
      {isImportOpen && (
        <ImportModal
          decks={decks}
          defaultDeckId={selectedDeckId}
          onClose={() => setIsImportOpen(false)}
          onCreateDeck={handleCreateDeck}
          onImportCards={handleImportCards}
        />
      )}

      {editingCard && (
        <CardEditModal
          card={editingCard}
          decks={decks}
          onClose={() => setEditingCard(null)}
          onSave={handleSaveEditedCard}
        />
      )}
    </div>
  );
}
