# Hệ Thống Quản Lý Câu Lạc Bộ Trường Học (EventManager / SCMS)

Ứng dụng Web quản lý và điều hành toàn diện hoạt động câu lạc bộ ngoại khóa trong trường học (triển khai cho **FPT School Huế**): quản lý CLB theo năm học, hồ sơ học sinh duy nhất theo **MSHS**, nhập/xuất Excel, lịch sinh hoạt định kỳ & học bù, điểm danh di động, cảnh báo vắng học tự động, điều phối xe tuyến & bàn giao, trung tâm thông báo phụ huynh, truyền thông duyệt bài có kiểm soát quyền hình ảnh, báo cáo PDF/Excel và phân quyền RBAC 6 vai trò.

## Kiến trúc & Công nghệ sử dụng

Dự án được tổ chức theo mô hình **Monorepo (`pnpm` workspaces)** gồm 3 phần: `frontend/`, `backend/` và `shared/`.

- **Frontend (`frontend/`)**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons, GSAP + ScrollTrigger, Lenis Smooth Scroll.
- **Backend (`backend/`)**: NestJS (Modular Monolith, Swagger/OpenAPI), `ValidationPipe`, `AuditInterceptor`, hàng đợi **Redis + BullMQ** cho cảnh báo vắng học và gửi thông báo.
- **Database**: **Neon PostgreSQL** quản lý schema và truy vấn qua **Prisma ORM** (`backend/prisma/schema.prisma`, `backend/prisma/seed.ts`).
- **Xác thực**: Google OAuth 2.0 (Google Cloud Console) + JWT HttpOnly Cookie và kiểm soát phân quyền **RBAC** ở mọi endpoint.
- **Dịch vụ tích hợp**:
  - **Cloudinary**: Upload ảnh truyền thông ký số trực tiếp (Signed Upload).
  - **Brevo**: Gửi Email thông báo phụ huynh (bọc qua `MailProvider` adapter).
  - **Google Gemini API**: Trợ lý AI tối ưu quota với `thinkingLevel: LOW` và tự động hạ bậc (`gemini-3.5-flash` → `gemini-3.5-flash-lite` → `gemini-3.1-flash`).

## Phân quyền hệ thống (RBAC)

- `SUPER_ADMIN`: Toàn quyền cấu hình hệ thống, phân quyền tài khoản, quản lý năm học, tích hợp FSP/SMS/Email, xem nhật ký hệ thống.
- `CLUB_ADMIN`: Quản lý CLB, học sinh, lịch học, điểm danh, cảnh báo, xuất báo cáo và thông báo.
- `CLUB_TEACHER`: Điểm danh, nhận xét học sinh và cập nhật buổi học trong phạm vi CLB được phân công.
- `HOMEROOM_TEACHER`: Theo dõi chuyên cần và cảnh báo liên quan đến học sinh.
- `TRANSPORT_STAFF`: Quản lý tuyến xe, xác nhận thay đổi phương án ra về và bàn giao học sinh.
- `MEDIA_STAFF`: Quản lý và duyệt bài truyền thông, kiểm soát quyền sử dụng hình ảnh học sinh (`photoConsent`).

*Lưu ý tạo tài khoản quản trị đầu tiên*: Người dùng đầu tiên đăng nhập vào hệ thống khi bảng `User` trống sẽ được hệ thống cấp vai trò `SUPER_ADMIN`. Sau đó `SUPER_ADMIN` có thể phân quyền cho các tài khoản khác tại mục **Tài khoản & Phân quyền**.

## Chạy kiểm thử và kiểm tra mã nguồn

```bash
# Cài đặt dependencies toàn Monorepo
pnpm install

# Build package dùng chung & sinh Prisma Client
pnpm build:shared
pnpm db:generate

# Kiểm tra kiểu TypeScript & chạy unit test
pnpm lint
pnpm test

# Build production toàn bộ hệ thống
pnpm build
```

## Tích hợp bên ngoài & Lưu ý triển khai

1. **Dịch vụ SMS / Email**: Hệ thống kiểm tra cấu hình thực tế trên backend; khi chưa có thông tin xác thực nhà cung cấp (`BREVO_API_KEY`), thông báo được lưu vào hàng đợi với trạng thái `UNCONFIGURED` (*Chưa cấu hình dịch vụ gửi tin*) và tuyệt đối không gửi tin giả hoặc báo thành công giả.
2. **Tích hợp FSP**: Hỗ trợ sẵn Cấp độ 1 (mở liên kết ngoài), Cấp độ 2 (nhúng iframe khi được phép) và giao diện cấu hình Cấp độ 3 sẵn sàng kết nối API chính thức.
3. **Biến môi trường**: Tham khảo `.env.example` (không lưu mật khẩu hoặc secret key trên trình duyệt hoặc đẩy file `.env` lên Git).

