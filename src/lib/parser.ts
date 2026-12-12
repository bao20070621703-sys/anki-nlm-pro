import { classifyTopic, detectEntryType } from './classifier';
import { CefrLevel, ParsedEntry, ParseResult, SkippedItem } from './types';

const VIETNAMESE_CHAR_REGEX = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const NON_LATIN_SCRIPT_REGEX = /[\u0370-\u03ff\u0400-\u04ff\u0590-\u05ff\u0600-\u06ff\u0900-\u097f\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const URL_REGEX = /^https?:\/\/\S+$/i;
const INLINE_MARKDOWN_LINK_REGEX = /\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/i;
const INLINE_URL_REGEX = /(https?:\/\/[^\s)]+)/i;
const CEFR_TOKEN_REGEX = /^(A1|A2|B1|B2|C1|C2\+?)$/i;
const IPA_REGEX = /^\/.+\/$|^\[.+\]$/;
const INLINE_IPA_REGEX = /(\/[^/\n]{2,45}\/)/;
const POS_REGEX = /^(n\.|v\.|adj\.|adv\.|prep\.|conj\.|pron\.|interj\.|noun|verb|adjective|adverb|preposition|conjunction|idiom|phrase|phrasal verb|danh từ|động từ|tính từ|trạng từ|giới từ|liên từ|thành ngữ|cụm từ|cụm động từ)$/i;

const NOTE_OR_TIP_LINE_REGEX =
  /^\s*[\(\[]?\s*(mẹo|lưu ý|ghi chú|chú ý|tip|note|usage|extra|bổ sung|giải thích|explanation)\s*[:：]/i;

// Matches:
// - "1. Fraught (Adjective): Đầy rẫy..."
// - "**Entangled** (adj) - vướng vào..."
// - "7. Erode (Verb) bào mòn -> erosion(n) xói mòn" (optional separator after (POS))
const WORD_POS_SEP_HEADER_REGEX =
  /^([A-Za-z][A-Za-z\s'’/-]{0,65}?)\s*\(([^()]{1,45})\)\s*(?:[:：]|[-–—]|=>|->)?\s+(.+)$/;

// Matches: "1. Entangled: bị vướng vào..." or "Resilient - kiên cường" or "Break the ice — phá băng"
const WORD_COLON_OR_DASH_HEADER_REGEX =
  /^([A-Za-z][A-Za-z\s'’/-]{0,65}?)\s*(?:[:：]|[-–—]|=>|->)\s+(.+)$/;

const LABEL_PATTERN =
  /^(word|từ|từ vựng|term|vocab|en|english|english meaning|simple meaning|nghĩa anh|nghĩa tiếng anh|definition|def|định nghĩa|vi|vietnamese|nghĩa việt|nghĩa tiếng việt|nghĩa|meaning|ex|example|basic example|simple example|short example|usage example|example sentence|ví dụ|ví dụ câu|vd|sentence|e\.g\.|cambridge dictionary|link cambridge|oxford dictionary|dictionary|link|link tham khảo|cambridge|url|ipa|phiên âm|pronunciation|pos|loại từ|từ loại|part of speech|cefr|level|cấp độ|trình độ)\s*[:：]\s*(.*)$/i;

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

function stripMarkdownDecorators(line: string): string {
  return line
    .trim()
    .replace(/^#{1,6}\s+/, '')
    .replace(/^>\s+/, '')
    .replace(/^["'“”]+/, '')
    .replace(/["'“”]+$/, '')
    .replace(/^[\s\-*•●◦▪]+(?=\s|\*|\d|[A-Za-z])/, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function stripLeadingNumber(line: string): string {
  return line.replace(/^\d+[.)\]]\s*/, '').trim();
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
  return stripLeadingNumber(stripMarkdownDecorators(raw))
    .replace(INLINE_IPA_REGEX, '')
    .replace(/\((A1|A2|B1|B2|C1|C2\+?)\)/gi, '')
    .replace(/\[(A1|A2|B1|B2|C1|C2\+?)\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractInlineCefr(raw: string): CefrLevel | undefined {
  const match = raw.match(/(?:\(|\[|\b)(A1|A2|B1|B2|C1|C2\+?)(?:\)|\]|\b)/i);
  if (!match) return undefined;
  return match[1].toUpperCase() as CefrLevel;
}

function extractInlineIpa(raw: string): { ipa?: string; cleaned: string } {
  const match = raw.match(INLINE_IPA_REGEX);
  if (!match) return { cleaned: raw };
  return {
    ipa: match[1].trim(),
    cleaned: raw.replace(INLINE_IPA_REGEX, ' ').replace(/\s+/g, ' ').trim(),
  };
}

function isValidVocabWord(word: string): boolean {
  const w = word.trim();
  if (!w || w.length > 90) return false;
  if (w.split(/\s+/).length > 9) return false;
  if (VIETNAMESE_CHAR_REGEX.test(w)) return false;
  if (NON_LATIN_SCRIPT_REGEX.test(w)) return false;
  if (/https?:\/\//i.test(w)) return false;
  if (/^[\(\[]/.test(w)) return false;
  if (/[.:;!?]$/.test(w) && w.split(/\s+/).length >= 4) return false;
  if (
    /^(cambridge dictionary|oxford dictionary|simple meaning|english meaning|definition|example|basic example|simple example|short example|usage example|example sentence|tip|note|meaning|vocabulary|word list)$/i.test(
      w
    )
  ) {
    return false;
  }
  // Must consist strictly of English letters, spaces, hyphens, apostrophes, slashes
  if (!/^[A-Za-z][A-Za-z\s'’/-]*$/.test(w)) return false;
  return true;
}

interface ParsedHeader {
  word: string;
  partOfSpeech?: string;
  ipa?: string;
  vietnameseMeaning?: string;
  englishMeaning?: string;
  cambridgeUrl?: string;
  cefr?: CefrLevel;
  derived?: Partial<ParsedEntry>[];
}

function normalizePosAbbrev(raw?: string): string | undefined {
  if (!raw) return undefined;
  const lower = raw.trim().toLowerCase().replace(/\.$/, '');
  if (lower === 'n') return 'noun';
  if (lower === 'v') return 'verb';
  if (lower === 'adj') return 'adjective';
  if (lower === 'adv') return 'adverb';
  if (lower === 'prep') return 'preposition';
  if (lower === 'conj') return 'conjunction';
  return raw.trim();
}

/**
 * Detects inline derived/related English words inside a meaning line regardless of separator
 * (`->`, `→`, `=>`, `!=`, `≠`, `=`, `≈`, `;`, `/`, `|`, `+`, or space before `word(pos)`), e.g.:
 *   - "bào mòn -> erosion(n) xói mòn"
 *   - "bào mòn; erosion(n): xói mòn"
 *   - "Kín đáo, không dễ thấy != Conspicuous"
 *   - "Kín đáo, không dễ thấy / conspicuous (adj) dễ thấy"
 */
function extractInlineDerived(meaningText: string): {
  mainMeaning: string;
  derived: Partial<ParsedEntry>[];
} {
  const derived: Partial<ParsedEntry>[] = [];
  let mainMeaning = meaningText.trim();

  // Pattern 1: Any separator (or space) + English word/phrase + explicit POS tag like `erosion(n) xói mòn`
  const posTaggedRegex =
    /(?:\s*(?:->|→|=>|!=|≠|=|≈|\||;|\/|\+|,)\s*|\s+)([A-Za-z][A-Za-z'’-]{1,35}(?:\s+[A-Za-z'’-]{1,20}){0,2})\s*\((n\.?|v\.?|adj\.?|adv\.?|noun|verb|adjective|adverb|idiom|phrase|phrasal verb)\)\s*(?:[:：]|[-–—])?\s*([^;|→!=≠=≈]*)/gi;

  let firstMatchIndex = -1;
  let match: RegExpExecArray | null;
  while ((match = posTaggedRegex.exec(meaningText)) !== null) {
    const candidateWord = cleanWordToken(match[1]);
    const posRaw = match[2]?.trim();
    const restMeaning = match[3]?.trim().replace(/[,;\/|+]+$/, '').trim();
    if (isValidVocabWord(candidateWord)) {
      if (firstMatchIndex === -1) firstMatchIndex = match.index;
      const isVi = restMeaning ? VIETNAMESE_CHAR_REGEX.test(restMeaning) : false;
      derived.push({
        word: candidateWord,
        partOfSpeech: normalizePosAbbrev(posRaw),
        vietnameseMeaning: restMeaning && isVi ? restMeaning : undefined,
        englishMeaning: restMeaning && !isVi ? restMeaning : undefined,
      });
    }
  }

  // Pattern 2: Explicit relation operators (`!=`, `≠`, `≈`, `=`) + English word without POS (e.g. `!= Conspicuous`)
  const relationRegex =
    /\s*(?:!=|≠|≈|=)\s*([A-Za-z][A-Za-z'’-]{2,35}(?:\s+[A-Za-z'’-]{1,20}){0,2})(?:\s*[:：\-–—]\s*([^;|→!=≠=≈]*))?/g;
  while ((match = relationRegex.exec(meaningText)) !== null) {
    const candidateWord = cleanWordToken(match[1]);
    const restMeaning = match[2]?.trim().replace(/[,;\/|+]+$/, '').trim();
    if (
      isValidVocabWord(candidateWord) &&
      !derived.some((d) => d.word?.toLowerCase() === candidateWord.toLowerCase())
    ) {
      if (firstMatchIndex === -1 || match.index < firstMatchIndex) {
        firstMatchIndex = match.index;
      }
      const isVi = restMeaning ? VIETNAMESE_CHAR_REGEX.test(restMeaning) : false;
      derived.push({
        word: candidateWord,
        vietnameseMeaning: restMeaning && isVi ? restMeaning : undefined,
        englishMeaning: restMeaning && !isVi ? restMeaning : undefined,
      });
    }
  }

  if (derived.length > 0 && firstMatchIndex > 0) {
    const trimmedMain = meaningText
      .slice(0, firstMatchIndex)
      .replace(/[\s,;\/|+=~≠!=→>-]+$/, '')
      .trim();
    if (trimmedMain) {
      mainMeaning = trimmedMain;
    }
  }

  return { mainMeaning, derived };
}

/**
 * Universally parses any English vocabulary header line format:
 * - "1. Fraught (Adjective): Đầy rẫy (nguy hiểm, khó khăn), lo âu."
 * - "2. Notoriously (Khét tiếng, nổi tiếng...)"
 * - "**Resilient** /rɪˈzɪl.i.ənt/ (C1) - kiên cường"
 * - "3. Entangled: bị vướng vào, rắc rối"
 * - "4. Break the ice"
 */
function parseHeaderLine(rawLine: string): ParsedHeader | null {
  const stripped = stripMarkdownDecorators(rawLine);
  if (!stripped || NOTE_OR_TIP_LINE_REGEX.test(stripped)) return null;

  // Never treat an explicit field label line as a word header
  if (LABEL_PATTERN.test(stripped)) return null;

  const { url, cleaned: withoutUrl } = extractUrlFromText(stripped);
  const { ipa, cleaned: withoutIpa } = extractInlineIpa(withoutUrl);
  const withoutNum = stripLeadingNumber(withoutIpa);
  const cefr = extractInlineCefr(withoutNum);

  // Format A: "Word (POS / CEFR): Meaning" or "Word (POS) - Meaning"
  const wordPosSep = withoutNum.match(WORD_POS_SEP_HEADER_REGEX);
  if (wordPosSep) {
    const candidateWord = cleanWordToken(wordPosSep[1]);
    const insideParen = wordPosSep[2].trim();
    const afterSep = wordPosSep[3].trim();

    if (isValidVocabWord(candidateWord)) {
      const cleanPos = insideParen
        .replace(/\b(A1|A2|B1|B2|C1|C2\+?)\b/gi, '')
        .replace(/[,/]\s*$/, '')
        .trim();

      const { mainMeaning, derived } = extractInlineDerived(afterSep);
      const isVi = VIETNAMESE_CHAR_REGEX.test(mainMeaning);
      return {
        word: candidateWord,
        partOfSpeech: normalizePosAbbrev(cleanPos) || undefined,
        ipa,
        vietnameseMeaning: isVi ? mainMeaning : undefined,
        englishMeaning: !isVi ? mainMeaning : undefined,
        cambridgeUrl: url,
        cefr,
        derived: derived.length > 0 ? derived : undefined,
      };
    }
  }

  // Format B: "Word: Meaning" or "Word - Meaning" or "Word — Meaning"
  const wordSep = withoutNum.match(WORD_COLON_OR_DASH_HEADER_REGEX);
  if (wordSep) {
    const candidateWord = cleanWordToken(wordSep[1]);
    const afterSep = wordSep[2].trim();
    if (isValidVocabWord(candidateWord) && afterSep) {
      const isVi = VIETNAMESE_CHAR_REGEX.test(afterSep);
      return {
        word: candidateWord,
        ipa,
        vietnameseMeaning: isVi ? afterSep : undefined,
        englishMeaning: !isVi ? afterSep : undefined,
        cambridgeUrl: url,
        cefr,
      };
    }
  }

  // Format C: "Word (Vietnamese or English meaning)" or "Word (POS)"
  const parenMatch = withoutNum.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
  if (parenMatch) {
    const candidateWord = cleanWordToken(parenMatch[1]);
    const inside = parenMatch[2].trim();
    if (isValidVocabWord(candidateWord) && inside) {
      if (CEFR_TOKEN_REGEX.test(inside)) {
        return { word: candidateWord, ipa, cambridgeUrl: url, cefr: inside.toUpperCase() as CefrLevel };
      }
      if (POS_REGEX.test(inside)) {
        return { word: candidateWord, partOfSpeech: inside, ipa, cambridgeUrl: url, cefr };
      }
      const isVi = VIETNAMESE_CHAR_REGEX.test(inside);
      return {
        word: candidateWord,
        ipa,
        vietnameseMeaning: isVi ? inside : undefined,
        englishMeaning: !isVi ? inside : undefined,
        cambridgeUrl: url,
        cefr,
      };
    }
  }

  // Format D: Bare word / phrasal verb / idiom / phrase
  const cleaned = cleanWordToken(withoutNum);
  if (!isValidVocabWord(cleaned)) return null;
  return {
    word: cleaned,
    ipa,
    cambridgeUrl: url,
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

function applyHeaderToCurrent(current: Partial<ParsedEntry>, parsed: ParsedHeader) {
  current.word = parsed.word;
  if (parsed.partOfSpeech) current.partOfSpeech = parsed.partOfSpeech;
  if (parsed.ipa) current.ipa = parsed.ipa;
  if (parsed.vietnameseMeaning) current.vietnameseMeaning = parsed.vietnameseMeaning;
  if (parsed.englishMeaning) current.englishMeaning = parsed.englishMeaning;
  if (parsed.cambridgeUrl) current.cambridgeUrl = parsed.cambridgeUrl;
  if (parsed.cefr) current.cefr = parsed.cefr;
}

function parseLabeledBlocks(lines: string[], skipped: SkippedItem[]): ParsedEntry[] | null {
  const labelMatches = lines.filter((line) => LABEL_PATTERN.test(stripMarkdownDecorators(line))).length;
  const headerWithSepMatches = lines.filter((line) => {
    const s = stripLeadingNumber(stripMarkdownDecorators(line));
    return WORD_POS_SEP_HEADER_REGEX.test(s);
  }).length;

  if (labelMatches < 1 && headerWithSepMatches < 1) return null;

  const entries: ParsedEntry[] = [];
  let current: Partial<ParsedEntry> = {};
  let pendingDerived: Partial<ParsedEntry>[] = [];

  const flush = () => {
    const finalized = finalizeEntry(current);
    if (finalized) entries.push(finalized);
    for (const d of pendingDerived) {
      const finDerived = finalizeEntry(d);
      if (finDerived) entries.push(finDerived);
    }
    current = {};
    pendingDerived = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (
        current.word &&
        (current.englishMeaning || current.vietnameseMeaning || current.example || current.cambridgeUrl)
      ) {
        flush();
      }
      continue;
    }

    const stripped = stripMarkdownDecorators(line);
    if (!stripped) continue;

    // Ignore tip/note commentary lines (e.g. "(Mẹo: ...)") cleanly without breaking current card
    if (NOTE_OR_TIP_LINE_REGEX.test(stripped)) {
      continue;
    }

    // 1. Check explicit field labels FIRST (e.g. "Simple meaning:", "Cambridge Dictionary:", "Từ loại:", "Ví dụ:")
    const labelMatch = stripped.match(LABEL_PATTERN);
    if (labelMatch) {
      const key = labelMatch[1].toLowerCase().trim();
      const rawValue = labelMatch[2].trim();

      if (key === 'word' || key === 'từ' || key === 'từ vựng' || key === 'term' || key === 'vocab') {
        if (current.word) flush();
        const parsed = parseHeaderLine(rawValue);
        if (parsed) {
          applyHeaderToCurrent(current, parsed);
          if (parsed.derived?.length) pendingDerived.push(...parsed.derived);
        } else {
          skipped.push({
            raw: line,
            reasonVi: 'Không nhận diện được từ tiếng Anh hợp lệ',
            reasonEn: 'Not a valid English word or phrase',
          });
        }
      } else if (
        key === 'en' ||
        key === 'english' ||
        key === 'english meaning' ||
        key === 'simple meaning' ||
        key === 'nghĩa anh' ||
        key === 'nghĩa tiếng anh' ||
        key === 'definition' ||
        key === 'def' ||
        key === 'định nghĩa'
      ) {
        const cleanedVal = rawValue.replace(/["”]+$/, '').trim();
        // Handle inline "Definition... → Example sentence..."
        const arrowEx = cleanedVal.split(/\s*(?:→|->)\s+/);
        if (arrowEx.length >= 2 && !current.example && arrowEx[1].split(/\s+/).length >= 4) {
          current.englishMeaning = arrowEx[0].trim();
          current.example = arrowEx.slice(1).join(' → ').trim();
        } else {
          current.englishMeaning = cleanedVal;
        }
      } else if (
        key === 'vi' ||
        key === 'vietnamese' ||
        key === 'nghĩa việt' ||
        key === 'nghĩa tiếng việt' ||
        key === 'nghĩa' ||
        key === 'meaning'
      ) {
        if (key === 'meaning' && !VIETNAMESE_CHAR_REGEX.test(rawValue) && !current.englishMeaning) {
          const cleanedVal = rawValue.replace(/["”]+$/, '').trim();
          const arrowEx = cleanedVal.split(/\s*(?:→|->)\s+/);
          if (arrowEx.length >= 2 && !current.example && arrowEx[1].split(/\s+/).length >= 4) {
            current.englishMeaning = arrowEx[0].trim();
            current.example = arrowEx.slice(1).join(' → ').trim();
          } else {
            current.englishMeaning = cleanedVal;
          }
        } else {
          current.vietnameseMeaning = rawValue;
        }
      } else if (
        key === 'ex' ||
        key === 'example' ||
        key === 'basic example' ||
        key === 'simple example' ||
        key === 'short example' ||
        key === 'usage example' ||
        key === 'example sentence' ||
        key === 'ví dụ' ||
        key === 'ví dụ câu' ||
        key === 'vd' ||
        key === 'sentence' ||
        key === 'e.g.'
      ) {
        current.example = rawValue.replace(/["”]+$/, '').trim();
      } else if (
        key === 'cambridge dictionary' ||
        key === 'link cambridge' ||
        key === 'oxford dictionary' ||
        key === 'dictionary' ||
        key === 'link' ||
        key === 'link tham khảo' ||
        key === 'cambridge' ||
        key === 'url'
      ) {
        const { url } = extractUrlFromText(rawValue);
        if (url) {
          current.cambridgeUrl = url;
        } else if (rawValue && /^[A-Za-z][A-Za-z\s-]{0,60}$/.test(rawValue)) {
          current.cambridgeUrl = buildCambridgeUrl(rawValue);
        } else {
          current.cambridgeUrl = rawValue;
        }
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

    // 2. Standalone URL line belonging to the current card
    const { url: standaloneUrl, cleaned: afterStandaloneUrl } = extractUrlFromText(stripped);
    if (standaloneUrl && !afterStandaloneUrl && current.word) {
      current.cambridgeUrl = standaloneUrl;
      continue;
    }

    // 3. Try parsing as a new vocabulary header (handles numbered, bulleted, bold, "Word (POS): ...", "Word - ...", "Word (...)", or bare word)
    const parsedHeader = parseHeaderLine(stripped);
    if (parsedHeader) {
      if (current.word) flush();
      applyHeaderToCurrent(current, parsedHeader);
      if (parsedHeader.derived?.length) pendingDerived.push(...parsedHeader.derived);
      continue;
    }

    // 4. If we're inside a card and hit an unlabeled Vietnamese line while vietnameseMeaning is empty, attach it instead of dropping!
    if (current.word && VIETNAMESE_CHAR_REGEX.test(stripped) && !current.vietnameseMeaning) {
      current.vietnameseMeaning = stripped;
      continue;
    }

    // 5. Non-English script -> report error explicitly; pure Vietnamese line -> ignore cleanly
    if (NON_LATIN_SCRIPT_REGEX.test(stripped)) {
      skipped.push({
        raw: line,
        reasonVi: 'Ngôn ngữ không phải tiếng Anh — chỉ hỗ trợ từ vựng tiếng Anh',
        reasonEn: 'Non-English language detected — only English vocabulary is supported',
      });
    } else if (!VIETNAMESE_CHAR_REGEX.test(stripped)) {
      skipped.push({
        raw: line,
        reasonVi: 'Không nhận diện được định dạng từ tiếng Anh hợp lệ',
        reasonEn: 'Unrecognized English vocabulary format',
      });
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

  const header = parseHeaderLine(trimmed);
  if (!header) return null;
  return finalizeEntry({
    word: header.word,
    partOfSpeech: header.partOfSpeech,
    ipa: header.ipa,
    vietnameseMeaning: header.vietnameseMeaning,
    englishMeaning: header.englishMeaning,
    cambridgeUrl: header.cambridgeUrl,
    cefr: header.cefr,
  });
}

export function parseVocabularyDetailed(text: string): ParseResult {
  const normalized = text
    .replace(/\r\n/g, '\n')
    // Split inline labels that landed on the same line (e.g. "bờ vực tuyệt chủng Link Cambridge: brink Meaning: ...")
    .replace(
      /([^\n])\s+((?:Link Cambridge|Cambridge Dictionary|Simple meaning|English meaning|Meaning|Basic example|Simple example|Example sentence|Example|Ví dụ)\s*[:：])/gi,
      '$1\n$2'
    )
    .trim()
    .replace(/^["“]+/, '')
    .replace(/["”]+$/, '')
    .trim();
  if (!normalized) return { entries: [], skipped: [] };

  const lines = normalized.split('\n');
  const skipped: SkippedItem[] = [];

  const labeled = parseLabeledBlocks(lines, skipped);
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
            if (parsed) {
              rawEntries.push(parsed);
            } else {
              skipped.push({
                raw: item,
                reasonVi: 'Không phải từ tiếng Anh hợp lệ',
                reasonEn: 'Not a valid English word',
              });
            }
          }
          continue;
        }
      }

      const parsed = parseSingleLine(trimmed);
      if (parsed) {
        rawEntries.push(parsed);
      } else if (NON_LATIN_SCRIPT_REGEX.test(trimmed)) {
        skipped.push({
          raw: trimmed,
          reasonVi: 'Ngôn ngữ không phải tiếng Anh — chỉ hỗ trợ từ vựng tiếng Anh',
          reasonEn: 'Non-English language detected — only English vocabulary is supported',
        });
      } else if (!VIETNAMESE_CHAR_REGEX.test(trimmed)) {
        skipped.push({
          raw: trimmed,
          reasonVi: 'Không thể nhận diện từ tiếng Anh hợp lệ',
          reasonEn: 'Not a valid English term',
        });
      }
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

  return {
    entries: Array.from(byWord.values()),
    skipped,
  };
}

export function parseRawVocabularyText(text: string): ParsedEntry[] {
  return parseVocabularyDetailed(text).entries;
}

/**
 * Cleans up an existing card whose `vietnameseMeaning` accidentally absorbed
 * inline `Link Cambridge:` / `Meaning:` / `Simple meaning:` / `Basic example:` labels
 * from an earlier import.
 */
export function repairInlineLabelsInCard<
  T extends {
    word: string;
    vietnameseMeaning: string;
    englishMeaning: string;
    example: string;
    cambridgeUrl: string;
  }
>(card: T): { changed: boolean; updated: T } {
  const vi = card.vietnameseMeaning || '';
  if (!/(?:Link Cambridge|Cambridge Dictionary|Simple meaning|English meaning|Meaning|Basic example|Example|Ví dụ)\s*[:：]/i.test(vi)) {
    return { changed: false, updated: card };
  }

  const synthetic = `${card.word}: ${vi}`;
  const parsed = parseVocabularyDetailed(synthetic).entries[0];
  if (!parsed) return { changed: false, updated: card };

  const nextVi = parsed.vietnameseMeaning || card.vietnameseMeaning;
  const nextEn = parsed.englishMeaning || card.englishMeaning;
  const nextEx = parsed.example || card.example;
  const nextUrl = parsed.cambridgeUrl || card.cambridgeUrl;

  if (
    nextVi === card.vietnameseMeaning &&
    nextEn === card.englishMeaning &&
    nextEx === card.example &&
    nextUrl === card.cambridgeUrl
  ) {
    return { changed: false, updated: card };
  }

  return {
    changed: true,
    updated: {
      ...card,
      vietnameseMeaning: nextVi,
      englishMeaning: nextEn,
      example: nextEx,
      cambridgeUrl: nextUrl,
    },
  };
}
