---
trigger: always_on
---

# Quy trình Next.js UI tự động từ Screenshot (Oil UI + Impeccable)

Mỗi khi người dùng gửi kèm ảnh chụp màn hình (screenshot) hoặc yêu cầu tạo/chỉnh sửa giao diện trong dự án Next.js này, bắt buộc tự động thực hiện trọn vẹn 4 bước sau mà không cần người dùng gọi tên skill:

## Bước 1: Đọc & Khóa đặc tả từ Screenshot (Chế độ Oil UI)
- Kích hoạt và tuân thủ quy trình trong skill `oil-ui`.
- Phân tích kỹ ảnh screenshot người dùng cung cấp:
  - **Nếu là làm mới theo mẫu:** Bóc tách chính xác cấu trúc layout, tỷ lệ lưới (grid/flex), hệ thống màu sắc, kích thước chữ, khoảng cách (spacing), bo góc và trạng thái tương tác.
  - **Nếu là sửa giao diện hiện tại:** Đối chiếu ảnh screenshot với code Next.js hiện có để khoanh vùng chính xác từng điểm lệch (vỡ layout, sai font, lệch padding, sai màu, thiếu responsive) trước khi sửa.

## Bước 2: Triển khai code Next.js chuẩn & Khử AI Slop (Chế độ Impeccable)
- Áp dụng đồng thời các quy tắc thiết kế trong skill `impeccable` để nâng tầm giao diện, loại bỏ hoàn toàn cảm giác "AI slop":
  - Tận dụng đúng cấu trúc Next.js (App Router, Server/Client Components tách bạch, `next/font`, `next/image`).
  - Không dùng bảng màu tím/xanh gradient mặc định kiểu AI, không lặp lại các thẻ card bo góc đều tăm tắp thiếu điểm nhấn, đảm bảo phân cấp thị giác (visual hierarchy) và nhịp điệu khoảng trắng sắc sảo.
  - Giữ đúng tinh thần/bố cục của ảnh screenshot nhưng nâng cấp độ tinh tế về typography, độ tương phản và micro-interactions.

## Bước 3: Tự mở trình duyệt chụp ảnh & Đối chiếu nghiệm thu
- Khởi chạy hoặc kiểm tra server Next.js (`localhost:3000`).
- Sử dụng công cụ chụp trình duyệt của `oil-ui` (hoặc Browser Agent) để chụp lại ảnh màn hình thực tế của trang vừa code ở cả màn hình Desktop và Mobile.
- Tự so sánh ảnh vừa chụp với ảnh screenshot ban đầu của người dùng.

## Bước 4: Tự vòng lặp sửa lỗi cho đến khi đạt
- Nếu phát hiện bất kỳ sai lệch nào về bố cục, tràn chữ, lệch tỷ lệ hoặc lỗi hiển thị so với ảnh mẫu, tự động sửa code và chụp lại lần nữa cho đến khi khớp và sạch lỗi rồi mới báo cáo kết quả cho người dùng.

