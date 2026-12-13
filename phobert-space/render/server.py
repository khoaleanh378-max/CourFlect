# phobert-space/render/server.py — PhoBERT bản ONNX int8 chạy trên Render free (512MB RAM, 0.1 CPU).
# API giữ y hệt bản local: POST /predict {"text": "..."} → {"label": "LABEL_2", "score": 0.93}
# Web (src/lib/sentiment.ts) đặt PHOBERT_API_MODE=fastapi và PHOBERT_API_URL=https://<tên>.onrender.com/predict
# Chạy thử trên máy:  python -m uvicorn server:app --port 8001   (đứng trong thư mục phobert-space/render)
import json
import os

import numpy as np
import onnxruntime as ort
from fastapi import FastAPI
from pydantic import BaseModel, Field

from phobert_tok import PhobertTokenizer  # tokenizer tự viết, không cần transformers/torch (tiết kiệm ~200MB RAM)

MODEL_DIR = os.environ.get("MODEL_DIR", os.path.join(os.path.dirname(os.path.abspath(__file__)), "model"))
MAX_LEN = 256  # PhoBERT nhận tối đa 256 token

tokenizer = PhobertTokenizer(MODEL_DIR)
with open(os.path.join(MODEL_DIR, "config.json"), encoding="utf-8") as f:
    ID2LABEL = {int(k): v for k, v in json.load(f)["id2label"].items()}

# 1 luồng là đủ cho 0.1 CPU; tắt bớt tối ưu bộ nhớ để giữ RAM thấp
opts = ort.SessionOptions()
opts.intra_op_num_threads = 1
opts.inter_op_num_threads = 1
opts.enable_cpu_mem_arena = False
session = ort.InferenceSession(os.path.join(MODEL_DIR, "model.onnx"), opts, providers=["CPUExecutionProvider"])

app = FastAPI(title="PhoBERT sentiment (Render)")


class Req(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


@app.get("/")
def health():
    # Dùng để "đánh thức" service và cho Render kiểm tra sức khoẻ
    return {"status": "ok"}


@app.post("/predict")
def predict(req: Req):
    # ⚠️ Nếu lúc fine-tune có tách từ (VnCoreNLP / underthesea: "giảng_viên") thì tách y hệt ở đây.
    ids = np.array([tokenizer.encode(req.text.strip(), MAX_LEN)], dtype=np.int64)
    logits = session.run(["logits"], {"input_ids": ids, "attention_mask": np.ones_like(ids)})[0][0]
    probs = np.exp(logits - logits.max())
    probs /= probs.sum()  # softmax
    idx = int(probs.argmax())
    return {"label": ID2LABEL.get(idx, f"LABEL_{idx}"), "score": round(float(probs[idx]), 4)}
