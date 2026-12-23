import type { Lecturer, Subject } from '@/lib/types';
import type { Dict } from '@/i18n/dictionaries';
import { fmt } from '@/i18n/dictionaries';
import LecturerPhoto from './LecturerPhoto';

// Khối đầu trang 6–7: ảnh giảng viên, tên, khoa ("Major"), môn đang đánh giá ("On This subject").
// Dùng được ở cả server và client component (không có hook).
export function ReflectHero({
  lecturer,
  subject,
  t,
  compact = false,
  hideSubject = false,
}: {
  lecturer: Pick<Lecturer, 'name' | 'department' | 'gender' | 'photo_url'>;
  subject: Subject | null;
  t: Dict;
  compact?: boolean;
  hideSubject?: boolean; // phiếu đánh giá: không hiện dòng môn học
}) {
  return (
    <div className={`flow-hero${compact ? ' compact' : ''}`}>
      <div className="flow-photo">
        <LecturerPhoto lecturer={lecturer} alt={fmt(t.lecturer.photoAlt, { name: lecturer.name })} />
      </div>
      <div className="flow-who">
        <div className="flow-name-row">
          <h1>{lecturer.name}</h1>
          {lecturer.department && <p className="flow-major">{lecturer.department}</p>}
        </div>
        {!hideSubject && (
          <p className="flow-subject">
            {subject ? fmt(t.flow.onSubject, { subject: subject.name }) : t.flow.noSubject}
          </p>
        )}
      </div>
    </div>
  );
}
