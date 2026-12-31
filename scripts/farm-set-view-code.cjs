// Configure the viewing code without storing the plaintext code in Git or console output.
require('@next/env').loadEnvConfig(process.cwd(), false, { info() {}, error() {} })
const { randomUUID } = require('node:crypto')
const bcrypt = require('bcryptjs')
const { initializeApp, cert } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
async function main() {
  const code = process.env.FARM_VIEW_CODE
  if (!/^\d{4}$/.test(code ?? '')) throw new Error('Set FARM_VIEW_CODE to exactly four digits')
  const index = process.argv.indexOf('--project-id')
  const projectId = process.env.FIREBASE_PROJECT_ID
  if (index < 0 || process.argv[index + 1] !== projectId) throw new Error('Confirm --project-id')
  if (!process.argv.includes('--apply')) {
    console.log(
      JSON.stringify({
        dryRun: true,
        projectId,
        action: 'Set viewing code and revoke old viewer sessions',
      })
    )
    return
  }
  const app = initializeApp({
    credential: cert({
      projectId,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    }),
  })
  const db = getFirestore(app)
  await db
    .collection('shopbebangcom')
    .doc('farm')
    .collection('settings')
    .doc('viewerAccess')
    .set({
      enabled: true,
      pinHash: await bcrypt.hash(code, 12),
      version: randomUUID(),
      updatedAt: new Date().toISOString(),
    })
  console.log(JSON.stringify({ configured: true, projectId, oldViewerSessionsRevoked: true }))
  await db.terminate()
}
main().catch((error) => {
  console.error('Viewing-code configuration failed:', error.name)
  process.exitCode = 1
})
