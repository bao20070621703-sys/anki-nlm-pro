import { NextRequest, NextResponse } from 'next/server';
import mammoth from 'mammoth';
import { parseRawVocabularyText } from '@/lib/parser';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_TEXT_CHARS = 200_000;
const RATE_WINDOW_MS = 60_000;
const MAX_UPLOADS_PER_WINDOW = 15;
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
  if (rec.count >= MAX_UPLOADS_PER_WINDOW) {
    return false;
  }
  rec.count += 1;
  return true;
}

export async function POST(request: NextRequest) {
  if (!checkRateLimit(request)) {
    return NextResponse.json(
      { error: 'Bạn tải tệp quá nhanh. Vui lòng thử lại sau 1 phút.' },
      { status: 429 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'Vui lòng chọn tệp hợp lệ (.docx, .txt, .md, .csv).' },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: 'Tệp vượt quá giới hạn 5 MB.' },
        { status: 413 }
      );
    }

    const fileName = file.name.toLowerCase();
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let rawText = '';

    if (fileName.endsWith('.docx')) {
      const result = await mammoth.extractRawText({ buffer });
      rawText = result.value || '';
    } else if (
      fileName.endsWith('.txt') ||
      fileName.endsWith('.md') ||
      fileName.endsWith('.csv') ||
      file.type.startsWith('text/')
    ) {
      rawText = buffer.toString('utf-8');
    } else {
      return NextResponse.json(
        { error: 'Định dạng chưa được hỗ trợ. Vui lòng dùng file .docx, .txt, .md hoặc .csv.' },
        { status: 400 }
      );
    }

    if (rawText.length > MAX_TEXT_CHARS) {
      rawText = rawText.slice(0, MAX_TEXT_CHARS);
    }

    const entries = parseRawVocabularyText(rawText);
    return NextResponse.json({ rawText, entries });
  } catch {
    return NextResponse.json({ error: 'Không thể đọc nội dung tệp tải lên.' }, { status: 500 });
  }
}
