'use client';

import { useEffect, useState } from 'react';
import { ConfigProvider, DatePicker, theme as antdTheme } from 'antd';
import viVN from 'antd/locale/vi_VN';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';

dayjs.locale('vi');

interface AppDatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  minDate?: string; // YYYY-MM-DD
  placeholder?: string;
  variant?: 'pill' | 'default';
  size?: 'sm' | 'md';
  allowClear?: boolean;
  disabled?: boolean;
  className?: string;
}

export default function AppDatePicker({
  value,
  onChange,
  minDate,
  placeholder = 'Chọn ngày',
  variant = 'default',
  size = 'md',
  allowClear = false,
  disabled = false,
  className = '',
}: AppDatePickerProps) {
  const [isDark, setIsDark] = useState(false);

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
      locale={viVN}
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
          colorTextPlaceholder: isDark
            ? 'rgba(255, 255, 255, 0.45)'
            : 'rgba(11, 13, 18, 0.45)',
        },
        components: {
          DatePicker: {
            hoverBorderColor: '#F37021',
            activeBorderColor: '#F37021',
            cellHoverBg: isDark
              ? 'rgba(243, 112, 33, 0.18)'
              : '#FFF7ED',
          },
        },
      }}
    >
      <DatePicker
        value={value ? dayjs(value, 'YYYY-MM-DD') : null}
        onChange={(d) => onChange(d ? d.format('YYYY-MM-DD') : '')}
        minDate={minDate ? dayjs(minDate, 'YYYY-MM-DD') : undefined}
        format="DD/MM/YYYY"
        placeholder={placeholder}
        allowClear={allowClear}
        disabled={disabled}
        className={`font-semibold ${className}`}
        styles={{
          popup: {
            root: {
              borderRadius: 16,
            },
          },
        }}
      />
    </ConfigProvider>
  );
}

