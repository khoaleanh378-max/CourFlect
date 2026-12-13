# phobert-space/render/export_onnx.py — CHẠY 1 LẦN TRÊN LAPTOP để tạo model nhỏ cho Render.
# PhoBERT gốc (fp32, ~540MB) + PyTorch không vừa 512MB RAM của Render free
# → xuất sang ONNX rồi nén int8 (~4 lần nhỏ hơn), server trên Render chỉ cần onnxruntime, không cần torch.
# Chạy:  python export_onnx.py   (cần: pip install torch transformers onnx onnxruntime)
import os
import shutil
import sys

import numpy as np
import onnxruntime as ort
import torch
from onnxruntime.quantization import QuantType, quantize_dynamic
from transformers import AutoModelForSequenceClassification, AutoTokenizer

SRC = os.environ.get("MODEL_PATH", r"D:\CourFlect-nhom\courflect-phobert\courflect-phobert")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "model")  # thư mục kết quả
os.makedirs(OUT, exist_ok=True)

tok = AutoTokenizer.from_pretrained(SRC)
model = AutoModelForSequenceClassification.from_pretrained(SRC)
model.eval()

# 1) Xuất ONNX fp32 (trục batch và độ dài câu để động)
sample = tok("giảng viên dạy dễ hiểu", return_tensors="pt")
fp32_path = os.path.join(OUT, "model_fp32.onnx")
torch.onnx.export(
    model,
    (sample["input_ids"], sample["attention_mask"]),
    fp32_path,
    input_names=["input_ids", "attention_mask"],
    output_names=["logits"],
    dynamic_axes={"input_ids": {0: "b", 1: "s"}, "attention_mask": {0: "b", 1: "s"}, "logits": {0: "b"}},
    opset_version=17,
    dynamo=False,  # dùng exporter cũ (ổn định với dynamic_axes)
)

# 2) Nén int8 (dynamic quantization: chỉ nén trọng số, không cần dữ liệu hiệu chỉnh)
int8_path = os.path.join(OUT, "model.onnx")
quantize_dynamic(fp32_path, int8_path, weight_type=QuantType.QInt8)
os.remove(fp32_path)
for f in os.listdir(OUT):  # dọn file phụ (external data) của bản fp32 nếu có
    if f.endswith(".data"):
        os.remove(os.path.join(OUT, f))

# 3) Chép tokenizer + config (server cần id2label, vocab.txt, bpe.codes)
tok.save_pretrained(OUT)
model.config.save_pretrained(OUT)

# 4) So sánh nhãn giữa model gốc và bản int8 trên vài câu mẫu
sents = [
    "Thầy dạy rất dễ hiểu, nhiệt tình",
    "Cô giảng nhanh quá, em không theo kịp",
    "Bình thường, không có gì đặc biệt",
    "Môn học hay nhưng bài tập hơi nhiều",
    "Giảng viên hay đến muộn và không trả lời câu hỏi",
    "Tài liệu đầy đủ, chấm điểm công bằng",
]
sess = ort.InferenceSession(int8_path, providers=["CPUExecutionProvider"])
same = 0
for s in sents:
    enc = tok(s, return_tensors="pt", truncation=True, max_length=256)
    with torch.no_grad():
        p_ref = torch.softmax(model(**enc).logits, -1)[0].numpy()
    logits = sess.run(["logits"], {"input_ids": enc["input_ids"].numpy(), "attention_mask": enc["attention_mask"].numpy()})[0][0]
    p_q = np.exp(logits - logits.max()); p_q /= p_q.sum()
    ok = p_ref.argmax() == p_q.argmax()
    same += ok
    print(f"{'OK ' if ok else 'KHÁC'} gốc={p_ref.argmax()}({p_ref.max():.2f}) int8={p_q.argmax()}({p_q.max():.2f})  {s}")

size = os.path.getsize(int8_path) / 1e6
print(f"\nmodel.onnx: {size:.0f} MB — trùng nhãn {same}/{len(sents)} câu")
sys.exit(0 if same == len(sents) else 1)
