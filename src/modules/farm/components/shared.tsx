'use client'
import Link from 'next/link'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Leaf, LogOut, RefreshCw, X } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import type { FarmAccess } from '../types'
import { farmRequest } from '../hooks/api'
import FarmAccessGate from './FarmAccessGate'
import FarmViewerCodeForm from './FarmViewerCodeForm'

type ConfirmOptions = { title: string; message: string; danger?: boolean; action?: string }
type NoticeContext = {
  toast: (message: string, error?: boolean) => void
  confirm: (options: ConfirmOptions) => Promise<boolean>
  userId: string
  readOnly: boolean
}
const Notices = createContext<NoticeContext | null>(null)
export function useFarmUI() {
  const value = useContext(Notices)
  if (!value) throw new Error('Missing FarmProvider')
  return value
}

export function Dialog({
  title,
  children,
  onClose,
  className = '',
}: {
  title: string
  children: React.ReactNode
  onClose: () => void
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const label = useRef(`farm-dialog-${Math.random().toString(36).slice(2)}`)
  useEffect(() => {
    const element = ref.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={`farm-dialog ${className}`}
      aria-labelledby={label.current}
      onCancel={(event) => {
        event.preventDefault()
        closeRef.current()
      }}
      onClick={(event) => {
        if (event.target === ref.current) closeRef.current()
      }}
    >
      <div className="dialog-content">
        <header className="dialog-header">
          <h2 id={label.current}>{title}</h2>
          <button className="icon-button" type="button" aria-label="Đóng" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function FarmProvider({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth()
  const queryClient = useQueryClient()
  const accessQuery = useQuery({
    queryKey: ['farm-access', user?.id ?? 'guest'],
    queryFn: () => farmRequest<{ access: FarmAccess | null }>('/api/farm/access'),
    enabled: !loading,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const access = accessQuery.data?.access
  const refetchAccess = accessQuery.refetch
  const readOnly = access?.mode === 'view'
  const [notice, setNotice] = useState<{ id: number; message: string; error: boolean } | null>(null)
  const [changingCode, setChangingCode] = useState(false)
  const [exiting, setExiting] = useState(false)
  const noticeId = useRef(0)
  const [question, setQuestion] = useState<
    (ConfirmOptions & { resolve: (result: boolean) => void }) | null
  >(null)
  const toast = useCallback((message: string, error = false) => {
    setNotice({ id: ++noticeId.current, message, error })
  }, [])
  const dismissNotice = useCallback(() => setNotice(null), [])
  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setQuestion({ ...options, resolve })),
    []
  )
  useEffect(() => {
    if (!access) return
    const id = access.userId
    return () => {
      queryClient.removeQueries({ queryKey: ['farm', id] })
    }
  }, [access?.userId, queryClient]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const expired = () => {
      void refetchAccess()
    }
    window.addEventListener('farm-access-expired', expired)
    return () => window.removeEventListener('farm-access-expired', expired)
  }, [refetchAccess])
  const recheck = async () => {
    await accessQuery.refetch()
  }
  const exit = async () => {
    if (exiting) return
    setExiting(true)
    try {
      if (readOnly) await farmRequest('/api/farm/access', { method: 'DELETE' })
      else await logout()
      queryClient.removeQueries({ queryKey: ['farm'] })
      await recheck()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Chưa thoát được phiên xem.', true)
    } finally {
      setExiting(false)
    }
  }
  const answer = (result: boolean) => {
    question?.resolve(result)
    setQuestion(null)
  }
  if (loading || accessQuery.isPending || exiting) return <Loading />
  if (accessQuery.isError)
    return <ErrorState error={accessQuery.error} retry={() => void recheck()} />
  if (!access) return <FarmAccessGate onEntered={recheck} hasAccount={Boolean(user)} />
  return (
    <Notices.Provider value={{ toast, confirm, userId: access.userId, readOnly }}>
      <div className="farm-account">
        <span>
          <Leaf size={17} /> Nhật ký nhà vườn
        </span>
        <div>
          <span>{readOnly ? 'Chỉ xem' : access.displayName}</span>
          {!readOnly ? (
            <button className="farm-change-code" onClick={() => setChangingCode(true)}>
              Đổi mã xem
            </button>
          ) : null}
          <button
            className="icon-button"
            aria-label={readOnly ? 'Thoát chế độ xem' : 'Đăng xuất'}
            onClick={() => void exit()}
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
      {children}
      {changingCode && !readOnly ? (
        <FarmViewerCodeForm onClose={() => setChangingCode(false)} />
      ) : null}
      {notice ? (
        <FarmToast
          key={notice.id}
          message={notice.message}
          error={notice.error}
          onDismiss={dismissNotice}
        />
      ) : null}
      {question ? (
        <Dialog title={question.title} onClose={() => answer(false)} className="confirm-dialog">
          <div className="dialog-body">
            <p>{question.message}</p>
          </div>
          <footer className="dialog-footer">
            <button className="btn" onClick={() => answer(false)}>
              Hủy
            </button>
            <button
              className={`btn ${question.danger ? 'danger' : 'primary'}`}
              autoFocus
              onClick={() => answer(true)}
            >
              {question.action ?? 'Xác nhận'}
            </button>
          </footer>
        </Dialog>
      ) : null}
    </Notices.Provider>
  )
}

function FarmToast({
  message,
  error,
  onDismiss,
}: {
  message: string
  error: boolean
  onDismiss: () => void
}) {
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLeaving(true), error ? 6500 : 3500)
    return () => clearTimeout(timer)
  }, [error])
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(onDismiss, 200)
    return () => clearTimeout(timer)
  }, [leaving, onDismiss])
  return (
    <div
      className={`farm-toast${error ? ' error' : ''}${leaving ? ' leaving' : ''}`}
      role={error ? 'alert' : 'status'}
    >
      <span className="farm-toast-message" title={message}>
        {message}
      </span>
      <button type="button" aria-label="Đóng thông báo" onClick={() => setLeaving(true)}>
        <X size={16} />
      </button>
    </div>
  )
}

export function Loading() {
  return (
    <div className="farm-loading" role="status" aria-label="Đang tải dữ liệu">
      <div />
      <div />
      <div />
      <span>Đang tải dữ liệu vườn…</span>
    </div>
  )
}
export function Empty({
  title,
  text,
  action,
}: {
  title: string
  text: string
  action?: React.ReactNode
}) {
  return (
    <div className="farm-empty">
      <Leaf size={30} />
      <h2>{title}</h2>
      <p>{text}</p>
      {action}
    </div>
  )
}
export function ErrorState({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <div className="farm-empty" role="alert">
      <h2>Chưa tải được dữ liệu</h2>
      <p>{error.message}</p>
      <button className="btn" onClick={retry}>
        <RefreshCw size={16} /> Thử lại
      </button>
      <Link href="/farm" className="btn">
        <ArrowLeft size={16} /> Danh sách vườn
      </Link>
    </div>
  )
}
export function Field({
  label,
  children,
  hint,
}: {
  label: string
  children: React.ReactNode
  hint?: string
}) {
  return (
    <label className="farm-field">
      <span>{label}</span>
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
  )
}
