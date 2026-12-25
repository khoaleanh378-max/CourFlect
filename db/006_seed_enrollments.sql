-- db/006_seed_enrollments.sql
-- DỮ LIỆU MẪU (seed): môn của từng năm, ai dạy, và xếp sinh viên vào lớp. Chạy sau 005.
-- ⚠️ Môn mới, năm của môn và "ai dạy môn nào" là MẪU, không phải chương trình thật của trường.
--    Sửa 2 danh sách bên dưới cho đúng rồi hãy chạy, nhất là cột giảng viên.
-- Cách xếp: sinh viên cùng khoá học chung lớp; môn năm N của khoá K học ở năm học K + N - 1
--    (khoá 2023: môn năm 1 học 2023-2024, môn năm 4 học 2026-2027).
--    Cả khoá được xếp như nhau nên nhìn danh sách lớp không đoán được ai đã gửi phiếu.
-- Không xoá, không ghi đè gì. Chạy lại thì chỉ thêm phần còn thiếu, vd. sau khi tạo tài khoản sinh viên mới.

do $$
declare
  now_year constant int := 2026; -- học kỳ hiện tại: HK1 2026-2027
  now_hk   constant int := 1;
  wrong    text;
begin
  -- DANH SÁCH 1: mã môn, tên môn, năm. Môn đã có thì giữ nguyên tên, chỉ điền năm còn trống
  insert into public.subjects (code, name, study_year) values
    ('CS50123',  'Nhập Môn Lập Trình',             1),
    ('CS10101',  'Toán Rời Rạc',                   1),
    ('CS55124',  'Kỹ Thuật Lập Trình',             1),
    ('CS10201',  'Kiến Trúc Máy Tính',             1),
    ('CS20101',  'Cấu Trúc Dữ Liệu Và Giải Thuật', 2),
    ('CS20102',  'Cơ Sở Dữ Liệu',                  2),
    ('CS20201',  'Lập Trình Hướng Đối Tượng',      2),
    ('CS20202',  'Mạng Máy Tính',                  2),
    ('CS82182',  'Lập Trình Web',                  3),
    ('CS01203',  'Thực hành Lập trình Web',        3),
    ('CS30101',  'Phân Tích Thiết Kế Hệ Thống',    3),
    ('CS012321', 'Mã Nguồn Mở',                    3),
    ('CS30201',  'Công Nghệ Phần Mềm',             3),
    ('CS30202',  'Trí Tuệ Nhân Tạo',               3),
    ('CS00001',  'Đồ Án Chuyên Ngành',             4),
    ('CS91232',  'Lập trình Window',               4),
    ('CS91238',  'Thực hành Lập trình Window',     4),
    ('CS40201',  'Thực Tập Tốt Nghiệp',            4),
    ('CS40202',  'Khoá Luận Tốt Nghiệp',           4)
  on conflict (code) do update set study_year = coalesce(subjects.study_year, excluded.study_year);

  -- DANH SÁCH 2: mã môn, học kỳ trong năm đó, giảng viên. Học kỳ để null = có dạy môn này nhưng chưa mở lớp
  create temp table seed_plan (code text, hk int, lecturer text) on commit drop;
  insert into seed_plan values
    ('CS50123',  1,    'Lê Thị Ngọc Dung'),
    ('CS10101',  1,    'Nguyễn Thị Cẩm Lai'),
    ('CS55124',  2,    'Lê Thị Ngọc Dung'),
    ('CS10201',  2,    'Trần Quang'),
    ('CS20101',  1,    'Nguyễn Trọng Nghĩa'),
    ('CS20102',  1,    'Lê Triệu Ngọc Đức'),
    ('CS20201',  2,    'Trần Văn Hùng'),
    ('CS20202',  2,    'Trần Quang'),
    ('CS82182',  1,    'Trịnh Thanh Duy'),
    ('CS01203',  1,    'Trịnh Thanh Duy'),
    ('CS30101',  1,    'Nguyễn Thị Ngân Hà'),
    ('CS012321', 2,    'Trần Văn Hùng'),
    ('CS30201',  2,    'Trần Quốc Trường'),
    ('CS30202',  null, 'Lê Triệu Ngọc Đức'),
    -- 5 dòng này là phân công thật đang có trong CSDL
    ('CS00001',  1,    'Trần Quốc Trường'),
    ('CS00001',  1,    'Nguyễn Thị Ngân Hà'),
    ('CS91232',  1,    'Hà Anh Vũ'),
    ('CS91232',  1,    'Nguyễn Thanh Tùng'),
    ('CS91238',  1,    'Nguyễn Thanh Tùng'),
    -- học kỳ 2 của năm 4 chưa tới nên chưa có lớp
    ('CS40201',  2,    'Trần Quốc Trường'),
    ('CS40202',  2,    'Trịnh Thanh Duy');

  -- Gõ sai mã môn hay tên giảng viên thì dừng, chưa ghi gì
  select string_agg(p.code || ' / ' || p.lecturer, ', ') into wrong
  from seed_plan p
  left join public.subjects s on s.code = p.code
  left join public.lecturers l on l.name = p.lecturer
  where s.id is null or l.id is null;
  if wrong is not null then
    raise exception 'Không thấy môn hoặc giảng viên trong CSDL: %', wrong;
  end if;

  -- Môn hiện ở trang giảng viên và ở bộ lọc
  insert into public.lecturer_subjects (lecturer_id, subject_id)
  select l.id, s.id
  from seed_plan p
  join public.subjects s on s.code = p.code
  join public.lecturers l on l.name = p.lecturer
  on conflict do nothing;

  -- Lớp của từng khoá đang có tài khoản, tính tới học kỳ hiện tại
  create temp table seed_class on commit drop as
  select k.entry_year, l.id as lecturer_id, s.id as subject_id,
         format('HK%s %s-%s', p.hk, t.y, t.y + 1) as semester
  from seed_plan p
  join public.subjects s on s.code = p.code
  join public.lecturers l on l.name = p.lecturer
  cross join (select distinct entry_year from public.profiles where entry_year is not null) k
  cross join lateral (select k.entry_year + s.study_year - 1 as y) t
  where p.hk is not null and (t.y, p.hk) <= (now_year, now_hk);

  -- Học kỳ cũ được tạo ở trạng thái đóng nên không mở lại phiếu của các năm trước
  insert into public.semesters (name)
  select distinct semester from seed_class
  on conflict (name) do nothing;

  insert into public.teaching_assignments (lecturer_id, subject_id, semester_id)
  select distinct c.lecturer_id, c.subject_id, se.id
  from seed_class c
  join public.semesters se on se.name = c.semester
  on conflict do nothing;

  insert into public.enrollments (student_id, assignment_id)
  select pr.id, a.id
  from seed_class c
  join public.profiles pr on pr.entry_year = c.entry_year
  join public.semesters se on se.name = c.semester
  join public.teaching_assignments a
    on a.lecturer_id = c.lecturer_id and a.subject_id = c.subject_id and a.semester_id = se.id
  on conflict do nothing;
end $$;

-- Xem lại kết quả: mỗi lớp có bao nhiêu sinh viên
select se.name as hoc_ky, s.study_year as nam, s.name as mon, l.name as giang_vien, count(e.student_id) as so_sinh_vien
from public.teaching_assignments a
join public.semesters se on se.id = a.semester_id
join public.subjects s on s.id = a.subject_id
join public.lecturers l on l.id = a.lecturer_id
left join public.enrollments e on e.assignment_id = a.id
group by se.name, s.study_year, s.name, l.name
order by s.study_year, se.name, s.name, l.name;
