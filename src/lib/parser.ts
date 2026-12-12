import { classifyTopic, detectEntryType } from './classifier';
import { CefrLevel, ParsedEntry } from './types';

const VIETNAMESE_CHAR_REGEX = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const URL_REGEX = /^https?:\/\/\S+$/i;
const INLINE_MARKDOWN_LINK_REGEX = /\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/i;
const INLINE_URL_REGEX = /(https?:\/\/[^\s)]+)/i;
const CEFR_TOKEN_REGEX = /^(A1|A2|B1|B2|C1|C2\+?)$/i;
const IPA_REGEX = /^\/.+\/$|^\[.+\]$/;
const POS_REGEX = /^(n\.|v\.|adj\.|adv\.|prep\.|conj\.|pron\.|interj\.|noun|verb|adjective|adverb|preposition|conjunction|idiom|phrase|phrasal verb|danh từ|động từ|tính từ|trạng từ|giới từ|liên từ|thành ngữ|cụm từ|cụm động từ)$/i;

const NOTE_OR_TIP_LINE_REGEX =
  /^\s*[\(\[]?\s*(mẹo|lưu ý|ghi chú|chú ý|tip|note|usage|extra|bổ sung|giải thích|explanation)\s*[:：]/i;

const WORD_POS_COLON_HEADER_REGEX =
  /^["'“”\s]*(?:[-*•]\s*)?(?:\d+[.)\]]\s*)?([A-Za-z][A-Za-z\s'’/-]{0,60}?)\s*\(([^()]{1,40})\)\s*[:：]\s*(.+)$/;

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
    .replace(/\*+/g, '')
    .trim();
}

function extractInlineCefr(raw: string): CefrLevel | undefined {
  const match = raw.match(/(?:\(|\[|\b)(A1|A2|B1|B2|C1|C2\+?)(?:\)|\]|\b)/i);
  if (!match) return undefined;
  return match[1].toUpperCase() as CefrLevel;
}

/**
 * Guards against non-vocabulary lines (tips, URLs, Vietnamese sentences, labels)
 * accidentally being imported as flashcard words.
 */
function isValidVocabWord(word: string): boolean {
  const w = word.trim();
  if (!w || w.length > 90) return false;
  if (w.split(/\s+/).length > 9) return false;
  if (VIETNAMESE_CHAR_REGEX.test(w)) return false;
  if (/https?:\/\//i.test(w)) return false;
  if (/^[\(\[]/.test(w)) return false;
  if (/[.:;!?]$/.test(w) && w.split(/\s+/).length >= 4) return false;
  if (/^(cambridge dictionary|oxford dictionary|simple meaning|english meaning|definition|example|tip|note)$/i.test(w)) {
    return false;
  }
  if (!/[A-Za-z]/.test(w)) return false;
  return true;
}

/**
 * Parses header lines such as:
 *   "Fraught (Adjective): Đầy rẫy (nguy hiểm, khó khăn), lo âu, căng thẳng."
 *   "1. Notoriously (Khét tiếng, nổi tiếng vì điều gì đó xấu/cực đoan)"
 *   "2. Break the ice (Phá băng)"
 */
function parseHeaderLine(rawLine: string): {
  word: string;
  partOfSpeech?: string;
  vietnameseMeaning?: string;
  englishMeaning?: string;
  cefr?: CefrLevel;
} | null {
  if (NOTE_OR_TIP_LINE_REGEX.test(rawLine)) return null;

  // Format A: "Fraught (Adjective): Đầy rẫy (nguy hiểm, khó khăn), lo âu, căng thẳng."
  const wordPosMatch = rawLine.match(WORD_POS_COLON_HEADER_REGEX);
  if (wordPosMatch) {
    const candidateWord = cleanWordToken(wordPosMatch[1]);
    const insideParen = wordPosMatch[2].trim();
    const afterColon = wordPosMatch[3].trim();
    const cefr = extractInlineCefr(insideParen) || extractInlineCefr(afterColon);

    if (isValidVocabWord(candidateWord)) {
      const cleanPos = insideParen
        .replace(/\((A1|A2|B1|B2|C1|C2\+?)\)/gi, '')
        .replace(/\b(A1|A2|B1|B2|C1|C2\+?)\b/gi, '')
        .replace(/[,/]\s*$/, '')
        .trim();

      const isVi = VIETNAMESE_CHAR_REGEX.test(afterColon);
      return {
        word: candidateWord,
        partOfSpeech: cleanPos || undefined,
        vietnameseMeaning: isVi ? afterColon : undefined,
        englishMeaning: !isVi ? afterColon : undefined,
        cefr,
      };
    }
  }

  const withoutNum = rawLine
    .replace(/^["'“”\s]+/, '')
    .replace(/["'“”\s]+$/, '')
    .replace(/^[\s\-*•●◦▪]+/, '')
    .replace(/^\d+[.)\]]\s*/, '')
    .replace(/\*+/g, '')
    .trim();

  const cefr = extractInlineCefr(withoutNum);

  // Format B: "Notoriously (Khét tiếng, ...)"
  const parenMatch = withoutNum.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
  if (parenMatch) {
    const candidateWord = cleanWordToken(parenMatch[1]);
    const inside = parenMatch[2].trim();
    if (isValidVocabWord(candidateWord) && inside && !CEFR_TOKEN_REGEX.test(inside)) {
      if (POS_REGEX.test(inside)) {
        return { word: candidateWord, partOfSpeech: inside, cefr };
      }
      return {
        word: candidateWord,
        vietnameseMeaning: VIETNAMESE_CHAR_REGEX.test(inside) ? inside : undefined,
        englishMeaning: !VIETNAMESE_CHAR_REGEX.test(inside) ? inside : undefined,
        cefr,
      };
    }
  }

  const cleaned = cleanWordToken(withoutNum);
  if (!isValidVocabWord(cleaned)) return null;
  return {
    word: cleaned,
    cefr,
  };
}

function finalizeEntry(partial: Partial<ParsedEntry>): ParsedEntry | null {
  const rawWord = partial.word ? cleanWordToken(partial.word) : '';
  if (!isValidVocabWord(rawWord)) return null;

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
    /^(?:[-*•]\s*)?(?:\*\*)?(word|từ|từ vựng|term|vocab|en|english|english meaning|simple meaning|nghĩa anh|nghĩa tiếng anh|definition|def|vi|vietnamese|nghĩa việt|nghĩa tiếng việt|nghĩa|meaning|ex|example|ví dụ|vd|sentence|cambridge dictionary|oxford dictionary|dictionary|link|cambridge|url|ipa|phiên âm|pronunciation|pos|loại từ|từ loại|part of speech|cefr|level|cấp độ|trình độ)(?:\*\*)?\s*[:：]\s*(.*)$/i;
  const numberedHeaderPattern = /^["'“”\s]*(?:[-*•]\s*)?\d+[.)\]]\s+(.+)$/;

  const labelMatches = lines.filter((line) => labelPattern.test(line.trim())).length;
  const wordPosHeaderMatches = lines.filter((line) => WORD_POS_COLON_HEADER_REGEX.test(line.trim())).length;

  if (labelMatches < 1 && wordPosHeaderMatches < 1) return null;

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
      // Blank line only flushes if current entry already has a word AND at least one detail
      if (
        current.word &&
        (current.englishMeaning || current.vietnameseMeaning || current.example || current.cambridgeUrl)
      ) {
        flush();
      }
      continue;
    }

    // Skip commentary / tip lines like "(Mẹo: Từ này dùng nghĩa bóng rất hay...)"
    if (NOTE_OR_TIP_LINE_REGEX.test(line)) {
      continue;
    }

    // 1. Check "Word (POS): Meaning" header BEFORE generic labelPattern so "Fraught (Adjective): ..." starts a card!
    if (WORD_POS_COLON_HEADER_REGEX.test(line)) {
      const parsedHeader = parseHeaderLine(line);
      if (parsedHeader) {
        if (current.word) flush();
        current.word = parsedHeader.word;
        if (parsedHeader.partOfSpeech) current.partOfSpeech = parsedHeader.partOfSpeech;
        if (parsedHeader.vietnameseMeaning) current.vietnameseMeaning = parsedHeader.vietnameseMeaning;
        if (parsedHeader.englishMeaning) current.englishMeaning = parsedHeader.englishMeaning;
        if (parsedHeader.cefr) current.cefr = parsedHeader.cefr;
        continue;
      }
    }

    // 2. Check explicit field labels
    const match = line.match(labelPattern);
    if (match) {
      const key = match[1].toLowerCase().trim();
      const rawValue = match[2].trim();

      if (key === 'word' || key === 'từ' || key === 'từ vựng' || key === 'term' || key === 'vocab') {
        if (current.word) flush();
        const parsed = parseHeaderLine(rawValue);
        if (parsed) {
          current.word = parsed.word;
          if (parsed.partOfSpeech) current.partOfSpeech = parsed.partOfSpeech;
          if (parsed.vietnameseMeaning) current.vietnameseMeaning = parsed.vietnameseMeaning;
          if (parsed.englishMeaning) current.englishMeaning = parsed.englishMeaning;
          if (parsed.cefr) current.cefr = parsed.cefr;
        }
      } else if (
        key === 'en' ||
        key === 'english' ||
        key === 'english meaning' ||
        key === 'simple meaning' ||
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
        if (key === 'meaning' && !VIETNAMESE_CHAR_REGEX.test(rawValue) && !current.englishMeaning) {
          current.englishMeaning = rawValue;
        } else {
          current.vietnameseMeaning = rawValue;
        }
      } else if (key === 'ex' || key === 'example' || key === 'ví dụ' || key === 'vd' || key === 'sentence') {
        current.example = rawValue.replace(/["”]+$/, '').trim();
      } else if (
        key === 'cambridge dictionary' ||
        key === 'oxford dictionary' ||
        key === 'dictionary' ||
        key === 'link' ||
        key === 'cambridge' ||
        key === 'url'
      ) {
        const { url } = extractUrlFromText(rawValue);
        current.cambridgeUrl = url || rawValue;
      } else if (key === 'ipa' || key === 'phiên âm' || key === 'pronunciation') {
        current.ipa = rawValue;
      } else if (key === 'pos' || key === 'loại từ' || key === 'từ loại' || key === 'part of speech') {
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
      } else if (key === 'cefr' || key === 'level' || key === 'cấp độ' || key === 'trình độ') {
        const cefr = extractInlineCefr(rawValue);
        if (cefr) {
          current.cefr = cefr;
        }
      }
      continue;
    }

    // 3. Numbered header line starting a new entry (e.g. "2. Proximity (Sự gần gũi, ...)")
    if (numberedHeaderPattern.test(line)) {
      const parsed = parseHeaderLine(line);
      if (parsed) {
        if (current.word) flush();
        current.word = parsed.word;
        if (parsed.partOfSpeech) current.partOfSpeech = parsed.partOfSpeech;
        if (parsed.vietnameseMeaning) current.vietnameseMeaning = parsed.vietnameseMeaning;
        if (parsed.englishMeaning) current.englishMeaning = parsed.englishMeaning;
        if (parsed.cefr) current.cefr = parsed.cefr;
      }
      continue;
    }

    // 4. Standalone unnumbered header line if it's a valid English word/phrase
    const parsedStandalone = parseHeaderLine(line);
    if (parsedStandalone) {
      if (current.word) flush();
      current.word = parsedStandalone.word;
      if (parsedStandalone.partOfSpeech) current.partOfSpeech = parsedStandalone.partOfSpeech;
      if (parsedStandalone.vietnameseMeaning) current.vietnameseMeaning = parsedStandalone.vietnameseMeaning;
      if (parsedStandalone.englishMeaning) current.englishMeaning = parsedStandalone.englishMeaning;
      if (parsedStandalone.cefr) current.cefr = parsedStandalone.cefr;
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
  if (!trimmed || NOTE_OR_TIP_LINE_REGEX.test(trimmed)) return null;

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
    if (isValidVocabWord(left) && right) {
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
  if (!header) return null;
  return finalizeEntry({
    word: header.word,
    partOfSpeech: header.partOfSpeech,
    vietnameseMeaning: header.vietnameseMeaning,
    englishMeaning: header.englishMeaning,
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
      if (!trimmed || NOTE_OR_TIP_LINE_REGEX.test(trimmed)) continue;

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
