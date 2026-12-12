import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  variable: '--font-sans',
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700', '800'],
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
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#f8f7f4] text-stone-900 dark:bg-[#0f1115] dark:text-stone-100 transition-colors duration-200">
        {children}
      </body>
    </html>
  );
}
