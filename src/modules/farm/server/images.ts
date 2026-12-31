import 'server-only'
import { randomUUID } from 'node:crypto'
import type { Transaction } from 'firebase-admin/firestore'
import type { UploadApiResponse } from 'cloudinary'
import { getCloudinary, getCloudinaryFolderMode } from '@/lib/cloudinary'
import { detectProductImageFormat, matchesProductImageMime } from '@/lib/products/image-validation'
import {
  FarmError,
  imageRegistry,
  requireFarm,
  requireWriteAccess,
  safeId,
  type Actor,
} from './context'
import type { FarmImage, RecordKind } from '../types'

type ImageEntry = FarmImage & {
  farmId: string
  recordId: string
  kind: RecordKind
  uploadedBy: string
  state: 'uploading' | 'pending' | 'attached' | 'deleting'
  cleanupAfter: string
}
export async function resolveImages(
  tx: Transaction,
  user: Actor,
  farmId: string,
  kind: RecordKind,
  recordId: string,
  ids: string[],
  previous: FarmImage[]
) {
  requireWriteAccess(user)
  const allIds = Array.from(new Set([...ids, ...previous.map((image) => image.id)]))
  const entries = allIds.length
    ? await tx.getAll(...allIds.map((id) => imageRegistry().doc(safeId(id))))
    : []
  const byId = new Map(
    entries.map((snapshot) => [snapshot.id, snapshot.data() as ImageEntry | undefined])
  )
  const result = ids.map((id) => {
    const image = byId.get(id)
    if (
      !image ||
      image.farmId !== farmId ||
      image.kind !== kind ||
      image.recordId !== recordId ||
      !['attached', 'pending'].includes(image.state) ||
      (image.state === 'pending' && image.uploadedBy !== user.id)
    )
      throw new FarmError('INVALID_IMAGE', 400, 'Ảnh chưa tải xong hoặc không thuộc bản ghi này.')
    return {
      id: image.id,
      url: image.url,
      publicId: image.publicId,
      width: image.width,
      height: image.height,
      bytes: image.bytes,
      createdAt: image.createdAt,
    } as FarmImage
  })
  // All registry reads happen before any transaction writes.
  return {
    images: result,
    apply() {
      for (const id of ids) tx.set(imageRegistry().doc(id), { state: 'attached' }, { merge: true })
      const removed = previous.filter((image) => !ids.includes(image.id)).map((image) => image.id)
      for (const id of removed)
        tx.set(
          imageRegistry().doc(id),
          { state: 'deleting', cleanupAfter: new Date().toISOString() },
          { merge: true }
        )
      return removed
    },
  }
}

export async function cleanupImages(ids: string[]) {
  const results = await Promise.allSettled(
    ids.map(async (id) => {
      const ref = imageRegistry().doc(safeId(id))
      const snapshot = await ref.get()
      const image = snapshot.data() as ImageEntry | undefined
      if (!image || image.state !== 'deleting') return
      const deleteOptions = {
        type: 'authenticated' as const,
        resource_type: 'image' as const,
        invalidate: true,
        timeout: 15000,
      }
      const result = await getCloudinary().uploader.destroy(image.publicId, deleteOptions)
      if (!['ok', 'not found'].includes(result.result)) throw new Error('Image cleanup rejected')
      await ref.delete()
    })
  )
  results.forEach((result, index) => {
    if (result.status === 'rejected')
      console.error('[Farm] Image cleanup queued for retry', { imageId: ids[index] })
  })
  return results.some((result) => result.status === 'rejected')
}

async function boundedForm(request: Request) {
  const contentType = request.headers.get('content-type') ?? ''
  if (!/^multipart\/form-data;\s*boundary=/i.test(contentType) || !request.body)
    throw new FarmError('INVALID_UPLOAD', 400, 'Yêu cầu upload không hợp lệ.')
  const reader = request.body.getReader()
  const chunks: ArrayBuffer[] = []
  let size = 0
  while (true) {
    const chunk = await reader.read()
    if (chunk.done) break
    size += chunk.value.byteLength
    if (size > 11 * 1024 * 1024) {
      await reader.cancel()
      throw new FarmError('UPLOAD_TOO_LARGE', 413, 'Ảnh tối đa 10 MB.')
    }
    chunks.push(Uint8Array.from(chunk.value).buffer)
  }
  return new Response(new Blob(chunks), { headers: { 'content-type': contentType } }).formData()
}

export async function uploadImage(user: Actor, farmId: string, request: Request) {
  requireWriteAccess(user)
  await requireFarm(user, farmId, true)
  const form = await boundedForm(request)
  const file = form.get('file')
  const kind = form.get('kind')
  const recordId = String(form.get('recordId') ?? '')
  safeId(recordId)
  if (
    !['cover', 'materials', 'care'].includes(String(kind)) ||
    (kind === 'cover' && recordId !== farmId) ||
    !file ||
    typeof file === 'string'
  )
    throw new FarmError('INVALID_UPLOAD', 400, 'Thông tin ảnh không hợp lệ.')
  if (file.size < 1 || file.size > 10 * 1024 * 1024)
    throw new FarmError('UPLOAD_TOO_LARGE', 413, 'Ảnh tối đa 10 MB.')
  const buffer = Buffer.from(await file.arrayBuffer())
  const format = detectProductImageFormat(buffer)
  if (!format || !matchesProductImageMime(file.type, format))
    throw new FarmError(
      'INVALID_IMAGE_TYPE',
      415,
      'Chỉ nhận ảnh JPEG, PNG hoặc WebP đúng định dạng.'
    )
  const cloud = getCloudinary()
  const folderMode = await getCloudinaryFolderMode()
  const id = randomUUID()
  const folder = `shopbebang/farm/${farmId}/${kind}${kind === 'cover' ? '' : `/${recordId}`}`
  const publicId = `${folder}/${id}`
  const ref = imageRegistry().doc(id)
  // Persist the registry BEFORE contacting Cloudinary: a crash still leaves a cleanup record.
  const now = new Date().toISOString()
  await ref.create({
    id,
    farmId,
    recordId,
    kind,
    publicId,
    uploadedBy: user.id,
    state: 'uploading',
    createdAt: now,
    cleanupAfter: new Date(Date.now() + 86400000).toISOString(),
  })
  try {
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloud.uploader.upload_stream(
        {
          public_id: publicId,
          ...(folderMode === 'dynamic' ? { asset_folder: folder } : {}),
          type: 'authenticated',
          resource_type: 'image',
          overwrite: false,
          timeout: 60000,
          transformation: [{ width: 1920, height: 1920, crop: 'limit' }],
          eager: [{ width: 160, height: 160, crop: 'limit', format: 'webp', quality: 80 }],
        },
        (error, response) =>
          error || !response ? reject(error ?? new Error('Empty upload')) : resolve(response)
      )
      stream.on('error', reject)
      stream.end(buffer)
    })
    const image: FarmImage = {
      id,
      url: `/api/farm/${farmId}/images/${id}`,
      publicId: result.public_id,
      width: result.width,
      height: result.height,
      bytes: result.bytes,
      createdAt: now,
    }
    await ref.set({ ...image, state: 'pending' }, { merge: true })
    return { image }
  } catch {
    await ref.set({ state: 'deleting', cleanupAfter: now }, { merge: true })
    console.error('[Farm] Upload failed; image queued for cleanup', { imageId: id })
    throw new FarmError('UPLOAD_FAILED', 502, 'Chưa tải được ảnh lên Cloudinary. Vui lòng thử lại.')
  }
}

export async function deletePendingImage(user: Actor, farmId: string, id: string) {
  requireWriteAccess(user)
  await requireFarm(user, farmId, true)
  await imageRegistry().firestore.runTransaction(async (tx) => {
    const ref = imageRegistry().doc(safeId(id))
    const snapshot = await tx.get(ref)
    if (!snapshot.exists) return
    const image = snapshot.data() as ImageEntry
    if (image.farmId !== farmId || image.uploadedBy !== user.id)
      throw new FarmError('IMAGE_NOT_FOUND', 404, 'Không tìm thấy ảnh.')
    if (!['pending', 'deleting'].includes(image.state))
      throw new FarmError(
        'IMAGE_ATTACHED',
        409,
        'Ảnh đang được sử dụng. Hãy lưu bản ghi sau khi bỏ chọn ảnh.'
      )
    tx.set(ref, { state: 'deleting', cleanupAfter: new Date().toISOString() }, { merge: true })
  })
  return { deleted: true, cleanupPending: await cleanupImages([id]) }
}

export async function imageResponse(user: Actor, farmId: string, id: string, thumbnail: boolean) {
  await requireFarm(user, farmId, true)
  const image = (await imageRegistry().doc(safeId(id)).get()).data() as ImageEntry | undefined
  if (
    !image ||
    image.farmId !== farmId ||
    !['pending', 'attached'].includes(image.state) ||
    (image.state === 'pending' && image.uploadedBy !== user.id)
  )
    throw new FarmError('IMAGE_NOT_FOUND', 404, 'Không tìm thấy ảnh.')
  const signedUrl = getCloudinary().url(image.publicId, {
    secure: true,
    type: 'authenticated',
    sign_url: true,
    ...(thumbnail
      ? {
          transformation: [{ width: 160, height: 160, crop: 'limit', format: 'webp', quality: 80 }],
        }
      : {}),
  })
  const response = await fetch(signedUrl, { cache: 'no-store', signal: AbortSignal.timeout(15000) })
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/'))
    throw new FarmError('IMAGE_UNAVAILABLE', 502, 'Chưa tải được ảnh. Hãy thử lại.')
  return new Response(response.body, {
    headers: {
      'Content-Type': response.headers.get('content-type')!,
      'Cache-Control': 'private, no-store',
      Vary: 'Cookie',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}
