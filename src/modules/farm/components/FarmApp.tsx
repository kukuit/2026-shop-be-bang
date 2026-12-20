'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, ArrowDownToLine, ArrowLeft, CalendarDays, ChevronRight, CircleHelp, Filter, Flower2, History, Leaf, LoaderCircle, Menu, Plus, Sprout, Truck, UserRound, WalletCards } from 'lucide-react'
import AuthMenu from '@/components/auth/AuthMenu'
import { useAuth } from '@/components/auth/AuthProvider'
import FarmForm from './FarmForm'
import { farmForms, formatDate, formatMoney } from './config'
import { farmRequest, FarmRequestError } from '../hooks/api'
import { FARM_RESOURCE_LABELS, type FarmResource } from '../types'
import { DebtsDashboard, InventoryDashboard } from './FarmOperations'

type AnyRecord = Record<string, any>
type ListResponse = { items: AnyRecord[]; nextCursor?: string | null; limit?: number }
type Overview = { workspaceId: string; role: 'OWNER' | 'EDITOR' | 'VIEWER'; today: string; selectedGarden: AnyRecord | null; gardens: AnyRecord[]; overdue: AnyRecord[]; todayTasks: AnyRecord[]; upcoming: AnyRecord[]; recentLogs: AnyRecord[]; workspace?: { name: string } | null }

const navMain = [
  { href: '/farm', label: 'Tổng quan', icon: Sprout }, { href: '/farm/gardens', label: 'Vườn', icon: Flower2 },
  { href: '/farm/tasks', label: 'Lịch việc', icon: CalendarDays }, { href: '/farm/logs', label: 'Nhật ký', icon: History },
  { href: '/farm/inventory', label: 'Kho', icon: Leaf },
]
const navMore: Array<{ href: string; label: string; icon: typeof Truck; owner?: boolean }> = [
  { href: '/farm/supplies', label: 'Vật tư', icon: Leaf }, { href: '/farm/purchases', label: 'Nhập kho', icon: ArrowDownToLine },
  { href: '/farm/usage', label: 'Lịch sử sử dụng', icon: Activity }, { href: '/farm/seasons', label: 'Mùa vụ', icon: Flower2 },
  { href: '/farm/labor', label: 'Nhân công', icon: UserRound }, { href: '/farm/expenses', label: 'Chi phí khác', icon: WalletCards },
  { href: '/farm/harvests', label: 'Thu hoạch', icon: Sprout }, { href: '/farm/sales', label: 'Bán nông sản', icon: Truck },
  { href: '/farm/debts', label: 'Công nợ', icon: WalletCards }, { href: '/farm/reports', label: 'Báo cáo', icon: Activity },
  { href: '/farm/settings/members', label: 'Thành viên', icon: UserRound, owner: true },
]
const resourceBySegment: Record<string, FarmResource> = {
  gardens: 'gardens', tasks: 'tasks', logs: 'careLogs', supplies: 'supplies', purchases: 'purchases', inventory: 'stockLots', usage: 'careLogs',
  seasons: 'seasons', labor: 'laborEntries', expenses: 'expenses', harvests: 'harvests', sales: 'sales', debts: 'payments', members: 'members',
}
const titles: Record<string, string> = {
  '': 'Tổng quan', gardens: 'Vườn của tôi', tasks: 'Lịch công việc', logs: 'Nhật ký thực tế', supplies: 'Vật tư', purchases: 'Nhập kho',
  inventory: 'Tồn kho', usage: 'Lịch sử sử dụng', seasons: 'Mùa vụ', labor: 'Nhân công', expenses: 'Chi phí khác', harvests: 'Thu hoạch',
  sales: 'Bán nông sản', debts: 'Công nợ', reports: 'Báo cáo vườn', members: 'Quản lý thành viên',
}

function queryKey(workspaceId: string, userId: string, resource: string, filter: Record<string, string>) {
  return ['farm', workspaceId, userId, resource, filter] as const
}
function formatError(error: unknown) { return error instanceof Error ? error.message : 'Đã có lỗi xảy ra.' }
function todayDate() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()) }
function getFieldLabel(key: string) {
  const labels: Record<string, string> = { name: 'Tên', address: 'Địa chỉ', variety: 'Giống', areaCong: 'Diện tích (công)', plantedYear: 'Năm trồng', treeCount: 'Số cây', growthStage: 'Giai đoạn', title: 'Công việc', type: 'Loại', dueDate: 'Ngày hẹn', performedAt: 'Ngày làm', status: 'Trạng thái', totalCostVnd: 'Tổng chi phí', materialCostVnd: 'Vật tư', laborCostVnd: 'Tiền công', otherCostVnd: 'Chi phí khác', onHand: 'Tồn', baseUnit: 'Đơn vị', purchasedAt: 'Ngày mua', totalVnd: 'Tổng tiền', paidVnd: 'Đã trả', amountVnd: 'Số tiền', workedAt: 'Ngày làm', workType: 'Công việc', harvestedQtyG: 'Thu hoạch (kg)', soldQtyG: 'Đã bán (kg)', fruitType: 'Loại trái', grade: 'Phân hạng', soldAt: 'Ngày bán', receivedVnd: 'Đã thu', role: 'Vai trò', displayName: 'Tài khoản', username: 'Tên đăng nhập', invoiceNo: 'Số hóa đơn', supplierNameSnapshot: 'Đại lý', buyerNameSnapshot: 'Người mua', sourceId: 'Chứng từ', reason: 'Lý do' }
  return labels[key] ?? key
}
function displayStatus(value: unknown) {
  const labels: Record<string, string> = { OPEN: 'Đang chờ', DONE: 'Đã làm', CANCELLED: 'Đã hủy', DRAFT: 'Bản nháp', POSTED: 'Đã ghi sổ', ACTIVE: 'Đang dùng', ARCHIVED: 'Đã lưu trữ', CLOSED: 'Đã chốt', PAID: 'Đã đủ', PARTIAL: 'Một phần', UNPAID: 'Chưa thanh toán', OWNER: 'Chủ vườn', EDITOR: 'Ghi nhận', VIEWER: 'Chỉ xem' }
  return labels[String(value)] ?? String(value ?? '—')
}

export default function FarmApp({ routeSegments }: { routeSegments: string[] }) {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const { user, loading } = useAuth()
  const previousUserId = useRef<string | null>(null)
  const userId = user?.id ?? ''
  const gardenFilter = searchParams.get('gardenId') ?? ''
  const selectedSeason = searchParams.get('seasonId') ?? ''
  const selectedStatus = searchParams.get('status') ?? 'all'
  const dateFrom = searchParams.get('from') ?? ''
  const dateTo = searchParams.get('to') ?? ''
  const selectedType = searchParams.get('type') ?? ''
  const createIntent = searchParams.get('new')
  const resourceSegment = routeSegments[0] ?? ''
  const detailId = resourceSegment === 'gardens' ? routeSegments[1] : undefined
  const settingsMembers = routeSegments[0] === 'settings' && routeSegments[1] === 'members'
  const activeResource = settingsMembers ? 'members' : resourceBySegment[resourceSegment]
  const resource = activeResource
  const sectionTitle = settingsMembers ? titles.members : titles[resourceSegment] ?? 'Nhật ký vườn'
  const [formOpen, setFormOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [editing, setEditing] = useState<AnyRecord | null>(null)
  const [completingTask, setCompletingTask] = useState<AnyRecord | null>(null)
  const [reschedulingTask, setReschedulingTask] = useState<AnyRecord | null>(null)
  const [cancellingTask, setCancellingTask] = useState<AnyRecord | null>(null)
  const [seasonAction, setSeasonAction] = useState<{ item: AnyRecord; action: 'close' | 'reopen' } | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [flash, setFlash] = useState('')
  const [mutationError, setMutationError] = useState('')
  const [mutating, setMutating] = useState(false)

  useEffect(() => {
    if (previousUserId.current && previousUserId.current !== userId) {
      queryClient.removeQueries({ queryKey: ['farm'] })
    }
    previousUserId.current = userId || null
    if (!userId) queryClient.removeQueries({ queryKey: ['farm'] })
  }, [userId, queryClient])

  useEffect(() => {
    const expected = resourceSegment === 'tasks' ? 'task' : resourceSegment === 'logs' ? 'log' : resourceSegment === 'purchases' ? 'purchase' : ''
    if (createIntent && createIntent === expected) {
      setEditing(null); setCompletingTask(null); setFormOpen(true)
      const params = new URLSearchParams(searchParams.toString()); params.delete('new')
      router.replace(`${pathname}${params.size ? `?${params}` : ''}`)
    }
  }, [createIntent, resourceSegment, pathname, router, searchParams])

  const overviewQuery = useQuery({
    queryKey: ['farm', 'overview', userId, gardenFilter],
    queryFn: () => farmRequest<Overview>(`/api/farm/overview${gardenFilter ? `?gardenId=${encodeURIComponent(gardenFilter)}` : ''}`),
    enabled: Boolean(userId), retry: false,
  })
  const overview = overviewQuery.data
  const workspaceId = overview?.workspaceId ?? ''
  const filterableByGarden = ['tasks', 'careLogs', 'seasons', 'laborEntries', 'expenses', 'harvests', 'sales'].includes(resource ?? '')
  const filterableBySeason = ['tasks', 'careLogs', 'laborEntries', 'expenses', 'harvests', 'sales'].includes(resource ?? '')
  const filters = useMemo(() => ({ ...(gardenFilter && filterableByGarden ? { gardenId: gardenFilter } : {}), ...(selectedSeason && filterableBySeason ? { seasonId: selectedSeason } : {}), ...(dateFrom ? { from: dateFrom } : {}), ...(dateTo ? { to: dateTo } : {}), ...(selectedType && (resource === 'tasks' || resource === 'careLogs') ? { type: selectedType } : {}), ...(resource === 'tasks' ? { status: selectedStatus } : {}) }), [gardenFilter, selectedSeason, selectedStatus, dateFrom, dateTo, selectedType, resource, filterableByGarden, filterableBySeason])
  const listQuery = useInfiniteQuery({
    queryKey: workspaceId && userId && resource ? queryKey(workspaceId, userId, resource, filters) : ['farm', 'disabled'],
    initialPageParam: '' as string,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ limit: '20', ...filters, ...(pageParam ? { cursor: pageParam } : {}) })
      if (resource === 'members' || resource === 'supplies') params.set('includeArchived', 'true')
      return farmRequest<ListResponse>(`/api/farm/${resource}?${params}`)
    }, getNextPageParam: lastPage => lastPage.nextCursor ?? undefined, enabled: Boolean(workspaceId && userId && resource && !detailId && (resource !== 'members' || overview?.role === 'OWNER')), retry: false,
  })
  const list = listQuery.data?.pages.flatMap(page => page.items) ?? []
  const detailQuery = useQuery({
    queryKey: workspaceId && userId && detailId ? queryKey(workspaceId, userId, 'garden-detail', { id: detailId }) : ['farm', 'detail-disabled'],
    queryFn: () => farmRequest<{ item: AnyRecord }>(`/api/farm/gardens/${encodeURIComponent(detailId!)}`),
    enabled: Boolean(workspaceId && userId && detailId), retry: false,
  })
  const detailGarden = detailQuery.data?.item
  const sourceRecordId = searchParams.get('record') ?? ''
  const sourceRecordQuery = useQuery({
    queryKey: workspaceId && userId && resource && sourceRecordId ? queryKey(workspaceId, userId, `source-${resource}`, { id: sourceRecordId }) : ['farm', 'source-disabled'],
    queryFn: () => farmRequest<{ item: AnyRecord }>(`/api/farm/${resource}/${encodeURIComponent(sourceRecordId)}`),
    enabled: Boolean(workspaceId && userId && resource && sourceRecordId && !detailId), retry: false,
  })

  const fetchList = (name: FarmResource, filter: Record<string, string> = {}) => {
    const params = new URLSearchParams({ limit: '50', ...filter })
    return farmRequest<ListResponse>(`/api/farm/${name}?${params}`).then(result => result.items)
  }
  const gardenTasksQuery = useQuery({ queryKey: workspaceId && userId && detailId ? queryKey(workspaceId, userId, 'garden-tasks', { gardenId: detailId }) : ['farm', 'detail-disabled', 'tasks'], queryFn: () => fetchList('tasks', { gardenId: detailId!, status: 'all' }), enabled: Boolean(workspaceId && userId && detailId), retry: false })
  const gardenLogsQuery = useQuery({ queryKey: workspaceId && userId && detailId ? queryKey(workspaceId, userId, 'garden-logs', { gardenId: detailId }) : ['farm', 'detail-disabled', 'logs'], queryFn: () => fetchList('careLogs', { gardenId: detailId! }), enabled: Boolean(workspaceId && userId && detailId), retry: false })
  const gardenRefs = useQuery({ queryKey: workspaceId && userId ? queryKey(workspaceId, userId, 'references-gardens', {}) : ['farm', 'ref-disabled', 'gardens'], queryFn: () => fetchList('gardens'), enabled: Boolean(workspaceId && userId && (resource === 'tasks' || resource === 'careLogs' || resource === 'laborEntries' || resource === 'expenses' || resource === 'harvests' || resource === 'sales' || resource === 'seasons' || completingTask)), retry: false })
  const supplyRefs = useQuery({ queryKey: workspaceId && userId ? queryKey(workspaceId, userId, 'references-supplies', {}) : ['farm', 'ref-disabled', 'supplies'], queryFn: () => fetchList('supplies'), enabled: Boolean(workspaceId && userId && (resource === 'purchases' || resource === 'careLogs' || resource === 'tasks' || completingTask)), retry: false })
  const stockLotRefs = useQuery({ queryKey: workspaceId && userId ? queryKey(workspaceId, userId, 'references-stock-lots', {}) : ['farm', 'ref-disabled', 'stock-lots'], queryFn: () => fetchList('stockLots'), enabled: Boolean(workspaceId && userId && (resource === 'careLogs' || completingTask)), retry: false })
  const supplierRefs = useQuery({ queryKey: workspaceId && userId ? queryKey(workspaceId, userId, 'references-suppliers', {}) : ['farm', 'ref-disabled', 'suppliers'], queryFn: () => fetchList('suppliers'), enabled: Boolean(workspaceId && userId && resource === 'purchases'), retry: false })
  const seasonRefs = useQuery({ queryKey: workspaceId && userId ? queryKey(workspaceId, userId, 'references-seasons', gardenFilter ? { gardenId: gardenFilter } : {}) : ['farm', 'ref-disabled', 'seasons'], queryFn: () => fetchList('seasons', gardenFilter ? { gardenId: gardenFilter } : {}), enabled: Boolean(workspaceId && userId && (['tasks', 'careLogs', 'laborEntries', 'expenses', 'harvests', 'sales'].includes(resource ?? '') || resourceSegment === 'reports' || completingTask)), retry: false })
  const workerRefs = useQuery({ queryKey: workspaceId && userId ? queryKey(workspaceId, userId, 'references-workers', {}) : ['farm', 'ref-disabled', 'workers'], queryFn: () => fetchList('workers'), enabled: Boolean(workspaceId && userId && resource === 'laborEntries'), retry: false })
  const buyerRefs = useQuery({ queryKey: workspaceId && userId ? queryKey(workspaceId, userId, 'references-buyers', {}) : ['farm', 'ref-disabled', 'buyers'], queryFn: () => fetchList('buyers'), enabled: Boolean(workspaceId && userId && resource === 'sales'), retry: false })
  const harvestRefs = useQuery({ queryKey: workspaceId && userId ? queryKey(workspaceId, userId, 'references-harvests', gardenFilter ? { gardenId: gardenFilter } : {}) : ['farm', 'ref-disabled', 'harvests'], queryFn: () => fetchList('harvests', gardenFilter ? { gardenId: gardenFilter } : {}), enabled: Boolean(workspaceId && userId && resource === 'sales'), retry: false })
  const references = {
    gardens: gardenRefs.data ?? overview?.gardens ?? [], supplies: supplyRefs.data ?? [], stockLots: stockLotRefs.data ?? [], suppliers: supplierRefs.data ?? [], seasons: seasonRefs.data ?? [],
    workers: workerRefs.data ?? [], buyers: buyerRefs.data ?? [], harvests: harvestRefs.data ?? [],
  }
  const formResource: FarmResource | undefined = completingTask ? 'careLogs' : resource

  const closeForm = () => { setFormOpen(false); setEditing(null); setCompletingTask(null); setMutationError('') }
  const invalidateFarm = async () => { await queryClient.invalidateQueries({ queryKey: ['farm'] }) }
  const submitForm = async (data: Record<string, unknown>) => {
    if (!resource) return
    setMutating(true); setMutationError('')
    try {
      if (completingTask) {
        await farmRequest(`/api/farm/tasks/${encodeURIComponent(completingTask.id)}/complete`, { method: 'POST', body: JSON.stringify({ ...data, taskId: completingTask.id, requestId: crypto.randomUUID() }) })
        setFlash('Đã lưu nhật ký và cập nhật lịch công việc.')
      } else if (editing) {
        await farmRequest(`/api/farm/${resource}/${encodeURIComponent(editing.id)}`, { method: 'PATCH', body: JSON.stringify({ ...data, requestId: crypto.randomUUID() }) })
        setFlash('Đã cập nhật thông tin.')
      } else {
        await farmRequest(`/api/farm/${resource}`, { method: 'POST', body: JSON.stringify({ ...data, requestId: crypto.randomUUID() }) })
        setFlash(resource === 'careLogs' ? 'Đã ghi nhật ký.' : 'Đã lưu thành công.')
      }
      closeForm(); await invalidateFarm()
      window.setTimeout(() => setFlash(''), 4000)
    } catch (error) { setMutationError(formatError(error)) }
    finally { setMutating(false) }
  }
  const performMutation = async (url: string, body?: Record<string, unknown>, method = 'POST') => {
    setMutating(true); setMutationError('')
    try {
      await farmRequest(url, { method, ...(body ? { body: JSON.stringify(body) } : {}) })
      await invalidateFarm(); return true
    } catch (error) { setMutationError(formatError(error)); return false }
    finally { setMutating(false) }
  }
  const navigateFilter = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (value) params.set(key, value); else params.delete(key)
    if (key === 'gardenId') params.delete('seasonId')
    router.push(`${pathname}${params.size ? `?${params}` : ''}`)
  }
  const canWrite = overview?.role === 'OWNER' || overview?.role === 'EDITOR'
  const canManage = overview?.role === 'OWNER'

  if (loading || (user && overviewQuery.isPending)) return <FarmLoading fullScreen />
  if (!user) return <FarmLogin />
  if (overviewQuery.error) return <FarmAccessError error={overviewQuery.error} />

  const detailPage = Boolean(detailId && resourceSegment === 'gardens')
  const resourceRecords = detailPage ? list : list
  const activeItem = editing ?? completingTask
  const title = detailPage ? detailGarden?.name ?? 'Hồ sơ vườn' : sectionTitle
  const hasCreate = Boolean(resource && farmForms[resource] && canWrite && (resource !== 'members' || canManage))
  const pageError = listQuery.error ?? detailQuery.error

  const rowAction = async (item: AnyRecord, action: string) => {
    if (action === 'edit') { setEditing(item); setFormOpen(true); return }
    if (action === 'complete') { setCompletingTask(item); setFormOpen(true); return }
    if (action === 'reschedule') { setReschedulingTask(item); return }
    if (action === 'cancel') {
      if (resource === 'tasks') { setCancellingTask(item); return }
      if (resource === 'purchases' || resource === 'sales') {
        const noun = resource === 'purchases' ? 'phiếu nhập' : 'phiếu bán'
        if (!window.confirm(`Hủy ${noun} sẽ đảo tồn kho/sản lượng tương ứng. Các khoản thu trả liên kết phải được đảo trước. Tiếp tục?`)) return
        const reason = window.prompt(`Lý do hủy ${noun}:`)?.trim()
        if (!reason) return
        const ok = await performMutation(`/api/farm/${resource}/${encodeURIComponent(item.id)}/cancel`, { reason, expectedVersion: item.version, requestId: crypto.randomUUID() })
        if (ok) setFlash(`Đã hủy ${noun} và ghi biến động đảo.`)
      }
      return
    }
    if (action === 'post' && resource === 'purchases') {
      if (!window.confirm('Ghi sổ phiếu này và cộng hàng vào kho? Thao tác sẽ tạo lô và thẻ kho.')) return
      const ok = await performMutation(`/api/farm/purchases/${encodeURIComponent(item.id)}/post`, { expectedVersion: item.version, requestId: crypto.randomUUID() })
      if (ok) setFlash('Đã ghi sổ phiếu nhập và cập nhật tồn kho.')
      return
    }
    if (action === 'cancel-log' && resource === 'careLogs') {
      if (!window.confirm('Hủy nhật ký sẽ hoàn lại vật tư đúng lô và hủy chi phí liên kết chưa thanh toán. Tiếp tục?')) return
      const reason = window.prompt('Lý do hủy nhật ký:')?.trim()
      if (!reason) return
      const ok = await performMutation(`/api/farm/careLogs/${encodeURIComponent(item.id)}/cancel`, { reason, expectedVersion: item.version, requestId: crypto.randomUUID() })
      if (ok) setFlash('Đã hủy nhật ký và ghi các biến động đảo liên quan.')
      return
    }
    if ((action === 'close' || action === 'reopen') && resource === 'seasons') { setSeasonAction({ item, action }); return }
    if (action === 'reverse' && resource === 'payments') {
      const reason = window.prompt('Lý do đảo giao dịch:')?.trim()
      if (!reason) return
      const ok = await performMutation(`/api/farm/payments/${encodeURIComponent(item.id)}/reverse`, { reason, expectedVersion: item.version ?? 1, requestId: crypto.randomUUID() })
      if (ok) setFlash('Đã tạo giao dịch đảo có liên kết với dòng gốc.')
      return
    }
    if (action === 'archive' || action === 'restore') {
      if (action === 'archive' && !window.confirm(resource === 'supplies' ? 'Ngừng sử dụng vật tư này? Vật tư phải hết tồn trước khi ngừng.' : 'Lưu trữ vườn này? Lịch sử vẫn được giữ và sẽ không thể ghi phát sinh mới.')) return
      const collection = resource === 'supplies' ? 'supplies' : 'gardens'
      const ok = await performMutation(`/api/farm/${collection}/${encodeURIComponent(item.id)}/${action}`, { requestId: crypto.randomUUID() })
      if (ok) setFlash(action === 'archive' ? 'Đã lưu trữ vườn.' : 'Đã khôi phục vườn.')
      return
    }
    if (action === 'delete') {
      if (!window.confirm('Xóa vĩnh viễn vườn này? Chỉ vườn chưa có lịch sử mới xóa được.')) return
      const ok = await performMutation(`/api/farm/gardens/${encodeURIComponent(item.id)}`, undefined, 'DELETE')
      if (ok) setFlash('Đã xóa vườn chưa phát sinh.')
      return
    }
  }

  return <div className="min-h-[100dvh] bg-[#f5f8f3] text-slate-900 [--farm-green:#175c36] [--farm-green-dark:#12452b]">
    <header className="sticky top-0 z-30 border-b border-emerald-950/10 bg-[#f5f8f3]/95 backdrop-blur">
      <div className="mx-auto flex h-[66px] max-w-7xl items-center justify-between gap-3 px-3 sm:px-6">
        <Link href="/farm" className="flex min-w-0 items-center gap-2.5" aria-label="Nhật ký vườn, tổng quan">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-900 text-white shadow-sm"><Sprout size={22} /></span>
          <span className="min-w-0"><span className="block truncate text-base font-black leading-5 text-emerald-950 sm:text-lg">Nhật ký vườn</span><span className="hidden text-xs text-slate-500 sm:block">{overview?.workspace?.name ?? 'Quản lý nhà vườn'}</span></span>
        </Link>
        <div className="flex items-center gap-2">
          <label className="relative hidden sm:block"><span className="sr-only">Chọn vườn</span><Filter size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><select value={gardenFilter} onChange={event => navigateFilter('gardenId', event.target.value)} className="h-10 w-52 rounded-xl border border-emerald-900/15 bg-white pl-9 pr-3 text-sm font-semibold"><option value="">Tất cả vườn</option>{overview?.gardens.map(garden => <option key={garden.id} value={garden.id}>{garden.name}</option>)}</select></label>
          <span className="hidden rounded-full bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-900 md:inline-flex">{overview?.role === 'OWNER' ? 'Chủ vườn' : overview?.role === 'EDITOR' ? 'Người ghi nhận' : 'Chỉ xem'}</span>
          <AuthMenu trigger={<span className="grid h-10 w-10 place-items-center rounded-full border border-emerald-900/15 bg-white font-bold text-emerald-900">{user.displayName.trim().slice(0, 1).toUpperCase() || <UserRound size={18} />}</span>} triggerClassName="rounded-full" containerClassName="relative" />
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-3 pb-3 sm:hidden">
        <label className="relative block"><Filter size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><select value={gardenFilter} onChange={event => navigateFilter('gardenId', event.target.value)} className="h-11 w-full rounded-xl border border-emerald-900/15 bg-white pl-9 pr-3 text-sm font-semibold"><option value="">Tất cả vườn</option>{overview?.gardens.map(garden => <option key={garden.id} value={garden.id}>{garden.name}</option>)}</select></label>
      </div>
    </header>
    <div className="mx-auto flex max-w-7xl gap-5 px-3 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-8 sm:pt-7">
      <aside className="sticky top-[82px] hidden h-[calc(100dvh-100px)] w-56 shrink-0 flex-col overflow-y-auto rounded-2xl border border-emerald-950/10 bg-white p-3 lg:flex">
        <nav className="space-y-1" aria-label="Điều hướng farm">{navMain.map(item => <NavItem key={item.href} {...item} active={pathname === item.href || (item.href !== '/farm' && pathname.startsWith(`${item.href}/`))} />)}</nav>
        <div className="my-3 border-t border-slate-100" /><p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Thêm nghiệp vụ</p>
        <nav className="space-y-1" aria-label="Nghiệp vụ khác">{navMore.filter(item => !item.owner || canManage).map(item => <NavItem key={item.href} {...item} active={pathname === item.href || pathname.startsWith(`${item.href}/`)} />)}</nav>
        {canManage ? <Link href="/farm/settings/members" className="mt-auto flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-emerald-50 hover:text-emerald-900"><UserRound size={17} /> Thành viên</Link> : null}
      </aside>
      <main className="min-w-0 flex-1">
        <div className="mb-4 flex items-start justify-between gap-3 sm:mb-6">
          <div className="min-w-0">
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-500"><Link href="/farm" className="hover:text-emerald-800">Nhật ký vườn</Link>{detailPage ? <><ChevronRight size={13} /><Link href="/farm/gardens" className="hover:text-emerald-800">Vườn</Link></> : null}</div>
            <h1 className="truncate text-2xl font-black tracking-tight text-emerald-950 sm:text-3xl">{title}</h1>
            <p className="mt-1 text-sm text-slate-500">{new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())}</p>
          </div>
          {hasCreate && !formOpen ? <button type="button" onClick={() => { setEditing(null); setCompletingTask(null); setFormOpen(true) }} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-900 px-3.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-950 sm:px-4"><Plus size={18} /> <span className="hidden sm:inline">{resource === 'tasks' ? 'Hẹn việc' : resource === 'careLogs' ? 'Ghi việc' : farmForms[resource!]?.title.replace(/^Thêm /, '')}</span><span className="sm:hidden">Thêm</span></button> : null}
        </div>
        {flash ? <div role="status" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900"><span>{flash}</span><button type="button" onClick={() => setFlash('')} aria-label="Đóng thông báo">×</button></div> : null}
        {mutationError ? <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{mutationError}</div> : null}
        {sourceRecordId && resource ? <section className="mb-5 rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between gap-3"><h2 className="font-black text-emerald-950">Chứng từ gốc</h2><button type="button" onClick={() => navigateFilter('record', '')} className="min-h-10 rounded-lg px-3 text-sm font-bold text-slate-600 hover:bg-slate-50">Đóng</button></div>{sourceRecordQuery.isPending ? <p className="mt-3 text-sm text-slate-500">Đang tải chứng từ…</p> : sourceRecordQuery.error ? <p role="alert" className="mt-3 text-sm text-rose-700">{formatError(sourceRecordQuery.error)}</p> : sourceRecordQuery.data?.item ? <div className="mt-3"><h3 className="font-bold">{sourceRecordQuery.data.item.title ?? sourceRecordQuery.data.item.name ?? sourceRecordQuery.data.item.buyerNameSnapshot ?? FARM_RESOURCE_LABELS[resource]}</h3><RecordDetails item={sourceRecordQuery.data.item} resource={resource} /></div> : null}</section> : null}
        {formOpen && formResource && farmForms[formResource] ? <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5"><FarmForm key={`${formResource}-${editing?.id ?? completingTask?.id ?? 'new'}`} resource={formResource} references={references} initial={activeItem ?? (formResource === 'careLogs' && gardenFilter ? { gardenId: gardenFilter } : formResource === 'tasks' && gardenFilter ? { gardenId: gardenFilter, dueDate: todayDate(), originalDueDate: todayDate() } : undefined)} edit={Boolean(editing)} submitting={mutating} error={mutationError} onCancel={closeForm} onSubmit={submitForm} /></section> : null}
        {reschedulingTask ? <ReschedulePanel task={reschedulingTask} busy={mutating} error={mutationError} onCancel={() => setReschedulingTask(null)} onSave={async (dueDate, reason) => { const ok = await performMutation(`/api/farm/tasks/${encodeURIComponent(reschedulingTask.id)}/reschedule`, { dueDate, reason, expectedVersion: reschedulingTask.version, requestId: crypto.randomUUID() }); if (ok) { setReschedulingTask(null); setFlash('Đã dời lịch. Ngày hẹn ban đầu vẫn được lưu.'); } }} /> : null}
        {cancellingTask ? <ReasonPanel title="Hủy lịch công việc" label="Lý do hủy" busy={mutating} error={mutationError} onCancel={() => setCancellingTask(null)} onSave={async reason => { const ok = await performMutation(`/api/farm/tasks/${encodeURIComponent(cancellingTask.id)}/cancel`, { reason, expectedVersion: cancellingTask.version, requestId: crypto.randomUUID() }); if (ok) { setCancellingTask(null); setFlash('Đã hủy lịch.'); } }} /> : null}
        {seasonAction ? <ReasonPanel title={seasonAction.action === 'close' ? `Chốt mùa vụ: ${seasonAction.item.name}` : `Mở lại mùa vụ: ${seasonAction.item.name}`} label="Lý do / xác nhận rà soát" busy={mutating} error={mutationError} onCancel={() => setSeasonAction(null)} onSave={async reason => { const ok = await performMutation(`/api/farm/seasons/${encodeURIComponent(seasonAction.item.id)}/${seasonAction.action}`, { reason, expectedVersion: seasonAction.item.version, confirm: true, requestId: crypto.randomUUID() }); if (ok) { setSeasonAction(null); setFlash(seasonAction.action === 'close' ? 'Đã chốt mùa vụ. Các cảnh báo được lưu vào lịch sử.' : 'Đã mở lại mùa vụ.'); } }} /> : null}

        {resourceSegment === '' ? <OverviewPanel overview={overview!} selectedGarden={gardenFilter} onQuick={(kind, task) => { if (kind === 'complete' && task) { setCompletingTask(task); setFormOpen(true); return } if (kind === 'task') { router.push(`/farm/tasks?new=task${gardenFilter ? `&gardenId=${gardenFilter}` : ''}`); return } if (kind === 'log') { router.push(`/farm/logs?new=log${gardenFilter ? `&gardenId=${gardenFilter}` : ''}`); return } if (kind === 'purchase') router.push('/farm/purchases?new=purchase') }} />
          : resourceSegment === 'reports' ? <ReportsPanel workspaceId={workspaceId} userId={userId} gardens={overview?.gardens ?? []} seasons={seasonRefs.data ?? []} gardenFilter={gardenFilter} seasonFilter={selectedSeason} onGarden={value => navigateFilter('gardenId', value)} onSeason={value => navigateFilter('seasonId', value)} />
          : resourceSegment === 'inventory' ? <InventoryDashboard workspaceId={workspaceId} userId={userId} canWrite={Boolean(canWrite)} canManage={Boolean(canManage)} onNewPurchase={() => router.push('/farm/purchases?new=purchase')} />
          : resourceSegment === 'debts' ? <DebtsDashboard workspaceId={workspaceId} userId={userId} canWrite={Boolean(canWrite)} canManage={Boolean(canManage)} />
          : detailPage ? <GardenDetail item={detailGarden} records={[...(gardenTasksQuery.data ?? []), ...(gardenLogsQuery.data ?? [])].sort((a, b) => String(b.performedAt ?? b.dueDate ?? '').localeCompare(String(a.performedAt ?? a.dueDate ?? '')))} loading={detailQuery.isPending || gardenTasksQuery.isPending || gardenLogsQuery.isPending} onBack={() => router.push('/farm/gardens')} onComplete={task => { setCompletingTask(task); setFormOpen(true) }} />
          : <ResourcePanel resource={resource} records={resourceRecords} loading={listQuery.isPending} error={pageError} canWrite={Boolean(canWrite)} canManage={Boolean(canManage)} gardenFilter={gardenFilter} onLoadMore={() => void listQuery.fetchNextPage()} hasMore={Boolean(listQuery.hasNextPage)} loadingMore={listQuery.isFetchingNextPage} onEdit={item => rowAction(item, 'edit')} onComplete={item => rowAction(item, 'complete')} onReschedule={item => rowAction(item, 'reschedule')} onCancel={item => rowAction(item, resource === 'careLogs' ? 'cancel-log' : 'cancel')} onArchive={item => rowAction(item, 'archive')} onRestore={item => rowAction(item, 'restore')} onDelete={item => rowAction(item, 'delete')} onPost={item => rowAction(item, 'post')} onSeasonChange={(item, action) => rowAction(item, action)} onReversePayment={item => rowAction(item, 'reverse')} onExpand={item => setExpanded(expanded === item.id ? null : item.id)} expanded={expanded} />}
      </main>
    </div>
    {mobileMenuOpen ? <div className="fixed inset-0 z-40 bg-slate-950/30 lg:hidden" onClick={() => setMobileMenuOpen(false)}><section className="absolute inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] max-h-[70dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl" onClick={event => event.stopPropagation()}><div className="mb-2 flex items-center justify-between px-2"><h2 className="font-black text-emerald-950">Thêm nghiệp vụ</h2><button type="button" onClick={() => setMobileMenuOpen(false)} className="grid h-10 w-10 place-items-center rounded-lg text-slate-500" aria-label="Đóng">×</button></div><nav className="grid grid-cols-2 gap-1">{[...navMain.slice(2, 3), ...navMore.filter(item => !item.owner || canManage)].map(item => <Link key={item.href} href={item.href} onClick={() => setMobileMenuOpen(false)} className="flex min-h-12 items-center gap-2 rounded-xl px-3 text-sm font-bold text-slate-700 hover:bg-emerald-50"><item.icon size={17} />{item.label}</Link>)}</nav></section></div> : null}
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-emerald-950/10 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(15,23,42,0.07)] backdrop-blur lg:hidden" aria-label="Điều hướng nhanh">
      <div className="mx-auto grid max-w-xl grid-cols-5 px-2 py-1.5">{[
        { href: '/farm', label: 'Tổng quan', icon: Sprout }, { href: '/farm/gardens', label: 'Vườn', icon: Flower2 },
        { href: '/farm/logs', label: 'Ghi nhanh', icon: Plus, prominent: true }, { href: '/farm/inventory', label: 'Kho', icon: Leaf },
      ].map(item => <Link href={item.href} key={item.href} className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-bold ${pathname === item.href ? 'text-emerald-900' : 'text-slate-500'}`}><span className={`grid h-7 w-8 place-items-center rounded-xl ${item.prominent ? 'bg-emerald-900 text-white' : ''}`}><item.icon size={item.prominent ? 20 : 19} /></span>{item.label}</Link>)}<button type="button" onClick={() => setMobileMenuOpen(value => !value)} aria-expanded={mobileMenuOpen} className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-bold ${mobileMenuOpen ? 'text-emerald-900' : 'text-slate-500'}`}><span className="grid h-7 w-8 place-items-center"><Menu size={19} /></span>Thêm</button></div>
    </nav>
  </div>
}

function NavItem({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof Sprout; active: boolean }) {
  return <Link href={href} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-bold transition ${active ? 'bg-emerald-900 text-white shadow-sm' : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-950'}`}><Icon size={17} />{label}</Link>
}

function FarmLoading({ fullScreen = false }: { fullScreen?: boolean }) {
  return <div className={fullScreen ? 'grid min-h-[100dvh] place-items-center bg-[#f5f8f3] p-5' : 'grid min-h-[320px] w-full place-items-center py-10'} role="status" aria-live="polite" aria-label="Đang tải dữ liệu">
    <div className="grid justify-items-center gap-3 text-emerald-900"><span className="grid h-16 w-16 place-items-center rounded-full bg-emerald-50"><LoaderCircle size={36} strokeWidth={2.5} className="animate-spin text-emerald-800" /></span><span className="text-sm font-semibold text-slate-500">Đang tải…</span></div>
  </div>
}
function FarmLogin() { return <main className="grid min-h-[100dvh] place-items-center bg-[#f5f8f3] p-5"><section className="w-full max-w-md rounded-3xl border border-emerald-900/10 bg-white p-6 text-center shadow-sm sm:p-8"><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-900 text-white"><Sprout size={28} /></span><h1 className="mt-4 text-2xl font-black text-emerald-950">Nhật ký vườn</h1><p className="mt-2 text-sm leading-6 text-slate-600">Đăng nhập bằng tài khoản đã được chủ vườn cấp quyền. Tài khoản đăng nhập shop không tự động có quyền xem dữ liệu vườn.</p><div className="mt-5 flex justify-center"><AuthMenu trigger={<span className="px-4">Đăng nhập</span>} triggerClassName="min-h-12 rounded-xl bg-emerald-900 px-5 font-bold text-white" /></div><Link className="mt-5 inline-block text-sm font-semibold text-emerald-800 underline" href="/">Về trang chủ</Link></section></main> }
function FarmAccessError({ error }: { error: unknown }) {
  const requestError = error instanceof FarmRequestError ? error : null
  return <main className="grid min-h-[100dvh] place-items-center bg-[#f5f8f3] p-5"><section className="w-full max-w-md rounded-3xl border border-amber-200 bg-white p-6 text-center shadow-sm"><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-amber-800"><CircleHelp size={24} /></span><h1 className="mt-4 text-xl font-black text-slate-900">Không thể mở nhật ký vườn</h1><p className="mt-2 text-sm leading-6 text-slate-600">{requestError?.message ?? formatError(error)}</p>{requestError?.status === 401 ? <div className="mt-4 flex justify-center"><AuthMenu trigger={<span className="px-4">Đăng nhập lại</span>} triggerClassName="min-h-12 rounded-xl bg-emerald-900 px-5 font-bold text-white" /></div> : null}<Link href="/" className="mt-5 inline-flex min-h-11 items-center text-sm font-bold text-emerald-800">Về trang chủ</Link></section></main>
}

function OverviewPanel({ overview, selectedGarden, onQuick }: { overview: Overview; selectedGarden: string; onQuick(kind: string, task?: AnyRecord): void }) {
  const sections = [{ title: 'Quá hạn', items: overview.overdue, tone: 'rose' }, { title: 'Hôm nay', items: overview.todayTasks, tone: 'amber' }, { title: '7 ngày tới', items: overview.upcoming, tone: 'emerald' }]
  return <div className="space-y-5">
    {overview.gardens.length === 0 ? <section className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-7"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-900"><Flower2 /></div><h2 className="mt-4 text-xl font-black text-emerald-950">Tạo vườn đầu tiên</h2><p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">Thêm vị trí, diện tích, giống cây và năm trồng để bắt đầu ghi việc chăm sóc.</p><Link href="/farm/gardens" className="mt-5 inline-flex min-h-12 items-center rounded-xl bg-emerald-900 px-5 text-sm font-bold text-white">Tạo vườn</Link></section> : null}
    {selectedGarden && overview.selectedGarden ? <section className="grid gap-3 rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm sm:grid-cols-[1fr_auto] sm:items-center sm:p-5"><div><p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Đang xem vườn</p><h2 className="mt-1 text-lg font-black text-emerald-950">{overview.selectedGarden.name}</h2><p className="mt-1 text-sm text-slate-600">{[overview.selectedGarden.variety, overview.selectedGarden.areaCong ? `${overview.selectedGarden.areaCong} công` : null, overview.selectedGarden.plantedYear ? `Trồng năm ${overview.selectedGarden.plantedYear}` : null].filter(Boolean).join(' · ') || overview.selectedGarden.address}</p>{overview.selectedGarden.growthStage ? <p className="mt-1 text-xs text-slate-500">Giai đoạn: {overview.selectedGarden.growthStage}{overview.selectedGarden.conditionNote ? ` · ${overview.selectedGarden.conditionNote}` : ''}</p> : null}</div><Link href={`/farm/gardens/${overview.selectedGarden.id}`} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-emerald-200 px-4 text-sm font-bold text-emerald-900">Hồ sơ vườn</Link></section> : null}
    <div className="grid gap-5 xl:grid-cols-[1.4fr_0.9fr]">
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between gap-2"><div><h2 className="text-lg font-black text-slate-900">Việc cần làm</h2><p className="mt-0.5 text-xs text-slate-500">Theo ngày hẹn · ưu tiên việc quá hạn</p></div><button type="button" onClick={() => onQuick('task')} className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-emerald-50 px-3 text-sm font-bold text-emerald-900"><Plus size={16} /> Hẹn việc</button></div>
        {sections.map(section => <div key={section.title}><h3 className={`mb-2 mt-4 text-xs font-black uppercase tracking-wider ${section.tone === 'rose' ? 'text-rose-700' : section.tone === 'amber' ? 'text-amber-700' : 'text-emerald-800'}`}>{section.title} <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{section.items.length}</span></h3>
          {section.items.length ? <div className="space-y-2">{section.items.map(task => <TaskCard key={task.id} task={task} compact onComplete={() => onQuick('complete', task)} />)}</div> : <p className="rounded-xl bg-slate-50 px-3 py-3 text-sm text-slate-500">Không có việc.</p>}</div>)}
        <Link href="/farm/tasks" className="inline-flex min-h-10 items-center gap-1 text-sm font-bold text-emerald-800">Xem lịch công việc <ChevronRight size={16} /></Link>
      </section>
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-black text-slate-900">Vừa làm</h2><p className="mt-0.5 text-xs text-slate-500">5 nhật ký mới nhất</p></div><button type="button" onClick={() => onQuick('log')} className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-emerald-900 px-3 text-sm font-bold text-white"><Plus size={16} /> Ghi việc</button></div>
        {overview.recentLogs.length ? <div className="divide-y divide-slate-100">{overview.recentLogs.map(log => <div key={log.id} className="py-3 first:pt-1"><p className="font-bold text-slate-900">{log.title}</p><p className="mt-1 text-xs text-slate-500">{log.gardenName} · {formatDate(log.performedAt)}</p><p className="mt-1 text-sm font-semibold text-emerald-900">{formatMoney(log.totalCostVnd ?? 0)}{Array.isArray(log.usedItems) && log.usedItems.length ? ` · ${log.usedItems.length} vật tư` : ''}</p></div>)}</div> : <p className="rounded-xl bg-slate-50 px-3 py-4 text-sm text-slate-500">Chưa có nhật ký. Ghi lại việc thực tế để theo dõi chi phí và vật tư.</p>}
        <Link href="/farm/logs" className="inline-flex min-h-10 items-center gap-1 text-sm font-bold text-emerald-800">Toàn bộ nhật ký <ChevronRight size={16} /></Link>
      </section>
    </div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><QuickLink href="/farm/gardens" icon={Flower2} label="Vườn" /><QuickLink href="/farm/tasks" icon={CalendarDays} label="Hẹn việc" /><QuickLink href="/farm/logs" icon={History} label="Ghi việc đã làm" /><QuickLink href="/farm/purchases" icon={ArrowDownToLine} label="Nhập vật tư" /></div>
  </div>
}

function QuickLink({ href, icon: Icon, label }: { href: string; icon: typeof Sprout; label: string }) { return <Link href={href} className="flex min-h-[84px] flex-col justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 shadow-sm transition hover:border-emerald-300"><Icon size={19} className="text-emerald-800" /><span className="text-sm font-bold leading-5 text-slate-800">{label}</span></Link> }

function TaskCard({ task, onComplete, compact = false }: { task: AnyRecord; onComplete?: () => void; compact?: boolean }) {
  const taskName = displayStatus(task.type)
  return <article className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3"><div className="min-w-0"><p className="truncate font-bold text-slate-900">{task.title}</p><p className="mt-1 text-xs text-slate-500">{task.gardenName ?? 'Vườn'} · {taskName} · {formatDate(task.dueDate)}{task.dueTime ? `, ${task.dueTime}` : ''}</p>{task.note ? <p className="mt-1 line-clamp-2 text-xs text-slate-600">{task.note}</p> : null}</div>{onComplete ? <button type="button" onClick={onComplete} className={`min-h-10 shrink-0 rounded-lg bg-emerald-800 px-3 text-xs font-bold text-white ${compact ? '' : 'sm:text-sm'}`}>Đã làm</button> : null}</article>
}

function ResourcePanel({ resource, records, loading, error, canWrite, canManage, gardenFilter, onLoadMore, hasMore, loadingMore, onEdit, onComplete, onReschedule, onCancel, onArchive, onRestore, onDelete, onPost, onSeasonChange, onReversePayment, onExpand, expanded }: {
  resource?: FarmResource; records: AnyRecord[]; loading: boolean; error?: unknown; canWrite: boolean; canManage: boolean; gardenFilter: string; onLoadMore?(): void; hasMore?: boolean; loadingMore?: boolean;
  onEdit(item: AnyRecord): void; onComplete(item: AnyRecord): void; onReschedule(item: AnyRecord): void; onCancel(item: AnyRecord): void; onArchive(item: AnyRecord): void; onRestore(item: AnyRecord): void; onDelete(item: AnyRecord): void; onPost(item: AnyRecord): void; onSeasonChange(item: AnyRecord, action: 'close' | 'reopen'): void; onReversePayment(item: AnyRecord): void; onExpand(item: AnyRecord): void; expanded: string | null;
}) {
  if (!resource) return <div className="rounded-2xl bg-white p-6 text-sm text-slate-600">Không tìm thấy trang farm.</div>
  if (loading) return <FarmLoading />
  if (error) return <div className="rounded-2xl border border-rose-200 bg-white p-5 text-sm text-rose-800">{formatError(error)} <button type="button" onClick={() => window.location.reload()} className="ml-2 font-bold underline">Thử lại</button></div>
  if (resource === 'members' && records.length === 0) return <EmptyPanel text="Chưa có thông tin thành viên." />
  if (!records.length) return <EmptyPanel text={emptyMessage(resource)} />
  return <div className="space-y-3">
    {resource === 'tasks' || resource === 'careLogs' ? <FarmFilters resource={resource} /> : null}
    {resource === 'tasks' ? <div className="flex gap-2 overflow-x-auto pb-1">{['all', 'OPEN', 'DONE', 'CANCELLED'].map(status => <StatusFilter key={status} status={status} />)}</div> : null}
    {resource === 'gardens' && gardenFilter ? <p className="text-xs text-slate-500">Đang áp dụng bộ lọc vườn; chọn “Tất cả vườn” ở phía trên để xem lại toàn hộ.</p> : null}
    {records.map(item => <article key={item.id} className={`rounded-2xl border bg-white p-4 shadow-sm ${item.archivedAt ? 'border-slate-200 opacity-80' : 'border-slate-200'}`}>
      <div className="flex items-start justify-between gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="min-w-0 truncate text-base font-black text-slate-900">{item.name ?? item.title ?? item.supplierNameSnapshot ?? item.buyerNameSnapshot ?? item.fruitType ?? item.category ?? FARM_RESOURCE_LABELS[resource]}</h2><StatusBadge value={item.archivedAt ? 'ARCHIVED' : item.status ?? item.role} /></div><p className="mt-1 text-sm leading-6 text-slate-600">{recordSummary(resource, item)}</p><p className="mt-1 text-xs text-slate-500">{recordDate(resource, item)}{item.gardenName ? ` · ${item.gardenName}` : ''}{item.seasonId === null ? ' · Chưa gắn vụ' : ''}</p></div>
        <button type="button" onClick={() => onExpand(item)} aria-expanded={expanded === item.id} className="min-h-10 shrink-0 rounded-lg px-3 text-xs font-bold text-emerald-900 hover:bg-emerald-50">{expanded === item.id ? 'Thu gọn' : 'Chi tiết'}</button></div>
      {expanded === item.id ? <RecordDetails item={item} resource={resource} /> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {resource === 'gardens' ? <>
          <Link href={`/farm/gardens/${item.id}`} className="inline-flex min-h-10 items-center rounded-lg bg-emerald-50 px-3 text-xs font-bold text-emerald-900">Mở hồ sơ</Link>
          {canWrite && !item.archivedAt ? <><ActionButton onClick={() => onEdit(item)}>Sửa</ActionButton><ActionButton onClick={() => onArchive(item)} tone="amber">Lưu trữ</ActionButton></> : null}
          {canWrite && item.archivedAt ? <ActionButton onClick={() => onRestore(item)}>Khôi phục</ActionButton> : null}
          {canManage ? <ActionButton onClick={() => onDelete(item)} tone="red">Xóa nếu trống</ActionButton> : null}
        </> : null}
        {resource === 'tasks' && item.status === 'OPEN' && canWrite ? <><button type="button" onClick={() => onComplete(item)} className="min-h-10 rounded-lg bg-emerald-900 px-3 text-xs font-bold text-white">Đã làm</button><ActionButton onClick={() => onReschedule(item)}>Dời lịch</ActionButton><ActionButton onClick={() => onEdit(item)}>Sửa</ActionButton><ActionButton onClick={() => onCancel(item)} tone="red">Hủy lịch</ActionButton></> : null}
        {resource === 'careLogs' && canWrite && item.status === 'POSTED' ? <ActionButton onClick={() => onEdit(item)}>Sửa ghi chú</ActionButton> : null}
        {resource === 'careLogs' && canManage && item.status === 'POSTED' ? <ActionButton onClick={() => onCancel(item)} tone="red">Hủy nhật ký có đối soát</ActionButton> : null}
        {resource === 'purchases' && item.status === 'DRAFT' && canWrite ? <ActionButton onClick={() => onPost(item)}>Ghi sổ · nhập kho</ActionButton> : null}
        {resource === 'purchases' && item.status === 'POSTED' && canManage ? <ActionButton onClick={() => onCancel(item)} tone="red">Hủy phiếu / đảo lô</ActionButton> : null}
        {resource === 'sales' && item.status === 'POSTED' && canManage ? <ActionButton onClick={() => onCancel(item)} tone="red">Hủy phiếu / trả sản lượng</ActionButton> : null}
        {resource === 'supplies' && canWrite ? item.archivedAt ? <ActionButton onClick={() => onRestore(item)}>Dùng lại</ActionButton> : <ActionButton onClick={() => onArchive(item)} tone="amber">Ngừng sử dụng</ActionButton> : null}
        {resource === 'seasons' && item.status === 'OPEN' && canWrite ? <><ActionButton onClick={() => onSeasonChange(item, 'close')} tone="amber">Rà soát và chốt vụ</ActionButton><Link href={`/farm/seasons?seasonId=${item.id}`} className="inline-flex min-h-10 items-center rounded-lg bg-emerald-50 px-3 text-xs font-bold text-emerald-900">Xem vụ</Link></> : null}
        {resource === 'seasons' && item.status === 'CLOSED' && canManage ? <ActionButton onClick={() => onSeasonChange(item, 'reopen')}>Mở lại có lý do</ActionButton> : null}
        {resource === 'payments' && canManage && !item.reversalOf && !item.reversedBy ? <ActionButton onClick={() => onReversePayment(item)} tone="red">Đảo giao dịch</ActionButton> : null}
        {resource === 'members' && canManage ? <MemberActions item={item} /> : null}
      </div>
    </article>)}
    {hasMore && onLoadMore ? <button type="button" disabled={loadingMore} onClick={onLoadMore} className="min-h-12 w-full rounded-xl border border-emerald-200 bg-white text-sm font-bold text-emerald-900 disabled:opacity-60">{loadingMore ? 'Đang tải…' : 'Xem thêm'}</button> : null}
  </div>
}

function FarmFilters({ resource }: { resource: 'tasks' | 'careLogs' }) {
  const pathname = usePathname(); const router = useRouter(); const search = useSearchParams()
  const update = (key: string, value: string) => { const params = new URLSearchParams(search.toString()); if (value) params.set(key, value); else params.delete(key); params.delete('cursor'); router.push(`${pathname}${params.size ? `?${params}` : ''}`) }
  const options = resource === 'tasks' ? [{ value: 'WATER', label: 'Tưới nước' }, { value: 'FERTILIZE', label: 'Bón phân' }, { value: 'FERTIGATION', label: 'Tưới phân' }, { value: 'SPRAY', label: 'Phun thuốc' }, { value: 'WEED', label: 'Làm cỏ' }, { value: 'MUD', label: 'Lên bùn' }, { value: 'PRUNE', label: 'Tỉa cành' }, { value: 'DRAIN', label: 'Khơi mương' }, { value: 'INSPECT', label: 'Kiểm tra sâu bệnh' }, { value: 'OTHER', label: 'Việc khác' }] : [{ value: 'WATER', label: 'Tưới nước' }, { value: 'FERTILIZE', label: 'Bón phân' }, { value: 'FERTIGATION', label: 'Tưới phân' }, { value: 'SPRAY', label: 'Phun thuốc' }, { value: 'WEED', label: 'Làm cỏ' }, { value: 'MUD', label: 'Lên bùn' }, { value: 'PRUNE', label: 'Tỉa cành' }, { value: 'DRAIN', label: 'Khơi mương' }, { value: 'INSPECT', label: 'Kiểm tra sâu bệnh' }, { value: 'OTHER', label: 'Việc khác' }]
  return <section className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-3 sm:grid-cols-4"><label className="text-[11px] font-bold text-slate-600">Từ ngày<input type="date" value={search.get('from') ?? ''} onChange={event => update('from', event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border px-2 text-xs" /></label><label className="text-[11px] font-bold text-slate-600">Đến ngày<input type="date" value={search.get('to') ?? ''} onChange={event => update('to', event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border px-2 text-xs" /></label><label className="col-span-2 text-[11px] font-bold text-slate-600 sm:col-span-2">Loại công việc<select value={search.get('type') ?? ''} onChange={event => update('type', event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border bg-white px-2 text-xs"><option value="">Tất cả loại việc</option>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label></section>
}

function StatusFilter({ status }: { status: string }) {
  const pathname = usePathname(); const search = useSearchParams(); const current = search.get('status') ?? 'all'
  const params = new URLSearchParams(search.toString()); if (status === 'all') params.delete('status'); else params.set('status', status)
  return <Link href={`${pathname}${params.size ? `?${params}` : ''}`} className={`min-h-10 shrink-0 rounded-full px-4 py-2 text-xs font-bold ${current === status ? 'bg-emerald-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>{status === 'all' ? 'Tất cả' : displayStatus(status)}</Link>
}
function StatusBadge({ value }: { value: unknown }) { return <span className={`rounded-full px-2.5 py-1 text-[10px] font-black ${value === 'OPEN' ? 'bg-amber-100 text-amber-900' : value === 'DONE' || value === 'POSTED' || value === 'ACTIVE' || value === 'PAID' ? 'bg-emerald-100 text-emerald-900' : value === 'CANCELLED' || value === 'ARCHIVED' ? 'bg-slate-100 text-slate-600' : value === 'UNPAID' ? 'bg-rose-100 text-rose-800' : 'bg-sky-50 text-sky-800'}`}>{displayStatus(value)}</span> }
function ActionButton({ onClick, children, tone = 'default' }: { onClick(): void; children: React.ReactNode; tone?: 'default' | 'amber' | 'red' }) { const colors = tone === 'red' ? 'text-rose-700 hover:bg-rose-50' : tone === 'amber' ? 'text-amber-800 hover:bg-amber-50' : 'text-emerald-900 hover:bg-emerald-50'; return <button type="button" onClick={onClick} className={`min-h-10 rounded-lg px-3 text-xs font-bold ${colors}`}>{children}</button> }

function recordSummary(resource: FarmResource, item: AnyRecord) {
  if (resource === 'gardens') return [item.address, item.variety, item.areaCong ? `${item.areaCong} công` : '', item.plantedYear ? `Trồng ${item.plantedYear}` : ''].filter(Boolean).join(' · ')
  if (resource === 'tasks') return `${displayStatus(item.type)}${item.dueTime ? ` · ${item.dueTime}` : ''}${item.note ? ` · ${item.note}` : ''}`
  if (resource === 'careLogs') return `${displayStatus(item.type)}${item.operator ? ` · ${item.operator}` : ''} · Chi phí ${formatMoney(item.totalCostVnd ?? 0)}`
  if (resource === 'supplies') return `${item.category ?? 'Vật tư'} · Tồn ${Number(item.onHand ?? 0).toLocaleString('vi-VN')} ${item.baseUnit ?? ''} · Ngưỡng thấp ${item.lowStockThreshold ?? 0}`
  if (resource === 'purchases') return `${item.invoiceNo ? `Hóa đơn ${item.invoiceNo} · ` : ''}${formatMoney(item.totalVnd ?? 0)} · Đã trả ${formatMoney(item.paidVnd ?? 0)}`
  if (resource === 'stockLots') return `${item.lotCode || 'Không có mã lô'} · Còn ${Number(item.remainingQty ?? 0).toLocaleString('vi-VN')} · Giá trị ${item.remainingValueVnd == null ? 'chưa biết' : formatMoney(item.remainingValueVnd)}`
  if (resource === 'stockMovements') return `${displayStatus(item.kind)} · ${item.qtyDelta} · ${item.reason ?? ''}`
  if (resource === 'seasons') return `${formatDate(item.startDate)} – ${item.endDate ? formatDate(item.endDate) : 'đang mở'} · ${item.areaCongSnapshot} công`
  if (resource === 'laborEntries') return `${item.workType} · ${item.quantity} ${item.unit} · ${formatMoney(item.amountVnd)} · Đã trả ${formatMoney(item.paidVnd ?? 0)}`
  if (resource === 'expenses') return `${item.category} · ${formatMoney(item.amountVnd)} · Đã trả ${formatMoney(item.paidVnd ?? 0)}`
  if (resource === 'harvests') return `${item.fruitType} · ${item.grade} · Thu ${Number(item.harvestedQtyG ?? 0) / 1000} kg · Đã bán ${Number(item.soldQtyG ?? 0) / 1000} kg`
  if (resource === 'sales') return `${formatMoney(item.totalVnd)} · Đã thu ${formatMoney(item.receivedVnd ?? 0)} · ${Array.isArray(item.items) ? `${item.items.length} dòng` : ''}`
  if (resource === 'payments') return `${item.direction === 'IN' ? 'Thu vào' : 'Chi ra'} · ${formatMoney(Math.abs(Number(item.amountVnd ?? 0)))} · ${item.sourceType} · ${item.sourceId}`
  if (resource === 'members') return `${item.username ? `@${item.username}` : item.id} · ${displayStatus(item.role)}`
  return item.note ?? item.phone ?? item.supplierNameSnapshot ?? ''
}
function recordDate(resource: FarmResource, item: AnyRecord) { const key: Record<string, string> = { tasks: 'dueDate', careLogs: 'performedAt', purchases: 'purchasedAt', stockLots: 'receivedAt', stockMovements: 'occurredAt', seasons: 'startDate', laborEntries: 'workedAt', expenses: 'incurredAt', harvests: 'harvestedAt', sales: 'soldAt', payments: 'paidAt' }; const field = key[resource]; return field && item[field] ? formatDate(item[field]) : item.updatedAt ? formatDate(item.updatedAt) : '' }
function RecordDetails({ item, resource }: { item: AnyRecord; resource: FarmResource }) {
  const excluded = new Set(['id', 'version', 'createdAt', 'updatedAt', 'createdBy', 'updatedBy', 'photos'])
  const entries = Object.entries(item).filter(([key, value]) => !excluded.has(key) && value !== null && value !== undefined && !['archivedAt'].includes(key))
  return <dl className="mt-3 grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">{entries.map(([key, value]) => <div key={key} className="min-w-0"><dt className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{getFieldLabel(key)}</dt><dd className="mt-0.5 break-words text-sm text-slate-800">{typeof value === 'number' && /Vnd$/i.test(key) ? formatMoney(value) : Array.isArray(value) ? value.map((row: AnyRecord) => typeof row === 'object' ? `${row.supplyName ?? row.title ?? row.qty ?? ''} ${row.unit ?? ''}` : row).join(', ') : typeof value === 'object' ? JSON.stringify(value) : ['status', 'role', 'type', 'kind'].includes(key) ? displayStatus(value) : /At$|Date$/.test(key) ? formatDate(value) : String(value)}</dd></div>)}</dl>
}
function emptyMessage(resource: FarmResource) { return ({ gardens: 'Chưa có vườn. Tạo vườn đầu tiên để bắt đầu ghi nhật ký.', tasks: 'Chưa có lịch công việc phù hợp.', careLogs: 'Chưa có nhật ký trong bộ lọc này.', supplies: 'Chưa có vật tư trong kho.', purchases: 'Chưa có phiếu nhập vật tư.', stockLots: 'Chưa có lô tồn kho. Tạo vật tư và ghi phiếu nhập hoặc tồn đầu kỳ.', stockMovements: 'Chưa có biến động kho.', seasons: 'Chưa có mùa vụ.', laborEntries: 'Chưa có ngày công.', expenses: 'Chưa có chi phí khác.', harvests: 'Chưa có đợt thu hoạch.', sales: 'Chưa có phiếu bán.', payments: 'Chưa có giao dịch thu chi.', members: 'Chưa có thành viên.' } as Record<FarmResource, string>)[resource] }
function EmptyPanel({ text }: { text: string }) { return <div className="rounded-2xl border border-dashed border-emerald-200 bg-white px-5 py-10 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-900"><Sprout size={22} /></span><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">{text}</p></div> }

function ReschedulePanel({ task, busy, error, onCancel, onSave }: { task: AnyRecord; busy: boolean; error: string; onCancel(): void; onSave(date: string, reason: string): Promise<void> }) {
  const [dueDate, setDueDate] = useState(task.dueDate ?? todayDate()); const [reason, setReason] = useState('')
  return <div className="mb-5 rounded-2xl border border-amber-200 bg-white p-4"><h2 className="font-black">Dời lịch: {task.title}</h2><p className="mt-1 text-xs text-slate-500">Ngày hẹn ban đầu: {formatDate(task.originalDueDate)}</p><div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]"><label className="text-xs font-bold">Ngày mới<input type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-3 text-sm" /></label><label className="text-xs font-bold">Lý do<input value={reason} onChange={event => setReason(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-3 text-sm" /></label><div className="flex items-end gap-2"><button type="button" onClick={onCancel} className="min-h-11 rounded-lg border px-3 text-sm font-bold">Hủy</button><button type="button" disabled={busy || !reason.trim()} onClick={() => void onSave(dueDate, reason)} className="min-h-11 rounded-lg bg-emerald-900 px-4 text-sm font-bold text-white disabled:opacity-50">Lưu</button></div></div>{error ? <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p> : null}</div>
}
function ReasonPanel({ title, label, busy, error, onCancel, onSave }: { title: string; label: string; busy: boolean; error: string; onCancel(): void; onSave(reason: string): Promise<void> }) {
  const [reason, setReason] = useState('')
  return <div className="mb-5 rounded-2xl border border-rose-200 bg-white p-4"><h2 className="font-black text-rose-900">{title}</h2><label className="mt-3 block text-xs font-bold">{label}<textarea value={reason} onChange={event => setReason(event.target.value)} rows={2} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" /></label><div className="mt-3 flex justify-end gap-2"><button type="button" onClick={onCancel} className="min-h-11 rounded-lg border px-4 text-sm font-bold">Quay lại</button><button type="button" disabled={busy || !reason.trim()} onClick={() => void onSave(reason)} className="min-h-11 rounded-lg bg-rose-700 px-4 text-sm font-bold text-white disabled:opacity-50">Xác nhận hủy</button></div>{error ? <p role="alert" className="mt-2 text-sm text-rose-700">{error}</p> : null}</div>
}

function GardenDetail({ item, records, loading, onBack, onComplete }: { item?: AnyRecord; records: AnyRecord[]; loading: boolean; onBack(): void; onComplete(task: AnyRecord): void }) {
  const tasks = records.filter(record => record.status === 'OPEN');
  return <div className="space-y-5">{!item ? loading ? <FarmLoading /> : <div className="rounded-xl bg-white p-5 text-sm text-slate-600">Không tìm thấy vườn trong hộ.</div> : <>
    <button type="button" onClick={onBack} className="inline-flex min-h-10 items-center gap-2 text-sm font-bold text-emerald-900"><ArrowLeft size={16} /> Danh sách vườn</button>
    <section className="grid gap-4 rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm sm:grid-cols-2 sm:p-6"><div><p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Hồ sơ vườn</p><h2 className="mt-1 text-xl font-black text-emerald-950">{item.name}</h2><p className="mt-1 text-sm text-slate-600">{item.address}</p></div><div className="grid grid-cols-2 gap-3"><DetailStat label="Giống" value={item.variety} /><DetailStat label="Diện tích" value={`${item.areaCong} công`} /><DetailStat label="Năm trồng" value={item.plantedYear} /><DetailStat label="Số cây" value={item.treeCount ?? '—'} /></div><div className="sm:col-span-2"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Tình trạng / ghi chú</p><p className="mt-1 text-sm leading-6 text-slate-700">{item.conditionNote || 'Chưa ghi tình trạng.'}</p><p className="mt-1 text-xs text-slate-500">{item.growthStage ? `Giai đoạn: ${item.growthStage} · ` : ''}Cập nhật: {formatDate(item.observedAt ?? item.updatedAt)}</p></div></section>
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="mb-3 flex items-center justify-between"><div><h2 className="text-lg font-black">Công việc đang mở</h2><p className="text-xs text-slate-500">{tasks.length} lịch trong danh sách hiện tại</p></div><Link href={`/farm/tasks?gardenId=${item.id}`} className="text-sm font-bold text-emerald-800">Tất cả</Link></div>{loading ? <p className="py-6 text-sm text-slate-500">Đang tải…</p> : tasks.length ? <div className="space-y-2">{tasks.map(task => <TaskCard key={task.id} task={{ ...task, gardenName: item.name }} onComplete={() => onComplete(task)} />)}</div> : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Không có lịch đang mở.</p>}</section>
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="mb-3 flex items-center justify-between"><div><h2 className="text-lg font-black">Nhật ký gần đây</h2><p className="text-xs text-slate-500">Các lần chăm sóc thực tế của vườn</p></div><Link href={`/farm/logs?gardenId=${item.id}`} className="text-sm font-bold text-emerald-800">Toàn bộ</Link></div>{loading ? <p className="py-6 text-sm text-slate-500">Đang tải…</p> : records.filter(record => record.status === 'POSTED').length ? records.filter(record => record.status === 'POSTED').slice(0, 10).map(log => <div key={log.id} className="border-t border-slate-100 py-3 first:border-0"><p className="font-bold">{log.title}</p><p className="mt-1 text-xs text-slate-500">{formatDate(log.performedAt)} · {displayStatus(log.type)}</p><p className="mt-1 text-sm font-semibold text-emerald-900">{formatMoney(log.totalCostVnd ?? 0)}</p></div>) : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Chưa có nhật ký.</p>}</section>
  </>}</div>
}
function DetailStat({ label, value }: { label: string; value: unknown }) { return <div className="rounded-xl bg-emerald-50/70 p-3"><p className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">{label}</p><p className="mt-1 truncate text-sm font-black text-slate-900">{String(value ?? '—')}</p></div> }

function MemberActions({ item }: { item: AnyRecord }) {
  const queryClient = useQueryClient(); const [busy, setBusy] = useState(false)
  const update = async (data: Record<string, unknown>) => { setBusy(true); try { await farmRequest(`/api/farm/members/${encodeURIComponent(item.id)}`, { method: 'POST', body: JSON.stringify({ ...data, expectedVersion: item.version ?? 1, requestId: crypto.randomUUID() }) }); await queryClient.invalidateQueries({ queryKey: ['farm'] }) } catch (error) { window.alert(formatError(error)) } finally { setBusy(false) } }
  return <><select aria-label={`Vai trò của ${item.displayName ?? item.id}`} disabled={busy} value={item.role} onChange={event => void update({ role: event.target.value, active: item.active })} className="min-h-10 rounded-lg border px-2 text-xs font-semibold"><option value="EDITOR">EDITOR</option><option value="VIEWER">VIEWER</option><option value="OWNER">OWNER</option></select><ActionButton onClick={() => void update({ role: item.role, active: !item.active })} tone={item.active ? 'red' : 'default'}>{item.active ? 'Vô hiệu hóa' : 'Kích hoạt'}</ActionButton></>
}

function InventoryPanel({ workspaceId, userId, canWrite, onCreate }: { workspaceId: string; userId: string; canWrite: boolean; onCreate(): void }) {
  const [view, setView] = useState<'lots' | 'movements'>('lots')
  const query = useQuery({ queryKey: queryKey(workspaceId, userId, `inventory-${view}`, {}), queryFn: () => farmRequest<ListResponse>(`/api/farm/${view === 'lots' ? 'stockLots' : 'stockMovements'}?limit=50`), enabled: Boolean(workspaceId && userId), retry: false })
  const items = query.data?.items ?? []
  const totalKnownValue = items.reduce((sum, item) => sum + Number(item.remainingValueVnd ?? 0), 0)
  const unknownLots = items.filter(item => item.remainingValueVnd == null && Number(item.remainingQty) > 0).length
  return <div className="space-y-4"><div className="grid grid-cols-2 gap-3"><div className="rounded-2xl bg-emerald-900 p-4 text-white"><p className="text-xs font-semibold text-emerald-100">Giá trị đã biết · toàn hộ</p><p className="mt-2 text-xl font-black">{formatMoney(totalKnownValue)}</p></div><div className="rounded-2xl border border-amber-200 bg-amber-50 p-4"><p className="text-xs font-semibold text-amber-900">Lô chưa có giá</p><p className="mt-2 text-xl font-black text-amber-950">{unknownLots}</p></div></div><div className="flex items-center justify-between gap-2"><div className="flex gap-2"><button type="button" onClick={() => setView('lots')} className={`min-h-10 rounded-xl px-4 text-sm font-bold ${view === 'lots' ? 'bg-emerald-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>Lô tồn</button><button type="button" onClick={() => setView('movements')} className={`min-h-10 rounded-xl px-4 text-sm font-bold ${view === 'movements' ? 'bg-emerald-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>Thẻ kho</button></div>{canWrite ? <button type="button" onClick={onCreate} className="min-h-10 rounded-xl bg-emerald-900 px-3 text-xs font-bold text-white">Tạo vật tư / nhập</button> : null}</div><ResourcePanel resource={view === 'lots' ? 'stockLots' : 'stockMovements'} records={items} loading={query.isPending} error={query.error} canWrite={false} canManage={false} gardenFilter="" onEdit={() => {}} onComplete={() => {}} onReschedule={() => {}} onCancel={() => {}} onArchive={() => {}} onRestore={() => {}} onDelete={() => {}} onPost={() => {}} onSeasonChange={() => {}} onReversePayment={() => {}} onExpand={() => {}} expanded={null} />{view === 'lots' && items.some(item => item.expiresOn) ? <p className="text-xs text-slate-500">Kiểm tra hạn dùng từng lô; vật tư hết hạn không được tự động đề xuất cho lần dùng mới.</p> : null}</div>
}

function ReportsPanel({ workspaceId, userId, gardens, seasons, gardenFilter, seasonFilter, onGarden, onSeason }: { workspaceId: string; userId: string; gardens: AnyRecord[]; seasons: AnyRecord[]; gardenFilter: string; seasonFilter: string; onGarden(value: string): void; onSeason(value: string): void }) {
  const [from, setFrom] = useState(`${new Date().getFullYear()}-01-01`); const [to, setTo] = useState(todayDate())
  const query = useQuery({ queryKey: queryKey(workspaceId, userId, 'reports', { from, to, ...(gardenFilter ? { gardenId: gardenFilter } : {}), ...(seasonFilter ? { seasonId: seasonFilter } : {}) }), queryFn: () => { const params = new URLSearchParams({ from, to, ...(gardenFilter ? { gardenId: gardenFilter } : {}), ...(seasonFilter ? { seasonId: seasonFilter } : {}) }); return farmRequest<{ report: AnyRecord }>(`/api/farm/reports?${params}`) }, enabled: Boolean(workspaceId && userId), retry: false })
  const report = query.data?.report
  const filteredSeasons = seasons.filter(season => !gardenFilter || season.gardenId === gardenFilter)
  return <div className="space-y-4"><section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4"><label className="text-xs font-bold">Từ ngày<input type="date" value={from} onChange={event => setFrom(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-3 text-sm" /></label><label className="text-xs font-bold">Đến ngày<input type="date" value={to} onChange={event => setTo(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-3 text-sm" /></label><label className="text-xs font-bold">Vườn<select value={gardenFilter} onChange={event => onGarden(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border bg-white px-3 text-sm"><option value="">Toàn hộ</option>{gardens.map(garden => <option key={garden.id} value={garden.id}>{garden.name}</option>)}</select></label><label className="text-xs font-bold">Mùa vụ<select value={seasonFilter} onChange={event => onSeason(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border bg-white px-3 text-sm"><option value="">Tất cả / chưa gắn vụ</option>{filteredSeasons.map(season => <option key={season.id} value={season.id}>{season.name} · {gardens.find(garden => garden.id === season.gardenId)?.name ?? 'Vườn'}</option>)}</select></label></section>
    {from > to ? <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Ngày bắt đầu phải nằm trước hoặc bằng ngày kết thúc.</p> : null}
    {query.error ? <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{formatError(query.error)}</p> : query.isPending ? <FarmLoading /> : report ? <><p className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-950">Dòng tiền và tồn kho đang hiển thị theo toàn hộ; không phân bổ khoản nhập kho hoặc công nợ vật tư cho từng vườn.</p><div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[
      ['Tổng chi phí', report.totalCostVnd], ['Doanh thu', report.revenueVnd], ['Lợi nhuận tạm tính', report.profitVnd], ['Dòng tiền thuần', report.netCashVnd],
      ['Thu hoạch', `${report.harvestedKg ?? 0} kg`], ['Hao hụt', `${report.lostKg ?? 0} kg`], ['Đã bán', `${report.soldKg ?? 0} kg`], ['Còn chưa bán', `${report.unsoldKg ?? 0} kg`],
    ].map(([label, value]) => <div key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-2 text-xl font-black text-emerald-950">{typeof value === 'number' ? formatMoney(value) : value}</p></div>)}</div>{report.missingData?.length ? <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4"><h2 className="font-black text-amber-950">Dữ liệu còn thiếu · lợi nhuận tạm tính</h2><ul className="mt-2 list-inside list-disc space-y-1 text-sm text-amber-900">{report.missingData.map((item: string, index: number) => <li key={`${index}-${item}`}>{item}</li>)}</ul></section> : null}<div className="grid gap-4 xl:grid-cols-2"><ReportBreakdown title="Chi phí" rows={report.costBreakdown ?? []} /><ReportGardenBreakdown rows={report.byGarden ?? []} /></div><section className="rounded-2xl border border-slate-200 bg-white p-4"><h2 className="text-lg font-black">Đối soát tồn vật tư toàn hộ</h2><p className="mt-1 text-xs text-slate-500">Giá trị lô chưa biết giá được tách riêng; tồn kho không bị phân bổ theo vườn.</p><p className="mt-3 text-base font-bold">{formatMoney(report.inventoryKnownValueVnd ?? 0)} <span className="text-xs font-normal text-slate-500">đã biết giá · {report.inventoryUnknownLots ?? 0} lô chưa có giá</span></p></section><section className="rounded-2xl border border-slate-200 bg-white p-4"><h2 className="text-lg font-black">Chứng từ trong kỳ</h2>{report.documents?.length ? <div className="mt-3 divide-y divide-slate-100">{report.documents.map((document: AnyRecord) => <Link key={`${document.type}-${document.id}`} href={document.href} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm hover:text-emerald-900"><span className="min-w-0"><b className="mr-2">{document.label || document.type}</b><span className="text-xs text-slate-500">{formatDate(document.date)} · {document.type}</span></span><span className="shrink-0 font-bold">{document.amountVnd == null ? 'Mở' : formatMoney(document.amountVnd)}</span></Link>)}</div> : <p className="mt-3 text-sm text-slate-500">Không có chứng từ trong kỳ.</p>}</section></> : null}</div>
}
function ReportBreakdown({ title, rows }: { title: string; rows: AnyRecord[] }) { return <section className="rounded-2xl border border-slate-200 bg-white p-4"><h2 className="text-lg font-black">{title}</h2>{rows.length ? <div className="mt-3 divide-y divide-slate-100">{rows.map((row, index) => <div key={row.id ?? `${row.name}-${index}`} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-bold">{row.name ?? row.category ?? row.gardenName ?? 'Chưa gắn vụ'}</p><p className="text-xs text-slate-500">{row.count !== undefined ? `${row.count} chứng từ` : row.seasonName ?? ''}</p></div><p className="text-sm font-black text-slate-800">{formatMoney(row.amountVnd ?? row.totalCostVnd ?? row.profitVnd ?? 0)}</p></div>)}</div> : <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-500">Chưa có dữ liệu trong kỳ.</p>}</section> }
function ReportGardenBreakdown({ rows }: { rows: AnyRecord[] }) { return <section className="rounded-2xl border border-slate-200 bg-white p-4"><h2 className="text-lg font-black">Theo vườn / mùa vụ</h2>{rows.length ? <div className="mt-3 space-y-2">{rows.map(row => <article key={row.id} className="rounded-xl bg-slate-50 p-3"><p className="font-bold">{row.name} · {row.seasonName || 'Chưa gắn vụ'}</p><p className="mt-1 text-xs text-slate-600">Chi phí {formatMoney(row.amountVnd)} · doanh thu {formatMoney(row.revenueVnd)} · lợi nhuận {formatMoney(row.profitVnd)}</p><p className="mt-1 text-xs text-slate-600">{row.areaCong == null ? 'Thiếu diện tích' : `${row.areaCong} công · ${formatMoney(row.costPerCongVnd)}/công chi phí · ${formatMoney(row.profitPerCongVnd)}/công lợi nhuận`} · Thu hoạch {row.harvestedKg ?? 0} kg{row.costPerKgVnd == null ? '' : ` · ${formatMoney(row.costPerKgVnd)}/kg`}</p></article>)}</div> : <p className="mt-3 text-sm text-slate-500">Chưa có dữ liệu trong kỳ.</p>}</section> }
