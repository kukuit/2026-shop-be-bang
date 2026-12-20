'use client'

import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { farmForms, type FarmField, type FarmLine } from './config'
import type { FarmResource } from '../types'

type RecordLike = Record<string, any>
type Props = {
  resource: FarmResource; references?: Record<string, RecordLike[]>; initial?: RecordLike; onCancel(): void;
  onSubmit(data: Record<string, unknown>): Promise<void>; submitting: boolean; error?: string; edit?: boolean;
}

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
const localDateTime = () => {
  const date = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000)
  return date.toISOString().slice(0, 16)
}

export default function FarmForm({ resource, references = {}, initial, onCancel, onSubmit, submitting, error, edit = false }: Props) {
  const config = farmForms[resource]
  const [values, setValues] = useState<Record<string, string>>(() => {
    const result: Record<string, string> = {}
    for (const field of config?.fields ?? []) {
      const value = initial?.[field.name]
      if (field.name === 'performedAt' && !value) result[field.name] = localDateTime()
      else if (resource === 'purchases' && field.name === 'post' && value === undefined) result[field.name] = 'true'
      else if (['dueDate', 'originalDueDate', 'purchasedAt', 'startDate', 'workedAt', 'incurredAt', 'harvestedAt', 'soldAt', 'paidAt'].includes(field.name) && !value) result[field.name] = today()
      else if (value !== undefined && value !== null) {
        if (field.name === 'performedAt' && typeof value === 'string') result[field.name] = value.slice(0, 16)
        else result[field.name] = String(value)
      }
    }
    if (initial?.labor && resource === 'careLogs') {
      result.laborName = String(initial.labor.workerName ?? '')
      result.laborQuantity = String(initial.labor.quantity ?? '')
      result.laborUnit = String(initial.labor.unit ?? 'DAY')
      result.laborRateVnd = String(initial.labor.rateVnd ?? '')
      result.laborPaidVnd = String(initial.labor.paidVnd ?? '')
    }
    if (initial?.expense && resource === 'careLogs') {
      result.expenseCategory = String(initial.expense.category ?? '')
      result.expenseAmountVnd = String(initial.expense.amountVnd ?? '')
      result.expensePaidVnd = String(initial.expense.paidVnd ?? '')
      result.expenseNote = String(initial.expense.note ?? '')
    }
    return result
  })
  const [lines, setLines] = useState<RecordLike[]>(() => {
    const name = config?.lineItems?.name
    const current = name && Array.isArray(initial?.[name]) ? initial[name]
      : name === 'usedItems' && Array.isArray(initial?.plannedItems) ? initial.plannedItems.map((item: RecordLike) => ({ supplyId: item.supplyId, qty: item.qty, lotId: '' })) : null
    return current?.length ? current.map((line: RecordLike) => ({ ...line })) : (config?.lineItems ? [{}] : [])
  })
  const fieldError = useMemo(() => {
    for (const field of config?.fields ?? []) if (field.required && !values[field.name]) return `${field.label} là thông tin bắt buộc.`
    return null
  }, [config?.fields, values])

  if (!config) return null
  const visibleFields = resource === 'careLogs' && edit
    ? config.fields.filter(field => ['note', 'result'].includes(field.name))
    : resource === 'tasks' && edit
      ? config.fields.filter(field => field.name !== 'originalDueDate')
      : config.fields
  const setValue = (name: string, value: string) => setValues(previous => ({ ...previous, [name]: value }))
  const referenceOptions = (fieldName: string) => {
    const map: Record<string, string> = { gardenId: 'gardens', seasonId: 'seasons', supplyId: 'supplies', supplierId: 'suppliers', workerId: 'workers', buyerId: 'buyers', harvestId: 'harvests', lotId: 'stockLots' }
    const source = references[map[fieldName]] ?? []
    return source.filter(item => item.archivedAt == null && item.status !== 'CANCELLED' && (fieldName !== 'lotId' || Number(item.remainingQty ?? 0) > 0)).map(item => ({ value: String(item.id), label: fieldName === 'lotId' ? `${item.supplyNameSnapshot ?? item.id} · ${item.lotCode || 'không mã'} · còn ${item.remainingQty}${item.expiresOn ? ` · HSD ${item.expiresOn}` : ''}` : String(item.name ?? item.title ?? item.fruitType ?? item.id) + (item.variety ? ` · ${item.variety}` : '') }))
  }
  const optionsFor = (field: FarmField | FarmLine) => field.options ?? referenceOptions(field.name)

  const renderField = (field: FarmField, nested = false) => {
    if (field.hidden) return null
    const inputClass = 'mt-1.5 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-100'
    const value = values[field.name] ?? ''
    return <label key={field.name} className={`block ${field.type === 'textarea' || nested ? 'sm:col-span-2' : ''}`}>
      <span className="text-sm font-semibold text-slate-800">{field.label}{field.required ? <span className="ml-1 text-rose-600">*</span> : null}</span>
      {field.type === 'textarea' ? <textarea className={`${inputClass} min-h-24`} value={value} onChange={event => setValue(field.name, event.target.value)} rows={3} />
        : field.type === 'select' ? <select className={inputClass} value={value} required={field.required} onChange={event => setValue(field.name, event.target.value)}>
          <option value="">{field.nullable ? 'Không gắn / Chọn sau' : 'Chọn...'}</option>
          {optionsFor(field).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        : <input className={inputClass} type={field.type ?? 'text'} inputMode={field.type === 'number' ? 'decimal' : undefined} step={field.step} value={value} required={field.required} onChange={event => setValue(field.name, event.target.value)} />}
      {field.help ? <span className="mt-1 block text-xs text-slate-500">{field.help}</span> : null}
    </label>
  }

  const renderLine = (field: FarmLine, lineIndex: number) => {
    const value = lines[lineIndex]?.[field.name] ?? ''
    const className = 'mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100'
    const options = optionsFor(field)
    return <label key={`${field.name}-${lineIndex}`} className="block min-w-0">
      <span className="text-xs font-semibold text-slate-600">{field.label}</span>
      {field.type === 'select' ? <select className={className} value={value} onChange={event => updateLine(lineIndex, field.name, event.target.value)}><option value="">Chọn...</option>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
        : <input className={className} type={field.type ?? 'text'} step={field.step} inputMode={field.type === 'number' ? 'decimal' : undefined} value={String(value)} onChange={event => updateLine(lineIndex, field.name, event.target.value)} />}
    </label>
  }
  const updateLine = (index: number, name: string, value: string) => setLines(current => current.map((line, lineIndex) => lineIndex === index ? { ...line, [name]: value } : line))

  const toValue = (field: FarmField, raw: string): unknown => {
    if (!raw) return field.nullable ? null : undefined
    if (field.type === 'number') return Number(raw.replace(',', '.'))
    if (field.type === 'datetime-local') return new Date(raw).toISOString()
    return raw.trim()
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (fieldError) return
    const data: Record<string, any> = {}
    for (const field of visibleFields) {
      const raw = values[field.name] ?? ''
      const value = resource === 'purchases' && field.name === 'post' ? raw === 'true' : toValue(field, raw)
      if (value !== undefined) data[field.name] = value
    }
    if (resource === 'careLogs') {
      delete data.laborName; delete data.laborQuantity; delete data.laborUnit; delete data.laborRateVnd; delete data.laborPaidVnd
      delete data.expenseCategory; delete data.expenseAmountVnd; delete data.expensePaidVnd; delete data.expenseNote
      delete data.followUpIntervalDays; delete data.followUpDueDate
      if (!edit && Number(values.laborRateVnd ?? 0) > 0 && (values.laborName || Number(values.laborQuantity) > 0)) data.labor = {
        workerName: values.laborName?.trim() ?? '', quantity: Number(values.laborQuantity || 1), unit: values.laborUnit || 'DAY',
        rateVnd: Number(values.laborRateVnd), paidVnd: Number(values.laborPaidVnd || 0),
      }
      if (!edit && Number(values.expenseAmountVnd ?? 0) > 0) data.expense = {
        category: values.expenseCategory?.trim() ?? '', amountVnd: Number(values.expenseAmountVnd), paidVnd: Number(values.expensePaidVnd || 0), note: values.expenseNote?.trim() ?? '',
      }
      if (!edit && (Number(values.followUpIntervalDays ?? 0) > 0 || values.followUpDueDate)) data.followUp = {
        intervalDays: Number(values.followUpIntervalDays || 0) || null, dueDate: values.followUpDueDate || null,
      }
    }
    if (resource === 'harvests') {
      data.items = lines.map(line => ({
        fruitType: String(data.fruitType ?? '').trim(), grade: String(line.grade ?? '').trim(),
        harvestedQtyG: Math.round(Number(String(line.harvestedKg ?? 0).replace(',', '.')) * 1000),
        lostQtyG: Math.round(Number(String(line.lostKg ?? 0).replace(',', '.')) * 1000),
      }))
      if (initial?.batchId) data.batchId = initial.batchId
    }
    if (config.lineItems && !(resource === 'careLogs' && edit)) {
      data[config.lineItems.name] = lines.map(line => {
        const normalized: Record<string, unknown> = {}
        for (const field of config.lineItems!.fields) {
          const raw = line[field.name]
          if (raw === '' || raw === undefined || raw === null) continue
          if (field.type === 'number') normalized[field.name] = Number(String(raw).replace(',', '.'))
          else normalized[field.name] = String(raw).trim()
        }
        if (resource === 'sales' && typeof normalized.qtyKg === 'number') { normalized.qtyG = Math.round(normalized.qtyKg * 1000); delete normalized.qtyKg }
        if (resource === 'harvests') {
          normalized.harvestedQtyG = Math.round(Number(String(normalized.harvestedKg ?? 0).replace(',', '.')) * 1000)
          normalized.lostQtyG = Math.round(Number(String(normalized.lostKg ?? 0).replace(',', '.')) * 1000)
          delete normalized.harvestedKg; delete normalized.lostKg
          normalized.fruitType = String(data.fruitType ?? '').trim()
        }
        return normalized
      }).filter(line => Object.keys(line).length > 0)
    }
    if (resource === 'gardens' && values.sqmPerCong && !values.areaM2) data.areaM2 = Math.round(Number(values.areaCong) * Number(values.sqmPerCong) * 100) / 100
    if (edit && initial?.version !== undefined) data.expectedVersion = initial.version
    await onSubmit(data)
  }

  return <form onSubmit={save} className="space-y-5">
    <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 sm:p-5">
      <h2 className="text-lg font-bold text-slate-900">{edit ? 'Cập nhật thông tin' : config.title}</h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">{config.description}</p>
    </div>
    {error ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div> : null}
    {fieldError ? <p className="text-sm text-rose-700">{fieldError}</p> : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{visibleFields.map(field => renderField(field))}</div>
    {config.lineItems && !(resource === 'careLogs' && edit) ? <fieldset className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-3"><legend className="px-1 text-sm font-bold text-slate-800">{config.lineItems.label}</legend><button type="button" onClick={() => setLines(current => [...current, {}])} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-white px-3 text-sm font-bold text-emerald-800 ring-1 ring-emerald-200"><Plus size={16} /> Thêm dòng</button></div>
      {lines.map((_, index) => <div key={index} className="rounded-xl border border-slate-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-wide text-slate-400">Dòng {index + 1}</span>{lines.length > 1 ? <button type="button" onClick={() => setLines(current => current.filter((_, lineIndex) => lineIndex !== index))} aria-label={`Xóa dòng ${index + 1}`} className="grid h-9 w-9 place-items-center rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 size={16} /></button> : null}</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{config.lineItems!.fields.map(field => renderLine(field, index))}</div>
      </div>)}
    </fieldset> : null}
    <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:static sm:justify-end sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
      <button type="button" disabled={submitting} onClick={onCancel} className="min-h-12 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 sm:flex-none">Hủy</button>
      <button type="submit" disabled={submitting || Boolean(fieldError)} className="min-h-12 flex-1 rounded-xl bg-emerald-800 px-5 text-sm font-bold text-white shadow-sm hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none">{submitting ? 'Đang lưu…' : edit ? 'Lưu thay đổi' : 'Lưu'}</button>
    </div>
  </form>
}

