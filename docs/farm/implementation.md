# Nhật ký triển khai Farm

Phạm vi thực hiện theo `codex-shopbebang-farm.md`. Farm nằm độc lập trong `src/modules/farm`, route/API riêng và dữ liệu dưới `shopbebangcom/farm/workspaces/{FARM_WORKSPACE_ID}`. Không deploy, không khởi tạo workspace và không ghi dữ liệu production.

## Trạng thái

- [x] Đọc tài liệu farm, hướng dẫn repo, trạng thái Git và kiến trúc hiện tại: auth, Firebase Admin, TanStack Query, routing, shell, analytics, short links, indexes, scripts và thư viện.
- [x] Giai đoạn 1 — nhật ký vườn: workspace/member guard và role; vườn, lịch chăm sóc, nhật ký, hoàn thành lịch cùng transaction, nhắc lịch, sự kiện, archive/delete policy, ghi chú, bộ lọc, cursor list, overview, thành viên và giao diện mobile-first.
- [x] Giai đoạn 2 — kho: vật tư/đại lý, phiếu nháp và ghi sổ, hóa đơn, lot snapshot, FEFO/chọn lô, giá vốn còn lại, xuất kho từ nhật ký, thẻ kho, kiểm kê có lý do, tồn thấp/hạn dùng/dự báo, đảo bút toán và truy vết.
- [x] Giai đoạn 3 — kinh tế vườn: vụ mùa và chốt/mở lại, nhân công/chi phí, thu hoạch nhiều hạng, bán hàng và tồn sản lượng, thanh toán một phần/đảo, công nợ, báo cáo theo kỳ/vườn/vụ và truy tới chứng từ.
- [x] Phân quyền OWNER/EDITOR/VIEWER, kiểm tra dữ liệu bằng Zod, số tiền VND nguyên, kiểm soát version/idempotency và các nghiệp vụ liên quan trong Firestore transaction.
- [x] Tách shell farm, metadata noindex, cache private/no-store, loại pageview/query khỏi Google Analytics, dành riêng/chặn short link farm; giữ các route shop/game hiện tại.
- [x] Script khởi tạo mặc định dry-run, tài liệu vận hành/API, composite indexes và kiểm tra độc lập.

## File chính

- `src/modules/farm/`: types, schemas, domain, server services, TanStack hooks, component và cấu hình.
- `src/app/farm/`, `src/app/api/farm/`: route giao diện và API.
- `scripts/farm-init.cjs`, `scripts/test-farm.cjs`, `scripts/test-farm-integration.cjs`.
- `docs/farm/README.md`, `docs/farm/api.openapi.yaml`.
- Tích hợp cần thiết: `SiteShell.tsx`, `GoogleAnalytics.tsx`, `tailwind.config.ts`, short links, `firestore.indexes.json`, `package.json`.

## Kiểm tra cuối

- `npm run typecheck`: PASS.
- `npm run test:farm`: PASS, 7/7.
- `npm run test:farm:integration`: SKIP an toàn do môi trường chưa đặt `FIRESTORE_EMULATOR_HOST` và `FARM_TEST_FIREBASE_PROJECT_ID`. Runner không fallback sang `FIREBASE_PROJECT_ID` hoặc credentials production.
- `npm run test:short-links`: PASS, 4/4.
- `npm run test:product-catalog`: PASS, 14 passed, 1 emulator test skipped.
- `npm run test:orders`: PASS cho unit checks; kiểm tra transaction của orders vẫn cần emulator/staging.
- `npm run test:game-me`: PASS, 25/25.
- `npm run lint`: PASS; chỉ có warning sẵn có ở một số file game, auth menu, reward shop, voice và nội dung bài thi không thuộc Farm.
- `npm run build`: PASS; Next.js compile, lint/type validation, thu thập dữ liệu trang, sinh static pages và build traces hoàn tất. Build có route `/farm`, `/farm/[...segments]`, `/api/farm` và `/api/farm/[...path]`.
- `node --check scripts/farm-init.cjs`, `node --check scripts/test-farm-integration.cjs`: PASS.
- JSON indexes và YAML OpenAPI parse thành công; `git diff --check` không phát hiện whitespace error (Git chỉ báo cảnh báo chuyển LF sang CRLF trên một số file Windows).

## Ghi chú deploy index

- Người dùng đã chạy Firebase CLI thủ công; lần chạy dừng với HTTP 400 do manifest chứa composite index một trường `stockLots.purchaseId`. Firestore đã có automatic single-field index cho truy vấn này, nên đã bỏ định nghĩa composite dư khỏi `firestore.indexes.json`; index `stockLots.supplyId + remainingQty` vẫn giữ cho truy vấn lọc lượng tồn.
- CLI cũng cảnh báo một index `products` có trên project nhưng thiếu trong manifest. Người dùng chọn Yes ở bước xóa; đã thêm lại định nghĩa index đó vào manifest để các lần đồng bộ sau giữ được index của website. Chưa xác minh trạng thái từ Firebase Console và không chạy deploy tiếp.

## Ghi chú giao diện

- Trạng thái tải dữ liệu nội dung Farm dùng icon vòng tròn quay, căn giữa khu vực chờ; trạng thái tải toàn trang ban đầu cũng dùng cùng kiểu hiển thị nhưng giữ chiều cao toàn màn hình.

## Cần cấu hình/kiểm tra trước khi vận hành

- Cấu hình `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` và `FARM_WORKSPACE_ID` ở server; không đưa secrets vào repository.
- Chạy `npm run farm:init -- --owner-id USER_ID --project-id PROJECT_ID` để xem dry-run. Chỉ chạy thêm `--apply` sau khi xác nhận project, workspace và tài khoản owner.
- Repo không có Firestore Rules. Đối chiếu Rules đang dùng trên Firebase để bảo đảm client không đọc/ghi trực tiếp nhánh Farm; API dùng Firebase Admin và kiểm tra thành viên/role ở server.
- Chưa có Storage Rules private nên chưa bật ảnh/tệp đính kèm.
- Emulator chưa được cấu hình, do đó transaction/API trên Firestore chưa được chạy end-to-end. Cần chạy `npm run test:farm:integration` với emulator cô lập.
- Chưa chơi thử trực tiếp trên trình duyệt/điện thoại; cần kiểm tra kích thước chạm, bố cục và luồng thao tác thực tế.
- Không chạy `farm:init --apply`, không deploy indexes/app, không ghi dữ liệu production.
