import 'server-only'
import { z } from 'zod'
import { FieldValue, Timestamp, type Query } from 'firebase-admin/firestore'
import { getAdminDb } from '@/lib/firebaseAdmin'
import { expenseSchema, harvestSchema, laborSchema, memberSchema, paymentSchema, saleSchema, seasonSchema } from '../schemas/records'
import { moneyForQuantity, roundProductRatio } from '../domain/money'
import { FarmError, getFarmCollection, requireFarmMember, resolveFarmUser } from './context'
import { parseEnvelope, runIdempotentTransaction, snapshotDto } from './records'

const localNoon = (date: string) => Timestamp.fromMillis(Date.parse(`${date}T12:00:00+07:00`))
const localStart = (date: string) => Timestamp.fromMillis(Date.parse(`${date}T00:00:00+07:00`))
const localEndExclusive = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + 1))
  return localStart(`${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`)
}
const validId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value)
const requestRef = (requestId: string) => getFarmCollection('operations').doc(requestId)
const currentUserStamp = (userId: string) => ({ createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: userId, updatedBy: userId, version: 1 })
const statusFromBalance = (total: number, paid: number) => paid >= total ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID'

function safeAdd(...values: number[]) {
  const sum = values.reduce((total, value) => total + value, 0)
  if (!Number.isSafeInteger(sum)) throw new FarmError('MONEY_OUT_OF_RANGE', 400, 'Tổng tiền vượt giới hạn tính toán chính xác.')
  return sum
}

function dateKey(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() + 1 !== month || parsed.getUTCDate() !== day)
    throw new FarmError('INVALID_DATE', 400, 'Ngày không tồn tại.')
  return value
}

async function readGardenAndSeason(tx: FirebaseFirestore.Transaction, gardenId: string, seasonId: string | null | undefined, date: string) {
  const gardenRef = getFarmCollection('gardens').doc(gardenId)
  const seasonRef = seasonId ? getFarmCollection('seasons').doc(seasonId) : null
  const garden = await tx.get(gardenRef)
  const season = seasonRef ? await tx.get(seasonRef) : null
  if (!garden.exists || garden.data()?.archivedAt) throw new FarmError('GARDEN_UNAVAILABLE', 409, 'Không tìm thấy vườn đang hoạt động.')
  if (seasonId) {
    if (!season?.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy mùa vụ trong hộ.')
    const value = season.data()!
    if (value.gardenId !== gardenId) throw new FarmError('SEASON_GARDEN_MISMATCH', 400, 'Mùa vụ không thuộc vườn đã chọn.')
    if (value.status === 'CLOSED') throw new FarmError('SEASON_CLOSED', 409, 'Mùa vụ đã chốt, không thể ghi phát sinh mới.')
    if (date < String(value.startDate) || (value.endDate && date > String(value.endDate))) throw new FarmError('SEASON_DATE_MISMATCH', 400, 'Ngày phát sinh nằm ngoài khoảng mùa vụ.')
  }
  return { garden, season }
}

function paymentRecord(userId: string, sourceType: string, sourceId: string, amountVnd: number, paidAt: string, direction: 'IN' | 'OUT', extra: Record<string, unknown> = {}) {
  return { sourceType, sourceId, direction, amountVnd, paidAt, method: 'CASH', note: '', counterpartyId: null, counterpartyName: '', reversalOf: null, ...extra, ...currentUserStamp(userId) }
}

export async function createSeason(input: unknown) {
  const auth = await requireFarmMember('write')
  const { requestId, payload } = parseEnvelope(input)
  const parsed = seasonSchema.parse(payload)
  dateKey(parsed.startDate)
  if (parsed.endDate) dateKey(parsed.endDate)
  if (parsed.endDate && parsed.endDate < parsed.startDate) throw new FarmError('INVALID_SEASON_RANGE', 400, 'Ngày kết thúc không được trước ngày bắt đầu.')
  const ref = getFarmCollection('seasons').doc()
  const operation = requestRef(requestId)
  return runIdempotentTransaction({ requestId, operation: 'create-season', payload: parsed, userId: auth.user.id, refs: { operation, result: ref }, transaction: async (tx, replay) => {
    const op = await tx.get(operation)
    if (op.exists) return replay(op.data()?.resultId as string)
    const garden = await tx.get(getFarmCollection('gardens').doc(parsed.gardenId))
    if (!garden.exists || garden.data()?.archivedAt) throw new FarmError('GARDEN_UNAVAILABLE', 409, 'Không tìm thấy vườn đang hoạt động.')
    const openSeasons = await tx.get(getFarmCollection('seasons').where('gardenId', '==', parsed.gardenId).where('status', '==', 'OPEN'))
    const overlaps = openSeasons.docs.some(doc => {
      const existing = doc.data()
      const existingEnd = String(existing.endDate ?? '9999-12-31')
      const nextEnd = parsed.endDate ?? '9999-12-31'
      return parsed.startDate <= existingEnd && existing.startDate <= nextEnd
    })
    if (overlaps) throw new FarmError('SEASON_OVERLAP', 409, 'Khoảng thời gian này trùng với mùa vụ đang mở của vườn.')
    const data = { ...parsed, endDate: parsed.endDate ?? null, status: 'OPEN', closedAt: null, closedBy: null, ...currentUserStamp(auth.user.id) }
    tx.create(ref, data)
    return { id: ref.id, status: 'OPEN', version: 1 }
  } })
}

export async function createLaborOrExpense(resource: 'laborEntries' | 'expenses', input: unknown) {
  const auth = await requireFarmMember('write')
  const { requestId, payload } = parseEnvelope(input)
  const parsed = (resource === 'laborEntries' ? laborSchema : expenseSchema).parse(payload) as Record<string, any>
  const occurredAt = dateKey(String(resource === 'laborEntries' ? parsed.workedAt : parsed.incurredAt))
  let amountVnd: number
  if (resource === 'laborEntries') {
    const quantityMilli = Math.round(Number(parsed.quantity) * 1000)
    if (!Number.isSafeInteger(quantityMilli) || quantityMilli <= 0 || Math.abs(Number(parsed.quantity) - quantityMilli / 1000) > 1e-8)
      throw new FarmError('INVALID_LABOR_QUANTITY', 400, 'Số lượng công tối đa 3 chữ số thập phân.')
    amountVnd = parsed.unit === 'JOB' ? parsed.rateVnd : moneyForQuantity(quantityMilli, parsed.rateVnd, 1000)
    if (!Number.isSafeInteger(amountVnd) || amountVnd < 0) throw new FarmError('MONEY_OUT_OF_RANGE', 400, 'Tiền công vượt giới hạn tính toán chính xác.')
  } else amountVnd = parsed.amountVnd
  const paidVnd = Number(parsed.paidVnd ?? 0)
  if (!Number.isSafeInteger(paidVnd) || paidVnd < 0 || paidVnd > amountVnd) throw new FarmError('PAYMENT_EXCEEDS_AMOUNT', 400, 'Số đã trả không được vượt khoản phải trả.')
  const ref = getFarmCollection(resource).doc()
  const operation = requestRef(requestId)
  return runIdempotentTransaction({ requestId, operation: `create-${resource}`, payload: { ...parsed, amountVnd }, userId: auth.user.id, refs: { operation, result: ref }, transaction: async (tx, replay) => {
    const op = await tx.get(operation)
    if (op.exists) return replay(op.data()?.resultId as string)
    const { garden, season } = await readGardenAndSeason(tx, parsed.gardenId, parsed.seasonId, occurredAt)
    let linkedCareLog: FirebaseFirestore.DocumentSnapshot | null = null
    if (resource === 'laborEntries' && parsed.careLogId) {
      linkedCareLog = await tx.get(getFarmCollection('careLogs').doc(parsed.careLogId))
      if (!linkedCareLog.exists || linkedCareLog.data()?.status !== 'POSTED' || linkedCareLog.data()?.gardenId !== parsed.gardenId || (linkedCareLog.data()?.seasonId ?? null) !== (parsed.seasonId ?? null))
        throw new FarmError('CARE_LOG_LINK_MISMATCH', 409, 'Nhật ký liên kết không còn hiệu lực hoặc không thuộc cùng vườn và vụ.')
    }
    if (resource === 'expenses' && parsed.careLogId) {
      linkedCareLog = await tx.get(getFarmCollection('careLogs').doc(parsed.careLogId))
      if (!linkedCareLog.exists || linkedCareLog.data()?.status !== 'POSTED' || linkedCareLog.data()?.gardenId !== parsed.gardenId || (linkedCareLog.data()?.seasonId ?? null) !== (parsed.seasonId ?? null))
        throw new FarmError('CARE_LOG_LINK_MISMATCH', 409, 'Nhật ký liên kết không còn hiệu lực hoặc không thuộc cùng vườn và vụ.')
    }
    let worker: FirebaseFirestore.DocumentSnapshot | null = null
    if (resource === 'laborEntries' && parsed.workerId) {
      worker = await tx.get(getFarmCollection('workers').doc(parsed.workerId))
      if (!worker.exists || worker.data()?.active === false) throw new FarmError('WORKER_UNAVAILABLE', 409, 'Không tìm thấy nhân công đang hoạt động.')
    }
    const name = resource === 'laborEntries' && worker ? String(worker.data()?.name) : parsed.workerName
    const data = resource === 'laborEntries'
      ? { ...parsed, workerNameSnapshot: name, amountVnd, paidVnd, status: statusFromBalance(amountVnd, paidVnd), ...currentUserStamp(auth.user.id) }
      : { ...parsed, paidVnd, status: statusFromBalance(amountVnd, paidVnd), ...currentUserStamp(auth.user.id) }
    tx.create(ref, data)
    if (paidVnd > 0) {
      const paymentRef = getFarmCollection('payments').doc()
      tx.create(paymentRef, paymentRecord(auth.user.id, resource === 'laborEntries' ? 'LABOR' : 'EXPENSE', ref.id, paidVnd, occurredAt, 'OUT', {
        counterpartyId: resource === 'laborEntries' ? parsed.workerId ?? null : null,
        counterpartyName: resource === 'laborEntries' ? name : String(parsed.payee ?? ''),
        gardenId: parsed.gardenId, seasonId: parsed.seasonId ?? null,
      }))
    }
    return { id: ref.id, amountVnd, paidVnd, dueVnd: amountVnd - paidVnd, status: statusFromBalance(amountVnd, paidVnd), gardenName: garden.data()?.name, seasonName: season?.data()?.name ?? null }
  } })
}

export async function createHarvest(input: unknown) {
  const auth = await requireFarmMember('write')
  const { requestId, payload } = parseEnvelope(input)
  const itemInputs = Array.isArray(payload.items) ? payload.items : [payload]
  if (itemInputs.length < 1 || itemInputs.length > 20) throw new FarmError('INVALID_HARVEST_BATCH', 400, 'Một đợt thu hoạch cần từ 1 đến 20 hạng.')
  const batchId = typeof payload.batchId === 'string' && validId(payload.batchId) ? payload.batchId : undefined
  const common = { gardenId: payload.gardenId, seasonId: payload.seasonId ?? null, harvestedAt: payload.harvestedAt, note: payload.note ?? '' }
  const parsedItems = itemInputs.map((item: any) => harvestSchema.parse({ ...common, fruitType: item.fruitType, grade: item.grade, harvestedQtyG: item.harvestedQtyG, lostQtyG: item.lostQtyG ?? 0, ...(batchId ? { batchId } : {}) }))
  const occurredAt = dateKey(parsedItems[0].harvestedAt)
  if (parsedItems.some(item => item.harvestedAt !== occurredAt || item.gardenId !== common.gardenId || (item.seasonId ?? null) !== common.seasonId)) throw new FarmError('INVALID_HARVEST_BATCH', 400, 'Các hạng trong một đợt phải cùng vườn, vụ và ngày thu.')
  if (parsedItems.some(item => item.lostQtyG > item.harvestedQtyG)) throw new FarmError('LOSS_EXCEEDS_HARVEST', 400, 'Hao hụt không được vượt khối lượng thu.')
  const refs = parsedItems.map(() => getFarmCollection('harvests').doc())
  const operation = requestRef(requestId)
  return runIdempotentTransaction({ requestId, operation: 'create-harvest', payload: { batchId, items: parsedItems }, userId: auth.user.id, refs: { operation, result: refs[0] }, transaction: async (tx, replay) => {
    const op = await tx.get(operation)
    if (op.exists) return replay(op.data()?.resultId as string)
    await readGardenAndSeason(tx, common.gardenId as string, common.seasonId as string | null, occurredAt)
    const actualBatchId = batchId ?? refs[0].id
    const output = parsedItems.map((item, index) => ({ ...item, batchId: actualBatchId, soldQtyG: 0, status: 'POSTED', ...currentUserStamp(auth.user.id), id: refs[index].id }))
    output.forEach((item, index) => { const { id, ...data } = item; tx.create(refs[index], data) })
    return { id: refs[0].id, batchId: actualBatchId, items: output }
  } })
}

export async function createSale(input: unknown) {
  const auth = await requireFarmMember('write')
  const { requestId, payload } = parseEnvelope(input)
  const parsed = saleSchema.parse(payload)
  const soldAt = dateKey(parsed.soldAt)
  const grouped = new Map<string, { qtyG: number; pricePerKgVnd: number }>()
  for (const item of parsed.items) {
    const current = grouped.get(item.harvestId)
    if (current && current.pricePerKgVnd !== item.pricePerKgVnd) throw new FarmError('DUPLICATE_HARVEST_PRICE', 400, 'Gộp các dòng cùng đợt thu hoạch với một đơn giá.')
    grouped.set(item.harvestId, { qtyG: safeAdd(current?.qtyG ?? 0, item.qtyG), pricePerKgVnd: item.pricePerKgVnd })
  }
  const ref = getFarmCollection('sales').doc()
  const operation = requestRef(requestId)
  return runIdempotentTransaction({ requestId, operation: 'create-sale', payload: parsed, userId: auth.user.id, refs: { operation, result: ref }, transaction: async (tx, replay) => {
    const op = await tx.get(operation)
    if (op.exists) return replay(op.data()?.resultId as string)
    const { garden, season } = await readGardenAndSeason(tx, parsed.gardenId, parsed.seasonId, soldAt)
    let buyer: FirebaseFirestore.DocumentSnapshot | null = null
    if (parsed.buyerId) {
      buyer = await tx.get(getFarmCollection('buyers').doc(parsed.buyerId))
      if (!buyer.exists || buyer.data()?.archivedAt) throw new FarmError('BUYER_UNAVAILABLE', 409, 'Không tìm thấy người mua đang hoạt động.')
    }
    const harvestRefs = new Map<string, FirebaseFirestore.DocumentReference>()
    const harvestSnapshots = new Map<string, FirebaseFirestore.DocumentSnapshot>()
    for (const id of Array.from(grouped.keys())) harvestRefs.set(id, getFarmCollection('harvests').doc(id))
    for (const [id, harvestRef] of Array.from(harvestRefs.entries())) harvestSnapshots.set(id, await tx.get(harvestRef))
    const saleItems: Array<Record<string, unknown>> = []
    let totalVnd = 0
    for (const [harvestId, item] of Array.from(grouped.entries())) {
      const snap = harvestSnapshots.get(harvestId)!
      if (!snap.exists || snap.data()?.status === 'CANCELLED') throw new FarmError('HARVEST_UNAVAILABLE', 409, 'Không tìm thấy đợt thu hoạch còn hiệu lực.')
      const harvest = snap.data()!
      if (harvest.gardenId !== parsed.gardenId || (harvest.seasonId ?? null) !== (parsed.seasonId ?? null)) throw new FarmError('HARVEST_SCOPE_MISMATCH', 400, 'Đợt thu hoạch không thuộc cùng vườn và vụ với phiếu bán.')
      if (soldAt < String(harvest.harvestedAt)) throw new FarmError('SALE_BEFORE_HARVEST', 400, 'Ngày bán không được trước ngày thu hoạch.')
      const available = Number(harvest.harvestedQtyG) - Number(harvest.lostQtyG ?? 0) - Number(harvest.soldQtyG ?? 0)
      if (item.qtyG > available) throw new FarmError('INSUFFICIENT_HARVEST', 409, `${harvest.fruitType} ${harvest.grade}: còn ${Math.max(0, available)} g, yêu cầu ${item.qtyG} g.`)
      const lineTotalVnd = roundProductRatio(item.qtyG, item.pricePerKgVnd, 1000)
      totalVnd = safeAdd(totalVnd, lineTotalVnd)
      saleItems.push({ harvestId, fruitType: harvest.fruitType, grade: harvest.grade, qtyG: item.qtyG, pricePerKgVnd: item.pricePerKgVnd, lineTotalVnd })
    }
    if (parsed.receivedVnd > totalVnd) throw new FarmError('PAYMENT_EXCEEDS_AMOUNT', 400, 'Số thu ngay không được vượt tổng phiếu bán.')
    const buyerName = buyer ? String(buyer.data()?.name) : parsed.buyerName
    const sale = { gardenId: parsed.gardenId, seasonId: parsed.seasonId ?? null, gardenNameSnapshot: String(garden.data()?.name), seasonNameSnapshot: String(season?.data()?.name ?? ''), buyerId: parsed.buyerId ?? null, buyerNameSnapshot: buyerName, soldAt, dueDate: parsed.dueDate ?? null, note: parsed.note, items: saleItems, totalVnd, receivedVnd: parsed.receivedVnd, dueVnd: totalVnd - parsed.receivedVnd, status: 'POSTED', ...currentUserStamp(auth.user.id) }
    tx.create(ref, sale)
    for (const [harvestId, item] of Array.from(grouped.entries())) {
      const snap = harvestSnapshots.get(harvestId)!
      tx.update(harvestRefs.get(harvestId)!, { soldQtyG: Number(snap.data()?.soldQtyG ?? 0) + item.qtyG, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(snap.data()?.version ?? 1) + 1 })
    }
    if (parsed.receivedVnd > 0) {
      const paymentRef = getFarmCollection('payments').doc()
      tx.create(paymentRef, paymentRecord(auth.user.id, 'SALE', ref.id, parsed.receivedVnd, soldAt, 'IN', { counterpartyId: parsed.buyerId ?? null, counterpartyName: buyerName, gardenId: parsed.gardenId, seasonId: parsed.seasonId ?? null }))
    }
    return { id: ref.id, totalVnd, receivedVnd: parsed.receivedVnd, dueVnd: totalVnd - parsed.receivedVnd, status: statusFromBalance(totalVnd, parsed.receivedVnd), itemCount: saleItems.length }
  } })
}

export async function cancelSale(id: string, input: unknown) {
  const auth = await requireFarmMember('manage')
  if (!validId(id)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy phiếu bán.')
  const { requestId, payload } = parseEnvelope(input)
  const parsed = z.object({ reason: z.string().trim().min(3).max(1000), expectedVersion: z.number().int().positive() }).strict().parse(payload)
  const ref = getFarmCollection('sales').doc(id)
  const operation = requestRef(requestId)
  return runIdempotentTransaction({ requestId, operation: 'cancel-sale', payload: { id, ...parsed }, userId: auth.user.id, refs: { operation, result: ref }, transaction: async (tx, replay) => {
    const op = await tx.get(operation)
    if (op.exists) return replay(op.data()?.resultId as string)
    const saleSnapshot = await tx.get(ref)
    if (!saleSnapshot.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy phiếu bán trong hộ.')
    const sale = saleSnapshot.data()!
    if (Number(sale.version ?? 1) !== parsed.expectedVersion) throw new FarmError('VERSION_CONFLICT', 409, 'Phiếu bán đã thay đổi. Hãy tải lại trước khi hủy.')
    if (sale.status !== 'POSTED') throw new FarmError('SALE_NOT_POSTED', 409, 'Chỉ phiếu bán còn hiệu lực mới có thể hủy.')
    if (Number(sale.receivedVnd ?? 0) > 0) throw new FarmError('RELATED_PAYMENT_OPEN', 409, 'Hãy đảo toàn bộ khoản thu liên kết trước khi hủy phiếu bán.')
    if (typeof sale.seasonId === 'string') {
      const season = await tx.get(getFarmCollection('seasons').doc(sale.seasonId))
      if (season.exists && season.data()?.status === 'CLOSED') throw new FarmError('SEASON_CLOSED', 409, 'Mùa vụ đã chốt. Hãy mở lại vụ trước khi đảo phiếu bán.')
    }
    const quantities = new Map<string, number>()
    for (const item of sale.items as Array<Record<string, unknown>>) quantities.set(String(item.harvestId), safeAdd(quantities.get(String(item.harvestId)) ?? 0, Number(item.qtyG)))
    const harvestRefs = new Map<string, FirebaseFirestore.DocumentReference>()
    const harvests = new Map<string, FirebaseFirestore.DocumentSnapshot>()
    for (const harvestId of Array.from(quantities.keys())) harvestRefs.set(harvestId, getFarmCollection('harvests').doc(harvestId))
    for (const [harvestId, harvestRef] of Array.from(harvestRefs.entries())) harvests.set(harvestId, await tx.get(harvestRef))
    for (const [harvestId, qty] of Array.from(quantities.entries())) {
      const harvest = harvests.get(harvestId)
      if (!harvest?.exists || Number(harvest.get('soldQtyG') ?? 0) < qty) throw new FarmError('HARVEST_LEDGER_MISMATCH', 409, 'Sản lượng đã bán không khớp phiếu này; cần đối soát trước khi hủy.')
    }
    for (const [harvestId, qty] of Array.from(quantities.entries())) {
      const harvest = harvests.get(harvestId)!
      tx.update(harvestRefs.get(harvestId)!, { soldQtyG: Number(harvest.get('soldQtyG') ?? 0) - qty, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(harvest.get('version') ?? 1) + 1 })
    }
    tx.update(ref, { status: 'CANCELLED', cancelReason: parsed.reason, cancelledAt: FieldValue.serverTimestamp(), cancelledBy: auth.user.id, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(sale.version ?? 1) + 1 })
    return { id, status: 'CANCELLED', releasedQtyG: Array.from(quantities.values()).reduce((sum, qty) => sum + qty, 0) }
  } })
}

const paymentSources = {
  PURCHASE: { collection: 'purchases', amount: 'totalVnd', paid: 'paidVnd', direction: 'OUT', date: 'purchasedAt' },
  LABOR: { collection: 'laborEntries', amount: 'amountVnd', paid: 'paidVnd', direction: 'OUT', date: 'workedAt' },
  EXPENSE: { collection: 'expenses', amount: 'amountVnd', paid: 'paidVnd', direction: 'OUT', date: 'incurredAt' },
  SALE: { collection: 'sales', amount: 'totalVnd', paid: 'receivedVnd', direction: 'IN', date: 'soldAt' },
} as const

function balanceStatus(total: number, paid: number, dueDate?: unknown) {
  const status = statusFromBalance(total, paid)
  return status !== 'PAID' && typeof dueDate === 'string' && dueDate < new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()) ? 'OVERDUE' : status
}

export async function createPayment(input: unknown) {
  const auth = await requireFarmMember('write')
  const { requestId, payload } = parseEnvelope(input)
  const parsed = paymentSchema.parse(payload)
  const paidAt = dateKey(parsed.paidAt)
  const ref = getFarmCollection('payments').doc()
  const sourceConfig = paymentSources[parsed.sourceType]
  const sourceRef = getFarmCollection(sourceConfig.collection).doc(parsed.sourceId)
  const operation = requestRef(requestId)
  return runIdempotentTransaction({ requestId, operation: 'create-payment', payload: parsed, userId: auth.user.id, refs: { operation, result: ref }, transaction: async (tx, replay) => {
    const op = await tx.get(operation)
    if (op.exists) return replay(op.data()?.resultId as string)
    const source = await tx.get(sourceRef)
    if (!source.exists || source.data()?.status === 'CANCELLED' || (parsed.sourceType === 'PURCHASE' && source.data()?.status !== 'POSTED') || (parsed.sourceType === 'SALE' && source.data()?.status !== 'POSTED')) throw new FarmError('SOURCE_UNAVAILABLE', 409, 'Không tìm thấy chứng từ đã ghi sổ và còn hiệu lực để thu/trả.')
    const sourceData = source.data()!
    const amount = Number(sourceData[sourceConfig.amount] ?? 0)
    const paid = Number(sourceData[sourceConfig.paid] ?? 0)
    if (parsed.amountVnd > amount - paid) throw new FarmError('PAYMENT_EXCEEDS_BALANCE', 409, `Số dư chứng từ chỉ còn ${Math.max(0, amount - paid)} đồng.`)
    const direction = sourceConfig.direction
    const counterpartyName = parsed.sourceType === 'SALE' ? String(sourceData.buyerNameSnapshot ?? '') : parsed.sourceType === 'PURCHASE' ? String(sourceData.supplierNameSnapshot ?? '') : parsed.sourceType === 'LABOR' ? String(sourceData.workerNameSnapshot ?? '') : String(sourceData.payee ?? '')
    const payment = { sourceType: parsed.sourceType, sourceId: parsed.sourceId, direction, amountVnd: parsed.amountVnd, paidAt, method: parsed.method, note: parsed.note, counterpartyId: null, counterpartyName, gardenId: sourceData.gardenId ?? null, seasonId: sourceData.seasonId ?? null, reversalOf: null, ...currentUserStamp(auth.user.id) }
    const paidAfter = paid + parsed.amountVnd
    const status = statusFromBalance(amount, paidAfter)
    tx.create(ref, payment)
    tx.update(sourceRef, { [sourceConfig.paid]: paidAfter, status, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(sourceData.version ?? 1) + 1 })
    return { id: ref.id, sourceType: parsed.sourceType, sourceId: parsed.sourceId, direction, amountVnd: parsed.amountVnd, paidAfterVnd: paidAfter, dueVnd: amount - paidAfter, status: balanceStatus(amount, paidAfter, sourceData.dueDate) }
  } })
}

export async function reversePayment(id: string, input: unknown) {
  const auth = await requireFarmMember('manage')
  if (!validId(id)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy giao dịch.')
  const { requestId, payload } = parseEnvelope(input)
  const schema = z.object({ reason: z.string().trim().min(3).max(500), expectedVersion: z.number().int().positive() }).strict()
  const parsed = schema.parse(payload)
  const originalRef = getFarmCollection('payments').doc(id)
  const reversalRef = getFarmCollection('payments').doc()
  const operation = requestRef(requestId)
  return runIdempotentTransaction({ requestId, operation: 'reverse-payment', payload: { id, ...parsed }, userId: auth.user.id, refs: { operation, result: reversalRef }, transaction: async (tx, replay) => {
    const op = await tx.get(operation)
    if (op.exists) return replay(op.data()?.resultId as string)
    const originalSnap = await tx.get(originalRef)
    if (!originalSnap.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy giao dịch gốc.')
    const original = originalSnap.data()!
    if (original.reversalOf) throw new FarmError('CANNOT_REVERSE_REVERSAL', 409, 'Không thể đảo một giao dịch đảo.')
    if (Number(original.version ?? 1) !== parsed.expectedVersion) throw new FarmError('VERSION_CONFLICT', 409, 'Giao dịch đã thay đổi. Hãy tải lại trước khi đảo.')
    const previousReversals = await tx.get(getFarmCollection('payments').where('reversalOf', '==', id).limit(1))
    if (!previousReversals.empty) throw new FarmError('PAYMENT_ALREADY_REVERSED', 409, 'Giao dịch này đã được đảo.')
    const config = paymentSources[original.sourceType as keyof typeof paymentSources]
    if (!config) throw new FarmError('INVALID_PAYMENT_SOURCE', 409, 'Loại chứng từ của giao dịch không hợp lệ.')
    const sourceRef = getFarmCollection(config.collection).doc(String(original.sourceId))
    const source = await tx.get(sourceRef)
    if (!source.exists) throw new FarmError('SOURCE_UNAVAILABLE', 409, 'Không tìm thấy chứng từ gốc.')
    const sourceData = source.data()!
    const paid = Number(sourceData[config.paid] ?? 0)
    const amount = Math.abs(Number(original.amountVnd ?? 0))
    if (paid < amount) throw new FarmError('PAYMENT_LEDGER_MISMATCH', 409, 'Số dư chứng từ không khớp lịch sử thu chi.')
    const paidAfter = paid - amount
    const status = statusFromBalance(Number(sourceData[config.amount] ?? 0), paidAfter)
    const reversal = { ...original, amountVnd: -amount, reversalOf: id, reverseReason: parsed.reason, reversedAt: FieldValue.serverTimestamp(), ...currentUserStamp(auth.user.id) }
    tx.create(reversalRef, reversal)
    tx.update(originalRef, { reversedBy: reversalRef.id, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(original.version ?? 1) + 1 })
    tx.update(sourceRef, { [config.paid]: paidAfter, status, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(sourceData.version ?? 1) + 1 })
    return { id: reversalRef.id, reversalOf: id, sourceId: original.sourceId, amountVnd: -amount, paidAfterVnd: paidAfter, dueVnd: Number(sourceData[config.amount]) - paidAfter, status }
  } })
}

export async function changeSeasonStatus(id: string, action: 'close' | 'reopen', input: unknown) {
  const auth = await requireFarmMember(action === 'close' ? 'write' : 'manage')
  if (!validId(id)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy mùa vụ.')
  const { requestId, payload } = parseEnvelope(input)
  const parsed = z.object({ reason: z.string().trim().min(3).max(1000), expectedVersion: z.number().int().positive(), confirm: z.literal(true) }).strict().parse(payload)
  const ref = getFarmCollection('seasons').doc(id)
  const eventRef = getFarmCollection('seasonEvents').doc()
  const operation = requestRef(requestId)
  return runIdempotentTransaction({ requestId, operation: `season-${action}`, payload: { id, ...parsed }, userId: auth.user.id, refs: { operation, result: ref }, transaction: async (tx, replay) => {
    const op = await tx.get(operation)
    if (op.exists) return replay(op.data()?.resultId as string)
    const snapshot = await tx.get(ref)
    if (!snapshot.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy mùa vụ trong hộ.')
    const season = snapshot.data()!
    if (Number(season.version ?? 1) !== parsed.expectedVersion) throw new FarmError('VERSION_CONFLICT', 409, 'Mùa vụ đã thay đổi. Hãy tải lại trước khi xác nhận.')
    if (action === 'close' && season.status === 'CLOSED') throw new FarmError('SEASON_ALREADY_CLOSED', 409, 'Mùa vụ đã chốt.')
    if (action === 'reopen' && season.status !== 'CLOSED') throw new FarmError('SEASON_NOT_CLOSED', 409, 'Chỉ mùa vụ đã chốt mới có thể mở lại.')
    if (action === 'reopen') {
      const openSeasons = await tx.get(getFarmCollection('seasons').where('gardenId', '==', season.gardenId).where('status', '==', 'OPEN'))
      const seasonEnd = String(season.endDate ?? '9999-12-31')
      const overlaps = openSeasons.docs.some(doc => {
        const current = doc.data()
        return String(season.startDate) <= String(current.endDate ?? '9999-12-31') && String(current.startDate) <= seasonEnd
      })
      if (overlaps) throw new FarmError('SEASON_OVERLAP', 409, 'Không thể mở lại vì khoảng ngày trùng với một mùa vụ đang mở.')
    }
    let warnings: Record<string, unknown> = {}
    if (action === 'close') {
      const [tasks, drafts, logs, labor, expenses, harvests] = await Promise.all([
        tx.get(getFarmCollection('tasks').where('seasonId', '==', id).where('status', '==', 'OPEN')),
        tx.get(getFarmCollection('sales').where('seasonId', '==', id).where('status', '==', 'DRAFT')),
        tx.get(getFarmCollection('careLogs').where('seasonId', '==', id).where('status', '==', 'POSTED')),
        tx.get(getFarmCollection('laborEntries').where('seasonId', '==', id)),
        tx.get(getFarmCollection('expenses').where('seasonId', '==', id)),
        tx.get(getFarmCollection('harvests').where('seasonId', '==', id)),
      ])
      const unknownCosts = logs.docs.filter(doc => doc.get('materialCostComplete') === false || doc.get('hasUnknownMaterialCost') === true).length
      const openDebt = [...labor.docs, ...expenses.docs].filter(doc => Number(doc.get('paidVnd') ?? 0) < Number(doc.get('amountVnd') ?? 0)).length
      const unsoldQtyG = harvests.docs.reduce((sum, doc) => sum + Math.max(0, Number(doc.get('harvestedQtyG') ?? 0) - Number(doc.get('lostQtyG') ?? 0) - Number(doc.get('soldQtyG') ?? 0)), 0)
      warnings = { openTasks: tasks.size, draftSales: drafts.size, logsWithUnknownMaterialCost: unknownCosts, openLaborOrExpenseDebts: openDebt, unsoldQtyG }
    }
    const now = FieldValue.serverTimestamp()
    const update = action === 'close'
      ? { status: 'CLOSED', closedAt: now, closedBy: auth.user.id, closeReason: parsed.reason }
      : { status: 'OPEN', closedAt: null, closedBy: null, reopenReason: parsed.reason, reopenedAt: now, reopenedBy: auth.user.id }
    tx.update(ref, { ...update, updatedAt: now, updatedBy: auth.user.id, version: Number(season.version ?? 1) + 1 })
    tx.create(eventRef, { seasonId: id, action: action.toUpperCase(), reason: parsed.reason, warnings, actorId: auth.user.id, createdAt: now })
    return { id, status: action === 'close' ? 'CLOSED' : 'OPEN', warnings, reason: parsed.reason }
  } })
}

export async function addFarmMember(input: unknown) {
  const auth = await requireFarmMember('manage')
  const { requestId, payload } = parseEnvelope(input)
  const parsed = memberSchema.parse(payload)
  const target = await resolveFarmUser(parsed.userId)
  const ref = getFarmCollection('members').doc(target.id)
  const operation = requestRef(requestId)
  return runIdempotentTransaction({ requestId, operation: 'add-farm-member', payload: { targetId: target.id, role: parsed.role, active: parsed.active }, userId: auth.user.id, refs: { operation, result: ref }, transaction: async (tx, replay) => {
    const op = await tx.get(operation)
    if (op.exists) return replay(op.data()?.resultId as string)
    const existing = await tx.get(ref)
    const account = await tx.get(getAdminDb().collection('shopbebangcom').doc('users').collection('users').doc(target.id))
    if (!account.exists || account.data()?.status !== 'active') throw new FarmError('USER_NOT_FOUND', 404, 'Tài khoản không còn hoạt động.')
    if (existing.exists && existing.data()?.active === true) throw new FarmError('MEMBER_EXISTS', 409, 'Tài khoản này đã là thành viên của hộ vườn.')
    const data = { userId: target.id, displayName: target.displayName, username: target.username ?? null, role: parsed.role, active: parsed.active, ...currentUserStamp(auth.user.id) }
    if (existing.exists) tx.set(ref, { ...data, createdAt: existing.data()?.createdAt ?? FieldValue.serverTimestamp(), createdBy: existing.data()?.createdBy ?? auth.user.id, version: Number(existing.data()?.version ?? 0) + 1 })
    else tx.create(ref, data)
    return { id: target.id, role: parsed.role, active: parsed.active, displayName: target.displayName, username: target.username ?? null }
  } })
}

export async function updateFarmMember(id: string, input: unknown) {
  const auth = await requireFarmMember('manage')
  if (!validId(id)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy thành viên.')
  const { requestId, payload } = parseEnvelope(input)
  const parsed = z.object({ role: z.enum(['OWNER', 'EDITOR', 'VIEWER']), active: z.boolean(), expectedVersion: z.number().int().positive() }).strict().parse(payload)
  const ref = getFarmCollection('members').doc(id)
  const operation = requestRef(requestId)
  return runIdempotentTransaction({ requestId, operation: 'update-farm-member', payload: { id, ...parsed }, userId: auth.user.id, refs: { operation, result: ref }, transaction: async (tx, replay) => {
    const op = await tx.get(operation)
    if (op.exists) return replay(op.data()?.resultId as string)
    const current = await tx.get(ref)
    if (!current.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy thành viên trong hộ.')
    const value = current.data()!
    if (parsed.active) {
      const account = await tx.get(getAdminDb().collection('shopbebangcom').doc('users').collection('users').doc(id))
      if (!account.exists || account.data()?.status !== 'active') throw new FarmError('USER_NOT_FOUND', 404, 'Không thể kích hoạt thành viên vì tài khoản đăng nhập đã ngừng hoạt động.')
    }
    if (Number(value.version ?? 1) !== parsed.expectedVersion) throw new FarmError('VERSION_CONFLICT', 409, 'Thành viên đã được cập nhật ở nơi khác.')
    if (value.role === 'OWNER' && value.active === true && (parsed.role !== 'OWNER' || !parsed.active)) {
      const owners = await tx.get(getFarmCollection('members').where('role', '==', 'OWNER').where('active', '==', true))
      if (owners.size <= 1) throw new FarmError('LAST_OWNER', 409, 'Hộ vườn cần giữ ít nhất một chủ vườn đang hoạt động.')
    }
    tx.update(ref, { role: parsed.role, active: parsed.active, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: parsed.expectedVersion + 1 })
    return { id, role: parsed.role, active: parsed.active, version: parsed.expectedVersion + 1 }
  } })
}

type ReportRow = Record<string, any> & { id: string }
async function fetchReportRows(collection: string, dateField: string, from: string, to: string, gardenId: string | null, seasonId: string | null, timestamp = false) {
  let query: Query = getFarmCollection(collection)
  if (gardenId) query = query.where('gardenId', '==', gardenId)
  if (seasonId) query = query.where('seasonId', '==', seasonId)
  if (timestamp) query = query.where(dateField, '>=', localStart(from)).where(dateField, '<', localEndExclusive(to))
  else query = query.where(dateField, '>=', from).where(dateField, '<=', to)
  const snapshot = await query.get()
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as ReportRow)
}

export async function getFarmReport(search: URLSearchParams) {
  const auth = await requireFarmMember('read')
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
  const from = dateKey(search.get('from') ?? `${today.slice(0, 4)}-01-01`)
  const to = dateKey(search.get('to') ?? today)
  const gardenId = search.get('gardenId') || null
  const seasonId = search.get('seasonId') || null
  if (from > to) throw new FarmError('INVALID_REPORT_RANGE', 400, 'Ngày bắt đầu không được sau ngày kết thúc.')
  if ((gardenId && !validId(gardenId)) || (seasonId && !validId(seasonId))) throw new FarmError('INVALID_REPORT_FILTER', 400, 'Bộ lọc vườn hoặc mùa vụ không hợp lệ.')
  const [logs, labor, expenses, sales, periodHarvests, allHarvests, payments, gardensSnap, seasonsSnap, workspaceSnap] = await Promise.all([
    fetchReportRows('careLogs', 'performedAt', from, to, gardenId, seasonId, true),
    fetchReportRows('laborEntries', 'workedAt', from, to, gardenId, seasonId),
    fetchReportRows('expenses', 'incurredAt', from, to, gardenId, seasonId),
    fetchReportRows('sales', 'soldAt', from, to, gardenId, seasonId),
    fetchReportRows('harvests', 'harvestedAt', from, to, gardenId, seasonId),
    (async () => { let q: Query = getFarmCollection('harvests'); if (gardenId) q = q.where('gardenId', '==', gardenId); if (seasonId) q = q.where('seasonId', '==', seasonId); return (await q.get()).docs.map(doc => ({ id: doc.id, ...doc.data() }) as ReportRow) })(),
    fetchReportRows('payments', 'paidAt', from, to, null, null),
    getFarmCollection('gardens').where('archivedAt', '==', null).get(),
    getFarmCollection('seasons').get(),
    auth.workspaceRef.get(),
  ])
  const effectiveLogs = logs.filter(item => item.status === 'POSTED')
  const effectiveLabor = labor.filter(item => item.status !== 'CANCELLED')
  const effectiveExpenses = expenses.filter(item => item.status !== 'CANCELLED')
  const effectiveSales = sales.filter(item => item.status === 'POSTED')
  const effectiveHarvests = periodHarvests.filter(item => item.status !== 'CANCELLED')
  const currentHarvests = allHarvests.filter(item => item.status !== 'CANCELLED')
  if (gardenId && !gardensSnap.docs.some(doc => doc.id === gardenId)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy vườn trong hộ.')
  if (seasonId && !seasonsSnap.docs.some(doc => doc.id === seasonId)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy mùa vụ trong hộ.')
  const costByType = new Map<string, number>()
  const docs: Array<Record<string, unknown>> = []
  const buckets = new Map<string, { gardenId: string | null; seasonId: string | null; cost: number; revenue: number; harvestG: number; area: number | null }>()
  const gardenNames = new Map(gardensSnap.docs.map(doc => [doc.id, String(doc.get('name') ?? '')]))
  const seasonNames = new Map(seasonsSnap.docs.map(doc => [doc.id, String(doc.get('name') ?? '')]))
  const getBucket = (garden: string | null, season: string | null) => {
    const key = `${garden ?? 'none'}:${season ?? 'none'}`
    if (!buckets.has(key)) {
      const seasonDoc = season ? seasonsSnap.docs.find(doc => doc.id === season) : undefined
      const gardenDoc = garden ? gardensSnap.docs.find(doc => doc.id === garden) : undefined
      const area = Number(seasonDoc?.get('areaCongSnapshot') ?? gardenDoc?.get('areaCong'))
      buckets.set(key, { gardenId: garden, seasonId: season, cost: 0, revenue: 0, harvestG: 0, area: Number.isFinite(area) && area > 0 ? area : null })
    }
    return buckets.get(key)!
  }
  let totalCostVnd = 0
  let revenueVnd = 0
  let unknownMaterialLogs = 0
  for (const log of effectiveLogs) {
    const material = Number(log.materialCostVnd ?? 0)
    const laborCost = 0
    const otherCost = 0
    totalCostVnd = safeAdd(totalCostVnd, material)
    costByType.set('Vật tư đã định giá', safeAdd(costByType.get('Vật tư đã định giá') ?? 0, material))
    if (log.materialCostComplete === false || log.hasUnknownMaterialCost === true) unknownMaterialLogs += 1
    const bucket = getBucket(log.gardenId ?? null, log.seasonId ?? null); bucket.cost = safeAdd(bucket.cost, material)
    docs.push({ id: log.id, type: 'CARE_LOG', date: log.performedAt, label: log.title, amountVnd: material, href: `/farm/logs?record=${encodeURIComponent(log.id)}` })
    void laborCost; void otherCost
  }
  for (const entry of effectiveLabor) {
    const amount = Number(entry.amountVnd ?? 0)
    totalCostVnd = safeAdd(totalCostVnd, amount); costByType.set('Nhân công', safeAdd(costByType.get('Nhân công') ?? 0, amount))
    getBucket(entry.gardenId ?? null, entry.seasonId ?? null).cost = safeAdd(getBucket(entry.gardenId ?? null, entry.seasonId ?? null).cost, amount)
    docs.push({ id: entry.id, type: 'LABOR', date: entry.workedAt, label: entry.workType, amountVnd: amount, href: `/farm/labor?record=${encodeURIComponent(entry.id)}` })
  }
  for (const entry of effectiveExpenses) {
    const amount = Number(entry.amountVnd ?? 0)
    totalCostVnd = safeAdd(totalCostVnd, amount); costByType.set(String(entry.category ?? 'Chi phí khác'), safeAdd(costByType.get(String(entry.category ?? 'Chi phí khác')) ?? 0, amount))
    const bucket = getBucket(entry.gardenId ?? null, entry.seasonId ?? null); bucket.cost = safeAdd(bucket.cost, amount)
    docs.push({ id: entry.id, type: 'EXPENSE', date: entry.incurredAt, label: entry.category, amountVnd: amount, href: `/farm/expenses?record=${encodeURIComponent(entry.id)}` })
  }
  for (const sale of effectiveSales) {
    const amount = Number(sale.totalVnd ?? 0)
    revenueVnd = safeAdd(revenueVnd, amount)
    const bucket = getBucket(sale.gardenId ?? null, sale.seasonId ?? null); bucket.revenue = safeAdd(bucket.revenue, amount)
    docs.push({ id: sale.id, type: 'SALE', date: sale.soldAt, label: sale.buyerNameSnapshot, amountVnd: amount, href: `/farm/sales?record=${encodeURIComponent(sale.id)}` })
  }
  let harvestedQtyG = 0; let lostQtyG = 0
  for (const harvest of effectiveHarvests) {
    harvestedQtyG = safeAdd(harvestedQtyG, Number(harvest.harvestedQtyG ?? 0)); lostQtyG = safeAdd(lostQtyG, Number(harvest.lostQtyG ?? 0))
    const bucket = getBucket(harvest.gardenId ?? null, harvest.seasonId ?? null); bucket.harvestG = safeAdd(bucket.harvestG, Number(harvest.harvestedQtyG ?? 0))
    docs.push({ id: harvest.id, type: 'HARVEST', date: harvest.harvestedAt, label: `${harvest.fruitType} ${harvest.grade}`, amountVnd: null, href: `/farm/harvests?record=${encodeURIComponent(harvest.id)}` })
  }
  const soldQtyG = currentHarvests.reduce((sum, harvest) => safeAdd(sum, Number(harvest.soldQtyG ?? 0)), 0)
  const unsoldQtyG = currentHarvests.reduce((sum, harvest) => safeAdd(sum, Math.max(0, Number(harvest.harvestedQtyG ?? 0) - Number(harvest.lostQtyG ?? 0) - Number(harvest.soldQtyG ?? 0))), 0)
  const netCashVnd = payments.reduce((sum, payment) => safeAdd(sum, (payment.direction === 'IN' ? 1 : -1) * Number(payment.amountVnd ?? 0)), 0)
  const costByGarden = Array.from(buckets.values()).map(bucket => ({
    id: `${bucket.gardenId ?? 'none'}-${bucket.seasonId ?? 'none'}`, name: bucket.gardenId ? gardenNames.get(bucket.gardenId) ?? 'Vườn đã lưu trữ' : 'Chưa gắn vườn',
    gardenId: bucket.gardenId, seasonId: bucket.seasonId, seasonName: bucket.seasonId ? seasonNames.get(bucket.seasonId) ?? '' : 'Chưa gắn vụ',
    amountVnd: bucket.cost, revenueVnd: bucket.revenue, profitVnd: bucket.revenue - bucket.cost,
    areaCong: bucket.area, costPerCongVnd: bucket.area ? Math.round(bucket.cost / bucket.area) : null,
    profitPerCongVnd: bucket.area ? Math.round((bucket.revenue - bucket.cost) / bucket.area) : null,
    harvestedKg: bucket.harvestG / 1000, costPerKgVnd: bucket.harvestG > 0 ? Math.round(bucket.cost * 1000 / bucket.harvestG) : null,
  })).sort((a, b) => b.amountVnd - a.amountVnd)
  const area = costByGarden.reduce((sum, item) => sum + (item.areaCong ?? 0), 0)
  const profitVnd = revenueVnd - totalCostVnd
  const workspace = workspaceSnap.data() ?? {}
  const missingData: string[] = []
  if (unknownMaterialLogs) missingData.push(`${unknownMaterialLogs} nhật ký có vật tư chưa biết giá vốn; chi phí vật tư chỉ gồm phần đã định giá.`)
  if (area <= 0) missingData.push('Chưa có diện tích áp dụng để tính chỉ số trên mỗi công.')
  if (!harvestedQtyG) missingData.push('Không có sản lượng thu hoạch trong kỳ để tính chi phí trên kg.')
  if (unsoldQtyG > 0) missingData.push('Còn nông sản chưa bán; lợi nhuận là tạm tính theo dữ liệu đã ghi.')
  if (seasonsSnap.docs.some(doc => doc.get('status') === 'OPEN' && (!seasonId || doc.id === seasonId))) missingData.push('Mùa vụ còn mở; lợi nhuận là tạm tính.')
  const report = {
    from, to, scope: gardenId ? 'GARDEN' : 'HOUSEHOLD', gardenId, seasonId, totalCostVnd, revenueVnd, profitVnd, netCashVnd,
    costPerCongVnd: area > 0 ? Math.round(totalCostVnd / area) : null, profitPerCongVnd: area > 0 ? Math.round(profitVnd / area) : null,
    costPerKgVnd: harvestedQtyG > 0 ? Math.round(totalCostVnd * 1000 / harvestedQtyG) : null,
    harvestedKg: harvestedQtyG / 1000, lostKg: lostQtyG / 1000, soldKg: soldQtyG / 1000, unsoldKg: unsoldQtyG / 1000,
    periodSoldKg: effectiveSales.reduce((sum, sale) => safeAdd(sum, (sale.items ?? []).reduce((sub: number, item: any) => safeAdd(sub, Number(item.qtyG ?? 0)), 0)), 0) / 1000,
    currentUnsoldKg: unsoldQtyG / 1000, unknownMaterialLogs, missingData,
    costBreakdown: Array.from(costByType, ([name, amountVnd]) => ({ name, amountVnd })), byGarden: costByGarden,
    documents: docs, inventoryKnownValueVnd: Number(workspace.inventoryKnownValueVnd ?? 0), inventoryUnknownLots: Number(workspace.inventoryUnknownLots ?? 0), inventoryScope: 'HOUSEHOLD', cashScope: 'HOUSEHOLD',
  }
  return { report }
}
