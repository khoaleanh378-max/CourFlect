// src/lib/sentiment-lexicon.ts
// Từ điển bổ trợ cho PhoBERT: model ít gặp từ chửi/tiếng lóng lúc huấn luyện nên hay chấm nhầm thành trung tính
// (vd "thầy óc chó" → trung tính 0.92). Muốn thêm từ mới: thêm 1 dòng vào STRONG hoặc MILD.

// Từ xúc phạm rõ ràng: có là tiêu cực, kể cả khi model chấm khác.
const STRONG = ['óc chó', 'occho', 'oc cho', 'óc lợn', 'khốn nạn', 'mất dạy', 'vô học', 'ngu dốt', 'ngu như', 'đồ ngu', 'súc vật', 'như lồn', 'như cứt', 'như cặc', 'như cc'];

// Từ thường tiêu cực nhưng còn tuỳ ngữ cảnh ("em hơi ngu mà thầy vẫn kiên nhẫn"):
// chỉ dùng khi model chấm trung tính hoặc chấm tích cực mà không chắc.
const MILD = ['ngu', 'rác', 'tệ', 'tồi', 'dở', 'lười', 'chán', 'vô trách nhiệm', 'đmm', 'dmm', 'đm', 'dm', 'đcm', 'vcl'];
const UNSURE = 0.6;

// \b của JavaScript không hiểu chữ có dấu, nên tự chặn 2 đầu bằng \p{L} (mọi chữ cái Unicode).
// (?<!...) đầu tiên bỏ qua câu phủ định: "không ngu", "không hề tệ", "chẳng phải óc chó".
const NEGATED = '(?<!(?<!\\p{L})(?:không|ko|k|hông|chẳng|chả|chưa)\\s+(?:(?:hề|phải|có|bị|quá)\\s+)?)';
const build = (words: string[], before = '') =>
  new RegExp(`${NEGATED}${before}(?<![\\p{L}\\p{N}])(?:${words.join('|')})(?![\\p{L}\\p{N}])`, 'u');

const STRONG_RE = build(STRONG, '(?<!(?:quả|hạt|trái|cây|sữa|dầu)\\s+)'); // "hạt óc chó" là món ăn, không phải chửi
const MILD_RE = build(MILD);

// true = câu này phải là tiêu cực dù PhoBERT chấm khác.
export function isClearlyNegative(text: string, label: string, score: number): boolean {
  const s = text
    .normalize('NFC') // gộp dấu: "ó" gõ kiểu tổ hợp và dựng sẵn thành một
    .toLowerCase()
    .replace(/(\p{L})\1{2,}/gu, '$1') // "nguuuu" → "ngu"
    .replace(/[\s_]+/g, ' ');
  if (STRONG_RE.test(s)) return true;
  return (label === 'neutral' || score < UNSURE) && MILD_RE.test(s);
}
