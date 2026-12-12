import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { classifyTopic, detectEntryType } from './classifier';
import { db } from './firebase';
import { createSampleCards, createSampleDecks } from './sampleData';
import { createDefaultTopics } from './topics';
import { DailyStudyLog, Deck, Flashcard, Topic } from './types';

const DECKS_STORAGE_KEY = 'anki_nlm_decks_v1';
const CARDS_STORAGE_KEY = 'anki_nlm_cards_v1';
const TOPICS_STORAGE_KEY = 'anki_nlm_topics_v1';
const DAILY_LOGS_STORAGE_KEY = 'anki_nlm_daily_logs_v1';

export interface WorkspaceData {
  decks: Deck[];
  cards: Flashcard[];
  topics: Topic[];
  dailyLogs: Record<string, DailyStudyLog>;
}

/**
 * Ensures any older card lacking `topicId` or `entryType` is seamlessly migrated.
 */
export function normalizeCard(raw: Flashcard): Flashcard {
  const entryType =
    raw.entryType || detectEntryType(raw.word, raw.partOfSpeech, raw.englishMeaning);
  const topicId =
    raw.topicId ||
    classifyTopic({
      word: raw.word,
      englishMeaning: raw.englishMeaning,
      vietnameseMeaning: raw.vietnameseMeaning,
      example: raw.example,
      partOfSpeech: raw.partOfSpeech,
      entryType,
    });
  return {
    ...raw,
    entryType,
    topicId,
  };
}

export function ensureTopicsInitialized(rawTopics?: Topic[]): Topic[] {
  const defaults = createDefaultTopics();
  if (!Array.isArray(rawTopics) || rawTopics.length === 0) {
    return defaults;
  }
  // Keep user's existing topics (including renamed ones) and append any missing default topics
  const existingIds = new Set(rawTopics.map((t) => t.id));
  const merged = [...rawTopics];
  for (const def of defaults) {
    if (!existingIds.has(def.id)) {
      merged.push(def);
    }
  }
  return merged;
}

export function createEphemeralGuestWorkspace(): WorkspaceData {
  const now = Date.now();
  return {
    decks: createSampleDecks(now),
    cards: createSampleCards(now),
    topics: createDefaultTopics(now),
    dailyLogs: {},
  };
}

export function loadLocalData(): WorkspaceData {
  if (typeof window === 'undefined') {
    return { decks: [], cards: [], topics: [], dailyLogs: {} };
  }

  try {
    const rawDecks = window.localStorage.getItem(DECKS_STORAGE_KEY);
    const rawCards = window.localStorage.getItem(CARDS_STORAGE_KEY);
    const rawTopics = window.localStorage.getItem(TOPICS_STORAGE_KEY);
    const rawLogs = window.localStorage.getItem(DAILY_LOGS_STORAGE_KEY);

    if (!rawDecks || !rawCards) {
      const now = Date.now();
      const decks = createSampleDecks(now);
      const cards = createSampleCards(now);
      const topics = createDefaultTopics(now);
      const dailyLogs: Record<string, DailyStudyLog> = {};
      saveLocalData(decks, cards, topics, dailyLogs);
      return { decks, cards, topics, dailyLogs };
    }

    const decks = JSON.parse(rawDecks) as Deck[];
    const parsedCards = JSON.parse(rawCards) as Flashcard[];
    const parsedTopics = rawTopics ? (JSON.parse(rawTopics) as Topic[]) : undefined;
    const parsedLogs = rawLogs ? (JSON.parse(rawLogs) as Record<string, DailyStudyLog>) : {};

    const normalizedCards = Array.isArray(parsedCards)
      ? parsedCards.map(normalizeCard)
      : createSampleCards();
    const topics = ensureTopicsInitialized(parsedTopics);
    const dailyLogs = parsedLogs && typeof parsedLogs === 'object' ? parsedLogs : {};

    return {
      decks: Array.isArray(decks) ? decks : createSampleDecks(),
      cards: normalizedCards,
      topics,
      dailyLogs,
    };
  } catch {
    const now = Date.now();
    return {
      decks: createSampleDecks(now),
      cards: createSampleCards(now),
      topics: createDefaultTopics(now),
      dailyLogs: {},
    };
  }
}

export function saveLocalData(
  decks: Deck[],
  cards: Flashcard[],
  topics: Topic[],
  dailyLogs: Record<string, DailyStudyLog>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DECKS_STORAGE_KEY, JSON.stringify(decks));
    window.localStorage.setItem(CARDS_STORAGE_KEY, JSON.stringify(cards));
    window.localStorage.setItem(TOPICS_STORAGE_KEY, JSON.stringify(topics));
    window.localStorage.setItem(DAILY_LOGS_STORAGE_KEY, JSON.stringify(dailyLogs));
  } catch {
    // Ignore quota errors cleanly
  }
}

export async function loadCloudData(uid: string): Promise<WorkspaceData> {
  if (!db) return loadLocalData();

  const [decksSnap, cardsSnap, topicsSnap, logsSnap] = await Promise.all([
    getDocs(collection(db, 'users', uid, 'decks')),
    getDocs(collection(db, 'users', uid, 'cards')),
    getDocs(collection(db, 'users', uid, 'topics')).catch(() => null),
    getDocs(collection(db, 'users', uid, 'dailyLogs')).catch(() => null),
  ]);

  const decks = decksSnap.docs.map((d) => d.data() as Deck);
  const cards = cardsSnap.docs.map((c) => normalizeCard(c.data() as Flashcard));
  const cloudTopics = topicsSnap ? topicsSnap.docs.map((t) => t.data() as Topic) : [];
  const topics = ensureTopicsInitialized(cloudTopics);

  const dailyLogs: Record<string, DailyStudyLog> = {};
  if (logsSnap) {
    for (const logDoc of logsSnap.docs) {
      const data = logDoc.data() as DailyStudyLog;
      if (data?.date) {
        dailyLogs[data.date] = data;
      }
    }
  }

  if (decks.length === 0 && cards.length === 0) {
    const local = loadLocalData();
    await syncWorkspaceToCloud(uid, local.decks, local.cards, local.topics, local.dailyLogs);
    return local;
  }

  saveLocalData(decks, cards, topics, dailyLogs);
  return { decks, cards, topics, dailyLogs };
}

export async function syncWorkspaceToCloud(
  uid: string,
  decks: Deck[],
  cards: Flashcard[],
  topics: Topic[],
  dailyLogs: Record<string, DailyStudyLog>
): Promise<void> {
  if (!db) return;

  const batch = writeBatch(db);
  for (const deck of decks) {
    batch.set(doc(db, 'users', uid, 'decks', deck.id), deck);
  }
  for (const topic of topics) {
    batch.set(doc(db, 'users', uid, 'topics', topic.id), topic);
  }
  for (const card of cards.slice(0, 350)) {
    batch.set(doc(db, 'users', uid, 'cards', card.id), normalizeCard(card));
  }
  for (const log of Object.values(dailyLogs).slice(0, 60)) {
    batch.set(doc(db, 'users', uid, 'dailyLogs', log.date), log);
  }
  await batch.commit();
}

export async function upsertDeckInCloud(uid: string, deck: Deck): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, 'users', uid, 'decks', deck.id), deck);
}

export async function deleteDeckInCloud(
  uid: string,
  deckId: string,
  cardIdsInDeck: string[]
): Promise<void> {
  if (!db) return;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', uid, 'decks', deckId));
  for (const cardId of cardIdsInDeck) {
    batch.delete(doc(db, 'users', uid, 'cards', cardId));
  }
  await batch.commit();
}

export async function upsertCardsInCloud(uid: string, cards: Flashcard[]): Promise<void> {
  if (!db || cards.length === 0) return;
  const CHUNK = 400;
  for (let i = 0; i < cards.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const card of cards.slice(i, i + CHUNK)) {
      batch.set(doc(db, 'users', uid, 'cards', card.id), normalizeCard(card));
    }
    await batch.commit();
  }
}

export async function deleteCardInCloud(uid: string, cardId: string): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, 'users', uid, 'cards', cardId));
}

export async function upsertTopicInCloud(uid: string, topic: Topic): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, 'users', uid, 'topics', topic.id), topic);
}

export async function deleteTopicInCloud(uid: string, topicId: string): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, 'users', uid, 'topics', topicId));
}

export async function upsertDailyLogInCloud(uid: string, log: DailyStudyLog): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, 'users', uid, 'dailyLogs', log.date), log);
}
