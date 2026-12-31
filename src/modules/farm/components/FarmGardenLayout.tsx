'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Pencil } from 'lucide-react'
import type { Farm } from '../types'
import { farmRequest } from '../hooks/api'
import { ErrorState, Loading, useFarmUI } from './shared'
import { useFarms } from './FarmHome'
import { FarmForm } from './FarmForms'

const Garden = createContext<Farm | null>(null)
export function useGarden() {
  const value = useContext(Garden)
  if (!value) throw new Error('Missing garden')
  return value
}
export default function FarmGardenLayout({
  slug,
  children,
}: {
  slug: string
  children: React.ReactNode
}) {
  const farms = useFarms()
  const { userId, readOnly } = useFarmUI()
  const client = useQueryClient()
  const pathname = usePathname()
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const header = useRef<HTMLElement>(null)
  const summary = farms.data?.items.find((farm) => farm.slug === slug)
  const query = useQuery({
    queryKey: ['farm', userId, summary?.id, 'detail'],
    queryFn: () => farmRequest<{ item: Farm }>(`/api/farm/${summary!.id}`),
    enabled: Boolean(summary),
    retry: false,
    staleTime: 15000,
  })
  useEffect(() => {
    if (!header.current || !container.current) return
    const element = header.current
    const update = () =>
      container.current?.style.setProperty(
        '--farm-table-top',
        `${element.getBoundingClientRect().height}px`
      )
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [query.data?.item.id])
  if (farms.isPending || (summary && query.isPending)) return <Loading />
  if (farms.isError || query.isError)
    return (
      <ErrorState
        error={(farms.error ?? query.error)!}
        retry={() => {
          void farms.refetch()
          if (summary) void query.refetch()
        }}
      />
    )
  if (!summary || !query.data)
    return (
      <div className="page-body">
        <ErrorState
          error={new Error('Không tìm thấy vườn hoặc tài khoản chưa được cấp quyền truy cập.')}
          retry={() => void farms.refetch()}
        />
      </div>
    )
  const farm = query.data.item
  return (
    <Garden.Provider value={farm}>
      <div ref={container}>
        <header ref={header} className="farm-sticky-header">
          <div className="farm-garden-heading">
            <Link className="icon-button" href="/farm" aria-label="Quay lại danh sách vườn">
              <ArrowLeft size={21} />
            </Link>
            <div>
              <h1>{farm.name}</h1>
              {!farm.isActive ? (
                <span className="farm-badge">Vườn đã lưu trữ</span>
              ) : farm.description ? (
                <p className="muted">{farm.description}</p>
              ) : null}
            </div>
            {!readOnly ? (
              <button
                className="icon-button"
                aria-label="Chỉnh sửa thông tin vườn"
                onClick={() => setEditing(true)}
              >
                <Pencil size={19} />
              </button>
            ) : null}
          </div>
          <nav className="farm-tabs" aria-label="Quản lý vườn">
            <Link
              href={`/farm/${farm.slug}/cham-soc`}
              aria-current={pathname.endsWith('/cham-soc') ? 'page' : undefined}
            >
              Chăm sóc
            </Link>
            <Link
              href={`/farm/${farm.slug}/vat-tu`}
              aria-current={pathname.endsWith('/vat-tu') ? 'page' : undefined}
            >
              Vật tư NN
            </Link>
          </nav>
        </header>
        {children}
        {editing && !readOnly ? (
          <FarmForm
            id={farm.id}
            initial={farm}
            onClose={() => setEditing(false)}
            onSaved={async (next) => {
              client.setQueryData(['farm', userId, farm.id, 'detail'], { item: next })
              await client.invalidateQueries({ queryKey: ['farm', userId, 'list'] })
              if (next.slug !== slug)
                router.replace(
                  `/farm/${next.slug}/${pathname.endsWith('/cham-soc') ? 'cham-soc' : 'vat-tu'}`
                )
            }}
          />
        ) : null}
      </div>
    </Garden.Provider>
  )
}
