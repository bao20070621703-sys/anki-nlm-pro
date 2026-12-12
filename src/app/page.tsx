'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpenCheck,
  Library,
  Plus,
  Moon,
  Sun,
  Cloud,
  LogIn,
  LogOut,
  Loader2,
  Languages,
  AlertTriangle,
  UserX,
} from 'lucide-react';
import { getRedirectResult, onAuthStateChanged, signOut, User } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '@/lib/firebase';
import { calculateNextReview } from '@/lib/srs';
import { classifyTopic, detectEntryType } from '@/lib/classifier';
import { DEFAULT_TOPIC_ID } from '@/lib/topics';
import { getTodayDateKey, UI_TEXT } from '@/lib/i18n';
import {
  clearUserLocalCache,
  createEphemeralGuestWorkspace,
  deleteCardInCloud,
  deleteTopicInCloud,
  ensureTopicsInitialized,
  loadCloudData,
  normalizeCard,
  saveUserLocalCache,
  syncWorkspaceToCloud,
  upsertCardsInCloud,
  upsertDailyLogInCloud,
  upsertTopicInCloud,
} from '@/lib/storage';
import { AppLanguage, DailyStudyLog, Deck, Flashcard, RatingLevel, Topic } from '@/lib/types';
import AuthGate from '@/components/AuthGate';
import BrandLogo from '@/components/BrandLogo';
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
  const [isAuthResolved, setIsAuthResolved] = useState(!isFirebaseConfigured);
  const [isGuest, setIsGuest] = useState(false);

  const [lang, setLang] = useState<AppLanguage>('vi');
  const [todayKey, setTodayKey] = useState<string>('');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);
  const [isDark, setIsDark] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [authRedirectError, setAuthRedirectError] = useState('');

  const t = UI_TEXT[lang];

  // Hydrate theme, language, and current date on client mount
  useEffect(() => {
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

  const hydrateUserWorkspace = useCallback(async (signedInUser: User) => {
    setUser(signedInUser);
    setIsGuest(false);
    setAuthRedirectError('');
    setIsAuthResolved(true);

    // Seed immediately so the user enters the study screen with zero delay
    setDecks((prev) => (prev.length > 0 ? prev : createEphemeralGuestWorkspace().decks));
    setCards((prev) => (prev.length > 0 ? prev : createEphemeralGuestWorkspace().cards));
    setTopics((prev) => (prev.length > 0 ? prev : createEphemeralGuestWorkspace().topics));

    setIsSyncing(true);
    try {
      const cloud = await loadCloudData(signedInUser.uid);
      setDecks(cloud.decks);
      setCards(cloud.cards);
      setTopics(cloud.topics);
      setDailyLogs(cloud.dailyLogs);
    } catch {
      // Keep local/seeded workspace if Firestore rules or network fail
    } finally {
      setIsSyncing(false);
    }
  }, []);

  // Listen to Firebase Auth state (including any pending redirect sign-in)
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setIsAuthResolved(true);
      return;
    }

    getRedirectResult(auth)
      .then((res) => {
        if (res?.user) {
          hydrateUserWorkspace(res.user);
        }
      })
      .catch((err: unknown) => {
        const code = (err as { code?: string })?.code;
        if (code && code !== 'auth/popup-closed-by-user') {
          setAuthRedirectError(`Đăng nhập Google thất bại (${code}).`);
        }
      });

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      if (nextUser) {
        hydrateUserWorkspace(nextUser);
      } else {
        setUser(null);
        setIsAuthResolved(true);
      }
    });

    return () => unsubscribe();
  }, [hydrateUserWorkspace]);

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

  const handleEnterGuest = () => {
    // Strictly in-memory ephemeral workspace: wiped completely on exit/refresh
    const guestWorkspace = createEphemeralGuestWorkspace();
    setDecks(guestWorkspace.decks);
    setCards(guestWorkspace.cards);
    setTopics(guestWorkspace.topics);
    setDailyLogs({});
    setSelectedTopicId('ALL');
    setActiveTab('study');
    setIsGuest(true);
  };

  const handlePromptSignInFromGuest = () => {
    setIsGuest(false);
  };

  const handleSignOut = async () => {
    const previousUid = user?.uid;
    if (auth) {
      await signOut(auth);
    }
    clearUserLocalCache(previousUid);
    setIsGuest(false);
    setDecks([]);
    setCards([]);
    setTopics([]);
    setDailyLogs({});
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
      // Scope local cache strictly to authenticated UID; NEVER persist in Guest Mode
      if (!isGuest && user) {
        saveUserLocalCache(user.uid, nextDecks, nextCards, nextTopics, nextLogs);
      }
    },
    [isGuest, user]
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
      if (user && !isGuest) {
        upsertTopicInCloud(user.uid, topic).catch(() => {});
      }
      return topic;
    },
    [topics, decks, cards, dailyLogs, persistAll, user, isGuest]
  );

  const handleRenameTopic = useCallback(
    (topicId: string, newName: string) => {
      let updatedTopic: Topic | null = null;
      const nextTopics = topics.map((tp) => {
        if (tp.id !== topicId) return tp;
        updatedTopic =
          lang === 'en' ? { ...tp, nameEn: newName } : { ...tp, nameVi: newName };
        return updatedTopic;
      });
      persistAll(decks, cards, nextTopics, dailyLogs);
      if (user && !isGuest && updatedTopic) {
        upsertTopicInCloud(user.uid, updatedTopic).catch(() => {});
      }
    },
    [topics, lang, decks, cards, dailyLogs, persistAll, user, isGuest]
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
      if (user && !isGuest) {
        deleteTopicInCloud(user.uid, topicId).catch(() => {});
        if (movedCards.length > 0) {
          upsertCardsInCloud(user.uid, movedCards).catch(() => {});
        }
      }
    },
    [topics, cards, decks, dailyLogs, selectedTopicId, persistAll, user, isGuest]
  );

  const handleAutoClassifyAll = useCallback((): { total: number; updated: number } => {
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
      if (user && !isGuest) {
        upsertCardsInCloud(user.uid, changedCards).catch(() => {});
      }
    }
    return { total: cards.length, updated: changedCards.length };
  }, [cards, decks, topics, dailyLogs, persistAll, user, isGuest]);

  const handleRateCard = useCallback(
    (cardId: string, rating: RatingLevel) => {
      let updatedCard: Flashcard | null = null;
      const nextCards = cards.map((card) => {
        if (card.id !== cardId) return card;
        if (isGuest) {
          // Guest Mode: live session rating only (no time-based SRS schedule persisted)
          updatedCard = { ...card, rating, updatedAt: Date.now() };
          return updatedCard;
        }
        const patch = calculateNextReview(card, rating);
        updatedCard = { ...card, ...patch };
        return updatedCard;
      });

      // Only track daily unique-word progress for signed-in accounts (disabled in Guest Mode!)
      let nextLogs = dailyLogs;
      let updatedLog: DailyStudyLog | null = null;

      if (!isGuest && user) {
        const dateKey = getTodayDateKey();
        const existingLog = dailyLogs[dateKey];
        const existingIds = existingLog?.cardIds || [];
        if (!existingIds.includes(cardId)) {
          updatedLog = {
            date: dateKey,
            cardIds: [...existingIds, cardId],
            updatedAt: Date.now(),
          };
          nextLogs = {
            ...dailyLogs,
            [dateKey]: updatedLog,
          };
        }
      }

      persistAll(decks, nextCards, topics, nextLogs);

      if (user && !isGuest) {
        if (updatedCard) {
          upsertCardsInCloud(user.uid, [updatedCard]).catch(() => {});
        }
        if (updatedLog) {
          upsertDailyLogInCloud(user.uid, updatedLog).catch(() => {});
        }
      }
    },
    [cards, dailyLogs, decks, topics, persistAll, user, isGuest]
  );

  const handleSaveEditedCard = useCallback(
    (updated: Flashcard) => {
      const nextCards = cards.map((c) => (c.id === updated.id ? updated : c));
      persistAll(decks, nextCards, topics, dailyLogs);
      setEditingCard(null);
      if (user && !isGuest) {
        upsertCardsInCloud(user.uid, [updated]).catch(() => {});
      }
    },
    [cards, decks, topics, dailyLogs, persistAll, user, isGuest]
  );

  const handleDeleteCard = useCallback(
    (cardId: string) => {
      const nextCards = cards.filter((c) => c.id !== cardId);
      persistAll(decks, nextCards, topics, dailyLogs);
      if (user && !isGuest) {
        deleteCardInCloud(user.uid, cardId).catch(() => {});
      }
    },
    [cards, decks, topics, dailyLogs, persistAll, user, isGuest]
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

      if (user && !isGuest && upsertedList.length > 0) {
        upsertCardsInCloud(user.uid, upsertedList).catch(() => {});
      }
    },
    [cards, decks, topics, dailyLogs, persistAll, user, isGuest]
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
      const nextLogs = isGuest ? {} : backup.dailyLogs || dailyLogs;
      persistAll(backup.decks, nextCards, nextTopics, nextLogs);
      if (user && !isGuest) {
        syncWorkspaceToCloud(user.uid, backup.decks, nextCards, nextTopics, nextLogs).catch(
          () => {}
        );
      }
    },
    [dailyLogs, persistAll, user, isGuest]
  );

  // Loading state while checking auth session
  if (!isHydrated || !isAuthResolved) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8f7f4] dark:bg-[#0f1115] text-stone-400">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  // Auth Gate: show Sign-in / Register / Continue as Guest screen when not signed in and not in Guest Mode
  if (!user && !isGuest) {
    return (
      <AuthGate
        lang={lang}
        isDark={isDark}
        initialError={authRedirectError}
        onToggleLang={toggleLanguage}
        onToggleTheme={toggleTheme}
        onAuthSuccess={hydrateUserWorkspace}
        onContinueAsGuest={handleEnterGuest}
      />
    );
  }

  const todayUniqueCount =
    !isGuest && todayKey ? dailyLogs[todayKey]?.cardIds?.length || 0 : 0;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#f8f7f4]/85 dark:bg-[#0f1115]/85 border-b border-stone-200/80 dark:border-stone-800">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-2 sm:gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <BrandLogo size="sm" />
            <div className="hidden sm:block">
              <div className="text-sm font-extrabold tracking-tight text-stone-900 dark:text-stone-50 leading-none">
                Anki NLM
              </div>
              <div className="text-xs text-stone-600 dark:text-stone-300 mt-0.5">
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
              {!isGuest && todayUniqueCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200 text-xs font-bold">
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
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t.btnImport}</span>
            </button>

            <button
              type="button"
              onClick={toggleLanguage}
              title={lang === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#181b22] text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-bold"
            >
              <Languages className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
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

            {user ? (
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
                  {user.displayName || user.email?.split('@')[0] || 'Cloud'}
                </span>
                <LogOut className="w-3.5 h-3.5 opacity-70" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePromptSignInFromGuest}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/50"
              >
                <UserX className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Guest</span>
                <LogIn className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Prominent Ephemeral Guest Warning Banner */}
      {isGuest && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/90 dark:border-amber-900/60">
          <div className="max-w-6xl mx-auto px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start sm:items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                <strong>{t.guestBannerTitle}:</strong> {t.guestBannerDesc}
              </span>
            </div>
            <button
              type="button"
              onClick={handlePromptSignInFromGuest}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shrink-0 self-start sm:self-auto shadow-sm"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t.guestSignInCta}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'study' ? (
          <StudyView
            topics={topics}
            cards={cards}
            dailyLogs={dailyLogs}
            lang={lang}
            isGuest={isGuest}
            selectedTopicId={selectedTopicId}
            onSelectTopic={setSelectedTopicId}
            onRateCard={handleRateCard}
            onEditCard={(card) => setEditingCard(card)}
            onOpenImport={() => setIsImportOpen(true)}
            onPromptSignIn={handlePromptSignInFromGuest}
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
