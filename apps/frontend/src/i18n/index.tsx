import { createContext, useContext, useState, type ReactNode } from 'react';
import en from './en.json';
import hi from './hi.json';

const dicts = { en, hi };
export type Lang = keyof typeof dicts;
export type Key = keyof typeof en;

interface Ctx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (k: Key) => string;
}
const I18n = createContext<Ctx>(null!);

function saved(): Lang {
  try {
    return localStorage.getItem('lang') === 'hi' ? 'hi' : 'en';
  } catch {
    return 'en';
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>(saved);
  const setLang = (l: Lang) => {
    set(l);
    try {
      localStorage.setItem('lang', l);
    } catch {
      /* private mode: ignore */
    }
  };
  const t = (k: Key) => dicts[lang][k] ?? en[k];
  return <I18n.Provider value={{ lang, setLang, t }}>{children}</I18n.Provider>;
}

export const useT = () => useContext(I18n);
