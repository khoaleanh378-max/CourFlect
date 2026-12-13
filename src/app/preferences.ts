'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';

const ONE_YEAR = 60 * 60 * 24 * 365;

export async function setLocale(locale: string) {
  if (locale !== 'en' && locale !== 'vi') return;
  (await cookies()).set('lang', locale, { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' });
  revalidatePath('/', 'layout');
}

export async function setTheme(theme: string) {
  if (theme !== 'light' && theme !== 'dark') return;
  (await cookies()).set('theme', theme, { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' });
  revalidatePath('/', 'layout');
}
