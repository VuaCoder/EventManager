'use client';

import { useEffect, useMemo, useRef } from 'react';
import { notification } from 'antd';
import type { ArgsProps } from 'antd/es/notification';

export function useNotify() {
  const [api, contextHolder] = notification.useNotification();
  const apiRef = useRef(api);
  const mountedRef = useRef(false);

  apiRef.current = api;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const stableApi = useMemo(() => {
    const schedule = (
      method: 'success' | 'error' | 'info' | 'warning',
      config: ArgsProps,
    ) => {
      setTimeout(() => {
        if (!mountedRef.current) return;
        try {
          apiRef.current[method](config);
        } catch {
          // Ignore if holder is unmounted
        }
      }, 0);
    };

    return {
      success: (config: ArgsProps) => schedule('success', config),
      error: (config: ArgsProps) => schedule('error', config),
      info: (config: ArgsProps) => schedule('info', config),
      warning: (config: ArgsProps) => schedule('warning', config),
    };
  }, []);

  return [stableApi, contextHolder] as const;
}

