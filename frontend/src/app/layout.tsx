import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, Space_Grotesk } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-sans',
  display: 'swap',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'EventManager | FPT Event Studio',
  description:
    'Organizers of emotional and unforgettable events — Nền tảng tổ chức và điều hành sự kiện, câu lạc bộ sinh viên chuẩn FPT.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${plusJakarta.variable} ${spaceGrotesk.variable}`}>
      <body className="min-h-screen bg-[#FAF9F7] font-sans text-[#0B0D12] antialiased selection:bg-[#F37021] selection:text-white">
        {children}
      </body>
    </html>
  );
}
