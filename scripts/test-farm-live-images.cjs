// Optional live-provider integration: one temporary receipt image, no material/care writes.
// Always deletes only images bound to this run's unique recordId.
require('@next/env').loadEnvConfig(process.cwd(), false, { info() {}, error() {} })
const assert = require('node:assert/strict')
const { deflateSync } = require('node:zlib')
const { randomUUID } = require('node:crypto')
const { cert, initializeApp } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const arg = (name) => {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}
// Generated solid-color PNG only: contains no screenshot, text, user files or farm data.
function syntheticPng() {
  const width = 2400,
    height = 1200
  const raw = Buffer.alloc((width * 4 + 1) * height, 128)
  for (let y = 0; y < height; y++) raw[y * (width * 4 + 1)] = 0
  const crc = (bytes) => {
    let value = 0xffffffff
    for (const byte of bytes) {
      value ^= byte
      for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0)
    }
    return (value ^ 0xffffffff) >>> 0
  }
  const chunk = (kind, data) => {
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    const payload = Buffer.concat([Buffer.from(kind), data])
    const checksum = Buffer.alloc(4)
    checksum.writeUInt32BE(crc(payload))
    return Buffer.concat([length, payload, checksum])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
async function main() {
  const projectId = process.env.FIREBASE_PROJECT_ID
  assert.equal(arg('--project-id'), projectId, 'Confirm the project ID')
  assert.ok(process.argv.includes('--run'), 'Explicit --run required for the live image check')
  const ownerId = arg('--owner-id')
  assert.match(ownerId || '', /^[A-Za-z0-9_-]{1,128}$/)
  const app = initializeApp({
    credential: cert({
      projectId,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    }),
  })
  const db = getFirestore(app)
  const root = db.collection('shopbebangcom').doc('farm')
  const gardens = await root.collection('farms').where('ownerId', '==', ownerId).limit(1).get()
  assert.equal(gardens.size, 1, 'The test needs an existing farm owned by this account')
  const farmId = gardens.docs[0].id
  const user = { id: ownerId, role: 'user', status: 'active' }
  const load = require('./lib/load-project-ts.cjs')({
    '@/lib/firebaseAdmin': { getAdminDb: () => db },
    '@/lib/auth/current-user': { requireAuth: async () => ({ ok: true, user }) },
  })
  const images = load('src/modules/farm/server/images.ts')
  const { getCloudinary } = load('src/lib/cloudinary.ts')
  const recordId = `live-image-check-${randomUUID()}`
  let uploaded
  try {
    const form = new FormData()
    form.set('file', new Blob([syntheticPng()], { type: 'image/png' }), 'synthetic-solid-color.png')
    form.set('kind', 'materials')
    form.set('recordId', recordId)
    const result = await images.uploadImage(
      user,
      farmId,
      new Request('http://localhost/api/farm/' + farmId + '/images', { method: 'POST', body: form })
    )
    uploaded = result.image
    assert.ok(uploaded.width <= 1920 && uploaded.height <= 1920)
    const full = await images.imageResponse(user, farmId, uploaded.id, false)
    assert.equal(full.status, 200)
    assert.match(full.headers.get('content-type'), /^image\//)
    assert.ok((await full.arrayBuffer()).byteLength > 0)
    const thumb = await images.imageResponse(user, farmId, uploaded.id, true)
    assert.equal(thumb.status, 200)
    assert.ok((await thumb.arrayBuffer()).byteLength > 0)
    const unsigned = await fetch(
      getCloudinary().url(uploaded.publicId, { type: 'authenticated', secure: true }),
      { signal: AbortSignal.timeout(15000) }
    )
    assert.ok([401, 403, 404].includes(unsigned.status), 'Unsigned delivery must be denied')
    console.log(
      JSON.stringify({
        liveCloudinary: 'passed',
        authenticatedProxy: 'passed',
        thumbnailProxy: 'passed',
        unsignedDeliveryStatus: unsigned.status,
        width: uploaded.width,
        height: uploaded.height,
        bytes: uploaded.bytes,
      })
    )
  } finally {
    const refs = await root.collection('images').where('recordId', '==', recordId).get()
    for (const doc of refs.docs) await images.deletePendingImage(user, farmId, doc.id)
    const remaining = await root.collection('images').where('recordId', '==', recordId).get()
    assert.equal(remaining.size, 0, 'The temporary test image must be cleaned up')
    console.log('Temporary live-test images cleaned; no material/care records created.')
    await db.terminate()
    await app.delete()
  }
}
main().catch((error) => {
  console.error(
    'Live Farm image verification failed:',
    error.code || error.name,
    error.message?.startsWith('The ') ? error.message : 'Check configuration/provider availability.'
  )
  process.exitCode = 1
})
