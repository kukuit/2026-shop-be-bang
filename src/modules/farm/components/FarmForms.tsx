'use client'
import { useRef, useState } from 'react'
import { farmRequest } from '../hooks/api'
import { slugify, todayVietnam } from '../domain'
import { careSchema, farmSchema, materialSchema } from '../schemas'
import type { Farm, FarmCare, FarmMaterial } from '../types'
import { CARE_LABELS, PAYMENT_LABELS } from '../types'
import { Dialog, Field, useFarmUI } from './shared'
import { FarmMultiImageUpload, useImageDraft } from './FarmImages'

export function FarmForm({
  initial,
  id,
  onClose,
  onSaved,
}: {
  initial?: Farm
  id: string
  onClose: () => void
  onSaved: (farm: Farm) => Promise<void>
}) {
  const { toast, confirm } = useFarmUI()
  const initialValues = {
    id,
    version: initial?.version,
    name: initial?.name ?? '',
    slug: initial?.slug ?? '',
    description: initial?.description ?? '',
    isActive: initial?.isActive ?? true,
  }
  const [values, setValues] = useState(initialValues)
  const [slugEdited, setSlugEdited] = useState(Boolean(initial))
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const [error, setError] = useState('')
  const draft = useImageDraft(id, id, 'cover', initial?.image ? [initial.image] : [])
  const dirty = JSON.stringify(values) !== JSON.stringify(initialValues) || draft.dirty
  const close = async () => {
    if (busy || draft.busy) {
      toast('Vui lòng đợi thao tác hiện tại hoàn tất.', true)
      return
    }
    if (
      dirty &&
      !(await confirm({
        title: 'Bỏ thay đổi chưa lưu?',
        message: 'Thông tin vừa nhập và ảnh mới sẽ được bỏ.',
        danger: true,
        action: 'Bỏ thay đổi',
      }))
    )
      return
    await draft.cleanup()
    onClose()
  }
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (submitting.current || draft.busy || draft.hasErrors) return
    const parsed = farmSchema.safeParse({ ...values, imageIds: draft.imageIds })
    if (!parsed.success) {
      setError(parsed.error.issues[0].message)
      return
    }
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      const result = await farmRequest<{ item: Farm; cleanupPending?: boolean }>(
        `/api/farm${initial ? `/${id}` : ''}`,
        { method: initial ? 'PATCH' : 'POST', body: JSON.stringify(parsed.data) }
      )
      draft.commit()
      await onSaved(result.item)
      toast(
        result.cleanupPending
          ? 'Đã lưu vườn. Ảnh cũ đã được xếp hàng dọn lại.'
          : 'Đã lưu thông tin vườn.'
      )
      onClose()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể lưu vườn.'
      setError(message)
      toast(message, true)
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }
  return (
    <Dialog title={initial ? 'Chỉnh sửa vườn' : 'Thêm vườn'} onClose={() => void close()}>
      <form className="farm-form" onSubmit={submit}>
        <div className="dialog-body">
          <fieldset disabled={busy} className="farm-form-fields">
            <Field label="Tên vườn *">
              <input
                autoFocus
                required
                maxLength={160}
                value={values.name}
                onChange={(event) => {
                  const name = event.target.value
                  setValues((previous) => ({
                    ...previous,
                    name,
                    ...(!slugEdited ? { slug: slugify(name) } : {}),
                  }))
                }}
              />
            </Field>
            <Field
              label="Đường dẫn (slug) *"
              hint="Duy nhất trong hệ thống. Chỉ chữ thường, số và dấu gạch ngang."
            >
              <input
                required
                maxLength={100}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                value={values.slug}
                onChange={(event) => {
                  setSlugEdited(true)
                  setValues((previous) => ({ ...previous, slug: event.target.value }))
                }}
              />
            </Field>
            <FarmMultiImageUpload draft={draft} max={1} />
            <Field label="Mô tả">
              <textarea
                rows={3}
                maxLength={5000}
                value={values.description}
                onChange={(event) =>
                  setValues((previous) => ({ ...previous, description: event.target.value }))
                }
              />
            </Field>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={values.isActive}
                onChange={(event) =>
                  setValues((previous) => ({ ...previous, isActive: event.target.checked }))
                }
              />
              Vườn đang hoạt động
            </label>
            <p className="muted">
              Tắt hoạt động để lưu trữ vườn. Vật tư và chăm sóc vẫn được giữ nguyên.
            </p>
            {error ? (
              <p className="farm-form-error" role="alert">
                {error}
              </p>
            ) : null}
          </fieldset>
        </div>
        <footer className="dialog-footer">
          <button
            type="button"
            className="btn"
            disabled={busy || draft.busy}
            onClick={() => void close()}
          >
            Hủy
          </button>
          <button
            className="btn primary"
            type="submit"
            disabled={busy || draft.busy || draft.hasErrors}
          >
            {busy ? 'Đang lưu…' : 'Lưu vườn'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}

export function RecordForm({
  farm,
  kind,
  initial,
  suppliers = [],
  onClose,
  onSaved,
}: {
  farm: Farm
  kind: 'materials' | 'care'
  initial?: FarmMaterial | FarmCare
  suppliers?: string[]
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const { toast, confirm } = useFarmUI()
  const [id] = useState(() => initial?.id ?? crypto.randomUUID())
  const material = initial && 'amount' in initial ? initial : undefined
  const care = initial && 'scheduledDate' in initial ? initial : undefined
  const initialValues = {
    content: initial?.content ?? '',
    note: initial?.note ?? '',
    purchaseDate: material?.purchaseDate ?? todayVietnam(),
    amount: material ? String(material.amount) : '',
    supplier: material?.supplier ?? '',
    paymentStatus: material?.paymentStatus ?? 'UNKNOWN',
    paidAmount:
      material?.paidAmount === null || material?.paidAmount === undefined
        ? ''
        : String(material.paidAmount),
    scheduledDate: care?.scheduledDate ?? todayVietnam(),
    cost: care?.cost ? String(care.cost) : '',
    status: care?.status ?? 'PLANNED',
    completedDate: care?.completedDate ?? todayVietnam(),
  }
  const [values, setValues] = useState(initialValues)
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const [error, setError] = useState('')
  const draft = useImageDraft(farm.id, id, kind, initial?.images)
  const change = (key: keyof typeof values, value: string) =>
    setValues((previous) => ({ ...previous, [key]: value }))
  const close = async () => {
    if (busy || draft.busy) {
      toast('Vui lòng đợi lưu hoặc tải ảnh hoàn tất.', true)
      return
    }
    if (
      (JSON.stringify(values) !== JSON.stringify(initialValues) || draft.dirty) &&
      !(await confirm({
        title: 'Bỏ thay đổi chưa lưu?',
        message: 'Nội dung đang nhập và ảnh mới sẽ được bỏ.',
        danger: true,
        action: 'Bỏ thay đổi',
      }))
    )
      return
    await draft.cleanup()
    onClose()
  }
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (submitting.current || draft.busy || draft.hasErrors) return
    const shared = {
      id,
      version: initial?.version,
      content: values.content,
      note: values.note,
      imageIds: draft.imageIds,
    }
    const input =
      kind === 'materials'
        ? {
            ...shared,
            purchaseDate: values.purchaseDate,
            amount: values.amount === '' ? NaN : Number(values.amount),
            supplier: values.supplier,
            paymentStatus: values.paymentStatus,
            paidAmount: values.paidAmount === '' ? null : Number(values.paidAmount),
          }
        : {
            ...shared,
            scheduledDate: values.scheduledDate,
            cost: values.cost === '' ? 0 : Number(values.cost),
            status: values.status,
            completedDate: values.status === 'COMPLETED' ? values.completedDate || null : null,
            confirmReopen: true,
          }
    const parsed = (kind === 'materials' ? materialSchema : careSchema).safeParse(input)
    if (!parsed.success) {
      setError(parsed.error.issues[0].message)
      return
    }
    if (
      care?.status === 'COMPLETED' &&
      values.status !== 'COMPLETED' &&
      !(await confirm({
        title: 'Mở lại công việc?',
        message: 'Ngày hoàn thành sẽ được xóa. Bạn có thể cập nhật lại sau.',
        action: 'Mở lại',
      }))
    )
      return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      const result = await farmRequest<{ cleanupPending?: boolean }>(
        `/api/farm/${farm.id}/${kind}${initial ? `/${id}` : ''}`,
        { method: initial ? 'PATCH' : 'POST', body: JSON.stringify(parsed.data) }
      )
      draft.commit()
      await onSaved()
      toast(
        result.cleanupPending
          ? 'Đã lưu. Ảnh cũ đã được xếp hàng dọn lại.'
          : `Đã lưu ${kind === 'materials' ? 'vật tư' : 'chăm sóc'}.`
      )
      onClose()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Chưa lưu được dữ liệu.'
      setError(message)
      toast(message, true)
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }
  return (
    <Dialog
      title={`${initial ? 'Chỉnh sửa' : 'Thêm'} ${kind === 'materials' ? 'vật tư nông nghiệp' : 'chăm sóc'}`}
      onClose={() => void close()}
    >
      <form className="farm-form" onSubmit={submit}>
        <div className="dialog-body">
          <fieldset className="farm-form-fields" disabled={busy}>
            {kind === 'materials' ? (
              <>
                <Field label="Ngày mua *">
                  <input
                    type="date"
                    required
                    value={values.purchaseDate}
                    onChange={(event) => change('purchaseDate', event.target.value)}
                  />
                </Field>
                <Field label="Nội dung mua vật tư *">
                  <textarea
                    autoFocus
                    required
                    rows={4}
                    maxLength={5000}
                    placeholder={'16 MKP (90k)\n8 Lân86 (120k)\n5 thuốc cỏ (110k)'}
                    value={values.content}
                    onChange={(event) => change('content', event.target.value)}
                  />
                </Field>
                <Field
                  label="Tổng số tiền (VNĐ) *"
                  hint="Nhập số nguyên VNĐ, ví dụ 2950000. Không tự tính từ nội dung mua."
                >
                  <input
                    required
                    type="number"
                    min={0}
                    max={1000000000000}
                    step={1}
                    inputMode="numeric"
                    value={values.amount}
                    onChange={(event) => change('amount', event.target.value)}
                  />
                </Field>
                <Field label="Cửa hàng VTNN">
                  <input
                    list={`farm-suppliers-${id}`}
                    maxLength={200}
                    value={values.supplier}
                    onChange={(event) => change('supplier', event.target.value)}
                  />
                  <datalist id={`farm-suppliers-${id}`}>
                    {suppliers.map((supplier) => (
                      <option key={supplier} value={supplier} />
                    ))}
                  </datalist>
                </Field>
                <Field label="Trạng thái thanh toán *">
                  <select
                    value={values.paymentStatus}
                    onChange={(event) => change('paymentStatus', event.target.value)}
                  >
                    {Object.entries(PAYMENT_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
                {values.paymentStatus === 'PARTIAL' ? (
                  <Field label="Số tiền đã thanh toán (VNĐ) *">
                    <input
                      required
                      type="number"
                      min={1}
                      max={Number(values.amount) - 1}
                      step={1}
                      inputMode="numeric"
                      value={values.paidAmount}
                      onChange={(event) => change('paidAmount', event.target.value)}
                    />
                  </Field>
                ) : null}
                <FarmMultiImageUpload draft={draft} />
                <Field label="Ghi chú">
                  <textarea
                    rows={3}
                    maxLength={5000}
                    value={values.note}
                    onChange={(event) => change('note', event.target.value)}
                  />
                </Field>
              </>
            ) : (
              <>
                <Field label="Ngày dự kiến *">
                  <input
                    type="date"
                    required
                    value={values.scheduledDate}
                    onChange={(event) => change('scheduledDate', event.target.value)}
                  />
                </Field>
                <Field label="Nội dung chăm sóc *">
                  <textarea
                    autoFocus
                    required
                    rows={4}
                    maxLength={5000}
                    value={values.content}
                    onChange={(event) => change('content', event.target.value)}
                  />
                </Field>
                <Field
                  label="Chi phí chăm sóc (VNĐ)"
                  hint="Không bắt buộc. Ví dụ: thuê nhân công, thuê máy bay xịt."
                >
                  <input
                    type="number"
                    min={0}
                    max={1000000000000}
                    step={1}
                    inputMode="numeric"
                    placeholder="Để trống nếu không có chi phí"
                    value={values.cost}
                    onChange={(event) => change('cost', event.target.value)}
                  />
                </Field>
                <Field label="Tình trạng *">
                  <select
                    value={values.status}
                    onChange={(event) => change('status', event.target.value)}
                  >
                    {Object.entries(CARE_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
                {values.status === 'COMPLETED' ? (
                  <Field label="Ngày hoàn thành *">
                    <input
                      required
                      type="date"
                      value={values.completedDate}
                      onChange={(event) => change('completedDate', event.target.value)}
                    />
                  </Field>
                ) : null}
                <Field label="Ghi chú">
                  <textarea
                    rows={3}
                    maxLength={5000}
                    value={values.note}
                    onChange={(event) => change('note', event.target.value)}
                  />
                </Field>
                <FarmMultiImageUpload draft={draft} />
              </>
            )}
            {error ? (
              <p className="farm-form-error" role="alert">
                {error}
              </p>
            ) : null}
          </fieldset>
        </div>
        <footer className="dialog-footer">
          <button
            className="btn"
            type="button"
            disabled={busy || draft.busy}
            onClick={() => void close()}
          >
            Hủy
          </button>
          <button
            className="btn primary"
            type="submit"
            disabled={busy || draft.busy || draft.hasErrors}
          >
            {busy ? 'Đang lưu…' : 'Lưu'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
