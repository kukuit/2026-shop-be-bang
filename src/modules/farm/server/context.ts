import 'server-only'
import { getAdminDb } from '@/lib/firebaseAdmin'
import { requireAuth } from '@/lib/auth/current-user'
import type { SafeAuthUser } from '@/lib/auth/types'
import type { Farm } from '../types'
import { idSchema } from '../schemas'
import { hasViewerCookie, readViewer } from './viewer'

export type Actor = SafeAuthUser | { id: string; role: 'viewer' }
export class FarmError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
    readonly details?: unknown
  ) {
    super(message)
    this.name = 'FarmError'
  }
}
export const farmRoot = () => getAdminDb().collection('shopbebangcom').doc('farm')
export const farms = () => farmRoot().collection('farms')
export const imageRegistry = () => farmRoot().collection('images')
export function safeId(id: string) {
  if (!idSchema.safeParse(id).success)
    throw new FarmError('INVALID_ID', 400, 'Mã dữ liệu không hợp lệ.')
  return id
}
export async function actor() {
  if (hasViewerCookie()) {
    const viewer = await readViewer()
    if (viewer) return viewer
    throw new FarmError('AUTH_REQUIRED', 401, 'Phiên xem vườn đã hết hạn. Vui lòng nhập lại mã.')
  }
  const auth = await requireAuth()
  if (!auth.ok) throw new FarmError('AUTH_REQUIRED', 401, 'Vui lòng đăng nhập để quản lý vườn.')
  return auth.user
}
export function canAccess(user: Actor, farm: Pick<Farm, 'ownerId'>) {
  return user.role === 'viewer' || user.role === 'admin' || farm.ownerId === user.id
}
export function requireWriteAccess(user: Actor) {
  if (user.role === 'viewer')
    throw new FarmError('READ_ONLY', 403, 'Bạn đang ở chế độ chỉ xem, không thể thay đổi dữ liệu.')
}
export async function requireCreator(user: Actor) {
  requireWriteAccess(user)
  if (
    user.role === 'admin' ||
    (process.env.FARM_OWNER_IDS ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
      .includes(user.id)
  )
    return
  const existing = await farms().where('ownerId', '==', user.id).limit(1).get()
  if (existing.empty)
    throw new FarmError('FARM_FORBIDDEN', 403, 'Tài khoản chưa được cấp quyền quản lý vườn.')
}
export async function requireFarm(user: Actor, id: string, allowDraft = false) {
  const snapshot = await farms().doc(safeId(id)).get()
  if (snapshot.exists && canAccess(user, snapshot.data() as Farm)) return snapshot.data() as Farm
  if (!snapshot.exists && allowDraft) {
    const draft = await farmRoot().collection('drafts').doc(id).get()
    if (draft.exists && draft.data()?.ownerId === user.id) return null
  }
  throw new FarmError(
    'FARM_NOT_FOUND',
    404,
    'Không tìm thấy vườn hoặc bạn không có quyền truy cập.'
  )
}
export function checkVersion(current: { version: number }, version: number | undefined) {
  if (version !== current.version)
    throw new FarmError(
      'VERSION_CONFLICT',
      409,
      'Dữ liệu đã thay đổi. Tải lại trang trước khi sửa tiếp.'
    )
}
