import type { Metadata } from 'next';
import { Be_Vietnam_Pro, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-sans',
  display: 'swap',
});

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'EventManager | Hệ Thống Quản Lý Câu Lạc Bộ — FPT School Huế',
  description:
    'Nền tảng quản lý và điều hành toàn diện hoạt động câu lạc bộ ngoại khóa tại FPT School Huế: hồ sơ MSHS, điểm danh di động, xe tuyến và truyền thông.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${plusJakarta.variable} ${beVietnamPro.variable}`}>
      <body className="min-h-screen bg-[#FAF9F7] font-sans text-[#0B0D12] antialiased selection:bg-[#F37021] selection:text-white">
        {children}
      </body>
    </html>
  );
}
