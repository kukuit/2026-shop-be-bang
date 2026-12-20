import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { rejectCrossSiteMutation } from '@/lib/auth/request-security'
import { FarmError } from '@/modules/farm/server/context'
import { createSimpleRecord, deleteGardenIfEmpty, getFarmOverview, getFarmRecord, isFarmResource, listFarmRecords, patchSimpleRecord, setGardenArchived, setSupplyArchived } from '@/modules/farm/server/records'
import { cancelCareLog, completeFarmTask, createCareLog, mutateTask } from '@/modules/farm/server/g1'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const revalidate = 0

type Context = { params: { path: string[] } }
const privateHeaders = { 'Cache-Control': 'private, no-store, max-age=0', Vary: 'Cookie' }

function reply(data: unknown, status = 200) { return NextResponse.json(data, { status, headers: privateHeaders }) }

function errorReply(error: unknown) {
  if (error instanceof FarmError) return reply({ code: error.code, message: error.message, details: error.details }, error.status)
  if (error instanceof ZodError) {
    const issue = error.issues[0]
    return reply({ code: 'VALIDATION_FAILED', message: issue?.message ?? 'Thông tin chưa hợp lệ.', field: issue?.path.join('.') }, 400)
  }
  console.error('[Farm API] Request failed', error)
  return reply({ code: 'FARM_INTERNAL_ERROR', message: 'Không thể xử lý nghiệp vụ vườn lúc này. Hãy thử lại.' }, 500)
}

async function handle(request: Request, { params }: Context) {
  const parts = params.path ?? []
  const [resourceName, id, action] = parts
  const url = new URL(request.url)
  try {
    if (!resourceName) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy API farm.')
    if (resourceName === 'overview' && request.method === 'GET') return reply(await getFarmOverview(url.searchParams))
    if (resourceName === 'reports' && request.method === 'GET') {
      const { getFarmReport } = await import('@/modules/farm/server/g3')
      return reply(await getFarmReport(url.searchParams))
    }
    if (resourceName === 'inventory' && request.method === 'GET' && id === 'summary') {
      const { getInventorySummary } = await import('@/modules/farm/server/g2')
      return reply(await getInventorySummary())
    }
    if (resourceName === 'inventory' && request.method === 'POST' && id === 'adjustments') {
      const body = await request.json().catch(() => { throw new FarmError('INVALID_BODY', 400, 'Nội dung gửi lên chưa đúng định dạng JSON.') })
      const { adjustInventory } = await import('@/modules/farm/server/g2')
      return reply({ item: await adjustInventory(body) }, 201)
    }
    if (!isFarmResource(resourceName)) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy nhóm dữ liệu trong hộ vườn.')
    if (request.method === 'GET') {
      if (!id) return reply(await listFarmRecords(resourceName, url.searchParams))
      if (action) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy đường dẫn API.')
      const record = await getFarmRecord(resourceName, id)
      if (!record) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy dữ liệu trong hộ vườn.')
      return reply({ item: record })
    }
    if (request.method === 'POST') {
      const body = await request.json().catch(() => { throw new FarmError('INVALID_BODY', 400, 'Nội dung gửi lên chưa đúng định dạng JSON.') })
      if (resourceName === 'careLogs' && !id) return reply({ item: await createCareLog(body) }, 201)
      if (resourceName === 'careLogs' && id && action === 'cancel') return reply({ item: await cancelCareLog(id, body) })
      if (resourceName === 'tasks' && id && action === 'complete') return reply({ item: await completeFarmTask(id, body) }, 200)
      if (resourceName === 'tasks' && id && (action === 'reschedule' || action === 'cancel')) return reply({ item: await mutateTask(id, action, body) })
      if (resourceName === 'gardens' && id && (action === 'archive' || action === 'restore')) return reply({ item: await setGardenArchived(id, action === 'archive') })
      if (resourceName === 'supplies' && id && (action === 'archive' || action === 'restore')) return reply({ item: await setSupplyArchived(id, action === 'archive') })
      if (resourceName === 'purchases' && !id) {
        const { createPurchase } = await import('@/modules/farm/server/g2')
        return reply({ item: await createPurchase(body) }, 201)
      }
      if (resourceName === 'purchases' && id && action === 'post') {
        const { postPurchase } = await import('@/modules/farm/server/g2')
        return reply({ item: await postPurchase(id, body) })
      }
      if (resourceName === 'purchases' && id && action === 'cancel') {
        const { cancelPurchase } = await import('@/modules/farm/server/g2')
        return reply({ item: await cancelPurchase(id, body) })
      }
      if (resourceName === 'seasons' && id && (action === 'close' || action === 'reopen')) {
        const { changeSeasonStatus } = await import('@/modules/farm/server/g3')
        return reply({ item: await changeSeasonStatus(id, action, body) })
      }
      if (resourceName === 'seasons' && !id) {
        const { createSeason } = await import('@/modules/farm/server/g3')
        return reply({ item: await createSeason(body) }, 201)
      }
      if ((resourceName === 'laborEntries' || resourceName === 'expenses') && !id) {
        const { createLaborOrExpense } = await import('@/modules/farm/server/g3')
        return reply({ item: await createLaborOrExpense(resourceName, body) }, 201)
      }
      if (resourceName === 'sales' && !id) {
        const { createSale } = await import('@/modules/farm/server/g3')
        return reply({ item: await createSale(body) }, 201)
      }
      if (resourceName === 'sales' && id && action === 'cancel') {
        const { cancelSale } = await import('@/modules/farm/server/g3')
        return reply({ item: await cancelSale(id, body) })
      }
      if (resourceName === 'harvests' && !id) {
        const { createHarvest } = await import('@/modules/farm/server/g3')
        return reply({ item: await createHarvest(body) }, 201)
      }
      if (resourceName === 'payments' && !id) {
        const { createPayment } = await import('@/modules/farm/server/g3')
        return reply({ item: await createPayment(body) }, 201)
      }
      if (resourceName === 'payments' && id && action === 'reverse') {
        const { reversePayment } = await import('@/modules/farm/server/g3')
        return reply({ item: await reversePayment(id, body) })
      }
      if (resourceName === 'members' && !id) {
        const { addFarmMember } = await import('@/modules/farm/server/g3')
        return reply({ item: await addFarmMember(body) }, 201)
      }
      if (resourceName === 'members' && id) {
        const { updateFarmMember } = await import('@/modules/farm/server/g3')
        return reply({ item: await updateFarmMember(id, body) })
      }
      if (id || action) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy lệnh API.')
      return reply({ item: await createSimpleRecord(resourceName, body) }, 201)
    }
    if (request.method === 'PATCH') {
      if (!id || action) throw new FarmError('NOT_FOUND', 404, 'Không tìm thấy đường dẫn API.')
      const body = await request.json().catch(() => { throw new FarmError('INVALID_BODY', 400, 'Nội dung gửi lên chưa đúng định dạng JSON.') })
      return reply({ item: await patchSimpleRecord(resourceName, id, body) })
    }
    if (request.method === 'DELETE') {
      if (resourceName !== 'gardens' || !id || action) throw new FarmError('METHOD_NOT_ALLOWED', 405, 'Không hỗ trợ xóa cứng nhóm dữ liệu này.')
      return reply({ item: await deleteGardenIfEmpty(id) })
    }
    throw new FarmError('METHOD_NOT_ALLOWED', 405, 'Phương thức này chưa được hỗ trợ.')
  } catch (error) { return errorReply(error) }
}

export function GET(request: Request, context: Context) { return handle(request, context) }
export function POST(request: Request, context: Context) {
  const rejected = rejectCrossSiteMutation(request)
  return rejected ?? handle(request, context)
}
export function PATCH(request: Request, context: Context) {
  const rejected = rejectCrossSiteMutation(request)
  return rejected ?? handle(request, context)
}
export function DELETE(request: Request, context: Context) {
  const rejected = rejectCrossSiteMutation(request)
  return rejected ?? handle(request, context)
}
