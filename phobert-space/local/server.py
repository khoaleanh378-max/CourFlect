# phobert-space/local/server.py — chạy PhoBERT NGAY TRÊN MÁY (miễn phí, không cần HuggingFace Space).
# Web gọi: POST http://127.0.0.1:8000/predict  {"text": "..."}  →  {"label": "positive", "score": 0.93}
# Chạy:  python -m uvicorn server:app --port 8000   (đứng trong thư mục phobert-space/local)
import os
import sys

import torch
from fastapi import FastAPI
from pydantic import BaseModel, Field
from transformers import AutoModelForSequenceClassification, AutoTokenizer

# Đường dẫn THƯ MỤC model đã fine-tune (có config.json, model.safetensors, tokenizer...)
# hoặc tên repo trên HuggingFace Hub. Đổi bằng biến môi trường MODEL_PATH.
MODEL_PATH = os.environ.get("MODEL_PATH", r"D:\CourFlect-nhom\courflect-phobert\courflect-phobert")
MAX_LEN = 256  # PhoBERT nhận tối đa 256 token

tokenizer = AutoTokenizer.from_pretrained(MODEL_PATH)
model = AutoModelForSequenceClassification.from_pretrained(MODEL_PATH)
model.eval()  # chạy CPU là đủ: PhoBERT-base mất khoảng < 0.5 giây mỗi câu

# Dùng chung bộ tách từ với bản Render để hai nơi chấm giống nhau
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "render"))
from segment import Segmenter  # noqa: E402

segment = Segmenter(MODEL_PATH)  # "nhiệt tình" → "nhiệt_tình"

app = FastAPI(title="PhoBERT sentiment (local)")


class Req(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


@app.get("/")
def health():
    return {"status": "ok", "model": MODEL_PATH}


@app.post("/predict")
def predict(req: Req):
    inputs = tokenizer(segment(req.text), return_tensors="pt", truncation=True, max_length=MAX_LEN)
    with torch.no_grad():
        probs = torch.softmax(model(**inputs).logits, dim=-1)[0]
    idx = int(probs.argmax())
    label = model.config.id2label.get(idx, f"LABEL_{idx}")  # vd {0: negative, 1: neutral, 2: positive}
    return {"label": label, "score": round(float(probs[idx]), 4)}
