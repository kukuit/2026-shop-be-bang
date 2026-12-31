'use client'
import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, RefreshCw } from 'lucide-react'
import {
  CARE_LABELS,
  PAYMENT_LABELS,
  type FarmCare,
  type FarmCareStatus,
  type FarmMaterial,
  type MaterialSummary,
} from '../types'
import { currency, formatDate, isOverdue, todayVietnam } from '../domain'
import { farmRequest } from '../hooks/api'
import { Empty, ErrorState, Field, Loading, useFarmUI } from './shared'
import { useGarden } from './FarmGardenLayout'
import { RecordForm } from './FarmForms'
import { Thumbnails } from './FarmImages'

interface Response {
  items: (FarmMaterial | FarmCare)[]
  summary: MaterialSummary & {
    planned: number
    inProgress: number
    completed: number
    overdue: number
    totalCost: number
  }
  suppliers?: string[]
  today?: string
}
export default function FarmRecords({ kind }: { kind: 'materials' | 'care' }) {
  const farm = useGarden()
  const { userId, toast, confirm, readOnly } = useFarmUI()
  const client = useQueryClient()
  const [filters, setFilters] = useState({ status: '', from: '', to: '' })
  const [form, setForm] = useState<{ initial?: FarmMaterial | FarmCare } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [today, setToday] = useState(todayVietnam())
  useEffect(() => {
    const timer = setInterval(() => setToday(todayVietnam()), 30000)
    return () => clearInterval(timer)
  }, [])
  const query = useQuery({
    queryKey: ['farm', userId, farm.id, kind, filters, today],
    queryFn: () =>
      farmRequest<Response>(`/api/farm/${farm.id}/${kind}?${new URLSearchParams(filters)}`),
    retry: false,
  })
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['farm', userId, farm.id] }),
      client.invalidateQueries({ queryKey: ['farm', userId, 'list'] }),
    ])
  }
  const remove = async (record: FarmMaterial | FarmCare) => {
    if (
      busyId ||
      !(await confirm({
        title: 'Xóa bản ghi?',
        message: `“${record.content.slice(0, 120)}” sẽ được xóa cùng các ảnh đính kèm. Thao tác này không thể hoàn tác.`,
        danger: true,
        action: 'Xóa bản ghi',
      }))
    )
      return
    setBusyId(record.id)
    try {
      const result = await farmRequest<{ cleanupPending?: boolean }>(
        `/api/farm/${farm.id}/${kind}/${record.id}`,
        { method: 'DELETE', body: JSON.stringify({ version: record.version }) }
      )
      await refresh()
      toast(result.cleanupPending ? 'Đã xóa bản ghi. Ảnh đang chờ dọn lại.' : 'Đã xóa bản ghi.')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Xóa thất bại.', true)
      await refresh()
    } finally {
      setBusyId(null)
    }
  }
  const status = async (record: FarmCare, next: FarmCareStatus) => {
    if (busyId || next === record.status) return
    const reopen = record.status === 'COMPLETED' && next !== 'COMPLETED'
    if (
      reopen &&
      !(await confirm({
        title: 'Mở lại công việc?',
        message: 'Ngày hoàn thành sẽ được xóa.',
        action: 'Mở lại',
      }))
    )
      return
    setBusyId(record.id)
    try {
      await farmRequest(`/api/farm/${farm.id}/care/${record.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ version: record.version, status: next, confirmReopen: reopen }),
      })
      await refresh()
      toast('Đã cập nhật tình trạng chăm sóc.')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Cập nhật thất bại.', true)
      await refresh()
    } finally {
      setBusyId(null)
    }
  }
  const actions = (record: FarmMaterial | FarmCare) =>
    readOnly ? null : (
      <div className="farm-row-actions">
        <button
          type="button"
          disabled={Boolean(busyId)}
          onClick={() => setForm({ initial: record })}
          aria-label={`Sửa ${record.content}`}
        >
          Sửa
        </button>
        <button
          type="button"
          className="delete"
          disabled={Boolean(busyId)}
          onClick={() => void remove(record)}
          aria-label={`Xóa ${record.content}`}
        >
          {busyId === record.id ? 'Đợi…' : 'Xóa'}
        </button>
      </div>
    )
  const careStatus = (record: FarmCare) => (
    <div>
      {readOnly ? (
        <span className={`farm-badge ${record.status}`}>{CARE_LABELS[record.status]}</span>
      ) : (
        <select
          aria-label={`Tình trạng: ${record.content}`}
          className={`care-status ${record.status}`}
          value={record.status}
          disabled={Boolean(busyId)}
          onChange={(event) => void status(record, event.target.value as FarmCareStatus)}
        >
          {Object.entries(CARE_LABELS).map(([value, label]) => (
            <option value={value} key={value}>
              {label}
            </option>
          ))}
        </select>
      )}
      {isOverdue(record, today) ? <span className="farm-badge overdue">Quá hạn</span> : null}
    </div>
  )
  const materialBadge = (record: FarmMaterial) => (
    <div>
      <span className={`farm-badge ${record.paymentStatus}`}>
        {PAYMENT_LABELS[record.paymentStatus]}
      </span>
      {record.paymentStatus === 'PARTIAL' ? (
        <small className="muted" style={{ display: 'block', marginTop: 6 }}>
          Đã trả {currency(record.paidAmount ?? 0)}
          <br />
          Còn {currency(record.amount - (record.paidAmount ?? 0))}
        </small>
      ) : null}
    </div>
  )
  const addButton = readOnly ? undefined : (
    <button
      type="button"
      className="btn primary"
      disabled={Boolean(busyId) || query.isPending || query.isError}
      onClick={() => setForm({})}
    >
      <Plus size={18} />
      Thêm {kind === 'materials' ? 'vật tư' : 'chăm sóc'}
    </button>
  )
  const changeFilter = (key: keyof typeof filters, value: string) =>
    setFilters((previous) => ({ ...previous, [key]: value }))
  const summary = query.data?.summary
  return (
    <main className="page-body" key={farm.id}>
      <h2 style={{ marginBottom: 14 }}>
        {kind === 'materials' ? 'Vật tư nông nghiệp' : 'Lịch & nhật ký chăm sóc'}
      </h2>
      <div className="farm-filters">
        <Field label={kind === 'materials' ? 'Thanh toán' : 'Tình trạng'}>
          <select
            value={filters.status}
            onChange={(event) => changeFilter('status', event.target.value)}
          >
            <option value="">Tất cả trạng thái</option>
            {Object.entries(
              kind === 'materials' ? PAYMENT_LABELS : { ...CARE_LABELS, OVERDUE: 'Quá hạn' }
            ).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {kind === 'materials' ? (
          <>
            <div className="date-field">
              <Field label="Từ ngày mua">
                <input
                  type="date"
                  value={filters.from}
                  max={filters.to || undefined}
                  onChange={(event) => changeFilter('from', event.target.value)}
                />
              </Field>
            </div>
            <div className="date-field">
              <Field label="Đến ngày mua">
                <input
                  type="date"
                  value={filters.to}
                  min={filters.from || undefined}
                  onChange={(event) => changeFilter('to', event.target.value)}
                />
              </Field>
            </div>
          </>
        ) : null}
        {Object.values(filters).some(Boolean) ? (
          <button
            className="filter-clear"
            onClick={() => setFilters({ status: '', from: '', to: '' })}
          >
            Xóa bộ lọc
          </button>
        ) : null}
        <button
          className="icon-button"
          aria-label="Tải lại dữ liệu"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          <RefreshCw size={17} />
        </button>
        <div className="filter-add">{addButton}</div>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          {summary ? (
            <>
              <dl className="farm-summary">
                {kind === 'materials' ? (
                  <>
                    <Summary label="Tổng chi phí" value={currency(summary.totalAmount)} />
                    <Summary
                      label="Đã thanh toán"
                      value={currency(summary.totalPaid)}
                      color="green"
                    />
                    <Summary
                      label="Còn phải trả đã xác nhận"
                      value={currency(summary.totalDebt)}
                      color="warning"
                    />
                    <Summary
                      label="Chưa xác nhận thanh toán"
                      value={currency(summary.totalUnknown)}
                    />
                    <Summary label="Số lần mua" value={String(summary.count)} />
                  </>
                ) : (
                  <>
                    <Summary label="Dự kiến" value={String(summary.planned)} />
                    <Summary label="Đang làm" value={String(summary.inProgress)} />
                    <Summary
                      label="Đã hoàn thành"
                      value={String(summary.completed)}
                      color="green"
                    />
                    <Summary
                      label="Quá hạn"
                      value={String(summary.overdue)}
                      color={summary.overdue ? 'warning' : ''}
                    />
                    <Summary label="Chi phí chăm sóc" value={currency(summary.totalCost ?? 0)} />
                  </>
                )}
              </dl>
              <p className="summary-scope">
                Tổng hợp theo bộ lọc hiện tại{query.isFetching ? ' · Đang cập nhật…' : ''}.
              </p>
            </>
          ) : null}
          {!query.data?.items.length ? (
            <Empty
              title={
                filters.status || filters.from || filters.to
                  ? 'Không có bản ghi phù hợp'
                  : `Chưa có ${kind === 'materials' ? 'vật tư' : 'lịch chăm sóc'}`
              }
              text="Thêm bản ghi mới hoặc thay đổi bộ lọc để xem dữ liệu."
              action={addButton}
            />
          ) : (
            <>
              <div className="farm-table-wrap">
                <table className="farm-table">
                  <thead>
                    <tr>
                      {kind === 'materials' ? (
                        <>
                          <th>Ngày mua</th>
                          <th className="content-col">Tên vật tư</th>
                          <th style={{ textAlign: 'right' }}>Số tiền</th>
                          <th className="image-col">Hình ảnh</th>
                          <th>Thanh toán</th>
                          <th>Ghi chú</th>
                          <th>Cửa hàng VTNN</th>
                        </>
                      ) : (
                        <>
                          <th>Ngày dự kiến</th>
                          <th className="content-col">Nội dung chăm sóc</th>
                          <th style={{ textAlign: 'right' }}>Chi phí</th>
                          <th>Tình trạng</th>
                          <th>Ghi chú</th>
                          <th className="image-col">Hình ảnh</th>
                          <th>Ngày hoàn thành</th>
                        </>
                      )}
                      {!readOnly ? <th className="action-col">Thao tác</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {query.data.items.map((record) =>
                      kind === 'materials' && 'amount' in record ? (
                        <tr key={record.id}>
                          <td>{formatDate(record.purchaseDate)}</td>
                          <td className="pre-wrap">{record.content}</td>
                          <td className="money">{currency(record.amount)}</td>
                          <td>
                            <Thumbnails images={record.images} />
                          </td>
                          <td>{materialBadge(record)}</td>
                          <td className="pre-wrap muted">{record.note || '—'}</td>
                          <td>{record.supplier || '—'}</td>
                          {!readOnly ? <td>{actions(record)}</td> : null}
                        </tr>
                      ) : 'scheduledDate' in record ? (
                        <tr key={record.id}>
                          <td>{formatDate(record.scheduledDate)}</td>
                          <td className="pre-wrap">{record.content}</td>
                          <td className="money">{record.cost ? currency(record.cost) : '—'}</td>
                          <td>{careStatus(record)}</td>
                          <td className="pre-wrap muted">{record.note || '—'}</td>
                          <td>
                            <Thumbnails images={record.images} />
                          </td>
                          <td>{formatDate(record.completedDate)}</td>
                          {!readOnly ? <td>{actions(record)}</td> : null}
                        </tr>
                      ) : null
                    )}
                  </tbody>
                  {kind === 'materials' ? (
                    <tfoot>
                      <tr>
                        <td colSpan={2}>Tổng ({summary?.count} lần mua)</td>
                        <td className="money">{currency(summary?.totalAmount ?? 0)}</td>
                        <td colSpan={readOnly ? 4 : 5} />
                      </tr>
                    </tfoot>
                  ) : null}
                </table>
              </div>
              <div className="farm-mobile-records">
                {query.data.items.map((record) => (
                  <article key={record.id} className="farm-record-card">
                    <header>
                      <span className="muted">
                        {formatDate(
                          'purchaseDate' in record ? record.purchaseDate : record.scheduledDate
                        )}
                      </span>
                      {'paymentStatus' in record ? materialBadge(record) : careStatus(record)}
                    </header>
                    <p className="pre-wrap">{record.content}</p>
                    {'amount' in record ? (
                      <p style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                        <span className="muted">{record.supplier || 'Chưa ghi cửa hàng'}</span>
                        <strong className="money">{currency(record.amount)}</strong>
                      </p>
                    ) : record.completedDate ? (
                      <p className="muted">Hoàn thành: {formatDate(record.completedDate)}</p>
                    ) : null}
                    {'scheduledDate' in record && (record.cost ?? 0) > 0 ? (
                      <p style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                        <span className="muted">Chi phí chăm sóc</span>
                        <strong className="money">{currency(record.cost)}</strong>
                      </p>
                    ) : null}
                    {record.images.length ? <Thumbnails images={record.images} /> : null}
                    {record.note ? <p className="muted pre-wrap">{record.note}</p> : null}
                    {!readOnly ? (
                      <footer>
                        <span />
                        {actions(record)}
                      </footer>
                    ) : null}
                  </article>
                ))}
                {kind === 'materials' ? (
                  <p className="money" style={{ padding: 12 }}>
                    Tổng: {currency(summary?.totalAmount ?? 0)}
                  </p>
                ) : null}
              </div>
            </>
          )}
        </>
      )}
      {!readOnly ? <div className="farm-mobile-add">{addButton}</div> : null}
      {form && !readOnly ? (
        <RecordForm
          farm={farm}
          kind={kind}
          initial={form.initial}
          suppliers={query.data?.suppliers}
          onClose={() => setForm(null)}
          onSaved={refresh}
        />
      ) : null}
    </main>
  )
}
function Summary({ label, value, color = '' }: { label: string; value: string; color?: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={color}>{value}</dd>
    </div>
  )
}
