-- db/005_enrollments.sql
-- Sinh viên năm mấy, mỗi năm có môn gì, sinh viên học lớp nào với ai.
--   subjects.study_year : môn thuộc năm thứ mấy của chương trình (1–4)
--   profiles.entry_year : khoá (năm nhập học), đọc từ MSSV: dh5[23]xxxxx → 2023. Đang năm mấy thì web tự tính
--   enrollments         : danh sách lớp, 1 dòng = 1 sinh viên học 1 phân công (giảng viên + môn + học kỳ)
-- Từ đây sinh viên chỉ gửi phiếu và nhận xét được lớp mình học. Chặn ngay trong CSDL, không chỉ ẩn nút trên web.
-- ⚠️ Chạy xong chạy tiếp 006 (dữ liệu mẫu): danh sách lớp còn trống thì chưa ai đánh giá được.
-- Chỉ thêm và siết điều kiện, không xoá hay sửa đánh giá có sẵn. Lỗi ở đâu thì mọi thứ quay lại như cũ.

begin;

-- 1. Môn thuộc năm mấy (để trống = chưa xếp)
alter table public.subjects
  add column study_year smallint check (study_year between 1 and 4);

-- 2. Khoá của sinh viên. Tài khoản tạo sau này tự có khoá; email không phải dạng MSSV thì để trống
alter table public.profiles
  add column entry_year smallint check (entry_year between 2000 and 2099);

create function public.set_entry_year() returns trigger
language plpgsql set search_path to ''
as $$
begin
  new.entry_year := coalesce(new.entry_year,
    2000 + substring(lower(new.email) from '^dh[0-9]([0-9]{2})[0-9]{5}@')::int);
  return new;
end $$;

create trigger profiles_entry_year before insert on public.profiles
  for each row execute function public.set_entry_year();

update public.profiles
set entry_year = 2000 + substring(lower(email) from '^dh[0-9]([0-9]{2})[0-9]{5}@')::int
where lower(email) ~ '^dh[0-9]{8}@';

-- 3. Danh sách lớp. Sinh viên chỉ thấy lớp của mình, admin quản lý, giảng viên không xem được
create table public.enrollments (
  student_id    uuid not null references public.profiles (id) on delete cascade,
  assignment_id uuid not null references public.teaching_assignments (id) on delete cascade,
  primary key (student_id, assignment_id)
);
create index enrollments_assignment_idx on public.enrollments (assignment_id);

alter table public.enrollments enable row level security;
revoke all on public.enrollments from anon;

create policy "own or admin read" on public.enrollments
  for select to authenticated using (student_id = (select auth.uid()) or (select public.is_admin()));
create policy "admin write" on public.enrollments
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- 4. Người đang đăng nhập đã hoặc đang học môn này với giảng viên này? (p_subject trống = môn nào cũng được)
create function public.has_studied(p_lecturer uuid, p_subject uuid) returns boolean
language sql stable set search_path to ''
as $$
  select exists (
    select 1
    from public.enrollments e
    join public.teaching_assignments a on a.id = e.assignment_id
    where e.student_id = (select auth.uid())
      and a.lecturer_id = p_lecturer
      and (p_subject is null or a.subject_id = p_subject)
  )
$$;

-- 5. Nhận xét: thêm điều kiện has_studied vào 2 policy ghi đang có
alter policy "own review: insert" on public.reviews
  with check (user_id = auth.uid() and public.email_allowed() and public.has_studied(lecturer_id, subject_id));
alter policy "own review: update" on public.reviews
  with check (user_id = auth.uid() and public.email_allowed() and public.has_studied(lecturer_id, subject_id));

-- 6. Phiếu tiêu chí: hàm cũ, chỉ thêm bước kiểm tra danh sách lớp (đoạn có dấu ⭐)
create or replace function public.submit_evaluation(p_assignment_id uuid, p_scores jsonb, p_comment text default null)
returns uuid
language plpgsql security definer set search_path to ''
as $$
declare
  v_evaluation_id uuid;
  v_active_count  int;
begin
  if public.current_user_role() is distinct from 'student' then
    raise exception 'Chỉ sinh viên mới được đánh giá' using errcode = '42501';
  end if;

  if not exists (select 1 from public.teaching_assignments ta
                 join public.semesters s on s.id = ta.semester_id
                 where ta.id = p_assignment_id and s.is_open) then
    raise exception 'Học kỳ chưa mở hoặc phân công không tồn tại';
  end if;

  -- ⭐ Phải có tên trong danh sách lớp
  if not exists (select 1 from public.enrollments e
                 where e.student_id = auth.uid() and e.assignment_id = p_assignment_id) then
    raise exception 'Bạn không học lớp này' using errcode = '42501';
  end if;

  select count(*) into v_active_count from public.criteria where is_active;
  if v_active_count = 0
     or jsonb_typeof(p_scores) <> 'object'
     or (select count(*) from jsonb_object_keys(p_scores)) <> v_active_count
     or exists (select 1 from jsonb_each_text(p_scores) s
                where s.key not in (select id::text from public.criteria where is_active)
                   or s.value !~ '^[1-5]$') then
    raise exception 'Điểm tiêu chí không hợp lệ';
  end if;

  begin
    insert into public.evaluation_participations (student_id, assignment_id)
    values (auth.uid(), p_assignment_id);
  exception when unique_violation then
    raise exception 'Bạn đã đánh giá giảng viên này trong học kỳ này rồi';
  end;

  insert into public.evaluations (assignment_id, comment)
  values (p_assignment_id, nullif(btrim(p_comment), ''))
  returning id into v_evaluation_id;

  insert into public.evaluation_scores (evaluation_id, criterion_id, score)
  select v_evaluation_id, s.key::uuid, s.value::smallint from jsonb_each_text(p_scores) s;

  return v_evaluation_id;
end $$;

commit;
