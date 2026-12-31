import type { FarmCare, FarmMaterial, MaterialFilters } from './types'

export function todayVietnam(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}
export function formatDate(value?: string | null) {
  return value ? value.split('-').reverse().join('/') : '—'
}
export function currency(value: number) {
  return `${new Intl.NumberFormat('vi-VN').format(value)}đ`
}
export function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100)
}
export function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
}
export function materialSummary(
  records: Pick<FarmMaterial, 'amount' | 'paidAmount' | 'paymentStatus'>[]
) {
  return records.reduce(
    (sum, record) => ({
      totalAmount: sum.totalAmount + record.amount,
      totalPaid: sum.totalPaid + (record.paidAmount ?? 0),
      totalDebt:
        sum.totalDebt +
        (['UNPAID', 'PARTIAL'].includes(record.paymentStatus)
          ? record.amount - (record.paidAmount ?? 0)
          : 0),
      totalUnknown: sum.totalUnknown + (record.paymentStatus === 'UNKNOWN' ? record.amount : 0),
      count: sum.count + 1,
    }),
    { totalAmount: 0, totalPaid: 0, totalDebt: 0, totalUnknown: 0, count: 0 }
  )
}
export function filterMaterials(records: FarmMaterial[], filters: MaterialFilters) {
  return records
    .filter(
      (record) =>
        (!filters.status || record.paymentStatus === filters.status) &&
        (!filters.from || record.purchaseDate >= filters.from) &&
        (!filters.to || record.purchaseDate <= filters.to)
    )
    .sort(
      (a, b) =>
        b.purchaseDate.localeCompare(a.purchaseDate) || b.createdAt.localeCompare(a.createdAt)
    )
}
export function isOverdue(
  record: Pick<FarmCare, 'status' | 'scheduledDate'>,
  today = todayVietnam()
) {
  return record.status !== 'COMPLETED' && record.scheduledDate < today
}
export function sortCare(records: FarmCare[]) {
  return [...records].sort(
    (a, b) => b.scheduledDate.localeCompare(a.scheduledDate) || a.id.localeCompare(b.id)
  )
}
