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
import { buildCambridgeUrl } from './parser';
import { createSampleCards, createSampleDecks } from './sampleData';
import { sanitizeExternalUrl } from './security';
import { createDefaultTopics } from './topics';
import { DailyStudyLog, Deck, Flashcard, Topic } from './types';

function userStorageKeys(uid: string) {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '');
  return {
    decks: `anki_nlm_v2_${safeUid}_decks`,
    cards: `anki_nlm_v2_${safeUid}_cards`,
    topics: `anki_nlm_v2_${safeUid}_topics`,
    logs: `anki_nlm_v2_${safeUid}_daily_logs`,
  };
}

export interface WorkspaceData {
  decks: Deck[];
  cards: Flashcard[];
  topics: Topic[];
  dailyLogs: Record<string, DailyStudyLog>;
}

/**
 * Ensures any card has valid topicId, entryType, and sanitized http/https URLs.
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
    cambridgeUrl: sanitizeExternalUrl(raw.cambridgeUrl, buildCambridgeUrl(raw.word)),
    audioUrl: sanitizeExternalUrl(raw.audioUrl, ''),
  };
}

export function ensureTopicsInitialized(rawTopics?: Topic[]): Topic[] {
  const defaults = createDefaultTopics();
  if (!Array.isArray(rawTopics) || rawTopics.length === 0) {
    return defaults;
  }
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

/**
 * Saves cached workspace strictly scoped to a specific authenticated UID
 * so different accounts on the same browser can never read each other's data.
 */
export function saveUserLocalCache(
  uid: string,
  decks: Deck[],
  cards: Flashcard[],
  topics: Topic[],
  dailyLogs: Record<string, DailyStudyLog>
): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    const keys = userStorageKeys(uid);
    window.localStorage.setItem(keys.decks, JSON.stringify(decks));
    window.localStorage.setItem(keys.cards, JSON.stringify(cards));
    window.localStorage.setItem(keys.topics, JSON.stringify(topics));
    window.localStorage.setItem(keys.logs, JSON.stringify(dailyLogs));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function clearUserLocalCache(uid?: string): void {
  if (typeof window === 'undefined') return;
  try {
    // Clean up any legacy unscoped keys as well
    window.localStorage.removeItem('anki_nlm_decks_v1');
    window.localStorage.removeItem('anki_nlm_cards_v1');
    window.localStorage.removeItem('anki_nlm_topics_v1');
    window.localStorage.removeItem('anki_nlm_daily_logs_v1');

    if (uid) {
      const keys = userStorageKeys(uid);
      window.localStorage.removeItem(keys.decks);
      window.localStorage.removeItem(keys.cards);
      window.localStorage.removeItem(keys.topics);
      window.localStorage.removeItem(keys.logs);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function loadCloudData(uid: string): Promise<WorkspaceData> {
  if (!db) return createEphemeralGuestWorkspace();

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

  // Brand-new account: seed with clean sample data only (NEVER read another user's localStorage!)
  if (decks.length === 0 && cards.length === 0) {
    const fresh = createEphemeralGuestWorkspace();
    await syncWorkspaceToCloud(uid, fresh.decks, fresh.cards, fresh.topics, fresh.dailyLogs);
    saveUserLocalCache(uid, fresh.decks, fresh.cards, fresh.topics, fresh.dailyLogs);
    return fresh;
  }

  saveUserLocalCache(uid, decks, cards, topics, dailyLogs);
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

export async function deleteCardsInCloud(uid: string, cardIds: string[]): Promise<void> {
  if (!db || cardIds.length === 0) return;
  const CHUNK = 400;
  for (let i = 0; i < cardIds.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const cardId of cardIds.slice(i, i + CHUNK)) {
      batch.delete(doc(db, 'users', uid, 'cards', cardId));
    }
    await batch.commit();
  }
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
