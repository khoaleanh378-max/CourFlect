// src/components/SentimentCharts.tsx
'use client';

import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useT } from '@/i18n/client';
import { fmt } from '@/i18n/dictionaries';

export type SentimentRow = { id: string; name: string; positive: number; neutral: number; negative: number; labeled: number };
type Mood = 'positive' | 'negative';

const TOP = 5;
const ROW_H = 44; // chiều cao mỗi dòng (px)

// Xếp theo SỐ bình luận; bằng nhau thì giảng viên có TỈ LỆ cao hơn đứng trước, rồi tới tên.
function topBy(rows: SentimentRow[], mood: Mood) {
  return rows
    .filter((r) => r[mood] > 0)
    .sort((a, b) => b[mood] - a[mood] || b[mood] / b.labeled - a[mood] / a.labeled || a.name.localeCompare(b.name, 'vi'))
    .slice(0, TOP);
}

// 2 biểu đồ cột ngang (Recharts): giảng viên nhiều bình luận tích cực / tiêu cực nhất.
// Cả 2 dùng chung 1 thang đo (max) để độ dài cột so sánh được với nhau.
export default function SentimentCharts({ rows }: { rows: SentimentRow[] }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.positive, r.negative]));
  return (
    <div className="dash-charts">
      <TopChart mood="positive" data={topBy(rows, 'positive')} max={max} />
      <TopChart mood="negative" data={topBy(rows, 'negative')} max={max} />
    </div>
  );
}

// Tên giảng viên luôn nằm trên 1 dòng; quá dài thì cắt bớt (tên đủ có trong ô khi rê chuột)
function NameTick({ x, y, payload }: { x: number | string; y: number | string; payload: { value: string } }) {
  const name = payload.value.length > 22 ? `${payload.value.slice(0, 21)}…` : payload.value;
  return <text x={x} y={y} dy="0.35em" textAnchor="end" fontSize={14} fill="var(--ink)">{name}</text>;
}

function TopChart({ mood, data, max }: { mood: Mood; data: SentimentRow[]; max: number }) {
  const { t } = useT();
  const title = mood === 'positive' ? t.dash.topPositive : t.dash.topNegative;
  return (
    <figure className="dash-card">
      <figcaption>{title}</figcaption>
      {data.length === 0 ? (
        <p className="empty">{t.dash.none}</p>
      ) : (
        <ResponsiveContainer width="100%" height={data.length * ROW_H + 8}>
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 36, bottom: 4, left: 0 }} accessibilityLayer title={title}>
            <XAxis type="number" domain={[0, max]} hide />
            <YAxis
              type="category"
              dataKey="name"
              width={160}
              axisLine={{ stroke: 'var(--line-soft)' }}
              tickLine={false}
              tick={NameTick}
            />
            <Tooltip
              cursor={{ fill: 'var(--dash-hover)', stroke: 'none' }}
              content={({ active, payload }) => {
                const r = payload?.[0]?.payload as SentimentRow | undefined;
                return active && r ? (
                  <div className="dash-tip">
                    <strong>{r.name}</strong>
                    <span>{fmt(t.dash.tip, { n: r[mood], total: r.labeled, pct: Math.round((r[mood] / r.labeled) * 100) })}</span>
                  </div>
                ) : null;
              }}
            />
            <Bar dataKey={mood} fill={`var(--dash-${mood})`} barSize={20} radius={[0, 4, 4, 0]} isAnimationActive={false}>
              <LabelList dataKey={mood} position="right" fill="var(--ink)" fontSize={15} fontWeight={700} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </figure>
  );
}
