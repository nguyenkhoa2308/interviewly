# Phase 12 — Acceptance

**Kết quả: VERIFIED trên môi trường cô lập. Chưa nghiệm thu deployment đích.**

## Kiểm tra chức năng

| Hạng mục | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Phân tích Interview | VERIFIED | PostgreSQL dùng Interview, Session, Turn và Evaluation thực trong fixture. Điểm 0 giữ nguyên, bằng chứng coverage thấp bị loại khi INSUFFICIENT, nguồn của tài khoản khác trả 404. Trạng thái FAILED không tiếp tục được tính. |
| Phân tích Practice | VERIFIED | Điểm từ PracticeAttempt COMPLETED, snapshot công nghệ giữ ánh xạ khi metadata câu hỏi đổi. Xóa mềm làm hồ sơ tính lại. Trường provenance công nghệ không đi vào AI prompt. |
| Tổng hợp và so sánh kỳ | VERIFIED | Unit test ranh giới ngày Việt Nam, điểm thiếu dữ liệu và điểm 0, gộp tên chuẩn hóa, bằng chứng trùng, cơ cấu chấm tương thích và không tương thích. |
| Hợp đồng API | VERIFIED | HTTP thật trên PostgreSQL cô lập: 401 khi thiếu xác thực, 400 khi kỳ không hợp lệ hoặc client gửi userId, 404 khi không còn bằng chứng thuộc tài khoản. Payload chi tiết không chứa snapshot hoặc report thô. |
| UI và truy cập trực tiếp | VERIFIED | Chromium và production build. Redirect đăng nhập trước khi truy cập màn bảo vệ. Thử UI ba màn tại 390, 768, 1366 và 1920 px bằng API fixture, gồm câu hỏi dài và đổi kỳ trên mobile. |
| Browser đăng nhập thật | VERIFIED | Back end, frontend và PostgreSQL cô lập. Tạo hai Practice Attempt bằng provider mô phỏng cục bộ, mở hồ sơ và từng bằng chứng, xóa một lượt rồi tải lại để kiểm tra số bằng chứng giảm. Dọn các lượt riêng của bài kiểm thử và dừng cụm. |
| Skill Gap | Kiểm thử với fixture | Đối chiếu tên kỹ năng JD. Chưa có thang điểm mục tiêu. |
| Môi trường đích | NOT VERIFIED | Không triển khai trên database/app chính. Chưa tải dữ liệu tài khoản thật hoặc đánh giá hiệu năng ở quy mô production. |

## Kiểm tra kỹ thuật

| Lệnh hoặc bộ kiểm tra | Kết quả |
| --- | --- |
| API: pnpm test --runInBand test/practice.integration.spec.ts src/modules/skill-progress src/modules/question-bank src/modules/interview src/modules/dashboard | **256 PASS**, 27 suites, có PostgreSQL 18 cô lập. Hai lỗi ban đầu nằm ở fixture (số câu dưới CHECK và external key trùng), fixture đã được sửa và toàn bộ bộ kiểm tra chạy lại đạt. |
| Web: pnpm exec vitest run --maxWorkers=2 src/components/skill-progress src/components/practice src/components/interview src/components/dashboard src/services/interview-history-service.ui.test.tsx | **88 PASS**, 10 files. Sau chỉnh màu thanh lịch sử, chạy lại riêng Skill Progress **3 PASS**. |
| Prisma validate, Prisma generate | **PASS**. Phase 12 không đổi schema hoặc migration. |
| ESLint frontend, Oxlint backend, TypeScript cả hai app, Prettier file liên quan | **PASS**. |
| Next production build, Nest build | **PASS** trên bản sao cô lập. |
| Chromium responsive | **PASS** ở 390×844, 768×1024, 1366×768, 1920×1080. 12 ảnh fixture. |

[Gallery Chromium](.tmp/phase12-acceptance/index.html) · [Browser đã xác thực](.tmp/phase12-acceptance/authenticated-detail-1440.png) · [Log backend](.tmp/phase12-acceptance/backend-tests.log). Các artefact ở .tmp là bằng chứng cục bộ.

## Giới hạn còn lại

- Độ tin cậy hiện là chỉ báo dựa trên metadata và số lượt. Chưa có calibration theo dân số hay chuẩn năng lực mục tiêu. Một tên năng lực khác cách viết có thể chưa được gộp chung.
- Khoảng truy vấn giới hạn ở hai kỳ, tối đa 180 ngày. Chi tiết xử lý các bằng chứng của người dùng trong bộ nhớ trước khi phân trang. Chưa benchmark trên tài khoản có lịch sử rất lớn.
- Đọc trực tiếp từ kết quả hiện hành nên quyền truy cập và xóa mềm áp dụng ngay khi tải lại. Cần ledger bổ sung nếu một quy trình tương lai cho phép sửa điểm đã hoàn tất tại chỗ mà vẫn phải xem lại mọi phiên bản cũ.
- Cần smoke với cấu hình và dữ liệu hợp lệ ở môi trường đích trước khi đóng nghiệm thu triển khai. Không có yêu cầu gọi AI bổ sung cho Phase 12.

## Kiểm tra bản bàn giao ngày 22/12/2026

- Đã gỡ layout demo và QueryClient mẫu. Các route dùng dữ liệu API. Skill Gap giữ đối chiếu định tính. Chưa nghiệm thu luồng có JD và CV thật trên môi trường đích.
- Bản sao từ Git index dùng lại dependencies và Prisma client đã sinh. Nest build, Next build với webpack, ESLint web và Oxlint API trong phạm vi thay đổi đạt. Typecheck API bao gồm test vẫn lỗi ở các spec ngoài module skill-progress, gồm cả test tích hợp Practice.
- Jest với PostgreSQL 18 UTC+7 đạt 257/257 trong 28 suite của Practice, Question Bank, Interview, Dashboard và Skill Progress. Đã kiểm tra HTTP targets khi thiếu xác thực và khi người dùng chưa có JD. Kiểm tra lại 19 test Practice và Skill Progress với máy chủ UTC đạt. Không cộng trùng hai lượt chạy.
- Vitest đạt 92/92 trong 10 tệp. Trước khi gỡ demo đã kiểm tra drawer, radar và chiều rộng tại 390, 768, 1366 và 1920 px bằng fixture.
- Lỗi điểm 0 bị xếp vào hôm trước được tái hiện ở UTC+7. Đã chuẩn hóa phiên Prisma về UTC và thêm kiểm thử thời điểm tạo bản ghi. Chưa kiểm tra pooler của hệ thống đích có hỗ trợ tham số kết nối options. Không chỉnh dữ liệu cũ.
