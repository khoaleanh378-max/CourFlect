-- db/004_owner_role.sql
-- Thêm vai trò OWNER (chủ sở hữu), cao hơn admin.
--   owner : mọi quyền của admin + cấp / thu quyền admin
--   admin : quản lý web như cũ, KHÔNG tạo được admin, KHÔNG sửa được dòng của admin hay owner
-- Vai trò owner không cấp hay gỡ được từ web, kể cả bởi owner: chỉ đổi bằng SQL (tránh tự khoá mình ra ngoài).
-- Chạy trong 1 transaction: lỗi ở đâu thì mọi thứ quay lại như cũ. Không đổi dữ liệu có sẵn.

begin;

-- 1. Cho phép giá trị 'owner' trong profiles.role
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('student', 'lecturer', 'admin', 'owner'));

-- 2. is_admin() tính cả owner → mọi policy "admin write/read" đang có tự áp dụng cho owner
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path to ''
as $$ select coalesce(public.current_user_role() in ('admin', 'owner'), false) $$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path to ''
as $$ select coalesce(public.current_user_role() = 'owner', false) $$;

-- 3. Siết policy sửa vai trò (trước đây admin sửa được mọi dòng, kể cả cấp quyền admin)
--    USING = dòng CŨ được phép đụng tới; WITH CHECK = giá trị MỚI được phép ghi
alter policy "admin update" on public.profiles
  using (
    role is distinct from 'owner'
    and (public.is_owner() or (public.is_admin() and role is distinct from 'admin'))
  )
  with check (
    role is distinct from 'owner'
    and (public.is_owner() or (public.is_admin() and role is distinct from 'admin'))
  );

commit;
