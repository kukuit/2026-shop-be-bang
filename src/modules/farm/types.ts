export const PAYMENT_LABELS = {
  UNKNOWN: 'Chưa xác nhận',
  UNPAID: 'Chưa thanh toán',
  PARTIAL: 'Thanh toán một phần',
  PAID: 'Đã thanh toán',
} as const
export const CARE_LABELS = {
  PLANNED: 'Dự kiến',
  IN_PROGRESS: 'Đang làm',
  COMPLETED: 'Đã hoàn thành',
} as const
export type FarmPaymentStatus = keyof typeof PAYMENT_LABELS
export type FarmCareStatus = keyof typeof CARE_LABELS
export type RecordKind = 'materials' | 'care' | 'cover'
export interface FarmAccess {
  mode: 'edit' | 'view'
  userId: string
  displayName: string
}
export interface FarmImage {
  id: string
  url: string
  publicId: string
  width?: number
  height?: number
  bytes?: number
  createdAt: string
}
export interface Farm {
  id: string
  name: string
  slug: string
  image: FarmImage | null
  description: string
  ownerId: string
  isActive: boolean
  version: number
  createdAt: string
  updatedAt: string
}
export interface FarmRecord {
  id: string
  farmId: string
  content: string
  note: string
  images: FarmImage[]
  version: number
  createdAt: string
  updatedAt: string
}
export interface FarmMaterial extends FarmRecord {
  purchaseDate: string
  amount: number
  paidAmount: number | null
  paymentStatus: FarmPaymentStatus
  supplier: string
}
export interface FarmCare extends FarmRecord {
  scheduledDate: string
  cost: number
  completedDate: string | null
  status: FarmCareStatus
}
export interface MaterialFilters {
  status?: string
  from?: string
  to?: string
}
export interface MaterialSummary {
  totalAmount: number
  totalPaid: number
  totalDebt: number
  totalUnknown: number
  count: number
}
export interface FarmCardData extends Farm {
  totalAmount: number
  pendingCare: number
}
