'use client'
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { refreshAccessToken } from '@/lib/auth/client-refresh'
import { farmRequest } from '../hooks/api'
import { prepareFarmImage } from '../image-processing'
import type { FarmImage, RecordKind } from '../types'
import { Dialog } from './shared'

export type ImageDraft = {
  key: string
  file?: File
  preview: string
  original?: FarmImage
  uploaded?: FarmImage
  progress: number
  status: 'queued' | 'preparing' | 'uploading' | 'done' | 'error'
  error?: string
  bytes?: number
  sourceBytes?: number
}
function xhrUpload(
  url: string,
  form: FormData,
  progress: (value: number) => void
): Promise<FarmImage> {
  const attempt = () =>
    new Promise<{ status: number; body: { image?: FarmImage; message?: string } }>(
      (resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('POST', url)
        xhr.timeout = 90000
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable)
            progress(Math.min(99, Math.round((event.loaded * 100) / event.total)))
        }
        xhr.onload = () => {
          let body = {}
          try {
            body = JSON.parse(xhr.responseText)
          } catch {
            /* service error is shown below */
          }
          resolve({ status: xhr.status, body })
        }
        xhr.onerror = () => reject(new Error('Mất kết nối khi tải ảnh. Hãy thử lại.'))
        xhr.ontimeout = () => reject(new Error('Tải ảnh quá thời gian chờ. Hãy thử lại.'))
        xhr.send(form)
      }
    )
  return (async () => {
    let result = await attempt()
    if (result.status === 401 && (await refreshAccessToken()).ok) result = await attempt()
    if (result.status < 200 || result.status >= 300 || !result.body.image)
      throw new Error(result.body.message ?? 'Chưa tải được ảnh. Hãy thử lại.')
    progress(100)
    return result.body.image
  })()
}

export function useImageDraft(
  farmId: string,
  recordId: string,
  kind: RecordKind,
  initial: FarmImage[] = []
) {
  const [entries, setEntries] = useState<ImageDraft[]>(() =>
    initial.map((image) => ({
      key: image.id,
      original: image,
      preview: `${image.url}?size=thumb`,
      status: 'done',
      progress: 100,
    }))
  )
  const latest = useRef(entries)
  latest.current = entries
  const uploaded = useRef(new Map<string, FarmImage>())
  const committed = useRef(false)
  const mounted = useRef(true)
  const update = useCallback((key: string, patch: Partial<ImageDraft>) => {
    if (mounted.current)
      setEntries((previous) =>
        previous.map((entry) => (entry.key === key ? { ...entry, ...patch } : entry))
      )
  }, [])
  const cleanup = useCallback(async () => {
    await Promise.allSettled(
      Array.from(uploaded.current.values()).map((image) =>
        farmRequest(`/api/farm/${farmId}/images/${image.id}`, {
          method: 'DELETE',
          keepalive: true,
        }).then(() => uploaded.current.delete(image.id))
      )
    )
  }, [farmId])
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (!committed.current) void cleanup()
      latest.current.forEach((entry) => {
        if (entry.preview.startsWith('blob:')) URL.revokeObjectURL(entry.preview)
      })
    }
  }, [cleanup])
  const upload = useCallback(
    async (entry: ImageDraft, maxEdge: number) => {
      if (!entry.file) return
      update(entry.key, { status: 'preparing', progress: 0, error: undefined })
      try {
        const file = await prepareFarmImage(entry.file, maxEdge)
        const form = new FormData()
        form.set('file', file)
        form.set('kind', kind)
        form.set('recordId', recordId)
        update(entry.key, { status: 'uploading', bytes: file.size, sourceBytes: entry.file.size })
        const image = await xhrUpload(`/api/farm/${farmId}/images`, form, (progress) =>
          update(entry.key, { progress })
        )
        uploaded.current.set(image.id, image)
        update(entry.key, { uploaded: image, status: 'done', progress: 100 })
        if (!mounted.current && !committed.current) void cleanup()
      } catch (error) {
        update(entry.key, {
          status: 'error',
          error: error instanceof Error ? error.message : 'Tải ảnh thất bại.',
        })
      }
    },
    [farmId, kind, recordId, update, cleanup]
  )
  const add = (files: File[], maxEdge: number) => {
    const next: ImageDraft[] = files.map((file) => ({
      key: crypto.randomUUID(),
      file,
      preview: URL.createObjectURL(file),
      progress: 0,
      status: 'queued',
    }))
    setEntries((previous) => [...previous, ...next])
    // Process sequentially to avoid decoding many large camera images at once.
    void (async () => {
      for (const entry of next) {
        if (!mounted.current) break
        await upload(entry, maxEdge)
      }
    })()
  }
  const remove = async (key: string) => {
    const entry = latest.current.find((item) => item.key === key)
    if (!entry || ['queued', 'preparing', 'uploading'].includes(entry.status)) return
    if (entry.uploaded) {
      await farmRequest(`/api/farm/${farmId}/images/${entry.uploaded.id}`, { method: 'DELETE' })
      uploaded.current.delete(entry.uploaded.id)
    }
    if (entry.preview.startsWith('blob:')) URL.revokeObjectURL(entry.preview)
    setEntries((previous) => previous.filter((item) => item.key !== key))
  }
  return {
    entries,
    add,
    remove,
    retry: upload,
    cleanup,
    commit: () => {
      committed.current = true
      uploaded.current.clear()
    },
    busy: entries.some((entry) => ['queued', 'preparing', 'uploading'].includes(entry.status)),
    hasErrors: entries.some((entry) => entry.status === 'error'),
    imageIds: entries.flatMap((entry) =>
      entry.uploaded ? [entry.uploaded.id] : entry.original ? [entry.original.id] : []
    ),
    dirty:
      entries.some((entry) => entry.file) ||
      entries.length !== initial.length ||
      entries.some((entry, index) => entry.original?.id !== initial[index]?.id),
  }
}

export function FarmMultiImageUpload({
  draft,
  max = 10,
}: {
  draft: ReturnType<typeof useImageDraft>
  max?: number
}) {
  const [maxEdge, setMaxEdge] = useState(1920)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const select = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (draft.entries.length + files.length > max) {
      setError(`Tối đa ${max} ảnh. Hãy chọn ít ảnh hơn.`)
      return
    }
    if (
      files.some(
        (file) =>
          !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
          file.size > 5 * 1024 * 1024 ||
          !file.size
      )
    ) {
      setError('Chỉ nhận JPEG, PNG, WebP; mỗi ảnh tối đa 5 MB.')
      return
    }
    setError('')
    draft.add(files, maxEdge)
  }
  return (
    <section aria-label="Upload hình ảnh">
      <label className="farm-field">
        <span>
          Hình ảnh ({draft.entries.length}/{max})
        </span>
        <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>
          Giữ tỷ lệ, không crop. Resize trước khi up, WebP chất lượng 85%.
        </span>
        <select
          aria-label="Cạnh dài tối đa trước khi upload"
          value={maxEdge}
          onChange={(event) => setMaxEdge(Number(event.target.value))}
          disabled={draft.busy}
        >
          <option value={1920}>Cạnh dài tối đa 1920px · rõ hóa đơn</option>
          <option value={1600}>Cạnh dài tối đa 1600px</option>
          <option value={1280}>Cạnh dài tối đa 1280px · tải nhanh hơn</option>
        </select>
      </label>
      <div className="farm-upload-buttons">
        <button
          type="button"
          className="btn"
          disabled={draft.busy || draft.entries.length >= max}
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus size={17} /> Chọn ảnh
        </button>
        <button
          type="button"
          className="btn"
          disabled={draft.busy || draft.entries.length >= max}
          onClick={() => cameraRef.current?.click()}
        >
          <Camera size={17} /> Chụp ảnh
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={select}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        hidden
        onChange={select}
      />
      {error ? (
        <p className="farm-image-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="farm-upload-tiles">
        {draft.entries.map((entry) => (
          <div className="farm-upload-tile" key={entry.key}>
            <img src={entry.preview} alt="Ảnh xem trước" />
            <button
              className="remove-image"
              type="button"
              aria-label="Xóa ảnh"
              disabled={['queued', 'preparing', 'uploading'].includes(entry.status)}
              onClick={() => {
                void draft.remove(entry.key).catch((error) => setError(error.message))
              }}
            >
              <X size={16} />
            </button>
            {entry.status !== 'done' ? (
              <progress value={entry.progress} max={100} aria-label="Tiến trình tải ảnh" />
            ) : null}
            <small>
              {entry.status === 'preparing'
                ? 'Đang resize…'
                : entry.status === 'queued'
                  ? 'Đang chờ…'
                  : entry.status === 'uploading'
                    ? `Đang tải ${entry.progress}%`
                    : entry.uploaded
                      ? `${entry.uploaded.width} × ${entry.uploaded.height}px · ${Math.round((entry.uploaded.bytes ?? entry.bytes ?? 0) / 1024)} KB`
                      : 'Đã lưu'}
            </small>
            {entry.bytes && entry.sourceBytes ? (
              <small>
                {Math.round(entry.sourceBytes / 1024)} KB → {Math.round(entry.bytes / 1024)} KB
              </small>
            ) : null}
            {entry.error ? (
              <>
                <small role="alert" className="farm-image-error">
                  {entry.error}
                </small>
                <button
                  className="btn"
                  type="button"
                  disabled={draft.busy}
                  onClick={() => void draft.retry(entry, maxEdge)}
                >
                  <RotateCcw size={14} /> Thử lại
                </button>
              </>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  )
}

export function FarmImageGallery({
  images,
  initialIndex,
  onClose,
}: {
  images: FarmImage[]
  initialIndex: number
  onClose: () => void
}) {
  const [index, setIndex] = useState(initialIndex)
  const [zoom, setZoom] = useState(false)
  const start = useRef<number | null>(null)
  const change = useCallback(
    (delta: number) => {
      setIndex((index) => (index + delta + images.length) % images.length)
      setZoom(false)
    },
    [images.length]
  )
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') change(-1)
      if (event.key === 'ArrowRight') change(1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [change])
  return (
    <Dialog
      title={`Hình ảnh ${index + 1} / ${images.length}`}
      onClose={onClose}
      className="farm-gallery"
    >
      <div
        className={`farm-gallery-stage ${zoom ? 'zoomed' : ''}`}
        onTouchStart={(event) => {
          start.current = event.touches.length === 1 ? event.touches[0].clientX : null
        }}
        onTouchEnd={(event) => {
          if (!zoom && start.current !== null && event.changedTouches.length) {
            const delta = event.changedTouches[0].clientX - start.current
            if (Math.abs(delta) > 60) change(delta > 0 ? -1 : 1)
          }
          start.current = null
        }}
      >
        <img
          key={images[index].id}
          src={images[index].url}
          alt={`Hình ảnh ${index + 1}`}
          onDoubleClick={() => setZoom((value) => !value)}
        />
      </div>
      <footer className="farm-gallery-footer">
        <button
          className="btn"
          aria-label="Ảnh trước"
          disabled={images.length < 2}
          onClick={() => change(-1)}
        >
          <ChevronLeft size={20} />
        </button>
        <button className="btn" onClick={() => setZoom((value) => !value)}>
          {zoom ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
          {zoom ? 'Thu nhỏ' : 'Phóng to'}
        </button>
        <button
          className="btn"
          aria-label="Ảnh sau"
          disabled={images.length < 2}
          onClick={() => change(1)}
        >
          <ChevronRight size={20} />
        </button>
      </footer>
    </Dialog>
  )
}
export function Thumbnails({ images }: { images: FarmImage[] }) {
  const [index, setIndex] = useState<number | null>(null)
  if (!images.length) return <span className="muted">—</span>
  return (
    <>
      <div className="farm-thumbnails">
        {images.slice(0, 3).map((image, index) => (
          <button
            key={image.id}
            type="button"
            aria-label={`Xem ảnh ${index + 1}`}
            onClick={() => setIndex(index)}
          >
            <img loading="lazy" src={`${image.url}?size=thumb`} alt={`Ảnh ${index + 1}`} />
          </button>
        ))}
        {images.length > 3 ? (
          <button type="button" aria-label="Xem các ảnh còn lại" onClick={() => setIndex(3)}>
            +{images.length - 3}
          </button>
        ) : null}
      </div>
      {index !== null ? (
        <FarmImageGallery images={images} initialIndex={index} onClose={() => setIndex(null)} />
      ) : null}
    </>
  )
}
