import { NextRequest, NextResponse } from 'next/server';
import mammoth from 'mammoth';
import { parseRawVocabularyText } from '@/lib/parser';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Vui lòng chọn tệp hợp lệ (.docx, .txt, .md, .csv).' }, { status: 400 });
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

    const entries = parseRawVocabularyText(rawText);
    return NextResponse.json({ rawText, entries });
  } catch {
    return NextResponse.json({ error: 'Không thể đọc nội dung tệp tải lên.' }, { status: 500 });
  }
}
