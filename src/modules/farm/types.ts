export const FARM_ROLES = ['OWNER', 'EDITOR', 'VIEWER'] as const
export type FarmRole = typeof FARM_ROLES[number]

export const FARM_RESOURCES = [
  'gardens', 'tasks', 'careLogs', 'supplies', 'suppliers', 'purchases', 'stockLots', 'stockMovements',
  'seasons', 'workers', 'laborEntries', 'expenses', 'harvests', 'buyers', 'sales', 'payments', 'members',
] as const
export type FarmResource = typeof FARM_RESOURCES[number]
export type FarmPermission = 'read' | 'write' | 'manage'
export type FarmRecord = Record<string, unknown> & { id: string }

export const FARM_RESOURCE_LABELS: Record<FarmResource, string> = {
  gardens: 'Vườn', tasks: 'Lịch công việc', careLogs: 'Nhật ký chăm sóc', supplies: 'Vật tư',
  suppliers: 'Đại lý', purchases: 'Phiếu nhập', stockLots: 'Lô tồn kho', stockMovements: 'Thẻ kho',
  seasons: 'Mùa vụ', workers: 'Nhân công', laborEntries: 'Ngày công', expenses: 'Chi phí khác',
  harvests: 'Thu hoạch', buyers: 'Người mua', sales: 'Phiếu bán', payments: 'Giao dịch thu chi', members: 'Thành viên',
}
