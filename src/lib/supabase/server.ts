import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { supabaseEnv } from '@/lib/env';

// Server-side client that acts as the signed-in user (anon key + the user's session cookie).
// Every query goes through row-level security: there is no service-role key in this app.
export async function createClient() {
  const cookieStore = await cookies();
  const { url, key } = supabaseEnv();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: the middleware refreshes the session instead.
        }
      },
    },
  });
}

// Shared per request so the header and the page don't each hit the auth server.
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
});

export type Role = 'student' | 'lecturer' | 'admin';
export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: Role | null; // null = chưa được admin cấp quyền
  lecturer_id: string | null;
};

// Hồ sơ + vai trò của người đang đăng nhập (bảng profiles, RLS chỉ cho đọc hồ sơ của chính mình).
// Dùng chung trong 1 request cho Header và trang, nên chỉ truy vấn 1 lần.
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from('profiles')
    .select('id, email, full_name, role, lecturer_id')
    .eq('id', user.id)
    .maybeSingle();
  return (data as Profile | null) ?? null;
});
