// src/app/account/password/actions.ts
'use server';

import { z } from 'zod';
import { createClient, getCurrentUser } from '@/lib/supabase/server';
import { DEFAULT_PASSWORD } from '@/lib/password';
import { getDict } from '@/i18n/server';

export type PasswordState = { ok?: boolean; error?: string };

export async function changePassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const { t } = await getDict();
  const parsed = z
    .object({
      current: z.string().min(1, t.password.wrongCurrent),
      next: z.string().min(8, t.password.tooShort).max(72, t.password.tooLong), // bcrypt chỉ đọc 72 byte đầu
      confirm: z.string(),
    })
    .refine((v) => v.next === v.confirm, t.password.mismatch)
    .refine((v) => v.next !== v.current, t.password.same)
    .refine((v) => v.next !== DEFAULT_PASSWORD, t.password.isDefault)
    .safeParse({
      current: formData.get('current'),
      next: formData.get('next'),
      confirm: formData.get('confirm'),
    });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const user = await getCurrentUser();
  if (!user?.email) return { error: t.password.signInFirst };

  // Hỏi lại mật khẩu cũ: người khác mượn máy đang đăng nhập cũng không đổi được mật khẩu.
  const supabase = await createClient();
  const { error: wrong } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.current,
  });
  if (wrong) return { error: wrong.code === 'invalid_credentials' ? t.password.wrongCurrent : t.password.failed };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.next });
  if (error) {
    if (error.code === 'weak_password') return { error: t.password.weak };
    if (error.code === 'same_password') return { error: t.password.same };
    console.error('[password]', error.code, error.message);
    return { error: t.password.failed };
  }
  return { ok: true };
}
