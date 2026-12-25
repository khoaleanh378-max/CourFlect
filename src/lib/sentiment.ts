// src/lib/sentiment.ts
// Gọi PhoBERT để phân tích cảm xúc bình luận trong bảng reviews (cột sentiment, sentiment_score).
// Luồng: review đã lưu → gọi AI → ghi nhãn. Lỗi thì sentiment để trống để thử lại sau.
// Việc gửi review KHÔNG phụ thuộc hàm này: nó chạy sau khi đã trả trang cho sinh viên (next/server after()).
import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { isClearlyNegative } from '@/lib/sentiment-lexicon';

export type Sentiment = 'negative' | 'neutral' | 'positive';

const TIMEOUT_MS = Number(process.env.PHOBERT_TIMEOUT_MS ?? 60_000); // Space free ngủ → lần đầu có thể mất ~30–60s
const ATTEMPTS = 3;

// Đổi nhãn model trả về thành 1 trong 3 giá trị mà CHECK của bảng reviews chấp nhận.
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

// Mặc định là server FastAPI (POST {text} → {label, score}), như bản trên Render.
// Chỉ dùng kiểu Gradio khi đặt rõ PHOBERT_API_MODE=gradio.
const isGradio = () => process.env.PHOBERT_API_MODE?.trim().toLowerCase() === 'gradio';

// Địa chỉ web đang gọi, để trang admin chỉ ra khi lỗi.
// Chỉ lấy tên miền + đường dẫn, vì phần ?... có thể chứa token.
export function phobertAddress(): string {
  try {
    const { origin, pathname } = new URL(process.env.PHOBERT_API_URL ?? '');
    return isGradio() ? `${origin}${pathname.replace(/\/+$/, '')}/gradio_api/call/predict` : origin + pathname;
  } catch {
    return 'PHOBERT_API_URL';
  }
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
  throw new Error('PhoBERT HTTP 404: no Gradio endpoint here. Check PHOBERT_API_URL and PHOBERT_API_MODE.');
}

// Gọi API 1 câu. Có timeout + thử lại (backoff 2s, 4s) vì Space có thể đang ngủ.
// Kết quả mong đợi từ model: {"label": "positive", "score": 0.93} (xem phobert-space/app.py)
export async function analyzeText(text: string): Promise<{ label: Sentiment; score: number | null }> {
  const url = process.env.PHOBERT_API_URL;
  if (!url) throw new Error('Missing PHOBERT_API_URL');

  let lastError: unknown;
  for (let i = 0; i < ATTEMPTS; i++) {
    try {
      const signal = AbortSignal.timeout(TIMEOUT_MS);
      const body = isGradio() ? await callGradio(url, text, signal) : await callFastApi(url, text, signal);
      const label = normalizeLabel(body.label);
      if (!label) throw new Error(`Unknown label from PhoBERT: ${String(body.label)}`);
      const score = Math.min(1, Math.max(0, Number(body.score) || 0));
      // Có từ chửi mà model bỏ sót → tiêu cực. score = null để biết nhãn này do từ điển, không phải do PhoBERT.
      if (label !== 'negative' && isClearlyNegative(text, label, score)) return { label: 'negative', score: null };
      return { label, score };
    } catch (e) {
      lastError = e;
      if (i < ATTEMPTS - 1) await sleep(2000 * 2 ** i);
    }
  }
  throw lastError;
}

// Rút lỗi thành mã ngắn để trang admin nói rõ vì sao: số HTTP ("503"), "timeout", "network" hoặc "other"
function failureCode(e: unknown): string {
  if (!(e instanceof Error)) return 'other';
  const http = /^PhoBERT HTTP (\d{3})\b/.exec(e.message);
  if (http) return http[1];
  if (e.name === 'TimeoutError') return 'timeout'; // AbortSignal.timeout hết giờ
  return e.message === 'fetch failed' ? 'network' : 'other'; // fetch failed: sai tên miền hoặc không có server nào ở đó
}

// Phân tích 1 review theo id, trả về null nếu xong hoặc mã lỗi. Không ném lỗi ra ngoài:
// lỗi → sentiment để trống, admin bấm "Phân tích các review đang chờ" sau.
export async function analyzeReview(id: string): Promise<string | null> {
  try {
    const db = createAdminClient();
    // Xoá nhãn cũ trước: sinh viên có thể vừa sửa bình luận, nhãn cũ không còn đúng nữa
    const { data: row, error } = await db
      .from('reviews')
      .update({ sentiment: null, sentiment_score: null })
      .eq('id', id)
      .select('comment')
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row?.comment?.trim()) return null; // review chỉ chấm sao, không có gì để phân tích

    const { label, score } = await analyzeText(row.comment);
    // Chỉ ghi nếu bình luận vẫn y nguyên: bị sửa trong lúc chờ AI thì lần gọi sau sẽ lo
    const { error: saveError } = await db
      .from('reviews')
      .update({ sentiment: label, sentiment_score: score })
      .eq('id', id)
      .eq('comment', row.comment);
    if (saveError) throw new Error(saveError.message);
    return null;
  } catch (e) {
    console.error('[sentiment] PhoBERT failed', e instanceof Error ? e.message : e);
    return failureCode(e);
  }
}

// Chạy cho các review có bình luận nhưng chưa có nhãn (nút ở trang admin). Tuần tự để không dồn tải lên server free.
// code = lý do dừng giữa chừng (null nếu làm hết).
export async function analyzePending(limit = 20): Promise<{ ok: number; code: string | null }> {
  if (!process.env.PHOBERT_API_URL) throw new Error('Missing PHOBERT_API_URL');
  const { data, error } = await createAdminClient()
    .from('reviews')
    .select('id')
    .not('comment', 'is', null)
    .is('sentiment', null)
    .limit(limit);
  if (error) throw new Error(error.message);

  let ok = 0;
  for (const { id } of data ?? []) {
    const code = await analyzeReview(id);
    if (code) return { ok, code }; // PhoBERT đang không gọi được: dừng luôn, khỏi bắt admin chờ hết danh sách
    ok++;
  }
  return { ok, code: null };
}

// Số review đã có nhãn / còn chờ, cho trang admin (chỉ đếm, không đọc nội dung hay người viết).
export async function countReviewSentiment(): Promise<{ analyzed: number; pending: number }> {
  const db = createAdminClient();
  const [done, waiting] = await Promise.all([
    db.from('reviews').select('id', { count: 'exact', head: true }).not('sentiment', 'is', null),
    db.from('reviews').select('id', { count: 'exact', head: true }).not('comment', 'is', null).is('sentiment', null),
  ]);
  return { analyzed: done.count ?? 0, pending: waiting.count ?? 0 };
}
