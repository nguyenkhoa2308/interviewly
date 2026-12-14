# Nghiệm thu Phase 11 — Interviewly

Ngày kiểm tra 10/12/2026 · Nhánh `main` · HEAD `bbcd35e`

**Khuyến nghị: CONDITIONAL PASS.** Luồng luyện một câu đã qua kiểm thử browser đăng nhập thật với cơ sở dữ liệu cô lập và Gemini mô phỏng cục bộ. Còn nghiệm thu một lượt Gemini thật và thử microphone vật lý. Step 8.1 ghi nhận 0 Critical và 3 High trong audit production tại thời điểm kiểm tra.

## Nghiệm thu browser bổ sung ngày 14/12/2026

- **PASS — browser đăng nhập thật, dữ liệu cô lập.** Xác nhận 401 khi thiếu phiên,
  danh mục xuất bản có 11 câu trên hai trang, câu DRAFT trả 404. Từ danh mục,
  tìm và mở câu hỏi, lưu vào Thư viện, mở Workspace từ chi tiết, nhập và nộp
  câu trả lời, xem kết quả, tìm lượt trong lịch sử, xóa lượt thử, bỏ lưu rồi
  tải lại. Các lượt thử được xóa mềm và bookmark được gỡ trên fixture.
- **PASS — build Next.js và QA Thư viện.** Kiểm tra tiêu đề dài, CTA, hai vạch
  phân cách trên desktop và tràn ngang ở bốn kích thước. Ảnh dùng tài khoản
  đăng nhập thật trên dữ liệu fixture, điểm lấy từ provider mô phỏng.
  [390 px](.tmp/phase11-step81/final-auth-saved-390.png) ·
  [768 px](.tmp/phase11-step81/final-auth-saved-768.png) ·
  [1366 px](.tmp/phase11-step81/final-auth-saved-1366.png) ·
  [1920 px](.tmp/phase11-step81/final-auth-saved-1920.png) ·
  [Kết quả luyện tập](.tmp/phase11-step81/final-auth-result-provider-fixture-1920.png).
- **NOT VERIFIED — Gemini thật và microphone vật lý.** Chưa có cấu hình Gemini
  riêng cho lần nghiệm thu. Provider fixture chặn yêu cầu mạng ra ngoài.
  Browser không dùng tiếng nói thu từ thiết bị vật lý trong lượt này.
  Random, Topic và Saved round giữ mức xác minh theo bảng hồi quy bên dưới.

## Kiểm tra lại ngày 14/12/2026

- Đã đối chiếu các màn Question Bank, chi tiết, Practice Overview, Setup,
  Workspace, Result, History và Saved với source hiện tại.
- Đã đồng bộ trạng thái và điểm trong Saved khi nộp bài, kết thúc đánh giá hoặc
  xóa lịch sử. Bộ lọc đã luyện loại trừ lượt xóa mềm, thống nhất với thống kê.
- Đã cập nhật kiểm thử phát lại để xác nhận phần sóng đã phát đổi độ đậm theo
  thời gian và vẫn tua được. Thiết kế hiện tại dùng màu trên waveform để thể hiện
  tiến độ phát.
- PostgreSQL 18 cô lập và Question Bank Jest đạt **77 test**. Vitest Phase 11
  đạt **74 test**. Playwright Saved đạt **6 test** bằng fixture.
- Đã chụp giao diện Saved có dữ liệu và kiểm tra tràn ngang bằng Chromium tại
  [390 px](.tmp/phase11-step8/phase11-recheck-saved-390.png),
  [768 px](.tmp/phase11-step8/phase11-recheck-saved-768.png),
  [1366 px](.tmp/phase11-step8/phase11-recheck-saved-1366.png) và
  [1920 px](.tmp/phase11-step8/phase11-recheck-saved-1920.png). Ảnh dùng fixture.
- Luồng browser đăng nhập thật từ đầu đến cuối, Gemini thật và microphone
  vật lý vẫn **NOT VERIFIED** trong lượt kiểm tra này. ADMIN publication và
  revision promotion vẫn hoãn. Phase 11 giữ **CONDITIONAL PASS**.

## Step 8.1 — Xử lý điều kiện nghiệm thu

### Phụ thuộc

Đã đối chiếu cả **41 advisory Critical/High** của audit ban đầu theo mã GHSA, phiên bản bị ảnh hưởng, dependency path, mã nguồn chạy thực tế và phiên bản vá. [Ma trận 41 advisory](.tmp/phase11-step81/security-matrix.md) · [Audit production sau cập nhật](.tmp/phase11-step81/audit.log).

Đã cập nhật Next và ESLint config lên 16.4.5, nhóm Nest HTTP liên quan lên 12.6.3 để nhận Multer 2.5.0 theo manifest upstream, cùng Nodemailer, Sharp và Zod trong cùng major. Các override bổ sung giới hạn theo major của dependency gián tiếp. Kết quả production **0 Critical, 3 High, 20 Moderate, 3 Low**. Các bản vá và lockfile đã được áp dụng vào source. Cài frozen trong bản sao cô lập đạt. Lệnh cập nhật `node_modules` cũ tại workspace bị pnpm chặn vì muốn thay thế thư mục trong phiên không có TTY. Bộ kiểm thử và ứng dụng nghiệm thu ở Step 8.1 chạy bằng dependency của bản sao đã vá.

Ba High còn lại thuộc đường công cụ hoặc driver ngoài luồng ứng dụng đã rà:

- `deepmerge-ts` qua Prisma config tùy chọn, bản vá yêu cầu đổi major. [GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx)
- `mysql2` ghim trong Prisma tùy chọn. Ứng dụng dùng PostgreSQL. [GHSA-3f6p-5ww8-9rcr](https://github.com/advisories/GHSA-3f6p-5ww8-9rcr)
- Zod 3 qua CLI shadcn. Runtime Zod 4 đã vá. Chuyển cây CLI sang Zod 4 cần bản phát hành upstream hoặc kiểm tra tương thích riêng. [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)

### Danh mục và tài khoản cô lập

Importer tạo câu ở trạng thái DRAFT và có các điều kiện để tránh cập nhật mục đã xuất bản. Seeder cơ sở không tự chạy quy trình duyệt. Public list/detail khi tắt development preview chỉ chọn PUBLISHED, và API vẫn yêu cầu xác thực. Luồng xuất bản đòi `START_REVIEW`, `APPROVE` gắn đúng phiên bản nội dung/rubric, rồi `PUBLISH` trong transaction riêng. Vì cả 80 câu development còn DRAFT/DRAFT nên chúng chưa qua luồng này. Kiểm tra lại development ở chế độ chỉ đọc xác nhận **80/80 vẫn DRAFT/DRAFT** và checksum migration giữ nguyên.

Đã chuẩn bị tài khoản người dùng `phase11.learner@example.test` trong cụm PostgreSQL loopback riêng cổng 55481, và tạo 11 câu xuất bản qua importer và quy trình duyệt, kèm 1 câu nháp đối chứng. Thử đăng nhập thật qua HTTP với preview tắt xác nhận 401 khi thiếu phiên, 10 + 1 câu trong hai trang khi tìm `Fixture Phase 11`, chi tiết và Practice question đọc được, câu nháp trả 404. Chromium đã chụp thêm 8 ảnh đăng nhập thật của Question Bank và Practice Overview. [Gallery tổng hợp](.tmp/phase11-step81/index.html)

### Cách mở môi trường nghiệm thu

Từ thư mục gốc repository, dùng ba terminal PowerShell. Các script và thông tin đăng nhập chỉ dành cho dữ liệu thử nghiệm trong `.tmp`. Email cố định ở trên. Mở file `.tmp/phase11-step81/manual-account.json` tại máy để lấy mật khẩu ngẫu nhiên.

1. PostgreSQL cô lập. Xác nhận cổng 55481 trống trước khi chạy.

   ```powershell
   pg_ctl.exe -D .tmp/phase11-step81/pg-manual -l .tmp/phase11-step81/pg-manual/server.log -o '-p 55481 -h 127.0.0.1' -w start
   ```

2. API cô lập, mặc định dùng credential Gemini giả và preview tắt.

   ```powershell
   node .tmp/phase11-step81/start-api.cjs
   ```

3. Frontend đã build với API ở cổng 2311.

   ```powershell
   Set-Location .tmp/phase11-step81/candidate/apps/web
   pnpm.cmd exec next start --hostname 127.0.0.1 --port 3101
   ```

4. Mở `http://localhost:3101/sign-in` trong cửa sổ riêng. Vào `/questions`, tìm `Fixture Phase 11`, chọn độ khó, xóa lọc và chuyển đến trang 2. Mở chi tiết qua hai trang, thử bookmark và kiểm tra `/saved`, bỏ lưu rồi tải lại. Mở từng chế độ Practice, thử chỉnh nháp, chuyển câu, quay lại và kết thúc phiên. Dùng đăng xuất rồi mở lại route cần đăng nhập để xác nhận chặn truy cập.
5. Đóng frontend/API thử nghiệm khi xong, rồi dừng đúng cụm cô lập bằng `pg_ctl.exe -D .tmp/phase11-step81/pg-manual -m fast -w stop` từ thư mục gốc.

### Gemini và microphone còn chờ

- Đã chuẩn bị `.tmp/phase11-step81/gemini-once.cjs` cho một câu về thứ tự `Promise.then` và `setTimeout`, một lần submit và kiểm tra lại kết quả/lịch sử. Cổng phê duyệt đã được thử ở trạng thái đóng. Sau khi được phê duyệt và xác nhận ngân sách/quota của project thử nghiệm, truyền key riêng qua `PHASE11_GEMINI_KEY`, model qua `PHASE11_GEMINI_MODEL`, mở API fixture với `PHASE11_ALLOW_GEMINI=yes`. Chạy script từ terminal khác với `PHASE11_APPROVED_ONE_GEMINI_EVAL=yes`. API fixture để trống fallback model, script dùng một mã lượt và khóa file để tránh nộp lần hai. Chưa gọi Gemini.
- Với microphone vật lý, thử từ chối rồi cấp quyền, thu tiếng Việt và tiếng Anh theo đúng tùy chọn ngôn ngữ, tạm dừng/tiếp tục/dừng, nghe lại, chỉnh transcript và thử chuyển sang văn bản. Thử phòng yên và có tiếng quạt để đánh giá RNNoise, sau đó rời trang và xác nhận chỉ báo mic tắt. Chỉ nộp câu có đánh giá AI sau khi đã được phê duyệt.

**Xác minh sau cập nhật:** 268 Vitest, 39 Node, 763 Jest backend gồm PostgreSQL cô lập, build frontend/backend và typecheck đạt. Các cổng fixture đã được dừng sau xác minh. Chưa nghiệm thu toàn luồng nộp bài thật, chất lượng giọng nói hoặc ba advisory High ngoài đường chạy đã xác định. Bảng dưới đây lưu kết quả lịch sử Step 8 để đối chiếu.

## Phạm vi

Question Bank, chi tiết câu hỏi, bookmark và Saved Questions, Practice Overview, thiết lập và thực hiện phiên luyện tập, kết quả và lịch sử. Luồng lưu bài, đánh giá, thử lại và xóa mềm đã được kiểm thử trên lớp ứng dụng và PostgreSQL cô lập. Trong Step 8, thay đổi mã duy nhất là fixture kiểm thử tích hợp quyền truy cập Question Detail.

## Checklist tám màn hình

44 ảnh Chromium tại **390, 768, 1366 và 1920 px**, gồm các biến thể Overview có dữ liệu và trống, Setup ngẫu nhiên và theo chủ đề, Workspace văn bản và giọng nói. Đã xem bố cục, phân cấp chữ, khoảng cách, màu, căn hàng, CTA, và kiểm tra tràn ngang trên từng bộ ảnh. Gallery gắn nhãn fixture trên từng ảnh. Ảnh chi tiết mở đáp án dài để rà soát vùng cuộn và footer.

[Mở gallery HTML](.tmp/phase11-step8/index.html)

| Màn hình | Đã kiểm tra bằng browser fixture và hồi quy | Còn nghiệm thu thật |
|---|---|---|
| Question Bank | Danh sách, phân trang, toolbar, bộ lọc, sắp xếp, trạng thái tải và thống kê lỗi độc lập | Tìm kiếm và kết hợp bộ lọc trên danh mục của môi trường thử nghiệm |
| Question Detail | Đáp án thu gọn ban đầu, nội dung dài không tràn ngang, CTA còn hiển thị khi cuộn, mũi tên qua ranh giới trang, Escape và trả focus | Đối chiếu đáp án và bookmark với dữ liệu tài khoản thật |
| Practice Overview | Bốn lối tắt, chọn kỳ bằng bàn phím, trạng thái trống và có điểm, phân biệt điểm 0, chưa có điểm và lỗi tải | Đối chiếu số liệu sau lượt luyện thật |
| Practice Setup | Giao diện ngẫu nhiên và theo chủ đề, lựa chọn, tải, thiếu câu và không khởi tạo lượt trước khi nộp | Chọn và bắt đầu từng chế độ với bộ câu hỏi cô lập |
| Practice Workspace | Biểu mẫu văn bản và giọng nói, bảo toàn nháp văn bản, điều hướng phiên, chặn nộp lúc thu âm, xác nhận kết thúc | Nộp bài văn bản và bản chép lời với dữ liệu thử nghiệm thật |
| Practice Result | Điểm, nhận xét, bài đã gửi, đáp án, các nhánh lỗi và thử lại qua hồi quy | So sánh kết quả thực tế từ Gemini và thử khôi phục lỗi được tạo an toàn |
| Practice History | Tìm kiếm, lọc, phân trang, lựa chọn và xóa với dữ liệu fixture và PostgreSQL | Tải lại, đối chiếu danh sách và xóa đúng các lượt của tài khoản thử nghiệm |
| Saved Questions | Playwright kiểm tra tìm trên toàn bộ danh sách fixture, bỏ lưu dòng cuối trang, cập nhật tổng số, reload, Back và lựa chọn bắt đầu luyện | Đối chiếu đồng bộ với Question Bank và Practice trên cùng tài khoản |

Các ảnh là bằng chứng bố cục của bản hiện hành, với dữ liệu HTTP fixture. Kiểm tra khả năng truy cập gồm focus, thao tác bàn phím, nhãn và các trạng thái đã nêu. Chưa có kiểm thử với trình đọc màn hình hoặc nghiệm thu trên thiết bị vật lý.

## Kiểm thử và bằng chứng

| Kiểm tra | Kết quả |
|---|---|
| Frontend Node, `pnpm --filter fe test:node` trong lượt full test | **39/39 PASS** |
| Frontend Vitest, `pnpm --filter fe exec vitest run --maxWorkers=2` | **268/268 PASS**, 38 file. Lượt chạy đồng thời ban đầu có timeout 5 giây ở một test microphone, không tái hiện với 2 worker |
| Playwright, `pnpm --filter fe test:e2e` | **15/15 PASS**, dùng HTTP fixture |
| Backend, `pnpm --filter be test --runInBand` với biến fixture PostgreSQL | **763/763 PASS**, 72 suite, gồm 6 suite tích hợp. Đánh giá AI trong suite dùng provider mô phỏng |
| Backend HTTP smoke, `pnpm --filter be test:e2e --runInBand` | **1/1 PASS** |
| ESLint, Oxlint, TypeScript frontend và TypeScript theo cấu hình build backend, Prisma validate, `git diff --check` | **PASS** |
| `pnpm install --frozen-lockfile`, `pnpm --filter be build`, `pnpm --filter fe build` trong bản sao cô lập | **PASS**. pnpm store ban đầu thiếu gói cho chế độ offline. Cài mới từ lockfile với registry, dùng `DATABASE_URL` giả cho Prisma generate và `NEXT_PUBLIC_API_URL` localhost cho Next.js |
| Chrome MediaRecorder, fake input | **PASS bằng fixture**. Kiểm tra từ chối quyền và chuyển văn bản, ghi/tạm dừng/tiếp tục/dừng, phát clip giải mã có tín hiệu, track kết thúc và chỉnh bản chép lời |
| Dependency audit | **Có phát hiện**, 7 Critical, 53 High, 82 Moderate, 15 Low toàn workspace. Với `--prod`, 5 Critical, 36 High, 55 Moderate, 9 Low. Critical trong báo cáo production liên quan `next`, `proxy-addr` và `cross-spawn`. Mức độ ảnh hưởng thực tế lên từng triển khai chưa được xác minh |

Playwright và Chromium dùng cookie giả lập trong context cô lập để mở giao diện và chặn API. Bộ kiểm thử PostgreSQL Practice tạo tài khoản fixture riêng và dùng login/JWT Guard thật qua HTTP. Nó kiểm tra quyền sở hữu, tính bất biến của snapshot, idempotency, khôi phục đánh giá, xóa mềm, tìm kiếm và thống kê 7/30/90 ngày. Các route `/questions`, `/practice` và `/saved` chuyển 307 về đăng nhập khi không có cookie. Chưa có phiên browser đăng nhập thật chạy trọn luồng, và Step 8 không gọi Gemini thật.

Fixture tích hợp least-privilege cũ tạo Question Bank service thiếu `ConfigService` và vẫn kỳ vọng API chi tiết giấu đáp án tham khảo. Đã sửa fixture để dùng cấu hình production và đối chiếu đáp án theo hợp đồng hiện hành. Kiểm thử vẫn xác nhận trường nội bộ như rubric, explanation và trạng thái review không lộ.

[Log backend](.tmp/phase11-step8/api-full-isolated.log) · [Log Vitest](.tmp/phase11-step8/web-ui.log) · [Log Playwright](.tmp/phase11-step8/playwright.log) · [Audit production](.tmp/phase11-step8/audit-prod.log)

## Git, migration và bảo mật

- Kiểm kê ban đầu gồm **30 file sửa, 8 file xóa và 144 file untracked**. Tám file xóa là hình ảnh cũ. Tìm theo tên file trong frontend source không thấy tham chiếu còn sót. Các thay đổi có trước Step 8 nằm trong [kiểm kê Git](.tmp/phase11-step8/git-inventory.txt).
- Cần giữ các route và component Question Bank, Practice, Saved, hook/service/type, module Question Bank backend, audio RNNoise và license đi kèm, minh họa đang dùng, migration, role script và test fixtures. Phần admin và vai trò nằm trong bản sao vì có liên kết với source hiện tại, dù phát hành editorial vẫn hoãn. Các file cấu hình package, lockfile và runner kiểm thử cũng cần để tái lập build.
- `apps/api/tools/practice-stt/`, các script STT benchmark và tài liệu PoC là công cụ phát triển. `.next`, `dist`, Prisma Client sinh ra, `node_modules`, `test-results`, snapshot, log và ảnh trong `.tmp` là đầu ra cục bộ. Giữ file secret môi trường ngoài Git. Quét theo mẫu token, private key và tên artefact trong bản sao 785 file không tìm thấy ứng viên. Đây là kiểm tra theo mẫu, chưa thay thế công cụ quét secret và lịch sử Git chuyên dụng.
- Kiểm tra chỉ đọc trên database development xác nhận **33 migration file khớp SHA-256 chính xác**, 35 bản ghi lịch sử, 0 bản ghi chưa hoàn thành và 0 tên ngoài thư mục migration. Danh mục giữ **80 câu, 80 đáp án, 80 DRAFT/DRAFT**, fingerprint `b06f5183eeaa2d771eb6fd7f9fae3a51`. Bộ tích hợp áp dụng migration lên cụm PostgreSQL tạm độc lập. [Đối chiếu checksum](.tmp/phase11-step8/migrations.json)
- Build tái lập từ bản sao gồm file tracked đang tồn tại và untracked không bị ignore, có [manifest SHA-256](.tmp/phase11-step8/snapshot-sha256.json). Bản sao phản ánh toàn bộ working tree đang dùng nên cũng chứa thay đổi có sẵn ngoài Phase 11. Manifest và build thành công không thay thế việc rà soát nội dung khi chuẩn bị commit.

## Nghiệm thu thủ công còn mở

1. **Tài khoản và dữ liệu.** Dùng tài khoản thử nghiệm riêng trên môi trường cô lập. Đặt fixture hai chủ đề, nhiều hơn một trang và bookmark sẵn một câu. Thử tìm kiếm, lọc kết hợp, phân trang, mở chi tiết, Back, Next, Escape, reload và điều hướng trình duyệt. Bỏ lưu một câu rồi đối chiếu Saved, Question Bank và Practice. Đăng xuất và xác nhận các trang yêu cầu đăng nhập.
2. **Giữ ngữ cảnh phiên luyện.** Lần lượt mở luyện ngẫu nhiên, theo chủ đề, từ Saved và từ chi tiết một câu. Nhập nháp, chuyển câu rồi quay lại, xác nhận tiến độ và màn hình hoàn thành. Kiểm tra việc mở hoặc hủy phiên chưa tạo lượt nộp.
3. **Gemini và lịch sử thực tế.** Dùng dự án Gemini có quota thử nghiệm được xác nhận hoặc có chấp thuận chi phí trước khi chạy. Nộp đúng một câu văn bản và đối chiếu vòng đời, điểm, feedback và dữ liệu sau reload. Dùng fixture lỗi đủ điều kiện để kiểm tra khôi phục cùng mã lượt và snapshot. Kiểm tra Luyện lại chỉ tạo mã mới khi nộp, rồi tìm/lọc và xóa riêng lượt thử. Đối chiếu thẻ thống kê, hoạt động gần đây và dữ liệu của tài khoản khác.
4. **Microphone thật.** Dùng Chrome trên localhost hoặc HTTPS, chọn đúng thiết bị. Lần đầu chặn quyền, kiểm tra thông báo và chuyển qua nhập văn bản. Đặt lại quyền, cấp quyền rồi thu một đoạn tiếng Việt có thuật ngữ kỹ thuật và một đoạn tiếng Anh với ngôn ngữ tương ứng. Tạm dừng, tiếp tục, dừng và nghe lại. Thử ở phòng yên, rồi với tiếng quạt hoặc gõ nhẹ để đánh giá RNNoise và độ rõ của giọng. Đối chiếu transcript, sửa một từ trước khi nộp vào fixture được phép, kiểm tra nút Nộp bị chặn lúc đang thu. Rời trang giữa lúc thu và sau khi dừng để kiểm tra chỉ báo microphone của browser tắt. Thử chế độ văn bản nếu Web Speech vắng mặt hoặc không có transcript.
5. **Duyệt hình ảnh và accessibility.** Xem gallery, sau đó kiểm tra bằng tài khoản thật ở bốn kích thước. Dùng Tab, Shift+Tab, Enter và Escape, thêm một lượt kiểm tra bằng trình đọc màn hình. Ghi rõ sai lệch theo màn hình và kích thước.

## Hạng mục hoãn

Phase 12, Skill Analysis, Learning Plan, Gemini Live, editorial publication và revision promotion. Whisper không thuộc bản nghiệm thu. Step 8 không thay đổi schema, migration, lockfile, dữ liệu người dùng hoặc mã nghiệp vụ, và không commit/push.
