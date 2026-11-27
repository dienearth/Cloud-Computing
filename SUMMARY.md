# StudyFlow – Tài liệu Tổng kết Chi tiết Đồ án

---

## 1. Tổng quan & Mục tiêu
**StudyFlow** là hệ thống quản lý công việc nhóm dành cho sinh viên và các nhóm học tập. Hệ thống giải quyết bài toán phân công nhiệm vụ, theo dõi hạn chót (deadline), tính toán tiến độ dự án theo thời gian thực và phân quyền rõ ràng giữa trưởng nhóm (`OWNER`) và thành viên (`MEMBER`).

---

## 2. Mô hình dữ liệu (Data Model)
Dữ liệu được lưu trữ trên **Cloud Firestore** (và có lớp trừu tượng `Store` hỗ trợ chạy in-memory qua `memory.ts` khi test/demo):

| Thực thể | Các trường chính | Mô tả |
|---|---|---|
| **User** | `userId` (string), `emailNormalized` (string), `fullName` (string) | Hồ sơ người dùng StudyFlow, ánh xạ theo Firebase Auth UID. |
| **Project** | `projectId` (UUID), `name` (≤120 ký tự), `description` (≤2000 ký tự), `ownerId`, `createdAt`, `updatedAt` | Thông tin dự án. Chỉ `OWNER` mới có quyền chỉnh sửa hoặc xóa. |
| **Member** | `projectId`, `userId`, `role` (`OWNER` \| `MEMBER`), `joinedAt` | Quan hệ thành viên trong từng dự án. |
| **Task** | `projectId`, `taskId` (UUID), `title` (≤160 ký tự), `description`, `status` (`TODO` \| `IN_PROGRESS` \| `DONE`), `priority` (`LOW` \| `MEDIUM` \| `HIGH`), `assigneeId?`, `dueAt?` (ISO UTC), `dueSortKey?`, `completedAt?`, `createdBy`, `createdAt`, `updatedAt`, `revision` | Nhiệm vụ thuộc dự án. Có trường `revision` để kiểm soát xung đột cập nhật đồng thời (optimistic concurrency). |

---

## 3. Đặc tả API (Backend Endpoints)
Mọi endpoint (trừ preflight `OPTIONS`) đều yêu cầu xác thực bằng **Firebase ID Token** qua header `Authorization: Bearer <token>`.

| Phương thức | Đường dẫn | Quyền hạn | Chức năng |
|---|---|---|---|
| `POST` | `/register` | Đã đăng nhập | Tạo mới hoặc trả về hồ sơ `User` trong hệ thống. |
| `GET` | `/me` | Thành viên | Lấy thông tin hồ sơ người dùng hiện tại. |
| `GET` | `/dashboard/summary` | Thành viên | Thống kê tổng quan: số dự án, số nhiệm vụ được giao, đã xong, quá hạn và sắp đến hạn (trong 48 giờ). |
| `GET` | `/projects` | Thành viên | Lấy danh sách dự án người dùng tham gia (hỗ trợ phân trang theo `cursor`). |
| `POST` | `/projects` | Thành viên | Tạo dự án mới; người tạo mặc định trở thành `OWNER`. |
| `GET` | `/projects/:id` | Thành viên dự án | Xem chi tiết thông tin dự án. |
| `PATCH` | `/projects/:id` | Chỉ `OWNER` | Cập nhật tên hoặc mô tả dự án. |
| `DELETE` | `/projects/:id` | Chỉ `OWNER` | Xóa toàn bộ dự án cùng danh sách thành viên và nhiệm vụ liên quan (theo batch). |
| `GET` | `/projects/:id/progress` | Thành viên dự án | Tính toán `totalTasks`, `doneTasks` và `completionPercent`. |
| `GET` | `/projects/:id/members` | Thành viên dự án | Lấy danh sách thành viên kèm hồ sơ (có phân trang `cursor`). |
| `POST` | `/projects/:id/members` | Chỉ `OWNER` | Thêm thành viên vào dự án bằng email đã đăng ký. |
| `GET` | `/projects/:id/tasks` | Thành viên dự án | Lấy danh sách nhiệm vụ trong dự án (có phân trang `cursor`). |
| `POST` | `/projects/:id/tasks` | Chỉ `OWNER` | Tạo nhiệm vụ mới và gán cho thành viên trong dự án. |
| `GET` | `/projects/:id/tasks/:taskId` | Thành viên dự án | Xem chi tiết một nhiệm vụ. |
| `PATCH` | `/projects/:id/tasks/:taskId` | Chỉ `OWNER` | Chỉnh sửa thông tin nhiệm vụ (tiêu đề, mô tả, ưu tiên, người phụ trách, hạn hoàn thành). |
| `PATCH` | `/projects/:id/tasks/:taskId/status` | `OWNER` hoặc người được giao (`assigneeId`) | Chuyển trạng thái nhiệm vụ theo luồng hợp lệ: `TODO → IN_PROGRESS`, `IN_PROGRESS → TODO \| DONE`, `DONE → IN_PROGRESS`. |

---

## 4. Luồng hoạt động giao diện (Frontend UI Flow)
```mermaid
flowchart TD
    A[Đăng nhập / Đăng ký] -->|Thành công| B[Tổng quan công việc]
    B --> C[Danh sách dự án]
    C --> D[Chi tiết dự án & Tiến độ]
    D -->|Trưởng nhóm| E[Tạo / Sửa nhiệm vụ & Thêm thành viên]
    D -->|Trưởng nhóm| F[Kết thúc / Xóa dự án]
    F -->|Xác nhận| G[Gọi DELETE /projects/:id & về trang Tổng quan]
    D -->|Người phụ trách hoặc Trưởng nhóm| H[Đổi trạng thái nhiệm vụ]
    B -->|Đăng xuất| A
```

- **Ghi nhớ tài khoản (Remember Me):** Lưu email gần nhất và danh sách tài khoản đã sử dụng vào `localStorage`, giúp người dùng chọn lại nhanh mà không cần gõ lại email từ đầu.
- **Kết thúc dự án:** Nút xóa dự án chỉ hiển thị với `OWNER`, kèm hộp thoại xác nhận để tránh xóa nhầm dữ liệu.

---

## 5. Mô hình bảo mật & Kiểm soát đồng bộ
- **Xác thực (Authentication):** Sử dụng Firebase Authentication. Backend xác minh ID Token ở tầng server trước khi xử lý mọi request.
- **Phân quyền (Authorization):** Kiểm tra tư cách thành viên (`membership`) cho mọi thao tác trong dự án; kiểm tra vai trò `OWNER` cho thao tác quản trị (sửa/xóa dự án, thêm thành viên, tạo/sửa nhiệm vụ).
- **Chống ghi đè dữ liệu (Optimistic Concurrency):** Mỗi nhiệm vụ có mã `revision`; khi cập nhật trạng thái hoặc nội dung, backend kiểm tra `revision` để tránh hai người cập nhật đè lên nhau.
- **CORS & Bảo mật khóa:** Backend cho phép các phương thức `GET, POST, PATCH, DELETE, OPTIONS`. File `.env` chứa khóa Firebase được loại trừ khỏi mã nguồn đóng gói/commit.

---

## 6. Kiểm thử & Đóng gói
| Hạng mục | Lệnh thực hiện | Kết quả hiện tại |
|---|---|---|
| Kiểm tra TypeScript & Build Frontend | `npm run build` | Biên dịch thành công, tạo bundle tại `frontend/dist/`. |
| Unit Test Backend | `npm test` | 2/2 test case trong [`backend/src/api.test.ts`](./backend/src/api.test.ts) đạt (kiểm tra phân quyền, chuyển trạng thái, hạn chót và phân trang không trùng lặp). |

---

## 7. Hạn chế hiện tại & Hướng phát triển
- **Phân trang trên giao diện:** Backend đã hỗ trợ phân trang dạng `cursor`, có thể mở rộng thêm nút "Tải thêm" trên Frontend khi số lượng dự án/nhiệm vụ lớn.
- **Xóa hoặc đổi vai trò thành viên:** Hiện mới hỗ trợ thêm thành viên (`POST /members`), có thể bổ sung tính năng xóa thành viên hoặc chuyển quyền trưởng nhóm.
- **Thông báo thời gian thực (Realtime / Push):** Có thể tích hợp Firestore listener hoặc Cloud Messaging để nhắc hạn chót tức thời hơn.
- **Kiểm thử tự động E2E:** Bổ sung kiểm thử giao diện tự động (Playwright/Cypress) cho các luồng đăng nhập, tạo nhiệm vụ và xóa dự án.
