const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')

const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST
const projectId = process.env.FARM_TEST_FIREBASE_PROJECT_ID

if (!emulatorHost || !projectId) {
  console.log('SKIP farm integration: set FIRESTORE_EMULATOR_HOST and FARM_TEST_FIREBASE_PROJECT_ID to an isolated Firebase Emulator project.')
  console.log('This command never falls back to FIREBASE_PROJECT_ID or production credentials.')
  process.exit(0)
}

const host = new URL(`http://${emulatorHost}`)
assert.ok(['localhost', '127.0.0.1', '::1'].includes(host.hostname), 'Farm integration tests only run against a local Firestore Emulator.')
assert.match(projectId, /^(demo-|farm-test-)/, 'FARM_TEST_FIREBASE_PROJECT_ID must use a clearly isolated test project id.')
assert.notEqual(projectId, process.env.FIREBASE_PROJECT_ID, 'The integration project id must not match the configured Firebase project.')

process.env.FIREBASE_PROJECT_ID = projectId
process.env.FARM_WORKSPACE_ID = `integration-${randomUUID()}`
let authenticatedUserId = 'farm-owner-test'

const { initializeApp, getApps, deleteApp } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const app = getApps().find(item => item.name === '[DEFAULT]') ?? initializeApp({ projectId })
const db = getFirestore(app)
const workspaceRef = db.collection('shopbebangcom').doc('farm').collection('workspaces').doc(process.env.FARM_WORKSPACE_ID)
const loader = require('./lib/load-project-ts.cjs')({
  '@/lib/firebaseAdmin': { getAdminDb: () => db },
  '@/lib/auth/current-user': { requireAuth: async () => ({ ok: true, user: { id: authenticatedUserId } }) },
  '@/lib/auth/users': { findSafeUserById: async () => null },
})
const records = loader('src/modules/farm/server/records.ts')
const workflows = loader('src/modules/farm/server/g1.ts')
const inventoryWorkflows = loader('src/modules/farm/server/g2.ts')
const economicsWorkflows = loader('src/modules/farm/server/g3.ts')

test('farm Firestore workspace, roles, idempotency and task completion are isolated and atomic', async t => {
  await workspaceRef.set({ name: 'Vườn kiểm thử', timeZone: 'Asia/Ho_Chi_Minh', currency: 'VND', active: true })
  await workspaceRef.collection('members').doc('farm-owner-test').set({ role: 'OWNER', active: true })
  await workspaceRef.collection('members').doc('farm-viewer-test').set({ role: 'VIEWER', active: true })
  t.after(async () => { await db.recursiveDelete(workspaceRef); await deleteApp(app) })

  const gardenRequest = randomUUID()
  const gardenInput = { requestId: gardenRequest, name: 'Vườn Cam A', address: 'Long An', areaCong: 4, variety: 'Cam sành', plantedYear: 2020 }
  const garden = await records.createSimpleRecord('gardens', gardenInput)
  const gardenReplay = await records.createSimpleRecord('gardens', gardenInput)
  assert.equal(garden.id, gardenReplay.id, 'Retrying the same request id returns the original garden')
  await assert.rejects(() => records.createSimpleRecord('gardens', { ...gardenInput, name: 'Tên khác' }), error => error.code === 'IDEMPOTENCY_CONFLICT' && error.status === 409)

  authenticatedUserId = 'farm-viewer-test'
  await assert.rejects(() => records.createSimpleRecord('gardens', { ...gardenInput, requestId: randomUUID(), name: 'Không được tạo' }), error => error.code === 'FARM_FORBIDDEN' && error.status === 403)
  authenticatedUserId = 'farm-owner-test'

  const task = await records.createSimpleRecord('tasks', {
    requestId: randomUUID(), gardenId: garden.id, seasonId: null, type: 'WATER', title: 'Tưới vườn A',
    originalDueDate: '2026-12-18', dueDate: '2026-12-18', dueTime: null, plannedItems: [], note: '', assigneeId: null,
  })
  const makeCompletion = requestId => ({
    requestId, gardenId: garden.id, seasonId: null, taskId: task.id,
    performedAt: '2026-12-18T08:00:00+07:00', type: 'WATER', title: 'Tưới vườn A',
    operator: 'Người làm thử', purpose: '', note: '', result: 'Đã tưới xong', photos: [], usedItems: [], laborCostVnd: 0, otherCostVnd: 0,
  })
  const concurrent = await Promise.allSettled([
    workflows.completeFarmTask(task.id, makeCompletion(randomUUID())),
    workflows.completeFarmTask(task.id, makeCompletion(randomUUID())),
  ])
  assert.equal(concurrent.filter(result => result.status === 'fulfilled').length, 1)
  const rejected = concurrent.find(result => result.status === 'rejected')
  assert.equal(rejected.reason.code, 'TASK_ALREADY_DONE')
  assert.equal((await workspaceRef.collection('careLogs').where('taskId', '==', task.id).get()).size, 1)
  assert.equal((await workspaceRef.collection('tasks').doc(task.id).get()).data().status, 'DONE')

  const successfulResult = concurrent.find(result => result.status === 'fulfilled').value
  assert.equal(successfulResult.status, 'POSTED')
  assert.equal(await records.getFarmRecord('gardens', 'different-workspace-id'), null)

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
  const performedAt = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const makeRecord = (resource, payload) => records.createSimpleRecord(resource, { ...payload, requestId: randomUUID() })
  const gardenB = await makeRecord('gardens', { name: 'Vườn Cam B', address: 'Long An', areaCong: 5, variety: 'Cam sành', plantedYear: 2021 })
  const seasonA = await economicsWorkflows.createSeason({ requestId: randomUUID(), gardenId: garden.id, name: 'Vụ kiểm thử A', startDate: `${today.slice(0, 4)}-01-01`, endDate: '2099-12-31', areaCongSnapshot: 4, note: '' })
  const seasonB = await economicsWorkflows.createSeason({ requestId: randomUUID(), gardenId: gardenB.id, name: 'Vụ kiểm thử B', startDate: `${today.slice(0, 4)}-01-01`, endDate: '2099-12-31', areaCongSnapshot: 5, note: '' })
  const supply = await makeRecord('supplies', { name: 'Phân NPK', category: 'FERTILIZER', baseUnit: 'g', defaultPackage: '25 kg/bao', lowStockThreshold: 0 })
  const supplier = await makeRecord('suppliers', { name: 'Đại lý kiểm thử', phone: '', note: '' })
  const purchase = await inventoryWorkflows.createPurchase({
    requestId: randomUUID(), supplierId: supplier.id, supplierName: '', invoiceNo: `TEST-${randomUUID()}`, purchasedAt: today,
    dueDate: null, paidVnd: 400000, post: true, note: '', items: [{ supplyId: supply.id, packageCount: 2, qtyPerPackage: 25000, unitPriceVnd: 450000, lotCode: 'LOT-A', expiresOn: null }],
  })
  const taskA = await makeRecord('tasks', { gardenId: garden.id, seasonId: seasonA.id, type: 'FERTILIZE', title: 'Bón phân dự kiến', originalDueDate: today, dueDate: today, dueTime: null, plannedItems: [{ supplyId: supply.id, qty: 5000 }], note: '', assigneeId: null })
  const logA = await workflows.completeFarmTask(taskA.id, {
    requestId: randomUUID(), gardenId: garden.id, seasonId: seasonA.id, performedAt, type: 'FERTILIZE', title: 'Bón phân A',
    operator: 'Người làm thử', purpose: '', note: '', result: 'Đã bón', photos: [], usedItems: [{ supplyId: supply.id, qty: 10000 }],
    laborCostVnd: 0, otherCostVnd: 0, labor: { workerName: 'Bác Tư', quantity: 2, unit: 'DAY', rateVnd: 250000, paidVnd: 200000 },
    expense: { category: 'Nhiên liệu', amountVnd: 120000, paidVnd: 120000, note: '' },
  })
  const logB = await workflows.createCareLog({
    requestId: randomUUID(), gardenId: gardenB.id, seasonId: seasonB.id, performedAt, type: 'FERTILIZE', title: 'Bón phân B',
    operator: '', purpose: '', note: '', result: '', photos: [], usedItems: [{ supplyId: supply.id, qty: 5000 }], laborCostVnd: 0, otherCostVnd: 0,
  })
  assert.equal(logA.materialCostVnd, 180000)
  assert.equal(logB.materialCostVnd, 90000)
  assert.equal((await workspaceRef.collection('supplies').doc(supply.id).get()).get('onHand'), 35000, 'Planned task quantity does not reserve or deduct stock')
  const harvest = await economicsWorkflows.createHarvest({ requestId: randomUUID(), gardenId: garden.id, seasonId: seasonA.id, harvestedAt: today, fruitType: 'Cam', grade: 'Loại 1', harvestedQtyG: 500000, lostQtyG: 0, note: '' })
  const sale = await economicsWorkflows.createSale({ requestId: randomUUID(), gardenId: garden.id, seasonId: seasonA.id, buyerId: null, buyerName: 'Thương lái thử', soldAt: today, dueDate: null, note: '', receivedVnd: 2400000, items: [{ harvestId: harvest.id, qtyG: 300000, pricePerKgVnd: 12000 }] })
  const laborEntry = (await workspaceRef.collection('laborEntries').where('careLogId', '==', logA.id).get()).docs[0]
  const expenseEntry = (await workspaceRef.collection('expenses').where('careLogId', '==', logA.id).get()).docs[0]
  assert.equal(laborEntry.get('amountVnd'), 500000)
  assert.equal(expenseEntry.get('amountVnd'), 120000)
  const reportQuery = new URLSearchParams({ from: `${today.slice(0, 4)}-01-01`, to: today, gardenId: garden.id, seasonId: seasonA.id })
  const reportA = (await economicsWorkflows.getFarmReport(reportQuery)).report
  assert.equal(reportA.totalCostVnd, 800000, 'Inline labor and expense are counted once from their source ledgers')
  assert.equal(reportA.revenueVnd, 3600000)
  assert.equal(reportA.profitVnd, 2800000)
  assert.equal(reportA.profitPerCongVnd, 700000)
  assert.equal(reportA.costPerKgVnd, 1600)
  assert.equal(reportA.unsoldKg, 200)
  assert.equal(reportA.netCashVnd, 1680000)
  assert.equal(reportA.inventoryKnownValueVnd, 630000)

  const seasonSnapshot = await workspaceRef.collection('seasons').doc(seasonA.id).get()
  await economicsWorkflows.changeSeasonStatus(seasonA.id, 'close', { requestId: randomUUID(), reason: 'Đã đối chiếu số liệu', expectedVersion: seasonSnapshot.get('version'), confirm: true })
  for (const [sourceType, sourceId, amountVnd] of [
    ['PURCHASE', purchase.id, 500000], ['LABOR', laborEntry.id, 300000], ['SALE', sale.id, 1200000],
  ]) await economicsWorkflows.createPayment({ requestId: randomUUID(), sourceType, sourceId, amountVnd, paidAt: today, method: 'CASH', note: '' })
  const settledReport = (await economicsWorkflows.getFarmReport(reportQuery)).report
  assert.equal(settledReport.netCashVnd, 2080000)
  assert.equal(settledReport.totalCostVnd, 800000)
  assert.equal(settledReport.revenueVnd, 3600000)
  assert.equal(settledReport.profitVnd, 2800000)
  assert.equal((await workspaceRef.collection('purchases').doc(purchase.id).get()).get('dueVnd'), 0)
  assert.equal((await workspaceRef.collection('laborEntries').doc(laborEntry.id).get()).get('paidVnd'), 500000)
  assert.equal((await workspaceRef.collection('sales').doc(sale.id).get()).get('receivedVnd'), 3600000)
})
