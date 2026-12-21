# Phase 12 — Skill Analysis & Progress

## Audit

- README và các tài liệu bàn giao trong docs/ai xác định Phase 12 theo sau Question Bank & Practice. Đã đối chiếu docs/INTERVIEWLY_CONTEXT_HANDOFF.md, Prisma, migration history, source và quy ước UI trong AGENTS.md. Chưa tìm thấy bản độc lập của Database Design, Master Context hay UI Design System trong workspace. Schema PostgreSQL, handoff hiện có và các component đang dùng là căn cứ triển khai.
- Skill và UserSkill phục vụ taxonomy hồ sơ và mức tự khai. Schema hiện tại chưa có SkillScore. Kết quả Interview theo năng lực nằm trong InterviewEvaluation.reportData. Route /interviews/progress đã có phân tích riêng cho phỏng vấn.
- PracticeAttempt lưu điểm hoàn tất, thời điểm hoàn tất, phiên bản đánh giá và snapshot bất biến. Snapshot cũ thiếu provenance thì vẫn có thể xuất hiện trong thống kê hoạt động, nhưng không tạo điểm kỹ năng.
- JD có danh sách yêu cầu và Interview có vai trò/cấp độ mục tiêu. Chưa có điểm mục tiêu hiệu chuẩn theo từng kỹ năng để tính chênh lệch, vì vậy Skill Gap chỉ đối chiếu định tính. GET /api/v1/skill-progress/targets lấy JD của người dùng, lọc kết quả phân tích cũ và giới hạn dữ liệu ghép CV. So khớp tên sau chuẩn hóa, không suy diễn từ đồng nghĩa.

## IMPLEMENTED

- Hai API GET /api/v1/skill-progress và GET /api/v1/skill-progress/:id. Cả hai dùng JWT Guard, CurrentUser và response envelope toàn cục. Query chỉ nhận days bằng 7, 30 hoặc 90, mặc định 30. Chi tiết thêm page, mỗi trang tối đa 10 bằng chứng. ID sai định dạng hoặc query ngoài contract trả 400. ID hợp lệ nhưng không có bằng chứng của người dùng trong hai kỳ trả 404.
- Skill Progress đọc InterviewEvaluation và PracticeAttempt theo một transaction PostgreSQL Repeatable Read. Hai bảng nguồn vẫn là nơi lưu lịch sử theo lần đánh giá. Hồ sơ là phép chiếu khi đọc và phản ánh kết quả hoàn tất mới ở lần truy vấn kế tiếp. Đánh giá lại đang xử lý hoặc thất bại, Interview không còn COMPLETED, Practice xóa mềm và câu hỏi không còn đủ điều kiện hiển thị đều được loại. Phase 12 không ghi đè bản ghi đánh giá. Nếu sau này cho phép thay thế đánh giá đã hoàn tất trong cùng một bản ghi, cần lưu lịch sử phiên bản ở nguồn trước khi coi bản chiếu này là nhật ký bất biến của mọi lần chấm.
- Không thêm bảng, index, migration, job nền hay lần gọi AI. Practice mới có technologyKey tùy chọn trong JSON snapshot v1. Giá trị do server suy ra khi nộp và bất biến theo trigger hiện tại. Snapshot cũ vẫn hợp lệ và không backfill. Trường này không đưa vào prompt hay public payload. Một câu gắn nhiều công nghệ không được gán điểm riêng cho từng công nghệ.
- Link Skill & Progress trỏ đến /skill-progress. /skill-progress?view=progress mở tổng quan tiến độ. /skill-progress/[id] hiển thị điểm, lịch sử theo ngày và bằng chứng. Báo cáo riêng /interviews/progress vẫn truy cập được.

## Quy tắc tính điểm

1. Interview chỉ dùng report schema v2, năng lực có điểm 0–10, coverage SUFFICIENT hoặc PARTIAL và ID bằng chứng thuộc lượt trả lời trong phiên. Ưu tiên tên công nghệ khớp chính xác với taxonomy Question Bank sau chuẩn hóa Unicode, chữ hoa/thường và khoảng trắng. Các tên còn lại thuộc nhóm năng lực phỏng vấn.
2. Practice dùng điểm đã lưu và chủ đề trong snapshot. Công nghệ ưu tiên khóa đã ghi trong snapshot. Với bản cũ, chỉ dùng metadata hiện tại khi hai phiên bản content/rubric trùng snapshot và đúng một ánh xạ công nghệ. Câu đã ẩn và bản nháp đã đổi phiên bản trước khi xuất bản tuân theo guard hiển thị Practice.
3. Mỗi kỹ năng lấy tối đa một bằng chứng mỗi lượt đánh giá. Bằng chứng trùng tên trong cùng báo cáo bị loại khỏi kỹ năng đó khi có nhiều điểm ứng viên. Các nhóm chủ đề và công nghệ là hai chiều xem dữ liệu, nên cùng một lượt có thể xuất hiện ở cả hai nhóm. Thống kê hoạt động đếm từ bảng nguồn.
4. Điểm kỳ là trung bình cộng của các lượt đủ điều kiện trên thang 10, làm tròn 2 chữ số; cần tối thiểu hai lượt. Điểm 0 là dữ liệu hợp lệ. Tin cậy thấp khi mọi bằng chứng ở mức thấp; mức cao cần tối thiểu năm lượt đều mức cao; các trường hợp có đủ dữ liệu còn lại là mức vừa. Coverage PARTIAL cho bằng chứng mức thấp. Đây là chỉ báo theo chất lượng và số lượng dữ liệu, không phải xác suất. Lượt luyện lặp lại vẫn là các lần đánh giá riêng.
5. Điểm từ 8 trở lên nằm trong Điểm mạnh; dưới 6 nằm trong Cần củng cố. Đây là ngưỡng hiển thị dựa trên thang hiện tại. Xu hướng từng ngày chỉ hiển thị ngày có bằng chứng.
6. So sánh hai cửa sổ lịch liền nhau theo giờ Việt Nam. Kỳ hiện tại tính đến thời điểm truy vấn. Chỉ trả delta khi cả hai kỳ đủ bằng chứng và cùng tỷ trọng cấu hình chấm. Interview xét rubric, vai trò, cấp độ và loại phỏng vấn. Practice xét phiên bản chấm, danh mục và độ khó. Các cấu hình không tương thích vẫn xem được điểm từng kỳ.
7. API chi tiết chỉ trả thời điểm, điểm, loại nguồn, ID để mở kết quả, nhãn và số lượt trả lời liên quan nếu có. Không trả prompt, rubric, câu trả lời, snapshot thô hoặc toàn bộ report.

## File thay đổi chính

- apps/api/src/modules/skill-progress/ chứa module, controller, contract, repository, logic phân tích, service và unit tests.
- apps/api/src/app.module.ts và apps/api/src/modules/question-bank/question-bank.module.ts đăng ký module, dùng lại chính sách visibility.
- apps/api/src/modules/question-bank/practice.contract.ts, practice.service.ts và question-technology-facets.ts chụp provenance công nghệ.
- apps/api/test/practice.integration.spec.ts kiểm tra PostgreSQL, HTTP, quyền sở hữu và vòng đời bằng chứng.
- apps/web/src/app/(app)/skill-progress/, apps/web/src/components/skill-progress/ và apps/web/src/services/skill-progress.service.ts chứa route, UI, TanStack Query và regression tests. app-sidebar.tsx thay đích link hiện có.
- Xem INTERVIEWLY_PHASE12_UI_SPECIFICATION.md và INTERVIEWLY_PHASE12_ACCEPTANCE.md cho giao diện và kết quả nghiệm thu.

PrismaService cấu hình phiên PostgreSQL theo UTC vì adapter pg chuyển Date sang chuỗi UTC thiếu offset. Ranh giới ngày nghiệp vụ vẫn theo Asia/Ho_Chi_Minh. Khi triển khai qua pooler, kiểm tra khả năng hỗ trợ options và múi giờ phiên. Không có migration hay tác vụ sửa dữ liệu lịch sử.
