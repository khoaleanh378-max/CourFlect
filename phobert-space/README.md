---
title: PhoBERT Sentiment
sdk: gradio
app_file: app.py
---
API phân tích cảm xúc góp ý cho CouRflect (chạy trên ZeroGPU).
Gọi: POST /call/predict {"data": ["..."]} → GET /call/predict/<event_id> → {"label", "score"}.
