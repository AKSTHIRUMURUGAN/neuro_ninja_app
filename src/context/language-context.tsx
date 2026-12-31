import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getPersonalityLine,
  type AppPersonalityLanguage,
  type PersonalityKey,
} from '../services/i18n/personality-strings';
import { syncEngine } from '../services/sync/sync-engine';
import { saveMascotPersonaConfig } from '../services/ai/neuro-ai-persona';

const STORAGE_LANG_KEY = '@nn_personality_lang_v1';
const STORAGE_USER_NAME_KEY = '@nn_user_display_name_v1';

interface LanguageContextValue {
  language: AppPersonalityLanguage;
  userName: string;
  setLanguage: (lang: AppPersonalityLanguage) => Promise<void>;
  setUserName: (name: string) => Promise<void>;
  tPersona: (
    key: PersonalityKey,
    vars?: Record<string, string | number | undefined>
  ) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  userName: 'Ninja',
  setLanguage: async () => {},
  setUserName: async () => {},
  tPersona: (key, vars) => getPersonalityLine(key, 'en', vars),
});

export function PersonalityLanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppPersonalityLanguage>('en');
  const [userName, setUserNameState] = useState<string>('Ninja');

  useEffect(() => {
    void Promise.all([
      AsyncStorage.getItem(STORAGE_LANG_KEY),
      AsyncStorage.getItem(STORAGE_USER_NAME_KEY),
    ]).then(([savedLang, savedName]) => {
      if (savedLang === 'en' || savedLang === 'tanglish' || savedLang === 'ta') {
        setLanguageState(savedLang);
      }
      if (savedName && savedName.trim()) {
        setUserNameState(savedName.trim());
      }
    });
  }, []);

  const setLanguage = useCallback(async (lang: AppPersonalityLanguage) => {
    setLanguageState(lang);
    await AsyncStorage.setItem(STORAGE_LANG_KEY, lang).catch(() => {});
    // Keep Kage mascot/bot persona language in sync automatically
    await saveMascotPersonaConfig({ language: lang === 'ta' ? 'ta' : 'en' }).catch(() => {});
    try {
      const status = await syncEngine.getStatus();
      if (status.isAuthenticated) {
        // Persist in profile metadata when cloud sync is active
        await AsyncStorage.setItem('@nn_profile_personality_lang', lang);
      }
    } catch {
      // non-fatal offline
    }
  }, []);

  const setUserName = useCallback(async (name: string) => {
    const clean = name.trim() || 'Ninja';
    setUserNameState(clean);
    await AsyncStorage.setItem(STORAGE_USER_NAME_KEY, clean).catch(() => {});
  }, []);

  const tPersona = useCallback(
    (key: PersonalityKey, vars?: Record<string, string | number | undefined>) =>
      getPersonalityLine(key, language, { name: userName, ...vars }),
    [language, userName]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      userName,
      setLanguage,
      setUserName,
      tPersona,
    }),
    [language, setLanguage, setUserName, tPersona, userName]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function usePersonalityLanguage() {
  return useContext(LanguageContext);
}
