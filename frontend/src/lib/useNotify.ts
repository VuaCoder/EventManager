'use client';

import { useMemo, useRef } from 'react';
import { notification } from 'antd';
import type { ArgsProps } from 'antd/es/notification';

export function useNotify() {
  const [api, contextHolder] = notification.useNotification();
  const apiRef = useRef(api);
  apiRef.current = api;

  const stableApi = useMemo(
    () => ({
      success: (config: ArgsProps) => {
        setTimeout(() => apiRef.current.success(config), 0);
      },
      error: (config: ArgsProps) => {
        setTimeout(() => apiRef.current.error(config), 0);
      },
      info: (config: ArgsProps) => {
        setTimeout(() => apiRef.current.info(config), 0);
      },
      warning: (config: ArgsProps) => {
        setTimeout(() => apiRef.current.warning(config), 0);
      },
    }),
    [],
  );

  return [stableApi, contextHolder] as const;
}

