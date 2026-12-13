// src/lib/supabase/admin.ts
// Client Supabase dùng SECRET KEY (service_role): BỎ QUA RLS. Chỉ dùng phía server cho việc hệ thống
// (ghi kết quả PhoBERT vào bảng evaluations). 'server-only' làm build báo lỗi nếu lỡ import vào client.
import 'server-only';
import { createClient } from '@supabase/supabase-js';

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Tên biến KHÔNG có NEXT_PUBLIC_ → Next.js không bao giờ gửi giá trị này xuống trình duyệt.
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Missing SUPABASE_SECRET_KEY (server-only) for sentiment analysis.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
