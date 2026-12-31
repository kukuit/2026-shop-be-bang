// Create the two EMPTY MVP gardens for an existing account. Does not seed purchases/care.
require('@next/env').loadEnvConfig(process.cwd(), false, { info() {}, error() {} })
const { randomUUID } = require('node:crypto')
const { cert, initializeApp } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const arg = (name) => {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}
async function main() {
  const projectId = process.env.FIREBASE_PROJECT_ID
  const ownerId = arg('--owner-id')
  if (!ownerId || !/^[A-Za-z0-9_-]{1,128}$/.test(ownerId)) throw new Error('Provide --owner-id')
  if (arg('--project-id') !== projectId) throw new Error('Confirm --project-id')
  const app = initializeApp({
    credential: cert({
      projectId,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    }),
  })
  const db = getFirestore(app)
  const user = await db
    .collection('shopbebangcom')
    .doc('users')
    .collection('users')
    .doc(ownerId)
    .get()
  if (!user.exists || user.data()?.status !== 'active')
    throw new Error('Owner must be an existing active account')
  const root = db.collection('shopbebangcom').doc('farm')
  const defaults = [
    ['vuon-7-hung', 'Vườn 7 Hùng'],
    ['vuon-xuan-hiep', 'Vườn Xuân Hiệp'],
  ]
  for (const [slug] of defaults) {
    console.log(
      `${process.argv.includes('--apply') ? 'ENSURE' : 'DRY_RUN'} ${slug}; owner=${ownerId}`
    )
  }
  if (process.argv.includes('--apply')) {
    await db.runTransaction(async (tx) => {
      if ((await tx.get(root)).data()?.defaultFarmsInitialized === true) return
      const mappings = await tx.getAll(
        ...defaults.map(([slug]) => root.collection('slugs').doc(slug))
      )
      defaults.forEach(([slug, name], index) => {
        if (mappings[index].exists) return
        const id = randomUUID()
        const now = new Date().toISOString()
        tx.create(root.collection('farms').doc(id), {
          id,
          name,
          slug,
          ownerId,
          description: '',
          image: null,
          isActive: true,
          version: 1,
          createdAt: now,
          updatedAt: now,
        })
        tx.create(root.collection('slugs').doc(slug), { farmId: id })
      })
      tx.set(root, { defaultFarmsInitialized: true }, { merge: true })
    })
  }
  const created = await root.collection('farms').where('ownerId', '==', ownerId).get()
  console.log(JSON.stringify({ projectId, ownerGardenCount: created.size }))
  await db.terminate()
  await app.delete()
}
main().catch((error) => {
  console.error(
    'Farm bootstrap failed:',
    error.code || error.name,
    'Check project and owner configuration.'
  )
  process.exitCode = 1
})
