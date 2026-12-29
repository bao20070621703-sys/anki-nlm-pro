import { NextRequest, NextResponse } from 'next/server';
import { lookupExplicitCefr, resolveCefrLevel } from '@/lib/cefrLookup';
import { classifyTopic, detectEntryType } from '@/lib/classifier';
import { buildCambridgeUrl, isEntryComplete } from '@/lib/parser';
import { CefrLevel, EntryType, ParsedEntry } from '@/lib/types';

type LookupStatus = 'ok' | 'not_found' | 'transient_error';

interface LookupResult {
  data: Partial<ParsedEntry>;
  status: LookupStatus;
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'into', 'from', 'that', 'this', 'your', 'our',
  'their', 'his', 'her', 'its', 'are', 'was', 'were', 'been', 'have', 'has',
  'had', 'not', 'but', 'all', 'any', 'can', 'will', 'would', 'should', 'could',
  'about', 'after', 'before', 'over', 'under', 'out', 'off', 'one', 'two',
  'something', 'someone', 'somebody', 'thing', 'object',
]);

function cleanText(text: string): string {
  return text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function formatIpa(raw: string): string {
  const trimmed = cleanText(raw);
  if (!trimmed) return '';
  if ((trimmed.startsWith('/') && trimmed.endsWith('/')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    return trimmed;
  }
  return `/${trimmed}/`;
}

function entryTypeToDefaultPos(type: EntryType): string {
  switch (type) {
    case 'phrasal_verb':
      return 'phrasal verb';
    case 'idiom':
      return 'idiom';
    case 'phrase':
      return 'phrase';
    default:
      return '';
  }
}

async function fetchFreeDictionaryApi(word: string): Promise<LookupResult> {
  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.trim())}`,
      {
        signal: AbortSignal.timeout(6000),
        cache: 'no-store',
      }
    );
    if (res.status === 404) {
      return { data: {}, status: 'not_found' };
    }
    if (res.status === 429 || res.status >= 500 || !res.ok) {
      return { data: {}, status: 'transient_error' };
    }

    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) {
      return { data: {}, status: 'not_found' };
    }

    const first = data[0];
    let ipa = typeof first.phonetic === 'string' ? first.phonetic : '';
    let audioUrl = '';

    if (Array.isArray(first.phonetics)) {
      for (const p of first.phonetics) {
        if (!ipa && typeof p?.text === 'string' && p.text.trim()) {
          ipa = p.text.trim();
        }
        if (!audioUrl && typeof p?.audio === 'string' && p.audio.trim()) {
          audioUrl = p.audio.trim();
        }
      }
    }

    let fallbackPos = '';
    let fallbackDef = '';
    let bestPos = '';
    let bestDef = '';
    let bestExample = '';

    for (const entryObj of data) {
      if (!Array.isArray(entryObj?.meanings)) continue;
      for (const m of entryObj.meanings) {
        const pos = typeof m?.partOfSpeech === 'string' ? m.partOfSpeech : '';
        if (!Array.isArray(m?.definitions)) continue;
        for (const d of m.definitions) {
          const defText = typeof d?.definition === 'string' ? cleanText(d.definition) : '';
          const exText = typeof d?.example === 'string' ? cleanText(d.example) : '';

          if (!fallbackDef && defText) {
            fallbackDef = defText;
            fallbackPos = pos;
          }

          if (defText && exText && !bestExample) {
            bestPos = pos;
            bestDef = defText;
            bestExample = exText;
            break;
          }
        }
        if (bestExample) break;
      }
      if (bestExample) break;
    }

    return {
      status: 'ok',
      data: {
        partOfSpeech: (bestPos || fallbackPos) || undefined,
        ipa: ipa ? formatIpa(ipa) : undefined,
        audioUrl: audioUrl || undefined,
        englishMeaning: (bestDef || fallbackDef) || undefined,
        example: bestExample || undefined,
      },
    };
  } catch {
    return { data: {}, status: 'transient_error' };
  }
}

async function fetchWiktionaryFallback(word: string): Promise<LookupResult> {
  try {
    // Wiktionary REST API uses underscores for multi-word idioms, phrases & phrasal verbs
    const wiktionaryKey = word.trim().toLowerCase().replace(/\s+/g, '_');
    const res = await fetch(
      `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(wiktionaryKey)}`,
      {
        headers: {
          'User-Agent': 'AnkiNLM-Flashcard/1.0 (https://anki-nlm-pro.vercel.app)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6000),
        cache: 'no-store',
      }
    );
    if (res.status === 404) {
      return { data: {}, status: 'not_found' };
    }
    if (res.status === 429 || res.status >= 500 || !res.ok) {
      return { data: {}, status: 'transient_error' };
    }

    const data = await res.json();
    const enSections = Array.isArray(data?.en) ? data.en : [];
    if (enSections.length === 0) {
      return { data: {}, status: 'not_found' };
    }

    let fallbackPos = '';
    let fallbackDef = '';
    let bestPos = '';
    let bestDef = '';
    let bestExample = '';

    for (const sec of enSections) {
      const pos = typeof sec?.partOfSpeech === 'string' ? sec.partOfSpeech.toLowerCase() : '';
      const defs = Array.isArray(sec?.definitions) ? sec.definitions : [];
      for (const d of defs) {
        const defText = typeof d?.definition === 'string' ? cleanText(d.definition) : '';
        let exText = '';
        if (Array.isArray(d?.examples) && d.examples.length > 0 && typeof d.examples[0] === 'string') {
          exText = cleanText(d.examples[0]);
        } else if (Array.isArray(d?.parsedExamples) && d.parsedExamples.length > 0) {
          const parsed = d.parsedExamples[0]?.example;
          if (typeof parsed === 'string') exText = cleanText(parsed);
        }

        if (!fallbackDef && defText) {
          fallbackDef = defText;
          fallbackPos = pos;
        }
        if (defText && exText && !bestExample) {
          bestPos = pos;
          bestDef = defText;
          bestExample = exText;
          break;
        }
      }
      if (bestExample) break;
    }

    return {
      status: 'ok',
      data: {
        partOfSpeech: (bestPos || fallbackPos) || undefined,
        englishMeaning: (bestDef || fallbackDef) || undefined,
        example: bestExample || undefined,
      },
    };
  } catch {
    return { data: {}, status: 'transient_error' };
  }
}

async function fetchDatamuseFrequency(word: string): Promise<number | undefined> {
  try {
    const cleanWord = word.trim().toLowerCase();
    // Multi-word idioms/phrases usually don't have single-token frequency entries
    if (cleanWord.includes(' ')) return undefined;
    const res = await fetch(
      `https://api.datamuse.com/words?sp=${encodeURIComponent(cleanWord)}&md=f&max=1`,
      {
        signal: AbortSignal.timeout(4500),
        cache: 'no-store',
      }
    );
    if (!res.ok) return undefined;

    const list = await res.json();
    if (!Array.isArray(list) || list.length === 0) return undefined;
    const item = list[0];
    if (typeof item?.word === 'string' && item.word.toLowerCase() !== cleanWord) {
      return undefined;
    }

    const tags = Array.isArray(item?.tags) ? item.tags : [];
    const freqTag = tags.find((t: unknown) => typeof t === 'string' && t.startsWith('f:'));
    if (!freqTag) return undefined;

    const num = Number(freqTag.slice(2));
    return Number.isFinite(num) ? num : undefined;
  } catch {
    return undefined;
  }
}

async function fetchVietnameseMeaning(word: string): Promise<string | undefined> {
  try {
    const res = await fetch(
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&q=${encodeURIComponent(word)}`,
      {
        signal: AbortSignal.timeout(5000),
        cache: 'no-store',
      }
    );
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json) && Array.isArray(json[0])) {
        const translated = json[0]
          .map((seg: unknown) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
          .join('')
          .trim();
        if (translated && translated.toLowerCase() !== word.trim().toLowerCase()) {
          return translated;
        }
      }
    }
  } catch {
    // fall through to MyMemory fallback
  }

  try {
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(word)}&langpair=en|vi`,
      {
        signal: AbortSignal.timeout(5000),
        cache: 'no-store',
      }
    );
    if (res.ok) {
      const json = await res.json();
      const text = json?.responseData?.translatedText;
      if (typeof text === 'string' && text.trim() && text.toLowerCase() !== word.trim().toLowerCase()) {
        return cleanText(text);
      }
    }
  } catch {
    // ignore
  }

  return undefined;
}

async function enrichEntry(entry: ParsedEntry): Promise<ParsedEntry> {
  const trimmedWord = entry.word.trim();
  const cambridgeUrl = entry.cambridgeUrl?.trim() || buildCambridgeUrl(trimmedWord);

  // Smart skip: if all 4 required fields are already supplied, skip remote lookup
  if (isEntryComplete({ ...entry, cambridgeUrl })) {
    const entryType =
      entry.entryType || detectEntryType(trimmedWord, entry.partOfSpeech, entry.englishMeaning);
    const topicId =
      entry.topicId ||
      classifyTopic({
        word: trimmedWord,
        englishMeaning: entry.englishMeaning,
        vietnameseMeaning: entry.vietnameseMeaning,
        example: entry.example,
        partOfSpeech: entry.partOfSpeech,
        entryType,
      });

    return {
      ...entry,
      entryType,
      topicId,
      cambridgeUrl,
      isComplete: true,
    };
  }

  const isMultiWord = trimmedWord.includes(' ');
  const isCompoundOrMulti = isMultiWord || trimmedWord.includes('-');
  const explicitCefr =
    entry.cefr && entry.cefr !== 'UNKNOWN' ? entry.cefr : lookupExplicitCefr(trimmedWord);

  let hadTransientError = false;

  const [freeDictRes, wiktionaryFirstRes, viMeaning, freq] = await Promise.all([
    isMultiWord
      ? Promise.resolve<LookupResult>({ data: {}, status: 'not_found' })
      : fetchFreeDictionaryApi(trimmedWord),
    isMultiWord
      ? fetchWiktionaryFallback(trimmedWord)
      : Promise.resolve<LookupResult>({ data: {}, status: 'not_found' }),
    entry.vietnameseMeaning ? Promise.resolve(entry.vietnameseMeaning) : fetchVietnameseMeaning(trimmedWord),
    explicitCefr || isCompoundOrMulti
      ? Promise.resolve(undefined)
      : fetchDatamuseFrequency(trimmedWord),
  ]);

  if (freeDictRes.status === 'transient_error' || wiktionaryFirstRes.status === 'transient_error') {
    hadTransientError = true;
  }

  let wiktionaryData = wiktionaryFirstRes.data;
  let secondaryFreeDict = freeDictRes.data;

  if (!isMultiWord) {
    const needsSecondary =
      !(entry.englishMeaning || freeDictRes.data.englishMeaning) ||
      !(entry.example || freeDictRes.data.example);
    if (needsSecondary) {
      const wikRes = await fetchWiktionaryFallback(trimmedWord);
      if (wikRes.status === 'transient_error') hadTransientError = true;
      wiktionaryData = wikRes.data;
    }
  } else if (!(entry.englishMeaning || wiktionaryFirstRes.data.englishMeaning)) {
    const fdRes = await fetchFreeDictionaryApi(trimmedWord);
    if (fdRes.status === 'transient_error') hadTransientError = true;
    secondaryFreeDict = fdRes.data;
  }

  const combinedPos =
    entry.partOfSpeech || secondaryFreeDict.partOfSpeech || wiktionaryData.partOfSpeech || '';
  const combinedEn =
    entry.englishMeaning || secondaryFreeDict.englishMeaning || wiktionaryData.englishMeaning || '';
  const combinedEx =
    entry.example || secondaryFreeDict.example || wiktionaryData.example || '';
  const combinedVi = entry.vietnameseMeaning || viMeaning || '';

  // Strict yet fair English verification:
  // - Never falsely reject words due to upstream 429/5xx/timeout errors.
  // - Single words are valid if confirmed by dictionary OR Datamuse frequency.
  // - Hyphenated compounds & multi-word phrases/idioms/phrasal verbs are valid if
  //   a user/translation meaning exists OR any core content token is valid English.
  if (!combinedEn.trim()) {
    let isValidEnglishTerm = hadTransientError || (!isCompoundOrMulti && freq !== undefined);

    if (!isValidEnglishTerm && isCompoundOrMulti) {
      if (entry.vietnameseMeaning?.trim() || combinedVi.trim()) {
        isValidEnglishTerm = true;
      } else {
        const contentTokens = trimmedWord
          .toLowerCase()
          .split(/[\s-]+/)
          .filter((tk) => tk.length >= 3 && /^[a-z]+$/.test(tk) && !STOPWORDS.has(tk))
          .slice(0, 2);

        for (const tok of contentTokens) {
          const [dmFreq, fdProbe] = await Promise.all([
            fetchDatamuseFrequency(tok),
            fetchFreeDictionaryApi(tok),
          ]);
          if (dmFreq !== undefined || fdProbe.status !== 'not_found') {
            isValidEnglishTerm = true;
            break;
          }
        }
      }
    }

    if (!isValidEnglishTerm) {
      return {
        ...entry,
        cambridgeUrl,
        isComplete: false,
        invalid: true,
        invalidReasonVi:
          'Không tìm thấy trong từ điển tiếng Anh (có thể sai chính tả hoặc không phải tiếng Anh).',
        invalidReasonEn:
          'Not found in English dictionaries (possibly misspelled or not an English term).',
      };
    }
  }

  const entryType = entry.entryType || detectEntryType(trimmedWord, combinedPos, combinedEn);
  const resolvedPos = combinedPos || entryTypeToDefaultPos(entryType);

  let resolvedCefr: CefrLevel = explicitCefr || resolveCefrLevel(trimmedWord, freq);
  if (resolvedCefr === 'UNKNOWN' && isCompoundOrMulti) {
    resolvedCefr = entryType === 'idiom' ? 'C1' : 'B2';
  }

  const topicId =
    entry.topicId ||
    classifyTopic({
      word: trimmedWord,
      englishMeaning: combinedEn,
      vietnameseMeaning: combinedVi,
      example: combinedEx,
      partOfSpeech: resolvedPos,
      entryType,
    });

  const merged: ParsedEntry = {
    word: trimmedWord,
    partOfSpeech: resolvedPos,
    entryType,
    topicId,
    ipa: entry.ipa || secondaryFreeDict.ipa || '',
    audioUrl: entry.audioUrl || secondaryFreeDict.audioUrl || '',
    cefr: resolvedCefr,
    englishMeaning: combinedEn,
    example: combinedEx,
    vietnameseMeaning: combinedVi,
    cambridgeUrl,
    isComplete: false,
  };

  merged.isComplete = isEntryComplete(merged);
  return merged;
}

const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 30;
const ipHits = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(request: NextRequest): boolean {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';
  const now = Date.now();
  const rec = ipHits.get(ip);
  if (!rec || now > rec.resetAt) {
    ipHits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (rec.count >= MAX_REQUESTS_PER_WINDOW) {
    return false;
  }
  rec.count += 1;
  return true;
}

export async function POST(request: NextRequest) {
  if (!checkRateLimit(request)) {
    return NextResponse.json(
      { error: 'Quá nhiều yêu cầu tra cứu. Vui lòng thử lại sau 1 phút.' },
      { status: 429 }
    );
  }
  try {
    const body = await request.json();
    const rawEntries: ParsedEntry[] = Array.isArray(body?.entries) ? body.entries : [];

    if (rawEntries.length === 0) {
      return NextResponse.json({ entries: [] });
    }

    const sanitized = rawEntries
      .filter(
        (item) =>
          item &&
          typeof item.word === 'string' &&
          item.word.trim().length > 0 &&
          item.word.trim().length <= 150
      )
      .slice(0, 100);

    const results: ParsedEntry[] = [];
    const CHUNK_SIZE = 3;

    for (let i = 0; i < sanitized.length; i += CHUNK_SIZE) {
      const chunk = sanitized.slice(i, i + CHUNK_SIZE);
      const enrichedChunk = await Promise.all(chunk.map((item) => enrichEntry(item)));
      results.push(...enrichedChunk);
      if (i + CHUNK_SIZE < sanitized.length) {
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
    }

    return NextResponse.json({ entries: results });
  } catch {
    return NextResponse.json({ error: 'Không thể xử lý yêu cầu tra cứu từ vựng.' }, { status: 400 });
  }
}
