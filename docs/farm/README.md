# Nhật ký vườn · vận hành và cấu hình

## Môi trường

Farm dùng Next.js App Router hiện có, `AuthProvider`, Firebase Admin, TanStack Query, Zod và Firestore. Không có cơ sở dữ liệu riêng hoặc nguồn dữ liệu localStorage. Dữ liệu chỉ nằm dưới `shopbebangcom/farm/workspaces/{FARM_WORKSPACE_ID}`; không dùng collection sản phẩm, đơn hàng, game hoặc kho shop.

Biến server cần có (không đặt tiền tố `NEXT_PUBLIC_`):

```dotenv
FARM_WORKSPACE_ID=orchard-household-id
FIREBASE_PROJECT_ID=your-firebase-project-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk@example.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----\\n"
```

`FARM_WORKSPACE_ID` là ID Firestore dạng chữ/số/gạch ngang/gạch dưới. Firebase Admin cần quyền đọc/ghi Firestore ở project đã chọn. Nếu thiếu biến farm, các route shop vẫn hoạt động; trang farm báo chưa được cấu hình.

## Tạo hộ và chủ vườn đầu tiên

1. Xác nhận `FIREBASE_PROJECT_ID` trỏ tới project cần dùng và đặt `FARM_WORKSPACE_ID`.
2. Chạy dry-run (không ghi):

   ```bash
   npm run farm:init -- --owner-id USER_ID --project-id your-firebase-project-id
   ```

   Có thể thêm `--workspace-id ID`; nếu bỏ qua, script dùng `FARM_WORKSPACE_ID`. Script xác nhận tài khoản có `status: active`, workspace chưa có và chưa có OWNER. Chạy lại với đúng OWNER đã được tạo là thao tác không đổi dữ liệu.
3. Chỉ sau khi đọc lại project, workspace và ID tài khoản, thêm `--apply` để tạo workspace và thành viên OWNER trong một transaction:

   ```bash
   npm run farm:init -- --owner-id USER_ID --project-id your-firebase-project-id --apply
   ```

Không chạy lệnh `--apply` với production trong tác vụ triển khai code. Script không đổi vai trò, không ghi đè workspace và không xóa dữ liệu. Để mời người khác, vào `/farm/settings/members`, nhập chính xác ID hoặc username rồi chọn OWNER, EDITOR hoặc VIEWER. Nhân công trong danh mục `/farm/labor` không phải tài khoản đăng nhập.

## Quyền riêng tư và thành viên

- OWNER xem, ghi, quản lý thành viên, điều chỉnh kho, đảo chứng từ và mở lại vụ. EDITOR xem và ghi nghiệp vụ. VIEWER chỉ xem.
- Mỗi API và truy vấn server kiểm tra phiên đăng nhập hiện hữu, workspace đang hoạt động, member đang hoạt động và quyền. Client không được chọn workspace hay tự ghi tổng tiền, tồn, sản lượng bán, thanh toán hoặc trạng thái.
- Không có Firestore Rules trong repository; `firebase.json` chỉ khai báo indexes và Storage Rules. Trước khi đưa lên môi trường dùng thật, người quản lý Firebase phải đối chiếu Rules trong Console, xác nhận không có wildcard cho phép client đọc/ghi `shopbebangcom/farm/**`. Mọi truy cập của ứng dụng hiện qua Firebase Admin sau khi kiểm tra quyền.
- Ảnh đính kèm chưa bật vì chưa có chính sách upload riêng tư cho farm. Form nghiệp vụ không yêu cầu ảnh và không gửi ảnh/base64 lên Firestore.
- Route `/farm` không index; shell shop, chat bán hàng và Google Analytics pageview/query riêng tư được tách khỏi farm.

## Firestore và nghiệp vụ

Subcollections trực tiếp của workspace gồm `members`, `gardens`, `tasks`, `taskEvents`, `careLogs`, `supplies`, `suppliers`, `purchases`, `stockLots`, `stockMovements`, `seasons`, `seasonEvents`, `workers`, `laborEntries`, `expenses`, `harvests`, `buyers`, `sales`, `payments` và `operations`.

- Ngày lịch là `YYYY-MM-DD` theo `Asia/Ho_Chi_Minh`; thời điểm thực hiện là Firestore Timestamp. Lọc ngày kết thúc dùng đầu ngày kế tiếp, không phụ thuộc UTC của trình duyệt.
- Số tiền là số nguyên đồng VND; khối lượng tồn dùng đơn vị gốc nguyên, thu hoạch/bán lưu gram. Form thu hoạch và bán nhập kg và đổi sang gram trước khi gửi. Đơn giá và số tiền dòng do server tính, làm tròn một lần.
- Lô vật tư dùng giá trị còn lại sau từng lần xuất; xuất kho chọn lô cụ thể hoặc FEFO. Lô thiếu giá được giữ là chưa biết, không giả làm 0 đồng. Kiểm kê giảm tồn yêu cầu chọn lô và ghi lý do.
- Nháp phiếu nhập không làm thay đổi kho/công nợ; ghi sổ mới tạo lô và thẻ kho. Hủy phiếu nhập chỉ được nếu chưa thanh toán, chưa sử dụng hoặc kiểm kê lô. Nhật ký và phiếu bán có luồng đảo riêng; nếu đã có giao dịch thu/chi, đảo thanh toán trước.
- Mỗi lệnh ghi gửi `requestId` UUID và dùng transaction/idempotency. Khi lỗi mạng, chỉ gửi lại cùng requestId cho cùng nội dung; nội dung khác cùng ID bị từ chối.
- Chứng từ có version để phát hiện hai người cùng sửa. Các thay đổi ảnh hưởng số liệu không cho sửa trực tiếp; OWNER cần đảo có lý do và tạo chứng từ đúng.

## API và chỉ mục

Hợp đồng máy đọc tại [api.openapi.yaml](./api.openapi.yaml). Route handlers nằm dưới `/api/farm`; dữ liệu cá nhân có `Cache-Control: private, no-store`. Mọi POST/PATCH/DELETE dùng `rejectCrossSiteMutation`. Các lệnh nghiệp vụ gồm ghi hoàn thành task, hủy log, ghi sổ/hủy phiếu nhập, điều chỉnh kho, chốt/mở vụ, thu hoạch, bán/hủy bán, thanh toán/đảo thanh toán, và quản lý thành viên.

Các composite indexes Farm nằm trong `firestore.indexes.json`, gồm tổng quan/lọc theo vườn, vật tư, lịch/nhật ký, kho, vụ, bán hàng, nhân công, chi phí và thu hoạch. Project đích cần áp dụng file này; nếu Firestore báo `The query requires an index`, truy vấn đó sẽ tiếp tục lỗi cho tới khi index tương ứng ở trạng thái `READY`. Bổ sung mọi index tạo thủ công từ console vào file để giữ cấu hình Git đồng bộ. Lệnh vận hành là `firebase deploy --only firestore:indexes --project PROJECT_ID`; không chạy lệnh này trong bước phát triển nếu chưa xác nhận project đích. Các truy vấn tra cứu phiếu, vụ, thanh toán, lô và báo cáo vẫn cần kiểm tra trên emulator với dữ liệu đại diện.

## Chạy và kiểm tra

```bash
npm run dev
npm run typecheck
npm run test:farm
npm run test:farm:integration
```

`test:farm:integration` chỉ chạy khi có Firestore Emulator tại `FIRESTORE_EMULATOR_HOST` và `FARM_TEST_FIREBASE_PROJECT_ID` có tiền tố `demo-` hoặc `farm-test-`. Lệnh cố ý không dùng `FIREBASE_PROJECT_ID` để tránh chạm project cấu hình thật. Khi emulator không được cấu hình, lệnh báo SKIP.

## Checklist trước triển khai

- [ ] Đặt Firebase Admin credentials server-side và `FARM_WORKSPACE_ID` cho project đích; chạy dry-run, sau đó khởi tạo hộ có chủ được xác nhận riêng.
- [ ] Đối chiếu Firestore Rules trên Console để chặn client truy cập trực tiếp nhánh farm.
- [ ] Áp dụng indexes trong môi trường đúng sau khi xác nhận truy vấn.
- [ ] Chạy test emulator quyền OWNER/EDITOR/VIEWER, giao dịch đồng thời, xuất kho nhiều lô, bán và thanh toán cạnh tranh, đảo chứng từ và báo cáo.
- [ ] Kiểm tra giao diện ở 360 px, 390 px và desktop, gồm đăng nhập/refresh, bàn phím mobile, empty/error và vai trò chỉ xem.
- [ ] Chưa bật upload ảnh; cần thiết kế Storage Rules riêng nếu muốn bật.
- [ ] Không có dữ liệu production hoặc migration nào được ghi trong quá trình triển khai code này.


