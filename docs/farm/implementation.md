# Báo cáo triển khai Farm MVP

## Phạm vi đã triển khai

- Danh sách vườn theo quyền, thêm/sửa, slug unique, ảnh đại diện, archive/khôi phục; hai vườn mặc định dùng chung routing/component.
- Layout độc lập không có phần bán hàng; header/tab sticky; tab Chăm sóc đứng trước và mở mặc định, cả hai tab cỡ chữ 16px và rộng tối thiểu 140px; desktop table, mobile/tablet card, form fullscreen và footer thao tác sticky.
- Vật tư CRUD, ngày mua/nội dung nhiều dòng/VNĐ/cửa hàng/ghi chú/ảnh; UNKNOWN, UNPAID, PARTIAL, PAID; tổng và bộ lọc theo trạng thái/khoảng ngày; gợi ý cửa hàng từ bản ghi thực tế.
- Chăm sóc CRUD, chi phí tùy chọn bằng số nguyên VNĐ (thuê nhân công, máy bay xịt…), tổng chi phí theo bộ lọc; đổi trạng thái nhanh, điền ngày hoàn thành, xác nhận mở lại và xóa ngày; quá hạn theo ngày Việt Nam, sắp xếp ngày dự kiến mới nhất trước trên cả bảng và card, không chia thứ tự theo trạng thái. Bản ghi chưa có chi phí được đọc là 0, không cần migration.
- Upload nhiều ảnh/camera/preview/progress/retry/remove; resize lựa chọn 1280/1600/1920px trước upload theo kỹ thuật Product; WebP 0.85, fallback an toàn; gallery fullscreen/zoom/swipe/phím mũi tên/Escape.
- API server validation, owner/admin, bảo vệ ghi cross-site, version conflict, ID ổn định cho create retry, ảnh riêng tư và registry cleanup bền vững.
- Loading cho tới khi hoàn tất kiểm tra auth/quyền Farm; cổng vào bằng tài khoản hoặc mã xem 4 số. Mã lưu bcrypt trong cấu hình server, phiên xem 12 giờ qua cookie HttpOnly; mọi thao tác ghi bị chặn tại API/service và ẩn trên giao diện. Tài khoản quản lý có nút Đổi mã xem; thay mã vô hiệu hóa toàn bộ phiên xem cũ.
- Loading/empty/error/retry/toast, xác nhận xóa và bỏ form chưa lưu. Toast một dòng cao 40px ở góc dưới phải, trượt lên khi hiện/trượt xuống khi đóng; tự ẩn sau 3,5 giây (lỗi 6,5 giây) hoặc bấm nút đóng. Mobile đặt trên nút Thêm; thông báo dài dùng dấu ba chấm, hỗ trợ giảm chuyển động. Không tạo kho, mùa vụ, danh mục vật tư/nhà cung cấp, thu hoạch hoặc báo cáo lợi nhuận.

## Thay đổi dữ liệu thật được yêu cầu

Trên project `fir-crud-restapi-275fd`, đã dry-run rồi xóa `shopbebangcom/farm/workspaces` bằng script giới hạn đường dẫn. Workspace cũ `khang1990-farm` chứa 1 garden, 1 member, 1 operation. Sau khi xóa, kiểm tra `verifiedRemaining: 0`.

Đã tạo hai vườn mặc định rỗng với owner là tài khoản chủ cũ bằng `farm-bootstrap.cjs`. Không seed vật tư/chăm sóc mẫu vào production. Không đổi user, auth session, Product, Order, Game hoặc Exam.

Rules live đã đọc qua Firebase Rules API: deny read/write client theo mặc định. Không cần triển khai Rules mới. Dữ liệu MVP dùng cùng Firestore hiện có, các collection farms/materials/care/slugs/drafts/images trong namespace Farm. Không có Prisma migration.

## File tạo mới

- Routes: `src/app/farm/page.tsx`, `loading.tsx`, `[slug]/layout.tsx`, `[slug]/page.tsx`, `[slug]/vat-tu/page.tsx`, `[slug]/cham-soc/page.tsx`.
- Domain: `src/modules/farm/domain.ts`, `schemas.ts`, `fixtures.ts`, `image-processing.ts`.
- Components: `FarmHome.tsx`, `FarmGardenLayout.tsx`, `FarmRecords.tsx`, `FarmForms.tsx`, `FarmImages.tsx`, `shared.tsx`, `farm.css` trong `src/modules/farm/components/`.
- Server: `src/modules/farm/server/service.ts`, `images.ts`, `http.ts`.
- Scripts: `farm-reset-legacy.cjs`, `farm-bootstrap.cjs`, `farm-cleanup-images.cjs`, `farm-audit-rules.cjs`, `test-farm-http.cjs`, `test-farm-browser.cjs`, `test-farm-live-images.cjs`, `lib/farm-test-db.cjs` trong `scripts/`.
- Hợp đồng mới: `docs/farm/api.md`; Postman collection `postman/collections/farm-mvp/.resources/definition.yaml` và ba file `.request.yaml`. Hai tài liệu README/implementation hiện có được viết lại.

## File chỉnh sửa/thay thế/xóa

- Thay thế module Farm cũ: `types.ts`, `hooks/api.ts`, `server/context.ts`, hai API route Farm, `app/farm/layout.tsx`, script seed và hai script kiểm tra Farm.
- Xóa catch-all page cũ, các component/form/config ERP, domain money/inventory, schemas/records và server records/g1/g2/g3.
- Xóa brief ERP cũ `codex-shopbebang-farm.md` và OpenAPI cũ, thay bằng hợp đồng MVP; viết lại tài liệu Farm.
- `src/app/robots.ts`: chặn crawler Farm; `next.config.mjs`: redirect slug sang tab Chăm sóc; `package.json`: lệnh vận hành/kiểm tra Farm mới.
- Tái sử dụng SiteShell, auth và Product image utility, không sửa code các phần này.

## Kiểm tra và giới hạn bằng chứng

Kết quả kiểm tra cuối được cập nhật sau build/browser cuối. Các vòng đã chạy:

- 7 nhóm domain/schema tests đạt: số tiền mẫu 7.110.000đ / 4.160.000đ / 0đ / 2.950.000đ, PARTIAL, ngày/timezone, sắp xếp/lọc, payload injection.
- 8 nhóm service/HTTP tests đạt với Firestore double: quyền, vườn độc lập, archive, slug/version, retry, cập nhật/xóa, trạng thái chăm sóc, ảnh đúng binding, cleanup lỗi và upload MIME.
- Chrome desktop 1440px, mobile 390px, tablet 768px: UI thao tác thật, API fixtures; tạo vật tư rồi reload, trạng thái nhanh, mở lại/xóa/bỏ form có xác nhận, vườn rỗng độc lập, gallery zoom/Escape, không tràn ngang. Tạo/sửa vườn, slug tự sinh, đổi slug đổi route, archive/hiện vườn lưu trữ, retry lỗi tải dữ liệu và retry upload đều đạt. Ảnh 2400×1200 đã chuyển WebP 1280×640 trước XMLHttpRequest.
- HTTP live trên Next production: 5 API dữ liệu/ảnh đều từ chối chưa đăng nhập (401, no-store), mutation khác origin bị chặn (403), trang noindex, slug redirect HTTP 307 và sitemap không chứa Farm đều đạt.
- Product catalog: 14 đạt, 1 emulator test bỏ qua; combo: 5 đạt; Order/cart, Cloudinary URL, short-link: đạt.
- Game progress: 25 đạt; đề Toán 1 và Tiếng Anh 1: mỗi bộ 1000 seed / 30000 câu đạt. Bộ Trạng Nguyên lỗi sẵn có ở `tag-name sheet width must match its manifest`: test đọc header theo PNG trong khi asset hiện có là WebP (đọc ra 167772160 thay vì 1536). File test/game/asset này không có diff trong tác vụ Farm.
- Cloudinary live: dùng PNG màu trơn sinh từ mã, upload 2400×1200 được server resize thành 1920×960; proxy ảnh gốc/thumbnail đạt, URL Cloudinary không chữ ký bị từ chối 401. Đã xóa ảnh thử và registry sau test, không tạo record vật tư/chăm sóc.
- Typecheck đạt; lint Farm không warning. Lint toàn repo còn warning sẵn có trong Game/Exam/AuthMenu; không có lỗi mới từ Farm.
- Production build cuối sau bổ sung cờ khởi tạo mặc định: **đạt, exit 0** (220 static pages). Log tại `node_modules/.cache/farm-build.log`. `npm run typecheck` và lint riêng Farm của mã cuối cũng đạt, không warning từ Farm.

Postman CLI bị lỗi registry managed Private Cloud manifest ngay lúc khởi động; `postman status` và collection lint không chạy được, chưa chạy init/run/search/context graph. Chưa xác minh consumer ngoài repository bằng Postman. Collection và API contract được lưu cục bộ; cả 4 YAML đã parse và script assertions đã kiểm tra cú pháp JavaScript, không thay thế Postman lint/run. Không thay provider hay cài thêm thư viện.

Không có emulator local trong môi trường này. Kiểm thử service không chứng minh toàn bộ hành vi của emulator; browser fixtures không chứng minh toàn bộ CRUD với auth/Firestore live. Thao tác chụp camera/HEIC, orientation từ thiết bị iOS thật, mạng chập chờn và swipe trên điện thoại thật vẫn cần kiểm tra trên thiết bị. JPEG/PNG/WebP được hỗ trợ; HEIC không được chấp nhận. Tác vụ cleanup được cung cấp dưới dạng lệnh vận hành, chưa tự lên lịch.

## Quyết định triển khai

Giữ convention module `src/modules/farm/` và namespace Firestore của repository thay vì tạo database khác. Ảnh đi qua proxy riêng tư để tránh public hóa đơn; dùng Cloudinary authenticated cho cả ảnh gốc/thumbnail theo [tài liệu Cloudinary](https://cloudinary.com/documentation/control_access_to_media). Dữ liệu cũ được xóa theo yêu cầu bổ sung, thay cho điều khoản giữ lịch sử trong brief ban đầu. Seed mẫu chỉ cho development/emulator; bootstrap production chỉ tạo hai vườn rỗng.

## Sửa lỗi cuộn form

Tách vùng cuộn `.dialog-body` thành div bọc fieldset, đổi form từ `display: contents` thành flex column có `min-height: 0`. Header/footer giữ nguyên vị trí; nội dung dài cuộn độc lập, không tràn xuống dưới Hủy/Lưu. Áp dụng chung cho form vườn, vật tư và chăm sóc.

Chrome với API fixtures trên Next dev đã kiểm tra cuộn bằng wheel, chạm tới trường cuối và footer không che nội dung: vật tư ở desktop/tablet/mobile, chăm sóc có 1 và 10 ảnh, form vườn trên mobile (9 trường hợp). Toàn bộ luồng browser trước đó cũng đạt. `npm run typecheck` và lint riêng Farm đạt. Bản sửa giao diện này chưa chạy lại production build hoặc thử trên điện thoại thật.

## Tab mặc định và chi phí chăm sóc

Chăm sóc đứng trước Vật tư NN và mở khi chọn vườn hoặc truy cập `/farm/{slug}`. Hai tab dùng chữ 16px, chiều rộng tối thiểu 140px; `.farm-tabs` có padding ngang 24px và gap 24px (mobile giữ padding 12px, gap 8px). Form chăm sóc có chi phí tùy chọn; để trống lưu 0. Bảng/card hiển thị chi phí và phần tổng hợp cộng theo bộ lọc. Đổi trạng thái hoặc PATCH từ phiên bản cũ không truyền chi phí vẫn giữ số tiền đã lưu.

Kiểm tra bổ sung: 7 nhóm domain/schema và 9 nhóm service/HTTP với Firestore double đạt, gồm chi phí hợp lệ/không hợp lệ, thêm/sửa/xóa, tổng theo trạng thái và bản ghi cũ chưa có trường này. Chrome với API fixtures đạt các luồng trên desktop/mobile/tablet, xác nhận thứ tự tab, mặc định Chăm sóc, font 18px/rộng 140px, nhập 1.500.000đ và hiển thị ở card/tổng; cuộn form có trường mới vẫn đạt. HTTP trên Next dev xác nhận redirect mới và bảo vệ endpoint; lint Farm đạt. Chưa chạy lại production build hoặc ghi chi phí thử vào Firestore live cho thay đổi này.

## Auth và mã xem có thể thay đổi

Thêm `/api/farm/access` GET/POST/PATCH/DELETE và `server/viewer.ts`; cookie phiên xem có phạm vi `/api/farm`, Secure ở production, HttpOnly và SameSite=Lax. Mã và token không nằm trong Git hoặc phản hồi API. Cấu hình lưu tại `settings/viewerAccess`, token hash tại `viewerSessions`, giới hạn nhập mã tại `viewerRateLimits`; tất cả trong namespace Farm. Mã có 4 số, hỗ trợ số 0 đầu. Khởi tạo mã ban đầu theo yêu cầu bằng script chỉ ghi cấu hình đã hash; các vườn/bản ghi không đổi.

Tài khoản được quyền tạo vườn có thể đổi mã chung trong giao diện. Mỗi lần đổi tạo version mới, vô hiệu hóa các phiên xem cũ. Cookie xem còn tồn tại luôn ưu tiên quyền xem, kể cả khi có phiên admin; cookie hết hạn/thu hồi không tự nâng quyền sang admin. Người xem có thể thoát để dùng tài khoản quản lý. Trình duyệt chờ cả auth hiện hữu và endpoint kiểm tra quyền trước khi dựng cổng vào; lỗi kiểm tra có nút thử lại.

Kiểm tra sau thay đổi: 7 nhóm domain/schema và 12 nhóm service/HTTP với Firestore double đạt. Nhóm mới gồm mọi route ghi bị từ chối kể cả khi có admin, xem ảnh, cookie HttpOnly, mã sai/malformed, mã bắt đầu bằng 0, đổi mã/thu hồi/hết hạn/tampering, chặn cross-site, giới hạn 5 lần/IP/15 phút kể cả request song song. Chrome desktop/mobile/tablet dùng API fixtures đạt toàn bộ luồng cũ và mới: chờ auth và quyền bị trì hoãn, đổi mã, mã sai/đúng, lọc/tải lại khi chỉ xem, không hiện nút ghi, hết hạn/thoát trở lại cổng. Typecheck và lint riêng Farm đạt.

HTTP thật trên Next dev dùng Firestore/Cloudinary hiện hữu xác nhận 2 vườn, dữ liệu vật tư/chăm sóc, 1 thumbnail ảnh và 14 route ghi trả 403 READ_ONLY. Script chỉ tạo phiên xem thử và thu hồi trong finally; không ghi/xóa bản ghi vườn hoặc ảnh. Live smoke chưa đăng nhập/cross-site/noindex/redirect/sitemap cũng đạt. Không kiểm tra việc đổi mã từ tài khoản quản lý live để tránh thay mã người dùng vừa chọn; nghiệp vụ này đã kiểm tra qua HTTP dispatcher thật với Firestore double và thao tác UI fixtures.

Production build của thay đổi auth/mã xem đạt (exit 0); log tại `node_modules/.cache/farm-viewer-build.log`. Chỉ còn các warning có sẵn ở Game/Exam/AuthMenu/Browserslist, không có warning Farm. Đã khôi phục tsconfig sau khi Next thêm include cho thư mục build kiểm tra. Collection Postman hiện có 6 YAML: parse được và assertions JavaScript hợp lệ; vẫn chưa chạy schema lint/collection run do lỗi managed CLI đã ghi ở trên. Không triển khai production từ tác vụ này; chỉ cấu hình mã xem ban đầu trong Firestore theo yêu cầu.
