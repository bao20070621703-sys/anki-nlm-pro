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
  Languages,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '@/lib/firebase';
import { calculateNextReview } from '@/lib/srs';
import { classifyTopic, detectEntryType } from '@/lib/classifier';
import { DEFAULT_TOPIC_ID } from '@/lib/topics';
import { getTodayDateKey, UI_TEXT } from '@/lib/i18n';
import {
  deleteCardInCloud,
  deleteTopicInCloud,
  ensureTopicsInitialized,
  loadCloudData,
  loadLocalData,
  normalizeCard,
  saveLocalData,
  syncWorkspaceToCloud,
  upsertCardsInCloud,
  upsertDailyLogInCloud,
  upsertTopicInCloud,
} from '@/lib/storage';
import { AppLanguage, DailyStudyLog, Deck, Flashcard, RatingLevel, Topic } from '@/lib/types';
import StudyView from '@/components/StudyView';
import LibraryView from '@/components/LibraryView';
import ImportModal from '@/components/ImportModal';
import CardEditModal from '@/components/CardEditModal';

type AppTab = 'study' | 'library';

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<AppTab>('study');
  const [decks, setDecks] = useState<Deck[]>([]);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [dailyLogs, setDailyLogs] = useState<Record<string, DailyStudyLog>>({});
  const [selectedTopicId, setSelectedTopicId] = useState<string>('ALL');
  const [isHydrated, setIsHydrated] = useState(false);

  const [lang, setLang] = useState<AppLanguage>('vi');
  const [todayKey, setTodayKey] = useState<string>('');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);
  const [isDark, setIsDark] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const t = UI_TEXT[lang];

  // Initial load from localStorage, theme, and language preference
  useEffect(() => {
    const local = loadLocalData();
    setDecks(local.decks);
    setCards(local.cards);
    setTopics(local.topics);
    setDailyLogs(local.dailyLogs);

    const savedTheme = window.localStorage.getItem('anki_nlm_theme');
    const prefersDark =
      savedTheme === 'dark' ||
      (!savedTheme && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    setIsDark(prefersDark);
    document.documentElement.classList.toggle('dark', prefersDark);

    const savedLang = window.localStorage.getItem('anki_nlm_lang');
    if (savedLang === 'en' || savedLang === 'vi') {
      setLang(savedLang);
    }
    setTodayKey(getTodayDateKey());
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
          setTopics(cloud.topics);
          setDailyLogs(cloud.dailyLogs);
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

  const toggleLanguage = () => {
    const next: AppLanguage = lang === 'vi' ? 'en' : 'vi';
    setLang(next);
    window.localStorage.setItem('anki_nlm_lang', next);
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

  const persistAll = useCallback(
    (
      nextDecks: Deck[],
      nextCards: Flashcard[],
      nextTopics: Topic[],
      nextLogs: Record<string, DailyStudyLog>
    ) => {
      setDecks(nextDecks);
      setCards(nextCards);
      setTopics(nextTopics);
      setDailyLogs(nextLogs);
      saveLocalData(nextDecks, nextCards, nextTopics, nextLogs);
    },
    []
  );

  const handleCreateTopic = useCallback(
    (name: string): Topic => {
      const now = Date.now();
      const topic: Topic = {
        id: `topic-${now}-${Math.random().toString(36).slice(2, 6)}`,
        nameVi: name,
        nameEn: name,
        descriptionVi: 'Chủ đề từ vựng do bạn tạo.',
        descriptionEn: 'Custom vocabulary topic.',
        imageUrl: '/topics/general-vocab.svg',
        accentColor: '#4f46e5',
        isCustom: true,
        createdAt: now,
      };
      const nextTopics = [...topics, topic];
      persistAll(decks, cards, nextTopics, dailyLogs);
      if (user) {
        upsertTopicInCloud(user.uid, topic).catch(() => {});
      }
      return topic;
    },
    [topics, decks, cards, dailyLogs, persistAll, user]
  );

  const handleRenameTopic = useCallback(
    (topicId: string, newName: string) => {
      let updatedTopic: Topic | null = null;
      const nextTopics = topics.map((tp) => {
        if (tp.id !== topicId) return tp;
        updatedTopic =
          lang === 'en'
            ? { ...tp, nameEn: newName }
            : { ...tp, nameVi: newName };
        return updatedTopic;
      });
      persistAll(decks, cards, nextTopics, dailyLogs);
      if (user && updatedTopic) {
        upsertTopicInCloud(user.uid, updatedTopic).catch(() => {});
      }
    },
    [topics, lang, decks, cards, dailyLogs, persistAll, user]
  );

  const handleDeleteTopic = useCallback(
    (topicId: string) => {
      const nextTopics = topics.filter((tp) => tp.id !== topicId);
      const movedCards: Flashcard[] = [];
      const nextCards = cards.map((c) => {
        if (c.topicId !== topicId) return c;
        const moved = { ...c, topicId: DEFAULT_TOPIC_ID, updatedAt: Date.now() };
        movedCards.push(moved);
        return moved;
      });
      persistAll(decks, nextCards, nextTopics, dailyLogs);
      if (selectedTopicId === topicId) {
        setSelectedTopicId('ALL');
      }
      if (user) {
        deleteTopicInCloud(user.uid, topicId).catch(() => {});
        if (movedCards.length > 0) {
          upsertCardsInCloud(user.uid, movedCards).catch(() => {});
        }
      }
    },
    [topics, cards, decks, dailyLogs, selectedTopicId, persistAll, user]
  );

  const handleAutoClassifyAll = useCallback(() => {
    const now = Date.now();
    const changedCards: Flashcard[] = [];
    const nextCards = cards.map((card) => {
      const entryType =
        card.entryType || detectEntryType(card.word, card.partOfSpeech, card.englishMeaning);
      const topicId = classifyTopic({
        word: card.word,
        englishMeaning: card.englishMeaning,
        vietnameseMeaning: card.vietnameseMeaning,
        example: card.example,
        partOfSpeech: card.partOfSpeech,
        entryType,
      });
      if (card.topicId !== topicId || card.entryType !== entryType) {
        const updated = { ...card, topicId, entryType, updatedAt: now };
        changedCards.push(updated);
        return updated;
      }
      return card;
    });

    if (changedCards.length > 0) {
      persistAll(decks, nextCards, topics, dailyLogs);
      if (user) {
        upsertCardsInCloud(user.uid, changedCards).catch(() => {});
      }
    }
  }, [cards, decks, topics, dailyLogs, persistAll, user]);

  const handleRateCard = useCallback(
    (cardId: string, rating: RatingLevel) => {
      let updatedCard: Flashcard | null = null;
      const nextCards = cards.map((card) => {
        if (card.id !== cardId) return card;
        const patch = calculateNextReview(card, rating);
        updatedCard = { ...card, ...patch };
        return updatedCard;
      });

      // Record unique cardId into today's daily study log (no duplicate counting!)
      const todayKey = getTodayDateKey();
      const existingLog = dailyLogs[todayKey];
      const existingIds = existingLog?.cardIds || [];
      let nextLogs = dailyLogs;
      let updatedLog: DailyStudyLog | null = null;

      if (!existingIds.includes(cardId)) {
        updatedLog = {
          date: todayKey,
          cardIds: [...existingIds, cardId],
          updatedAt: Date.now(),
        };
        nextLogs = {
          ...dailyLogs,
          [todayKey]: updatedLog,
        };
      }

      persistAll(decks, nextCards, topics, nextLogs);

      if (user) {
        if (updatedCard) {
          upsertCardsInCloud(user.uid, [updatedCard]).catch(() => {});
        }
        if (updatedLog) {
          upsertDailyLogInCloud(user.uid, updatedLog).catch(() => {});
        }
      }
    },
    [cards, dailyLogs, decks, topics, persistAll, user]
  );

  const handleSaveEditedCard = useCallback(
    (updated: Flashcard) => {
      const nextCards = cards.map((c) => (c.id === updated.id ? updated : c));
      persistAll(decks, nextCards, topics, dailyLogs);
      setEditingCard(null);
      if (user) {
        upsertCardsInCloud(user.uid, [updated]).catch(() => {});
      }
    },
    [cards, decks, topics, dailyLogs, persistAll, user]
  );

  const handleDeleteCard = useCallback(
    (cardId: string) => {
      const nextCards = cards.filter((c) => c.id !== cardId);
      persistAll(decks, nextCards, topics, dailyLogs);
      if (user) {
        deleteCardInCloud(user.uid, cardId).catch(() => {});
      }
    },
    [cards, decks, topics, dailyLogs, persistAll, user]
  );

  const handleImportCards = useCallback(
    (incomingCards: Flashcard[], focusTopicId: string | 'ALL') => {
      const existingByWord = new Map<string, Flashcard>();
      for (const card of cards) {
        existingByWord.set(card.word.toLowerCase(), card);
      }

      const upsertedList: Flashcard[] = [];
      const updatedMap = new Map<string, Flashcard>(cards.map((c) => [c.id, c]));

      for (const incoming of incomingCards) {
        const key = incoming.word.toLowerCase();
        const existing = existingByWord.get(key);
        if (existing) {
          const merged: Flashcard = {
            ...existing,
            topicId: incoming.topicId || existing.topicId,
            entryType: incoming.entryType || existing.entryType,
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
      persistAll(decks, nextCards, topics, dailyLogs);
      setSelectedTopicId(focusTopicId);
      setActiveTab('study');

      if (user && upsertedList.length > 0) {
        upsertCardsInCloud(user.uid, upsertedList).catch(() => {});
      }
    },
    [cards, decks, topics, dailyLogs, persistAll, user]
  );

  const handleRestoreBackup = useCallback(
    (backup: {
      decks: Deck[];
      cards: Flashcard[];
      topics?: Topic[];
      dailyLogs?: Record<string, DailyStudyLog>;
    }) => {
      const nextCards = backup.cards.map(normalizeCard);
      const nextTopics = ensureTopicsInitialized(backup.topics);
      const nextLogs = backup.dailyLogs || dailyLogs;
      persistAll(backup.decks, nextCards, nextTopics, nextLogs);
      if (user) {
        syncWorkspaceToCloud(user.uid, backup.decks, nextCards, nextTopics, nextLogs).catch(
          () => {}
        );
      }
    },
    [dailyLogs, persistAll, user]
  );

  const todayUniqueCount = todayKey ? dailyLogs[todayKey]?.cardIds?.length || 0 : 0;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#f8f7f4]/85 dark:bg-[#0f1115]/85 border-b border-stone-200/80 dark:border-stone-800">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-2 sm:gap-3">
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
                {t.brandSub}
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
              <span>{t.tabStudy}</span>
              {todayUniqueCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 text-[10px] font-bold">
                  {todayUniqueCount}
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
              <span>
                {t.tabLibrary} ({cards.length})
              </span>
            </button>
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t.btnImport}</span>
            </button>

            {/* VI / EN Language Switcher */}
            <button
              type="button"
              onClick={toggleLanguage}
              title={lang === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#181b22] text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-bold"
            >
              <Languages className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{lang === 'vi' ? 'VI' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Light mode' : 'Dark mode'}
              className="p-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#181b22] text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {isFirebaseConfigured ? (
              user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  title={user.email || 'Cloud Sync'}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
                >
                  {isSyncing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Cloud className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden md:inline max-w-[90px] truncate">
                    {user.displayName || 'Cloud'}
                  </span>
                  <LogOut className="w-3.5 h-3.5 opacity-70" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#181b22] text-stone-700 dark:text-stone-200 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{t.signInGoogle}</span>
                </button>
              )
            ) : (
              <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#181b22] text-stone-500 dark:text-stone-400 text-xs font-medium">
                <HardDrive className="w-3.5 h-3.5" />
                <span>{t.localMode}</span>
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
            topics={topics}
            cards={cards}
            dailyLogs={dailyLogs}
            lang={lang}
            selectedTopicId={selectedTopicId}
            onSelectTopic={setSelectedTopicId}
            onRateCard={handleRateCard}
            onEditCard={(card) => setEditingCard(card)}
            onOpenImport={() => setIsImportOpen(true)}
            isModalOpen={isImportOpen || Boolean(editingCard)}
          />
        ) : (
          <LibraryView
            topics={topics}
            decks={decks}
            cards={cards}
            dailyLogs={dailyLogs}
            lang={lang}
            onCreateTopic={handleCreateTopic}
            onRenameTopic={handleRenameTopic}
            onDeleteTopic={handleDeleteTopic}
            onAutoClassifyAll={handleAutoClassifyAll}
            onStudyTopic={(topicId) => {
              setSelectedTopicId(topicId);
              setActiveTab('study');
            }}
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
          topics={topics}
          defaultTopicId={selectedTopicId}
          lang={lang}
          onClose={() => setIsImportOpen(false)}
          onCreateTopic={handleCreateTopic}
          onImportCards={handleImportCards}
        />
      )}

      {editingCard && (
        <CardEditModal
          card={editingCard}
          topics={topics}
          lang={lang}
          onClose={() => setEditingCard(null)}
          onSave={handleSaveEditedCard}
        />
      )}
    </div>
  );
}
