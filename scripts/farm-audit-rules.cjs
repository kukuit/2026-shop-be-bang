require('@next/env').loadEnvConfig(process.cwd(), false, { info() {}, error() {} })
const { cert } = require('firebase-admin/app')
async function main() {
  const projectId = process.env.FIREBASE_PROJECT_ID
  const credential = cert({
    projectId,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  })
  const token = await credential.getAccessToken()
  const headers = { Authorization: `Bearer ${token.access_token}` }
  const base = 'https://firebaserules.googleapis.com/v1/'
  const release = await fetch(`${base}projects/${projectId}/releases/cloud.firestore`, {
    headers,
    signal: AbortSignal.timeout(20000),
  })
  if (!release.ok) {
    console.log(JSON.stringify({ projectId, auditStatus: release.status, rulesReadable: false }))
    return
  }
  const data = await release.json()
  const rules = await fetch(`${base}${data.rulesetName}`, {
    headers,
    signal: AbortSignal.timeout(20000),
  })
  if (!rules.ok) {
    console.log(JSON.stringify({ projectId, auditStatus: rules.status, rulesReadable: false }))
    return
  }
  const ruleData = await rules.json()
  console.log(
    JSON.stringify({ projectId, rulesetName: data.rulesetName, source: ruleData.source }, null, 2)
  )
}
main().catch((error) => {
  console.error('Farm rules audit failed:', error.name)
  process.exitCode = 1
})
