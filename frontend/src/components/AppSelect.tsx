'use client';

import { useEffect, useState } from 'react';
import { ConfigProvider, Select, theme as antdTheme } from 'antd';
import { ChevronDown } from 'lucide-react';

export interface AppSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface AppSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: AppSelectOption[];
  placeholder?: string;
  variant?: 'pill' | 'default';
  size?: 'sm' | 'md';
  disabled?: boolean;
  showSearch?: boolean;
  className?: string;
  popupMatchSelectWidth?: boolean | number;
}

export default function AppSelect({
  value,
  onChange,
  options,
  placeholder,
  variant = 'default',
  size = 'md',
  disabled = false,
  showSearch = false,
  className = '',
  popupMatchSelectWidth = false,
}: AppSelectProps) {
  const [isDark, setIsDark] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains('dark'));
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const isPill = variant === 'pill';
  const height = size === 'sm' ? 36 : 40;

  return (
    <ConfigProvider
      theme={{
        algorithm: isDark
          ? antdTheme.darkAlgorithm
          : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: '#F37021',
          colorInfo: '#F37021',
          borderRadius: isPill ? 9999 : 12,
          controlHeight: height,
          fontFamily: 'inherit',
          colorBgContainer: isDark ? '#0E1117' : '#FAF9F7',
          colorBgElevated: isDark ? '#161B22' : '#FFFFFF',
          colorBorder: isDark
            ? 'rgba(255, 255, 255, 0.14)'
            : 'rgba(11, 13, 18, 0.12)',
          colorText: isDark ? '#F5F7FA' : '#0B0D12',
          colorTextTertiary: isDark ? '#F5F7FA' : '#0B0D12',
          colorTextQuaternary: isDark
            ? 'rgba(255, 255, 255, 0.7)'
            : 'rgba(11, 13, 18, 0.6)',
          colorTextPlaceholder: isDark
            ? 'rgba(255, 255, 255, 0.5)'
            : 'rgba(11, 13, 18, 0.45)',
        },
        components: {
          Select: {
            hoverBorderColor: '#F37021',
            activeBorderColor: '#F37021',
            optionSelectedBg: isDark
              ? 'rgba(243, 112, 33, 0.18)'
              : '#FFF7ED',
            optionSelectedColor: '#F37021',
            optionActiveBg: isDark
              ? 'rgba(255, 255, 255, 0.06)'
              : 'rgba(11, 13, 18, 0.04)',
            selectorBg: isDark ? '#0E1117' : '#FAF9F7',
          },
        },
      }}
    >
      <Select
        value={value}
        open={open}
        onOpenChange={setOpen}
        onChange={(next) => onChange(next ?? '')}
        options={options}
        placeholder={placeholder}
        disabled={disabled}
        showSearch={showSearch}
        optionFilterProp="label"
        popupMatchSelectWidth={popupMatchSelectWidth}
        suffix={
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-200 ${
              open
                ? 'rotate-180 text-[#F37021]'
                : 'text-black/60 dark:text-white/70'
            }`}
          />
        }
        className={`app-select font-semibold ${className}`}
        styles={{
          popup: {
            root: {
              borderRadius: 16,
              padding: 4,
              border: isDark
                ? '1px solid rgba(255,255,255,0.12)'
                : '1px solid rgba(11,13,18,0.1)',
            },
          },
        }}
      />
    </ConfigProvider>
  );
}
