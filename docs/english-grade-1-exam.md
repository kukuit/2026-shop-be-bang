# Đề kiểm tra Tiếng Anh lớp 1 — Unit 1–8

Trang danh sách và bắt đầu: `/exam/lop-1/anh-van/exam-1-8`.
Trang làm/xem lại một lượt: `/exam/lop-1/anh-van/exam-1-8/{attemptId}`.

## Nội dung và tạo đề

- 31 vocabulary records, 32 quan hệ từ–Unit; `desk` dùng một ID cho Unit 4 và 6. Unit 3 lấy vị trí chữ `a` theo từng từ; Unit 5 lấy chữ `i` đầu tiên, kể cả `chicken`.
- Ma trận 30 câu, 12 dạng, 1 câu/trang, 30 phút, 10 điểm/câu, tối đa 300 điểm. Sáu Unit có 4 câu, hai Unit có 3 câu, chọn lại mỗi lượt. Bấm số hoặc Câu trước/Câu tiếp để chuyển câu; câu trả lời đầy đủ có nền xanh, câu hiện tại có viền tím.
- Danh sách câu hỏi dùng bố cục và CSS của đề Toán, luôn hiển thị cả trên điện thoại; có hướng dẫn bấm số, chú thích đã trả lời đầy đủ, nút Đến câu chưa làm, nút Nộp bài và trạng thái tự động lưu.
- PRNG dùng lại từ đề Toán (`math-grade-1/random.ts`). Generator có tối đa 200 lần thử, kiểm tra quota và giới hạn vocabulary trước khi chấp nhận; tối đa 100 lần trộn thứ tự. Lỗi tạo đề được báo rõ, không giảm số câu.
- Mỗi từ trọng tâm xuất hiện tối đa 2 lần và không lặp cùng dạng; matching và câu tổ hợp tính đủ mọi từ. Không có 3 câu cùng dạng hoặc cùng Unit liên tiếp. Hai câu đúng/sai gồm một đúng, một sai.
- Sentence whitelist nằm riêng trong `data.ts`. Unit 8 không sinh `your horse`. Unit 6 chỉ dùng ảnh đỏ cho pen/pencil/bag/bell. Câu tổ hợp Unit 5 ghép các sprite riêng, không cần ảnh tổ hợp phụ.
- Matching phải đúng đủ ba cặp mới đạt 10 điểm; thống kê yếu chỉ tính cặp sai/chưa nối. Ghép chữ dùng tile ID riêng kể cả chữ lặp; thứ tự ban đầu luôn khác từ đúng. Chữ hoa/thường được thống kê riêng, không gán cho từ vựng.

## Mã nguồn

Các file mới:

- `src/app/exam/lop-1/anh-van/exam-1-8/page.tsx`
- `src/app/exam/lop-1/anh-van/exam-1-8/[id]/page.tsx`
- `src/lib/exams/english-grade-1-unit-1-8/types.ts`, `config.ts`, `data.ts`, `assets.ts`, `generator.ts`, `grading.ts`, `validation.ts`
- `src/components/exams/english-grade-1/ExamLanding.tsx`, `ExamSession.tsx`, `ExamResult.tsx`, `QuestionRenderer.tsx`, `ExamAudio.tsx`, `useExamOwner.ts`, `exam.module.css`
- `scripts/test-english-grade-1-exam.cjs`, `scripts/test-english-grade-1-exam-browser.cjs`, `scripts/generate-english-exam-voices.ps1`
- `public/images/exam/english/grade-1/vocabulary-atlas.png` và 23 WAV trong `voices/`
- Tài liệu này.

`src/lib/exams/english-grade-1-unit-1-8/storage.ts` đã được hoàn thiện từ service khởi tạo ở phiên trước, nay nối trực tiếp vào giao diện. Những file khác đã sửa: `package.json` (lệnh kiểm tra), `src/components/HeaderTop.tsx` (link vào đề), `src/lib/chat/game-training/lesson-routes.ts` (mô tả route), `next.config.mjs` (tùy chọn `NEXT_DIST_DIR` để kiểm tra bằng cache riêng, mặc định vẫn là `.next`).

Tái sử dụng: `AuthProvider`/`useAuth`, `GameImageView`, kiểu `GameImage`, atlas/audio Unit 1–2, CSS và cách tổ chức session/history của đề Toán, PRNG đề Toán, script loader TypeScript hiện có. Không đổi engine game.

## Lưu tracking

Không thêm database, schema, API hoặc đăng nhập mới. Toàn bộ tracking lưu trong localStorage:

```text
shopbebang:exam:grade-1-english-unit-1-8:v1:{encodedOwnerId}:{attemptId}
shopbebang:exam:guest-id
```

`ownerId` là `user:{user.id}` hoặc `guest:{persistentGuestId}`. Danh sách và đọc chi tiết chỉ đọc namespace hiện tại; khi tài khoản thay đổi, giao diện phiên cũ được tháo. Lịch sử khách được giữ trong namespace khách khi đăng nhập.

Snapshot có đề, từng lựa chọn/ảnh/audio/từ/nghĩa/giải thích, seed, generatorVersion, answers, answeredAt, trang hiện tại, deadline, revision và kết quả. Refresh không gọi lại generator. Các phiên đã nộp được chấm lại từ snapshot khi đọc để không dùng tổng điểm cache sai. Dữ liệu không hợp lệ bị bỏ qua và giữ nguyên bản gốc. Không tự chuyển service khởi tạo cũ chưa từng được giao diện sử dụng thành một bài thi giả.

Snapshot mới có `questionsPerPage: 1`, `currentPage` từ 0–29. Snapshot cũ chưa có trường này dùng trang 0–5; khi đọc chuyển sang câu đầu tiên của trang cũ (`currentPage * 5`), giữ đề, đáp án, deadline và lịch sử.

Mỗi attempt là một key riêng, cũng là idempotency key cho kết quả. Tạo đề mới không ghi đè bài cũ. Revision chặn tab cũ ghi đè; phiên đã nộp không được trở lại đang làm. Thất bại lưu hiển thị nút thử lại và cảnh báo rời trang; không chuyển đến đề mới nếu lần lưu đầu thất bại.

Timer tính từ deadline. Kiểm tra khi focus, visibility thay đổi và mỗi giây; bài hết giờ được nộp cả khi mở từ lịch sử. Thời điểm nộp do hết giờ là deadline; giữ nguyên kết quả sau refresh/nộp lại. Các câu trả lời bị khóa sau nộp/hết giờ.

## Ảnh và âm thanh

Tái sử dụng 8 hình và 8 bản phát âm Unit 1–2. Atlas mới 1254×1254 có 5×5 ô; 23 ô đầu dùng cho Unit 3–8. Ảnh được dựng bằng built-in `imagegen`, lưu trong repository; không dùng emoji hay SVG placeholder thay ảnh. Đã xem atlas: head là toàn bộ đầu, hair có mũi tên vào tóc, hand là bàn tay; pen và pencil khác nhau rõ, bag/bell/pen/pencil đều đỏ.

23 WAV mới được tổng hợp tại chỗ bằng Microsoft Zira Desktop, rate -2. Có thể tạo lại bằng `scripts/generate-english-exam-voices.ps1` trên Windows đã cài giọng này. Không gọi dịch vụ audio khi học sinh làm bài.

Một audio context cho toàn bộ trang bảo đảm mỗi lần chỉ phát một câu; đổi trang/câu lọc, nộp bài, ẩn tab và unmount đều dừng audio. Có loading/playing/error, MP3/WAV ưu tiên, SpeechSynthesis `en-GB`, rate 0.85, pitch 1 là fallback. Lỗi câu nghe không làm hiện từ đích. Landing có kiểm tra khả năng phát và nút thử loa trước khi bắt đầu.

Không thiếu ảnh/voice cho pool đang chạy. Chưa có hai scene khác nhau cho `Hi, Bill.` và `Bye, Bill.`; chỉ lưu metadata các mẫu này, không sinh câu phụ thuộc các scene đó, đúng quy tắc đặc tả. Unit 1 vẫn có 3–4 câu qua các dạng khác.

Prompt tạo atlas (built-in imagegen):

> Use case: scientific-educational. Create ONE production vocabulary sprite atlas for a grade 1 English exam. Plain white background. Strict 5 columns by 5 rows equal square cells; no grid lines, no text, no letters, no labels, no numbers. Each object centered entirely inside its own cell with at least 15% padding. Friendly colorful children's textbook illustrations, clean clear outlines. Exact row-major cell content: row 1: one red apple; one yellow sun hat; one RED school bag; one plain unlabelled metal drink can; one friendly dog. Row 2: one duck; one school desk; one closed wooden door; one cooked fish on a plain plate (clearly whole fish); one serving of golden French fries. Row 3: cooked chicken drumstick on plain plate; plain glass of milk; one RED school bell; one RED wooden pencil with graphite tip and eraser; one RED fountain pen clearly different from pencil. Row 4: one girl standing; a garden gate; a small green garden scene with flowers; one goat; a child's HEAD with neck and a small red pointer aimed at the whole head outline. Row 5: one horse; back of a child's head with dark HAIR and small red pointer aimed at hair; one isolated human HAND; one blue ball (spare unused cell); one green leaf (spare unused cell). No food packaging or text anywhere. Pen, pencil, bag, bell must all be red to teach red. Whole-head crop must show face and ears; hair crop must focus on hair and show it from back to distinguish head versus hair. Human body illustrations appropriate for children. Total exactly 25 separate cells. Square canvas.

Prompt chỉnh ảnh cuối cùng (built-in imagegen, tham chiếu atlas đã tạo):

> Precise-object-edit. Keep this exact 5x5 vocabulary sprite atlas, every object, position, size, white background and style unchanged. In ROW 4 COLUMN 5 only, remove the small red arrow above the smiling boy's head. Show the whole head as it is now without any red arrow. In ROW 5 COLUMN 2 keep the red arrow pointing at the hair. Do not change any other cell, no additions, no text. Preserve exact square canvas and equal 5x5 cells.

## Kiểm tra

```text
npm run test:english-grade-1-exam
npm run typecheck
node node_modules/next/dist/bin/next lint --dir src/components/exams/english-grade-1 --dir src/lib/exams/english-grade-1-unit-1-8 --dir src/app/exam/lop-1/anh-van
npm run build
```

Script logic đã chạy 1.000 seed/30.000 câu, 28 cách phân bổ Unit, đủ 12 dạng, quota từ, đáp án độc lập từ stimulus, mẫu câu hợp lệ, 34 đường dẫn asset có thật, RIFF WAV, kích thước atlas/crop, thống kê matching/chữ cái, namespace user/guest, snapshot sau đọc lại, deadline, hết giờ, nộp lặp, tab cũ, dữ liệu hỏng và hết dung lượng. Bộ kiểm tra đề Toán 1.000 seed cũng đã qua.

Typecheck và lint phần mới đã qua. Production build đã qua; có warning lint cũ ở module khác. Nếu server phát triển đang dùng `.next`, dùng cache riêng để tránh ghi đè file đang phục vụ:

```powershell
$env:NEXT_DIST_DIR = 'node_modules/.cache/english-exam-production-build'
npm run build
node node_modules/next/dist/bin/next start -p 3011
```

Script kiểm tra trình duyệt: mở Chrome headless với profile riêng, CDP port 9351, rồi chạy `npm run test:english-grade-1-exam:browser`. Có thể đặt `EXAM_BROWSER_URL=http://127.0.0.1:3011`. Screenshot nằm ở `node_modules/.cache/english-grade-1-exam-browser/`. Bộ kiểm tra xác nhận mỗi trang chỉ có 1 câu, đúng 1 số đang được chọn, trạng thái nền xanh sau trả lời/refresh, chuyển câu trước/tiếp, nộp bài và bố cục tại 360/390/768/1280/1920px.

Đây là kiểm tra Chrome desktop với các viewport giả lập; không xác nhận Safari/iOS hoặc cảm ứng trên thiết bị thật. Phát âm tổng hợp cần phụ huynh/giáo viên nghe duyệt chất lượng; việc kiểm tra tải/phát audio không thay thế đánh giá phát âm bằng tai.

Để tự kiểm tra: mở route danh sách, thử loa, bắt đầu; làm vài câu và đổi trang, refresh để kiểm tra khôi phục; nộp bài thiếu câu, xem kết quả và bộ lọc; tạo đề mới rồi quay lại lịch sử mở bài cũ.
