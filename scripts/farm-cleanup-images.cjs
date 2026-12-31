// Durable cleanup queue for cancelled uploads and removed images. Dry-run by default.
require('@next/env').loadEnvConfig(process.cwd(), false, { info() {}, error() {} })
const { cert, initializeApp } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const { v2: cloudinary } = require('cloudinary')
async function main() {
  const projectId = process.env.FIREBASE_PROJECT_ID
  const apply = process.argv.includes('--apply')
  const index = process.argv.indexOf('--project-id')
  if (apply && (index < 0 || process.argv[index + 1] !== projectId))
    throw new Error('Confirm --project-id before --apply')
  const app = initializeApp({
    credential: cert({
      projectId,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    }),
  })
  const db = getFirestore(app)
  const root = db.collection('shopbebangcom').doc('farm')
  const registry = root.collection('images')
  const docs = await registry.where('cleanupAfter', '<=', new Date().toISOString()).get()
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  })
  let cleaned = 0
  for (const doc of docs.docs) {
    const candidate = doc.data()
    if (candidate.state === 'attached') continue
    if (
      !/^shopbebang\/farm\/[A-Za-z0-9_-]+\/(cover|materials\/[A-Za-z0-9_-]+|care\/[A-Za-z0-9_-]+)\/[a-f0-9-]+$/.test(
        candidate.publicId || ''
      )
    )
      throw new Error('Unexpected image path; refusing deletion')
    console.log(`${apply ? 'CLEANUP' : 'DRY_RUN'} ${doc.id} (${candidate.state})`)
    if (!apply) continue
    const claimed = await db.runTransaction(async (tx) => {
      const latest = await tx.get(doc.ref)
      const image = latest.data()
      if (!image || image.state === 'attached') return false
      const farmRef = root.collection('farms').doc(image.farmId)
      const record = await tx.get(
        image.kind === 'cover' ? farmRef : farmRef.collection(image.kind).doc(image.recordId)
      )
      const data = record.data()
      if (
        (image.kind === 'cover' && data?.image?.id === doc.id) ||
        data?.images?.some((item) => item.id === doc.id)
      )
        return false
      tx.set(doc.ref, { state: 'deleting' }, { merge: true })
      return true
    })
    if (!claimed) continue
    try {
      const result = await cloudinary.uploader.destroy(candidate.publicId, {
        type: 'authenticated',
        invalidate: true,
        timeout: 15000,
      })
      if (!['ok', 'not found'].includes(result.result)) throw new Error('Cleanup failed')
      await doc.ref.delete()
      cleaned++
    } catch {
      console.error('Image cleanup failed, retained for retry:', doc.id)
      process.exitCode = 1
    }
  }
  console.log(`Cleaned ${cleaned} images; attached images were excluded.`)
  await db.terminate()
  await app.delete()
}
main().catch((error) => {
  console.error(error.code || error.name, 'Farm image cleanup could not finish')
  process.exitCode = 1
})
