import 'server-only'
import { z } from 'zod'
import { FieldValue, Timestamp, type DocumentReference } from 'firebase-admin/firestore'
import { adjustmentSchema, purchaseSchema } from '../schemas/records'
import { moneyForQuantity, roundProductRatio } from '../domain/money'
import { FarmError, getFarmCollection, requireFarmMember } from './context'
import { parseEnvelope, runIdempotentTransaction } from './records'

const dateAtLocalNoon = (value: string) => Timestamp.fromMillis(Date.parse(`${value}T12:00:00+07:00`))
const localDateNow = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())

function normalizePurchaseLines(input: ReturnType<typeof purchaseSchema.parse>, supplies: Map<string, FirebaseFirestore.DocumentData>) {
  return input.items.map((item, index) => {
    const countMilli = Math.round(item.packageCount * 1000)
    if (!Number.isSafeInteger(countMilli) || countMilli <= 0 || Math.abs(item.packageCount - countMilli / 1000) > 1e-8)
      throw new FarmError('INVALID_PACKAGE_COUNT', 400, `Dòng ${index + 1}: số bao/chai tối đa 3 chữ số thập phân.`)
    const totalQty = roundProductRatio(countMilli, item.qtyPerPackage, 1000)
    const lineTotalVnd = moneyForQuantity(countMilli, item.unitPriceVnd, 1000)
    const supply = supplies.get(item.supplyId)
    if (!supply || supply.archivedAt) throw new FarmError('SUPPLY_UNAVAILABLE', 409, `Dòng ${index + 1}: vật tư không tồn tại hoặc đã ngừng sử dụng.`)
    return {
      lineId: `line-${index + 1}`, supplyId: item.supplyId, supplyName: String(supply.name), baseUnit: String(supply.baseUnit),
      packageCount: item.packageCount, qtyPerPackage: item.qtyPerPackage, totalQty, unitPriceVnd: item.unitPriceVnd,
      lineTotalVnd, lotCode: item.lotCode, expiresOn: item.expiresOn ?? null,
    }
  })
}

function checkInvoiceAvailable(existing: FirebaseFirestore.QuerySnapshot) {
  if (!existing.empty) throw new FarmError('DUPLICATE_INVOICE', 409, 'Số hóa đơn này đã được ghi cho đại lý đã chọn.')
}

async function applyPurchasePosting(args: {
  tx: FirebaseFirestore.Transaction; purchaseRef: DocumentReference; workspaceRef: DocumentReference; userId: string;
  purchase: FirebaseFirestore.DocumentData; lines: Array<Record<string, unknown>>; supplyRefs: Map<string, DocumentReference>;
  supplySnapshots: Map<string, FirebaseFirestore.DocumentSnapshot>; workspaceSnapshot: FirebaseFirestore.DocumentSnapshot;
  invoiceQuery: FirebaseFirestore.QuerySnapshot; isNew: boolean;
}) {
  const { tx, purchaseRef, workspaceRef, userId, purchase, lines, supplyRefs, supplySnapshots, workspaceSnapshot, invoiceQuery, isNew } = args
  checkInvoiceAvailable(invoiceQuery)
  if (!workspaceSnapshot.exists || workspaceSnapshot.data()?.active !== true) throw new FarmError('FARM_NOT_CONFIGURED', 503, 'Hộ vườn chưa được khởi tạo.')
  const lots: Array<{ id: string; supplyId: string; qty: number; valueVnd: number }> = []
  const totals = new Map<string, number>()
  for (const line of lines) {
    const lotRef = getFarmCollection('stockLots').doc()
    const movementRef = getFarmCollection('stockMovements').doc()
    const qty = Number(line.totalQty)
    const valueVnd = Number(line.lineTotalVnd)
    const lotCode = String(line.lotCode ?? '')
    tx.create(lotRef, {
      supplyId: line.supplyId, supplyNameSnapshot: line.supplyName, baseUnit: line.baseUnit,
      purchaseId: purchaseRef.id, lineId: line.lineId, lotCode, expiresOn: line.expiresOn ?? null,
      receivedAt: Timestamp.now(), initialQty: qty, remainingQty: qty, initialValueVnd: valueVnd, remainingValueVnd: valueVnd,
      createdAt: FieldValue.serverTimestamp(), createdBy: userId,
    })
    tx.create(movementRef, {
      kind: 'IN', supplyId: line.supplyId, lotId: lotRef.id, gardenId: null, seasonId: null,
      qtyDelta: qty, valueDeltaVnd: valueVnd, sourceType: 'PURCHASE', sourceId: purchaseRef.id, sourceLineId: line.lineId,
      occurredAt: dateAtLocalNoon(String(purchase.purchasedAt)), reason: purchase.invoiceNo ? `Hóa đơn ${purchase.invoiceNo}` : 'Nhập vật tư',
      createdAt: FieldValue.serverTimestamp(), createdBy: userId,
    })
    totals.set(String(line.supplyId), (totals.get(String(line.supplyId)) ?? 0) + qty)
    lots.push({ id: lotRef.id, supplyId: String(line.supplyId), qty, valueVnd })
  }
  for (const [supplyId, qty] of Array.from(totals.entries())) {
    const ref = supplyRefs.get(supplyId)!
    const current = supplySnapshots.get(supplyId)!.data()!
    const nextOnHand = Number(current.onHand ?? 0) + qty
    if (!Number.isSafeInteger(nextOnHand)) throw new FarmError('QUANTITY_OUT_OF_RANGE', 400, 'Tổng tồn vật tư vượt giới hạn an toàn.')
    tx.update(ref, { onHand: nextOnHand, updatedAt: FieldValue.serverTimestamp() })
  }
  const totalVnd = lines.reduce((sum, line) => sum + Number(line.lineTotalVnd), 0)
  if (!Number.isSafeInteger(totalVnd)) throw new FarmError('MONEY_OUT_OF_RANGE', 400, 'Tổng phiếu nhập vượt giới hạn tính tiền chính xác.')
  const workspaceData = workspaceSnapshot.data() ?? {}
  const knownInventoryValue = Number(workspaceData.inventoryKnownValueVnd ?? 0)
  if (!Number.isSafeInteger(knownInventoryValue + totalVnd)) throw new FarmError('MONEY_OUT_OF_RANGE', 400, 'Giá trị tồn kho vượt giới hạn tính toán chính xác.')
  tx.update(workspaceRef, { inventoryKnownValueVnd: knownInventoryValue + totalVnd, inventoryUnknownLots: Number(workspaceData.inventoryUnknownLots ?? 0), updatedAt: FieldValue.serverTimestamp() })
  const paidVnd = Number(purchase.paidVnd ?? 0)
  if (paidVnd > 0) {
    const paymentRef = getFarmCollection('payments').doc()
    tx.create(paymentRef, {
      sourceType: 'PURCHASE', sourceId: purchaseRef.id, counterpartyId: purchase.supplierId ?? null,
      counterpartyName: purchase.supplierNameSnapshot ?? '', direction: 'OUT', amountVnd: paidVnd,
      paidAt: dateAtLocalNoon(String(purchase.purchasedAt)), method: 'CASH', note: 'Thanh toán ban đầu khi nhập vật tư', reversalOf: null,
      createdAt: FieldValue.serverTimestamp(), createdBy: userId,
    })
  }
  const postedPurchase = { ...purchase, status: 'POSTED', items: lines, totalVnd, paidVnd, dueVnd: totalVnd - paidVnd, postedAt: FieldValue.serverTimestamp(), postedBy: userId, updatedAt: FieldValue.serverTimestamp(), updatedBy: userId, version: Number(purchase.version ?? 1) + 1 }
  if (isNew) tx.create(purchaseRef, { ...postedPurchase, createdAt: FieldValue.serverTimestamp(), createdBy: userId })
  else tx.update(purchaseRef, postedPurchase)
  return { purchaseId: purchaseRef.id, totalVnd, paidVnd, dueVnd: totalVnd - paidVnd, lotIds: lots.map(lot => lot.id), lots }
}

export async function createPurchase(input: unknown) {
  const auth = await requireFarmMember('write')
  const { requestId, payload } = parseEnvelope(input)
  const parsed = purchaseSchema.parse(payload)
  const resultRef = getFarmCollection('purchases').doc()
  const operationRef = getFarmCollection('operations').doc(requestId)
  const initialLines = parsed.items
  const fingerprint = { ...parsed, requestId: undefined }
  return runIdempotentTransaction({ requestId, operation: 'create-purchase', payload: fingerprint, userId: auth.user.id, refs: { operation: operationRef, result: resultRef }, transaction: async (tx, replay) => {
    const operation = await tx.get(operationRef)
    if (operation.exists) return replay(operation.data()?.resultId as string)
    const workspaceSnapshot = await tx.get(auth.workspaceRef)
    if (!workspaceSnapshot.exists || workspaceSnapshot.data()?.active !== true) throw new FarmError('FARM_NOT_CONFIGURED', 503, 'Hộ vườn chưa được khởi tạo.')
    const supplierRef = parsed.supplierId ? getFarmCollection('suppliers').doc(parsed.supplierId) : null
    const supplierSnapshot = supplierRef ? await tx.get(supplierRef) : null
    if (supplierRef && (!supplierSnapshot?.exists || supplierSnapshot.data()?.archivedAt)) throw new FarmError('SUPPLIER_UNAVAILABLE', 409, 'Đại lý không tồn tại hoặc đã ngừng sử dụng.')
    const supplyIds = Array.from(new Set(initialLines.map(item => item.supplyId)))
    const supplyRefs = new Map<string, DocumentReference>()
    const supplySnapshots = new Map<string, FirebaseFirestore.DocumentSnapshot>()
    for (const supplyId of supplyIds) supplyRefs.set(supplyId, getFarmCollection('supplies').doc(supplyId))
    for (const [supplyId, ref] of Array.from(supplyRefs.entries())) supplySnapshots.set(supplyId, await tx.get(ref))
    const supplies = new Map(supplyIds.map(supplyId => [supplyId, supplySnapshots.get(supplyId)?.data() ?? null])) as Map<string, FirebaseFirestore.DocumentData>
    const lines = normalizePurchaseLines(parsed, supplies)
    const totalVnd = lines.reduce((sum, line) => sum + Number(line.lineTotalVnd), 0)
    if (!Number.isSafeInteger(totalVnd)) throw new FarmError('MONEY_OUT_OF_RANGE', 400, 'Tổng phiếu nhập vượt giới hạn tính tiền chính xác.')
    if (parsed.paidVnd > totalVnd) throw new FarmError('PAYMENT_EXCEEDS_AMOUNT', 400, 'Số trả ngay không được vượt tổng hóa đơn.')
    if (!parsed.post && parsed.paidVnd !== 0) throw new FarmError('DRAFT_HAS_PAYMENT', 400, 'Phiếu nháp chưa ghi nhận thanh toán. Ghi sổ phiếu trước rồi nhập khoản đã trả.')
    const supplierNameSnapshot = parsed.supplierId ? String(supplierSnapshot?.data()?.name) : parsed.supplierName.trim()
    const purchase = {
      supplierId: parsed.supplierId ?? null, supplierNameSnapshot, invoiceNo: parsed.invoiceNo.trim(), purchasedAt: parsed.purchasedAt,
      items: lines, supplyIds, totalVnd, paidVnd: parsed.post ? parsed.paidVnd : 0, dueVnd: parsed.post ? totalVnd - parsed.paidVnd : 0,
      dueDate: parsed.dueDate ?? null, note: parsed.note, status: parsed.post ? 'POSTED' : 'DRAFT',
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: auth.user.id, updatedBy: auth.user.id, version: 1,
    }
    const duplicateQuery = parsed.invoiceNo && parsed.supplierId
      ? getFarmCollection('purchases').where('supplierId', '==', parsed.supplierId).where('invoiceNo', '==', parsed.invoiceNo.trim()).where('status', 'in', ['DRAFT', 'POSTED']).limit(1)
      : null
    const duplicate = duplicateQuery ? await tx.get(duplicateQuery) : ({ empty: true } as FirebaseFirestore.QuerySnapshot)
    if (!duplicate.empty) throw new FarmError('DUPLICATE_INVOICE', 409, 'Số hóa đơn này đã được ghi cho đại lý đã chọn.')
    if (parsed.post) {
      const total = await applyPurchasePosting({ tx, purchaseRef: resultRef, workspaceRef: auth.workspaceRef, userId: auth.user.id, purchase, lines, supplyRefs, supplySnapshots, workspaceSnapshot, invoiceQuery: { empty: true } as FirebaseFirestore.QuerySnapshot, isNew: true })
      return { id: resultRef.id, status: 'POSTED', ...total }
    }
    tx.create(resultRef, purchase)
    return { id: resultRef.id, status: 'DRAFT', totalVnd, paidVnd: 0, dueVnd: 0, lotIds: [] }
  } })
}

export async function postPurchase(id: string, input: unknown) {
  const auth = await requireFarmMember('write')
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy phiếu nhập.')
  const { requestId, payload } = parseEnvelope(input)
  const expectedVersion = payload.expectedVersion
  delete payload.expectedVersion
  if (Object.keys(payload).length || !Number.isInteger(expectedVersion)) throw new FarmError('INVALID_POST', 400, 'Yêu cầu ghi sổ chưa hợp lệ hoặc thiếu phiên bản phiếu.')
  const purchaseRef = getFarmCollection('purchases').doc(id)
  const operationRef = getFarmCollection('operations').doc(requestId)
  return runIdempotentTransaction({ requestId, operation: 'post-purchase', payload: { id, expectedVersion }, userId: auth.user.id, refs: { operation: operationRef, result: purchaseRef }, transaction: async (tx, replay) => {
    const operation = await tx.get(operationRef)
    if (operation.exists) return replay(operation.data()?.resultId as string)
    const purchaseSnapshot = await tx.get(purchaseRef)
    if (!purchaseSnapshot.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy phiếu nhập trong hộ.')
    const purchase = purchaseSnapshot.data()!
    if (purchase.version !== expectedVersion) throw new FarmError('VERSION_CONFLICT', 409, 'Phiếu nhập đã thay đổi. Hãy tải lại trước khi ghi sổ.')
    if (purchase.status !== 'DRAFT') throw new FarmError('PURCHASE_ALREADY_POSTED', 409, 'Phiếu nhập không còn ở trạng thái nháp.')
    const supplyIds = Array.from(new Set((purchase.items as Array<Record<string, unknown>>).map(item => String(item.supplyId))))
    const supplyRefs = new Map<string, DocumentReference>()
    const supplySnapshots = new Map<string, FirebaseFirestore.DocumentSnapshot>()
    for (const supplyId of supplyIds) supplyRefs.set(supplyId, getFarmCollection('supplies').doc(supplyId))
    for (const [supplyId, ref] of Array.from(supplyRefs.entries())) supplySnapshots.set(supplyId, await tx.get(ref))
    const currentSupplies = new Map(supplyIds.map(supplyId => [supplyId, supplySnapshots.get(supplyId)?.data() ?? null])) as Map<string, FirebaseFirestore.DocumentData>
    const workspaceSnapshot = await tx.get(auth.workspaceRef)
    if (!workspaceSnapshot.exists || workspaceSnapshot.data()?.active !== true) throw new FarmError('FARM_NOT_CONFIGURED', 503, 'Hộ vườn chưa được khởi tạo.')
    const draftItems = (purchase.items as Array<Record<string, unknown>>).map(item => ({
      supplyId: item.supplyId, packageCount: item.packageCount, qtyPerPackage: item.qtyPerPackage,
      unitPriceVnd: item.unitPriceVnd, lotCode: item.lotCode ?? '', expiresOn: item.expiresOn ?? null,
    }))
    const parsed = purchaseSchema.parse({ supplierId: purchase.supplierId, supplierName: purchase.supplierNameSnapshot, invoiceNo: purchase.invoiceNo, purchasedAt: purchase.purchasedAt, dueDate: purchase.dueDate, note: purchase.note, paidVnd: 0, post: true, items: draftItems })
    const lines = normalizePurchaseLines(parsed, currentSupplies)
    let duplicateQuery: FirebaseFirestore.Query = getFarmCollection('purchases').where('status', '==', 'POSTED')
    if (purchase.supplierId) duplicateQuery = duplicateQuery.where('supplierId', '==', purchase.supplierId)
    if (purchase.invoiceNo) duplicateQuery = duplicateQuery.where('invoiceNo', '==', purchase.invoiceNo)
    const duplicates = purchase.invoiceNo ? await tx.get(duplicateQuery.limit(2)) : ({ empty: true } as FirebaseFirestore.QuerySnapshot)
    if (!duplicates.empty) throw new FarmError('DUPLICATE_INVOICE', 409, 'Số hóa đơn này đã được ghi cho đại lý đã chọn.')
    const paidVnd = Number(purchase.paidVnd ?? 0)
    const totalVnd = lines.reduce((sum, line) => sum + Number(line.lineTotalVnd), 0)
    if (!Number.isSafeInteger(paidVnd) || paidVnd < 0 || paidVnd > totalVnd) throw new FarmError('PAYMENT_EXCEEDS_AMOUNT', 400, 'Số trả ngay không được vượt tổng hóa đơn.')
    const posted = await applyPurchasePosting({ tx, purchaseRef, workspaceRef: auth.workspaceRef, userId: auth.user.id, purchase: { ...purchase, paidVnd }, lines, supplyRefs, supplySnapshots, workspaceSnapshot, invoiceQuery: duplicates, isNew: false })
    return { id, status: 'POSTED', ...posted }
  } })
}

export async function cancelPurchase(id: string, input: unknown) {
  const auth = await requireFarmMember('manage')
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy phiếu nhập.')
  const { requestId, payload } = parseEnvelope(input)
  const parsed = z.object({ reason: z.string().trim().min(3).max(1000), expectedVersion: z.number().int().positive() }).strict().parse(payload)
  const purchaseRef = getFarmCollection('purchases').doc(id)
  const operationRef = getFarmCollection('operations').doc(requestId)
  return runIdempotentTransaction({ requestId, operation: 'cancel-purchase', payload: { id, ...parsed }, userId: auth.user.id, refs: { operation: operationRef, result: purchaseRef }, transaction: async (tx, replay) => {
    const operation = await tx.get(operationRef)
    if (operation.exists) return replay(operation.data()?.resultId as string)
    const purchaseSnapshot = await tx.get(purchaseRef)
    if (!purchaseSnapshot.exists) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy phiếu nhập trong hộ.')
    const purchase = purchaseSnapshot.data()!
    if (Number(purchase.version ?? 1) !== parsed.expectedVersion) throw new FarmError('VERSION_CONFLICT', 409, 'Phiếu nhập đã thay đổi. Hãy tải lại trước khi hủy.')
    if (purchase.status !== 'POSTED') throw new FarmError('PURCHASE_NOT_POSTED', 409, 'Chỉ phiếu nhập đã ghi sổ mới có thể đảo.')
    if (Number(purchase.paidVnd ?? 0) > 0) throw new FarmError('RELATED_PAYMENT_OPEN', 409, 'Hãy đảo các khoản thanh toán liên kết trước khi hủy phiếu nhập.')
    const [lots, inbound, workspace] = await Promise.all([
      tx.get(getFarmCollection('stockLots').where('purchaseId', '==', id)),
      tx.get(getFarmCollection('stockMovements').where('sourceType', '==', 'PURCHASE').where('sourceId', '==', id).where('kind', '==', 'IN')),
      tx.get(auth.workspaceRef),
    ])
    const supplyIds = Array.from(new Set(lots.docs.map(doc => String(doc.get('supplyId')))))
    const supplyRefs = new Map(supplyIds.map(supplyId => [supplyId, getFarmCollection('supplies').doc(supplyId)]))
    const supplies = new Map<string, FirebaseFirestore.DocumentSnapshot>()
    for (const [supplyId, ref] of Array.from(supplyRefs.entries())) supplies.set(supplyId, await tx.get(ref))
    if (!workspace.exists || !lots.size) throw new FarmError('STOCK_LEDGER_MISMATCH', 409, 'Không tìm thấy đủ lô nhập để đảo; cần đối soát sổ kho.')
    const outflows = await Promise.all(lots.docs.map(lot => tx.get(getFarmCollection('stockMovements').where('kind', '==', 'OUT').where('lotId', '==', lot.id).limit(1))))
    if (outflows.some(snapshot => !snapshot.empty)) throw new FarmError('PURCHASE_HAS_USAGE', 409, 'Một hoặc nhiều lô đã được dùng. Không thể hủy phiếu nhập.')
    for (const lot of lots.docs) {
      if (Number(lot.get('remainingQty')) !== Number(lot.get('initialQty')) || (lot.get('remainingValueVnd') ?? null) !== (lot.get('initialValueVnd') ?? null))
        throw new FarmError('PURCHASE_HAS_STOCK_ADJUSTMENT', 409, 'Một hoặc nhiều lô đã được dùng hoặc kiểm kê. Hãy đối soát trước khi hủy phiếu nhập.')
    }
    const inByLine = new Map(inbound.docs.map(doc => [String(doc.get('sourceLineId')), doc]))
    let knownValue = 0; let unknownCount = 0
    const supplyTotals = new Map<string, number>()
    for (const lot of lots.docs) {
      const supplyId = String(lot.get('supplyId'))
      const supply = supplies.get(supplyId)
      if (!supply?.exists) throw new FarmError('STOCK_LEDGER_MISMATCH', 409, 'Không tìm thấy vật tư của lô nhập.')
      const qty = Number(lot.get('initialQty') ?? 0)
      supplyTotals.set(supplyId, (supplyTotals.get(supplyId) ?? 0) + qty)
      if (lot.get('initialValueVnd') == null) unknownCount += qty > 0 ? 1 : 0
      else knownValue += Number(lot.get('initialValueVnd'))
      tx.update(lot.ref, { remainingQty: 0, remainingValueVnd: lot.get('initialValueVnd') == null ? null : 0, cancelledAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() })
      const reversalRef = getFarmCollection('stockMovements').doc()
      const original = inByLine.get(String(lot.get('lineId')))
      if (!original) throw new FarmError('STOCK_LEDGER_MISMATCH', 409, 'Không tìm thấy thẻ nhập gốc cho lô.')
      tx.create(reversalRef, { kind: 'REVERSAL', supplyId, lotId: lot.id, gardenId: null, seasonId: null, qtyDelta: -qty, valueDeltaVnd: lot.get('initialValueVnd') == null ? null : -Number(lot.get('initialValueVnd')), sourceType: 'PURCHASE_REVERSAL', sourceId: id, reversalOf: original?.id ?? null, occurredAt: Timestamp.now(), reason: parsed.reason, createdAt: FieldValue.serverTimestamp(), createdBy: auth.user.id })
    }
    for (const [supplyId, qty] of Array.from(supplyTotals.entries())) {
      const supply = supplies.get(supplyId)!
      const next = Number(supply.get('onHand') ?? 0) - qty
      if (next < 0) throw new FarmError('STOCK_LEDGER_MISMATCH', 409, 'Tồn vật tư không khớp số lượng các lô nhập.')
      tx.update(supplyRefs.get(supplyId)!, { onHand: next, updatedAt: FieldValue.serverTimestamp() })
    }
    const workspaceData = workspace.data() ?? {}
    const inventoryValue = Number(workspaceData.inventoryKnownValueVnd ?? 0) - knownValue
    const unknownLots = Number(workspaceData.inventoryUnknownLots ?? 0) - unknownCount
    if (inventoryValue < 0 || unknownLots < 0) throw new FarmError('INVENTORY_LEDGER_MISMATCH', 409, 'Tổng giá trị kho cần được đối soát trước khi hủy phiếu nhập.')
    tx.update(auth.workspaceRef, { inventoryKnownValueVnd: inventoryValue, inventoryUnknownLots: unknownLots, updatedAt: FieldValue.serverTimestamp() })
    tx.update(purchaseRef, { status: 'CANCELLED', cancelReason: parsed.reason, cancelledAt: FieldValue.serverTimestamp(), cancelledBy: auth.user.id, updatedAt: FieldValue.serverTimestamp(), updatedBy: auth.user.id, version: Number(purchase.version ?? 1) + 1 })
    return { id, status: 'CANCELLED', restoredLots: lots.size, removedQty: Array.from(supplyTotals.values()).reduce((sum, qty) => sum + qty, 0) }
  } })
}

export async function adjustInventory(input: unknown) {
  const auth = await requireFarmMember('manage')
  const { requestId, payload } = parseEnvelope(input)
  const adjustment = adjustmentSchema.parse(payload)
  if (adjustment.qtyDelta < 0 && !adjustment.lotId) throw new FarmError('LOT_REQUIRED', 400, 'Chọn đúng lô cần giảm tồn.')
  const supplyRef = getFarmCollection('supplies').doc(adjustment.supplyId)
  const lotRef = adjustment.lotId ? getFarmCollection('stockLots').doc(adjustment.lotId) : getFarmCollection('stockLots').doc()
  const movementRef = getFarmCollection('stockMovements').doc()
  const operationRef = getFarmCollection('operations').doc(requestId)
  return runIdempotentTransaction({ requestId, operation: 'inventory-adjustment', payload: adjustment, userId: auth.user.id, refs: { operation: operationRef, result: movementRef }, transaction: async (tx, replay) => {
    const operation = await tx.get(operationRef)
    if (operation.exists) return replay(operation.data()?.resultId as string)
    const supply = await tx.get(supplyRef)
    const lot = adjustment.lotId ? await tx.get(lotRef) : null
    const workspace = await tx.get(auth.workspaceRef)
    if (!supply.exists || supply.data()?.archivedAt) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy vật tư đang sử dụng.')
    if (!workspace.exists) throw new FarmError('FARM_NOT_CONFIGURED', 503, 'Hộ vườn chưa được khởi tạo.')
    if (lot && (!lot.exists || lot.data()?.supplyId !== adjustment.supplyId)) throw new FarmError('LOT_SUPPLY_MISMATCH', 404, 'Lô không thuộc vật tư đã chọn.')

    const beforeQty = Number(lot?.data()?.remainingQty ?? 0)
    const beforeValue = lot?.data()?.remainingValueVnd as number | null | undefined
    const afterQty = beforeQty + adjustment.qtyDelta
    const nextSupplyQty = Number(supply.data()?.onHand ?? 0) + adjustment.qtyDelta
    if (!Number.isSafeInteger(afterQty) || afterQty < 0 || !Number.isSafeInteger(nextSupplyQty) || nextSupplyQty < 0) throw new FarmError('INSUFFICIENT_STOCK', 409, 'Không thể điều chỉnh tồn xuống dưới 0 hoặc vượt giới hạn an toàn.')
    if (adjustment.qtyDelta < 0 && afterQty < 0) throw new FarmError('INSUFFICIENT_STOCK', 409, 'Lượng điều chỉnh lớn hơn tồn của lô.')
    if (adjustment.qtyDelta < 0 && adjustment.valueDeltaVnd != null) throw new FarmError('CLIENT_VALUE_NOT_ALLOWED', 400, 'Giá trị giảm tồn được tính từ giá trị còn lại của lô.')
    let valueDelta: number | null
    let afterValue: number | null
    if (adjustment.qtyDelta < 0) {
      if (beforeValue == null) { valueDelta = null; afterValue = null }
      else {
        const value = moneyForQuantity(-adjustment.qtyDelta, beforeValue, beforeQty)
        valueDelta = -value; afterValue = beforeValue - value
      }
    } else {
      valueDelta = adjustment.valueDeltaVnd ?? null
      if (lot?.exists && beforeQty > 0 && (beforeValue == null || valueDelta == null))
        throw new FarmError('VALUE_REQUIRED_FOR_EXISTING_LOT', 400, 'Hãy nhập giá trị cho phần tăng hoặc tạo lô tồn riêng chưa có giá.')
      if (valueDelta != null && (!Number.isSafeInteger(valueDelta) || valueDelta < 0)) throw new FarmError('INVALID_STOCK_VALUE', 400, 'Giá trị tăng tồn phải là số nguyên không âm.')
      if (lot?.exists && beforeQty > 0 && beforeValue == null) throw new FarmError('UNKNOWN_LOT_VALUE', 409, 'Lô chưa có giá trị. Tạo lô điều chỉnh riêng để không gán giá cho lượng cũ.')
      afterValue = beforeValue == null ? valueDelta : valueDelta == null ? null : beforeValue + valueDelta
    }
    if (afterValue != null && afterValue < 0) throw new FarmError('INVALID_STOCK_VALUE', 400, 'Giá trị tồn không được âm.')
    const priorUnknown = Boolean(lot?.exists && beforeQty > 0 && beforeValue == null)
    const afterUnknown = afterQty > 0 && afterValue == null
    const workspaceValue = Number(workspace.data()?.inventoryKnownValueVnd ?? 0)
    const workspaceUnknown = Number(workspace.data()?.inventoryUnknownLots ?? 0)
    const nextWorkspaceValue = workspaceValue + (valueDelta ?? 0)
    const nextWorkspaceUnknown = workspaceUnknown + (afterUnknown ? 1 : 0) - (priorUnknown ? 1 : 0)
    if (!Number.isSafeInteger(nextWorkspaceValue) || nextWorkspaceValue < 0 || !Number.isSafeInteger(nextWorkspaceUnknown) || nextWorkspaceUnknown < 0) throw new FarmError('INVENTORY_LEDGER_MISMATCH', 409, 'Tổng giá trị hoặc số lô chưa biết giá cần được đối soát.')
    if (adjustment.qtyDelta > 0 && !adjustment.lotId) {
      tx.create(lotRef, { supplyId: adjustment.supplyId, supplyNameSnapshot: String(supply.data()?.name), baseUnit: String(supply.data()?.baseUnit), purchaseId: null, lineId: null, lotCode: '', expiresOn: null, receivedAt: Timestamp.now(), initialQty: adjustment.qtyDelta, remainingQty: adjustment.qtyDelta, initialValueVnd: valueDelta, remainingValueVnd: afterValue, createdAt: FieldValue.serverTimestamp(), createdBy: auth.user.id })
    } else {
      tx.update(lotRef, { remainingQty: afterQty, remainingValueVnd: afterValue, updatedAt: FieldValue.serverTimestamp() })
    }
    tx.create(movementRef, { kind: adjustment.qtyDelta > 0 ? 'OPENING' : 'ADJUST', supplyId: adjustment.supplyId, lotId: lotRef.id, gardenId: null, seasonId: null, qtyDelta: adjustment.qtyDelta, valueDeltaVnd: valueDelta, sourceType: 'ADJUSTMENT', sourceId: movementRef.id, occurredAt: Timestamp.now(), reason: adjustment.reason, createdAt: FieldValue.serverTimestamp(), createdBy: auth.user.id })
    tx.update(supplyRef, { onHand: nextSupplyQty, updatedAt: FieldValue.serverTimestamp() })
    tx.update(auth.workspaceRef, {
      inventoryKnownValueVnd: nextWorkspaceValue,
      inventoryUnknownLots: nextWorkspaceUnknown, updatedAt: FieldValue.serverTimestamp(),
    })
    return { id: movementRef.id, supplyId: adjustment.supplyId, lotId: lotRef.id, qtyBefore: beforeQty, qtyAfter: afterQty, valueDeltaVnd: valueDelta, reason: adjustment.reason }
  } })
}

export async function getInventorySummary() {
  const auth = await requireFarmMember('read')
  const today = localDateNow()
  const endDate = new Date(`${today}T00:00:00Z`)
  endDate.setUTCDate(endDate.getUTCDate() + 7)
  const end = `${endDate.getUTCFullYear()}-${String(endDate.getUTCMonth() + 1).padStart(2, '0')}-${String(endDate.getUTCDate()).padStart(2, '0')}`
  const expiryDate = new Date(`${today}T00:00:00Z`)
  expiryDate.setUTCDate(expiryDate.getUTCDate() + 30)
  const expiry = `${expiryDate.getUTCFullYear()}-${String(expiryDate.getUTCMonth() + 1).padStart(2, '0')}-${String(expiryDate.getUTCDate()).padStart(2, '0')}`
  const [workspace, suppliesSnapshot, tasks, lots] = await Promise.all([
    auth.workspaceRef.get(),
    getFarmCollection('supplies').where('archivedAt', '==', null).orderBy('name', 'asc').limit(200).get(),
    getFarmCollection('tasks').where('status', '==', 'OPEN').where('dueDate', '>=', today).where('dueDate', '<', end).get(),
    getFarmCollection('stockLots').where('remainingQty', '>', 0).limit(1000).get(),
  ])
  if (!workspace.exists) throw new FarmError('FARM_NOT_CONFIGURED', 503, 'Hộ vườn chưa được khởi tạo.')
  const planned = new Map<string, number>()
  for (const task of tasks.docs) for (const item of (task.get('plannedItems') ?? []) as Array<Record<string, unknown>>) {
    if (typeof item.supplyId !== 'string' || typeof item.qty !== 'number' || !Number.isSafeInteger(item.qty) || item.qty <= 0) continue
    planned.set(item.supplyId, (planned.get(item.supplyId) ?? 0) + item.qty)
  }
  const supplyById = new Map(suppliesSnapshot.docs.map(doc => [doc.id, { id: doc.id, ...doc.data() }]))
  const expectedUseBySupply = Array.from(planned, ([supplyId, qty]) => {
    const supply = supplyById.get(supplyId) as Record<string, any> | undefined
    const onHand = Number(supply?.onHand ?? 0)
    return { supplyId, name: String(supply?.name ?? 'Vật tư đã lưu trữ'), baseUnit: String(supply?.baseUnit ?? ''), qty, onHand, shortage: Math.max(0, qty - onHand) }
  }).sort((a, b) => b.shortage - a.shortage)
  const lotRows = lots.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Array<Record<string, any>>
  const supplyRows = suppliesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Array<Record<string, any>>
  return {
    inventoryKnownValueVnd: Number(workspace.data()?.inventoryKnownValueVnd ?? 0),
    inventoryUnknownLots: Number(workspace.data()?.inventoryUnknownLots ?? 0),
    scope: 'HOUSEHOLD', today, forecastThrough: end,
    expectedUseBySupply, forecastShortages: expectedUseBySupply.filter(item => item.shortage > 0),
    lowStock: supplyRows.filter(supply => Number(supply.lowStockThreshold ?? 0) > 0 && Number(supply.onHand ?? 0) <= Number(supply.lowStockThreshold)).map(supply => ({ id: supply.id, name: supply.name, onHand: supply.onHand, baseUnit: supply.baseUnit, lowStockThreshold: supply.lowStockThreshold })),
    expiringLots: lotRows.filter(lot => typeof lot.expiresOn === 'string' && lot.expiresOn <= expiry).sort((a, b) => String(a.expiresOn).localeCompare(String(b.expiresOn))).slice(0, 50),
    lotListTruncated: lots.size === 1000,
  }
}

