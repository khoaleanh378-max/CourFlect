'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/format';
import { DEFAULT_PASSWORD } from '@/lib/password';
import { getDict } from '@/i18n/server';
import type { Dict } from '@/i18n/dictionaries';

export type AuthState = { error?: string; notice?: string };

const credentials = (t: Dict) =>
  z.object({
    email: z.string().trim().toLowerCase().email(t.auth.invalidEmail),
    password: z.string().min(1, t.auth.badCredentials),
  });

// Chỉ còn đăng nhập. Không có đăng ký: tài khoản do admin cấp
// (Supabase Dashboard → Authentication → Add user), rồi admin gán vai trò ở trang /admin.
export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const { t } = await getDict();
  const parsed = credentials(t).safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: t.auth.badCredentials };

  const next = safeNext(String(formData.get('next') ?? '/'));
  // Còn dùng mật khẩu mặc định thì mời đổi trước (có thể bỏ qua)
  if (parsed.data.password === DEFAULT_PASSWORD) {
    redirect(`/account/password?first=1&next=${encodeURIComponent(next)}`);
  }
  redirect(next); // throws; keep outside try/catch
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/');
}
