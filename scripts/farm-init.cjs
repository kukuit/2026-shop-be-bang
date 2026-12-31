// Idempotent development seed. Only an isolated LOCAL Firestore Emulator is accepted.
const assert = require('node:assert/strict')
const { initializeApp } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
async function main() {
  const host = new URL(`http://${process.env.FIRESTORE_EMULATOR_HOST || 'missing'}`)
  assert.ok(
    ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host.hostname),
    'Only a local Firestore Emulator is allowed'
  )
  const projectId = process.env.FARM_TEST_FIREBASE_PROJECT_ID
  assert.match(
    projectId || '',
    /^(demo-|farm-test-)/,
    'Use FARM_TEST_FIREBASE_PROJECT_ID=demo-farm'
  )
  assert.notEqual(
    projectId,
    process.env.FIREBASE_PROJECT_ID,
    'Must not seed the production project'
  )
  const ownerId = process.argv[process.argv.indexOf('--owner-id') + 1]
  assert.ok(
    process.argv.includes('--owner-id') && /^[A-Za-z0-9_-]{1,128}$/.test(ownerId),
    'Provide --owner-id for a development auth account'
  )
  const app = initializeApp({ projectId })
  const db = getFirestore(app)
  const load = require('./lib/load-project-ts.cjs')()
  const { materialFixtures, careFixtures } = load('src/modules/farm/fixtures.ts')
  const root = db.collection('shopbebangcom').doc('farm')
  for (const [id, slug, name] of [
    ['sample-garden-hung', 'vuon-7-hung', 'Vườn 7 Hùng'],
    ['sample-garden-hiep', 'vuon-xuan-hiep', 'Vườn Xuân Hiệp'],
  ]) {
    await db.runTransaction(async (tx) => {
      const slugRef = root.collection('slugs').doc(slug)
      const mapping = await tx.get(slugRef)
      const farmId = mapping.data()?.farmId || id
      const ref = root.collection('farms').doc(farmId)
      const farm = await tx.get(ref)
      const fixtures =
        slug === 'vuon-7-hung'
          ? [
              ['materials', materialFixtures],
              ['care', careFixtures],
            ]
          : []
      const missing = []
      for (const [kind, records] of fixtures)
        for (const record of records) {
          const recordRef = ref.collection(kind).doc(record.id)
          if (!(await tx.get(recordRef)).exists) missing.push([recordRef, record])
        }
      const now = new Date().toISOString()
      if (!farm.exists)
        tx.create(ref, {
          id: farmId,
          name,
          slug,
          description: '',
          image: null,
          ownerId,
          isActive: true,
          version: 1,
          createdAt: now,
          updatedAt: now,
        })
      if (!mapping.exists) tx.create(slugRef, { farmId })
      for (const [recordRef, record] of missing)
        tx.create(recordRef, { ...record, farmId, version: 1, createdAt: now, updatedAt: now })
    })
  }
  console.log('Development Farm fixtures ready; existing records were not overwritten.')
  await db.terminate()
  await app.delete()
}
main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
