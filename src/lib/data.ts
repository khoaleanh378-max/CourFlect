import { cache } from 'react';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import type { DirectoryEntry, Lecturer, LecturerStats, MyReview, Review, Subject, Tag, Trait } from '@/lib/types';

type LecturerRow = Omit<Lecturer, 'avg_rating'> & { avg_rating: number | string | null };

const toLecturer = (r: LecturerRow): Lecturer => ({
  ...r,
  avg_rating: r.avg_rating == null ? null : Number(r.avg_rating),
});

// API Supabase chỉ trả tối đa 1000 dòng mỗi lượt gọi → đọc tiếp tới khi đủ `count` (dữ liệu hiện tại: 1 lượt là hết).
async function readAll<T>(
  read: (from: number, to: number) => PromiseLike<{
    data: unknown[] | null;
    count: number | null;
    error: { message: string } | null;
  }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, count, error } = await read(rows.length, rows.length + 999);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as T[]));
    if (!data?.length || rows.length >= (count ?? 0)) return rows;
  }
}

type DirectoryRow = LecturerRow & { tag_names: string[]; search_text: string };

// Toàn bộ giảng viên cho trang tìm kiếm. Gửi xuống trình duyệt 1 lần rồi lọc tại chỗ (LecturerBrowser),
// nên bấm thẻ lọc không phải chờ mạng. Mỗi giảng viên chưa tới 0,5 KB, vài trăm người vẫn nhẹ.
export async function listDirectory(): Promise<DirectoryEntry[]> {
  const supabase = await createClient();
  const [rows, picks] = await Promise.all([
    readAll<DirectoryRow>((from, to) =>
      supabase
        .from('lecturer_directory')
        .select('id, name, gender, photo_url, department, avg_rating, review_count, subjects, tag_names, search_text', { count: 'exact' })
        .order('name')
        .order('id')
        .range(from, to),
    ),
    // Đặc điểm sinh viên đã chọn khi viết nhận xét. Cột tag_names chỉ có thẻ admin gán (bảng lecturer_tags),
    // đang trống, nên nếu chỉ lọc theo nó thì lúc nào cũng ra 0 giảng viên.
    readAll<{ lecturer_id: string; name: string }>((from, to) =>
      supabase
        .from('lecturer_traits')
        .select('lecturer_id, name', { count: 'exact' })
        .order('lecturer_id')
        .order('tag_id')
        .range(from, to),
    ),
  ]);

  const traitsOf = new Map<string, Set<string>>(rows.map((r) => [r.id, new Set(r.tag_names.map((n) => n.trim()))]));
  picks.forEach((p) => traitsOf.get(p.lecturer_id)?.add(p.name.trim()));

  return rows.map((r) => {
    const traits = [...(traitsOf.get(r.id) ?? [])];
    return {
      id: r.id,
      name: r.name,
      gender: r.gender,
      photo_url: r.photo_url,
      department: r.department,
      avg_rating: r.avg_rating == null ? null : Number(r.avg_rating),
      review_count: r.review_count,
      subjectCodes: r.subjects.map((s) => s.code),
      traits,
      search: [r.search_text, ...traits].join(' ').normalize('NFC').toLowerCase(),
    };
  });
}

export async function getTopRated(limit = 3) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lecturer_directory')
    .select('*')
    .not('avg_rating', 'is', null)
    .order('avg_rating', { ascending: false })
    .order('review_count', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data as LecturerRow[]).map(toLecturer);
}

export const getLecturer = cache(async (id: string): Promise<Lecturer | null> => {
  if (!z.string().uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lecturer_directory')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toLecturer(data as LecturerRow) : null;
});

// Danh sách môn cho bộ lọc "Subjects" ở trang Reflect.
export async function getSubjects(): Promise<Subject[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('subjects').select('id, code, name').order('code');
  if (error) throw new Error(error.message);
  return data.map((s) => ({ ...s, name: s.name.trim() })); // vài tên trong DB bị dính dấu xuống dòng ở cuối
}

export async function getTags(): Promise<Tag[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('tags').select('id, name').order('name');
  if (error) throw new Error(error.message);
  return data.map((x) => ({ ...x, name: x.name.trim() }));
}

// Reads the anonymous view: reviewers' user ids are never selectable.
export async function getReviews(lecturerId: string, signedIn = false): Promise<Review[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('public_reviews')
    .select('id, rating, difficulty, would_take_again, comment, created_at, subject_code, tag_names, score')
    .eq('lecturer_id', lecturerId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);

  // The signed-in user's own votes (row-level security only returns their rows).
  const myVotes = new Map<string, number>();
  if (signedIn && data.length > 0) {
    const { data: votes } = await supabase
      .from('review_votes')
      .select('review_id, value')
      .in('review_id', data.map((r) => r.id));
    votes?.forEach((v) => myVotes.set(v.review_id, v.value));
  }

  return data.map((r) => ({ ...r, my_vote: myVotes.get(r.id) ?? 0 })) as Review[];
}

export async function getLecturerStats(id: string): Promise<LecturerStats | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lecturer_ratings')
    .select('*')
    .eq('lecturer_id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    avg_rating: Number(data.avg_rating),
    review_count: data.review_count,
    avg_difficulty: data.avg_difficulty == null ? null : Number(data.avg_difficulty),
    would_take_again_pct: data.would_take_again_pct,
    distribution: [data.r5, data.r4, data.r3, data.r2, data.r1],
  };
}

// Traits reviewers picked most often for this lecturer.
export async function getTraits(id: string, limit = 8): Promise<Trait[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lecturer_traits')
    .select('name, uses')
    .eq('lecturer_id', id)
    .order('uses', { ascending: false })
    .order('name')
    .limit(limit);
  if (error) throw new Error(error.message);
  return data;
}

// Lecturers sharing at least one tag, best rated first. Non-critical, so failures return [].
export async function getSimilar(lecturer: Lecturer, limit = 3): Promise<Lecturer[]> {
  const supabase = await createClient();
  let query = supabase
    .from('lecturer_directory')
    .select('*')
    .neq('id', lecturer.id)
    .not('avg_rating', 'is', null)
    .order('avg_rating', { ascending: false })
    .limit(limit);
  const names = lecturer.tags.map((t) => t.name);
  if (names.length > 0) query = query.overlaps('tag_names', names);
  const { data, error } = await query;
  if (error) return [];
  return (data as LecturerRow[]).map(toLecturer);
}

// The signed-in user's own review of this lecturer (null if none yet).
export async function getMyReview(lecturerId: string): Promise<MyReview | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('reviews')
    .select('id, rating, difficulty, would_take_again, subject_id, comment, review_tags(tag_id)')
    .eq('lecturer_id', lecturerId)
    .maybeSingle();
  if (error || !data) return null;
  const { review_tags, ...rest } = data as typeof data & { review_tags: { tag_id: string }[] };
  return { ...rest, tag_ids: (review_tags ?? []).map((t) => t.tag_id) } as MyReview;
}
