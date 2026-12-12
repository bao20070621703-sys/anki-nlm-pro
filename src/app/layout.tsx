import type { Metadata } from 'next';
import { Be_Vietnam_Pro, Newsreader, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const beVietnamPro = Be_Vietnam_Pro({
  variable: '--font-sans',
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700', '800'],
});

const newsreader = Newsreader({
  variable: '--font-display',
  subsets: ['latin', 'vietnamese'],
  weight: ['500', '600', '700'],
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-mono',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
});

export const metadata: Metadata = {
  title: 'Anki NLM — Flashcard Học Từ Vựng Thông Minh',
  description:
    'Học từ vựng tiếng Anh kiểu NotebookLM với thuật toán lặp lại giãn cách, gợi ý CEFR và tự động tra cứu Cambridge Dictionary.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${beVietnamPro.variable} ${newsreader.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#f8f7f4] text-stone-900 dark:bg-[#0f1115] dark:text-stone-100 transition-colors duration-200">
        {children}
      </body>
    </html>
  );
}
