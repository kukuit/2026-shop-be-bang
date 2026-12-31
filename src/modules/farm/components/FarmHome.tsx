'use client'
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link'
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, Leaf, Pencil, Plus, RefreshCw } from 'lucide-react'
import { currency } from '../domain'
import { farmRequest } from '../hooks/api'
import type { Farm, FarmCardData } from '../types'
import { Empty, ErrorState, Loading, useFarmUI } from './shared'
import { FarmForm } from './FarmForms'

export function useFarms(initialize = false) {
  const { userId, readOnly } = useFarmUI()
  return useQuery({
    queryKey: ['farm', userId, 'list'],
    queryFn: async () => {
      if (initialize && !readOnly) await farmRequest('/api/farm/bootstrap', { method: 'POST' })
      return farmRequest<{ items: FarmCardData[] }>('/api/farm')
    },
    retry: false,
    staleTime: 15000,
  })
}
export default function FarmHome() {
  const query = useFarms(true)
  const client = useQueryClient()
  const { toast, userId, readOnly } = useFarmUI()
  const [form, setForm] = useState<{ id: string; initial?: Farm } | null>(null)
  const [reserving, setReserving] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const add = async () => {
    if (reserving) return
    setReserving(true)
    try {
      const draft = await farmRequest<{ id: string }>('/api/farm/drafts', { method: 'POST' })
      setForm({ id: draft.id })
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Chưa mở được form.', true)
    } finally {
      setReserving(false)
    }
  }
  const items = query.data?.items.filter((farm) => showArchived || farm.isActive)
  return (
    <main className="page-body">
      <header className="page-heading">
        <div>
          <h1>Quản lý vườn</h1>
          <p>Chọn vườn để quản lý.</p>
        </div>
        {!readOnly ? (
          <button
            className="btn primary"
            disabled={reserving || query.isPending || query.isError}
            onClick={() => void add()}
          >
            <Plus size={18} /> Thêm vườn
          </button>
        ) : null}
      </header>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 12,
            }}
          >
            <label className="checkbox">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(event) => setShowArchived(event.target.checked)}
              />
              Hiện cả vườn lưu trữ
            </label>
            <button
              className="icon-button"
              disabled={query.isFetching}
              aria-label="Tải lại danh sách vườn"
              onClick={() => void query.refetch()}
            >
              <RefreshCw size={17} />
            </button>
          </div>
          {items?.length ? (
            <div className="farm-grid">
              {items.map((farm) => (
                <article
                  key={farm.id}
                  className={`farm-card ${farm.isActive ? '' : 'farm-inactive'}`}
                >
                  <Link href={`/farm/${farm.slug}/cham-soc`}>
                    <div className="farm-card-cover">
                      {farm.image ? (
                        <img
                          loading="lazy"
                          src={`${farm.image.url}?size=thumb`}
                          alt={`Ảnh ${farm.name}`}
                        />
                      ) : (
                        <Leaf size={44} strokeWidth={1.4} />
                      )}
                    </div>
                    <div className="farm-card-body">
                      <h2>{farm.name}</h2>
                      {!farm.isActive ? <span className="farm-badge">Đã lưu trữ</span> : null}
                      {farm.description ? (
                        <p>
                          {farm.description.length > 100
                            ? `${farm.description.slice(0, 100)}…`
                            : farm.description}
                        </p>
                      ) : null}
                      <dl>
                        <div>
                          <dt className="muted">Chi phí vật tư</dt>
                          <dd>{currency(farm.totalAmount)}</dd>
                        </div>
                        <div>
                          <dt className="muted">Chăm sóc chưa xong</dt>
                          <dd>{farm.pendingCare}</dd>
                        </div>
                      </dl>
                    </div>
                    <ArrowUpRight className="farm-card-arrow" size={18} />
                  </Link>
                  {!readOnly ? (
                    <button
                      className="farm-card-edit icon-button"
                      aria-label={`Chỉnh sửa ${farm.name}`}
                      onClick={() => setForm({ id: farm.id, initial: farm })}
                    >
                      <Pencil size={17} />
                    </button>
                  ) : null}
                </article>
              ))}
            </div>
          ) : (
            <Empty
              title="Chưa có vườn đang hoạt động"
              text="Thêm vườn hoặc bật hiển thị vườn lưu trữ."
              action={
                !readOnly ? (
                  <button className="btn primary" onClick={() => void add()}>
                    <Plus size={17} /> Thêm vườn
                  </button>
                ) : undefined
              }
            />
          )}
        </>
      )}
      {form && !readOnly ? (
        <FarmForm
          id={form.id}
          initial={form.initial}
          onClose={() => setForm(null)}
          onSaved={async () => {
            await client.invalidateQueries({ queryKey: ['farm', userId] })
          }}
        />
      ) : null}
    </main>
  )
}
