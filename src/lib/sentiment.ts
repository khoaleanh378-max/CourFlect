// src/lib/sentiment.ts
// Gọi PhoBERT (FastAPI trên HuggingFace Space) để phân tích cảm xúc góp ý, rồi ghi vào bảng evaluations.
// Luồng: phiếu đã lưu với status = 'pending' → gọi AI → 'analyzed' (có nhãn) hoặc 'failed' (tăng retry_count).
// Việc gửi phiếu KHÔNG phụ thuộc hàm này: nó chạy sau khi đã trả trang cho sinh viên (next/server after()).
import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

export type Sentiment = 'negative' | 'neutral' | 'positive';

const MAX_RETRY = 5; // quá số lần này thì thôi, admin xem tay
const TIMEOUT_MS = Number(process.env.PHOBERT_TIMEOUT_MS ?? 60_000); // Space free ngủ → lần đầu có thể mất ~30–60s
const ATTEMPTS = 3;

// Đổi nhãn model trả về thành 1 trong 3 giá trị mà CHECK của bảng evaluations chấp nhận.
// Hỗ trợ "positive"/"POS"/"tích cực" và dạng "LABEL_0..2" (thứ tự lấy từ PHOBERT_LABELS).
function normalizeLabel(raw: unknown): Sentiment | null {
  const s = String(raw ?? '').trim().toLowerCase();
  const m = /^label_(\d+)$/.exec(s);
  if (m) {
    const order = (process.env.PHOBERT_LABELS ?? 'negative,neutral,positive').split(',').map((x) => x.trim());
    return normalizeLabel(order[Number(m[1])]);
  }
  if (['positive', 'pos', 'tích cực', 'tich_cuc'].includes(s)) return 'positive';
  if (['negative', 'neg', 'tiêu cực', 'tieu_cuc'].includes(s)) return 'negative';
  if (['neutral', 'neu', 'trung tính', 'trung_tinh'].includes(s)) return 'neutral';
  return null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Prediction = { label?: unknown; score?: unknown };

function authHeaders(): Record<string, string> {
  // Chỉ cần khi Space để private: HF access token (server-only)
  const token = process.env.PHOBERT_API_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// FastAPI: 1 request, trả JSON thẳng.
async function callFastApi(url: string, text: string, signal: AbortSignal): Promise<Prediction> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ text }),
    signal,
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`PhoBERT HTTP ${res.status}`);
  return (await res.json()) as Prediction;
}

// Gradio REST API (2 bước, theo tài liệu "Querying Gradio Apps with Curl"):
//   1) POST <space>/call/predict  {"data": [text]}  → {"event_id": "..."}
//   2) GET  <space>/call/predict/<event_id>  → luồng dòng "event: complete" + "data: [kết quả]"
// Bản Gradio mới đặt API dưới /gradio_api/... nên thử đường dẫn đó trước, 404 thì lùi về /call/...
async function callGradio(base: string, text: string, signal: AbortSignal): Promise<Prediction> {
  const root = base.replace(/\/+$/, '');
  for (const prefix of ['/gradio_api/call/predict', '/call/predict']) {
    const post = await fetch(root + prefix, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ data: [text] }),
      signal,
      cache: 'no-store',
    });
    if (post.status === 404) continue;
    if (!post.ok) throw new Error(`PhoBERT HTTP ${post.status}`);
    const { event_id } = (await post.json()) as { event_id?: string };
    if (!event_id) throw new Error('Gradio: missing event_id');

    const get = await fetch(`${root}${prefix}/${event_id}`, { headers: authHeaders(), signal, cache: 'no-store' });
    if (!get.ok) throw new Error(`PhoBERT HTTP ${get.status}`);
    const stream = await get.text(); // luồng tự đóng sau event complete/error

    // Lấy dòng data ngay sau "event: complete"
    const lines = stream.split(/\r?\n/);
    const i = lines.findIndex((l) => l.trim() === 'event: complete');
    if (i < 0) throw new Error(`Gradio error: ${stream.slice(0, 200)}`);
    const dataLine = lines.slice(i + 1).find((l) => l.startsWith('data:'));
    const data = JSON.parse(dataLine?.slice(5).trim() ?? 'null') as unknown[];
    return (data?.[0] ?? {}) as Prediction; // output gr.JSON → {"label", "score"}
  }
  throw new Error('Gradio endpoint /predict not found. Check PHOBERT_API_URL.');
}

// Gọi API 1 câu. Có timeout + thử lại (backoff 2s, 4s) vì Space có thể đang ngủ.
// Kết quả mong đợi từ model: {"label": "positive", "score": 0.93} (xem phobert-space/app.py)
export async function analyzeText(text: string): Promise<{ label: Sentiment; score: number }> {
  const url = process.env.PHOBERT_API_URL;
  if (!url) throw new Error('Missing PHOBERT_API_URL');
  // 'gradio' (mặc định): Space Gradio miễn phí. 'fastapi': server FastAPI riêng (POST {text} → {label, score}).
  const mode = process.env.PHOBERT_API_MODE === 'fastapi' ? 'fastapi' : 'gradio';

  let lastError: unknown;
  for (let i = 0; i < ATTEMPTS; i++) {
    try {
      const signal = AbortSignal.timeout(TIMEOUT_MS);
      const body = mode === 'gradio' ? await callGradio(url, text, signal) : await callFastApi(url, text, signal);
      const label = normalizeLabel(body.label);
      if (!label) throw new Error(`Unknown label from PhoBERT: ${String(body.label)}`);
      const score = Math.min(1, Math.max(0, Number(body.score) || 0));
      return { label, score };
    } catch (e) {
      lastError = e;
      if (i < ATTEMPTS - 1) await sleep(2000 * 2 ** i);
    }
  }
  throw lastError;
}

// Phân tích 1 phiếu theo id. Không bao giờ ném lỗi ra ngoài: lỗi → status 'failed' để thử lại sau.
export async function analyzeEvaluation(id: string): Promise<boolean> {
  const db = createAdminClient();
  const { data: row, error } = await db
    .from('evaluations')
    .select('id, comment, retry_count')
    .eq('id', id)
    .maybeSingle();
  if (error || !row) {
    console.error('[sentiment] cannot read evaluation', error?.message);
    return false;
  }

  // Không có góp ý thì không có gì để phân tích
  if (!row.comment || !row.comment.trim()) {
    await db.from('evaluations').update({ status: 'analyzed', sentiment: null, sentiment_score: null }).eq('id', id);
    return true;
  }

  try {
    const { label, score } = await analyzeText(row.comment);
    await db
      .from('evaluations')
      .update({ status: 'analyzed', sentiment: label, sentiment_score: score })
      .eq('id', id);
    return true;
  } catch (e) {
    console.error('[sentiment] PhoBERT failed', e instanceof Error ? e.message : e);
    await db
      .from('evaluations')
      .update({ status: 'failed', retry_count: (row.retry_count ?? 0) + 1 })
      .eq('id', id);
    return false;
  }
}

// Chạy lại cho các phiếu còn 'pending' hoặc 'failed' (nút ở trang admin). Làm tuần tự để không dồn tải lên Space free.
export async function analyzePending(limit = 20): Promise<{ ok: number; failed: number }> {
  // Thiếu cấu hình thì dừng luôn, không đánh dấu oan các phiếu là 'failed'
  if (!process.env.PHOBERT_API_URL) throw new Error('Missing PHOBERT_API_URL in .env.local');
  const db = createAdminClient();
  const { data } = await db
    .from('evaluations')
    .select('id')
    .in('status', ['pending', 'failed'])
    .lt('retry_count', MAX_RETRY)
    .limit(limit);

  let ok = 0;
  let failed = 0;
  for (const { id } of data ?? []) {
    if (await analyzeEvaluation(id)) ok++;
    else failed++;
  }
  return { ok, failed };
}
