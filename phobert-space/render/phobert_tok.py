# phobert-space/render/phobert_tok.py — bản rút gọn của PhobertTokenizer (transformers), chỉ dùng thư viện chuẩn.
# Lý do: chỉ riêng `import transformers` đã tốn ~200MB RAM, Render free chỉ có 512MB.
# Thuật toán chép đúng theo transformers/models/phobert/tokenization_phobert.py (BPE + đuôi "@@"),
# đã đối chiếu id đầu ra với tokenizer gốc (xem check_tok.py).
import os
import re


class PhobertTokenizer:
    BOS, PAD, EOS, UNK = 0, 1, 2, 3

    def __init__(self, model_dir: str):
        # Từ điển: 4 token đặc biệt đứng đầu, sau đó mỗi dòng vocab.txt "<token> <số lần>" → id tăng dần
        self.encoder = {"<s>": 0, "<pad>": 1, "</s>": 2, "<unk>": 3}
        with open(os.path.join(model_dir, "vocab.txt"), encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                self.encoder[line[: line.rfind(" ")]] = len(self.encoder)
        # Luật ghép BPE: dòng "a b <số lần>", thứ tự dòng = độ ưu tiên (bỏ dòng cuối như bản gốc)
        with open(os.path.join(model_dir, "bpe.codes"), encoding="utf-8") as f:
            merges = f.read().split("\n")[:-1]
        self.bpe_ranks = {tuple(m.split()[:-1]): i for i, m in enumerate(merges)}
        self.cache: dict[str, str] = {}

    def _bpe(self, token: str) -> str:
        if token in self.cache:
            return self.cache[token]
        word = tuple(token[:-1]) + (token[-1] + "</w>",)
        pairs = set(zip(word, word[1:]))
        if not pairs:
            return token
        while True:
            # Ghép cặp có thứ hạng ưu tiên cao nhất (rank nhỏ nhất)
            bigram = min(pairs, key=lambda p: self.bpe_ranks.get(p, float("inf")))
            if bigram not in self.bpe_ranks:
                break
            first, second = bigram
            new_word, i = [], 0
            while i < len(word):
                try:
                    j = word.index(first, i)
                except ValueError:
                    new_word.extend(word[i:])
                    break
                new_word.extend(word[i:j])
                i = j
                if word[i] == first and i < len(word) - 1 and word[i + 1] == second:
                    new_word.append(first + second)
                    i += 2
                else:
                    new_word.append(word[i])
                    i += 1
            word = tuple(new_word)
            if len(word) == 1:
                break
            pairs = set(zip(word, word[1:]))
        out = "@@ ".join(word)[:-4]  # bỏ "</w>" ở cuối
        self.cache[token] = out
        return out

    def encode(self, text: str, max_length: int = 256) -> list[int]:
        """Trả về [<s>] + id các mảnh + [</s>], cắt bớt để tổng không quá max_length."""
        pieces = []
        for token in re.findall(r"\S+\n?", text):
            pieces.extend(self._bpe(token).split(" "))
        ids = [self.encoder.get(p, self.UNK) for p in pieces][: max_length - 2]
        return [self.BOS] + ids + [self.EOS]
