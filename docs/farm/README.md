# Farm MVP

Module quản lý vườn dùng Next.js App Router, authentication hiện hữu, Firebase Admin/Firestore, TanStack Query, Zod và Cloudinary đang có trong dự án. Không cài thêm thư viện, không dùng Prisma cho dữ liệu Farm.

## Sử dụng

- `/farm`: danh sách vườn, thêm/sửa, bật/tắt hoạt động. Hai vườn mặc định là Vườn 7 Hùng và Vườn Xuân Hiệp.
- `/farm/[slug]`: chuyển sang `/farm/[slug]/cham-soc`. Chăm sóc là tab đầu tiên và mở mặc định khi chọn vườn; cả hai tab dùng chữ 16px và vùng bấm rộng hơn.
- `/farm/[slug]/vat-tu`: mỗi lần mua là một bản ghi; nhập số tiền nguyên VNĐ, nội dung nhiều dòng, cửa hàng, trạng thái thanh toán và ảnh.
- `/farm/[slug]/cham-soc`: lịch/nhật ký, ngày dự kiến mới nhất trước, tình trạng nhanh, ngày hoàn thành, quá hạn theo Asia/Ho_Chi_Minh. Chi phí (VNĐ) không bắt buộc cho mỗi lần chăm sóc, ví dụ thuê nhân công/máy bay xịt; tổng chi phí tính theo bộ lọc. Bản ghi cũ chưa có chi phí được hiểu là 0, không cần migration.

Desktop dùng bảng; tablet/mobile dùng card. Form mobile toàn màn hình. Các tổng tính theo bộ lọc hiện tại. UNKNOWN được hiển thị riêng và không tính vào công nợ đã xác nhận.

Khi vào route, màn hình loading vườn được giữ cho tới khi kiểm tra xong phiên đăng nhập và quyền Farm. Người chưa có quyền thấy hai lối vào: tài khoản quản lý hoặc mã xem 4 số. Vào bằng mã xem được các vườn, vật tư, chăm sóc, số tổng hợp và ảnh, có thể lọc/tải lại nhưng không thêm/sửa/xóa, upload hoặc đổi trạng thái. Tài khoản quản lý dùng nút **Đổi mã xem** trên thanh đầu trang để thay mã; không cần sửa mã nguồn. Đổi mã kết thúc hiệu lực của mọi phiên xem cũ. Phiên xem kéo dài tối đa 12 giờ và có nút thoát riêng.

## Dữ liệu và phân quyền

```text
shopbebangcom/farm/farms/{farmId}
shopbebangcom/farm/farms/{farmId}/materials/{recordId}
shopbebangcom/farm/farms/{farmId}/care/{recordId}
shopbebangcom/farm/slugs/{slug}
shopbebangcom/farm/drafts/{farmId}
shopbebangcom/farm/images/{imageId}
shopbebangcom/farm/settings/viewerAccess
shopbebangcom/farm/viewerSessions/{tokenHash}
shopbebangcom/farm/viewerRateLimits/{ipHash}
```

Admin truy cập các vườn; tài khoản owner chỉ truy cập vườn có ownerId tương ứng. Mọi API, kể cả xem/tải/xóa ảnh, kiểm tra quyền tại server. Không chấp nhận ownerId/farmId từ payload ghi. PATCH/DELETE cần version hiện hành, tránh ghi đè giữa các tab. Slug được giữ unique bằng transaction. Vườn chỉ archive, không xóa cứng.

Mã xem dùng bcrypt, token phiên xem ngẫu nhiên chỉ lưu hash; cookie HttpOnly/SameSite=Lax/Secure ở production, chỉ gửi tới `/api/farm`. Có cookie phiên xem thì chỉ được quyền xem, kể cả khi cùng trình duyệt đang đăng nhập admin; phiên xem hết hạn/đã thu hồi không tự chuyển thành quyền quản lý. Toàn bộ API ghi trả 403 READ_ONLY cho viewer, kiểm tra cả ở dispatcher và các hàm service ghi. Nhập mã giới hạn 5 lượt/IP/15 phút bằng transaction Firestore. Mã xem không cấp quyền cho Product/Order/Game/Auth hoặc route khác.

Không có Firestore client SDK. Rules đang triển khai đã được audit: deny read/write cho client trên toàn bộ nhánh này, Firebase Admin thực hiện truy cập có kiểm tra quyền tại API. Không thay Rules live vì cấu hình hiện có đã bảo vệ dữ liệu và không cần tác động module khác. Có thể kiểm tra lại bằng `node scripts/farm-audit-rules.cjs`. Không đưa farm vào sitemap; metadata noindex/nofollow và robots.txt chặn Farm.

Document namespace `shopbebangcom/farm` giữ cờ `defaultFarmsInitialized`: chỉ khởi tạo mặc định một lần; đổi tên/slug hoặc archive không làm xuất hiện lại vườn mặc định cũ.

Ngày nghiệp vụ lưu YYYY-MM-DD; timestamps UTC ISO từ server. Không tạo index tổng hợp mới: các truy vấn Firestore dùng farmId qua đường dẫn, ownerId hoặc một trường cleanupAfter; lọc/sắp xếp bản ghi tại service phù hợp quy mô MVP.

## Cấu hình

Tái sử dụng biến server hiện có:

```text
FIREBASE_PROJECT_ID
FIREBASE_CLIENT_EMAIL
FIREBASE_PRIVATE_KEY
CLOUDINARY_CLOUD_NAME
CLOUDINARY_API_KEY
CLOUDINARY_API_SECRET
```

Không dùng tiền tố NEXT_PUBLIC cho credentials. Không còn cần FARM_WORKSPACE_ID. Tùy chọn FARM_OWNER_IDS là danh sách ID tài khoản cách nhau bằng dấu phẩy, dùng để cấp khả năng tạo vườn đầu tiên cho người chưa sở hữu vườn; nó không cấp quyền đọc vườn của người khác. Chủ đã có vườn không cần biến này.

Khởi tạo mã xem ở server (mã không được commit hoặc in ra console): đặt biến tạm `FARM_VIEW_CODE` gồm 4 số rồi chạy `node scripts/farm-set-view-code.cjs --project-id PROJECT_ID` để dry-run; thêm `--apply` để lưu. Sau khởi tạo, quản lý đổi trực tiếp qua **Đổi mã xem**. Không đặt mã vào biến NEXT_PUBLIC. Document phiên xem/giới hạn có `expiresAt` UTC ISO để vận hành dọn bản ghi hết hạn; việc từ chối phiên hết hạn được kiểm tra trực tiếp mỗi request, không phụ thuộc tác vụ dọn.

Khởi tạo hai vườn **rỗng** cho một tài khoản đang hoạt động (dry-run mặc định):

```powershell
npm run farm:bootstrap -- --owner-id USER_ID --project-id PROJECT_ID
npm run farm:bootstrap -- --owner-id USER_ID --project-id PROJECT_ID --apply
```

Không có schema migration hoặc chuyển đổi số liệu từ ERP cũ. Theo yêu cầu mới, dữ liệu cũ đã được xóa; xem bằng chứng trong implementation.md. Script `farm-reset-legacy.cjs` chỉ thao tác nhánh cố định `shopbebangcom/farm/workspaces`, không xóa các collection MVP mới hoặc dữ liệu module khác.

## Ảnh và resize trước upload

Tái sử dụng `prepareProductImage` của form Product, với maxEdge mặc định 1920 và quality 0.85. Có lựa chọn cạnh dài 1280/1600/1920px trước khi chọn/chụp ảnh. Giữ tỷ lệ, xử lý orientation, không crop; fallback canvas JPEG/PNG nếu thiếu ImageBitmap/WebP. Không giảm chất lượng lặp lại để ép hóa đơn xuống dung lượng khó đọc. Hiển thị preview và dung lượng trước/sau resize, progress từng ảnh, thử lại, xóa ảnh; tối đa 10 ảnh/bản ghi, 1 ảnh cover. Browser nhận JPEG/PNG/WebP tối đa 5 MB/file.

Cloudinary tải server-side bằng delivery type `authenticated`, giữ API secret trên server; server cũng giới hạn cạnh dài 1920px. URL lưu trong record trỏ đến API nội bộ có kiểm tra phiên/quyền, không trả URL Cloudinary có chữ ký về browser. Thumbnail được tạo 160px; ảnh gốc chỉ tải khi mở gallery. Cloudinary [authenticated delivery bảo vệ cả ảnh gốc và ảnh biến đổi](https://cloudinary.com/documentation/control_access_to_media).

```text
shopbebang/farm/{farmId}/cover/{imageId}
shopbebang/farm/{farmId}/materials/{recordId}/{imageId}
shopbebang/farm/{farmId}/care/{recordId}/{imageId}
```

Ảnh có ID bản ghi ổn định trước upload. Registry lưu trạng thái uploading/pending/attached/deleting trước khi liên hệ Cloudinary. Chỉ ảnh đúng vườn/loại/bản ghi mới được gắn. Ảnh cũ chỉ chuyển sang hàng dọn sau transaction lưu thành công; hủy form chỉ dọn ảnh mới. Lỗi cleanup được log theo imageId và giữ registry để thử lại. Upload bỏ dở quá 24 giờ cũng được xử lý bởi script:

```powershell
npm run farm:cleanup-images
npm run farm:cleanup-images -- --project-id PROJECT_ID --apply
```

Script mặc định dry-run, kiểm tra lại registry và bản ghi sở hữu trước khi xóa; không xóa ảnh đã gắn. Không tạo lịch chạy tự động; vận hành chủ động chạy khi cần. Các draft vườn bỏ dở có thể dọn sau khi dọn ảnh.

## Dữ liệu development và kiểm tra

`src/modules/farm/fixtures.ts` chứa đúng dữ liệu mẫu trong yêu cầu, không có URL ảnh giả. Seed chỉ chấp nhận Firestore Emulator local và project `demo-*`/`farm-test-*`, không fallback sang project production. Chạy nhiều lần không ghi đè hoặc tạo trùng:

```powershell
$env:FIRESTORE_EMULATOR_HOST='127.0.0.1:8080'
$env:FARM_TEST_FIREBASE_PROJECT_ID='demo-farm'
npm run farm:init -- --owner-id DEVELOPMENT_AUTH_USER_ID
```

Lệnh kiểm tra:

```text
npm run test:farm
npm run test:farm:integration
npm run typecheck
npm run lint
npm run build
```

`test:farm:integration` chạy service/HTTP dispatcher thật với Firestore double có commit nguyên tử; đây không phải kiểm thử emulator/live Firebase.

Kiểm tra HTTP/browser dùng Next production tại 3040 và Chrome headless với profile riêng/debugging port 9359:

```text
node node_modules/next/dist/bin/next start --port 3040
npm run test:farm:http
npm run test:farm:browser
```

Browser intercept auth/Farm API bằng fixtures, kiểm tra giao diện Next thật và thao tác resize WebP thật; không ghi dữ liệu nghiệp vụ production. Ảnh chụp và kết quả nằm tại `node_modules/.cache/farm-browser/`. Có thể đổi FARM_BROWSER_URL/FARM_CDP_URL.

Collection Postman v3 tại `postman/collections/farm-mvp/` lưu các request kiểm tra chưa đăng nhập/cross-site; Postman CLI hiện bị lỗi managed Private Cloud manifest, chưa lint/run được collection.

`scripts/test-farm-viewer-http.cjs` kiểm tra API thật bằng `FARM_TEST_VIEW_CODE`, tạo một phiên xem rồi thu hồi trong finally; kiểm tra danh sách/số liệu/ảnh và từ chối 14 route ghi, không chỉnh dữ liệu vườn. Mặc định dùng `http://localhost:3040`, đổi qua `FARM_HTTP_URL`. Không đưa mã hoặc cookie vào file test/collection; `viewerSession` của request Postman chỉ được điền ở runtime.

Kiểm tra Cloudinary thật tùy chọn dùng `scripts/test-farm-live-images.cjs --run --project-id PROJECT_ID --owner-id OWNER_ID`. Script chỉ sinh một PNG màu trơn từ mã, thử upload/proxy/thumbnail/từ chối URL không chữ ký, rồi dọn ảnh tạm; không đọc file người dùng hoặc tạo bản ghi vật tư/chăm sóc.
