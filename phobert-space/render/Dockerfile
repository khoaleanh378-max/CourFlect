# phobert-space/render/Dockerfile — image cho Render (Root Directory = phobert-space/render)
# Model (~136MB, quá giới hạn 100MB/file của GitHub) được tải từ HuggingFace Hub LÚC BUILD, nên lúc
# service thức dậy không phải tải lại. Repo HF để private cũng được: thêm Secret File tên HF_TOKEN trên Render.
FROM python:3.11-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HUB_DISABLE_TELEMETRY=1

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Render tự chuyển biến môi trường thành build arg cùng tên (đây không phải bí mật, chỉ là tên repo)
ARG HF_MODEL_REPO
# Token đọc qua BuildKit secret → KHÔNG bị lưu vào image (khác với ARG)
RUN --mount=type=secret,id=HF_TOKEN,required=false \
    python -c "import os; from huggingface_hub import snapshot_download; \
p='/run/secrets/HF_TOKEN'; tok=open(p).read().strip() if os.path.exists(p) else None; \
snapshot_download(repo_id=os.environ['HF_MODEL_REPO'], local_dir='/app/model', token=tok, \
allow_patterns=['model.onnx','config.json','tokenizer_config.json','added_tokens.json','vocab.txt','bpe.codes'])"

COPY server.py phobert_tok.py segment.py ./

# Render cấp cổng qua biến PORT (mặc định 10000)
CMD ["sh", "-c", "uvicorn server:app --host 0.0.0.0 --port ${PORT:-10000} --workers 1"]
