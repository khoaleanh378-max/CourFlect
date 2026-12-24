// src/app/reflect/page.tsx
import type { Metadata } from 'next';
import Header from '@/components/Header';
import BackLink from '@/components/BackLink';
import LecturerBrowser from '@/components/LecturerBrowser';
import { getSubjects, getTags, listDirectory } from '@/lib/data';
import { getDict } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.reflect.title };
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// Trang tìm giảng viên. Server chỉ nạp dữ liệu (4 truy vấn chạy song song); gõ, lọc, phân trang nằm ở LecturerBrowser.
export default async function Reflect({ searchParams }: Props) {
  const [sp, { t }, lecturers, subjects, tags] = await Promise.all([
    searchParams,
    getDict(),
    listDirectory(),
    getSubjects(),
    getTags(),
  ]);

  return (
    <div className="page">
      <Header />
      <main className="reflect">
        <BackLink href="/" label={t.nav.back} />
        {/* key: mở /reflect với tham số khác (vd. bấm thẻ ở trang giảng viên) thì nạp lại bộ lọc từ URL */}
        <LecturerBrowser
          key={JSON.stringify(sp)}
          lecturers={lecturers}
          // Menu hiện TÊN môn theo ABC tiếng Việt; URL vẫn dùng mã môn cho ngắn và ổn định
          subjects={[...subjects].sort((a, b) => a.name.localeCompare(b.name, 'vi'))}
          tags={tags}
        />
      </main>
    </div>
  );
}
