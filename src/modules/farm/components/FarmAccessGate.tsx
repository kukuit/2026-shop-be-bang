'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Leaf } from 'lucide-react'
import LoginModal from '@/components/auth/LoginModal'
import { farmRequest } from '../hooks/api'

export default function FarmAccessGate({
  onEntered,
  hasAccount,
}: {
  onEntered: () => Promise<void>
  hasAccount: boolean
}) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loginOpen, setLoginOpen] = useState(false)
  const openLogin = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await farmRequest('/api/farm/access', { method: 'DELETE' })
      if (hasAccount) await onEntered()
      else setLoginOpen(true)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Chưa mở được đăng nhập.')
    } finally {
      setBusy(false)
    }
  }
  const enter = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await farmRequest('/api/farm/access', { method: 'POST', body: JSON.stringify({ code }) })
      setCode('')
      await onEntered()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Chưa vào xem được. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="farm-access">
      <Leaf size={36} />
      <h1>Quản lý vườn</h1>
      <p>Nhập mã để xem số liệu hoặc đăng nhập để quản lý.</p>
      <form className="farm-code-form" onSubmit={enter}>
        <label className="farm-field">
          <span>Mã vào xem (4 số)</span>
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            minLength={4}
            autoComplete="off"
            required
            value={code}
            disabled={busy}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 4))}
          />
        </label>
        {error ? (
          <p className="farm-form-error" role="alert">
            {error}
          </p>
        ) : null}
        <button className="btn primary" disabled={busy || code.length !== 4} type="submit">
          {busy ? 'Đang kiểm tra…' : 'Vào xem số liệu'}
        </button>
        <small className="muted">Vào bằng mã chỉ được xem, không thể chỉnh sửa.</small>
      </form>
      <button className="btn" disabled={busy} onClick={() => void openLogin()}>
        Đăng nhập tài khoản quản lý
      </button>
      <Link className="muted" href="/">
        Về trang chủ
      </Link>
      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
    </main>
  )
}
