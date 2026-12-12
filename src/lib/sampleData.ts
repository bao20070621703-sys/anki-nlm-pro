import { Deck, Flashcard } from './types';

export const DEFAULT_DECK_ID = 'deck-sample-cefr';

export function createSampleDecks(now: number = Date.now()): Deck[] {
  return [
    {
      id: DEFAULT_DECK_ID,
      name: 'Mẫu CEFR (A2 → C2)',
      description: 'Bộ thẻ mẫu minh hoạ gợi ý ôn tập thông minh theo cấp độ CEFR.',
      createdAt: now,
    },
  ];
}

export function createSampleCards(now: number = Date.now()): Flashcard[] {
  const base = {
    deckId: DEFAULT_DECK_ID,
    audioUrl: '',
    rating: null,
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    nextReviewAt: now - 1000,
    createdAt: now,
    updatedAt: now,
  };

  return [
    {
      ...base,
      id: 'sample-schedule',
      word: 'schedule',
      partOfSpeech: 'noun',
      ipa: '/ˈʃedʒ.uːl/',
      cefr: 'A2',
      englishMeaning: 'A list of planned activities or things to be done showing the times or dates when they are intended to happen.',
      example: 'Everything went according to schedule during the product launch.',
      vietnameseMeaning: 'lịch trình, thời gian biểu, kế hoạch',
      cambridgeUrl: 'https://dictionary.cambridge.org/dictionary/english/schedule',
    },
    {
      ...base,
      id: 'sample-efficient',
      word: 'efficient',
      partOfSpeech: 'adjective',
      ipa: '/ɪˈfɪʃ.ənt/',
      cefr: 'B1',
      englishMeaning: 'Working or operating quickly and effectively in an organized way without wasting time or energy.',
      example: 'Spaced repetition is a highly efficient method for memorizing vocabulary.',
      vietnameseMeaning: 'hiệu quả, năng suất cao (ít lãng phí thời gian)',
      cambridgeUrl: 'https://dictionary.cambridge.org/dictionary/english/efficient',
    },
    {
      ...base,
      id: 'sample-resilient',
      word: 'resilient',
      partOfSpeech: 'adjective',
      ipa: '/rɪˈzɪl.i.ənt/',
      cefr: 'B2',
      englishMeaning: 'Able to quickly return to a previous good condition after problems, difficulty, or shock.',
      example: 'She proved remarkably resilient after overcoming several unexpected setbacks.',
      vietnameseMeaning: 'kiên cường, mau phục hồi, bền bỉ',
      cambridgeUrl: 'https://dictionary.cambridge.org/dictionary/english/resilient',
    },
    {
      ...base,
      id: 'sample-pragmatic',
      word: 'pragmatic',
      partOfSpeech: 'adjective',
      ipa: '/præɡˈmæt.ɪk/',
      cefr: 'B2',
      englishMeaning: 'Solving problems in a sensible, practical way that suits the conditions that really exist rather than obeying fixed theories.',
      example: 'We need to take a pragmatic approach to balancing speed and quality.',
      vietnameseMeaning: 'thực tế, thực dụng (giải quyết vấn đề sát thực tiễn)',
      cambridgeUrl: 'https://dictionary.cambridge.org/dictionary/english/pragmatic',
    },
    {
      ...base,
      id: 'sample-ubiquitous',
      word: 'ubiquitous',
      partOfSpeech: 'adjective',
      ipa: '/juːˈbɪk.wɪ.təs/',
      cefr: 'C1',
      englishMeaning: 'Present, appearing, or found everywhere at the same time.',
      example: 'Smartphones have become ubiquitous in modern daily communication.',
      vietnameseMeaning: 'có mặt ở khắp mọi nơi, phổ biến rộng khắp',
      cambridgeUrl: 'https://dictionary.cambridge.org/dictionary/english/ubiquitous',
    },
    {
      ...base,
      id: 'sample-ephemeral',
      word: 'ephemeral',
      partOfSpeech: 'adjective',
      ipa: '/ɪˈfem.ər.əl/',
      cefr: 'C2',
      englishMeaning: 'Lasting for only a very short time.',
      example: 'Fame on social media is often intense yet ephemeral.',
      vietnameseMeaning: 'phù du, ngắn ngủi, chóng tàn',
      cambridgeUrl: 'https://dictionary.cambridge.org/dictionary/english/ephemeral',
    },
  ];
}
