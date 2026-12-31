const test = require('node:test')
const assert = require('node:assert/strict')
const load = require('./lib/load-project-ts.cjs')()
const domain = load('src/modules/farm/domain.ts')
const { materialSchema, careSchema, farmSchema } = load('src/modules/farm/schemas.ts')
const { materialFixtures } = load('src/modules/farm/fixtures.ts')
const material = {
  id: 'purchase',
  purchaseDate: '2026-12-31',
  content: 'Phân bón',
  amount: 100000,
  paymentStatus: 'UNKNOWN',
  imageIds: [],
}

test('specified fixture summary: UNKNOWN is not confirmed debt', () => {
  assert.deepEqual(domain.materialSummary(materialFixtures), {
    totalAmount: 7110000,
    totalPaid: 4160000,
    totalDebt: 0,
    totalUnknown: 2950000,
    count: 3,
  })
  assert.deepEqual(
    domain.materialSummary([
      { amount: 100, paidAmount: 40, paymentStatus: 'PARTIAL' },
      { amount: 50, paidAmount: 0, paymentStatus: 'UNPAID' },
      { amount: 80, paidAmount: null, paymentStatus: 'UNKNOWN' },
    ]),
    { totalAmount: 230, totalPaid: 40, totalDebt: 110, totalUnknown: 80, count: 3 }
  )
})
test('payment writes normalize PAID, UNPAID, UNKNOWN and validate PARTIAL', () => {
  assert.equal(
    materialSchema.parse({ ...material, paymentStatus: 'PAID', paidAmount: 1 }).paidAmount,
    100000
  )
  assert.equal(
    materialSchema.parse({ ...material, paymentStatus: 'UNPAID', paidAmount: 99 }).paidAmount,
    0
  )
  assert.equal(materialSchema.parse({ ...material, paidAmount: 99 }).paidAmount, null)
  for (const paidAmount of [null, 0, -1, 100000, 200000, 1.5])
    assert.equal(
      materialSchema.safeParse({ ...material, paymentStatus: 'PARTIAL', paidAmount }).success,
      false
    )
  assert.equal(
    materialSchema.parse({ ...material, paymentStatus: 'PARTIAL', paidAmount: 12345 }).paidAmount,
    12345
  )
  for (const amount of [NaN, Infinity, -1, 1.5, Number.MAX_SAFE_INTEGER])
    assert.equal(materialSchema.safeParse({ ...material, amount }).success, false)
})
test('business dates, timezone boundaries and Vietnamese slugs', () => {
  for (const value of ['2026-02-29', '2026-04-31', '2026-2-01', 'not-a-date'])
    assert.equal(domain.validDate(value), false)
  assert.equal(domain.validDate('2028-02-29'), true)
  assert.equal(domain.todayVietnam(new Date('2026-12-31T16:59:59Z')), '2026-12-31')
  assert.equal(domain.todayVietnam(new Date('2026-12-31T17:00:00Z')), '2027-01-01')
  assert.equal(domain.formatDate('2027-01-08'), '08/01/2027')
  assert.equal(domain.slugify(' Vườn 7 Hùng! '), 'vuon-7-hung')
})
test('care completion dates and overdue do not require new stored statuses', () => {
  const care = { id: 'care', content: 'Tưới', scheduledDate: '2026-12-31', status: 'PLANNED' }
  assert.equal(
    careSchema.parse({ ...care, status: 'COMPLETED' }).completedDate,
    domain.todayVietnam()
  )
  assert.equal(careSchema.parse({ ...care, completedDate: '2026-12-31' }).completedDate, null)
  assert.equal(careSchema.parse(care).cost, 0)
  assert.equal(careSchema.parse({ ...care, cost: 1500000 }).cost, 1500000)
  for (const cost of [-1, 0.5, NaN, Infinity, 1000000000001])
    assert.equal(careSchema.safeParse({ ...care, cost }).success, false)
  assert.equal(careSchema.safeParse({ ...care, status: 'OVERDUE' }).success, false)
  assert.equal(domain.isOverdue(care, '2026-12-31'), false)
  assert.equal(domain.isOverdue(care, '2027-01-01'), true)
  assert.equal(domain.isOverdue({ ...care, status: 'COMPLETED' }, '2027-01-01'), false)
})
test('care ordering: scheduled date newest first regardless of status', () => {
  const record = (id, scheduledDate, status, completedDate = null) => ({
    id,
    scheduledDate,
    status,
    completedDate,
  })
  const items = [
    record('done-old', '2026-01-01', 'COMPLETED', '2026-12-01'),
    record('future', '2027-01-10', 'PLANNED'),
    record('done-new', '2027-01-15', 'COMPLETED', '2027-01-15'),
    record('today', '2026-12-31', 'IN_PROGRESS'),
    record('overdue', '2026-12-01', 'PLANNED'),
  ]
  assert.deepEqual(
    domain.sortCare(items).map((item) => item.id),
    ['done-new', 'future', 'today', 'overdue', 'done-old']
  )
})
test('filters and newest-first order use whole calendar dates', () => {
  const records = materialFixtures.map((item) => ({ ...item, createdAt: '2026-12-31' }))
  assert.deepEqual(
    domain.filterMaterials(records, {}).map((item) => item.id),
    ['sample-material-3', 'sample-material-2', 'sample-material-1']
  )
  assert.equal(
    domain.materialSummary(
      domain.filterMaterials(records, { from: '2026-12-01', to: '2026-12-30' })
    ).totalAmount,
    3810000
  )
  assert.equal(domain.filterMaterials(records, { status: 'PAID' }).length, 2)
})
test('strict schemas reject ownership injection, duplicate images and invalid slugs', () => {
  for (const extra of [{ ownerId: 'attacker' }, { farmId: 'another' }, { totalCost: 0 }])
    assert.equal(materialSchema.safeParse({ ...material, ...extra }).success, false)
  assert.equal(materialSchema.safeParse({ ...material, imageIds: ['a', 'a'] }).success, false)
  const garden = { id: 'garden', name: 'Vườn', slug: 'vuon' }
  assert.equal(farmSchema.parse(garden).isActive, true)
  for (const slug of ['../bad', 'Vườn', 'api', 'drafts', 'images', 'bootstrap'])
    assert.equal(farmSchema.safeParse({ ...garden, slug }).success, false)
})
