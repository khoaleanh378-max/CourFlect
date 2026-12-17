# phobert-space/app.py — Space Gradio (miễn phí với ZeroGPU cho tài khoản free) phục vụ PhoBERT đã fine-tune.
# Web gọi qua Gradio REST API: POST /call/predict {"data": [text]} → kết quả {"label": "positive", "score": 0.93}
import os

import gradio as gr
import spaces  # thư viện ZeroGPU của HuggingFace
import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

# Repo model của nhóm trên HuggingFace Hub, đặt trong Settings → Variables and secrets của Space
MODEL_ID = os.environ.get("MODEL_ID", "ten-nhom/phobert-sentiment")
MAX_LEN = 256  # PhoBERT nhận tối đa 256 token

tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
model = AutoModelForSequenceClassification.from_pretrained(MODEL_ID)
model.to("cuda")  # với ZeroGPU, GPU thật chỉ được cấp bên trong hàm có @spaces.GPU
model.eval()


@spaces.GPU(duration=20)  # mỗi lần gọi xin GPU tối đa 20 giây (PhoBERT chỉ cần < 1s)
def predict(text: str) -> dict:
    # ⚠️ Nếu lúc fine-tune nhóm có tách từ (VnCoreNLP / underthesea: "giảng_viên"),
    # thì PHẢI tách từ y hệt ở đây trước khi tokenize, nếu không kết quả sẽ sai lệch.
    text = (text or "").strip()[:2000]
    if not text:
        return {"label": "neutral", "score": 0.0}
    inputs = tokenizer(text, return_tensors="pt", truncation=True, max_length=MAX_LEN).to("cuda")
    with torch.no_grad():
        probs = torch.softmax(model(**inputs).logits, dim=-1)[0]
    idx = int(probs.argmax())
    # id2label lấy từ config của model (vd {0: "negative", 1: "neutral", 2: "positive"})
    label = model.config.id2label.get(idx, f"LABEL_{idx}")
    return {"label": label, "score": round(float(probs[idx]), 4)}


# Interface có sẵn endpoint API tên "predict" → web gọi /call/predict
demo = gr.Interface(
    fn=predict,
    inputs=gr.Textbox(label="Góp ý của sinh viên", lines=3),
    outputs=gr.JSON(label="Kết quả"),
    title="PhoBERT – phân tích cảm xúc góp ý",
)

demo.launch()
