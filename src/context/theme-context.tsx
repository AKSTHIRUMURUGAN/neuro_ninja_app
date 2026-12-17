import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  buildThemeTokens,
  DEFAULT_THEME_ID,
  NinjaTypography,
  THEME_PRESETS,
  type NinjaThemeTokens,
  type ThemePresetId,
} from '../constants/theme';

const STORAGE_THEME_ID_KEY = '@neuroninja_theme_id_v1';
const STORAGE_CUSTOM_ACCENT_KEY = '@neuroninja_custom_accent_v1';

interface NinjaThemeContextValue {
  theme: NinjaThemeTokens;
  themeId: ThemePresetId;
  customAccent: string | null;
  typography: typeof NinjaTypography;
  presets: NinjaThemeTokens[];
  setThemeId: (id: ThemePresetId) => Promise<void>;
  setCustomAccent: (hex: string | null) => Promise<void>;
}

const NinjaThemeContext = createContext<NinjaThemeContextValue>({
  theme: THEME_PRESETS[DEFAULT_THEME_ID],
  themeId: DEFAULT_THEME_ID,
  customAccent: null,
  typography: NinjaTypography,
  presets: Object.values(THEME_PRESETS),
  setThemeId: async () => {},
  setCustomAccent: async () => {},
});

export function NinjaThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeId, setThemeIdState] = useState<ThemePresetId>(DEFAULT_THEME_ID);
  const [customAccent, setCustomAccentState] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([
      AsyncStorage.getItem(STORAGE_THEME_ID_KEY),
      AsyncStorage.getItem(STORAGE_CUSTOM_ACCENT_KEY),
    ]).then(([savedId, savedAccent]) => {
      if (savedId && savedId in THEME_PRESETS) {
        setThemeIdState(savedId as ThemePresetId);
      }
      if (savedAccent && /^#[0-9A-Fa-f]{6}$/.test(savedAccent)) {
        setCustomAccentState(savedAccent);
      }
    });
  }, []);

  const setThemeId = useCallback(async (id: ThemePresetId) => {
    setThemeIdState(id);
    setCustomAccentState(null);
    await Promise.all([
      AsyncStorage.setItem(STORAGE_THEME_ID_KEY, id),
      AsyncStorage.removeItem(STORAGE_CUSTOM_ACCENT_KEY),
    ]).catch(() => {});
  }, []);

  const setCustomAccent = useCallback(async (hex: string | null) => {
    setCustomAccentState(hex);
    if (hex) {
      await AsyncStorage.setItem(STORAGE_CUSTOM_ACCENT_KEY, hex).catch(() => {});
    } else {
      await AsyncStorage.removeItem(STORAGE_CUSTOM_ACCENT_KEY).catch(() => {});
    }
  }, []);

  const theme = useMemo(
    () => buildThemeTokens(themeId, customAccent),
    [customAccent, themeId]
  );

  const presets = useMemo(() => Object.values(THEME_PRESETS), []);

  const value = useMemo<NinjaThemeContextValue>(
    () => ({
      theme,
      themeId,
      customAccent,
      typography: NinjaTypography,
      presets,
      setThemeId,
      setCustomAccent,
    }),
    [customAccent, presets, setCustomAccent, setThemeId, theme, themeId]
  );

  return <NinjaThemeContext.Provider value={value}>{children}</NinjaThemeContext.Provider>;
}

export function useNinjaTheme(): NinjaThemeContextValue {
  return useContext(NinjaThemeContext);
}

export function useThemedStyles<T>(factory: (theme: NinjaThemeTokens) => T): T {
  const { theme } = useNinjaTheme();
  return useMemo(() => factory(theme), [factory, theme]);
}
