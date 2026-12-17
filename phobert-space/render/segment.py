# phobert-space/render/segment.py — tách từ tiếng Việt trước khi đưa vào PhoBERT, chỉ dùng thư viện chuẩn.
# PhoBERT được huấn luyện trên văn bản ĐÃ tách từ ("nhiệt_tình"); đưa "nhiệt tình" vào thì model đọc
# thành 2 từ rời và hay chấm nhầm thành trung tính.
# Cách làm: ghép cụm dài nhất có trong vocab.txt của chính PhoBERT (longest matching). Không chính xác bằng
# VnCoreNLP/underthesea ở câu nhập nhằng, nhưng không tốn thêm RAM (Render free chỉ có 512MB).
import os
import re
import unicodedata

MAX_SYLLABLES = 4
# Một "âm tiết" là chuỗi chữ/số; mọi dấu câu đứng riêng thành 1 mảnh
PIECES = re.compile(r"[^\W_]+(?:_[^\W_]+)*|[^\w\s]+|_+", re.UNICODE)


class Segmenter:
    def __init__(self, model_dir: str):
        self.compounds = set()
        with open(os.path.join(model_dir, "vocab.txt"), encoding="utf-8") as f:
            for line in f:
                word = line.strip().rsplit(" ", 1)[0]
                if "_" in word and not word.endswith("@@"):
                    self.compounds.add(word)

    def __call__(self, text: str) -> str:
        tokens = PIECES.findall(unicodedata.normalize("NFC", text))
        out, i = [], 0
        while i < len(tokens):
            for n in range(min(MAX_SYLLABLES, len(tokens) - i), 1, -1):
                word = "_".join(tokens[i : i + n])
                if word in self.compounds or word.lower() in self.compounds:
                    out.append(word)
                    i += n
                    break
            else:
                out.append(tokens[i])
                i += 1
        return " ".join(out)
