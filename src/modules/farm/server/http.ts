import { NextResponse } from 'next/server'
import { z, ZodError } from 'zod'
import { rejectCrossSiteMutation } from '@/lib/auth/request-security'
import { FarmError, actor, requireWriteAccess } from './context'
import { changeViewerCode, enterViewer, exitViewer, farmAccess, setViewerCookie } from './viewer'
import {
  bootstrapFarms,
  changeCareStatus,
  deleteRecord,
  getFarm,
  listFarms,
  listRecords,
  reserveDraft,
  saveFarm,
  saveRecord,
} from './service'
import { deletePendingImage, imageResponse, uploadImage } from './images'

const headers = {
  'Cache-Control': 'private, no-store',
  Vary: 'Cookie',
  'X-Robots-Tag': 'noindex, nofollow',
}
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers })
const viewCodeSchema = z
  .object({ code: z.string().regex(/^\d{4}$/, 'Nhập đúng mã gồm 4 chữ số.') })
  .strict()
async function body(request: Request) {
  if (!request.headers.get('content-type')?.includes('application/json'))
    throw new FarmError('INVALID_JSON', 400, 'Cần dữ liệu JSON.')
  if (!request.body) throw new FarmError('INVALID_JSON', 400, 'Thiếu dữ liệu JSON.')
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const chunk = await reader.read()
    if (chunk.done) break
    size += chunk.value.byteLength
    if (size > 100000) {
      await reader.cancel()
      throw new FarmError('PAYLOAD_TOO_LARGE', 413, 'Dữ liệu quá lớn.')
    }
    chunks.push(chunk.value)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  try {
    return JSON.parse(text)
  } catch {
    throw new FarmError('INVALID_JSON', 400, 'Dữ liệu JSON không hợp lệ.')
  }
}
export async function handleFarmRequest(request: Request, path: string[] = []) {
  if (request.method !== 'GET') {
    const rejected = rejectCrossSiteMutation(request)
    if (rejected) return rejected
  }
  try {
    if (path.length === 1 && path[0] === 'access') {
      if (request.method === 'GET') return json(await farmAccess())
      if (request.method === 'POST') {
        const { code } = viewCodeSchema.parse(await body(request))
        const result = await enterViewer(request, code)
        const response = json({ access: result.access })
        setViewerCookie(response, result.token)
        return response
      }
      if (request.method === 'DELETE') {
        const response = json({ exited: true })
        await exitViewer(response)
        return response
      }
      if (request.method === 'PATCH') {
        const user = await actor()
        requireWriteAccess(user)
        const { code } = viewCodeSchema.parse(await body(request))
        return json(await changeViewerCode(user, code))
      }
    }
    const user = await actor()
    if (request.method !== 'GET') requireWriteAccess(user)
    const [farmId, kind, id, action] = path
    const method = request.method
    if (path.length === 0) {
      if (method === 'GET') return json(await listFarms(user))
      if (method === 'POST') return json(await saveFarm(user, await body(request)), 201)
    }
    if (path.length === 1 && method === 'POST' && farmId === 'drafts')
      return json(await reserveDraft(user), 201)
    if (path.length === 1 && method === 'POST' && farmId === 'bootstrap')
      return json(await bootstrapFarms(user))
    if (path.length === 1) {
      if (method === 'GET') return json(await getFarm(user, farmId))
      if (method === 'PATCH') return json(await saveFarm(user, await body(request), farmId))
    }
    if (kind === 'images') {
      if (path.length === 2 && method === 'POST')
        return json(await uploadImage(user, farmId, request), 201)
      if (path.length === 3 && method === 'GET')
        return await imageResponse(
          user,
          farmId,
          id,
          new URL(request.url).searchParams.get('size') === 'thumb'
        )
      if (path.length === 3 && method === 'DELETE')
        return json(await deletePendingImage(user, farmId, id))
    }
    if (kind === 'materials' || kind === 'care') {
      if (path.length === 2 && method === 'GET')
        return json(await listRecords(user, farmId, kind, new URL(request.url).searchParams))
      if (path.length === 2 && method === 'POST')
        return json(await saveRecord(user, farmId, kind, await body(request)), 201)
      if (path.length === 3 && method === 'PATCH')
        return json(await saveRecord(user, farmId, kind, await body(request), id))
      if (path.length === 3 && method === 'DELETE')
        return json(await deleteRecord(user, farmId, kind, id, await body(request)))
      if (path.length === 4 && kind === 'care' && action === 'status' && method === 'PATCH')
        return json(await changeCareStatus(user, farmId, id, await body(request)))
    }
    return json({ code: 'NOT_FOUND', message: 'Không tìm thấy API.' }, 404)
  } catch (error) {
    if (error instanceof ZodError)
      return json(
        {
          code: 'VALIDATION_ERROR',
          message: error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.',
          details: error.flatten(),
        },
        400
      )
    if (error instanceof FarmError) {
      const response = json(
        { code: error.code, message: error.message, details: error.details },
        error.status
      )
      if (error.code === 'VIEW_RATE_LIMITED')
        response.headers.set(
          'Retry-After',
          String((error.details as { retryAfter: number }).retryAfter)
        )
      return response
    }
    console.error('[Farm] Request failed', {
      error: error instanceof Error ? error.name : 'UnknownError',
    })
    return json(
      {
        code: 'FARM_UNAVAILABLE',
        message: 'Không thể xử lý dữ liệu vườn. Kiểm tra cấu hình dịch vụ hoặc thử lại.',
      },
      503
    )
  }
}
