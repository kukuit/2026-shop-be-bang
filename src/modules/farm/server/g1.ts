import 'server-only'
import { z } from 'zod'
import { FieldPath, FieldValue, Timestamp, type DocumentReference, type QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { careLogSchema, isValidFarmDate } from '../schemas/records'
import { allocateLots, valueOfStockIssue } from '../domain/inventory'
import { moneyForQuantity } from '../domain/money'
import { FarmError, getFarmCollection, requireFarmMember } from './context'
import { parseEnvelope, runIdempotentTransaction, snapshotDto } from './records'

const timestamp = (value: string) => {
  const ms = Date.parse(value)
  if (!Number.isFinite(ms)) throw new FarmError('INVALID_DATE', 400, 'Thời điểm thực hiện chưa hợp lệ.')
  return Timestamp.fromMillis(ms)
}
function checkedCostSum(...values: number[]) {
  const total = values.reduce((sum, value) => sum + value, 0)
  if (!Number.isSafeInteger(total) || total < 0) throw new FarmError('MONEY_OUT_OF_RANGE', 400, 'Tổng chi phí vượt giới hạn tính toán chính xác.')
  return total
}

function localDate(value: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(value)
  return parts
}

function validateSeason(season: FirebaseFirestore.DocumentData, gardenId: string, performedOn: string) {
  if (season.gardenId !== gardenId) throw new FarmError('SEASON_GARDEN_MISMATCH', 400, 'Mùa vụ không thuộc vườn đã chọn.')
  if (season.status === 'CLOSED') throw new FarmError('SEASON_CLOSED', 409, 'Mùa vụ đã chốt. Không thể thêm phát sinh mới.')
  if (typeof season.startDate === 'string' && performedOn < season.startDate) throw new FarmError('SEASON_DATE_MISMATCH', 400, 'Ngày thực hiện nằm trước ngày bắt đầu mùa vụ.')
  if (typeof season.endDate === 'string' && performedOn > season.endDate) throw new FarmError('SEASON_DATE_MISMATCH', 400, 'Ngày thực hiện nằm sau ngày kết thúc mùa vụ.')
}

type LogInput = ReturnType<typeof careLogSchema.parse>

async function postCareLog(input: LogInput, taskId: string | null, requestId: string) {
  const auth = await requireFarmMember('write')
  const parsedTime = timestamp(input.performedAt)
  if (parsedTime.toMillis() > Date.now()) throw new FarmError('FUTURE_PERFORMED_AT', 400, 'Ngày thực hiện không được ở tương lai.')
  const laborAmount = input.labor ? (input.labor.amountVnd ?? moneyForQuantity(Math.round((input.labor.quantity ?? 0) * 1000), input.labor.rateVnd ?? 0, 1000)) : input.laborCostVnd
  const expenseAmount = input.expense?.amountVnd ?? input.otherCostVnd
  if (!input.labor && input.laborCostVnd > 0) throw new FarmError('LABOR_LINE_REQUIRED', 400, 'Hãy nhập tiền công qua dòng ghi nhanh để tạo chứng từ công nợ và sổ thu chi.')
  if (!input.expense && input.otherCostVnd > 0) throw new FarmError('EXPENSE_LINE_REQUIRED', 400, 'Hãy nhập chi phí phụ qua dòng ghi nhanh để tạo chứng từ và sổ thu chi.')
  if (input.labor && input.labor.paidVnd && input.labor.paidVnd > laborAmount)
    throw new FarmError('PAYMENT_EXCEEDS_AMOUNT', 400, 'Tiền công đã trả không được vượt số tiền công.')
  if (input.expense && input.expense.paidVnd! > expenseAmount)
    throw new FarmError('PAYMENT_EXCEEDS_AMOUNT', 400, 'Số đã trả không được vượt khoản chi phí.')

  const resultRef = getFarmCollection('careLogs').doc()
  const operationRef = getFarmCollection('operations').doc(requestId)
  const inputForOperation = { ...input, taskId }
  return runIdempotentTransaction({ requestId, operation: taskId ? 'complete-task' : 'post-care-log', payload: inputForOperation, userId: auth.user.id, refs: { operation: operationRef, result: resultRef }, transaction: async (tx, replay) => {
    const operation = await tx.get(operationRef)
    if (operation.exists) return replay(operation.data()?.resultId as string)

    const gardenRef = getFarmCollection('gardens').doc(input.gardenId)
    const taskRef = taskId ? getFarmCollection('tasks').doc(taskId) : null
    const seasonRef = input.seasonId ? getFarmCollection('seasons').doc(input.seasonId) : null
    const workerRef = input.labor?.workerId ? getFarmCollection('workers').doc(input.labor.workerId) : null
    const gardenSnapshot = await tx.get(gardenRef)
    const taskSnapshot = taskRef ? await tx.get(taskRef) : null
    const seasonSnapshot = seasonRef ? await tx.get(seasonRef) : null
    const workerSnapshot = workerRef ? await tx.get(workerRef) : null
    if (!gardenSnapshot.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy vườn trong hộ.')
    const garden = gardenSnapshot.data()!
    if (garden.archivedAt) throw new FarmError('GARDEN_ARCHIVED', 409, 'Vườn đang lưu trữ. Hãy khôi phục vườn trước khi ghi việc.')
    if (taskId) {
      if (!taskSnapshot?.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy lịch trong hộ.')
      const task = taskSnapshot.data()!
      if (task.gardenId !== input.gardenId) throw new FarmError('TASK_GARDEN_MISMATCH', 400, 'Lịch công việc không thuộc vườn đã chọn.')
      if (task.status === 'DONE' && typeof task.completedLogId === 'string') throw new FarmError('TASK_ALREADY_DONE', 409, 'Lịch này đã được hoàn thành.', { logId: task.completedLogId, href: `/farm/logs/${task.completedLogId}` })
      if (task.status !== 'OPEN') throw new FarmError('TASK_NOT_OPEN', 409, 'Lịch đã hủy hoặc không còn mở.')
      if ((task.seasonId ?? null) !== (input.seasonId ?? null)) throw new FarmError('TASK_SEASON_MISMATCH', 400, 'Mùa vụ trong lịch đã thay đổi. Hãy tải lại biểu mẫu.')
    }
    if (seasonRef) {
      if (!seasonSnapshot?.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy mùa vụ trong hộ.')
      validateSeason(seasonSnapshot.data()!, input.gardenId, localDate(parsedTime.toDate()))
    }
    if (workerRef && (!workerSnapshot?.exists || workerSnapshot.data()?.active === false)) throw new FarmError('WORKER_UNAVAILABLE', 409, 'Không tìm thấy nhân công đang hoạt động.')

    const grouped = new Map<string, { qty: number; lots: Map<string, number> }>()
    for (const item of input.usedItems) {
      const group = grouped.get(item.supplyId) ?? { qty: 0, lots: new Map<string, number>() }
      group.qty += item.qty
      if (!Number.isSafeInteger(group.qty)) throw new FarmError('QUANTITY_OUT_OF_RANGE', 400, 'Tổng lượng một vật tư vượt giới hạn an toàn.')
      if (item.lotId) group.lots.set(item.lotId, (group.lots.get(item.lotId) ?? 0) + item.qty)
      grouped.set(item.supplyId, group)
    }
    const supplyRefs = new Map<string, DocumentReference>()
    for (const id of Array.from(grouped.keys())) supplyRefs.set(id, getFarmCollection('supplies').doc(id))
    const supplySnapshots = new Map<string, FirebaseFirestore.DocumentSnapshot>()
    for (const [id, ref] of Array.from(supplyRefs.entries())) supplySnapshots.set(id, await tx.get(ref))

    const lotSnapshots = new Map<string, FirebaseFirestore.QuerySnapshot>()
    for (const supplyId of Array.from(grouped.keys())) {
      const lotsQuery = getFarmCollection('stockLots').where('supplyId', '==', supplyId).where('remainingQty', '>', 0).orderBy('remainingQty').limit(501)
      lotSnapshots.set(supplyId, await tx.get(lotsQuery))
    }

    const stockPlan: Array<{ lot: QueryDocumentSnapshot; supplyId: string; qty: number; valueVnd: number | null; supply: FirebaseFirestore.DocumentData }> = []
    const usedItems: Array<Record<string, unknown>> = []
    for (const [supplyId, plan] of Array.from(grouped.entries())) {
      const needed = plan.qty
      const supplySnapshot = supplySnapshots.get(supplyId)!
      if (!supplySnapshot.exists || supplySnapshot.data()?.archivedAt) throw new FarmError('SUPPLY_UNAVAILABLE', 409, 'Không tìm thấy vật tư đang sử dụng trong hộ.')
      const supply = supplySnapshot.data()!
      const lotSnapshot = lotSnapshots.get(supplyId)!
      if (lotSnapshot.size > 500) throw new FarmError('TOO_MANY_STOCK_LOTS', 409, `${supply.name}: cần đối soát số lô tồn trước khi xuất kho (trên 500 lô).`)
      const availableDocs = lotSnapshot.docs.filter(doc => {
        const expiresOn = doc.get('expiresOn') as string | null
        const receivedAt = doc.get('receivedAt')
        return (!expiresOn || expiresOn >= localDate(parsedTime.toDate())) && (!(receivedAt instanceof Timestamp) || receivedAt.toMillis() <= parsedTime.toMillis())
      })
      const allLots = availableDocs.map(doc => ({
        id: doc.id, remainingQty: Number(doc.get('remainingQty') ?? 0),
        expiresOn: (doc.get('expiresOn') as string | null) ?? null,
        receivedAt: doc.get('receivedAt') instanceof Timestamp ? (doc.get('receivedAt') as Timestamp).toDate().toISOString() : String(doc.get('receivedAt') ?? ''),
      }))
      const allocationsByLot = new Map<string, number>()
      let selectedQty = 0
      for (const [lotId, qty] of Array.from(plan.lots.entries())) {
        const lot = availableDocs.find(doc => doc.id === lotId)
        if (!lot) throw new FarmError('LOT_UNAVAILABLE', 409, `${supply.name}: lô đã hết hạn, chưa nhập hoặc không còn tồn.`)
        if (qty > Number(lot.get('remainingQty') ?? 0)) throw new FarmError('INSUFFICIENT_LOT_STOCK', 409, `${supply.name}, lô ${String(lot.get('lotCode') ?? lotId)}: cần ${qty}, còn ${Number(lot.get('remainingQty') ?? 0)}.`)
        allocationsByLot.set(lotId, qty); selectedQty += qty
      }
      if (selectedQty > needed) throw new FarmError('INVALID_STOCK_QTY', 400, `${supply.name}: tổng lượng chọn theo lô vượt lượng đã dùng.`)
      const automaticQty = needed - selectedQty
      if (automaticQty > 0) {
        const automaticLots = allLots.map(lot => ({ ...lot, remainingQty: lot.remainingQty - (allocationsByLot.get(lot.id) ?? 0) })).filter(lot => lot.remainingQty > 0)
        try {
          for (const allocation of allocateLots(automaticLots, automaticQty, localDate(parsedTime.toDate())))
            allocationsByLot.set(allocation.lot.id, (allocationsByLot.get(allocation.lot.id) ?? 0) + allocation.qty)
        } catch (error) {
          throw new FarmError('INSUFFICIENT_STOCK', 409, error instanceof Error ? `${supply.name}: ${error.message}` : `${supply.name}: tồn kho không đủ.`)
        }
      }
      for (const [lotId, qty] of Array.from(allocationsByLot.entries())) {
        const lot = availableDocs.find(doc => doc.id === lotId)!
        const remainingValue = lot.get('remainingValueVnd') as number | null | undefined
        const valueVnd = remainingValue == null ? null : valueOfStockIssue(Number(lot.get('remainingQty')), remainingValue, qty)
        stockPlan.push({ lot, supplyId, qty, valueVnd, supply })
        usedItems.push({ supplyId, supplyName: String(supply.name), unit: String(supply.baseUnit), lotId: lot.id, lotCode: String(lot.get('lotCode') ?? ''), qty, valueVnd })
      }
    }

    const materialCostVnd = checkedCostSum(...stockPlan.map(entry => entry.valueVnd ?? 0))
    const hasUnknownMaterialCost = stockPlan.some(entry => entry.valueVnd == null)
    const workspaceSnapshot = await tx.get(auth.workspaceRef)
    if (!workspaceSnapshot.exists) throw new FarmError('FARM_NOT_CONFIGURED', 503, 'Hộ vườn chưa được khởi tạo.')
    const laborCostVnd = laborAmount
    const otherCostVnd = expenseAmount
    const log = {
      ...input, taskId, performedAt: parsedTime, usedItems, materialCostVnd, materialCostComplete: !hasUnknownMaterialCost, hasUnknownMaterialCost, laborCostVnd, otherCostVnd,
      totalCostVnd: checkedCostSum(materialCostVnd, laborCostVnd, otherCostVnd), status: 'POSTED', archivedAt: null,
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: auth.user.id, updatedBy: auth.user.id, version: 1,
    }
    tx.create(resultRef, log)
    for (const entry of stockPlan) {
      const lotRef = getFarmCollection('stockLots').doc(entry.lot.id)
      const remainingQty = Number(entry.lot.get('remainingQty')) - entry.qty
      const currentValue = entry.lot.get('remainingValueVnd') as number | null | undefined
      const remainingValueVnd = currentValue == null || entry.valueVnd == null ? null : currentValue - entry.valueVnd
      tx.update(lotRef, { remainingQty, remainingValueVnd, updatedAt: FieldValue.serverTimestamp() })
      const movementRef = getFarmCollection('stockMovements').doc()
      tx.create(movementRef, { kind: 'OUT', supplyId: entry.supplyId, lotId: entry.lot.id, gardenId: input.gardenId, seasonId: input.seasonId ?? null, qtyDelta: -entry.qty, valueDeltaVnd: entry.valueVnd == null ? null : -entry.valueVnd, sourceType: 'CARE_LOG', sourceId: resultRef.id, occurredAt: parsedTime, reason: input.title, createdAt: FieldValue.serverTimestamp(), createdBy: auth.user.id })
    }
    for (const [supplyId, plan] of Array.from(grouped.entries())) {
      const ref = supplyRefs.get(supplyId)!
      const current = supplySnapshots.get(supplyId)!.data()!
      const nextOnHand = Number(current.onHand ?? 0) - plan.qty
      if (!Number.isSafeInteger(nextOnHand) || nextOnHand < 0) throw new FarmError('STOCK_LEDGER_MISMATCH', 409, `${String(current.name)}: tổng tồn không khớp số lô.`)
      tx.update(ref, { onHand: nextOnHand, updatedAt: FieldValue.serverTimestamp() })
    }
    const knownValueOut = stockPlan.reduce((sum, entry) => sum + (entry.valueVnd ?? 0), 0)
    const unknownLotsDepleted = stockPlan.filter(entry => entry.lot.get('remainingValueVnd') == null && Number(entry.lot.get('remainingQty')) === entry.qty).length
    const workspaceData = workspaceSnapshot.data() ?? {}
    const knownInventoryValue = Number(workspaceData.inventoryKnownValueVnd ?? 0) - knownValueOut
    const unknownInventoryLots = Number(workspaceData.inventoryUnknownLots ?? 0) - unknownLotsDepleted
    if (knownInventoryValue < 0 || unknownInventoryLots < 0) throw new FarmError('INVENTORY_LEDGER_MISMATCH', 409, 'Số tổng kho cần được đối soát trước khi ghi nhật ký.')
    tx.update(auth.workspaceRef, { inventoryKnownValueVnd: knownInventoryValue, inventoryUnknownLots: unknownInventoryLots, updatedAt: FieldValue.serverTimestamp() })
    if (taskRef && taskSnapshot) tx.update(taskRef, { status: 'DONE', completedLogId: resultRef.id, completedAt: parsedTime, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(taskSnapshot.data()?.version ?? 1) + 1 })

    if (input.labor) {
      const laborRef = getFarmCollection('laborEntries').doc()
      const laborData = {
        workerId: input.labor.workerId ?? null, workerNameSnapshot: input.labor.workerName || workerSnapshot?.data()?.name || '', gardenId: input.gardenId,
        seasonId: input.seasonId ?? null, careLogId: resultRef.id, workedAt: localDate(parsedTime.toDate()), workType: input.title,
        unit: input.labor.unit ?? 'JOB', quantity: input.labor.quantity ?? 1, rateVnd: input.labor.rateVnd ?? laborAmount,
        amountVnd: laborAmount, paidVnd: input.labor.paidVnd ?? 0, dueDate: null, status: paymentStatus(laborAmount, input.labor.paidVnd ?? 0),
        createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: auth.user.id, version: 1,
      }
      tx.create(laborRef, laborData)
      if ((input.labor.paidVnd ?? 0) > 0) {
        const paymentRef = getFarmCollection('payments').doc()
        tx.create(paymentRef, paymentData(auth.user.id, { sourceType: 'LABOR', sourceId: laborRef.id, amountVnd: input.labor.paidVnd!, paidAt: localDate(parsedTime.toDate()), direction: 'OUT' }))
      }
    }
    if (input.expense) {
      const expenseRef = getFarmCollection('expenses').doc()
      const expenseData = { gardenId: input.gardenId, seasonId: input.seasonId ?? null, careLogId: resultRef.id, incurredAt: localDate(parsedTime.toDate()), category: input.expense.category, payee: input.expense.payee ?? '', amountVnd: input.expense.amountVnd, paidVnd: input.expense.paidVnd ?? 0, dueDate: null, note: input.expense.note ?? '', status: paymentStatus(input.expense.amountVnd, input.expense.paidVnd ?? 0), createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: auth.user.id, version: 1 }
      tx.create(expenseRef, expenseData)
      if ((input.expense.paidVnd ?? 0) > 0) {
        const paymentRef = getFarmCollection('payments').doc()
        tx.create(paymentRef, paymentData(auth.user.id, { sourceType: 'EXPENSE', sourceId: expenseRef.id, amountVnd: input.expense.paidVnd!, paidAt: localDate(parsedTime.toDate()), direction: 'OUT' }))
      }
    }
    let nextTaskId: string | null = null
    if (input.followUp && (input.followUp.intervalDays || input.followUp.dueDate)) {
      const nextDue = input.followUp.dueDate ?? addDaysLocal(localDate(parsedTime.toDate()), input.followUp.intervalDays!)
      if (nextDue <= localDate(new Date())) throw new FarmError('FOLLOW_UP_IN_PAST', 400, 'Ngày nhắc tiếp theo đã qua. Hãy chọn ngày khác hoặc bỏ lịch nhắc.')
      const nextRef = getFarmCollection('tasks').doc()
      nextTaskId = nextRef.id
      tx.create(nextRef, { gardenId: input.gardenId, seasonId: input.seasonId ?? null, type: input.type, title: input.followUp.title || input.title, originalDueDate: nextDue, dueDate: nextDue, dueTime: null, status: 'OPEN', plannedItems: [], note: '', assigneeId: null, sourceLogId: resultRef.id, completedLogId: null, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: auth.user.id, updatedBy: auth.user.id, version: 1 })
    }
    return { id: resultRef.id, performedAt: parsedTime.toDate().toISOString(), status: 'POSTED', taskId, nextTaskId, materialCostVnd, laborCostVnd, otherCostVnd, totalCostVnd: materialCostVnd + laborCostVnd + otherCostVnd, affectedSupplies: Array.from(grouped.keys()) }
  } })
}

function paymentStatus(total: number, paid: number) { return paid >= total ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID' }
function paymentData(userId: string, input: { sourceType: string; sourceId: string; amountVnd: number; paidAt: string; direction: 'IN' | 'OUT' }) {
  return { ...input, counterpartyId: null, counterpartyName: '', method: 'CASH', note: '', reversalOf: null, createdAt: FieldValue.serverTimestamp(), createdBy: userId }
}
function addDaysLocal(value: string, days: number) {
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + days))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

export async function createCareLog(input: unknown) {
  const { requestId, payload } = parseEnvelope(input)
  const parsed = careLogSchema.parse(payload)
  return postCareLog(parsed, null, requestId)
}

export async function cancelCareLog(id: string, input: unknown) {
  const auth = await requireFarmMember('manage')
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy nhật ký.')
  const { requestId, payload } = parseEnvelope(input)
  const parsed = z.object({ reason: z.string().trim().min(3).max(1000), expectedVersion: z.number().int().positive() }).strict().parse(payload)
  const logRef = getFarmCollection('careLogs').doc(id)
  const operationRef = getFarmCollection('operations').doc(requestId)
  return runIdempotentTransaction({ requestId, operation: 'cancel-care-log', payload: { id, ...parsed }, userId: auth.user.id, refs: { operation: operationRef, result: logRef }, transaction: async (tx, replay) => {
    const operation = await tx.get(operationRef)
    if (operation.exists) return replay(operation.data()?.resultId as string)
    const logSnapshot = await tx.get(logRef)
    if (!logSnapshot.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy nhật ký trong hộ.')
    const log = logSnapshot.data()!
    if (Number(log.version ?? 1) !== parsed.expectedVersion) throw new FarmError('VERSION_CONFLICT', 409, 'Nhật ký đã thay đổi. Hãy tải lại trước khi hủy.')
    if (log.status !== 'POSTED') throw new FarmError('LOG_NOT_POSTED', 409, 'Chỉ nhật ký đã ghi sổ mới có thể đảo.')
    const seasonSnapshot = typeof log.seasonId === 'string' ? await tx.get(getFarmCollection('seasons').doc(log.seasonId)) : null
    if (seasonSnapshot?.exists && seasonSnapshot.data()?.status === 'CLOSED') throw new FarmError('SEASON_CLOSED', 409, 'Mùa vụ đã chốt. Hãy mở lại vụ trước khi đảo nhật ký.')
    const [labor, expenses, movements, nextTasks] = await Promise.all([
      tx.get(getFarmCollection('laborEntries').where('careLogId', '==', id)),
      tx.get(getFarmCollection('expenses').where('careLogId', '==', id)),
      tx.get(getFarmCollection('stockMovements').where('sourceType', '==', 'CARE_LOG').where('sourceId', '==', id).where('kind', '==', 'OUT')),
      tx.get(getFarmCollection('tasks').where('sourceLogId', '==', id)),
    ])
    const unpaidRelated = [...labor.docs, ...expenses.docs].filter(doc => Number(doc.get('paidVnd') ?? 0) > 0)
    if (unpaidRelated.length) throw new FarmError('RELATED_PAYMENT_OPEN', 409, 'Hãy đảo các khoản thanh toán liên kết trước khi hủy nhật ký.')
    if (nextTasks.docs.some(doc => doc.get('status') === 'DONE')) throw new FarmError('FOLLOW_UP_ALREADY_DONE', 409, 'Lịch tiếp theo đã được hoàn thành; cần xử lý lịch đó trước khi hủy nhật ký gốc.')
    const originalTaskRef = validTaskId(log.taskId) ? getFarmCollection('tasks').doc(log.taskId) : null
    const originalTask = originalTaskRef ? await tx.get(originalTaskRef) : null
    if (originalTask?.exists && originalTask.data()?.completedLogId !== id) throw new FarmError('TASK_LINK_CHANGED', 409, 'Lịch gốc không còn trỏ tới nhật ký này.')
    const lotIds = Array.from(new Set(movements.docs.map(doc => String(doc.get('lotId')))))
    const supplyIds = Array.from(new Set(movements.docs.map(doc => String(doc.get('supplyId')))))
    const lotRefs = new Map(lotIds.map(lotId => [lotId, getFarmCollection('stockLots').doc(lotId)]))
    const supplyRefs = new Map(supplyIds.map(supplyId => [supplyId, getFarmCollection('supplies').doc(supplyId)]))
    const lots = new Map<string, FirebaseFirestore.DocumentSnapshot>()
    const supplies = new Map<string, FirebaseFirestore.DocumentSnapshot>()
    for (const [lotId, ref] of Array.from(lotRefs.entries())) lots.set(lotId, await tx.get(ref))
    for (const [supplyId, ref] of Array.from(supplyRefs.entries())) supplies.set(supplyId, await tx.get(ref))
    const workspace = await tx.get(auth.workspaceRef)
    if (!workspace.exists) throw new FarmError('FARM_NOT_CONFIGURED', 503, 'Hộ vườn chưa được khởi tạo.')
    let valueRestore = 0; let unknownLotsRestore = 0
    const supplyQtyRestore = new Map<string, number>()
    for (const movement of movements.docs) {
      const lotId = String(movement.get('lotId'))
      const supplyId = String(movement.get('supplyId'))
      const lotSnapshot = lots.get(lotId)!
      const supplySnapshot = supplies.get(supplyId)!
      if (!lotSnapshot.exists || !supplySnapshot.exists) throw new FarmError('STOCK_LEDGER_MISMATCH', 409, 'Không tìm thấy lô hoặc vật tư của nhật ký; cần đối soát trước khi hủy.')
      const oldQty = Number(lotSnapshot.get('remainingQty') ?? 0)
      const restoreQty = -Number(movement.get('qtyDelta') ?? 0)
      const oldValue = lotSnapshot.get('remainingValueVnd') as number | null | undefined
      const movementValue = movement.get('valueDeltaVnd') as number | null | undefined
      const restoreValue = movementValue == null ? null : -Number(movementValue)
      const nextValue = oldValue == null || restoreValue == null ? null : oldValue + restoreValue
      if (!Number.isSafeInteger(restoreQty) || restoreQty <= 0 || !Number.isSafeInteger(oldQty + restoreQty) || (nextValue != null && !Number.isSafeInteger(nextValue))) throw new FarmError('STOCK_LEDGER_MISMATCH', 409, 'Biến động kho của nhật ký không hợp lệ.')
      if (oldValue != null && nextValue == null) throw new FarmError('STOCK_LEDGER_MISMATCH', 409, 'Giá trị lô không nhất quán với biến động gốc.')
      if (restoreValue != null) valueRestore += restoreValue
      if (oldQty === 0 && nextValue == null && oldValue == null) unknownLotsRestore += 1
      tx.update(lotRefs.get(lotId)!, { remainingQty: oldQty + restoreQty, remainingValueVnd: nextValue, updatedAt: FieldValue.serverTimestamp() })
      supplyQtyRestore.set(supplyId, (supplyQtyRestore.get(supplyId) ?? 0) + restoreQty)
      const reversalRef = getFarmCollection('stockMovements').doc()
      tx.create(reversalRef, { kind: 'REVERSAL', supplyId, lotId, gardenId: log.gardenId, seasonId: log.seasonId ?? null, qtyDelta: restoreQty, valueDeltaVnd: restoreValue, sourceType: 'CARE_LOG_REVERSAL', sourceId: id, reversalOf: movement.id, occurredAt: Timestamp.now(), reason: parsed.reason, createdAt: FieldValue.serverTimestamp(), createdBy: auth.user.id })
    }
    for (const [supplyId, qty] of Array.from(supplyQtyRestore.entries())) {
      const nextOnHand = Number(supplies.get(supplyId)?.get('onHand') ?? 0) + qty
      if (!Number.isSafeInteger(nextOnHand)) throw new FarmError('STOCK_LEDGER_MISMATCH', 409, 'Tổng tồn vật tư vượt giới hạn an toàn.')
      tx.update(supplyRefs.get(supplyId)!, { onHand: nextOnHand, updatedAt: FieldValue.serverTimestamp() })
    }
    const workspaceData = workspace.data() ?? {}
    tx.update(auth.workspaceRef, { inventoryKnownValueVnd: Number(workspaceData.inventoryKnownValueVnd ?? 0) + valueRestore, inventoryUnknownLots: Number(workspaceData.inventoryUnknownLots ?? 0) + unknownLotsRestore, updatedAt: FieldValue.serverTimestamp() })
    for (const doc of labor.docs) tx.update(doc.ref, { status: 'CANCELLED', voidReason: parsed.reason, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(doc.get('version') ?? 1) + 1 })
    for (const doc of expenses.docs) tx.update(doc.ref, { status: 'CANCELLED', voidReason: parsed.reason, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(doc.get('version') ?? 1) + 1 })
    for (const doc of nextTasks.docs) if (doc.get('status') === 'OPEN') tx.update(doc.ref, { status: 'CANCELLED', cancelReason: `Nhật ký gốc đã hủy: ${parsed.reason}`, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(doc.get('version') ?? 1) + 1 })
    if (originalTaskRef && originalTask?.exists) tx.update(originalTaskRef, { status: 'OPEN', completedLogId: null, completedAt: null, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(originalTask.get('version') ?? 1) + 1 })
    tx.update(logRef, { status: 'CANCELLED', cancelReason: parsed.reason, cancelledAt: FieldValue.serverTimestamp(), cancelledBy: auth.user.id, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(log.version ?? 1) + 1 })
    return { id, status: 'CANCELLED', restoredMovements: movements.size, restoredKnownValueVnd: valueRestore, taskId: log.taskId ?? null }
  } })
}

function validTaskId(value: unknown): value is string { return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value) }

export async function completeFarmTask(taskId: string, input: unknown) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(taskId)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy lịch trong hộ.')
  const { requestId, payload } = parseEnvelope(input)
  const parsed = careLogSchema.parse({ ...payload, taskId })
  return postCareLog(parsed, taskId, requestId)
}

export async function mutateTask(taskId: string, action: 'reschedule' | 'cancel', input: unknown) {
  const auth = await requireFarmMember('write')
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(taskId)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy lịch trong hộ.')
  const { requestId, payload } = parseEnvelope(input)
  const expectedVersion = payload.expectedVersion
  delete payload.expectedVersion
  if (!Number.isInteger(expectedVersion)) throw new FarmError('INVALID_VERSION', 400, 'Thiếu phiên bản lịch. Hãy tải lại trước khi lưu.')
  if (action === 'reschedule' && (typeof payload.dueDate !== 'string' || !isValidFarmDate(payload.dueDate) || typeof payload.reason !== 'string' || !payload.reason.trim()))
    throw new FarmError('INVALID_RESCHEDULE', 400, 'Hãy chọn ngày mới và ghi lý do dời lịch.')
  if (action === 'cancel' && (typeof payload.reason !== 'string' || !payload.reason.trim())) throw new FarmError('CANCEL_REASON_REQUIRED', 400, 'Hãy ghi lý do hủy lịch.')
  const ref = getFarmCollection('tasks').doc(taskId)
  const operationRef = getFarmCollection('operations').doc(requestId)
  const fingerprint = { taskId, action, payload }
  return runIdempotentTransaction({ requestId, operation: `task-${action}`, payload: fingerprint, userId: auth.user.id, refs: { operation: operationRef, result: ref }, transaction: async (tx, replay) => {
    const op = await tx.get(operationRef)
    if (op.exists) return replay(op.data()?.resultId as string)
    const task = await tx.get(ref)
    if (!task.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy lịch trong hộ.')
    const current = task.data()!
    if (current.version !== expectedVersion) throw new FarmError('VERSION_CONFLICT', 409, 'Lịch đã được cập nhật ở nơi khác. Hãy tải lại.')
    if (current.status !== 'OPEN') throw new FarmError('TASK_NOT_OPEN', 409, 'Chỉ lịch đang mở mới có thể dời hoặc hủy.')
    const update = action === 'reschedule'
      ? { dueDate: payload.dueDate, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(expectedVersion) + 1 }
      : { status: 'CANCELLED', cancelReason: String(payload.reason).trim(), cancelledAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(expectedVersion) + 1 }
    if (action === 'reschedule') {
      const eventRef = getFarmCollection('taskEvents').doc()
      tx.create(eventRef, { taskId, gardenId: current.gardenId, kind: 'RESCHEDULED', fromDate: current.dueDate, toDate: payload.dueDate, reason: String(payload.reason).trim(), createdAt: FieldValue.serverTimestamp(), createdBy: auth.user.id })
    } else {
      const eventRef = getFarmCollection('taskEvents').doc()
      tx.create(eventRef, { taskId, gardenId: current.gardenId, kind: 'CANCELLED', reason: String(payload.reason).trim(), createdAt: FieldValue.serverTimestamp(), createdBy: auth.user.id })
    }
    tx.update(ref, update)
    return { id: taskId, status: action === 'reschedule' ? 'OPEN' : 'CANCELLED', dueDate: action === 'reschedule' ? payload.dueDate : current.dueDate, originalDueDate: current.originalDueDate, version: Number(expectedVersion) + 1 }
  } })
}

