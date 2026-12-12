# Anki NLM — Flashcard Học Từ Vựng Kiểu NotebookLM + SRS

> 🌐 **Truy cập trực tiếp (Web App Online):** https://anki-nlm-pro.vercel.app

Ứng dụng web học từ vựng tiếng Anh kết hợp:
- **Giao diện lật thẻ 3D mượt mà kiểu NotebookLM**: Mặt trước tối giản (từ vựng, loại từ, IPA, phát âm), ấn lật xem nghĩa tiếng Anh, ví dụ nổi bật từ khoá, nghĩa tiếng Việt và link **Cambridge Dictionary**.
- **Ôn tập giãn cách 3 mức thông minh**: *Chưa thuộc* (lặp lại ngay), *Tạm nhớ*, *Đã thuộc* — tự động gợi ý mức dựa theo cấp độ **CEFR** (`A1–B1` → Đã thuộc, `B2–C1` → Tạm nhớ, `C2+` → Chưa thuộc).
- **Nhập từ đa chế độ không cần gõ từng thẻ**:
  - Dán danh sách từ thô hoặc văn bản có cấu trúc (`|`, `;`, tab, `word - nghĩa`, block nhãn `Word:/EN:/VI:/Ex:/Link:`).
  - Tải file `.docx`, `.txt`, `.md`, `.csv`.
  - Thêm từng từ kèm nút tra nhanh Cambridge.
  - Từ nào đã đủ thông tin sẽ được giữ nguyên; từ thiếu thông tin sẽ tự động tra **Cambridge Dictionary** + fallback Dictionary API & dịch nghĩa Việt trên server (không bị chặn CORS).
- **Đồng bộ Cloud (Firebase) hoặc Local Mode**: Chạy ngay trên máy với `localStorage`, hoặc kết nối Firebase Firestore + Google Sign-In để đồng bộ giữa máy tính và điện thoại.

## Chạy ở máy tính (Local)

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

## Triển khai Online (Vercel + Firebase)

1. Tạo project trên [Firebase Console](https://console.firebase.google.com/):
   - Bật **Authentication → Google Sign-In**.
   - Bật **Cloud Firestore** và deploy file `firestore.rules` trong thư mục gốc dự án.
   - Lấy thông số Web App Config điền vào `.env.local` (theo mẫu `.env.local.example`).
2. Đẩy mã nguồn lên GitHub và import vào [Vercel](https://vercel.com/):
   - Thêm các biến môi trường `NEXT_PUBLIC_FIREBASE_*` vào Vercel Project Settings.
   - Thêm domain `.vercel.app` vào **Firebase Authentication → Settings → Authorized domains**.
