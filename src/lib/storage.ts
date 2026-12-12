import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { createSampleCards, createSampleDecks } from './sampleData';
import { Deck, Flashcard } from './types';

const DECKS_STORAGE_KEY = 'anki_nlm_decks_v1';
const CARDS_STORAGE_KEY = 'anki_nlm_cards_v1';

export interface WorkspaceData {
  decks: Deck[];
  cards: Flashcard[];
}

export function loadLocalData(): WorkspaceData {
  if (typeof window === 'undefined') {
    return { decks: [], cards: [] };
  }

  try {
    const rawDecks = window.localStorage.getItem(DECKS_STORAGE_KEY);
    const rawCards = window.localStorage.getItem(CARDS_STORAGE_KEY);

    if (!rawDecks || !rawCards) {
      const now = Date.now();
      const decks = createSampleDecks(now);
      const cards = createSampleCards(now);
      saveLocalData(decks, cards);
      return { decks, cards };
    }

    const decks = JSON.parse(rawDecks) as Deck[];
    const cards = JSON.parse(rawCards) as Flashcard[];
    return {
      decks: Array.isArray(decks) ? decks : createSampleDecks(),
      cards: Array.isArray(cards) ? cards : createSampleCards(),
    };
  } catch {
    const now = Date.now();
    return {
      decks: createSampleDecks(now),
      cards: createSampleCards(now),
    };
  }
}

export function saveLocalData(decks: Deck[], cards: Flashcard[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DECKS_STORAGE_KEY, JSON.stringify(decks));
    window.localStorage.setItem(CARDS_STORAGE_KEY, JSON.stringify(cards));
  } catch {
    // Ignore quota errors cleanly
  }
}

export async function loadCloudData(uid: string): Promise<WorkspaceData> {
  if (!db) return loadLocalData();

  const decksSnap = await getDocs(collection(db, 'users', uid, 'decks'));
  const cardsSnap = await getDocs(collection(db, 'users', uid, 'cards'));

  const decks = decksSnap.docs.map((d) => d.data() as Deck);
  const cards = cardsSnap.docs.map((c) => c.data() as Flashcard);

  if (decks.length === 0 && cards.length === 0) {
    const local = loadLocalData();
    await syncWorkspaceToCloud(uid, local.decks, local.cards);
    return local;
  }

  saveLocalData(decks, cards);
  return { decks, cards };
}

export async function syncWorkspaceToCloud(
  uid: string,
  decks: Deck[],
  cards: Flashcard[]
): Promise<void> {
  if (!db) return;

  const batch = writeBatch(db);
  for (const deck of decks) {
    batch.set(doc(db, 'users', uid, 'decks', deck.id), deck);
  }
  for (const card of cards) {
    batch.set(doc(db, 'users', uid, 'cards', card.id), card);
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
      batch.set(doc(db, 'users', uid, 'cards', card.id), card);
    }
    await batch.commit();
  }
}

export async function deleteCardInCloud(uid: string, cardId: string): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, 'users', uid, 'cards', cardId));
}
