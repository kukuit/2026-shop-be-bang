import 'server-only'
import { randomUUID } from 'node:crypto'
import { getAdminDb } from '@/lib/firebaseAdmin'
import { farmSchema, materialSchema, careSchema, statusSchema, deleteSchema } from '../schemas'
import {
  filterMaterials,
  isOverdue,
  materialSummary,
  sortCare,
  todayVietnam,
  validDate,
} from '../domain'
import type { Farm, FarmMaterial, FarmCare, FarmImage } from '../types'
import {
  FarmError,
  canAccess,
  checkVersion,
  farmRoot,
  farms,
  requireCreator,
  requireFarm,
  requireWriteAccess,
  safeId,
  type Actor,
} from './context'
import { cleanupImages, resolveImages } from './images'

export async function reserveDraft(user: Actor) {
  await requireCreator(user)
  const id = randomUUID()
  await farmRoot()
    .collection('drafts')
    .doc(id)
    .create({ ownerId: user.id, createdAt: new Date().toISOString() })
  return { id }
}

export async function listFarms(user: Actor) {
  if (user.role !== 'viewer') await requireCreator(user)
  const snapshot = await (
    user.role === 'admin' || user.role === 'viewer'
      ? farms()
      : farms().where('ownerId', '==', user.id)
  ).get()
  const items = await Promise.all(
    snapshot.docs.map(async (doc) => {
      // Select only fields needed for cards; do not read full-resolution image data.
      const [materials, care] = await Promise.all([
        doc.ref.collection('materials').select('amount').get(),
        doc.ref.collection('care').select('status').get(),
      ])
      return {
        ...(doc.data() as Farm),
        totalAmount: materials.docs.reduce((sum, record) => sum + Number(record.data().amount), 0),
        pendingCare: care.docs.filter((record) => record.data().status !== 'COMPLETED').length,
      }
    })
  )
  return {
    items: items.sort(
      (a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name, 'vi')
    ),
  }
}

export async function bootstrapFarms(user: Actor) {
  await requireCreator(user)
  const defaults = [
    ['vuon-7-hung', 'Vườn 7 Hùng'],
    ['vuon-xuan-hiep', 'Vườn Xuân Hiệp'],
  ]
  await getAdminDb().runTransaction(async (tx) => {
    const root = farmRoot()
    if ((await tx.get(root)).data()?.defaultFarmsInitialized === true) return
    const mappings = await tx.getAll(
      ...defaults.map(([slug]) => root.collection('slugs').doc(slug))
    )
    defaults.forEach(([slug, name], index) => {
      const slugRef = farmRoot().collection('slugs').doc(slug)
      if (mappings[index].exists) return
      const id = randomUUID()
      const now = new Date().toISOString()
      tx.create(farms().doc(id), {
        id,
        name,
        slug,
        description: '',
        ownerId: user.id,
        isActive: true,
        image: null,
        createdAt: now,
        updatedAt: now,
        version: 1,
      })
      tx.create(slugRef, { farmId: id })
    })
    // Initialization happens once. Renaming a default garden must not recreate it.
    tx.set(root, { defaultFarmsInitialized: true }, { merge: true })
  })
  return { initialized: true }
}

export async function saveFarm(user: Actor, input: unknown, updateId?: string) {
  requireWriteAccess(user)
  const data = farmSchema.parse(input)
  if (updateId && data.id !== updateId)
    throw new FarmError('ID_MISMATCH', 400, 'Mã vườn không khớp.')
  if (!updateId) await requireCreator(user)
  const result = await getAdminDb().runTransaction(async (tx) => {
    const ref = farms().doc(data.id)
    const snapshot = await tx.get(ref)
    const current = snapshot.data() as Farm | undefined
    if (updateId) {
      if (!current || !canAccess(user, current))
        throw new FarmError('FARM_NOT_FOUND', 404, 'Không tìm thấy vườn.')
      checkVersion(current, data.version)
    } else if (current) {
      if (canAccess(user, current) && current.name === data.name && current.slug === data.slug)
        return { item: current, cleanup: [] as string[] }
      throw new FarmError('ID_CONFLICT', 409, 'Mã vườn đã được sử dụng.')
    }
    const slugRef = farmRoot().collection('slugs').doc(data.slug)
    const slug = await tx.get(slugRef)
    if (slug.exists && slug.data()?.farmId !== data.id)
      throw new FarmError('SLUG_CONFLICT', 409, 'Đường dẫn này đã có vườn sử dụng.')
    if (!current) {
      const draft = await tx.get(farmRoot().collection('drafts').doc(data.id))
      if (data.imageIds.length && (!draft.exists || draft.data()?.ownerId !== user.id))
        throw new FarmError('INVALID_DRAFT', 400, 'Phiên tạo vườn không hợp lệ.')
    }
    const imageSet = await resolveImages(
      tx,
      user,
      data.id,
      'cover',
      data.id,
      data.imageIds,
      current?.image ? [current.image] : []
    )
    const now = new Date().toISOString()
    const item: Farm = {
      id: data.id,
      name: data.name,
      slug: data.slug,
      description: data.description,
      isActive: data.isActive,
      ownerId: current?.ownerId ?? user.id,
      image: imageSet.images[0] ?? null,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
      version: (current?.version ?? 0) + 1,
    }
    if (current && current.slug !== data.slug)
      tx.delete(farmRoot().collection('slugs').doc(current.slug))
    tx.set(slugRef, { farmId: data.id })
    tx.set(ref, item)
    tx.delete(farmRoot().collection('drafts').doc(data.id))
    return { item, cleanup: imageSet.apply() }
  })
  return { item: result.item, cleanupPending: await cleanupImages(result.cleanup) }
}

export async function getFarm(user: Actor, id: string) {
  return { item: await requireFarm(user, id) }
}

export async function listRecords(
  user: Actor,
  farmId: string,
  kind: 'materials' | 'care',
  search: URLSearchParams
) {
  await requireFarm(user, farmId)
  const from = search.get('from') || ''
  const to = search.get('to') || ''
  const status = search.get('status') || ''
  if ((from && !validDate(from)) || (to && !validDate(to)) || (from && to && from > to))
    throw new FarmError('INVALID_FILTER', 400, 'Khoảng ngày lọc không hợp lệ.')
  const allowed =
    kind === 'materials'
      ? ['UNKNOWN', 'UNPAID', 'PARTIAL', 'PAID']
      : ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE']
  if (status && !allowed.includes(status))
    throw new FarmError('INVALID_FILTER', 400, 'Trạng thái lọc không hợp lệ.')
  const docs = await farms().doc(farmId).collection(kind).get()
  if (kind === 'materials') {
    const records = docs.docs.map((doc) => doc.data() as FarmMaterial)
    const items = filterMaterials(records, { status, from, to })
    return {
      items,
      summary: materialSummary(items),
      suppliers: Array.from(new Set(records.map((record) => record.supplier).filter(Boolean))).sort(
        (a, b) => a.localeCompare(b, 'vi')
      ),
      scope: 'filtered',
    }
  }
  const today = todayVietnam()
  const items = sortCare(
    docs.docs
      .map((doc) => ({ ...doc.data(), cost: doc.data().cost ?? 0 }) as FarmCare)
      .filter(
        (record) =>
          !status || (status === 'OVERDUE' ? isOverdue(record, today) : record.status === status)
      )
  )
  return {
    items,
    today,
    summary: {
      planned: items.filter((item) => item.status === 'PLANNED').length,
      inProgress: items.filter((item) => item.status === 'IN_PROGRESS').length,
      completed: items.filter((item) => item.status === 'COMPLETED').length,
      overdue: items.filter((item) => isOverdue(item, today)).length,
      totalCost: items.reduce((total, item) => total + item.cost, 0),
    },
    scope: 'filtered',
  }
}

function checkReopen(current: FarmCare | undefined, status: string, confirmed?: boolean) {
  if (current?.status === 'COMPLETED' && status !== 'COMPLETED' && !confirmed)
    throw new FarmError(
      'REOPEN_CONFIRMATION_REQUIRED',
      409,
      'Xác nhận mở lại công việc và xóa ngày hoàn thành.'
    )
}

export async function saveRecord(
  user: Actor,
  farmId: string,
  kind: 'materials' | 'care',
  input: unknown,
  updateId?: string
) {
  requireWriteAccess(user)
  await requireFarm(user, farmId)
  const parsed = kind === 'materials' ? materialSchema.parse(input) : careSchema.parse(input)
  if (updateId && parsed.id !== updateId)
    throw new FarmError('ID_MISMATCH', 400, 'Mã bản ghi không khớp.')
  const result = await getAdminDb().runTransaction(async (tx) => {
    const farmSnapshot = await tx.get(farms().doc(farmId))
    if (!farmSnapshot.exists || !canAccess(user, farmSnapshot.data() as Farm))
      throw new FarmError('FARM_NOT_FOUND', 404, 'Không tìm thấy vườn.')
    const ref = farms().doc(farmId).collection(kind).doc(parsed.id)
    const snapshot = await tx.get(ref)
    const current = snapshot.data() as FarmMaterial | FarmCare | undefined
    if (updateId) {
      if (!current)
        throw new FarmError('RECORD_NOT_FOUND', 404, 'Không tìm thấy bản ghi trong vườn này.')
      checkVersion(current, parsed.version)
    } else if (current) {
      // The same stable creation ID cannot create a second record or overwrite an edit.
      return { item: current, cleanup: [] as string[] }
    }
    if (kind === 'care' && 'status' in parsed)
      checkReopen(current as FarmCare | undefined, parsed.status, parsed.confirmReopen)
    const imageSet = await resolveImages(
      tx,
      user,
      farmId,
      kind,
      parsed.id,
      parsed.imageIds,
      current?.images ?? []
    )
    const { imageIds, version, ...values } = parsed
    void imageIds
    void version
    const cleanValues = Object.fromEntries(
      Object.entries(values).filter(([key]) => key !== 'confirmReopen')
    )
    if (kind === 'care' && current && !Object.prototype.hasOwnProperty.call(input, 'cost')) {
      cleanValues.cost = (current as FarmCare).cost ?? 0
    }
    const now = new Date().toISOString()
    const item = {
      ...cleanValues,
      farmId,
      images: imageSet.images,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
      version: (current?.version ?? 0) + 1,
    }
    tx.set(ref, item)
    return { item, cleanup: imageSet.apply() }
  })
  return { item: result.item, cleanupPending: await cleanupImages(result.cleanup) }
}

export async function deleteRecord(
  user: Actor,
  farmId: string,
  kind: 'materials' | 'care',
  id: string,
  input: unknown
) {
  requireWriteAccess(user)
  await requireFarm(user, farmId)
  const data = deleteSchema.parse(input)
  const cleanup = await getAdminDb().runTransaction(async (tx) => {
    const farm = await tx.get(farms().doc(farmId))
    if (!farm.exists || !canAccess(user, farm.data() as Farm))
      throw new FarmError('FARM_NOT_FOUND', 404, 'Không tìm thấy vườn.')
    const ref = farms().doc(farmId).collection(kind).doc(safeId(id))
    const snapshot = await tx.get(ref)
    if (!snapshot.exists) return [] as string[]
    const current = snapshot.data() as { images: FarmImage[]; version: number }
    checkVersion(current, data.version)
    const imageSet = await resolveImages(tx, user, farmId, kind, id, [], current.images)
    tx.delete(ref)
    return imageSet.apply()
  })
  return { deleted: true, cleanupPending: await cleanupImages(cleanup) }
}

export async function changeCareStatus(user: Actor, farmId: string, id: string, input: unknown) {
  requireWriteAccess(user)
  await requireFarm(user, farmId)
  const data = statusSchema.parse(input)
  const item = await getAdminDb().runTransaction(async (tx) => {
    const farm = await tx.get(farms().doc(farmId))
    if (!farm.exists || !canAccess(user, farm.data() as Farm))
      throw new FarmError('FARM_NOT_FOUND', 404, 'Không tìm thấy vườn.')
    const ref = farms().doc(farmId).collection('care').doc(safeId(id))
    const snapshot = await tx.get(ref)
    if (!snapshot.exists)
      throw new FarmError('RECORD_NOT_FOUND', 404, 'Không tìm thấy công việc trong vườn này.')
    const current = snapshot.data() as FarmCare
    checkVersion(current, data.version)
    checkReopen(current, data.status, data.confirmReopen)
    const next: FarmCare = {
      ...current,
      cost: current.cost ?? 0,
      status: data.status,
      completedDate:
        data.status === 'COMPLETED'
          ? (data.completedDate ?? current.completedDate ?? todayVietnam())
          : null,
      updatedAt: new Date().toISOString(),
      version: current.version + 1,
    }
    tx.set(ref, next)
    return next
  })
  return { item }
}
