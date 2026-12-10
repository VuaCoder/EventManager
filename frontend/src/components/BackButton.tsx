'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

interface BackButtonProps {
  href: string;
  label?: string;
  ariaLabel?: string;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}

export default function BackButton({
  href,
  label = 'Trang chủ',
  ariaLabel,
  onClick,
}: BackButtonProps) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-label={ariaLabel || `Quay lại ${label.toLowerCase()}`}
      className="group inline-flex h-10 items-center overflow-hidden rounded-full border border-black/15 bg-white px-2.5 text-xs font-semibold text-[#0B0D12] transition-all duration-300 hover:border-[#F37021] hover:px-4 dark:border-white/15 dark:bg-[#161B22] dark:text-white dark:hover:border-[#F37021]"
    >
      <ArrowLeft className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5" />
      <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 group-hover:ml-2 group-hover:max-w-[90px] group-hover:opacity-100">
        {label}
      </span>
    </Link>
  );
}

