import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Lang = 'ar' | 'en';
/** Every piece of interface text carries both languages, so a missing translation is a type error. */
export type Text = { readonly ar: string; readonly en: string };
type Params = Record<string, string | number>;

type I18n = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  tr: (text: Text, params?: Params) => string;
  time: (iso: string) => string;
  duration: (milliseconds: number) => string;
};

const Context = createContext<I18n | null>(null);
const STORAGE_KEY = 'tawari.language';

function savedLanguage(): Lang {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(savedLanguage);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Private browsing: the choice lasts until the page closes.
    }
  }, [lang]);

  const value = useMemo<I18n>(() => {
    // Western digits in both languages, matching printed visit numbers and room signs.
    const clock = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
      hour: 'numeric', minute: '2-digit', hour12: lang === 'ar',
    });
    return {
      lang,
      setLang,
      tr: (text, params) => text[lang].replace(/\{(\w+)\}/g, (_, name: string) => String(params?.[name] ?? '')),
      time: (iso) => clock.format(new Date(iso)),
      duration: (milliseconds) => {
        const total = Math.max(0, Math.floor(milliseconds / 60_000));
        const [hours, minutes] = [Math.floor(total / 60), total % 60];
        const [h, m] = lang === 'ar' ? ['س', 'د'] : ['h', 'min'];
        return hours ? `${hours} ${h} ${minutes} ${m}` : `${minutes} ${m}`;
      },
    };
  }, [lang]);

  return <Context value={value}>{children}</Context>;
}

export function useI18n() {
  const value = use(Context);
  if (!value) throw new Error('useI18n needs I18nProvider');
  return value;
}
