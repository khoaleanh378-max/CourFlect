'use client';

import { createContext, useContext } from 'react';
import type { Dict, Locale } from './dictionaries';

const Ctx = createContext<{ locale: Locale; t: Dict } | null>(null);

export function I18nProvider({
  locale,
  dict,
  children,
}: {
  locale: Locale;
  dict: Dict;
  children: React.ReactNode;
}) {
  return <Ctx.Provider value={{ locale, t: dict }}>{children}</Ctx.Provider>;
}

export function useT() {
  const value = useContext(Ctx);
  if (!value) throw new Error('useT must be used inside <I18nProvider>');
  return value;
}
