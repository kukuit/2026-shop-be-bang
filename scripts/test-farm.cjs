const test = require('node:test')
const assert = require('node:assert/strict')
const createLoader = require('./lib/load-project-ts.cjs')

const load = createLoader()
const money = load('src/modules/farm/domain/money.ts')
const inventory = load('src/modules/farm/domain/inventory.ts')
const { gardenSchema, taskSchema, careLogSchema, purchaseSchema, saleSchema, memberSchema, isValidFarmDate } = load('src/modules/farm/schemas/records.ts')

test('localized values parse with Vietnamese decimal and thousands separators', () => {
  assert.equal(money.parseLocalizedNumber('1.234,5'), 1234.5)
  assert.equal(money.parseLocalizedNumber('2,75'), 2.75)
  assert.equal(money.parseLocalizedNumber('1.234'), 1234)
  assert.equal(money.parseVnd('1.234'), 1234)
  assert.throws(() => money.parseVnd('1,5'), error => error.code === 'INTEGER_REQUIRED')
  assert.throws(() => money.parseLocalizedNumber('NaN'), error => error.code === 'INVALID_NUMBER')
  assert.throws(() => money.parseLocalizedNumber('999999999999999999999999'), error => error.code === 'NUMBER_OUT_OF_RANGE')
})

test('line money rounds once and keeps VND as a safe integer', () => {
  assert.equal(money.moneyForQuantity(25000, 450000, 25000), 450000)
  assert.equal(money.moneyForQuantity(5000, 450000, 25000), 90000)
  assert.equal(money.roundSafeRatio(10001, 3), 3334)
})

test('lot allocation chooses earliest expiry then oldest receipt and skips expired lots', () => {
  const lots = [
    { id: 'late', remainingQty: 6000, expiresOn: '2027-10-01', receivedAt: '2026-10-01' },
    { id: 'expired', remainingQty: 10000, expiresOn: '2026-01-01', receivedAt: '2025-01-01' },
    { id: 'early2', remainingQty: 3000, expiresOn: '2027-05-01', receivedAt: '2026-02-01' },
    { id: 'early1', remainingQty: 2000, expiresOn: '2027-05-01', receivedAt: '2026-01-01' },
  ]
  const allocation = inventory.allocateLots(lots, 4000, '2026-12-01')
  assert.deepEqual(allocation.map(item => [item.lot.id, item.qty]), [['early1', 2000], ['early2', 2000]])
  assert.throws(() => inventory.allocateLots(lots, 12000, '2026-12-01'), error => error.code === 'INSUFFICIENT_STOCK')
})

test('partial stock issue uses remaining value and final issue consumes the exact remainder', () => {
  assert.equal(inventory.valueOfStockIssue(25000, 450000, 10000), 180000)
  assert.equal(inventory.valueOfStockIssue(15000, 270000, 5000), 90000)
  assert.equal(inventory.valueOfStockIssue(1, 3, 1), 3)
  assert.equal(inventory.assertStockReconciles(3, [{ remainingQty: 1 }, { remainingQty: 2 }], [{ qtyDelta: 5 }, { qtyDelta: -2 }]).valid, true)
})

test('farm schemas reject invalid and client supplied computed values', () => {
  assert.equal(gardenSchema.safeParse({ name: 'Vườn A', address: 'Long An', areaCong: 4, variety: 'Cam', plantedYear: 2024, totalCostVnd: 0 }).success, false)
  assert.equal(taskSchema.safeParse({ gardenId: '../other', type: 'WATER', title: 'Tưới', originalDueDate: '2026-12-01', dueDate: '2026-12-01' }).success, false)
  assert.equal(careLogSchema.safeParse({ gardenId: 'a', performedAt: '2099-01-01T00:00:00Z', type: 'SPRAY', title: 'Phun', usedItems: [{ supplyId: 's', qty: -1 }] }).success, false)
  assert.equal(purchaseSchema.safeParse({ supplierName: '', purchasedAt: '2026-12-01', post: true, totalVnd: 900000, paidVnd: 0, requestId: 'x', items: [] }).success, false)
  assert.equal(saleSchema.safeParse({ gardenId: 'a', buyerName: 'B', soldAt: '2026-12-01', items: [{ harvestId: 'h', qtyG: 0, pricePerKgVnd: 12000 }] }).success, false)
  assert.equal(taskSchema.safeParse({ gardenId: 'a', type: 'WATER', title: 'Tưới', originalDueDate: '2026-12-01', dueDate: '2026-12-01', plannedItems: [{ supplyId: 's' }] }).success, false)
})

test('farm calendar dates reject impossible days and member lookup accepts exact normalized usernames', () => {
  assert.equal(isValidFarmDate('2024-02-29'), true)
  assert.equal(isValidFarmDate('2025-02-29'), false)
  assert.equal(isValidFarmDate('2026-13-01'), false)
  assert.equal(memberSchema.safeParse({ userId: 'account.name', role: 'EDITOR' }).success, true)
  assert.equal(memberSchema.safeParse({ userId: '../other', role: 'OWNER' }).success, false)
})

test('cross-stage sample arithmetic stays consistent at base-unit precision', () => {
  const stockG = 2 * 25000 - 10000 - 5000
  const purchaseTotalVnd = 2 * 450000
  const stockValueVnd = purchaseTotalVnd - 180000 - 90000
  const costAVnd = 180000 + 2 * 250000 + 120000
  const costBVnd = 90000
  const revenueAVnd = money.moneyForQuantity(300000, 12000, 1000)
  const profitAVnd = revenueAVnd - costAVnd
  assert.deepEqual({ purchaseTotalVnd, stockG, stockValueVnd, costAVnd, costBVnd, unsoldG: 500000 - 300000, revenueAVnd, profitAVnd, profitPerCongAVnd: Math.round(profitAVnd / 4), costPerHarvestedKgAVnd: Math.round(costAVnd / 500) }, {
    purchaseTotalVnd: 900000, stockG: 35000, stockValueVnd: 630000, costAVnd: 800000, costBVnd: 90000, unsoldG: 200000, revenueAVnd: 3600000, profitAVnd: 2800000, profitPerCongAVnd: 700000, costPerHarvestedKgAVnd: 1600,
  })
  assert.equal(profitAVnd - costBVnd, 2710000)
})
