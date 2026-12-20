import 'server-only'
import { getAdminDb } from '@/lib/firebaseAdmin'
import { requireAuth } from '@/lib/auth/current-user'
import { findSafeUserById } from '@/lib/auth/users'
import type { FarmPermission, FarmRole } from '../types'

export class FarmError extends Error {
  constructor(readonly code: string, readonly status: number, message: string, readonly details?: unknown) { super(message); this.name = 'FarmError' }
}

export function getFarmWorkspaceRef() {
  const id = process.env.FARM_WORKSPACE_ID?.trim()
  if (!id) throw new FarmError('FARM_NOT_CONFIGURED', 503, 'Nhật ký vườn chưa được cấu hình. Hãy liên hệ quản trị viên.')
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(id)) throw new FarmError('FARM_NOT_CONFIGURED', 503, 'Mã hộ vườn chưa hợp lệ.')
  return getAdminDb().collection('shopbebangcom').doc('farm').collection('workspaces').doc(id)
}

export function getFarmCollection(name: string) {
  if (!/^[A-Za-z][A-Za-z0-9]{0,50}$/.test(name)) throw new FarmError('INVALID_RESOURCE', 400, 'Nhóm dữ liệu không hợp lệ.')
  return getFarmWorkspaceRef().collection(name)
}

export async function requireFarmMember(permission: FarmPermission = 'read') {
  const auth = await requireAuth()
  if (!auth.ok) throw new FarmError('AUTH_REQUIRED', 401, 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.')
  const workspaceRef = getFarmWorkspaceRef()
  const [workspace, member] = await Promise.all([workspaceRef.get(), workspaceRef.collection('members').doc(auth.user.id).get()])
  if (!workspace.exists || workspace.data()?.active !== true) throw new FarmError('FARM_NOT_CONFIGURED', 503, 'Hộ vườn chưa được khởi tạo.')
  if (!member.exists || member.data()?.active !== true) throw new FarmError('FARM_FORBIDDEN', 403, 'Tài khoản chưa được cấp quyền vào hộ vườn này.')
  const role = member.data()?.role as FarmRole
  if (!['OWNER', 'EDITOR', 'VIEWER'].includes(role)) throw new FarmError('FARM_FORBIDDEN', 403, 'Vai trò thành viên chưa hợp lệ.')
  const allowed = permission === 'read' || (permission === 'write' && role !== 'VIEWER') || (permission === 'manage' && role === 'OWNER')
  if (!allowed) throw new FarmError('FARM_FORBIDDEN', 403, permission === 'manage' ? 'Chỉ chủ vườn được thực hiện thao tác này.' : 'Bạn chưa được cấp quyền ghi nhận nghiệp vụ.')
  return { user: auth.user, member: { id: auth.user.id, role }, workspaceRef }
}

export async function resolveFarmUser(identifier: string) {
  const safeId = identifier.trim()
  if (!safeId || safeId.length > 160) throw new FarmError('USER_NOT_FOUND', 404, 'Không tìm thấy tài khoản.')
  if (/^[A-Za-z0-9_-]{1,128}$/.test(safeId)) {
    const byId = await findSafeUserById(safeId)
    if (byId?.status === 'active') return byId
  }
  // Username lookup is exact after the same normalization used by the login service.
  const normalized = safeId.trim().toLocaleLowerCase('vi-VN').normalize('NFKC')
  const docs = await getAdminDb().collection('shopbebangcom').doc('users').collection('users').where('username', '==', normalized).limit(2).get()
  const doc = docs.docs.length === 1 ? docs.docs[0] : null
  if (!doc) throw new FarmError('USER_NOT_FOUND', 404, 'Không tìm thấy tài khoản đang hoạt động theo ID hoặc tên đăng nhập chính xác.')
  const user = await findSafeUserById(doc.id)
  if (!user || user.status !== 'active') throw new FarmError('USER_NOT_FOUND', 404, 'Không tìm thấy tài khoản đang hoạt động.')
  return user
}
