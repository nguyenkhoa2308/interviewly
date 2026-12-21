# Phase 12 — UI Specification

## Phân tích kỹ năng

Route /skill-progress dùng AppShell hiện hành, AppPageHeader, PageBreadcrumb, Button và Select dùng chung. Nội dung giới hạn 1600px. Header có kỳ 7, 30 hoặc 90 ngày. Hai ô hoạt động hiện số lượt Interview và Practice đã đánh giá, kèm số kỳ trước. Điểm mạnh và cần củng cố dùng điểm hiện hành đủ bằng chứng. Danh sách hồ sơ có lọc theo năng lực phỏng vấn, chủ đề và công nghệ cùng nhãn mức tin cậy. Mỗi hàng mở chi tiết kỹ năng.

## Tiến độ và so sánh kỳ

Tab Tiến độ giữ kỳ trong URL và cho xem hai khoảng thời gian thực tế. Mức thay đổi dùng dấu cộng/trừ và có hai nhóm cải thiện hoặc giảm. Khi chưa có điều kiện so sánh, điểm từng kỳ vẫn đọc được. Thao tác điều hướng ứng dụng và link báo cáo phỏng vấn chuyên sâu giữ nguyên khả năng truy cập.

## Chi tiết và bằng chứng

Route /skill-progress/[id] hiển thị điểm kỳ này và kỳ trước, số bằng chứng, lịch sử trung bình theo ngày và danh sách bằng chứng phân trang. Mỗi điểm lịch sử có cả giá trị văn bản và thanh tiến độ gốc. Người dùng mở kết quả phỏng vấn hoặc lượt luyện từ liên kết riêng. Nguồn chưa đủ dữ liệu hiện dấu gạch và chỉ báo tương ứng; điểm 0 hiện 0/10.

## Trạng thái và responsive

Skeleton giữ các khối nội dung; lỗi tải có nút Thử lại. Trạng thái trống danh mục và nhóm lọc trống có thông báo theo ngữ cảnh. Màn hẹp xếp thẻ một cột, nhãn dài tự xuống hàng và giữ các thao tác. Từ tablet, thẻ hoạt động, so sánh và nhóm kỹ năng xếp hai cột. Dùng semantic links, heading, nav, native progress và bộ Select chuẩn của sản phẩm. Không thêm minh họa. Skill Gap đối chiếu yêu cầu JD với bằng chứng cùng tên và hiển thị riêng nhận xét về CV. Biểu đồ radar hiển thị 3–8 kỹ năng có điểm cùng nhóm, ưu tiên số căn cứ cao nhất.

Trên màn hình rộng, radar nằm bên trái. Hai thẻ Điểm mạnh và Cần củng cố xếp bên phải. Mỗi thẻ hiển thị tối đa ba mục. Xem tất cả mở danh sách chi tiết khi nhóm có hơn ba mục. Trên điện thoại danh sách mở từ dưới lên. Hồ sơ và Tiến độ phân trang năm mục.
