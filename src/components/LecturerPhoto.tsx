import type { Lecturer } from '@/lib/types';

// Real photo if there is one, otherwise a stock avatar chosen by gender (per the design).
export default function LecturerPhoto({
  lecturer,
  alt,
  className = '',
}: {
  lecturer: Pick<Lecturer, 'gender' | 'photo_url'>;
  alt: string;
  className?: string;
}) {
  const stock = lecturer.gender === 'male' || lecturer.gender === 'female' ? lecturer.gender : 'neutral';
  return (
    <img className={className} src={lecturer.photo_url || `/avatars/${stock}.svg`} alt={alt} />
  );
}
