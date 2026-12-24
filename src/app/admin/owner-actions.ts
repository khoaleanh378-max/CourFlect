// src/app/admin/owner-actions.ts
'use server';

import { randomInt } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { createClient, getCurrentProfile } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { ADMIN_EMAIL_DOMAIN } from '@/lib/roles';
import { getDict } from '@/i18n/server';

export type NewAdminState = { error?: string; created?: { email: string; password: string } };

// Mật khẩu tạm 14 ký tự, bỏ các ký tự dễ nhìn nhầm (0 O 1 l I)
const CHARS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const tempPassword = () => Array.from({ length: 14 }, () => CHARS[randomInt(CHARS.length)]).join('');

// Owner tạo tài khoản admin. Tạo user cần secret key (bỏ qua RLS) nên PHẢI kiểm tra owner trước.
// Mật khẩu tạm chỉ trả về 1 lần cho owner, không ghi vào URL, log hay CSDL.
export async function createAdminAccount(_prev: NewAdminState, formData: FormData): Promise<NewAdminState> {
  const { t } = await getDict();
  const me = await getCurrentProfile();
  if (me?.role !== 'owner') return { error: t.owner.onlyOwner };

  const username = String(formData.get('username') ?? '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)) return { error: t.owner.badUsername };
  const email = `${username}@${ADMIN_EMAIL_DOMAIN}`;
  const password = tempPassword();

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return { error: t.owner.needsKey };
  }

  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) {
    if (error.code === 'email_exists') return { error: t.owner.exists };
    console.error('[owner] createUser', error.code, error.message);
    return { error: t.owner.failed };
  }

  // Trigger handle_new_user đã tạo dòng profiles (role trống). Cấp quyền bằng phiên của CHÍNH owner,
  // để RLS trong CSDL kiểm tra thêm 1 lần nữa.
  const supabase = await createClient();
  const { data: updated, error: roleError } = await supabase
    .from('profiles')
    .update({ role: 'admin' })
    .eq('id', data.user.id)
    .select('id');
  if (roleError || !updated?.length) {
    // Không cấp được quyền → xoá tài khoản vừa tạo để không để lại tài khoản dở dang
    console.error('[owner] set role', roleError?.message ?? 'no row updated');
    await admin.auth.admin.deleteUser(data.user.id);
    return { error: t.owner.failed };
  }

  revalidatePath('/admin');
  return { created: { email, password } };
}
