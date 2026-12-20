# Codex · Triển khai trọn bộ quản lý vườn cho Shop Bé Băng

Hãy mở repository `2026-shop-be-bang` đang làm việc và trực tiếp viết code hoàn chỉnh cho cả ba giai đoạn bên dưới. Người dùng chính là chủ nhiều vườn cam, thường nhập liệu bằng điện thoại khi đang ở vườn. Dùng tiếng Việt có dấu cho giao diện, thông báo lỗi và tài liệu vận hành.

## 0. Cách thực hiện

1. Đọc `AGENTS.md` và quy ước liên quan. Kiểm tra trạng thái Git, phiên bản thư viện, cấu trúc thư mục, auth, Firestore, routing, UI, cấu hình chỉ mục và bộ test. Giữ nguyên thay đổi chưa commit của người dùng. Ưu tiên source hiện có nếu khác mô tả trong tài liệu này.
2. Nêu kế hoạch ngắn rồi code ngay. Làm từng giai đoạn từ dữ liệu, nghiệp vụ, API đến màn hình và test. Xong giai đoạn nào thì chạy kiểm tra, sửa lỗi rồi tiếp tục ngay giai đoạn kế tiếp. Hoàn tất **cả 3** trong cùng nhiệm vụ. Tránh dừng ở bản phân tích, giao diện tĩnh, dữ liệu mock hoặc các trang giữ chỗ.
3. Tạo hoặc cập nhật `docs/farm/implementation.md` với checklist GĐ1–GĐ3, file đã làm, lệnh đã chạy, kết quả và việc còn lại. Khi tiếp tục một phiên đang dở, kiểm tra diff và checklist, làm tiếp phần thiếu. Không dựng lại phần đã chạy đúng.
4. Chỉ sửa trong phạm vi farm và các điểm tích hợp cần thiết. Giữ nguyên URL, dữ liệu và chức năng cũ của shop, sản phẩm, đơn hàng, admin, game, short link, demo và đăng nhập. Không tự deploy, push, ghi dữ liệu thật, đổi quyền thật, chạy migration production hay xóa dữ liệu. Test bằng dữ liệu cô lập. Không in secrets.
5. Khi thiếu cấu hình ngoài máy, hoàn tất những phần có thể kiểm thử cục bộ, ghi rõ bước còn thiếu và tiếp tục phần độc lập. Không giả báo một test đã chạy.

## 1. Tích hợp đúng với source Shop Bé Băng

Các điểm sau đã được đối chiếu với nhánh `main`. Kiểm tra lại trên nhánh đang mở trước khi sửa.

| Vị trí | Việc cần làm |
| --- | --- |
| `package.json`, `tsconfig.json` | Giữ Next.js 14.2.3 App Router, React 18, TypeScript strict và alias `@/` nếu vẫn đúng. Dùng Tailwind, Lucide, TanStack Query v5, Zod, Firebase Admin đã có. Không nâng cấp framework hoặc chuyển farm sang Prisma/MySQL. |
| `src/app/layout.tsx`, `src/app/providers.tsx` | Tận dụng `AuthProvider` và `QueryClientProvider` hiện có. Không tạo bộ provider hoặc phiên đăng nhập thứ hai. |
| `src/components/SiteShell.tsx` | Thêm nhánh trả về riêng `children` khi `pathname === '/farm'` hoặc `pathname.startsWith('/farm/')`, theo cách module demo đang làm. Ẩn header bán hàng, chat và footer shop cho farm. Tránh khớp nhầm `/farmers`. Không cần di chuyển các route shop. |
| `tailwind.config.ts` | Nếu đặt JSX trong `src/modules/farm`, thêm `./src/modules/farm/**/*.{js,ts,jsx,tsx,mdx}` vào `content` và giữ các glob cũ. Kiểm tra CSS sau production build. |
| `src/app/globals.css` | CSS hiện có quy tắc nền và font toàn cục. Dùng vùng bọc riêng cho farm, tránh đổi CSS toàn site. |
| `src/app/[shortCode]/route.ts`, `src/lib/short-links/code-format.ts`, `src/lib/short-links/rules.ts` | Thêm `farm` vào `RESERVED_SHORT_LINK_CODES`. Chặn tạo short link tới đường dẫn nội bộ riêng tư `/farm` và nhánh con như đối với admin. Test mã hợp lệ khác vẫn chạy. Nếu đã tồn tại mã `farm`, ghi chú cần xử lý trước triển khai, không tự sửa dữ liệu cũ. |
| `src/app/farm/layout.tsx` | Giao diện quản lý riêng, metadata Nhật ký vườn, `robots: { index: false, follow: false }`. Không đưa dữ liệu vườn vào sitemap, metadata công khai hay trang chủ bán hàng. |
| `src/components/analytics/GoogleAnalytics.tsx` | Kiểm tra tracking khi mở trực tiếp và khi điều hướng SPA. Loại trừ page view farm và query riêng tư khỏi tracking do ứng dụng gửi. Giữ tracking trang khác. |
| `src/lib/firebaseAdmin.ts` | Dùng `getAdminDb()` trên server. Nếu có upload ảnh thì dùng `getAdminStorageBucket()` với quyền truy cập riêng tư. Không lấy cấu hình ảnh công khai sản phẩm làm nơi lưu hóa đơn. |
| `src/app/api/admin/products/route.ts` | Tham khảo cách dùng Zod, `rejectCrossSiteMutation`, phản hồi lỗi và `Cache-Control: private, no-store`. Dùng kiểm tra thành viên farm thay cho guard chỉ dành cho admin bán hàng. |
| `firestore.indexes.json`, `firebase.json` | Bổ sung index cho các truy vấn thực sự triển khai. Giữ nguyên index, field overrides và cấu hình cũ. Không ghi đè rules dùng chung hoặc tự triển khai chúng. |
| `scripts/lib/load-project-ts.cjs`, `scripts/test-short-links.cjs` | Tận dụng loader, `node:test` và `node:assert/strict`. Test phải gọi nghiệp vụ TypeScript được ứng dụng sử dụng. |

### Cấu trúc code

- `src/app/farm/` chứa layout, page, loading, error và điều hướng. Dùng `(protected)` nếu cần tách trang đăng nhập khỏi các trang có bảo vệ.
- `src/app/api/farm/` chứa Route Handlers mỏng. Dùng runtime Node.js, xử lý động cho dữ liệu riêng tư, không cache công khai.
- `src/modules/farm/` chia theo `components`, `hooks`, `schemas`, `types`, `domain`, `server` hoặc theo từng nghiệp vụ tương đương. Các phép tính tiền, đơn vị, kho, công nợ và báo cáo là hàm dùng chung có test. Server service và repository dùng `import 'server-only'`.
- Chỉ dùng cơ chế truy cập dữ liệu của farm cho vật tư, hóa đơn và bán nông sản. Không ghi vào collection sản phẩm, đơn hàng, tồn kho shop hay dữ liệu game.
- Đọc dữ liệu từ Firestore thật qua server ở ứng dụng. Fixture chỉ dùng trong test hoặc emulator. Không dùng localStorage làm nguồn dữ liệu chính.

## 2. Đăng nhập và cách ly từng hộ

**Giả định mặc định** là một hộ có nhiều vườn, một kho chung. Cho phép nhiều tài khoản cùng quản lý hộ đó. Chuẩn bị sẵn cấu trúc nhiều hộ nhưng chưa cần màn hình tạo tổ chức hay gói dịch vụ.

### Đường dẫn Firestore

```text
shopbebangcom/farm/workspaces/{workspaceId}
```

Gọi document này là W. `shopbebangcom` là collection hiện hữu, `farm` là document ngang cấp với `store` và `game`. Tập trung tạo reference qua một helper server. Mọi collection trong các phần sau đều là subcollection trực tiếp của W, trừ khi ghi rõ khác đi.

- W có `name`, `timeZone: Asia/Ho_Chi_Minh`, `currency: VND`, `active`. Dùng `FARM_WORKSPACE_ID` chỉ ở server để chọn hộ mặc định ở bản đầu. Thiếu cấu hình chỉ báo lỗi tại farm khi truy cập, không làm hỏng build hoặc các trang khác.
- `members/{userId}` dùng ID người dùng hiện hữu, có `role`, `active`, thời điểm tạo/cập nhật và người thao tác. Tách vai trò farm khỏi `AuthRole` của shop.
- Tạo script khởi tạo hộ và chủ vườn đầu tiên bằng ID tài khoản đang hoạt động. Có thể đặt tên `npm run farm:init -- --owner-id USER_ID`. Mặc định dry-run, phải chỉ rõ `--apply` mới ghi. Kiểm tra đúng project, workspace, user, không nâng quyền lại hoặc ghi đè hộ đã có chủ, chạy lại an toàn. Tài liệu phải ghi cách dùng. Không tự chạy với production.
- Tạo `requireFarmMember()` dựa trên `requireAuth()` trong `src/lib/auth/current-user.ts`. Dùng `auth.user.id` từ phiên hợp lệ, kiểm tra W, thành viên đang hoạt động và quyền thao tác. Tài khoản admin shop, user game hoặc khách mua hàng không mặc định có quyền farm. Không cấp quyền cho người đăng nhập đầu tiên.
- Kiểm tra tại Server Components đọc dữ liệu và từng handler, kể cả đọc chi tiết, danh sách, ảnh, báo cáo và ghi sổ. Mọi reference liên quan phải thuộc W đã xác thực. Kiểm tra cả quan hệ vườn–vụ, lô–vật tư, chứng từ–thanh toán. Bỏ qua hoặc từ chối các trường tự khai quyền, chủ thể, workspace và tổng tiền do client gửi. Chặn ID chứa đường dẫn.
- Với POST/PATCH/DELETE, dùng `rejectCrossSiteMutation(request)` từ `@/lib/auth/request-security`. Phản hồi 401 khi chưa đăng nhập, 403 khi thiếu quyền, 404 khi không tìm thấy trong hộ, 409 khi xung đột, 400/422 khi dữ liệu sai. Không tiết lộ tài nguyên hộ khác.
- Dùng lại `useAuth`, `LoginModal`, `AuthMenu`, cookie và refresh hiện có. Hỗ trợ vào thẳng URL chi tiết, đăng nhập hoặc refresh xong trở lại đúng trang và bộ lọc. Nếu dùng `/auth/continue`, cập nhật `safeDestination` ở `src/app/auth/continue/page.tsx` cho đúng nhánh farm và xử lý khi refresh thất bại. Kiểm tra URL cùng origin, pathname đúng phân đoạn, không vòng lặp, không redirect ra URL ngoài. Không đổi hành vi cũ của admin/game. Middleware nếu dùng chỉ chặn sớm, không import Firebase Admin vào middleware.
- API trả 401 thì có thể dùng `refreshAccessToken()` của dự án, thử lại tối đa một lần với cùng mã yêu cầu. Khi 403 hiển thị rõ chưa được cấp quyền, không refresh lặp.
- Query key có user, workspace và bộ lọc. Xóa dữ liệu farm khỏi cache khi logout hoặc đổi tài khoản. Dùng DTO tuần tự hóa timestamp và không trả token, cookie hay thông tin nội bộ.
- Dùng Admin SDK phía server. Rà soát Firestore Rules đang quản lý trong repo, kể cả wildcard có thể mở quyền trực tiếp. Nếu rules thực tế do console quản lý, ghi rõ việc đối chiếu trước triển khai trong README. Không coi ẩn menu hoặc middleware là đủ để bảo vệ dữ liệu.

| Quyền mặc định | Xem dữ liệu, kể cả báo cáo | Tạo và ghi nhận nghiệp vụ hằng ngày | Quản lý thành viên, điều chỉnh kho, đảo chứng từ, mở lại vụ |
| --- | --- | --- | --- |
| OWNER | Có | Có | Có |
| EDITOR | Có | Có | Không |
| VIEWER | Có | Không | Không |

Chủ vườn quản lý thành viên bằng ID hoặc tên tài khoản chính xác, thêm, đổi vai trò và vô hiệu hóa. Không mở danh bạ tài khoản shop cho người dùng farm. Ngăn vô hiệu hóa hoặc hạ quyền OWNER hoạt động cuối cùng. Áp dụng quyền cho cả UI và API. Người làm công trong danh sách nhân công không tự có tài khoản đăng nhập.

## 3. Quy ước dùng xuyên suốt ba giai đoạn

- Mỗi giao dịch hoặc sự kiện là một document độc lập. Chỉ lưu mảng có giới hạn cho các dòng trong một phiếu. Không nhồi toàn bộ lịch sử vào document vườn. Dữ liệu có `createdAt`, `updatedAt`, `createdBy`, `updatedBy` khi phù hợp, do server gán.
- Dùng `YYYY-MM-DD` cho ngày lịch địa phương, Firestore Timestamp cho thời điểm thực tế. Phân biệt `performedAt`, `purchasedAt`, `soldAt`, `paidAt` và `createdAt`. Lọc khoảng ngày theo giờ Việt Nam, từ đầu ngày bắt đầu đến trước đầu ngày sau ngày cuối. Không dùng ngày UTC làm ngày hôm nay tại vườn.
- Dùng số nguyên đồng VND và đơn vị gốc nguyên. Phân tích dấu phẩy thập phân Việt Nam chính xác, chặn NaN, âm sai nghiệp vụ, vượt giới hạn số an toàn và độ chính xác không hỗ trợ. Làm tròn một lần theo quy tắc ở server, snapshot đơn giá và thành tiền từng dòng. UI hiển thị `vi-VN`.
- Từ GĐ1, thiết kế sẵn `seasonId: string | null` trên các thao tác theo vườn. Cho phép ghi việc không thuộc vụ, hiển thị nhóm “Chưa gắn vụ”. Khi thêm mùa vụ sau này giữ nguyên hồ sơ cũ.
- Mọi lệnh tạo hoặc ghi sổ có mã `requestId` ổn định theo lần người dùng thực hiện. Thiết kế `operations/{id}` hoặc cơ chế tương đương trong transaction, ràng buộc hộ, người dùng, nghiệp vụ và nội dung chuẩn hóa. Gửi lại cùng lệnh trả kết quả cũ. Trùng mã nhưng khác nội dung trả 409. Khóa nút khi lưu, giữ dữ liệu form khi lỗi. Kiểm tra trạng thái document gốc kể cả khi hai thiết bị gửi hai requestId khác nhau.
- Nháp `DRAFT` không làm đổi kho, tiền, sản lượng hoặc báo cáo. Ghi sổ `POSTED` mới có hiệu lực. Chỉ sửa trực tiếp ghi chú không ảnh hưởng số liệu. OWNER có thể hủy/đảo và lập lại khi ghi sai. Giữ liên kết gốc, lý do, người làm, thời điểm. Từ chối đảo hai lần. Không xóa cứng lịch sử đã ghi sổ.
- Mọi cập nhật liên quan cùng một nghiệp vụ phải nguyên tử. Trong Firestore transaction đọc hết dữ liệu cần kiểm tra trước khi ghi, kiểm tra trạng thái và phiên bản, gộp nhiều dòng đụng cùng document. Không upload ảnh, gửi thông báo hoặc gọi API ngoài trong callback có thể chạy lại. Giới hạn kích thước một phiếu hợp lý trước khi ghi và báo lỗi cụ thể.
- Chọn một nguồn tính cho từng chỉ tiêu. Số tổng lưu trên chứng từ chỉ là kết quả do server tính để hiển thị hoặc đối soát. Không cộng đồng thời cả bảng chi tiết lẫn số tổng của cùng khoản.

## 4. Giai đoạn 1 · Nhật ký vườn

### 4.1. Các trang phải sử dụng được

| URL | Nghiệp vụ |
| --- | --- |
| `/farm` | Tổng quan “Việc cần làm” và “Vừa làm”, lọc tất cả hoặc một vườn |
| `/farm/gardens` | Danh sách, tạo, sửa, lưu trữ, khôi phục, xóa khi chưa có liên kết |
| `/farm/gardens/[gardenId]` | Hồ sơ, tình trạng, công việc, nhật ký, vật tư đã dùng, chi phí, mùa vụ và thu hoạch |
| `/farm/tasks` | Lịch dạng danh sách, tạo, sửa, dời, hủy, xác nhận hoàn thành |
| `/farm/logs` | Nhật ký thực tế, thêm việc phát sinh, xem chi tiết, sửa ghi chú, lọc và phân trang |
| `/farm/settings/members` | Quản lý thành viên cho OWNER |

### 4.2. Màn hình tổng quan

Ưu tiên mở điện thoại là biết cần làm gì ở vườn nào. Phong cách gọn, sáng, xanh lá đậm, nền sáng, cam nhấn nhẹ, chữ rõ ngoài trời. Tránh banner lớn và hàng loạt ô thống kê chiếm màn hình đầu.

- Header gọn có tiêu đề Nhật ký vườn, ngày hôm nay, bộ chọn “Tất cả vườn” hoặc một vườn và menu tài khoản. Chọn một vườn hiện tóm tắt giống, diện tích, năm trồng, giai đoạn, tình trạng và ngày cập nhật.
- **Việc cần làm** chia Quá hạn → Hôm nay → 7 ngày tiếp theo. Quá hạn là OPEN có ngày hẹn trước ngày hiện tại. Từng nhóm xếp ngày và giờ tăng dần, ghi rõ vườn, loại việc và vật tư dự kiến. Có nút “Đã làm”, “Dời lịch”, menu sửa/hủy và “Xem tất cả”. Truy vấn hoặc phân nhóm sao cho tồn đọng cũ không che mất việc hôm nay.
- **Vừa làm** lấy 5 nhật ký POSTED mới nhất theo `performedAt DESC`, có ngày, tên vườn, việc, lượng dùng, tiền công và tổng chi phí nếu có. Bấm xem chi tiết hoặc toàn bộ lịch sử. Phiếu nhập nằm riêng ở “Nhập vật tư”.
- Trên PC dùng hai cột. Trên mobile hiển thị việc cần làm trước, tiếp theo nhật ký mới nhất. Có “Ghi việc đã làm”, “Hẹn việc” và “Nhập vật tư” qua menu thêm nhanh. Khi đã chọn vườn thì điền sẵn cho hai form đầu. Phiếu mua về kho chung.
- Điều hướng mobile gợi ý “Tổng quan · Vườn · Ghi nhanh · Kho · Thêm”. Trong Thêm có lịch, lịch sử nhập, nhân công, mùa vụ, thu hoạch, bán hàng, công nợ, báo cáo và cài đặt theo quyền. PC dùng sidebar hoặc thanh ngang. Không nhồi tất cả mục vào một hàng trên điện thoại.
- Trên màn hình nhỏ ưu tiên danh sách một cột và form dạng trang hoặc sheet, nút Lưu/Hủy luôn tiếp cận được, có khoảng đệm safe-area, không che nội dung hoặc bàn phím. Vùng bấm khoảng 44 px, label rõ, focus bàn phím, xác nhận thao tác hủy. Có trạng thái tải, đang lưu, rỗng, lỗi, thử lại, thiếu quyền. Khi chưa có vườn gợi ý “Tạo vườn đầu tiên”.
- Lưu bộ lọc có thể chia sẻ trong phạm vi quyền qua search params như `gardenId`, `seasonId`, `from`, `to`, `type`, `status`. Không để ghi chú riêng tư trong URL. Quay lại giữ đúng bộ lọc. Khi đổi vườn, bỏ bộ lọc vụ không còn hợp lệ. Kho và lịch sử nhập toàn hộ phải ghi “Kho chung”.

### 4.3. Hồ sơ, lịch và nhật ký

**gardens** gồm `name, address, areaCong, sqmPerCong, areaM2, variety, plantedYear, treeCount, growthStage, conditionNote, observedAt, photos, archivedAt`. Tối thiểu yêu cầu tên, địa chỉ, diện tích, giống và năm trồng. Diện tích có thể nhập số công lẻ. Lưu hệ số m²/công nếu biết, tránh gán cùng một hệ số cho mọi vườn. Tách giai đoạn sinh trưởng với tình trạng vườn. Chặn tên rỗng, diện tích không dương, năm trồng tương lai và số cây âm. Xóa vườn rỗng sau xác nhận. Với vườn đã có phát sinh, dùng lưu trữ, giữ lịch sử và ngăn phát sinh mới cho đến khi khôi phục. Xử lý rõ lịch mở trước khi lưu trữ.

**tasks** gồm `gardenId, seasonId, type, title, originalDueDate, dueDate, dueTime, status, plannedItems[], note, assigneeId, sourceLogId, completedLogId`. Loại việc gồm tưới nước, bón phân, tưới phân, phun thuốc, làm cỏ, lên bùn, tỉa cành, khơi mương, kiểm tra sâu bệnh và việc khác. “Xịt rầy” có thể ghi là phun thuốc với mục đích cụ thể. Trạng thái `OPEN | DONE | CANCELLED`. Dời lịch giữ ngày hẹn ban đầu và lý do. Tạo, dời, sửa dự kiến hoặc hủy lịch không giữ và không trừ kho.

**careLogs** gồm `gardenId, seasonId, taskId, performedAt, type, title, operator, purpose, note, result, photos[], usedItems[], materialCostVnd, laborCostVnd, otherCostVnd, totalCostVnd, status`. Cho phép ghi bù việc hôm qua, từ chối ngày thực hiện tương lai. Có việc không dùng vật tư như làm cỏ. Khi phun thuốc, tùy chọn số bình, dung tích, mục đích, khu vực, nhiều vật tư, lượng thực tế mỗi loại và thông tin trên nhãn. Nếu nhập theo từng bình, hiển thị tổng rồi chỉ trừ lượng tổng đã xác nhận một lần. Không tự đề xuất liều lượng.

**Luồng hoàn thành** phải dùng chung một service với ghi việc phát sinh.

1. Bấm “Đã làm” mở form điền sẵn dữ liệu dự kiến, cho sửa ngày giờ, lượng thật, lô, tiền công, chi phí khác, ảnh và kết quả. Chưa trừ kho khi mở form.
2. Cho chọn không hẹn, hẹn sau 3, 5, 7 ngày hoặc ngày tùy chọn. Tính từ ngày thực hiện theo giờ Việt Nam. Xác nhận lại nếu ngày nhắc tính ra đã qua.
3. Lưu một lần để ghi nhật ký, xuất vật tư thực tế, tạo dòng công và chi phí nếu có, cập nhật task thành DONE với `completedLogId`, tạo lịch tiếp theo có `sourceLogId` nếu đã chọn. Tất cả thay đổi Firestore cùng transaction. Không có lịch trước thì `taskId = null`.
4. Với task đã DONE, cùng nội dung trả nhật ký đã có, khác nội dung trả xung đột có đường dẫn tới nhật ký. Task CANCELLED không thể hoàn thành. Hủy một nhật ký liên kết phải xử lý lịch gốc và lịch tiếp theo có chủ đích, không tự hủy lịch đã thực hiện. Bảo toàn truy vết và không tự tạo việc lặp.
5. Sau khi lưu thành công cập nhật tổng quan, chi tiết vườn, lịch, nhật ký và mọi danh sách liên quan qua invalidation có phạm vi của TanStack Query.

**Nghiệm thu GĐ1**. Có thể đăng nhập, tạo hai vườn, chuyển bộ lọc, ghi bù một việc, dời lịch, hoàn thành một lịch và hẹn lần sau. Tải lại vẫn đúng dữ liệu. Chuyển tiếp ngay sang GĐ2.

## 5. Giai đoạn 2 · Vật tư, hóa đơn và tồn kho

| URL | Nghiệp vụ |
| --- | --- |
| `/farm/supplies` | Tạo, sửa, tra cứu và ngừng sử dụng vật tư |
| `/farm/purchases` | Tạo phiếu nhập nhiều dòng, xem hóa đơn, lịch sử nhập và thanh toán |
| `/farm/inventory` | Tồn tổng, tồn theo lô, tồn đầu kỳ, kiểm kê, cảnh báo và thẻ kho |
| `/farm/usage` | Lịch sử sử dụng theo vườn, vụ, vật tư, thời gian, truy ngược về nhật ký |

### 5.1. Dữ liệu và đơn vị

- `supplies` có `name, category, baseUnit, defaultPackage, lowStockThreshold, onHand, archivedAt`. Nhóm phân bón, thuốc bảo vệ thực vật, dụng cụ và khác. Đơn vị gốc là g, ml hoặc đơn vị đếm cụ thể như cái, cuộn. Bao, chai, gói nhập theo quy cách của từng dòng mua. Không tự đổi kg sang lít. Khóa đổi đơn vị gốc khi đã phát sinh giao dịch.
- `suppliers` lưu tên đại lý, điện thoại và ghi chú. `purchases` có `supplierId, supplierNameSnapshot, invoiceNo, purchasedAt, items[], supplyIds[], totalVnd, paidVnd, dueDate, receiptFileId, status`. Mỗi dòng lưu mã và tên vật tư tại lúc mua, số bao/chai, lượng mỗi đơn vị, tổng lượng gốc, đơn giá, thành tiền, số lô và hạn dùng nếu có. Hỗ trợ mua lẻ. Kiểm tra trùng số hóa đơn theo đại lý khi có mã. Ngăn phiếu rỗng và thanh toán vượt giá trị hóa đơn.
- `stockLots` có `supplyId, purchaseId, lineId, lotCode, expiresOn, receivedAt, initialQty, remainingQty, initialValueVnd, remainingValueVnd`. Một dòng nhập tạo một lô kho riêng, dù cùng vật tư nhưng giá khác. Lô tồn đầu kỳ có thể không có phiếu mua.
- `stockMovements` có `kind, supplyId, lotId, gardenId, seasonId, qtyDelta, valueDeltaVnd, sourceType, sourceId, sourceLineId, occurredAt, reason, reversalOf`. Loại gồm `OPENING, IN, OUT, ADJUST, REVERSAL`. Lưu biến động có dấu, chỉ thêm dòng mới. Phiếu mua chung không bắt buộc chọn vườn. Dòng OUT từ chăm sóc phải biết vườn và nhật ký.

### 5.2. Nghiệp vụ ghi sổ

**Nhập vật tư**. Form chọn đại lý, ngày, hóa đơn, thêm/xóa nhiều dòng, hiện quy đổi và tổng ngay khi nhập, số trả ngay và còn nợ. Khi ghi sổ, kiểm tra hóa đơn và tạo phiếu, lô, IN, cập nhật tồn của từng vật tư, ghi khoản trả ban đầu nếu có trong cùng transaction. Phiếu nhập đã ghi không được ghi lần hai. Phần trả ngay dùng đúng cơ chế thanh toán của GĐ3.

**Xuất khi chăm sóc**. Cho phép chọn nhiều vật tư, chia một vật tư qua nhiều lô. Gợi ý lô còn hàng gần hết hạn trước, sau đó lô nhập trước. Hiển thị lô và cho xác nhận thực tế. Không tự chọn lô đã hết hạn. Ngày sử dụng không được trước ngày nhận lô. Gộp nhu cầu theo lô và theo vật tư, kiểm tra tồn trong transaction, chặn âm kể cả hai máy ghi đồng thời. Thiếu một dòng thì không ghi bất cứ phần nào của nghiệp vụ. Báo cụ thể vật tư, lượng cần và lượng còn.

**Tính giá xuất**. Mỗi lô dùng lượng và giá trị còn lại trước lần xuất. Nếu xuất hết, dùng hết giá trị còn lại. Nếu xuất một phần, tính `round(remainingValueVnd × qtyOut / remainingQty)` với phép tính an toàn số nguyên. Trừ lượng và giá trị tương ứng. Lưu snapshot tên, đơn vị, lotId, lượng, giá trị xuất trên dòng nhật ký. Không thay lịch sử khi nhập lô giá mới. Luôn đối chiếu `onHand = tổng remainingQty = tổng qtyDelta` cho từng vật tư.

**Tồn đầu kỳ và kiểm kê**. Cho phép nhập tồn ban đầu, giá trị nếu biết. Nếu thiếu giá, lưu trạng thái chưa biết thay vì gán giá 0. Hiển thị cảnh báo ở nhật ký và báo cáo. OWNER có thể bổ sung giá trị lô có kiểm soát khi chưa sử dụng. Lô đã xuất cần quy trình đối soát có truy vết, không âm thầm sửa lịch sử. Điều chỉnh chênh lệch phải có lý do và tạo biến động. Mọi điều chỉnh có giá trị phải bảo toàn đối chiếu giữa lô và sổ kho.

**Đảo chứng từ**. Hoàn lại đúng lượng và giá trị xuất ban đầu về đúng lô, không lấy giá hiện tại. Từ chối hủy nhập nếu lô đã được sử dụng hoặc phiếu còn khoản thanh toán chưa đảo. Khi hủy nhật ký phải xử lý công, chi phí liên kết, phiên bản và lịch trong cùng nghiệp vụ, chặn nếu còn giao dịch phụ thuộc chưa được giải quyết. Có xác nhận, lý do, thông báo cách xử lý.

**Lịch sử và cảnh báo**. Lịch sử nhập theo ngày mua giảm dần, lọc đại lý, tình trạng trả tiền, khoảng ngày, vật tư. Lịch sử dùng theo ngày thực hiện giảm dần, lọc vườn/vụ/vật tư. Có thẻ kho theo vật tư và lô. Tách “Tồn thực tế”, “Dự kiến dùng trong 7 ngày” và “Thiếu dự kiến” cho toàn hộ. Tính nhu cầu từ hôm nay đến trước ngày +7, ghi rõ khoảng trên UI. Cảnh báo tồn thấp, sắp hết hạn và đã hết hạn. Không cộng dự kiến vào số đã xuất.

**Nghiệm thu GĐ2**. Nhập nhiều dòng cùng vật tư với giá khác, xuất một phần cho hai vườn, tra được từng lô và hóa đơn, kiểm kê và đối soát đúng. Chi phí vật tư theo vườn lấy từ lượng xuất thực tế. Tiếp tục ngay sang GĐ3.

## 6. Giai đoạn 3 · Công nợ, nhân công, mùa vụ, thu hoạch và lợi nhuận

Bổ sung đầy đủ service, API, giao diện, bộ lọc, thao tác ghi nhận và test. Tích hợp các màn hình này với nhật ký và kho đã có. Dữ liệu đã ghi trước khi bật phần kinh tế phải còn xem được.

| URL | Nội dung |
| --- | --- |
| `/farm/seasons` | Mở vụ, gắn hoạt động, xem chi tiết, chốt vụ, mở lại có lý do |
| `/farm/labor` | Danh mục nhân công, ghi ngày công, tiền công, số đã trả và còn nợ |
| `/farm/expenses` | Chi phí khác theo vườn và vụ |
| `/farm/harvests` | Ghi đợt thu hoạch, phân loại, sản lượng, số đã bán và còn lại |
| `/farm/sales` | Phiếu bán nông sản, người mua, doanh thu, đã thu và phải thu |
| `/farm/debts` | Phải trả, phải thu, ngày đến hạn, thanh toán từng phần và lịch sử thu chi |
| `/farm/reports` | Báo cáo theo thời gian, vườn và mùa vụ, mở tới chứng từ gốc |

### 6.1. Mùa vụ

- `seasons` có `gardenId, name, startDate, endDate, areaCongSnapshot, status, note, closedAt, closedBy`. Hỗ trợ nhiều vụ trên cùng vườn theo thời gian. Nếu có nhiều vụ phù hợp thì bắt buộc người dùng chọn rõ khi muốn gắn vụ.
- Lưu diện tích áp dụng cho vụ. Gợi ý vụ phù hợp theo vườn và ngày, không tự gắn nhật ký quá khứ. Hỗ trợ gắn thủ công nhật ký cũ chưa có vụ, kiểm tra đúng vườn, khoảng ngày và đồng bộ bản ghi phụ thuộc để bộ lọc theo vụ nhất quán. Không xuất kho lại khi gắn vụ.
- Trước khi chốt, hiện sản lượng chưa bán, chứng từ nháp, chi phí thiếu giá và nợ còn mở. Yêu cầu xác nhận rõ. Khóa nghiệp vụ làm đổi chi phí, sản lượng và doanh thu của vụ CLOSED. Thu/trả nợ phát sinh sau ngày chốt vẫn được ghi đúng ngày mà không đổi kết quả vụ. Chỉ OWNER mở lại và lưu lý do.

### 6.2. Nhân công và chi phí khác

- `workers` lưu tên, số liên lạc tùy chọn, đơn giá mặc định, trạng thái. `laborEntries` lưu `workerId, workerNameSnapshot, gardenId, seasonId, careLogId, workedAt, workType, unit, quantity, rateVnd, amountVnd, paidVnd, dueDate, status`. Hỗ trợ tính theo ngày công, nửa ngày, giờ hoặc khoán. Tiền công là số lượng nhân đơn giá, khoán dùng số tiền đã thỏa thuận. Một lần chăm sóc có thể có nhiều người làm.
- `expenses` lưu `gardenId, seasonId, careLogId, incurredAt, category, payee, amountVnd, paidVnd, dueDate, note, status`. Gồm điện, nước, nhiên liệu, vận chuyển, thuê máy và chi phí khác. Hỗ trợ ghi riêng hoặc ghi ngay trong nhật ký. Không đưa tiền mua vật tư nhập kho hoặc tiền công đã ghi vào chi phí khác.
- Trên form nhật ký cho phép nhập nhanh một khoản tiền công hoặc chi phí phụ, sinh đúng một dòng tương ứng nếu không nhập chi tiết. Khi đã có dòng chi tiết, tổng là trường chỉ đọc. Dùng cùng service cho dòng độc lập và dòng thuộc nhật ký. Cập nhật hoặc đảo dòng liên kết phải cập nhật số tổng hiển thị trên nhật ký đồng thời.
- **Nguồn tính báo cáo** là `careLogs.materialCostVnd` cho vật tư, `laborEntries.amountVnd` cho công và `expenses.amountVnd` cho chi phí khác. Chỉ lấy bản ghi hiệu lực. Không cộng thêm `careLogs.totalCostVnd` hoặc OUT lần nữa. Chi phí chưa trả vẫn là chi phí phát sinh.

### 6.3. Thu hoạch và bán nông sản

- `harvests` ghi vườn, vụ, ngày thu, loại trái, phân hạng, khối lượng thu tính bằng g, lượng hao hụt, lượng đã bán và ghi chú. UI nhập kg, hỗ trợ phần lẻ tới g. Một đợt có nhiều hạng có thể tạo các dòng có chung mã đợt. Chưa bán thì chưa có doanh thu.
- `buyers` lưu người mua hoặc thương lái. `sales` lưu `gardenId, seasonId, buyerId, buyerNameSnapshot, soldAt, items[], totalVnd, receivedVnd, dueDate, status`. Một phiếu có thể bán từng phần từ một hoặc nhiều dòng thu hoạch thuộc cùng vườn và vụ. Mỗi dòng có `harvestId, grade, qtyG, pricePerKgVnd, lineTotalVnd` và `lineTotalVnd = round(qtyG × pricePerKgVnd / 1000)`.
- Kiểm tra ngày bán không trước ngày thu. Gộp lượng theo `harvestId` trước khi kiểm tra. Cùng transaction ghi phiếu, cập nhật lượng đã bán và tạo khoản thu ngay nếu có. Chặn bán vượt `harvestedQtyG - lostQtyG - soldQtyG` kể cả hai thiết bị cùng bán. Không cho giảm sản lượng dưới lượng đã bán cộng hao hụt.
- Doanh thu là tổng giá trị phiếu bán POSTED theo ngày bán. Tiền thực thu lấy từ lịch sử thu tiền. Lúc hủy phiếu bán phải xử lý khoản thu liên quan trước và trả lại lượng đã bán đúng từng đợt. Không tạo đơn ở module order của shop.

### 6.4. Công nợ và sổ thu chi

- Dùng `payments` làm lịch sử từng lần thu hoặc chi. Có `sourceType, sourceId, counterpartyId hoặc counterpartyName, direction, amountVnd, paidAt, method, note, createdBy, reversalOf`. Khoản trả/thu ban đầu và các lần sau đều phải có dòng riêng. Mỗi dòng gắn một chứng từ. Nếu giao diện cho trả gộp, phải phân bổ rõ từng phiếu và ghi nguyên tử.
- PURCHASE, LABOR, EXPENSE là phải trả. SALE là phải thu. Số dư theo chứng từ bằng giá trị chứng từ trừ tổng thanh toán có hiệu lực. Trạng thái hiển thị Chưa thanh toán, Một phần hoặc Đã đủ, thêm nhãn Quá hạn khi còn nợ và đã qua hạn. Phân biệt người dùng nhập không nợ với chưa nhập thông tin đã trả.
- Quản lý phải thu và phải trả ở hai tab. Có tổng theo đối tác, tra cứu phiếu gốc, lọc chưa trả, còn nợ, quá hạn, thanh toán nhiều lần và xem lịch sử. Hỗ trợ trả ngay trong form hóa đơn, tiền công, chi phí và thu tiền ngay trong form bán.
- Trong cùng transaction đọc chứng từ, kiểm tra phiên bản, số tiền dương và không vượt dư nợ, tạo dòng thanh toán và cập nhật `paidVnd` hoặc `receivedVnd`. Đảo thanh toán tạo một dòng tham chiếu ngược dấu và điều chỉnh số dư đúng một lần. Không vừa bỏ dòng gốc khỏi tổng vừa trừ thêm dòng đảo.
- Nợ mua vật tư thuộc kho chung. Khi lọc một vườn không được tự phân bổ số nợ đại lý theo tỷ lệ sử dụng. Nêu rõ đâu là số dư toàn hộ và đâu là khoản thuộc vườn. Hiển thị “Công nợ hiện tại” riêng với thu chi trong kỳ. Nếu có chức năng xem dư nợ tới một thời điểm, tính từ chứng từ và các giao dịch hiệu lực đến mốc đó.

### 6.5. Báo cáo có thể đối chiếu

Có bộ lọc tất cả vườn hoặc một vườn, vụ, từ ngày đến ngày. Có lựa chọn xem toàn vụ hoặc kỳ tùy chọn. Hiển thị thẻ số gọn, bảng so sánh theo vườn/vụ, cơ cấu chi phí và danh sách chứng từ khi bấm vào chỉ tiêu. Nếu dùng biểu đồ, dùng thư viện đã có và luôn hiển thị giá trị số.

| Chỉ tiêu | Quy tắc |
| --- | --- |
| Tổng chi phí | Giá trị vật tư thực dùng + tiền công phát sinh + chi phí khác đã ghi nhận |
| Doanh thu | Tổng phiếu bán hiệu lực trong kỳ, gồm cả phần bán chịu |
| Lợi nhuận tạm tính | Doanh thu trừ tổng chi phí đã ghi nhận cùng phạm vi |
| Dòng tiền thuần | Tiền thực thu trừ tiền thực chi theo ngày thanh toán, tính đúng dòng đảo |
| Chi phí/công, lợi nhuận/công | Chia theo diện tích áp dụng của đúng vườn/vụ |
| Chi phí/kg thu hoạch | Chi phí cùng phạm vi chia số kg thu hoạch của phạm vi đó |
| Sản lượng | Kg thu hoạch, hao hụt, đã bán và tồn chưa bán. Tách số phát sinh trong kỳ khỏi số tồn lũy kế. |
| Giá trị tồn vật tư hiện tại | Tổng giá trị còn lại của các lô biết giá trong kho chung, ghi riêng lô thiếu giá |

- Dùng ngày phát sinh đúng loại nghiệp vụ. Khi lọc thời gian phải lấy đủ kết quả, không cộng 20 dòng trên trang hiện tại. Không cộng tiền nhập kho và lần trả nợ vào chi phí vườn. Không cộng tiền thu nợ vào doanh thu lần thứ hai.
- Khi thiếu giá xuất, thiếu diện tích hoặc sản lượng bằng 0, hiển thị thiếu dữ liệu rõ ràng. Không chia cho 0, không suy diễn số chưa biết bằng 0. Lợi nhuận ghi “Tạm tính theo dữ liệu đã ghi” nếu còn sản lượng chưa bán, chưa đủ chi phí hoặc vụ còn mở. Không gán doanh thu cho trái tồn.
- Khi xem toàn hộ, tổng theo vườn phải khớp với tổng chung và nhóm chưa gắn vụ. Chỉ tính tỷ lệ bình quân khi mẫu số có nghĩa. Không cộng hoặc lấy trung bình đơn giản các mức lời/công từ các vụ khác nhau.
- Dòng tiền và tồn kho toàn hộ ghi rõ phạm vi nếu người xem đang chọn một vườn. Không tự chia khoản chi chung để khớp giả tạo với lãi từng vườn.

## 7. API, hiệu năng và tính nhất quán

Các đường dẫn dưới đây là hợp đồng gợi ý. Nếu repo đã có quy ước khác, áp dụng nhất quán và ghi lại trong tài liệu. Mỗi nút lưu một nghiệp vụ gửi một lệnh duy nhất tới server, không ghép chuỗi nhiều lần ghi độc lập ở trình duyệt.

| Lệnh dưới `/api/farm` | Kết quả cần trả để UI cập nhật |
| --- | --- |
| `GET /overview?gardenId=...` | Vườn đang xem, các nhóm việc sắp làm, nhật ký mới nhất, thông tin phân trang hoặc xem thêm |
| `POST /tasks/[id]/complete` hoặc `POST /logs` | Từ cùng service tạo nhật ký, trả logId, taskId nếu có, nextTaskId, chi phí và vật tư bị ảnh hưởng |
| `POST /purchases/[id]/post` | Mã phiếu, lô nhập, tiền đã trả, số dư. Nếu tạo và ghi ngay thì service nhận nội dung và ghi một lần. |
| `POST /inventory/adjustments` | Biên bản điều chỉnh, số trước và sau, lý do |
| `POST /harvests`, `POST /sales` | Phiếu thu hoạch hoặc phiếu bán, sản lượng còn lại và số phải thu nếu có |
| `POST /payments`, `POST /payments/[id]/reverse` | Mã giao dịch, phiếu gốc, số dư mới và trạng thái công nợ |
| `POST /seasons/[id]/close`, `POST /seasons/[id]/reopen` | Vụ đã cập nhật, cảnh báo và thông tin truy vết |
| `GET /reports` | Kỳ, phạm vi, từng khoản tính, số liệu còn thiếu và cách truy đến chứng từ |

- Các nhóm API dưới `/api/farm` tương ứng với màn hình. Có truy vấn `overview`, danh sách, đọc chi tiết, tạo, cập nhật hợp lệ và các lệnh riêng cho hoàn thành lịch, ghi sổ, điều chỉnh, đảo, thanh toán, chốt và mở lại vụ. Không để client PATCH tùy ý số tồn, số đã trả, sản lượng đã bán, trạng thái DONE, vai trò hoặc tổng tiền. Có thể tách logic thành service chung để Server Components gọi trực tiếp sau khi kiểm tra quyền.
- Validate body, query, params, quyền và giới hạn số dòng bằng Zod trên server. API trả mã lỗi ổn định và thông báo tiếng Việt theo trường. Dùng DTO rõ ràng, không trả nguyên document người dùng. Kiểm tra phiên bản khi hai người cùng sửa, hướng dẫn tải lại nếu dữ liệu đã đổi.
- Lịch sử mặc định 20 dòng, tối đa 50 mỗi lượt. Dùng cursor ổn định có ngày và document ID cho trường hợp ngày trùng. Lọc trước phân trang. Bổ sung composite index cho biến thể toàn hộ và từng vườn, vụ, trạng thái hoặc vật tư thực tế. Đưa danh sách index cần áp dụng vào tài liệu bàn giao.
- Giới hạn reads ở tổng quan, không lấy toàn bộ kho hoặc toàn bộ nhật ký rồi lọc ở client. Tránh truy vấn lặp từng dòng. Báo cáo dùng tổng hợp phù hợp hoặc đọc từng trang có điều kiện trên server. Khi đã có số tổng lưu sẵn phải có cách đối soát với nguồn.
- Ảnh vườn, nhật ký và hóa đơn nếu triển khai phải dùng đường dẫn có workspace, kiểm tra người xem/tải lên, loại file, kích thước và quyền sở hữu. Không lưu base64 vào Firestore. Thiếu cấu hình kho ảnh vẫn cho lưu nghiệp vụ chính, báo rõ phần ảnh chưa khả dụng.
- Cập nhật đúng các query sau ghi nhận. Kiểm tra sửa dữ liệu khi lọc theo vườn phải làm mới cả tổng toàn hộ. Khi đã ghi sổ nhưng mất phản hồi, thử lại cùng mã yêu cầu thay vì tự tạo phiếu mới.

## 8. Bộ kiểm thử bắt buộc

Tạo `npm run test:farm` chạy các hàm nghiệp vụ thật. Tạo test tích hợp cho transaction, đọc ghi và quyền bằng Firestore Emulator hoặc môi trường kiểm thử cô lập có bảo vệ chống kết nối nhầm Firebase thật. Nếu tách lệnh, đặt `npm run test:farm:integration`, có hướng dẫn thiết lập. Chỉ dùng user và dữ liệu giả lập. Test trình duyệt nếu môi trường hỗ trợ.

### Kịch bản xuyên suốt 3 giai đoạn

Dùng bộ dữ liệu sau làm fixture trong test. Tất cả giao dịch đều trong cùng một kỳ, hai vườn cùng hộ có vụ đang mở riêng. Không có tồn hay nợ đầu kỳ. Đơn giá phân là giá một bao. Các khoản thanh toán trong dữ liệu là thanh toán ban đầu.

```json
{
  "gardens": [
    { "id": "A", "areaCong": 4, "seasonId": "A1" },
    { "id": "B", "areaCong": 5, "seasonId": "B1" }
  ],
  "purchase": { "bags": 2, "gramsPerBag": 25000, "pricePerBagVnd": 450000, "paidVnd": 400000 },
  "usage": [
    { "gardenId": "A", "usedG": 10000 },
    { "gardenId": "B", "usedG": 5000 }
  ],
  "openTask": { "gardenId": "A", "plannedG": 5000 },
  "labor": { "gardenId": "A", "days": 2, "pricePerDayVnd": 250000, "paidVnd": 200000 },
  "expense": { "gardenId": "A", "amountVnd": 120000, "paidVnd": 120000 },
  "harvest": { "gardenId": "A", "harvestedG": 500000, "lostG": 0 },
  "sale": { "gardenId": "A", "soldG": 300000, "pricePerKgVnd": 12000, "receivedVnd": 2400000 },
  "expected": {
    "purchaseTotalVnd": 900000,
    "stockG": 35000,
    "stockValueVnd": 630000,
    "materialCostAVnd": 180000,
    "materialCostBVnd": 90000,
    "costAVnd": 800000,
    "costBVnd": 90000,
    "unsoldG": 200000,
    "revenueAVnd": 3600000,
    "profitAVnd": 2800000,
    "profitPerCongAVnd": 700000,
    "costPerHarvestedKgAVnd": 1600,
    "householdProfitVnd": 2710000,
    "supplierDueVnd": 500000,
    "workerDueVnd": 300000,
    "buyerDueVnd": 1200000,
    "netCashVnd": 1680000,
    "netCashAfterSettlementVnd": 2080000
  }
}
```

Gắn tiền công và chi phí phụ vào nhật ký của A để phát hiện lỗi cộng trùng. Thực hiện thêm bước trả hết nợ đại lý và nhân công, thu hết nợ người mua. Lúc này tất cả nợ về 0, dòng tiền thuần toàn hộ thành 2.080.000 đồng. Doanh thu, chi phí, lợi nhuận và tồn kho phải giữ nguyên. Dời/hủy việc dự kiến 5 kg cũng phải giữ nguyên tồn.

### Các tình huống biên

1. Chưa đăng nhập, refresh thành công/thất bại, người ngoài hộ, tài khoản bị khóa, VIEWER thử ghi, EDITOR thử đảo, OWNER cuối cùng bị hạ quyền. Thử truy cập URL và API trực tiếp, không chỉ ẩn nút.
2. Cùng thời điểm hai thiết bị xác nhận một task. Kết quả chỉ có một log, một lần xuất đúng từng lô, một bộ dòng công/chi phí và tối đa một lịch tiếp theo. Mất mạng rồi gửi lại phiếu nhập, bán hoặc thanh toán không bị nhân đôi.
3. Kho còn 35 kg, hai yêu cầu độc lập cùng xuất 20 kg. Chỉ một yêu cầu thành công. Lỗi ở một vật tư trong phiếu nhiều dòng phải rollback cả phiếu. Hai dòng cùng lô cũng phải kiểm tra tổng lượng.
4. Hai lô khác giá, xuất qua nhiều lô, xuất hết lô có số lẻ, hoàn trả đúng giá gốc, đổi tên vật tư và nhập lô mới không làm thay đổi nhật ký cũ. Kiểm tra tồn thiếu giá, đơn vị sai và lịch dự kiến.
5. Hai yêu cầu cùng bán vượt lượng còn lại hoặc cùng thanh toán vượt nợ. Chặn vượt mức. Đảo thanh toán làm mở lại đúng phần công nợ. Hủy chứng từ có phụ thuộc phải báo lỗi rõ hoặc xử lý nguyên tử. Thử ghi vào vụ đã chốt và trả nợ sau khi chốt.
6. Hai vườn khác vụ, nhật ký chưa gắn vụ, mốc 00 giờ Việt Nam, ghi bù, hai bản ghi cùng timestamp, trên 50 bản ghi, báo cáo không bỏ trang hoặc lặp dòng. Không có sản lượng thì không hiển thị NaN hoặc Infinity.
7. Kiểm tra trên mobile 360 px, 390 px và PC 1366 px. Điều hướng trực tiếp vào farm, tải lại, quay lại danh sách, mở bộ lọc và form dài. Chắc chắn không lộ header/chat của shop, nút không chồng nhau, giao diện cũ của shop và game vẫn giữ nguyên.

## 9. Bàn giao

Chạy bằng package manager thực tế trong repo. Với npm, các lệnh cần kiểm tra gồm

```bash
npm run typecheck
npm run test:farm
npm run test:farm:integration
npm run test:short-links
npm run test:product-catalog
npm run test:orders
npm run test:game-me
npm run lint
npm run build
```

Nếu dùng tên lệnh khác cho test tích hợp, ghi rõ lệnh thay thế. Nếu project cần generate Prisma để build thì dùng quy trình sẵn có, không chạy migration. Tách lỗi có sẵn của repo khỏi lỗi mới. Không tắt kiểm tra TypeScript, ESLint hoặc bỏ assertion để làm test xanh.

Viết `docs/farm/README.md` gồm cách chạy, biến môi trường mẫu không có bí mật, tạo hộ và chủ vườn đầu tiên, thêm thành viên, cấu trúc Firestore, API, index, cấu hình truy cập riêng tư, quy tắc đơn vị và tính tiền, cách xử lý chứng từ sai, chạy test và checklist trước khi triển khai. Cập nhật checklist thực tế trong `docs/farm/implementation.md`.

Khi hoàn thành, trả lời bằng tiếng Việt với bảng trạng thái từng giai đoạn, route đã có, file chính đã thay đổi, cách vào `/farm` lần đầu, lệnh đã chạy kèm kết quả, cấu hình còn thiếu và những gì chưa kiểm tra được. Phân biệt rõ đã code, đã test và đã triển khai.

Bắt đầu bằng việc đọc source trong workspace, sau đó triển khai đầy đủ các giai đoạn 1, 2 và 3.
