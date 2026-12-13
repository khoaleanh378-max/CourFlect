import { cookies, headers } from 'next/headers';
import { dictionaries, type Dict, type Locale } from './dictionaries';

export type ThemePref = 'light' | 'dark' | 'system';

// Cookie first; otherwise the browser's language (Vietnamese browsers start in Vietnamese).
export async function getLocale(): Promise<Locale> {
  const saved = (await cookies()).get('lang')?.value;
  if (saved === 'en' || saved === 'vi') return saved;
  const accept = ((await headers()).get('accept-language') ?? '').toLowerCase();
  return accept.startsWith('vi') ? 'vi' : 'en';
}

export async function getDict(): Promise<{ locale: Locale; t: Dict }> {
  const locale = await getLocale();
  return { locale, t: dictionaries[locale] };
}

export async function getTheme(): Promise<ThemePref> {
  const saved = (await cookies()).get('theme')?.value;
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}
