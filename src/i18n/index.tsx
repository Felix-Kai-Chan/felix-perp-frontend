import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';

import { useLocalStorage } from '../hooks/useLocalStorage';
import { dict, type Lang, type MessageTree } from './dict';

const STORAGE_KEY = 'felix.lang';

const LANGS: Lang[] = ['zh', 'en'];

function isLang(value: string | null): value is Lang {
  return value === 'zh' || value === 'en';
}

function detectInitialLang(): Lang {
  if (typeof window === 'undefined') return 'zh';
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (isLang(stored)) return stored;
  const navigatorLang = window.navigator.language?.toLowerCase() ?? '';
  return navigatorLang.startsWith('zh') ? 'zh' : 'en';
}

/** Resolve a dotted key like `nav.home` inside a nested message tree. */
function resolve(tree: MessageTree, key: string): string | undefined {
  const parts = key.split('.');
  let node: string | MessageTree | undefined = tree;
  for (const part of parts) {
    if (typeof node === 'string' || node === undefined) return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

export interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  // Language is persisted, so a reload keeps the user's choice.
  const [lang, setStoredLang] = useLocalStorage<Lang>(STORAGE_KEY, detectInitialLang(), isLang);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  }, [lang]);

  const setLang = useCallback(
    (next: Lang) => {
      if (LANGS.includes(next)) setStoredLang(next);
    },
    [setStoredLang],
  );

  const toggleLang = useCallback(() => {
    setStoredLang(lang === 'zh' ? 'en' : 'zh');
  }, [lang, setStoredLang]);

  const t = useCallback(
    (key: string) => {
      const messages = dict[lang] as MessageTree;
      return resolve(messages, key) ?? resolve(dict.zh as MessageTree, key) ?? key;
    },
    [lang],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ lang, setLang, toggleLang, t }),
    [lang, setLang, toggleLang, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside <I18nProvider>');
  }
  return ctx;
}

export { LANGS, STORAGE_KEY };
export type { Lang };
