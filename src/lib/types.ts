export type AppLanguage = 'vi' | 'en';

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' | 'C2+' | 'UNKNOWN';

export type RatingLevel = 'unlearned' | 'somewhat' | 'mastered';

export type EntryType = 'word' | 'phrasal_verb' | 'idiom' | 'phrase';

export type TurnBonusOption = 0 | 10 | 20 | 30 | 40 | 50;

export interface Topic {
  id: string;
  nameVi: string;
  nameEn: string;
  descriptionVi: string;
  descriptionEn: string;
  imageUrl: string;
  accentColor: string;
  isCustom: boolean;
  createdAt: number;
}

export interface DailyStudyLog {
  date: string; // YYYY-MM-DD
  cardIds: string[]; // Unique card IDs reviewed on this day
  updatedAt: number;
}

export interface Flashcard {
  id: string;
  deckId: string;
  topicId: string;
  entryType: EntryType;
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
  entryType?: EntryType;
  topicId?: string;
  ipa?: string;
  audioUrl?: string;
  cefr?: CefrLevel;
  englishMeaning?: string;
  example?: string;
  vietnameseMeaning?: string;
  cambridgeUrl?: string;
  isComplete: boolean;
  invalid?: boolean;
  invalidReasonVi?: string;
  invalidReasonEn?: string;
}

export interface SkippedItem {
  raw: string;
  reasonVi: string;
  reasonEn: string;
}

export interface ParseResult {
  entries: ParsedEntry[];
  skipped: SkippedItem[];
}

export interface LookupResponse {
  entries: ParsedEntry[];
}
