import { z } from 'zod'

const id = z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/, 'Mã không hợp lệ.')
export const isValidFarmDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() + 1 === month && parsed.getUTCDate() === day
}
const date = z.string().refine(isValidFarmDate, 'Ngày không tồn tại hoặc sai định dạng YYYY-MM-DD.')
const text = (max = 500) => z.string().trim().min(1, 'Không được để trống.').max(max)
const note = z.string().trim().max(4000).optional().default('')
const positive = z.number().finite().positive().max(Number.MAX_SAFE_INTEGER)
const positiveQty = z.number().int().positive().max(Number.MAX_SAFE_INTEGER)
const positiveVnd = z.number().int().positive().max(Number.MAX_SAFE_INTEGER)
const nonNegative = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)

export const requestIdSchema = z.string().uuid('Mã yêu cầu không hợp lệ.')

export const gardenSchema = z.object({
  name: text(120), address: text(300), areaCong: positive, sqmPerCong: positive.optional().nullable(), areaM2: positive.optional().nullable(),
  variety: text(120), plantedYear: z.number().int().min(1900).max(new Date().getFullYear()), treeCount: z.number().int().nonnegative().optional().nullable(),
  growthStage: z.string().trim().max(120).optional().default(''), conditionNote: note, observedAt: date.optional().nullable(), photos: z.array(z.string().url()).max(12).optional().default([]),
}).strict()

export const taskSchema = z.object({
  gardenId: id, seasonId: id.nullable().optional().default(null), type: z.enum(['WATER', 'FERTILIZE', 'FERTIGATION', 'SPRAY', 'WEED', 'MUD', 'PRUNE', 'DRAIN', 'INSPECT', 'OTHER']),
  title: text(180), originalDueDate: date, dueDate: date, dueTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional().nullable(),
  plannedItems: z.array(z.object({ supplyId: id, supplyName: z.string().max(120).optional(), qty: positiveQty, unit: z.string().max(24).optional() }).strict()).max(30).optional().default([]),
  note, assigneeId: id.optional().nullable(),
}).strict()

export const careLogSchema = z.object({
  gardenId: id, seasonId: id.nullable().optional().default(null), taskId: id.nullable().optional().default(null), performedAt: z.string().datetime({ offset: true }),
  type: taskSchema.shape.type, title: text(180), operator: z.string().trim().max(160).optional().default(''), purpose: z.string().trim().max(500).optional().default(''),
  note, result: z.string().trim().max(2000).optional().default(''), photos: z.array(z.string().url()).max(12).optional().default([]),
  usedItems: z.array(z.object({ supplyId: id, qty: positiveQty, lotId: id.optional().nullable() }).strict()).max(30).optional().default([]),
  laborCostVnd: nonNegative.optional().default(0), otherCostVnd: nonNegative.optional().default(0),
  followUp: z.object({ intervalDays: z.number().int().min(3).max(365).nullable(), dueDate: date.optional().nullable(), title: z.string().trim().max(180).optional() }).strict().optional(),
  labor: z.object({ workerId: id.optional().nullable(), workerName: z.string().trim().max(120).optional(), quantity: positive.optional(), unit: z.enum(['DAY', 'HALF_DAY', 'HOUR', 'JOB']).optional(), rateVnd: nonNegative.optional(), amountVnd: nonNegative.optional(), paidVnd: nonNegative.optional().default(0) }).strict().optional(),
  expense: z.object({ category: z.string().trim().max(80), payee: z.string().trim().max(120).optional(), amountVnd: nonNegative, paidVnd: nonNegative.optional().default(0), note }).strict().optional(),
}).strict()

export const supplySchema = z.object({ name: text(150), category: z.enum(['FERTILIZER', 'PESTICIDE', 'TOOL', 'OTHER']), baseUnit: text(24), defaultPackage: z.string().trim().max(80).optional().default(''), lowStockThreshold: nonNegative.optional().default(0) }).strict()
export const supplierSchema = z.object({ name: text(150), phone: z.string().trim().max(40).optional().default(''), note }).strict()
export const purchaseSchema = z.object({ supplierId: id.optional().nullable(), supplierName: z.string().trim().max(150).optional().default(''), invoiceNo: z.string().trim().max(100).optional().default(''), purchasedAt: date, dueDate: date.optional().nullable(), note, paidVnd: nonNegative.optional().default(0), post: z.boolean().optional().default(true),
  items: z.array(z.object({ supplyId: id, packageCount: positive, qtyPerPackage: positiveQty, unitPriceVnd: nonNegative, lotCode: z.string().trim().max(100).optional().default(''), expiresOn: date.optional().nullable() }).strict()).min(1).max(30),
}).strict()
export const adjustmentSchema = z.object({ supplyId: id, qtyDelta: z.number().safe().int().refine(value => value !== 0), valueDeltaVnd: z.number().safe().int().optional().nullable(), reason: text(500), lotId: id.optional().nullable() }).strict()

export const seasonSchema = z.object({ gardenId: id, name: text(120), startDate: date, endDate: date.optional().nullable(), areaCongSnapshot: positive, note }).strict()
export const workerSchema = z.object({ name: text(120), phone: z.string().trim().max(40).optional().default(''), defaultRateVnd: nonNegative.optional().default(0) }).strict()
export const laborSchema = z.object({ workerId: id.optional().nullable(), workerName: text(120), gardenId: id, seasonId: id.nullable().optional().default(null), careLogId: id.nullable().optional().default(null), workedAt: date, workType: text(120), unit: z.enum(['DAY', 'HALF_DAY', 'HOUR', 'JOB']), quantity: positive, rateVnd: nonNegative, amountVnd: nonNegative.optional(), paidVnd: nonNegative.optional().default(0), dueDate: date.optional().nullable() }).strict()
export const expenseSchema = z.object({ gardenId: id, seasonId: id.nullable().optional().default(null), careLogId: id.nullable().optional().default(null), incurredAt: date, category: text(100), payee: z.string().trim().max(150).optional().default(''), amountVnd: positiveVnd, paidVnd: nonNegative.optional().default(0), dueDate: date.optional().nullable(), note }).strict()
export const harvestSchema = z.object({ gardenId: id, seasonId: id.nullable().optional().default(null), batchId: id.optional(), harvestedAt: date, fruitType: text(100), grade: text(80), harvestedQtyG: positiveQty, lostQtyG: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional().default(0), note }).strict()
export const buyerSchema = z.object({ name: text(150), phone: z.string().trim().max(40).optional().default(''), note }).strict()
export const saleSchema = z.object({ gardenId: id, seasonId: id.nullable().optional().default(null), buyerId: id.optional().nullable(), buyerName: text(150), soldAt: date, dueDate: date.optional().nullable(), note, receivedVnd: nonNegative.optional().default(0), items: z.array(z.object({ harvestId: id, qtyG: positiveQty, pricePerKgVnd: nonNegative }).strict()).min(1).max(30) }).strict()
export const paymentSchema = z.object({ sourceType: z.enum(['PURCHASE', 'LABOR', 'EXPENSE', 'SALE']), sourceId: id, amountVnd: positiveVnd, paidAt: date, method: z.enum(['CASH', 'BANK', 'OTHER']).optional().default('CASH'), note: z.string().trim().max(1000).optional().default('') }).strict()
export const memberSchema = z.object({ userId: z.string().trim().min(1).max(160).refine(value => !/[\u0000-\u001f/\\]/.test(value), 'Nhập ID hoặc username chính xác.'), role: z.enum(['OWNER', 'EDITOR', 'VIEWER']), active: z.boolean().optional().default(true) }).strict()

export const farmSchemas = { gardens: gardenSchema, tasks: taskSchema, careLogs: careLogSchema, supplies: supplySchema, suppliers: supplierSchema, purchases: purchaseSchema, seasons: seasonSchema, workers: workerSchema, laborEntries: laborSchema, expenses: expenseSchema, harvests: harvestSchema, buyers: buyerSchema, sales: saleSchema, payments: paymentSchema, members: memberSchema }

export const validDocumentId = (value: string) => /^[A-Za-z0-9_-]{1,128}$/.test(value)
