# Phố Xanh AI — Hệ Thống Nhà Thầu Số

Ứng dụng web quản trị nhà thầu xây dựng, lập báo giá, hợp đồng, rà soát pháp lý 2026 và tra cứu đơn giá thị trường (React + Vite + Express Serverless trên Vercel).

## Chạy cục bộ (Local Development)

1. Cài đặt dependencies:
   ```bash
   npm install
   # hoặc
   bun install
   ```
2. Tạo file `.env` (dựa trên `.env.example`) và điền:
   ```env
   GEMINI_API_KEY=your_gemini_api_key
   ```
   *(Tùy chọn cho xuất Google Drive)*:
   ```env
   GOOGLE_CLIENT_ID=your_google_client_id
   GOOGLE_CLIENT_SECRET=your_google_client_secret
   ```
3. Chạy ứng dụng:
   ```bash
   npm run dev
   ```

## Hướng dẫn đưa dự án lên Vercel

1. **Đẩy mã nguồn lên GitHub** (Push code lên repository của bạn).
2. **Import vào Vercel**:
   - Truy cập [vercel.com/new](https://vercel.com/new) và chọn repository.
   - Vercel tự động đọc `vercel.json` (`buildCommand: "vite build"`, `outputDirectory: "dist"`, API Serverless tại `api/index.ts` với `maxDuration: 60`).
3. **Cấu hình Environment Variables trên Vercel** (*Project Settings → Environment Variables*):
   - **Bắt buộc:**
     - `GEMINI_API_KEY` — Gemini API Key từ Google AI Studio (chỉ chạy ở server `api/index.ts`, không lộ ra trình duyệt).
   - **Tùy chọn:**
     - `GEMINI_MODEL` — Mặc định là `gemini-2.5-flash`.
     - `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` — Nếu dùng tính năng lưu Google Drive. Khi bật, thêm Redirect URI vào Google Cloud Console:
       ```
       https://<ten-mien-cua-ban>.vercel.app/auth/callback
       ```
4. **Nhấn Deploy** và kiểm tra endpoint `https://<ten-mien-cua-ban>.vercel.app/api/health` trả về `{"status":"ok","geminiConfigured":true}`.
