'use client'

import { useState } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData, type UseInfiniteQueryResult } from '@tanstack/react-query'
import { AlertTriangle, ArrowDownToLine, ClipboardCheck, RefreshCw } from 'lucide-react'
import { farmRequest } from '../hooks/api'
import { formatDate, formatMoney } from './config'

type Row = Record<string, any> & { id: string }
type List = { items: Row[]; nextCursor?: string | null }
type InventorySummary = {
  inventoryKnownValueVnd: number; inventoryUnknownLots: number; forecastThrough: string;
  expectedUseBySupply: Array<{ supplyId: string; name: string; baseUnit: string; qty: number; onHand: number; shortage: number }>;
  forecastShortages: Array<{ supplyId: string; name: string; baseUnit: string; qty: number; onHand: number; shortage: number }>;
  lowStock: Row[]; expiringLots: Row[]; lotListTruncated: boolean;
}

export function InventoryDashboard({ workspaceId, userId, canWrite, canManage, onNewPurchase }: { workspaceId: string; userId: string; canWrite: boolean; canManage: boolean; onNewPurchase(): void }) {
  const queryClient = useQueryClient()
  const [view, setView] = useState<'lots' | 'movements'>('lots')
  const [adjusting, setAdjusting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [supplyId, setSupplyId] = useState('')
  const [lotId, setLotId] = useState('')
  const [qtyDelta, setQtyDelta] = useState('')
  const [valueDelta, setValueDelta] = useState('')
  const [reason, setReason] = useState('')
  const summary = useQuery({ queryKey: ['farm', workspaceId, userId, 'inventory-summary'], queryFn: () => farmRequest<InventorySummary>('/api/farm/inventory/summary'), enabled: Boolean(workspaceId && userId), retry: false })
  const supplies = useQuery({ queryKey: ['farm', workspaceId, userId, 'inventory-supplies'], queryFn: () => farmRequest<List>('/api/farm/supplies?limit=50'), enabled: Boolean(workspaceId && userId && adjusting), retry: false })
  const rows = useInfiniteQuery({ queryKey: ['farm', workspaceId, userId, `inventory-${view}`], initialPageParam: '' as string, queryFn: ({ pageParam }) => farmRequest<List>(`/api/farm/${view === 'lots' ? 'stockLots' : 'stockMovements'}?limit=30${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`), getNextPageParam: page => page.nextCursor ?? undefined, enabled: Boolean(workspaceId && userId), retry: false })
  const lots = rows.data?.pages.flatMap(page => page.items) ?? []
  const supplyOptions = supplies.data?.items ?? []
  const selectedSupply = supplyOptions.find(item => item.id === supplyId)
  const closeForm = () => { setAdjusting(false); setError(''); setLotId(''); setQtyDelta(''); setValueDelta(''); setReason('') }
  const submitAdjustment = async (event: React.FormEvent) => {
    event.preventDefault(); setError('')
    const quantity = Number(qtyDelta)
    if (!supplyId || !Number.isSafeInteger(quantity) || quantity === 0 || !reason.trim() || (quantity < 0 && !lotId)) { setError('Chọn vật tư, nhập lượng tăng/giảm nguyên, ghi lý do và chọn lô khi xuất/giảm tồn.'); return }
    setBusy(true)
    try {
      await farmRequest('/api/farm/inventory/adjustments', { method: 'POST', body: JSON.stringify({ supplyId, lotId: lotId || null, qtyDelta: quantity, valueDeltaVnd: valueDelta === '' ? null : Number(valueDelta), reason: reason.trim(), requestId: crypto.randomUUID() }) })
      await queryClient.invalidateQueries({ queryKey: ['farm'] }); closeForm()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể ghi điều chỉnh kho.') }
    finally { setBusy(false) }
  }
  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Metric label="Tồn kho đã biết giá · toàn hộ" value={summary.data ? formatMoney(summary.data.inventoryKnownValueVnd) : '—'} />
      <Metric label="Lô chưa có giá" value={summary.data?.inventoryUnknownLots ?? '—'} tone="amber" />
      <Metric label="Sắp thiếu trong 7 ngày" value={summary.data?.forecastShortages.length ?? '—'} tone={summary.data?.forecastShortages.length ? 'rose' : 'green'} />
      <Metric label="Tồn thấp" value={summary.data?.lowStock.length ?? '—'} tone={summary.data?.lowStock.length ? 'amber' : 'green'} />
    </div>
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-black text-slate-900">Dự kiến dùng {summary.data ? `· ${formatDate(summary.data.forecastThrough)}` : '· 7 ngày tới'}</h2><p className="mt-1 text-xs leading-5 text-slate-500">Từ lịch đang mở, hôm nay đến trước ngày kết thúc. Đây là nhu cầu dự kiến, chưa trừ khỏi tồn thực tế.</p></div><button type="button" onClick={() => void summary.refetch()} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600" aria-label="Làm mới tồn kho"><RefreshCw size={17} /></button></div>
      {summary.isPending ? <p className="mt-4 text-sm text-slate-500">Đang tính tồn kho…</p> : summary.error ? <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{summary.error.message}</p> : <>
        {summary.data?.forecastShortages.length ? <div className="mt-3 space-y-2">{summary.data.forecastShortages.map(item => <div key={item.supplyId} className="flex items-center gap-3 rounded-xl border border-rose-100 bg-rose-50 p-3"><AlertTriangle size={18} className="shrink-0 text-rose-700" /><p className="min-w-0 flex-1 text-sm"><b>{item.name}</b><span className="block text-xs text-rose-800">Cần {item.qty.toLocaleString('vi-VN')} {item.baseUnit}; còn {item.onHand.toLocaleString('vi-VN')} {item.baseUnit}; thiếu {item.shortage.toLocaleString('vi-VN')}.</span></p></div>)}</div> : <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">Lịch đã ghi chưa dự kiến thiếu vật tư.</p>}
        {summary.data?.lowStock.length ? <p className="mt-3 text-xs text-amber-800">Tồn thấp: {summary.data.lowStock.map(item => `${item.name} (${item.onHand} ${item.baseUnit})`).join(' · ')}</p> : null}
        {summary.data?.expiringLots.length ? <p className="mt-2 text-xs text-slate-600">Lô gần/đã hết hạn: {summary.data.expiringLots.slice(0, 5).map(item => `${item.supplyNameSnapshot} · ${item.expiresOn}`).join(' · ')}</p> : null}
      </>}
    </section>
    <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex gap-2"><Toggle active={view === 'lots'} onClick={() => setView('lots')}>Lô tồn</Toggle><Toggle active={view === 'movements'} onClick={() => setView('movements')}>Thẻ kho</Toggle></div><div className="flex gap-2">{canManage ? <button type="button" onClick={() => setAdjusting(!adjusting)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 text-xs font-bold text-emerald-900"><ClipboardCheck size={16} /> Kiểm kê / tồn đầu kỳ</button> : null}{canWrite ? <button type="button" onClick={onNewPurchase} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-900 px-3 text-xs font-bold text-white"><ArrowDownToLine size={16} /> Nhập vật tư</button> : null}</div></div>
    {adjusting && canManage ? <form onSubmit={submitAdjustment} className="grid gap-3 rounded-2xl border border-emerald-200 bg-white p-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><h2 className="font-black">Điều chỉnh tồn có lý do</h2><p className="mt-1 text-xs text-slate-500">Tăng tồn có thể tạo lô chưa biết giá. Khi giảm tồn phải chọn đúng lô; giá trị xuất được phân bổ theo giá trị còn lại.</p></div>
      <label className="text-xs font-bold">Vật tư<select required value={supplyId} onChange={event => { setSupplyId(event.target.value); setLotId('') }} className="mt-1 min-h-11 w-full rounded-lg border bg-white px-3 text-sm"><option value="">Chọn vật tư</option>{supplyOptions.filter(item => !item.archivedAt).map(item => <option key={item.id} value={item.id}>{item.name} · còn {Number(item.onHand ?? 0).toLocaleString('vi-VN')} {item.baseUnit}</option>)}</select></label>
      <label className="text-xs font-bold">Lô (bắt buộc khi giảm)<select value={lotId} onChange={event => setLotId(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border bg-white px-3 text-sm"><option value="">Tạo lô mới / chọn sau</option>{lots.filter(item => item.supplyId === supplyId && Number(item.remainingQty) > 0).map(item => <option key={item.id} value={item.id}>{item.lotCode || item.id.slice(0, 8)} · còn {item.remainingQty} {selectedSupply?.baseUnit} · {item.expiresOn ? `HSD ${item.expiresOn}` : 'không HSD'}</option>)}</select></label>
      <label className="text-xs font-bold">Lượng tăng (+) / giảm (−)<input required type="number" step="1" value={qtyDelta} onChange={event => setQtyDelta(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-3 text-base" /></label>
      <label className="text-xs font-bold">Giá trị phần tăng nếu biết (đ)<input type="number" min="0" step="1" value={valueDelta} onChange={event => setValueDelta(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border px-3 text-base" /></label>
      <label className="text-xs font-bold sm:col-span-2">Lý do<textarea required minLength={3} value={reason} onChange={event => setReason(event.target.value)} rows={2} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" /></label>
      {error ? <p role="alert" className="text-sm text-rose-700 sm:col-span-2">{error}</p> : null}
      <div className="flex gap-2 sm:col-span-2 sm:justify-end"><button type="button" onClick={closeForm} className="min-h-11 flex-1 rounded-xl border px-4 text-sm font-bold sm:flex-none">Đóng</button><button disabled={busy} className="min-h-11 flex-1 rounded-xl bg-emerald-900 px-4 text-sm font-bold text-white disabled:opacity-50 sm:flex-none">{busy ? 'Đang lưu…' : 'Lưu điều chỉnh'}</button></div>
    </form> : null}
    {rows.isPending ? <div className="rounded-2xl bg-white p-5 text-sm text-slate-500">Đang tải sổ kho…</div> : rows.error ? <div role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">{rows.error.message}</div> : lots.length ? <div className="space-y-2">{lots.map(item => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="font-bold">{view === 'lots' ? item.supplyNameSnapshot : item.kind} · {item.lotCode || item.lotId?.slice(0, 8) || item.supplyId}</h3><p className="mt-1 text-xs text-slate-500">{view === 'lots' ? `Nhận ${formatDate(item.receivedAt)} · Hạn ${item.expiresOn || '—'} · Mã lô ${item.lotCode || 'chưa ghi'}` : `${formatDate(item.occurredAt)} · ${item.reason ?? ''}`}</p></div><p className="shrink-0 text-right text-sm font-black text-emerald-950">{view === 'lots' ? `${Number(item.remainingQty ?? 0).toLocaleString('vi-VN')} ${item.baseUnit ?? ''}` : `${Number(item.qtyDelta ?? 0).toLocaleString('vi-VN')}`}</p></div>{view === 'lots' ? <p className="mt-2 text-xs text-slate-600">Giá trị còn lại: {item.remainingValueVnd == null ? 'chưa biết' : formatMoney(item.remainingValueVnd)}</p> : null}</article>)}{rows.hasNextPage ? <button type="button" disabled={rows.isFetchingNextPage} onClick={() => void rows.fetchNextPage()} className="min-h-11 w-full rounded-xl border border-emerald-200 bg-white text-sm font-bold text-emerald-900">{rows.isFetchingNextPage ? 'Đang tải…' : 'Xem thêm'}</button> : null}</div> : <div className="rounded-2xl border border-dashed border-emerald-200 bg-white p-8 text-center text-sm text-slate-500">Chưa có dữ liệu kho.</div>}
  </div>
}

const debtSources = [
  { type: 'PURCHASE', resource: 'purchases', label: 'Phiếu nhập', direction: 'OUT' },
  { type: 'LABOR', resource: 'laborEntries', label: 'Tiền công', direction: 'OUT' },
  { type: 'EXPENSE', resource: 'expenses', label: 'Chi phí khác', direction: 'OUT' },
  { type: 'SALE', resource: 'sales', label: 'Phiếu bán', direction: 'IN' },
] as const

export function DebtsDashboard({ workspaceId, userId, canWrite, canManage }: { workspaceId: string; userId: string; canWrite: boolean; canManage: boolean }) {
  const client = useQueryClient()
  const [tab, setTab] = useState<'IN' | 'OUT' | 'history'>('OUT')
  const [paying, setPaying] = useState<Row | null>(null)
  const [amount, setAmount] = useState('')
  const [paidAt, setPaidAt] = useState(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()))
  const [method, setMethod] = useState('CASH')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const purchases = useInfiniteQuery({ queryKey: ['farm', workspaceId, userId, 'debt-purchases'], initialPageParam: '' as string, queryFn: ({ pageParam }) => farmRequest<List>(`/api/farm/purchases?status=POSTED&limit=50${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`), getNextPageParam: page => page.nextCursor ?? undefined, enabled: Boolean(workspaceId && userId), retry: false })
  const labor = useInfiniteQuery({ queryKey: ['farm', workspaceId, userId, 'debt-labor'], initialPageParam: '' as string, queryFn: ({ pageParam }) => farmRequest<List>(`/api/farm/laborEntries?limit=50${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`), getNextPageParam: page => page.nextCursor ?? undefined, enabled: Boolean(workspaceId && userId), retry: false })
  const expenses = useInfiniteQuery({ queryKey: ['farm', workspaceId, userId, 'debt-expenses'], initialPageParam: '' as string, queryFn: ({ pageParam }) => farmRequest<List>(`/api/farm/expenses?limit=50${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`), getNextPageParam: page => page.nextCursor ?? undefined, enabled: Boolean(workspaceId && userId), retry: false })
  const sales = useInfiniteQuery({ queryKey: ['farm', workspaceId, userId, 'debt-sales'], initialPageParam: '' as string, queryFn: ({ pageParam }) => farmRequest<List>(`/api/farm/sales?status=POSTED&limit=50${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`), getNextPageParam: page => page.nextCursor ?? undefined, enabled: Boolean(workspaceId && userId), retry: false })
  const history = useInfiniteQuery({ queryKey: ['farm', workspaceId, userId, 'debt-payment-history'], initialPageParam: '' as string, queryFn: ({ pageParam }) => farmRequest<List>(`/api/farm/payments?limit=50${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`), getNextPageParam: page => page.nextCursor ?? undefined, enabled: Boolean(workspaceId && userId && tab === 'history'), retry: false })
  const sources: Array<Row & { sourceType: string; direction: string; sourceLabel: string; total: number; paid: number; counterparty: string }> = debtSources.flatMap(source => {
    const data = source.resource === 'purchases' ? purchases.data : source.resource === 'laborEntries' ? labor.data : source.resource === 'expenses' ? expenses.data : sales.data
    return (data?.pages.flatMap(page => page.items) ?? []).map(item => ({ ...item, sourceType: source.type, direction: source.direction, sourceLabel: source.label, total: Number(item.totalVnd ?? item.amountVnd ?? 0), paid: Number(item.paidVnd ?? item.receivedVnd ?? 0), counterparty: item.supplierNameSnapshot ?? item.workerNameSnapshot ?? item.payee ?? item.buyerNameSnapshot ?? item.workerName ?? '' }))
  })
  const pending = sources.filter(item => item.direction === tab && item.total > item.paid).sort((a, b) => String(a.dueDate ?? '9999-12-31').localeCompare(String(b.dueDate ?? '9999-12-31')))
  const tabError = purchases.error ?? labor.error ?? expenses.error ?? sales.error
  const submitPayment = async (event: React.FormEvent) => {
    event.preventDefault(); if (!paying) return; setError('')
    const amountVnd = Number(amount)
    if (!Number.isSafeInteger(amountVnd) || amountVnd <= 0 || amountVnd > Number(paying.total) - Number(paying.paid)) { setError('Nhập số tiền nguyên dương, không vượt số dư đang còn.'); return }
    setBusy(true)
    try {
      await farmRequest('/api/farm/payments', { method: 'POST', body: JSON.stringify({ sourceType: paying.sourceType, sourceId: paying.id, amountVnd, paidAt, method, note, requestId: crypto.randomUUID() }) })
      setPaying(null); setAmount(''); setNote(''); await client.invalidateQueries({ queryKey: ['farm'] })
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể lưu khoản thu chi.') }
    finally { setBusy(false) }
  }
  const pendingQueries = [purchases, labor, expenses, sales]
  const loading = pendingQueries.some(query => query.isPending)
  return <div className="space-y-4">
    <div className="rounded-2xl border border-blue-100 bg-blue-50 p-3 text-sm leading-6 text-blue-950"><b>Số dư công nợ hiện tại.</b> Nợ nhà cung cấp vật tư là số dư toàn hộ, không chia theo tỷ lệ dùng của từng vườn. Bộ lọc vườn không áp dụng cho công nợ vật tư.</div>
    <div className="flex gap-2 overflow-x-auto"><Toggle active={tab === 'OUT'} onClick={() => { setTab('OUT'); setPaying(null) }}>Phải trả</Toggle><Toggle active={tab === 'IN'} onClick={() => { setTab('IN'); setPaying(null) }}>Phải thu</Toggle><Toggle active={tab === 'history'} onClick={() => { setTab('history'); setPaying(null) }}>Lịch sử thu chi</Toggle></div>
    {tab === 'history' ? <HistoryList query={history} canManage={canManage} /> : <>
      <div className="grid grid-cols-2 gap-3"><Metric label={tab === 'IN' ? 'Còn phải thu' : 'Còn phải trả'} value={formatMoney(pending.reduce((sum, item) => sum + item.total - item.paid, 0))} tone={tab === 'IN' ? 'green' : 'amber'} /><Metric label="Chứng từ còn dư" value={pending.length} /></div>
      {tabError ? <div role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{tabError.message}</div> : loading ? <div className="rounded-2xl bg-white p-5 text-sm text-slate-500">Đang tải công nợ…</div> : pending.length ? <div className="space-y-3">{pending.map(item => <article key={`${item.sourceType}-${item.id}`} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-black">{item.counterparty || item.sourceLabel}</p><p className="mt-1 text-xs text-slate-500">{item.sourceLabel} · {item.id.slice(0, 10)} · {formatDate(item.purchasedAt ?? item.workedAt ?? item.incurredAt ?? item.soldAt)}{item.dueDate ? ` · Hạn ${formatDate(item.dueDate)}` : ''}</p></div><div className="text-right"><p className="font-black text-emerald-950">Còn {formatMoney(item.total - item.paid)}</p><p className="text-[11px] text-slate-500">Tổng {formatMoney(item.total)} · đã {formatMoney(item.paid)}</p></div></div>{item.dueDate && item.dueDate < new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()) ? <p className="mt-2 text-xs font-bold text-rose-700">Quá hạn</p> : null}{canWrite ? <button type="button" onClick={() => { setPaying(item); setAmount(String(item.total - item.paid)); setError('') }} className="mt-3 min-h-10 rounded-lg bg-emerald-900 px-4 text-xs font-bold text-white">{tab === 'IN' ? 'Ghi nhận đã thu' : 'Ghi nhận đã trả'}</button> : null}{paying?.id === item.id && paying.sourceType === item.sourceType ? <form onSubmit={submitPayment} className="mt-3 grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2"><label className="text-xs font-bold">Số tiền<input type="number" min="1" max={item.total - item.paid} step="1" required value={amount} onChange={event => setAmount(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border bg-white px-3 text-base" /></label><label className="text-xs font-bold">Ngày thu / trả<input type="date" required value={paidAt} onChange={event => setPaidAt(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border bg-white px-3 text-sm" /></label><label className="text-xs font-bold">Hình thức<select value={method} onChange={event => setMethod(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border bg-white px-3 text-sm"><option value="CASH">Tiền mặt</option><option value="BANK">Chuyển khoản</option><option value="OTHER">Khác</option></select></label><label className="text-xs font-bold">Ghi chú<input value={note} onChange={event => setNote(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border bg-white px-3 text-sm" /></label>{error ? <p role="alert" className="text-sm text-rose-700 sm:col-span-2">{error}</p> : null}<div className="flex gap-2 sm:col-span-2 sm:justify-end"><button type="button" onClick={() => setPaying(null)} className="min-h-10 flex-1 rounded-lg border px-3 text-sm font-bold sm:flex-none">Đóng</button><button disabled={busy} className="min-h-10 flex-1 rounded-lg bg-emerald-900 px-3 text-sm font-bold text-white disabled:opacity-50 sm:flex-none">{busy ? 'Đang lưu…' : 'Lưu giao dịch'}</button></div></form> : null}</article>)}{[purchases, labor, expenses, sales].some(query => query.hasNextPage) ? <button type="button" disabled={[purchases, labor, expenses, sales].some(query => query.isFetchingNextPage)} onClick={() => { const query = [purchases, labor, expenses, sales].find(item => item.hasNextPage && !item.isFetchingNextPage); if (query) void query.fetchNextPage() }} className="min-h-11 w-full rounded-xl border border-emerald-200 bg-white text-sm font-bold text-emerald-900">{[purchases, labor, expenses, sales].some(query => query.isFetchingNextPage) ? 'Đang tải…' : 'Tải thêm chứng từ'}</button> : null}</div> : <div className="rounded-2xl border border-dashed border-emerald-200 bg-white p-8 text-center text-sm text-slate-500">{[purchases, labor, expenses, sales].some(query => query.hasNextPage) ? <><p>Chưa có nợ trong trang đã tải.</p><button type="button" onClick={() => { const query = [purchases, labor, expenses, sales].find(item => item.hasNextPage); if (query) void query.fetchNextPage() }} className="mt-3 min-h-10 rounded-lg bg-emerald-900 px-4 text-sm font-bold text-white">Tải thêm chứng từ</button></> : 'Không có chứng từ còn nợ.'}</div>}
    </>}
  </div>
}

function HistoryList({ query, canManage }: { query: UseInfiniteQueryResult<InfiniteData<List, unknown>, Error>; canManage: boolean }) {
  const [busy, setBusy] = useState('')
  const client = useQueryClient()
  if (query.isPending) return <div className="rounded-2xl bg-white p-5 text-sm text-slate-500">Đang tải sổ thu chi…</div>
  if (query.error) return <div role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{query.error.message}</div>
  const rows = query.data?.pages.flatMap(page => page.items) ?? []
  return rows.length ? <div className="space-y-2">{rows.map(item => <article key={item.id} className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-bold">{item.direction === 'IN' ? 'Thu vào' : 'Chi ra'} · {item.counterpartyName || item.sourceType}</p><p className="mt-1 text-xs text-slate-500">{formatDate(item.paidAt)} · {item.sourceType} · {item.sourceId.slice(0, 10)}{item.reversalOf ? ` · Đảo ${item.reversalOf.slice(0, 8)}` : ''}</p></div><p className={`font-black ${Number(item.amountVnd) < 0 ? 'text-rose-700' : 'text-slate-900'}`}>{formatMoney(Math.abs(Number(item.amountVnd)))}</p></div>{canManage && !item.reversalOf && !item.reversedBy ? <button type="button" disabled={busy === item.id} onClick={async () => { const reason = window.prompt('Lý do đảo giao dịch:')?.trim(); if (!reason) return; setBusy(item.id); try { await farmRequest(`/api/farm/payments/${encodeURIComponent(item.id)}/reverse`, { method: 'POST', body: JSON.stringify({ reason, expectedVersion: item.version ?? 1, requestId: crypto.randomUUID() }) }); await client.invalidateQueries({ queryKey: ['farm'] }) } catch (error) { window.alert(error instanceof Error ? error.message : 'Không thể đảo giao dịch.') } finally { setBusy('') } }} className="mt-2 min-h-9 rounded-lg px-3 text-xs font-bold text-rose-700 hover:bg-rose-50">Đảo giao dịch</button> : null}</article>)}{query.hasNextPage ? <button type="button" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()} className="min-h-11 w-full rounded-xl border border-emerald-200 bg-white text-sm font-bold text-emerald-900">{query.isFetchingNextPage ? 'Đang tải…' : 'Xem giao dịch cũ hơn'}</button> : null}</div> : <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">Chưa có giao dịch.</div>
}

function Metric({ label, value, tone = 'green' }: { label: string; value: unknown; tone?: 'green' | 'amber' | 'rose' }) { const color = tone === 'rose' ? 'border-rose-200 bg-rose-50 text-rose-950' : tone === 'amber' ? 'border-amber-200 bg-amber-50 text-amber-950' : 'border-emerald-100 bg-white text-emerald-950'; return <div className={`min-w-0 rounded-2xl border p-4 shadow-sm ${color}`}><p className="text-xs font-semibold opacity-75">{label}</p><p className="mt-2 break-words text-xl font-black">{String(value)}</p></div> }
function Toggle({ active, onClick, children }: { active: boolean; onClick(): void; children: React.ReactNode }) { return <button type="button" onClick={onClick} className={`min-h-10 shrink-0 rounded-xl px-4 text-sm font-bold ${active ? 'bg-emerald-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>{children}</button> }
