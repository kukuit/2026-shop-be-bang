import 'server-only'
import { createHash } from 'node:crypto'
import { FieldPath, FieldValue, Timestamp, type DocumentReference, type DocumentSnapshot, type Query, type QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { farmSchemas, isValidFarmDate, validDocumentId } from '../schemas/records'
import { FARM_RESOURCES, type FarmResource } from '../types'
import { FarmError, getFarmCollection, getFarmWorkspaceRef, requireFarmMember } from './context'

const orderFields: Partial<Record<FarmResource, { field: string; direction: 'asc' | 'desc' }>> = {
  gardens: { field: 'name', direction: 'asc' }, tasks: { field: 'dueDate', direction: 'asc' },
  careLogs: { field: 'performedAt', direction: 'desc' }, supplies: { field: 'name', direction: 'asc' },
  purchases: { field: 'purchasedAt', direction: 'desc' }, stockLots: { field: 'receivedAt', direction: 'desc' },
  stockMovements: { field: 'occurredAt', direction: 'desc' }, seasons: { field: 'startDate', direction: 'desc' },
  laborEntries: { field: 'workedAt', direction: 'desc' }, expenses: { field: 'incurredAt', direction: 'desc' },
  harvests: { field: 'harvestedAt', direction: 'desc' }, sales: { field: 'soldAt', direction: 'desc' },
  payments: { field: 'paidAt', direction: 'desc' },
}

const patchable: Partial<Record<FarmResource, Set<string>>> = {
  gardens: new Set(['name', 'address', 'areaCong', 'sqmPerCong', 'areaM2', 'variety', 'plantedYear', 'treeCount', 'growthStage', 'conditionNote', 'observedAt', 'photos']),
  tasks: new Set(['gardenId', 'seasonId', 'type', 'title', 'dueDate', 'dueTime', 'plannedItems', 'note', 'assigneeId']),
  careLogs: new Set(['note', 'result']), supplies: new Set(['name', 'category', 'defaultPackage', 'lowStockThreshold']),
  suppliers: new Set(['name', 'phone', 'note']), workers: new Set(['name', 'phone', 'defaultRateVnd', 'active']),
  buyers: new Set(['name', 'phone', 'note']), seasons: new Set(['name', 'endDate', 'areaCongSnapshot', 'note']),
  expenses: new Set(['note']),
}

export function isFarmResource(value: string): value is FarmResource {
  return (FARM_RESOURCES as readonly string[]).includes(value)
}

export function serializeValue(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate().toISOString()
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map(serializeValue)
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {}
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) result[key] = serializeValue(child)
    return result
  }
  return value
}

export function snapshotDto(snapshot: DocumentSnapshot | QueryDocumentSnapshot) {
  if (!snapshot.exists) return null
  return { id: snapshot.id, ...(serializeValue(snapshot.data()) as Record<string, unknown>) }
}

function decodeCursor(value: string | null, resource: FarmResource) {
  if (!value) return null
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as { v?: unknown; id?: unknown }
    const field = orderFields[resource]?.field ?? 'createdAt'
    if (typeof parsed.id !== 'string' || !validDocumentId(parsed.id)) return null
    const key = ['performedAt', 'receivedAt', 'workedAt', 'incurredAt', 'soldAt', 'paidAt', 'occurredAt'].includes(field)
      ? typeof parsed.v === 'number' ? Timestamp.fromMillis(parsed.v) : null
      : typeof parsed.v === 'string' || typeof parsed.v === 'number' ? parsed.v : null
    return key === null ? null : { key, id: parsed.id }
  } catch { return null }
}

function encodeCursor(value: unknown, id: string) {
  const normalized = value instanceof Timestamp ? value.toMillis() : value
  return Buffer.from(JSON.stringify({ v: normalized, id }), 'utf8').toString('base64url')
}

export async function listFarmRecords(resource: FarmResource, search: URLSearchParams) {
  const auth = await requireFarmMember('read')
  const limitValue = Number(search.get('limit') ?? 20)
  const limit = Number.isInteger(limitValue) ? Math.min(50, Math.max(1, limitValue)) : 20
  let query: Query = getFarmCollection(resource)
  for (const key of ['gardenId', 'seasonId', 'status', 'supplyId', 'workerId', 'buyerId', 'sourceType'] as const) {
    const value = search.get(key)
    if (value && value !== 'all' && /^[A-Za-z0-9_-]{1,128}$/.test(value)) query = query.where(key, '==', value)
  }
  if (resource === 'gardens' && search.get('includeArchived') !== 'true') query = query.where('archivedAt', '==', null)
  if (resource === 'supplies' && search.get('includeArchived') !== 'true') query = query.where('archivedAt', '==', null)
  if (resource === 'tasks' && search.get('status') === null) query = query.where('status', '==', 'OPEN')
  if (resource === 'careLogs' && search.get('status') === null) query = query.where('status', '==', 'POSTED')
  const dateFields: Partial<Record<FarmResource, { field: string; timestamp: boolean }>> = {
    tasks: { field: 'dueDate', timestamp: false }, careLogs: { field: 'performedAt', timestamp: true },
    purchases: { field: 'purchasedAt', timestamp: false }, stockLots: { field: 'receivedAt', timestamp: true },
    stockMovements: { field: 'occurredAt', timestamp: true }, seasons: { field: 'startDate', timestamp: false },
    laborEntries: { field: 'workedAt', timestamp: false }, expenses: { field: 'incurredAt', timestamp: false },
    harvests: { field: 'harvestedAt', timestamp: false }, sales: { field: 'soldAt', timestamp: false }, payments: { field: 'paidAt', timestamp: false },
  }
  const dateField = dateFields[resource]
  const from = search.get('from')
  const to = search.get('to')
  if ((from && !isValidFarmDate(from)) || (to && !isValidFarmDate(to)))
    throw new FarmError('INVALID_DATE_FILTER', 400, 'Ngày lọc phải theo dạng YYYY-MM-DD.')
  if (from && to && from > to) throw new FarmError('INVALID_DATE_FILTER', 400, 'Ngày bắt đầu không được sau ngày kết thúc.')
  if (dateField && from) query = query.where(dateField.field, '>=', dateField.timestamp ? Timestamp.fromMillis(Date.parse(`${from}T00:00:00+07:00`)) : from)
  if (dateField && to) {
    const [year, month, day] = to.split('-').map(Number)
    const nextDate = new Date(Date.UTC(year, month - 1, day + 1))
    const nextKey = `${nextDate.getUTCFullYear()}-${String(nextDate.getUTCMonth() + 1).padStart(2, '0')}-${String(nextDate.getUTCDate()).padStart(2, '0')}`
    const end = dateField.timestamp ? Timestamp.fromMillis(Date.parse(`${nextKey}T00:00:00+07:00`)) : nextKey
    query = query.where(dateField.field, '<', end)
  }
  const type = search.get('type')
  if (type && type.length <= 40 && (resource === 'tasks' || resource === 'careLogs')) query = query.where('type', '==', type)
  const order = orderFields[resource] ?? { field: 'createdAt', direction: 'desc' as const }
  query = query.orderBy(order.field, order.direction).orderBy(FieldPath.documentId(), order.direction)
  const cursor = decodeCursor(search.get('cursor'), resource)
  if (search.has('cursor') && !cursor) throw new FarmError('INVALID_CURSOR', 400, 'Mốc trang không hợp lệ. Hãy tải lại danh sách.')
  if (cursor) query = query.startAfter(cursor.key, cursor.id)
  const result = await query.limit(limit + 1).get()
  const page = result.docs.slice(0, limit)
  const nextCursor = result.docs.length > limit && page.length ? encodeCursor(page[page.length - 1].get(order.field), page[page.length - 1].id) : null
  return { items: page.map(doc => snapshotDto(doc)), nextCursor, limit, workspaceId: auth.workspaceRef.id }
}

export async function getFarmRecord(resource: FarmResource, id: string) {
  await requireFarmMember('read')
  if (!validDocumentId(id)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy dữ liệu trong hộ vườn.')
  if (resource === 'members') {
    const snapshot = await getFarmCollection('members').doc(id).get()
    return snapshotDto(snapshot)
  }
  const snapshot = await getFarmCollection(resource).doc(id).get()
  return snapshotDto(snapshot)
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`).join(',')}}`
  return JSON.stringify(value)
}

export async function runIdempotentTransaction<T>(args: {
  requestId: string; operation: string; payload: unknown; userId: string;
  refs: { operation: DocumentReference; result: DocumentReference };
  transaction: (tx: FirebaseFirestore.Transaction, replay: (resultId: string) => Promise<T>) => Promise<T>;
}) {
  const fingerprint = createHash('sha256').update(stable(args.payload)).digest('hex')
  const db = getFarmWorkspaceRef().firestore
  return db.runTransaction(async tx => {
    const operationSnapshot = await tx.get(args.refs.operation)
    if (operationSnapshot.exists) {
      const previous = operationSnapshot.data()!
      if (previous.userId !== args.userId || previous.operation !== args.operation || previous.fingerprint !== fingerprint)
        throw new FarmError('IDEMPOTENCY_CONFLICT', 409, 'Mã yêu cầu đã được dùng cho nội dung khác. Hãy tải lại và thử lại.')
      return args.transaction(tx, async resultId => {
        const snap = await tx.get(args.refs.result.parent.doc(resultId))
        if (!snap.exists) throw new FarmError('IDEMPOTENCY_RESULT_MISSING', 409, 'Kết quả của yêu cầu trước không còn truy cập được.')
        return snapshotDto(snap) as T
      })
    }
    const result = await args.transaction(tx, async () => { throw new Error('REPLAY_CALLBACK_NOT_EXPECTED') })
    const resultId = (result as { id?: string } | null)?.id
    if (!resultId) throw new Error('FARM_OPERATION_RESULT_ID_REQUIRED')
    tx.create(args.refs.operation, { userId: args.userId, operation: args.operation, fingerprint, resultId, createdAt: FieldValue.serverTimestamp() })
    return result
  })
}

function operationReference(requestId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) throw new FarmError('INVALID_REQUEST_ID', 400, 'Mã yêu cầu không hợp lệ.')
  return getFarmWorkspaceRef().collection('operations').doc(requestId)
}

export async function createSimpleRecord(resource: FarmResource, input: unknown) {
  if (resource === 'members') throw new FarmError('INVALID_RESOURCE', 405, 'Dùng thao tác quản lý thành viên riêng.')
  const auth = await requireFarmMember('write')
  const envelope = parseEnvelope(input)
  if (resource === 'careLogs' || resource === 'purchases' || resource === 'sales' || resource === 'harvests' || resource === 'payments' || resource === 'seasons')
    throw new FarmError('ACTION_REQUIRED', 400, 'Nghiệp vụ này cần dùng lệnh ghi sổ riêng.')
  const schema = (farmSchemas as Partial<Record<FarmResource, (typeof farmSchemas)[keyof typeof farmSchemas]>>)[resource]
  if (!schema) throw new FarmError('INVALID_RESOURCE', 404, 'Không tìm thấy nhóm dữ liệu.')
  const data = schema.parse(envelope.payload) as Record<string, unknown>
  if (resource === 'gardens' && data.areaM2 == null && typeof data.areaCong === 'number' && typeof data.sqmPerCong === 'number')
    data.areaM2 = Math.round(data.areaCong * data.sqmPerCong * 100) / 100
  const resultRef = getFarmCollection(resource).doc()
  const operation = operationReference(envelope.requestId)
  return runIdempotentTransaction({ requestId: envelope.requestId, operation: `create:${resource}`, payload: data, userId: auth.user.id, refs: { operation, result: resultRef }, transaction: async (tx, replay) => {
    // The operation is read before any writes, allowing a replay to return the original record.
    const op = await tx.get(operation)
    if (op.exists) return replay(op.data()?.resultId as string)
    if (resource === 'tasks') {
      const gardenId = String(data.gardenId)
      const garden = await tx.get(getFarmCollection('gardens').doc(gardenId))
      if (!garden.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy vườn trong hộ.')
      if (garden.data()?.archivedAt) throw new FarmError('GARDEN_ARCHIVED', 409, 'Vườn đang lưu trữ. Hãy khôi phục vườn trước khi hẹn việc.')
      if (typeof data.seasonId === 'string') {
        const season = await tx.get(getFarmCollection('seasons').doc(data.seasonId))
        if (!season.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy mùa vụ trong hộ.')
        if (season.data()?.gardenId !== gardenId) throw new FarmError('SEASON_GARDEN_MISMATCH', 400, 'Mùa vụ không thuộc vườn đã chọn.')
        if (season.data()?.status === 'CLOSED') throw new FarmError('SEASON_CLOSED', 409, 'Mùa vụ đã chốt.')
        const dueDate = String(data.dueDate)
        if (dueDate < String(season.data()?.startDate) || (season.data()?.endDate && dueDate > String(season.data()?.endDate))) throw new FarmError('SEASON_DATE_MISMATCH', 400, 'Ngày hẹn nằm ngoài khoảng mùa vụ.')
      }
      const plannedSupplyIds = Array.from(new Set((data.plannedItems as Array<Record<string, unknown>>).map(item => String(item.supplyId))))
      for (const supplyId of plannedSupplyIds) {
        const supply = await tx.get(getFarmCollection('supplies').doc(supplyId))
        if (!supply.exists || supply.data()?.archivedAt) throw new FarmError('SUPPLY_UNAVAILABLE', 409, 'Vật tư dự kiến không tồn tại hoặc đã ngừng sử dụng.')
      }
    }
    const now = FieldValue.serverTimestamp()
    const defaults: Record<string, unknown> = { status: resource === 'tasks' ? 'OPEN' : 'ACTIVE', archivedAt: null, createdAt: now, updatedAt: now, createdBy: auth.user.id, updatedBy: auth.user.id, version: 1 }
    const payload = { ...data, ...defaults }
    tx.create(resultRef, payload)
    return { id: resultRef.id, version: 1 } as Record<string, unknown>
  } })
}

export function parseEnvelope(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new FarmError('INVALID_BODY', 400, 'Nội dung gửi lên chưa hợp lệ.')
  const value = input as Record<string, unknown>
  const requestId = typeof value.requestId === 'string' ? value.requestId : ''
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) throw new FarmError('INVALID_REQUEST_ID', 400, 'Thiếu mã yêu cầu hoặc mã không hợp lệ.')
  const payload = { ...value }
  delete payload.requestId
  return { requestId, payload }
}

export async function patchSimpleRecord(resource: FarmResource, id: string, input: unknown) {
  const auth = await requireFarmMember('write')
  if (!validDocumentId(id) || resource === 'members') throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy dữ liệu trong hộ vườn.')
  const { requestId, payload } = parseEnvelope(input)
  const expectedVersion = typeof payload.expectedVersion === 'number' ? payload.expectedVersion : undefined
  delete payload.expectedVersion
  if (!expectedVersion || !Number.isInteger(expectedVersion)) throw new FarmError('INVALID_VERSION', 400, 'Thiếu phiên bản dữ liệu. Hãy tải lại trước khi sửa.')
  const allowed = patchable[resource]
  if (!allowed || !Object.keys(payload).length || Object.keys(payload).some(key => !allowed.has(key))) throw new FarmError('INVALID_PATCH', 400, 'Có trường không được phép sửa trực tiếp.')
  const schema = (farmSchemas as Partial<Record<FarmResource, (typeof farmSchemas)[keyof typeof farmSchemas]>>)[resource]
  if (!schema) throw new FarmError('INVALID_RESOURCE', 405, 'Nhóm dữ liệu này không hỗ trợ sửa trực tiếp.')
  const parsed = schema.partial().parse(payload) as Record<string, unknown>
  const resultRef = getFarmCollection(resource).doc(id)
  const operation = operationReference(requestId)
  const fingerprintPayload = { id, expectedVersion, parsed }
  return runIdempotentTransaction({ requestId, operation: `patch:${resource}`, payload: fingerprintPayload, userId: auth.user.id, refs: { operation, result: resultRef }, transaction: async (tx, replay) => {
    const op = await tx.get(operation)
    if (op.exists) return replay(op.data()?.resultId as string)
    const current = await tx.get(resultRef)
    if (!current.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy dữ liệu trong hộ vườn.')
    const currentData = current.data()!
    if (currentData.version !== expectedVersion) throw new FarmError('VERSION_CONFLICT', 409, 'Dữ liệu đã được người khác cập nhật. Hãy tải lại trước khi lưu.')
    if (resource === 'tasks') {
      const gardenId = String(parsed.gardenId ?? currentData.gardenId)
      const garden = await tx.get(getFarmCollection('gardens').doc(gardenId))
      if (!garden.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy vườn trong hộ.')
      if (garden.data()?.archivedAt) throw new FarmError('GARDEN_ARCHIVED', 409, 'Vườn đang lưu trữ. Hãy khôi phục vườn trước khi sửa lịch.')
      const seasonId = parsed.seasonId === undefined ? currentData.seasonId : parsed.seasonId
      if (typeof seasonId === 'string') {
        const season = await tx.get(getFarmCollection('seasons').doc(seasonId))
        if (!season.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy mùa vụ trong hộ.')
        if (season.data()?.gardenId !== gardenId) throw new FarmError('SEASON_GARDEN_MISMATCH', 400, 'Mùa vụ không thuộc vườn đã chọn.')
        if (season.data()?.status === 'CLOSED') throw new FarmError('SEASON_CLOSED', 409, 'Mùa vụ đã chốt.')
        const dueDate = String(parsed.dueDate ?? currentData.dueDate)
        if (dueDate < String(season.data()?.startDate) || (season.data()?.endDate && dueDate > String(season.data()?.endDate))) throw new FarmError('SEASON_DATE_MISMATCH', 400, 'Ngày hẹn nằm ngoài khoảng mùa vụ.')
      }
      if (Array.isArray(parsed.plannedItems)) {
        const plannedSupplyIds = Array.from(new Set((parsed.plannedItems as Array<Record<string, unknown>>).map(item => String(item.supplyId))))
        for (const supplyId of plannedSupplyIds) {
          const supply = await tx.get(getFarmCollection('supplies').doc(supplyId))
          if (!supply.exists || supply.data()?.archivedAt) throw new FarmError('SUPPLY_UNAVAILABLE', 409, 'Vật tư dự kiến không tồn tại hoặc đã ngừng sử dụng.')
        }
      }
    }
    const update = { ...parsed, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: expectedVersion + 1 }
    tx.update(resultRef, update)
    return { id, ...serializeValue({ ...currentData, ...parsed, version: expectedVersion + 1 }) as Record<string, unknown> }
  } })
}

export async function deleteGardenIfEmpty(id: string) {
  await requireFarmMember('manage')
  if (!validDocumentId(id)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy vườn.')
  const ref = getFarmCollection('gardens').doc(id)
  await ref.firestore.runTransaction(async tx => {
    const garden = await tx.get(ref)
    if (!garden.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy vườn trong hộ.')
    const related = ['tasks', 'careLogs', 'seasons', 'laborEntries', 'expenses', 'harvests', 'sales'].map(name => getFarmCollection(name).where('gardenId', '==', id).limit(1))
    const linked = await Promise.all(related.map(query => tx.get(query)))
    if (linked.some(snapshot => !snapshot.empty)) throw new FarmError('GARDEN_HAS_HISTORY', 409, 'Vườn đã có lịch sử phát sinh. Hãy lưu trữ vườn để giữ nguyên dữ liệu.')
    tx.delete(ref)
  })
  return { id, deleted: true }
}

export async function setGardenArchived(id: string, archived: boolean) {
  const auth = await requireFarmMember('write')
  if (!validDocumentId(id)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy vườn.')
  const ref = getFarmCollection('gardens').doc(id)
  await ref.firestore.runTransaction(async tx => {
    const snapshot = await tx.get(ref)
    if (!snapshot.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy vườn.')
    if (archived) {
      const openTasks = await tx.get(getFarmCollection('tasks').where('gardenId', '==', id).where('status', '==', 'OPEN').limit(1))
      if (!openTasks.empty) throw new FarmError('GARDEN_HAS_OPEN_TASKS', 409, 'Vườn còn lịch mở. Hãy dời hoặc hủy lịch trước khi lưu trữ.')
    }
    tx.update(ref, { archivedAt: archived ? Timestamp.now() : null, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(snapshot.data()?.version ?? 0) + 1 })
  })
  return { id, archived }
}

export async function setSupplyArchived(id: string, archived: boolean) {
  const auth = await requireFarmMember('write')
  if (!validDocumentId(id)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy vật tư.')
  const ref = getFarmCollection('supplies').doc(id)
  await ref.firestore.runTransaction(async tx => {
    const snapshot = await tx.get(ref)
    if (!snapshot.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy vật tư trong hộ.')
    const current = snapshot.data()!
    if (archived && Number(current.onHand ?? 0) > 0) throw new FarmError('SUPPLY_HAS_STOCK', 409, 'Vật tư còn tồn. Hãy dùng hết hoặc kiểm kê tồn trước khi ngừng sử dụng.')
    tx.update(ref, { archivedAt: archived ? Timestamp.now() : null, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(current.version ?? 0) + 1 })
  })
  return { id, archived }
}

function localDateString(date: Date, timeZone = 'Asia/Ho_Chi_Minh') {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

export async function getFarmOverview(search: URLSearchParams) {
  const auth = await requireFarmMember('read')
  const workspace = auth.workspaceRef
  const workspaceData = workspace.get().then(snapshot => snapshot.data() ?? null)
  const gardenId = search.get('gardenId')
  if (gardenId && !validDocumentId(gardenId)) throw new FarmError('INVALID_GARDEN', 400, 'Vườn đã chọn chưa hợp lệ.')
  const today = localDateString(new Date())
  const end = localDateString(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000))
  const gardensQuery = getFarmCollection('gardens').where('archivedAt', '==', null).orderBy('name', 'asc').limit(100).get()
  let overdueQuery: Query = getFarmCollection('tasks').where('status', '==', 'OPEN').where('dueDate', '<', today).orderBy('dueDate', 'asc').orderBy(FieldPath.documentId(), 'asc')
  let upcomingQuery: Query = getFarmCollection('tasks').where('status', '==', 'OPEN').where('dueDate', '>=', today).where('dueDate', '<=', end).orderBy('dueDate', 'asc').orderBy(FieldPath.documentId(), 'asc')
  let logsQuery: Query = getFarmCollection('careLogs').where('status', '==', 'POSTED').orderBy('performedAt', 'desc').orderBy(FieldPath.documentId(), 'desc')
  if (gardenId) {
    overdueQuery = overdueQuery.where('gardenId', '==', gardenId)
    upcomingQuery = upcomingQuery.where('gardenId', '==', gardenId)
    logsQuery = logsQuery.where('gardenId', '==', gardenId)
  }
  const [gardenSnapshot, overdue, upcoming, logs, workspaceSnapshot] = await Promise.all([gardensQuery, overdueQuery.limit(30).get(), upcomingQuery.limit(30).get(), logsQuery.limit(5).get(), workspaceData])
  const selectedGarden = gardenId ? gardenSnapshot.docs.find(doc => doc.id === gardenId) : undefined
  if (gardenId && !selectedGarden) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy vườn đang hoạt động trong hộ.')
  const gardens = gardenSnapshot.docs.map(snapshotDto)
  const gardenNames = new Map(gardens.map((garden: any) => [garden.id, garden.name]))
  const enrich = (doc: QueryDocumentSnapshot) => ({ ...snapshotDto(doc), gardenName: gardenNames.get(doc.get('gardenId')) ?? 'Vườn đã lưu trữ' })
  return {
    workspaceId: workspace.id, role: auth.member.role,
    workspace: workspaceSnapshot ? { name: String(workspaceSnapshot.name ?? 'Nhà vườn'), timeZone: 'Asia/Ho_Chi_Minh' } : null,
    today, selectedGarden: selectedGarden ? snapshotDto(selectedGarden) : null, gardens,
    overdue: overdue.docs.map(enrich), todayTasks: upcoming.docs.filter(doc => doc.get('dueDate') === today).map(enrich),
    upcoming: upcoming.docs.filter(doc => doc.get('dueDate') !== today).map(enrich), recentLogs: logs.docs.map(enrich),
  }
}

