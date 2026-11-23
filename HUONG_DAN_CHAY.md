# Chạy StudyFlow

## 1. Demo cục bộ trên Windows

Cài Node.js 22 trở lên, giải nén ZIP và mở thư mục `StudyFlow` trong VS Code. Mở terminal PowerShell và chạy:

```powershell
npm.cmd ci
npm.cmd run demo:api
```

Giữ terminal đó mở. Mở terminal thứ hai tại cùng thư mục:

```powershell
npm.cmd run demo:web
```

Mở [http://localhost:5173](http://localhost:5173). Đăng nhập demo bằng một trong ba tài khoản:

| Tài khoản | Email | Vai trò trong dự án mẫu |
|---|---|---|
| Nguyễn Minh An | an@studyflow.example | Trưởng nhóm |
| Trần Gia Bình | binh@studyflow.example | Thành viên |
| Lê Minh Chi | chi@studyflow.example | Người ngoài dự án mẫu |

Để thử toàn bộ luồng, chọn An, tạo dự án mới, thêm Bình bằng email, tạo nhiệm vụ và chọn Bình làm người phụ trách. Đăng xuất, chọn Bình, mở dự án và đổi trạng thái từ **Cần làm** sang **Đang làm**, sau đó sang **Hoàn thành**. Kiểm tra tỷ lệ tiến độ. Đăng nhập bằng Chi để xem danh sách dự án của tài khoản ngoài nhóm.

Demo dùng RAM và dữ liệu sẽ đặt lại khi khởi động lại API. Tài khoản giả chỉ được sử dụng khi chạy Vite ở chế độ phát triển với cấu hình AWS để trống. Bản build production dùng Cognito.

## 2. Build và kiểm thử

```powershell
npm.cmd test
npm.cmd run build
```

Kết quả frontend nằm trong `frontend/dist`. Trên Linux hoặc macOS, dùng `npm` thay cho `npm.cmd`.

## 3. Triển khai backend AWS

Cài AWS CLI và AWS SAM CLI. Dùng profile AWS được cấp quyền triển khai. Chọn Region, kiểm tra ngân sách và cài phụ thuộc ở thư mục gốc trước khi build.

```powershell
npm.cmd ci
$env:Path = "$PWD\node_modules\.bin;$env:Path"
sam validate --lint
sam build
sam deploy --guided
```

Ở lần triển khai đầu, nhập tên stack và Region. Dùng `http://localhost:5173` cho `WebOrigin` để thử frontend cục bộ hoặc nhập origin HTTPS của Amplify nếu đã có. `CognitoDomainPrefix` cần là tên hợp lệ và duy nhất trong Region. Chỉ bật quyền tạo IAM role khi tài khoản của nhóm cho phép. Khi di chuyển từ localhost sang Amplify, triển khai lại stack với `WebOrigin` mới để đồng bộ CORS, callback và logout URL.

Lấy các giá trị từ tab **Outputs** của stack CloudFormation. Sao chép `frontend/.env.example` thành `frontend/.env.local` rồi điền:

| Biến | Output |
|---|---|
| `VITE_API_URL` | `ApiUrl` |
| `VITE_COGNITO_ISSUER` | `CognitoIssuer` |
| `VITE_COGNITO_DOMAIN` | `CognitoDomain` |
| `VITE_COGNITO_CLIENT_ID` | `ClientId` |

Khởi động lại Vite sau khi sửa biến môi trường.

### Tạo tài khoản và hồ sơ

1. Trong Cognito User Pool, tạo ba người dùng bằng email của nhóm. Xác minh email và hoàn tất đổi mật khẩu tạm trong lần đăng nhập đầu nếu Cognito yêu cầu.
2. Sao chép thuộc tính `sub` của từng tài khoản trong Cognito.
3. Trong bảng DynamoDB có tên ở output `UsersTable`, tạo một mục cho mỗi tài khoản. Ba thuộc tính đều có kiểu String.

| Thuộc tính | Giá trị |
|---|---|
| `userId` | Giá trị `sub` đã sao chép |
| `emailNormalized` | Email viết thường, không có khoảng trắng ở đầu/cuối |
| `fullName` | Họ tên hiển thị trên StudyFlow |

4. Mở frontend, đăng nhập Cognito và xác nhận giao diện hiển thị tên từ `GET /me`. Nếu API báo tài khoản chưa có hồ sơ, kiểm tra lại `userId` khớp với `sub`.

## 4. Hosting frontend

Tạo ứng dụng Amplify Hosting từ repository của nhóm. Cấu hình build ở cấp gốc trong `amplify.yml`. Thêm bốn biến `VITE_*` trên trang Environment variables, dùng cùng giá trị từ CloudFormation. Xây dựng lại frontend khi đổi biến. Callback và logout URL đều phải trỏ đến origin HTTPS Amplify kèm dấu `/` cuối.

Sau khi demo, kiểm tra các tài nguyên và chi phí trong tài khoản AWS trước khi dọn môi trường. Xóa stack sẽ xóa các bảng dữ liệu do stack quản lý. Xuất dữ liệu cần giữ trước khi xóa.
