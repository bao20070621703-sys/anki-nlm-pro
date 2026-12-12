import { DEFAULT_TOPIC_ID } from './topics';
import { EntryType } from './types';

const PHRASAL_PARTICLES = new Set([
  'up',
  'down',
  'in',
  'out',
  'on',
  'off',
  'over',
  'away',
  'back',
  'through',
  'into',
  'for',
  'after',
  'with',
  'about',
  'around',
  'by',
  'aside',
  'apart',
  'forward',
  'along',
  'across',
  'against',
  'to',
  'of',
  'at',
  'from',
]);

const COMMON_PHRASAL_VERBS_FIRST = new Set([
  'act', 'add', 'ask', 'back', 'blow', 'break', 'bring', 'burn', 'call', 'calm',
  'care', 'carry', 'catch', 'check', 'cheer', 'clean', 'clear', 'close', 'come',
  'count', 'cut', 'deal', 'do', 'draw', 'dress', 'drop', 'end', 'fall', 'figure',
  'fill', 'find', 'follow', 'get', 'give', 'go', 'grow', 'hand', 'hang', 'head',
  'hold', 'keep', 'kick', 'knock', 'lay', 'lead', 'leave', 'let', 'line', 'live',
  'log', 'look', 'make', 'mix', 'move', 'open', 'pass', 'pay', 'pick', 'play',
  'point', 'pull', 'push', 'put', 'reach', 'read', 'rule', 'run', 'save', 'see',
  'send', 'set', 'settle', 'show', 'shut', 'sign', 'sit', 'slip', 'slow', 'sort',
  'speak', 'stand', 'start', 'stay', 'step', 'stick', 'stop', 'sum', 'switch',
  'take', 'talk', 'tear', 'think', 'throw', 'tie', 'try', 'turn', 'use', 'wait',
  'wake', 'walk', 'warm', 'watch', 'wear', 'wind', 'wipe', 'work', 'wrap', 'write',
]);

const KNOWN_IDIOM_MARKERS = [
  'break the ice',
  'piece of cake',
  'once in a blue moon',
  'bite the bullet',
  'under the weather',
  'hit the nail',
  'burn the midnight oil',
  'cost an arm',
  'spill the beans',
  'let the cat out',
  'silver lining',
  'blessing in disguise',
  'ball is in your court',
  'cut corners',
  'get out of hand',
  'hang in there',
  'pull someone',
  'on cloud nine',
  'raining cats and dogs',
  'speak of the devil',
  'the last straw',
  'a dime a dozen',
  'barking up the wrong tree',
  'beat around the bush',
  'better late than never',
  'call it a day',
  'no pain no gain',
  'time flies',
  'miss the boat',
  'on the fence',
  'out of the blue',
  'rule of thumb',
  'think outside the box',
];

export function detectEntryType(
  rawWord: string,
  partOfSpeech?: string,
  englishMeaning?: string
): EntryType {
  const posLower = (partOfSpeech || '').trim().toLowerCase();
  const meaningLower = (englishMeaning || '').trim().toLowerCase();
  const normalized = rawWord.trim().toLowerCase().replace(/\s+/g, ' ');
  const tokens = normalized.split(' ').filter(Boolean);

  // 1. Respect explicit part-of-speech hints first
  if (posLower.includes('idiom') || posLower.includes('proverb') || posLower.includes('saying')) {
    return 'idiom';
  }
  if (posLower.includes('phrasal verb') || posLower === 'phrasal') {
    return 'phrasal_verb';
  }
  if (posLower.includes('phrase') || posLower.includes('collocation') || posLower.includes('expression')) {
    return 'phrase';
  }

  // 2. Single word
  if (tokens.length <= 1) {
    return 'word';
  }

  // 3. Known idiom patterns or figurative hints
  if (
    KNOWN_IDIOM_MARKERS.some((marker) => normalized.includes(marker)) ||
    meaningLower.includes('idiom') ||
    meaningLower.includes('figurative') ||
    meaningLower.includes('proverb')
  ) {
    return 'idiom';
  }

  // 4. Phrasal verb heuristic: 2-3 words starting with common verb + ending in particle
  const firstToken = tokens[0];
  const lastToken = tokens[tokens.length - 1];
  const secondToken = tokens[1];
  if (
    tokens.length >= 2 &&
    tokens.length <= 3 &&
    COMMON_PHRASAL_VERBS_FIRST.has(firstToken) &&
    (PHRASAL_PARTICLES.has(secondToken) || PHRASAL_PARTICLES.has(lastToken))
  ) {
    return 'phrasal_verb';
  }

  // 5. Longer figurative expressions (4+ words) default to idiom if they look like a clause/metaphor, otherwise phrase
  if (tokens.length >= 4 && !/^(in|on|at|by|for|with|from|as|to|of)\b/.test(firstToken)) {
    return 'idiom';
  }

  return 'phrase';
}

interface TopicKeywordRule {
  topicId: string;
  keywords: string[];
}

const TOPIC_RULES: TopicKeywordRule[] = [
  {
    topicId: 'work-business',
    keywords: [
      'business', 'company', 'office', 'work', 'career', 'job', 'manage', 'manager',
      'strategy', 'strategic', 'pragmatic', 'efficient', 'efficiency', 'productivity',
      'schedule', 'deadline', 'project', 'team', 'leader', 'leadership', 'client',
      'market', 'finance', 'profit', 'revenue', 'economy', 'economic', 'negotiate',
      'contract', 'enterprise', 'corporate', 'startup', 'launch', 'execute', 'carry out',
      'implement', 'plan', 'organization', 'organize', 'kế hoạch', 'công việc', 'kinh doanh',
      'lịch trình', 'hiệu quả', 'năng suất', 'dự án', 'thực tế', 'thực hiện', 'doanh nghiệp',
      'tài chính', 'quản lý', 'chiến lược', 'sự nghiệp',
    ],
  },
  {
    topicId: 'technology-science',
    keywords: [
      'technology', 'digital', 'computer', 'software', 'hardware', 'internet', 'network',
      'algorithm', 'data', 'ai', 'robot', 'device', 'smartphone', 'ubiquitous', 'innovate',
      'innovation', 'science', 'scientific', 'experiment', 'research', 'physics', 'biology',
      'chemistry', 'laboratory', 'quantum', 'cyber', 'system', 'platform', 'automation',
      'công nghệ', 'khoa học', 'phần mềm', 'dữ liệu', 'thiết bị', 'mạng', 'kỹ thuật',
      'thí nghiệm', 'điện thoại', 'tự động', 'hệ thống',
    ],
  },
  {
    topicId: 'education-academic',
    keywords: [
      'study', 'learn', 'education', 'school', 'university', 'college', 'academic',
      'thesis', 'essay', 'theory', 'hypothesis', 'analyze', 'analysis', 'evidence',
      'scholar', 'curriculum', 'lecture', 'exam', 'vocabulary', 'memorize', 'method',
      'paradigm', 'scrutinize', 'substantiate', 'corroborate', 'coherent', 'elaborate',
      'học tập', 'giáo dục', 'nghiên cứu', 'lý thuyết', 'phân tích', 'chứng minh',
      'trường học', 'từ vựng', 'ghi nhớ', 'học thuật', 'luận văn',
    ],
  },
  {
    topicId: 'emotions-mindset',
    keywords: [
      'emotion', 'feeling', 'happy', 'sad', 'angry', 'anxious', 'stress', 'calm',
      'mind', 'mental', 'psychology', 'resilient', 'resilience', 'confident', 'courage',
      'attitude', 'optimistic', 'pessimistic', 'empathy', 'compassion', 'ambivalent',
      'complacent', 'equanimity', 'setback', 'overcome', 'personality', 'character',
      'cảm xúc', 'tâm lý', 'kiên cường', 'bền bỉ', 'tự tin', 'tư duy', 'tính cách',
      'tinh thần', 'lạc quan', 'bi quan', 'căng thẳng', 'phục hồi',
    ],
  },
  {
    topicId: 'society-culture',
    keywords: [
      'society', 'social', 'culture', 'cultural', 'community', 'public', 'media',
      'fame', 'celebrity', 'ephemeral', 'tradition', 'history', 'art', 'music', 'film',
      'politics', 'government', 'law', 'policy', 'global', 'citizen', 'generation',
      'controversial', 'diverse', 'diversity', 'xã hội', 'văn hoá', 'cộng đồng',
      'truyền thông', 'nổi tiếng', 'lịch sử', 'chính trị', 'pháp luật', 'nghệ thuật',
      'phù du', 'ngắn ngủi', 'đa dạng',
    ],
  },
  {
    topicId: 'nature-environment',
    keywords: [
      'nature', 'natural', 'environment', 'climate', 'weather', 'earth', 'planet',
      'forest', 'ocean', 'river', 'mountain', 'animal', 'plant', 'ecology', 'ecosystem',
      'sustainable', 'sustainability', 'pollution', 'energy', 'carbon', 'green', 'wildlife',
      'thiên nhiên', 'môi trường', 'khí hậu', 'thời tiết', 'rừng', 'biển', 'động vật',
      'sinh thái', 'bền vững', 'ô nhiễm',
    ],
  },
  {
    topicId: 'daily-life',
    keywords: [
      'daily', 'routine', 'morning', 'home', 'house', 'family', 'friend', 'food',
      'travel', 'shopping', 'health', 'sleep', 'exercise', 'hobby', 'conversation',
      'communicate', 'communication', 'meet', 'meeting', 'chat', 'break the ice',
      'in the long run', 'hằng ngày', 'gia đình', 'bạn bè', 'giao tiếp', 'sức khoẻ',
      'du lịch', 'thói quen', 'cuộc sống', 'đời sống', 'trò chuyện', 'lâu dài',
    ],
  },
];

export function classifyTopic(input: {
  word: string;
  englishMeaning?: string;
  vietnameseMeaning?: string;
  example?: string;
  partOfSpeech?: string;
  entryType?: EntryType;
}): string {
  const combined = [
    input.word,
    input.englishMeaning || '',
    input.vietnameseMeaning || '',
    input.example || '',
  ]
    .join(' ')
    .toLowerCase();

  let bestTopic = DEFAULT_TOPIC_ID;
  let bestScore = 0;

  for (const rule of TOPIC_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (combined.includes(kw)) {
        // Longer keyword or match in the word itself gets slightly higher weight
        score += kw.includes(' ') ? 3 : input.word.toLowerCase().includes(kw) ? 3 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestTopic = rule.topicId;
    }
  }

  if (bestScore > 0) {
    return bestTopic;
  }

  // If no strong domain match and it's an idiom/phrasal verb/phrase, place in idioms-expressions
  const entryType =
    input.entryType || detectEntryType(input.word, input.partOfSpeech, input.englishMeaning);
  if (entryType === 'idiom' || entryType === 'phrasal_verb' || entryType === 'phrase') {
    return 'idioms-expressions';
  }

  return DEFAULT_TOPIC_ID;
}
