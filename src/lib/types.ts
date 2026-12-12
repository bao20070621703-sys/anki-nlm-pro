export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' | 'C2+' | 'UNKNOWN';

export type RatingLevel = 'unlearned' | 'somewhat' | 'mastered';

export interface Flashcard {
  id: string;
  deckId: string;
  word: string;
  partOfSpeech: string;
  ipa: string;
  audioUrl: string;
  cefr: CefrLevel;
  englishMeaning: string;
  example: string;
  vietnameseMeaning: string;
  cambridgeUrl: string;
  rating: RatingLevel | null;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextReviewAt: number;
  createdAt: number;
  updatedAt: number;
}

export interface Deck {
  id: string;
  name: string;
  description: string;
  createdAt: number;
}

export interface ParsedEntry {
  word: string;
  partOfSpeech?: string;
  ipa?: string;
  audioUrl?: string;
  cefr?: CefrLevel;
  englishMeaning?: string;
  example?: string;
  vietnameseMeaning?: string;
  cambridgeUrl?: string;
  isComplete: boolean;
}

export interface LookupResponse {
  entries: ParsedEntry[];
}
