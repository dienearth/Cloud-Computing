# StudyFlow

## Giới thiệu
**StudyFlow** là ứng dụng web hỗ trợ quản lý công việc nhóm và theo dõi tiến độ học tập, được xây dựng theo kiến trúc **Serverless / Cloud-Native** trên nền tảng Google Cloud Platform (GCP) và Firebase.

- **Frontend:** React 19, Vite, TypeScript, Lucide Icons, triển khai trên **Firebase Hosting**.
- **Backend:** Node.js, TypeScript, triển khai trên **Google Cloud Run**.
- **Xác thực & Cơ sở dữ liệu:** **Firebase Authentication** (Email/Mật khẩu) và **Cloud Firestore**.

Địa chỉ triển khai thực tế:
- **Web App:** https://studyflow-gcp-group1.web.app
- **Backend API:** https://studyflow-api-901148687297.asia-southeast1.run.app

---

## Tính năng chính
- **Đăng ký & Đăng nhập:** Xác thực qua Firebase Auth, tự động đồng bộ hồ sơ người dùng (`POST /register`, `GET /me`).
- **Ghi nhớ tài khoản (Remember Me):** Lưu email đăng nhập gần nhất và danh sách các tài khoản đã đăng nhập trong `localStorage` để chuyển đổi nhanh.
- **Tổng quan công việc (Dashboard):** Thống kê số dự án tham gia, nhiệm vụ được giao, đã hoàn thành, sắp đến hạn (trong 48 giờ) và quá hạn (`GET /dashboard/summary`).
- **Quản lý dự án (CRUD):** Tạo dự án mới, xem danh sách (có phân trang), cập nhật thông tin dự án (`PATCH`), theo dõi tiến độ hoàn thành (`%`), và **Kết thúc / Xóa dự án** (`DELETE`, chỉ dành cho trưởng nhóm/`OWNER`).
- **Quản lý thành viên:** Trưởng nhóm thêm thành viên vào dự án thông qua email đã đăng ký.
- **Quản lý nhiệm vụ (Tasks):** Tạo nhiệm vụ, phân công người phụ trách, thiết lập mức độ ưu tiên (`LOW`, `MEDIUM`, `HIGH`), hạn hoàn thành (`dueAt`), và chuyển đổi trạng thái (`TODO` ↔ `IN_PROGRESS` ↔ `DONE`).

---

## Kiến trúc hệ thống
```text
[Trình duyệt (React + Vite)]
       │
       ├──► Firebase Hosting (Phục vụ giao diện tĩnh)
       ├──► Firebase Auth (Đăng nhập & cấp JWT ID Token)
       │
       ▼ (Gửi request kèm Authorization: Bearer <ID_TOKEN>)
[Backend API (Node.js trên Cloud Run)]
       │
       ▼
[Cloud Firestore (Lưu trữ users, projects, members, tasks)]
```

---

## Cài đặt và chạy cục bộ (Local)

### 1. Yêu cầu môi trường
- **Node.js** v20 trở lên và **npm**
- **Firebase CLI** (`npm install -g firebase-tools`)
- **Google Cloud SDK** (`gcloud`) nếu triển khai lên Cloud Run

### 2. Cài đặt thư viện
Tại thư mục gốc dự án (`A-01/Cloud-Computing-01`):
```bash
npm install
```
*(Dự án sử dụng npm workspaces cho cả `frontend` và `backend`.)*

### 3. Cấu hình biến môi trường
Tạo file `frontend/.env` (không commit file này lên Git):
```env
VITE_API_URL=http://localhost:8080
VITE_FIREBASE_API_KEY=your-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
VITE_FIREBASE_APP_ID=your-app-id
```

### 4. Chạy thử nghiệm ở máy cá nhân
- Chạy Backend (chế độ demo in-memory):
  ```bash
  npm run demo:api
  ```
- Chạy Frontend (Vite dev server):
  ```bash
  npm run demo:web
  ```

### 5. Kiểm tra kiểu dữ liệu & Build
```bash
npm run build   # Kiểm tra TypeScript backend và build frontend ra thư mục dist/
```

---

## Kiểm thử (Testing)
Chạy bộ unit test cho Backend (`node --test` trên `backend/src/api.test.ts`):
```bash
npm test
```

---

## Triển khai (Deployment)

### Frontend (Firebase Hosting)
```bash
npm run build -w frontend
firebase deploy --only hosting
```

### Backend (Google Cloud Run)
```bash
gcloud run deploy studyflow-api \
  --source ./backend \
  --region asia-southeast1 \
  --allow-unauthenticated
```
*(Lưu ý cấu hình các biến môi trường cần thiết cho Cloud Run như `FIREBASE_PROJECT_ID` hoặc service account khi chạy với Firestore.)*

---

## Cấu trúc thư mục
- [`backend/`](./backend) – Mã nguồn API Node.js/TypeScript, mô hình dữ liệu, tích hợp Firestore & bộ nhớ tạm (`memory.ts`), và unit test.
- [`frontend/`](./frontend) – Mã nguồn giao diện React + Vite + TypeScript và Firebase client.
- [`package.json`](./package.json) – Cấu hình npm workspaces và các script build/test chung.
