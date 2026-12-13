# Đưa PhoBERT lên Render (gói Free)

Mục tiêu: web trên Vercel tự gọi PhoBERT mỗi khi sinh viên gửi phiếu, không cần bật laptop.

## Vì sao phải nén model

| | Bản local (`phobert-space/local`) | Bản Render (`phobert-space/render`) |
|---|---|---|
| Model | PyTorch fp32, 540 MB | ONNX int8, 136 MB |
| Thư viện | torch + transformers | onnxruntime + tokenizer tự viết |
| RAM đo được | khoảng 1 GB+ | đỉnh khoảng 290 MB (Render free có 512 MB) |
| Nhãn | gốc | khớp 6/6 câu thử, id token khớp 12/12 câu |

## Bước 1. Tạo model ONNX (đã làm sẵn trên laptop)

```powershell
cd D:\CourFlect-nhom\CourFlect\phobert-space\render
python export_onnx.py
```
Kết quả nằm ở `phobert-space/render/model/` (không commit lên GitHub, vì file 136 MB vượt giới hạn 100 MB/file).

## Bước 2. Đưa model lên HuggingFace (model repo, KHÔNG phải Space)

Tạo token loại **Write** tại https://huggingface.co/settings/tokens, rồi chạy (thay `TEN_HF` bằng tên tài khoản):

```powershell
cd D:\CourFlect-nhom\CourFlect\phobert-space\render
hf auth login
python -c "from huggingface_hub import HfApi; a=HfApi(); a.create_repo('TEN_HF/courflect-phobert-onnx', private=True, exist_ok=True); a.upload_folder(folder_path='model', repo_id='TEN_HF/courflect-phobert-onnx')"
```
`private=True` là để repo riêng tư. Đổi thành `False` nếu muốn công khai (khi đó bỏ được Secret File ở bước 3).

## Bước 3. Tạo Web Service trên Render

1. Đăng ký https://render.com bằng GitHub, cho phép truy cập repo `CourFlect`.
2. **New → Web Service** → chọn repo, nhánh `claude/project-thread-sri1zh` (hoặc nhánh đã merge).
3. Language: **Docker**. Root Directory: `phobert-space/render`. Instance type: **Free**.
4. Environment Variables: `HF_MODEL_REPO` = `TEN_HF/courflect-phobert-onnx`.
5. Nếu repo HF private: **Secret Files** → tên file `HF_TOKEN`, nội dung là token HF loại **Read** (tạo token riêng, đừng dùng token Write).
6. Health Check Path: `/`. Bấm Deploy, chờ build xong (vài phút).
7. Thử: mở `https://<ten-service>.onrender.com/` thấy `{"status":"ok"}`.

## Bước 4. Nối Vercel với Render

Trên Vercel → Project → Settings → Environment Variables:

```
PHOBERT_API_MODE=fastapi
PHOBERT_API_URL=https://<ten-service>.onrender.com/predict
PHOBERT_LABELS=negative,neutral,positive
```
Redeploy Vercel. Chạy local thì vẫn giữ `.env.local` trỏ `http://127.0.0.1:8000/predict` như cũ.

## Lưu ý khi vấn đáp

- Render free **ngủ sau 15 phút** không có request, lần gọi đầu mất khoảng 1 phút để thức. Code web đã có timeout 60s và thử lại 3 lần, nên phiếu vẫn được phân tích. Nếu vẫn lỗi, phiếu ở trạng thái `failed` và admin bấm "Phân tích lại".
- Mỗi tháng có 750 giờ free, service ngủ thì không tính giờ.
- Trước buổi demo: mở link `/` của service 1–2 phút trước để nó thức sẵn.
