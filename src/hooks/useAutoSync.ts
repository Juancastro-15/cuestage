'use client';

import { useEffect, useRef } from 'react';

interface UseAutoSyncOptions {
  enabled: boolean;
  intervalMs?: number;
  onSync: () => Promise<void> | void;
}

function isUserEditingForm(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement;
  if (!active) return false;
  const tag = active.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  return Boolean((active as HTMLElement).isContentEditable);
}

export function useAutoSync({ enabled, intervalMs = 8000, onSync }: UseAutoSyncOptions) {
  const onSyncRef = useRef(onSync);
  const runningRef = useRef(false);

  useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  useEffect(() => {
    if (!enabled) return;

    const tick = async () => {
      if (runningRef.current) return;
      if (document.visibilityState !== 'visible') return;
      if (isUserEditingForm()) return;

      runningRef.current = true;
      try {
        await onSyncRef.current();
      } finally {
        runningRef.current = false;
      }
    };

    const timer = window.setInterval(() => {
      void tick();
    }, intervalMs);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void tick();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [enabled, intervalMs]);
}