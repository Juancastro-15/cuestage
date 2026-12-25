'use client';

import { useCallback, useEffect, useState } from 'react';

export type ResolvedTheme = 'light' | 'dark';
export type ThemePreference = 'system' | 'light' | 'dark';
export type StageThemeMode = 'auto' | 'dark';
export type ChordColorLight = '#1d4ed8' | '#4338ca' | '#b45309';
export type ChordColorDark = '#fde047' | '#38bdf8' | '#4ade80';

export interface CueStageSettings {
  themePreference: ThemePreference;
  chordColorLight: ChordColorLight;
  chordColorDark: ChordColorDark;
  stageDefaultMode: StageThemeMode;
  stageFontSize: number;
  studyFontSize: number;
  showDirectorCuesInStage: boolean;
  showBpmBadgeInStage: boolean;
  keepScreenAwake: boolean;
  showSongPreviewByDefault: boolean;
  defaultA4Hz: number;
}

export const DEFAULT_SETTINGS: CueStageSettings = {
  themePreference: 'system',
  chordColorLight: '#1d4ed8',
  chordColorDark: '#fde047',
  stageDefaultMode: 'auto',
  stageFontSize: 26,
  studyFontSize: 21,
  showDirectorCuesInStage: true,
  showBpmBadgeInStage: true,
  keepScreenAwake: false,
  showSongPreviewByDefault: true,
  defaultA4Hz: 440,
};

const STORAGE_KEY = 'cuestage:settings:v1';

export function useCueStageSettings() {
  const [settings, setSettings] = useState<CueStageSettings>(DEFAULT_SETTINGS);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>('light');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CueStageSettings>;
        setSettings((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // Ignorar errores de lectura
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignorar errores de escritura
    }
  }, [settings, hydrated]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setSystemTheme(mq.matches ? 'dark' : 'light');
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const resolvedTheme: ResolvedTheme =
    settings.themePreference === 'system' ? systemTheme : settings.themePreference;

  const updateSetting = useCallback(
    <K extends keyof CueStageSettings>(key: K, value: CueStageSettings[K]) => {
      setSettings((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  return { settings, resolvedTheme, updateSetting, resetSettings };
}