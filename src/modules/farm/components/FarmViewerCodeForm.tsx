'use client'
import { useState } from 'react'
import { farmRequest } from '../hooks/api'
import { Dialog, Field, useFarmUI } from './shared'

export default function FarmViewerCodeForm({ onClose }: { onClose: () => void }) {
  const { toast } = useFarmUI()
  const [code, setCode] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (code !== confirmation) {
      setError('Hai mã chưa trùng nhau.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await farmRequest('/api/farm/access', { method: 'PATCH', body: JSON.stringify({ code }) })
      toast('Đã đổi mã xem. Các phiên xem cũ cần nhập lại mã.')
      onClose()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Chưa đổi được mã.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      title="Đổi mã xem vườn"
      onClose={() => {
        if (!busy) onClose()
      }}
      className="confirm-dialog"
    >
      <form className="farm-form" onSubmit={submit}>
        <div className="dialog-body">
          <fieldset className="farm-form-fields" disabled={busy}>
            <Field label="Mã mới (4 số)">
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                pattern="[0-9]{4}"
                minLength={4}
                maxLength={4}
                required
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 4))}
              />
            </Field>
            <Field label="Nhập lại mã mới">
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                pattern="[0-9]{4}"
                minLength={4}
                maxLength={4}
                required
                value={confirmation}
                onChange={(event) =>
                  setConfirmation(event.target.value.replace(/\D/g, '').slice(0, 4))
                }
              />
            </Field>
            <p className="muted">
              Đổi mã sẽ kết thúc các phiên xem bằng mã cũ. Người xem cần nhập lại mã mới.
            </p>
            {error ? (
              <p className="farm-form-error" role="alert">
                {error}
              </p>
            ) : null}
          </fieldset>
        </div>
        <footer className="dialog-footer">
          <button className="btn" type="button" disabled={busy} onClick={onClose}>
            Hủy
          </button>
          <button
            className="btn primary"
            type="submit"
            disabled={busy || code.length !== 4 || confirmation.length !== 4}
          >
            {busy ? 'Đang lưu…' : 'Lưu mã mới'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
