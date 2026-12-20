#!/usr/bin/env node
const { cert, getApps, initializeApp } = require('firebase-admin/app')
const { getFirestore, FieldValue } = require('firebase-admin/firestore')

function argument(name) {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}

async function main() {
  const ownerId = argument('--owner-id')
  const workspaceId = argument('--workspace-id') || process.env.FARM_WORKSPACE_ID
  const expectedProjectId = argument('--project-id')
  const apply = process.argv.includes('--apply')
  const projectId = process.env.FIREBASE_PROJECT_ID
  if (!ownerId || !/^[A-Za-z0-9_-]{1,128}$/.test(ownerId)) throw new Error('Cần --owner-id USER_ID hợp lệ.')
  if (!workspaceId || !/^[A-Za-z0-9_-]{1,120}$/.test(workspaceId)) throw new Error('Cần FARM_WORKSPACE_ID hoặc --workspace-id hợp lệ.')
  if (!projectId || !expectedProjectId || expectedProjectId !== projectId) throw new Error('Hãy chỉ rõ --project-id đúng bằng FIREBASE_PROJECT_ID để xác nhận project đích.')
  if (process.env.FIRESTORE_EMULATOR_HOST && !/^(demo-|farm-test-)/.test(projectId)) throw new Error('Project Emulator phải dùng tiền tố demo- hoặc farm-test-.')
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')
  if (!clientEmail || !privateKey) throw new Error('Thiếu FIREBASE_CLIENT_EMAIL hoặc FIREBASE_PRIVATE_KEY.')

  const app = getApps()[0] ?? initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) })
  const db = getFirestore(app)
  const workspaceRef = db.collection('shopbebangcom').doc('farm').collection('workspaces').doc(workspaceId)
  const membersRef = workspaceRef.collection('members')
  const memberRef = membersRef.doc(ownerId)
  const userRef = db.collection('shopbebangcom').doc('users').collection('users').doc(ownerId)
  const [workspace, member, user, owners] = await Promise.all([
    workspaceRef.get(), memberRef.get(), userRef.get(), membersRef.where('role', '==', 'OWNER').where('active', '==', true).limit(2).get(),
  ])
  const userData = user.data() ?? {}
  if (!user.exists || userData.status !== 'active') throw new Error('Không tìm thấy tài khoản đang hoạt động theo USER_ID này.')
  const sameOwnerAlreadySet = workspace.exists && workspace.data()?.active === true && member.exists && member.data()?.active === true && member.data()?.role === 'OWNER'
  if (sameOwnerAlreadySet) {
    console.log(`Hộ ${workspaceId} trên project ${projectId} đã được khởi tạo với chủ ${ownerId}; không có thay đổi.`)
    return
  }
  if (workspace.exists || !owners.empty) throw new Error('Hộ hoặc chủ vườn đã tồn tại. Script không ghi đè hay đổi quyền; hãy kiểm tra workspace thủ công.')

  console.log(`${apply ? 'APPLY' : 'DRY RUN'} · project=${projectId} · workspace=${workspaceId} · owner=${ownerId}`)
  console.log(`Tài khoản hoạt động: ${String(userData.name ?? userData.displayName ?? userData.username ?? ownerId)}`)
  if (!apply) {
    console.log('Chưa ghi dữ liệu. Xem lại đúng project và workspace, sau đó chạy lại cùng tham số với --apply để khởi tạo.')
    return
  }
  await db.runTransaction(async tx => {
    const [currentWorkspace, currentOwner, currentUser, currentOwners] = await Promise.all([
      tx.get(workspaceRef), tx.get(memberRef), tx.get(userRef), tx.get(membersRef.where('role', '==', 'OWNER').where('active', '==', true).limit(2)),
    ])
    if (currentWorkspace.exists && currentWorkspace.data()?.active === true && currentOwner.exists && currentOwner.data()?.active === true && currentOwner.data()?.role === 'OWNER') return
    if (currentWorkspace.exists || !currentOwners.empty) throw new Error('Workspace hoặc chủ vườn đã được tạo trong lúc kiểm tra; không ghi đè.')
    if (!currentUser.exists || currentUser.data()?.status !== 'active') throw new Error('Tài khoản chủ vườn không còn hoạt động.')
    const now = FieldValue.serverTimestamp()
    tx.create(workspaceRef, { name: 'Nhà vườn', timeZone: 'Asia/Ho_Chi_Minh', currency: 'VND', active: true, inventoryKnownValueVnd: 0, inventoryUnknownLots: 0, createdAt: now, updatedAt: now, createdBy: ownerId, updatedBy: ownerId })
    tx.create(memberRef, { userId: ownerId, displayName: String(currentUser.data()?.name ?? currentUser.data()?.displayName ?? currentUser.data()?.username ?? ownerId), username: currentUser.data()?.username ?? null, role: 'OWNER', active: true, createdAt: now, updatedAt: now, createdBy: ownerId, updatedBy: ownerId, version: 1 })
  })
  console.log('Đã tạo workspace và thành viên OWNER theo tham số đã xác nhận.')
}

main().catch(error => {
  console.error(`Không thể khởi tạo farm: ${error instanceof Error ? error.message : 'lỗi không xác định'}`)
  process.exitCode = 1
})
