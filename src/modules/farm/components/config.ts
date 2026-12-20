import type { FarmResource } from '../types'

export type FarmField = {
  name: string; label: string; type?: 'text' | 'number' | 'date' | 'datetime-local' | 'select' | 'textarea' | 'checkbox';
  required?: boolean; step?: string; options?: Array<{ value: string; label: string }>; help?: string; nullable?: boolean; hidden?: boolean;
}
export type FarmLine = { name: string; label: string; type?: 'text' | 'number' | 'date' | 'select'; options?: Array<{ value: string; label: string }>; nullable?: boolean; step?: string }
export type FarmFormConfig = { title: string; description: string; fields: FarmField[]; lineItems?: { name: string; label: string; fields: FarmLine[] } }

const taskTypes = [
  ['WATER', 'Tưới nước'], ['FERTILIZE', 'Bón phân'], ['FERTIGATION', 'Tưới phân'], ['SPRAY', 'Phun thuốc'], ['WEED', 'Làm cỏ'],
  ['MUD', 'Lên bùn'], ['PRUNE', 'Tỉa cành'], ['DRAIN', 'Khơi mương'], ['INSPECT', 'Kiểm tra sâu bệnh'], ['OTHER', 'Việc khác'],
].map(([value, label]) => ({ value, label }))

export const farmForms: Partial<Record<FarmResource, FarmFormConfig>> = {
  gardens: { title: 'Thêm vườn', description: 'Ghi thông tin để dễ nhận biết và theo dõi từng vườn.', fields: [
    { name: 'name', label: 'Tên vườn', required: true }, { name: 'address', label: 'Địa chỉ / vị trí', required: true },
    { name: 'areaCong', label: 'Diện tích (công)', type: 'number', required: true, step: '0.01' }, { name: 'sqmPerCong', label: 'm² mỗi công (nếu biết)', type: 'number', step: '0.01' },
    { name: 'variety', label: 'Giống cây', required: true }, { name: 'plantedYear', label: 'Năm trồng', type: 'number', required: true, step: '1' },
    { name: 'treeCount', label: 'Số cây', type: 'number', step: '1' }, { name: 'growthStage', label: 'Giai đoạn sinh trưởng' },
    { name: 'conditionNote', label: 'Tình trạng / ghi chú', type: 'textarea' }, { name: 'observedAt', label: 'Ngày cập nhật tình trạng', type: 'date' },
  ] },
  tasks: { title: 'Hẹn công việc', description: 'Lịch hẹn không giữ vật tư và không trừ kho.', fields: [
    { name: 'gardenId', label: 'Vườn', type: 'select', required: true }, { name: 'seasonId', label: 'Mùa vụ', type: 'select', nullable: true },
    { name: 'type', label: 'Loại việc', type: 'select', required: true, options: taskTypes }, { name: 'title', label: 'Công việc', required: true },
    { name: 'originalDueDate', label: 'Ngày hẹn ban đầu', type: 'date', required: true }, { name: 'dueDate', label: 'Ngày thực hiện', type: 'date', required: true },
    { name: 'dueTime', label: 'Giờ (nếu cần)', type: 'text' }, { name: 'note', label: 'Ghi chú', type: 'textarea' },
  ], lineItems: { name: 'plannedItems', label: 'Vật tư dự kiến (không giữ hàng)', fields: [
    { name: 'supplyId', label: 'Vật tư', type: 'select' }, { name: 'qty', label: 'Lượng dự kiến', type: 'number', step: '1' }, { name: 'unit', label: 'Đơn vị' },
  ] } },
  careLogs: { title: 'Ghi việc đã làm', description: 'Có thể ghi bù ngày trước. Vật tư chỉ trừ khi xác nhận lưu.', fields: [
    { name: 'gardenId', label: 'Vườn', type: 'select', required: true }, { name: 'seasonId', label: 'Mùa vụ', type: 'select', nullable: true },
    { name: 'type', label: 'Loại việc', type: 'select', required: true, options: taskTypes }, { name: 'title', label: 'Công việc đã làm', required: true },
    { name: 'performedAt', label: 'Ngày và giờ thực hiện', type: 'datetime-local', required: true }, { name: 'operator', label: 'Người thực hiện' },
    { name: 'purpose', label: 'Mục đích / khu vực', type: 'textarea' }, { name: 'result', label: 'Kết quả', type: 'textarea' }, { name: 'note', label: 'Ghi chú', type: 'textarea' },
    { name: 'laborName', label: 'Người làm (ghi nhanh)' }, { name: 'laborQuantity', label: 'Số ngày / giờ / khoán', type: 'number', step: '0.001' },
    { name: 'laborUnit', label: 'Cách tính công', type: 'select', options: [{ value: 'DAY', label: 'Ngày công' }, { value: 'HALF_DAY', label: 'Nửa ngày' }, { value: 'HOUR', label: 'Giờ' }, { value: 'JOB', label: 'Khoán' }] },
    { name: 'laborRateVnd', label: 'Đơn giá công (đ)', type: 'number', step: '1' }, { name: 'laborPaidVnd', label: 'Đã trả công (đ)', type: 'number', step: '1' },
    { name: 'expenseCategory', label: 'Khoản chi phụ (nếu có)' }, { name: 'expenseAmountVnd', label: 'Số tiền chi phụ (đ)', type: 'number', step: '1' },
    { name: 'expensePaidVnd', label: 'Đã trả chi phụ (đ)', type: 'number', step: '1' }, { name: 'expenseNote', label: 'Ghi chú chi phụ', type: 'textarea' },
    { name: 'followUpIntervalDays', label: 'Nhắc lại sau (ngày, tối thiểu 3)', type: 'number', step: '1' }, { name: 'followUpDueDate', label: 'Ngày nhắc khác', type: 'date' },
  ], lineItems: { name: 'usedItems', label: 'Vật tư đã dùng thực tế', fields: [
    { name: 'supplyId', label: 'Vật tư', type: 'select' }, { name: 'qty', label: 'Lượng đã dùng', type: 'number', step: '1' }, { name: 'lotId', label: 'Lô (để trống dùng FEFO)', type: 'select', nullable: true },
  ] } },
  supplies: { title: 'Thêm vật tư', description: 'Chọn đơn vị gốc cố định. Sau khi có giao dịch, không thể đổi đơn vị.', fields: [
    { name: 'name', label: 'Tên vật tư', required: true }, { name: 'category', label: 'Nhóm', type: 'select', required: true, options: [{ value: 'FERTILIZER', label: 'Phân bón' }, { value: 'PESTICIDE', label: 'Thuốc bảo vệ thực vật' }, { value: 'TOOL', label: 'Dụng cụ' }, { value: 'OTHER', label: 'Khác' }] },
    { name: 'baseUnit', label: 'Đơn vị gốc (g, ml, cái...)', required: true }, { name: 'defaultPackage', label: 'Quy cách thường mua' }, { name: 'lowStockThreshold', label: 'Ngưỡng tồn thấp', type: 'number', step: '1' },
  ] },
  suppliers: { title: 'Thêm đại lý', description: 'Lưu thông tin đại lý để tra cứu hóa đơn.', fields: [{ name: 'name', label: 'Tên đại lý', required: true }, { name: 'phone', label: 'Số điện thoại' }, { name: 'note', label: 'Ghi chú', type: 'textarea' }] },
  purchases: { title: 'Nhập vật tư', description: 'Một phiếu có thể gồm nhiều dòng và nhiều lô giá khác nhau.', fields: [
    { name: 'supplierId', label: 'Đại lý', type: 'select', nullable: true }, { name: 'supplierName', label: 'Tên đại lý (nếu chưa có)' }, { name: 'invoiceNo', label: 'Số hóa đơn' },
    { name: 'purchasedAt', label: 'Ngày mua', type: 'date', required: true }, { name: 'dueDate', label: 'Hạn thanh toán', type: 'date' },
    { name: 'paidVnd', label: 'Trả ngay (đ)', type: 'number', step: '1' },
    { name: 'post', label: 'Trạng thái phiếu', type: 'select', required: true, options: [{ value: 'true', label: 'Ghi sổ ngay · cộng hàng vào kho' }, { value: 'false', label: 'Lưu nháp · chưa đổi kho hoặc công nợ' }], help: 'Phiếu nháp chỉ được tính vào kho và công nợ sau khi ghi sổ.' },
    { name: 'note', label: 'Ghi chú', type: 'textarea' },
  ], lineItems: { name: 'items', label: 'Vật tư trong phiếu', fields: [
    { name: 'supplyId', label: 'Vật tư', type: 'select' }, { name: 'packageCount', label: 'Số bao / chai', type: 'number', step: '0.001' },
    { name: 'qtyPerPackage', label: 'Lượng mỗi bao (đơn vị gốc)', type: 'number', step: '1' }, { name: 'unitPriceVnd', label: 'Giá mỗi bao (đ)', type: 'number', step: '1' },
    { name: 'lotCode', label: 'Số lô' }, { name: 'expiresOn', label: 'Hạn dùng', type: 'date' },
  ] } },
  seasons: { title: 'Mở mùa vụ', description: 'Chọn rõ vườn, khoảng ngày và diện tích áp dụng.', fields: [
    { name: 'gardenId', label: 'Vườn', type: 'select', required: true }, { name: 'name', label: 'Tên mùa vụ', required: true }, { name: 'startDate', label: 'Ngày bắt đầu', type: 'date', required: true },
    { name: 'endDate', label: 'Ngày kết thúc', type: 'date' }, { name: 'areaCongSnapshot', label: 'Diện tích áp dụng (công)', type: 'number', required: true, step: '0.01' }, { name: 'note', label: 'Ghi chú', type: 'textarea' },
  ] },
  workers: { title: 'Thêm nhân công', description: 'Danh sách này độc lập với tài khoản đăng nhập.', fields: [{ name: 'name', label: 'Tên nhân công', required: true }, { name: 'phone', label: 'Số điện thoại' }, { name: 'defaultRateVnd', label: 'Đơn giá mặc định (đ)', type: 'number', step: '1' }] },
  laborEntries: { title: 'Ghi ngày công', description: 'Số tiền được tính trên máy chủ từ số lượng và đơn giá.', fields: [
    { name: 'gardenId', label: 'Vườn', type: 'select', required: true }, { name: 'seasonId', label: 'Mùa vụ', type: 'select', nullable: true }, { name: 'workerId', label: 'Nhân công', type: 'select', nullable: true },
    { name: 'workerName', label: 'Tên nhân công', required: true }, { name: 'workedAt', label: 'Ngày làm', type: 'date', required: true }, { name: 'workType', label: 'Công việc', required: true },
    { name: 'unit', label: 'Cách tính', type: 'select', options: [{ value: 'DAY', label: 'Ngày công' }, { value: 'HALF_DAY', label: 'Nửa ngày' }, { value: 'HOUR', label: 'Giờ' }, { value: 'JOB', label: 'Khoán' }] },
    { name: 'quantity', label: 'Số lượng', type: 'number', step: '0.001', required: true }, { name: 'rateVnd', label: 'Đơn giá (đ)', type: 'number', step: '1', required: true },
    { name: 'paidVnd', label: 'Đã trả (đ)', type: 'number', step: '1' }, { name: 'dueDate', label: 'Hạn trả', type: 'date' },
  ] },
  expenses: { title: 'Ghi chi phí khác', description: 'Không ghi tiền vật tư nhập kho hoặc tiền công đã ghi riêng.', fields: [
    { name: 'gardenId', label: 'Vườn', type: 'select', required: true }, { name: 'seasonId', label: 'Mùa vụ', type: 'select', nullable: true }, { name: 'incurredAt', label: 'Ngày phát sinh', type: 'date', required: true },
    { name: 'category', label: 'Khoản chi', required: true }, { name: 'payee', label: 'Người nhận' }, { name: 'amountVnd', label: 'Số tiền (đ)', type: 'number', step: '1', required: true },
    { name: 'paidVnd', label: 'Đã trả (đ)', type: 'number', step: '1' }, { name: 'dueDate', label: 'Hạn trả', type: 'date' }, { name: 'note', label: 'Ghi chú', type: 'textarea' },
  ] },
  harvests: { title: 'Ghi thu hoạch', description: 'Một đợt có thể chia nhiều hạng; nhập kg, hệ thống lưu chính xác tới từng gram.', fields: [
    { name: 'gardenId', label: 'Vườn', type: 'select', required: true }, { name: 'seasonId', label: 'Mùa vụ', type: 'select', nullable: true }, { name: 'harvestedAt', label: 'Ngày thu', type: 'date', required: true },
    { name: 'fruitType', label: 'Loại trái', required: true }, { name: 'note', label: 'Ghi chú', type: 'textarea' },
  ], lineItems: { name: 'items', label: 'Sản lượng theo hạng', fields: [
    { name: 'grade', label: 'Phân hạng', type: 'text' }, { name: 'harvestedKg', label: 'Khối lượng thu (kg)', type: 'number', step: '0.001' },
    { name: 'lostKg', label: 'Hao hụt (kg)', type: 'number', step: '0.001' },
  ] } },
  buyers: { title: 'Thêm người mua', description: 'Lưu người mua để ghi phiếu bán nhanh.', fields: [{ name: 'name', label: 'Tên người mua', required: true }, { name: 'phone', label: 'Số điện thoại' }, { name: 'note', label: 'Ghi chú', type: 'textarea' }] },
  sales: { title: 'Ghi phiếu bán', description: 'Chọn sản lượng đã thu. Doanh thu được tính từ từng dòng bán.', fields: [
    { name: 'gardenId', label: 'Vườn', type: 'select', required: true }, { name: 'seasonId', label: 'Mùa vụ', type: 'select', nullable: true }, { name: 'buyerId', label: 'Người mua', type: 'select', nullable: true },
    { name: 'buyerName', label: 'Tên người mua', required: true }, { name: 'soldAt', label: 'Ngày bán', type: 'date', required: true }, { name: 'dueDate', label: 'Hạn thu', type: 'date' },
    { name: 'receivedVnd', label: 'Đã thu ngay (đ)', type: 'number', step: '1' }, { name: 'note', label: 'Ghi chú', type: 'textarea' },
  ], lineItems: { name: 'items', label: 'Các dòng bán', fields: [{ name: 'harvestId', label: 'Đợt thu hoạch', type: 'select' }, { name: 'qtyKg', label: 'Khối lượng bán (kg)', type: 'number', step: '0.001' }, { name: 'pricePerKgVnd', label: 'Giá mỗi kg (đ)', type: 'number', step: '1' }] } },
  payments: { title: 'Ghi nhận thu / trả', description: 'Mỗi lần thu hoặc trả gắn với một chứng từ gốc.', fields: [
    { name: 'sourceType', label: 'Loại chứng từ', type: 'select', required: true, options: [{ value: 'PURCHASE', label: 'Phiếu nhập vật tư' }, { value: 'LABOR', label: 'Tiền công' }, { value: 'EXPENSE', label: 'Chi phí khác' }, { value: 'SALE', label: 'Phiếu bán' }] },
    { name: 'sourceId', label: 'Mã chứng từ', required: true }, { name: 'amountVnd', label: 'Số tiền (đ)', type: 'number', required: true, step: '1' }, { name: 'paidAt', label: 'Ngày thu / trả', type: 'date', required: true },
    { name: 'method', label: 'Hình thức', type: 'select', options: [{ value: 'CASH', label: 'Tiền mặt' }, { value: 'BANK', label: 'Chuyển khoản' }, { value: 'OTHER', label: 'Khác' }] }, { name: 'note', label: 'Ghi chú', type: 'textarea' },
  ] },
  members: { title: 'Thêm thành viên', description: 'Nhập chính xác ID hoặc tên đăng nhập của tài khoản đang hoạt động.', fields: [
    { name: 'userId', label: 'ID hoặc tên đăng nhập', required: true }, { name: 'role', label: 'Vai trò', type: 'select', required: true, options: [{ value: 'EDITOR', label: 'EDITOR · Ghi nhận hằng ngày' }, { value: 'VIEWER', label: 'VIEWER · Chỉ xem' }, { value: 'OWNER', label: 'OWNER · Toàn quyền' }] },
  ] },
}

export const farmResourceNames: Partial<Record<FarmResource, string>> = {
  gardens: 'Vườn', tasks: 'Lịch công việc', careLogs: 'Nhật ký', supplies: 'Vật tư', suppliers: 'Đại lý', purchases: 'Nhập vật tư',
  stockLots: 'Lô tồn kho', stockMovements: 'Thẻ kho', seasons: 'Mùa vụ', workers: 'Nhân công', laborEntries: 'Ngày công',
  expenses: 'Chi phí khác', harvests: 'Thu hoạch', buyers: 'Người mua', sales: 'Bán nông sản', payments: 'Công nợ', members: 'Thành viên',
}

export const formatDate = (value: unknown) => {
  if (typeof value !== 'string' || !value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' }).format(date)
}
export const formatMoney = (value: unknown) => Number.isFinite(Number(value)) ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value)) : '—'

