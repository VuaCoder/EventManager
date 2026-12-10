'use client';

import { useRef, useState } from 'react';
import { Search, X } from 'lucide-react';

interface ExpandableSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  expandedWidthClass?: string;
  className?: string;
}

export default function ExpandableSearch({
  value,
  onChange,
  placeholder = 'Tìm kiếm...',
  expandedWidthClass = 'w-52 sm:w-60',
  className = '',
}: ExpandableSearchProps) {
  const [expanded, setExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isOpen = expanded || value.length > 0;

  return (
    <div
      className={`flex shrink-0 items-center overflow-hidden rounded-full border transition-all duration-300 ${
        isOpen
          ? `${expandedWidthClass} max-w-full border-[#0B0D12] bg-white px-3 py-1.5 shadow-xs dark:border-white/30 dark:bg-[#0E1117]`
          : 'w-9 cursor-pointer justify-center border-black/15 bg-[#FAF9F7] p-2 hover:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:hover:border-[#F37021]'
      } ${className}`}
      onClick={() => {
        if (!isOpen) {
          setExpanded(true);
          setTimeout(() => inputRef.current?.focus(), 60);
        }
      }}
    >
      <Search
        className={`h-4 w-4 shrink-0 ${
          isOpen
            ? 'text-[#F37021]'
            : 'text-[#0B0D12] dark:text-white'
        }`}
      />
      {isOpen && (
        <>
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="ml-2 min-w-0 flex-1 bg-transparent text-xs font-medium text-[#0B0D12] placeholder:text-black/45 outline-none dark:text-white dark:placeholder:text-white/45"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
              setExpanded(false);
            }}
            aria-label="Đóng tìm kiếm"
            className="ml-1.5 shrink-0 cursor-pointer text-black/50 transition hover:text-[#0B0D12] dark:text-white/55 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </>
      )}
    </div>
  );
}
