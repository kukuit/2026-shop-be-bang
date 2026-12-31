'use client'
import { prepareProductImage } from '@/components/admin/products/image-utils'
import {
  detectProductImageFormat,
  matchesProductImageMime,
  MAX_PRODUCT_IMAGE_BYTES,
} from '@/lib/products/image-validation'

export async function prepareFarmImage(file: File, maxEdge = 1920) {
  const format = detectProductImageFormat(new Uint8Array(await file.slice(0, 16).arrayBuffer()))
  if (!format || !matchesProductImageMime(file.type, format))
    throw new Error('Chỉ chọn ảnh JPEG, PNG hoặc WebP hợp lệ.')
  if (!file.size || file.size > MAX_PRODUCT_IMAGE_BYTES) throw new Error('Ảnh đầu vào tối đa 5 MB.')
  const edge = Math.max(640, Math.min(1920, maxEdge))
  // Reuse the product uploader's orientation-aware WebP preparation.
  const prepared = await prepareProductImage(file, { maxEdge: edge, quality: 0.85 })
  if (prepared !== file) return prepared
  // Safari/older browsers: still resize even when ImageBitmap or WebP is unavailable.
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const ratio = Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio))
    const context = canvas.getContext('2d')
    if (!context)
      throw new Error(
        'Trình duyệt không thể xử lý ảnh. Hãy chọn ảnh nhỏ hơn hoặc dùng trình duyệt khác.'
      )
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    let blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.85)
    )
    if (!blob || blob.type !== 'image/webp')
      blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, format === 'png' ? 'image/png' : 'image/jpeg', 0.85)
      )
    if (!blob || !blob.size || blob.size > MAX_PRODUCT_IMAGE_BYTES)
      throw new Error('Chưa thu nhỏ được ảnh. Hãy chọn cạnh dài nhỏ hơn và thử lại.')
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.${blob.type.split('/')[1]}`, {
      type: blob.type,
      lastModified: Date.now(),
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}
