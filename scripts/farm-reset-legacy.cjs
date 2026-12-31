// Explicitly requested removal of the retired Farm ERP data only.
// Fixed allowlisted path; never visits shop products/orders/game/auth or the new Farm MVP collections.
require('@next/env').loadEnvConfig(process.cwd(), false, { info() {}, error() {} })
const { cert, initializeApp } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const argument = (name) => {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}
async function main() {
  const projectId = process.env.FIREBASE_PROJECT_ID
  if (!projectId || !process.env.FIREBASE_CLIENT_EMAIL || !process.env.FIREBASE_PRIVATE_KEY)
    throw new Error('Missing Firebase Admin configuration')
  const app = initializeApp(
    {
      credential: cert({
        projectId,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      }),
    },
    'farm-legacy-reset'
  )
  const db = getFirestore(app)
  const root = db.collection('shopbebangcom').doc('farm').collection('workspaces')
  const refs = await root.listDocuments()
  const workspaces = []
  for (const ref of refs) {
    const members = await ref
      .collection('members')
      .where('role', '==', 'OWNER')
      .where('active', '==', true)
      .get()
    const collections = await ref.listCollections()
    const counts = {}
    for (const collection of collections)
      counts[collection.id] = (await collection.count().get()).data().count
    workspaces.push({
      id: ref.id,
      ownerIds: members.docs.map((doc) => doc.id),
      collections: counts,
    })
  }
  console.log(
    JSON.stringify(
      {
        mode: process.argv.includes('--apply') ? 'APPLY' : 'DRY_RUN',
        projectId,
        path: root.path,
        workspaces,
      },
      null,
      2
    )
  )
  if (process.argv.includes('--apply')) {
    if (argument('--project-id') !== projectId)
      throw new Error('Use --project-id matching the dry-run project ID')
    for (const ref of refs) await db.recursiveDelete(ref)
    const remaining = await root.listDocuments()
    if (remaining.length) throw new Error('Legacy workspace deletion incomplete')
    console.log(
      JSON.stringify({ deletedWorkspaces: refs.length, verifiedRemaining: remaining.length })
    )
  }
  await db.terminate()
  await app.delete()
}
main().catch((error) => {
  console.error('Farm legacy reset failed:', error.code || error.name)
  process.exitCode = 1
})
