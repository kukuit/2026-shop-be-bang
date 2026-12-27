# Bộ đề Toán lớp 1 số 1

## Truy cập và cách dùng

- `/exam/lop-1/toan/exam-1/`: lịch sử các phiên, điểm cao nhất, các bài đang làm. Nút **Làm bài** phía trên tạo và lưu phiên mới trước khi chuyển trang.
- `/exam/lop-1/toan/exam-1/{id}`: làm tiếp phiên đang mở; nếu đã nộp thì hiển thị kết quả và xem lại từng câu. ID không có trên trình duyệt hiện tại sẽ hiển thị thông báo, không tự tạo một đề khác.
- Luyện tập: không giới hạn thời gian; kiểm tra từng câu và xem giải thích. Thay đổi đáp án xóa phản hồi cũ. Điểm cuối được tính từ đáp án lúc nộp.
- Kiểm tra: 30 phút tính từ thời điểm tạo phiên; không có nút kiểm tra từng câu. Hết giờ tự nộp; tải lại/đóng trang không đặt lại thời hạn. Trang lịch sử cũng hoàn tất các phiên đã hết hạn khi tải hoặc làm mới.
- Trước khi nộp luôn có hộp xác nhận, nêu số câu chưa trả lời đầy đủ. Câu sai hoặc bỏ trống được 0 điểm, câu đúng được 10 điểm; tối đa 300.
- Kết quả có đúng/sai/chưa trả lời, độ chính xác trên tổng 30 câu, thời gian, thống kê đủ 13 dạng, bộ lọc theo trạng thái/dạng và đáp án kèm giải thích từng câu. Bài đã nộp không sửa được.
- **Luyện các dạng còn yếu trước** tạo đề luyện mới đủ 30 câu/13 dạng, đưa các dạng từng sai hoặc bỏ trống lên trước. Giữ nguyên tỷ lệ dạng câu đã yêu cầu; không chỉ sinh riêng một dạng thiếu khả năng tạo 30 câu duy nhất.

## Kiến trúc và các file mới

Logic thuần TypeScript nằm tại `src/lib/exams/math-grade-1/`:

- `types.ts`: discriminated unions cho 7 cách nhập của 13 dạng câu, kiểu phiên và kết quả.
- `config.ts`: tỷ lệ 2/2/5/3/2/2/3/3/1/1/2/2/2, nhãn, phạm vi số, thời gian và điểm.
- `random.ts`: seeded random và shuffle; không random trong React render.
- `generate-exam.ts`: điều phối 13 generator, xác thực, khử trùng theo signature, tối đa 500 lần thử cho mỗi vị trí; hỗ trợ GROUPED/SHUFFLED, mặc định SHUFFLED.
- `generators/`: `read-number.ts`, `write-number.ts`, `calculate-expression.ts`, `missing-number.ts`, `sort-ascending.ts`, `sort-descending.ts`, `compare-number.ts`, `compare-expression.ts`, `find-min.ts`, `find-max.ts`, `image-expression.ts`, `count-shapes.ts`, `identify-shape.ts`; `shared.ts` chứa helper chung.
- `assets.ts`: 7 chủ đề đồ vật bằng emoji local và 5 template SVG hình ghép có đáp án xác định. Bài đếm hình tròn nằm trong nhóm hình độc lập; hình ghép dùng tam giác/vuông/chữ nhật. Template chữ nhật không chứa ô vuông để tránh nhập nhằng cách gọi ở lớp 1.
- `validate.ts`: schema Zod đang có trong dự án, kiểm tra cấu trúc và tính đúng đắn toán học; không thêm dependency.
- `grading.ts`: kiểm tra đầy đủ đáp án, chấm toàn bộ phép tính hình ảnh (cộng chấp nhận đảo hai nhóm), thống kê theo dạng.
- `storage.ts`: tạo, lưu, đọc, khôi phục, tự hết hạn, lưu đáp án và thời điểm trả lời, bảo vệ bài đã nộp và phát hiện ghi từ tab cũ.

UI nằm tại `src/components/exams/math-grade-1/`:

- `ExamHistory.tsx`: màn hình lịch sử và tạo đề.
- `ExamSession.tsx`: timer, tự lưu, điều hướng, luyện tập, xác nhận nộp.
- `QuestionRenderer.tsx`: lựa chọn, nhập số, sắp xếp bằng bấm, so sánh, phép tính hình ảnh, đếm và nhận biết hình. Nút native dùng được bằng bàn phím/cảm ứng; ô số có `inputMode=numeric` cho bàn phím mobile.
- `ExamResult.tsx`: điểm, thống kê và xem lại có bộ lọc.
- `exam.module.css`: giao diện riêng khu vực exam, Nunito hiện có, responsive.

Hai file route mới là `src/app/exam/lop-1/toan/exam-1/page.tsx` và `src/app/exam/lop-1/toan/exam-1/[id]/page.tsx`.

Các file mới khác: `scripts/test-math-grade-1-exam.cjs`, `scripts/test-math-grade-1-exam-browser.cjs` và tài liệu `docs/math-grade-1-exam.md` này.

Các file có sẵn được sửa:

- `src/components/SiteShell.tsx`: khu vực `/exam` dùng giao diện học tập riêng, tránh header giỏ hàng và chat che bài.
- `src/lib/chat/game-training/lesson-routes.ts`: đăng ký route và mô tả chính xác tính năng, trạng thái lưu cục bộ.
- `package.json`: thêm hai lệnh kiểm thử bên dưới.

## Lưu trữ và tracking

Mỗi phiên có một khóa `shopbebang:exam:math-grade-1:exam-1:v1:{id}`. Lưu nguyên seed, danh sách câu hỏi và lựa chọn, câu trả lời, thời điểm từng đáp án, câu hiện tại, các câu đã kiểm tra, chế độ, thời điểm bắt đầu/hết hạn/nộp và kết quả. Đề và đáp án không sinh lại khi reload, chuyển câu, đổi kích thước hoặc render lại. Danh sách quét các khóa phiên nên không cần index rời có thể lệch dữ liệu.

Kết quả hiển thị được tính lại từ snapshot đề/đáp án đã lưu. Câu có nhập một phần được tính là sai nếu không hoàn tất; câu không nhập gì được tính là chưa trả lời. Hai nhóm hình cộng phải khớp đủ hai toán hạng và kết quả, không chỉ khớp kết quả.

Storage event cập nhật phiên đang mở khi tab khác sửa/nộp. Revision ngăn tab cũ ghi đè bản mới; snapshot đã nộp chỉ lưu lại được cùng nội dung. Dữ liệu lỗi không làm crash toàn bộ lịch sử và không bị tự xóa. Khi không lưu được, hiển thị lỗi; đang làm có nút thử lưu lại và cảnh báo trước khi đóng trang nếu còn dữ liệu chưa lưu.

Tracking game hiện có gắn với lesson/game catalog và Firebase; lịch sử Thi Hương gắn với schema và API riêng của kỳ thi đó. Bộ đề mới tuân theo yêu cầu localStorage, dùng cùng cách tổ chức phiên/đáp án/kết quả, không ghi kết quả Toán vào các ID Tiếng Việt hay game không liên quan. Chưa đồng bộ tài khoản/database, chưa tính coin/game progress. Các phiên được dùng chung trong cùng browser profile; xóa dữ liệu trình duyệt sẽ mất lịch sử. Đây là luyện tập/chấm cục bộ; dữ liệu và đáp án có thể được xem/sửa trong DevTools.

## Kiểm thử

```powershell
npm run test:math-grade-1-exam
npm run typecheck
npm run lint
npm run build
```

`scripts/test-math-grade-1-exam.cjs` kiểm tra 1.000 seed (30.000 câu), 13 generator độc lập, số lượng từng dạng, signature, đủ 3 dấu so sánh trong từng nhóm, 4 mẫu cộng/trừ liên tiếp, giới hạn 0–10 của từng bước, đáp án trắc nghiệm duy nhất, SVG có kiểm chứng hình học, đáp án bằng oracle độc lập, sắp xếp, đổi chỗ toán hạng cộng, chấm 300 điểm, dữ liệu hỏng, quota, timer, khôi phục và tab cũ.

Kiểm thử trình duyệt dùng Chrome headless với **profile riêng để kiểm thử**, không dùng profile người dùng. Chạy Next tại `http://127.0.0.1:3010`, Chrome remote debugging tại `http://127.0.0.1:9351`, rồi:

```powershell
npm run test:math-grade-1-exam:browser
```

Có thể đổi bằng `EXAM_BROWSER_URL` và `EXAM_CDP_URL`. Script chỉ xóa khóa của tính năng này trong profile kiểm thử. Chạy trên Next thật: nhập đáp án đủ 13 dạng, ca 24 đúng/4 sai/2 trống = 240 điểm, reload phục hồi, xem lại từ lịch sử, lọc sai, bài nộp bị khóa, timer không reset, tự nộp, lỗi quota, phiên không tồn tại, không hydration error và không tràn ngang ở 1280/390/320px. Screenshot lưu trong `node_modules/.cache/math-grade-1-exam-browser/`.

Chưa kiểm tra thao tác chạm và bàn phím ảo trên điện thoại thật, hoặc trình duyệt khác Chrome. Không triển khai production trong tác vụ này.

## Kết quả kiểm tra ngày 27/12/2026

- PASS: 1.000 bộ đề riêng biệt / 30.000 câu; 13 generator và các ca kiểm tra dữ liệu, điểm, thời hạn, lưu trữ.
- PASS: kiểm thử trên Chrome headless với Next.js thật; đủ 13 dạng, ca 240/300, xem lại từng phiên, reload, auto-submit và các chiều rộng 1280/390/320px. Không hydration error hoặc tràn ngang trong các ca đã chạy.
- PASS: `npm run typecheck`.
- PASS: `npm run lint`; các cảnh báo hiện có nằm ở game/demo/auth cũ. ESLint riêng các file mới/sửa không có cảnh báo.
- PASS: `npm run build`, exit code 0, tạo đủ 218 trang; có cả route lịch sử và route `[id]` trong manifest. Build có cảnh báo Browserslist cũ và những cảnh báo lint kể trên.
- PASS: `git diff --check`.
