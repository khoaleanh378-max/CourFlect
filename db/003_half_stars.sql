-- db/003_half_stars.sql
-- Cho phép chấm NỬA SAO (0.5, 1, 1.5 … 5) cho rating và difficulty của bảng reviews.
-- Vì sao phải xoá rồi tạo lại 3 view: Postgres không cho đổi kiểu cột đang được view dùng.
-- Định nghĩa view giữ NGUYÊN như hiện tại (lấy bằng pg_get_viewdef ngày 20/12), chỉ đổi
-- lecturer_ratings: đếm r1..r5 theo round(rating) để 4.5 sao vẫn vào cột "5 sao".
-- Chạy cả file trong 1 transaction: lỗi ở đâu thì mọi thứ quay lại như cũ.

begin;

-- 1. Gỡ các view đọc cột rating/difficulty (lecturer_directory phụ thuộc lecturer_ratings)
drop view if exists public.lecturer_directory;
drop view if exists public.lecturer_ratings;
drop view if exists public.public_reviews;

-- 2. Đổi kiểu cột: integer → numeric(2,1), ràng buộc bước 0.5
alter table public.reviews drop constraint if exists reviews_rating_check;
alter table public.reviews drop constraint if exists reviews_difficulty_check;

alter table public.reviews
  alter column rating type numeric(2,1) using rating::numeric(2,1),
  alter column difficulty type numeric(2,1) using difficulty::numeric(2,1);

alter table public.reviews
  add constraint reviews_rating_check
    check (rating between 0.5 and 5 and rating * 2 = trunc(rating * 2)),
  add constraint reviews_difficulty_check
    check (difficulty is null or (difficulty between 0.5 and 5 and difficulty * 2 = trunc(difficulty * 2)));

-- 3. Tạo lại view (giữ nguyên chủ sở hữu mặc định = security definer như cũ, trừ lecturer_directory)
create view public.lecturer_ratings as
select lecturer_id,
  round(avg(rating), 1) as avg_rating,
  count(*)::integer as review_count,
  round(avg(difficulty), 1) as avg_difficulty,
  round(100.0 * count(*) filter (where would_take_again)::numeric
        / nullif(count(*) filter (where would_take_again is not null), 0)::numeric)::integer as would_take_again_pct,
  count(*) filter (where round(rating) <= 1)::integer as r1,
  count(*) filter (where round(rating) = 2)::integer as r2,
  count(*) filter (where round(rating) = 3)::integer as r3,
  count(*) filter (where round(rating) = 4)::integer as r4,
  count(*) filter (where round(rating) = 5)::integer as r5
from public.reviews
group by lecturer_id;

create view public.public_reviews as
select r.id, r.lecturer_id, r.rating, r.comment, r.created_at, r.difficulty, r.would_take_again,
  s.code as subject_code,
  coalesce((select array_agg(t.name order by t.name)
            from public.review_tags rt join public.tags t on t.id = rt.tag_id
            where rt.review_id = r.id), '{}'::text[]) as tag_names,
  coalesce((select sum(v.value)::integer from public.review_votes v where v.review_id = r.id), 0) as score
from public.reviews r
left join public.subjects s on s.id = r.subject_id;

create view public.lecturer_directory with (security_invoker = true) as
select l.id, l.name, l.gender, l.photo_url,
  r.avg_rating,
  coalesce(r.review_count, 0) as review_count,
  subj.items as subjects,
  tg.items as tags,
  tg.names as tag_names,
  concat_ws(' '::text, l.name, l.department, subj.search, tg.search) as search_text,
  l.department
from public.lecturers l
left join public.lecturer_ratings r on r.lecturer_id = l.id
cross join lateral (
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'code', s.code, 'name', s.name) order by s.code), '[]'::jsonb) as items,
         coalesce(string_agg((s.code || ' '::text) || s.name, ' '::text), ''::text) as search
  from public.lecturer_subjects ls join public.subjects s on s.id = ls.subject_id
  where ls.lecturer_id = l.id) subj
cross join lateral (
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name), '[]'::jsonb) as items,
         coalesce(array_agg(t.name order by t.name), '{}'::text[]) as names,
         coalesce(string_agg(t.name, ' '::text), ''::text) as search
  from public.lecturer_tags lt join public.tags t on t.id = lt.tag_id
  where lt.lecturer_id = l.id) tg;

grant select on public.lecturer_ratings, public.public_reviews, public.lecturer_directory to anon, authenticated;

-- 4. Hàm submit_review: tham số rating/difficulty từ integer → numeric (thân hàm giữ nguyên)
drop function if exists public.submit_review(uuid, integer, integer, boolean, uuid, text, uuid[]);

create function public.submit_review(
  p_lecturer uuid, p_rating numeric, p_difficulty numeric, p_would_take_again boolean,
  p_subject uuid, p_comment text, p_tags uuid[])
returns uuid
language plpgsql
set search_path to 'public'
as $function$
declare v_id uuid;
begin
  if coalesce(array_length(p_tags, 1), 0) > 5 then
    raise exception 'Choose up to 5 traits.' using errcode = 'P0001';
  end if;
  if p_subject is not null and not exists (
       select 1 from lecturer_subjects where lecturer_id = p_lecturer and subject_id = p_subject) then
    raise exception 'Pick a subject this lecturer teaches.' using errcode = 'P0001';
  end if;

  insert into reviews (lecturer_id, user_id, rating, difficulty, would_take_again, subject_id, comment)
  values (p_lecturer, auth.uid(), p_rating, p_difficulty, p_would_take_again, p_subject,
          nullif(trim(p_comment), ''))
  on conflict (lecturer_id, user_id) do update set
    rating = excluded.rating, difficulty = excluded.difficulty,
    would_take_again = excluded.would_take_again, subject_id = excluded.subject_id,
    comment = excluded.comment
  returning id into v_id;

  delete from review_tags where review_id = v_id;
  insert into review_tags (review_id, tag_id)
  select v_id, t from unnest(coalesce(p_tags, '{}'::uuid[])) as t;

  return v_id;
end $function$;

-- Chỉ người đã đăng nhập được gọi (RLS trên reviews vẫn kiểm tra thêm)
revoke execute on function public.submit_review(uuid, numeric, numeric, boolean, uuid, text, uuid[]) from public, anon;
grant execute on function public.submit_review(uuid, numeric, numeric, boolean, uuid, text, uuid[]) to authenticated, service_role;

commit;
