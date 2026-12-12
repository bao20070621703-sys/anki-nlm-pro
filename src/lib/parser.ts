import { classifyTopic, detectEntryType } from './classifier';
import { CefrLevel, ParsedEntry } from './types';

const VIETNAMESE_CHAR_REGEX = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const URL_REGEX = /^https?:\/\/\S+$/i;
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

function cleanWordToken(raw: string): string {
  return raw
    .replace(/^[\s\-*•●◦▪]+/, '')
    .replace(/^\d+[.)\]]\s*/, '')
    .replace(/\((A1|A2|B1|B2|C1|C2\+?)\)/gi, '')
    .replace(/\[(A1|A2|B1|B2|C1|C2\+?)\]/gi, '')
    .trim();
}

function extractInlineCefr(raw: string): CefrLevel | undefined {
  const match = raw.match(/\b(A1|A2|B1|B2|C1|C2\+?)\b/i);
  if (!match) return undefined;
  return match[1].toUpperCase() as CefrLevel;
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
  const labelPattern = /^(word|từ|term|vocab|en|english|nghĩa anh|definition|def|vi|vietnamese|nghĩa việt|nghĩa|meaning|ex|example|ví dụ|vd|link|cambridge|url|ipa|pos|loại từ|cefr|level)\s*[:：]\s*(.*)$/i;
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
      if (!current.word && !line.startsWith('http')) {
        current.word = line;
      }
      continue;
    }

    const key = match[1].toLowerCase();
    const value = match[2].trim();

    if (key === 'word' || key === 'từ' || key === 'term' || key === 'vocab') {
      if (current.word) flush();
      current.word = value;
    } else if (key === 'en' || key === 'english' || key === 'nghĩa anh' || key === 'definition' || key === 'def') {
      current.englishMeaning = value;
    } else if (key === 'vi' || key === 'vietnamese' || key === 'nghĩa việt' || key === 'nghĩa' || key === 'meaning') {
      current.vietnameseMeaning = value;
    } else if (key === 'ex' || key === 'example' || key === 'ví dụ' || key === 'vd') {
      current.example = value;
    } else if (key === 'link' || key === 'cambridge' || key === 'url') {
      current.cambridgeUrl = value;
    } else if (key === 'ipa') {
      current.ipa = value;
    } else if (key === 'pos' || key === 'loại từ') {
      current.partOfSpeech = value;
    } else if (key === 'cefr' || key === 'level') {
      if (CEFR_TOKEN_REGEX.test(value)) {
        current.cefr = value.toUpperCase() as CefrLevel;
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
    if (URL_REGEX.test(token)) {
      partial.cambridgeUrl = token;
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

  // Assign remaining text slots intelligently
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

  // Skip obvious header rows from CSV/tables
  if (/^(word|từ vựng|term)\s*[|,\t;]/i.test(trimmed)) {
    return null;
  }

  for (const delimiter of ['|', '\t', ';']) {
    if (trimmed.includes(delimiter)) {
      const parsed = parseDelimitedLine(trimmed, delimiter);
      if (parsed) return parsed;
    }
  }

  // Support "word - meaning" or "word : meaning" or "word — meaning"
  const separatorMatch = trimmed.match(/^(.+?)\s+(?:[-–—:]|=>|->)\s+(.+)$/);
  if (separatorMatch) {
    const left = cleanWordToken(separatorMatch[1]);
    const right = separatorMatch[2].trim();
    if (left && right && left.split(/\s+/).length <= 10) {
      const partial: Partial<ParsedEntry> = { word: left };
      if (URL_REGEX.test(right)) {
        partial.cambridgeUrl = right;
      } else if (VIETNAMESE_CHAR_REGEX.test(right)) {
        partial.vietnameseMeaning = right;
      } else {
        partial.englishMeaning = right;
      }
      return finalizeEntry(partial);
    }
  }

  // Fallback: treat the line (or comma-separated words on one line if bare words) as a single word/phrase
  return finalizeEntry({ word: trimmed });
}

export function parseRawVocabularyText(text: string): ParsedEntry[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');

  // 1. Check multi-line labeled blocks first
  const labeled = parseLabeledBlocks(lines);
  let rawEntries: ParsedEntry[] = [];

  if (labeled) {
    rawEntries = labeled;
  } else {
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // If single line contains comma-separated bare words without delimiters (e.g. "apple, banana, resilient")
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

  // Deduplicate by lowercase word while preferring more complete entries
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
