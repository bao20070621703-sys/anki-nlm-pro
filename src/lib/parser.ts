import { classifyTopic, detectEntryType } from './classifier';
import { CefrLevel, ParsedEntry } from './types';

const VIETNAMESE_CHAR_REGEX = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const URL_REGEX = /^https?:\/\/\S+$/i;
const INLINE_MARKDOWN_LINK_REGEX = /\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/i;
const INLINE_URL_REGEX = /(https?:\/\/[^\s)]+)/i;
const CEFR_TOKEN_REGEX = /^(A1|A2|B1|B2|C1|C2\+?)$/i;
const IPA_REGEX = /^\/.+\/$|^\[.+\]$/;
const POS_REGEX = /^(n\.|v\.|adj\.|adv\.|prep\.|conj\.|pron\.|interj\.|noun|verb|adjective|adverb|preposition|conjunction|idiom|phrase|phrasal verb)$/i;

export function buildCambridgeUrl(word: string): string {
  const slug = word
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-');
  return `https://dictionary.cambridge.org/dictionary/english/${encodeURIComponent(slug || word.trim().toLowerCase())}`;
}

export function isEntryComplete(entry: Partial<ParsedEntry>): boolean {
  return Boolean(
    entry.word?.trim() &&
      entry.englishMeaning?.trim() &&
      entry.vietnameseMeaning?.trim() &&
      entry.example?.trim() &&
      entry.cambridgeUrl?.trim()
  );
}

function extractUrlFromText(text: string): { url?: string; cleaned: string } {
  const mdMatch = text.match(INLINE_MARKDOWN_LINK_REGEX);
  if (mdMatch) {
    return {
      url: mdMatch[1].trim(),
      cleaned: text.replace(INLINE_MARKDOWN_LINK_REGEX, '').trim(),
    };
  }
  const bareMatch = text.match(INLINE_URL_REGEX);
  if (bareMatch) {
    return {
      url: bareMatch[1].trim(),
      cleaned: text.replace(INLINE_URL_REGEX, '').trim(),
    };
  }
  return { cleaned: text.trim() };
}

function cleanWordToken(raw: string): string {
  return raw
    .replace(/^["'“”]+/, '')
    .replace(/["'“”]+$/, '')
    .replace(/^[\s\-*•●◦▪]+/, '')
    .replace(/^\d+[.)\]]\s*/, '')
    .replace(/\((A1|A2|B1|B2|C1|C2\+?)\)/gi, '')
    .replace(/\[(A1|A2|B1|B2|C1|C2\+?)\]/gi, '')
    .trim();
}

function extractInlineCefr(raw: string): CefrLevel | undefined {
  const match = raw.match(/(?:\(|\[|\b)(A1|A2|B1|B2|C1|C2\+?)(?:\)|\]|\b)/i);
  if (!match) return undefined;
  return match[1].toUpperCase() as CefrLevel;
}

/**
 * Parses a heading line such as:
 *   "1. Notoriously (Khét tiếng, nổi tiếng vì điều gì đó xấu/cực đoan)"
 *   "2. Break the ice (Phá băng)"
 * into { word, vietnameseMeaning?, cefr? }.
 */
function parseHeaderLine(rawLine: string): {
  word: string;
  vietnameseMeaning?: string;
  cefr?: CefrLevel;
} {
  const withoutNum = rawLine
    .replace(/^["'“”\s]+/, '')
    .replace(/["'“”\s]+$/, '')
    .replace(/^[\s\-*•●◦▪]+/, '')
    .replace(/^\d+[.)\]]\s*/, '')
    .trim();

  const cefr = extractInlineCefr(withoutNum);

  // Check trailing parenthetical meaning: e.g. "Notoriously (Khét tiếng, ...)"
  const parenMatch = withoutNum.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
  if (parenMatch) {
    const candidateWord = cleanWordToken(parenMatch[1]);
    const inside = parenMatch[2].trim();
    if (candidateWord && inside && !CEFR_TOKEN_REGEX.test(inside)) {
      return {
        word: candidateWord,
        vietnameseMeaning: inside,
        cefr,
      };
    }
  }

  return {
    word: cleanWordToken(withoutNum),
    cefr,
  };
}

function finalizeEntry(partial: Partial<ParsedEntry>): ParsedEntry | null {
  const rawWord = partial.word ? cleanWordToken(partial.word) : '';
  if (!rawWord) return null;

  const cefr = partial.cefr || extractInlineCefr(partial.word || '');
  const entryType =
    partial.entryType || detectEntryType(rawWord, partial.partOfSpeech, partial.englishMeaning);
  const topicId =
    partial.topicId ||
    classifyTopic({
      word: rawWord,
      partOfSpeech: partial.partOfSpeech,
      englishMeaning: partial.englishMeaning,
      vietnameseMeaning: partial.vietnameseMeaning,
      example: partial.example,
      entryType,
    });

  const entry: ParsedEntry = {
    word: rawWord,
    partOfSpeech: partial.partOfSpeech?.trim() || undefined,
    entryType,
    topicId,
    ipa: partial.ipa?.trim() || undefined,
    audioUrl: partial.audioUrl?.trim() || undefined,
    cefr,
    englishMeaning: partial.englishMeaning?.trim() || undefined,
    example: partial.example?.trim() || undefined,
    vietnameseMeaning: partial.vietnameseMeaning?.trim() || undefined,
    cambridgeUrl: partial.cambridgeUrl?.trim() || undefined,
    isComplete: false,
  };

  entry.isComplete = isEntryComplete(entry);
  if (!entry.cambridgeUrl) {
    entry.cambridgeUrl = buildCambridgeUrl(rawWord);
  }
  return entry;
}

function parseLabeledBlocks(lines: string[]): ParsedEntry[] | null {
  const labelPattern =
    /^(word|từ|từ vựng|term|vocab|en|english|nghĩa anh|nghĩa tiếng anh|definition|def|vi|vietnamese|nghĩa việt|nghĩa tiếng việt|nghĩa|meaning|ex|example|ví dụ|vd|link|cambridge|url|ipa|phiên âm|pos|loại từ|từ loại|part of speech|cefr|level|cấp độ)\s*[:：]\s*(.*)$/i;
  const numberedHeaderPattern = /^["'“”\s]*(?:[-*•]\s*)?\d+[.)\]]\s+(.+)$/;

  const labelMatches = lines.filter((line) => labelPattern.test(line.trim())).length;
  if (labelMatches < 2) return null;

  const entries: ParsedEntry[] = [];
  let current: Partial<ParsedEntry> = {};

  const flush = () => {
    const finalized = finalizeEntry(current);
    if (finalized) entries.push(finalized);
    current = {};
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (current.word) flush();
      continue;
    }

    const match = line.match(labelPattern);
    if (!match) {
      // Check if this line starts a new numbered entry (e.g. "2. Proximity (Sự gần gũi, ...)")
      const headerMatch = line.match(numberedHeaderPattern);
      if (headerMatch) {
        if (current.word) flush();
        const parsed = parseHeaderLine(line);
        current.word = parsed.word;
        if (parsed.vietnameseMeaning) current.vietnameseMeaning = parsed.vietnameseMeaning;
        if (parsed.cefr) current.cefr = parsed.cefr;
        continue;
      }

      // Unnumbered standalone heading line before labels
      if (!current.word && !line.startsWith('http')) {
        const parsed = parseHeaderLine(line);
        current.word = parsed.word;
        if (parsed.vietnameseMeaning) current.vietnameseMeaning = parsed.vietnameseMeaning;
        if (parsed.cefr) current.cefr = parsed.cefr;
      } else if (current.word && (current.englishMeaning || current.example)) {
        // A new unnumbered entry header without blank line
        flush();
        const parsed = parseHeaderLine(line);
        current.word = parsed.word;
        if (parsed.vietnameseMeaning) current.vietnameseMeaning = parsed.vietnameseMeaning;
        if (parsed.cefr) current.cefr = parsed.cefr;
      }
      continue;
    }

    const key = match[1].toLowerCase();
    const rawValue = match[2].trim();

    if (key === 'word' || key === 'từ' || key === 'từ vựng' || key === 'term' || key === 'vocab') {
      if (current.word) flush();
      const parsed = parseHeaderLine(rawValue);
      current.word = parsed.word;
      if (parsed.vietnameseMeaning) current.vietnameseMeaning = parsed.vietnameseMeaning;
      if (parsed.cefr) current.cefr = parsed.cefr;
    } else if (
      key === 'en' ||
      key === 'english' ||
      key === 'nghĩa anh' ||
      key === 'nghĩa tiếng anh' ||
      key === 'definition' ||
      key === 'def'
    ) {
      current.englishMeaning = rawValue.replace(/["”]+$/, '').trim();
    } else if (
      key === 'vi' ||
      key === 'vietnamese' ||
      key === 'nghĩa việt' ||
      key === 'nghĩa tiếng việt' ||
      key === 'nghĩa' ||
      key === 'meaning'
    ) {
      current.vietnameseMeaning = rawValue;
    } else if (key === 'ex' || key === 'example' || key === 'ví dụ' || key === 'vd') {
      current.example = rawValue.replace(/["”]+$/, '').trim();
    } else if (key === 'link' || key === 'cambridge' || key === 'url') {
      const { url } = extractUrlFromText(rawValue);
      current.cambridgeUrl = url || rawValue;
    } else if (key === 'ipa' || key === 'phiên âm') {
      current.ipa = rawValue;
    } else if (key === 'pos' || key === 'loại từ' || key === 'từ loại' || key === 'part of speech') {
      // Handle rich lines like: "Trạng từ (C1) |[Tra từ điển Cambridge](https://...)"
      const { url, cleaned: withoutUrl } = extractUrlFromText(rawValue);
      if (url && !current.cambridgeUrl) {
        current.cambridgeUrl = url;
      }
      const inlineCefr = extractInlineCefr(withoutUrl);
      if (inlineCefr && !current.cefr) {
        current.cefr = inlineCefr;
      }
      const cleanPos = withoutUrl
        .replace(/\|/g, ' ')
        .replace(/\((A1|A2|B1|B2|C1|C2\+?)\)/gi, '')
        .replace(/\[(A1|A2|B1|B2|C1|C2\+?)\]/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleanPos) {
        current.partOfSpeech = cleanPos;
      }
    } else if (key === 'cefr' || key === 'level' || key === 'cấp độ') {
      const cefr = extractInlineCefr(rawValue);
      if (cefr) {
        current.cefr = cefr;
      }
    }
  }

  if (current.word) flush();
  return entries.length > 0 ? entries : null;
}

function parseDelimitedLine(line: string, delimiter: string): ParsedEntry | null {
  const parts = line
    .split(delimiter)
    .map((part) => part.trim())
    .filter((part, idx, arr) => part.length > 0 || idx < arr.length - 1);

  if (parts.length < 2) return null;

  const partial: Partial<ParsedEntry> = {
    word: parts[0],
  };

  const remaining: string[] = [];
  for (let i = 1; i < parts.length; i += 1) {
    const token = parts[i];
    if (!token) continue;
    const { url } = extractUrlFromText(token);
    if (url || URL_REGEX.test(token)) {
      partial.cambridgeUrl = url || token;
    } else if (CEFR_TOKEN_REGEX.test(token)) {
      partial.cefr = token.toUpperCase() as CefrLevel;
    } else if (IPA_REGEX.test(token)) {
      partial.ipa = token;
    } else if (POS_REGEX.test(token)) {
      partial.partOfSpeech = token;
    } else {
      remaining.push(token);
    }
  }

  const vnIndex = remaining.findIndex((item) => VIETNAMESE_CHAR_REGEX.test(item));
  if (vnIndex !== -1) {
    partial.vietnameseMeaning = remaining[vnIndex];
    remaining.splice(vnIndex, 1);
  }

  if (remaining.length >= 1 && !partial.englishMeaning) {
    partial.englishMeaning = remaining[0];
  }
  if (remaining.length >= 2 && !partial.example) {
    partial.example = remaining[1];
  }
  if (remaining.length >= 3 && !partial.vietnameseMeaning) {
    partial.vietnameseMeaning = remaining[2];
  }

  return finalizeEntry(partial);
}

function parseSingleLine(line: string): ParsedEntry | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  if (/^(word|từ vựng|term)\s*[|,\t;]/i.test(trimmed)) {
    return null;
  }

  for (const delimiter of ['|', '\t', ';']) {
    if (trimmed.includes(delimiter)) {
      const parsed = parseDelimitedLine(trimmed, delimiter);
      if (parsed) return parsed;
    }
  }

  const separatorMatch = trimmed.match(/^(.+?)\s+(?:[-–—:]|=>|->)\s+(.+)$/);
  if (separatorMatch) {
    const left = cleanWordToken(separatorMatch[1]);
    const right = separatorMatch[2].trim();
    if (left && right && left.split(/\s+/).length <= 10) {
      const partial: Partial<ParsedEntry> = { word: left };
      const { url } = extractUrlFromText(right);
      if (url || URL_REGEX.test(right)) {
        partial.cambridgeUrl = url || right;
      } else if (VIETNAMESE_CHAR_REGEX.test(right)) {
        partial.vietnameseMeaning = right;
      } else {
        partial.englishMeaning = right;
      }
      return finalizeEntry(partial);
    }
  }

  const header = parseHeaderLine(trimmed);
  return finalizeEntry({
    word: header.word,
    vietnameseMeaning: header.vietnameseMeaning,
    cefr: header.cefr,
  });
}

export function parseRawVocabularyText(text: string): ParsedEntry[] {
  const normalized = text
    .replace(/\r\n/g, '\n')
    .trim()
    .replace(/^["“]+/, '')
    .replace(/["”]+$/, '')
    .trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');

  const labeled = parseLabeledBlocks(lines);
  let rawEntries: ParsedEntry[] = [];

  if (labeled) {
    rawEntries = labeled;
  } else {
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      if (
        !trimmed.includes('|') &&
        !trimmed.includes('\t') &&
        !trimmed.includes(';') &&
        !trimmed.includes(':') &&
        !trimmed.includes('http') &&
        trimmed.includes(',') &&
        !VIETNAMESE_CHAR_REGEX.test(trimmed)
      ) {
        const commaItems = trimmed.split(',').map((s) => s.trim()).filter(Boolean);
        if (commaItems.length > 1 && commaItems.every((item) => item.split(/\s+/).length <= 3)) {
          for (const item of commaItems) {
            const parsed = finalizeEntry({ word: item });
            if (parsed) rawEntries.push(parsed);
          }
          continue;
        }
      }

      const parsed = parseSingleLine(trimmed);
      if (parsed) rawEntries.push(parsed);
    }
  }

  const byWord = new Map<string, ParsedEntry>();
  for (const entry of rawEntries) {
    const key = entry.word.toLowerCase();
    const existing = byWord.get(key);
    if (!existing || (!existing.isComplete && entry.isComplete)) {
      byWord.set(key, entry);
    }
  }

  return Array.from(byWord.values());
}
