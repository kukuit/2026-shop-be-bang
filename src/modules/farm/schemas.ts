import { z } from 'zod'
import { todayVietnam, validDate } from './domain'

export const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/, 'Mã dữ liệu không hợp lệ.')
const date = z.string().refine(validDate, 'Ngày không hợp lệ (YYYY-MM-DD).')
const text = z.string().trim().min(1, 'Vui lòng nhập nội dung.').max(5000)
const images = z
  .array(idSchema)
  .max(10, 'Tối đa 10 ảnh.')
  .refine((ids) => new Set(ids).size === ids.length, 'Ảnh bị trùng.')
  .default([])
const base = {
  id: idSchema,
  version: z.number().int().positive().optional(),
  content: text,
  note: z.string().trim().max(5000).default(''),
  imageIds: images,
}
export const farmSchema = z
  .object({
    id: idSchema,
    version: z.number().int().positive().optional(),
    name: z.string().trim().min(1, 'Nhập tên vườn.').max(160),
    slug: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug chỉ gồm chữ thường, số và dấu gạch ngang.')
      .refine(
        (slug) => !['api', 'drafts', 'images', 'bootstrap', 'access'].includes(slug),
        'Slug đã được dành riêng.'
      ),
    description: z.string().trim().max(5000).default(''),
    isActive: z.boolean().default(true),
    imageIds: images.refine((ids) => ids.length <= 1, 'Chỉ một ảnh đại diện.'),
  })
  .strict()
export const materialSchema = z
  .object({
    ...base,
    purchaseDate: date,
    amount: z.number().int('Nhập số nguyên VNĐ.').min(0).max(1_000_000_000_000),
    paymentStatus: z.enum(['UNKNOWN', 'UNPAID', 'PARTIAL', 'PAID']),
    paidAmount: z.number().int().min(0).nullable().default(null),
    supplier: z.string().trim().max(200).default(''),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.paymentStatus === 'PARTIAL' &&
      (data.paidAmount === null || data.paidAmount <= 0 || data.paidAmount >= data.amount)
    )
      ctx.addIssue({
        code: 'custom',
        path: ['paidAmount'],
        message: 'Thanh toán một phần phải lớn hơn 0 và nhỏ hơn tổng tiền.',
      })
  })
  .transform((data) => ({
    ...data,
    paidAmount:
      data.paymentStatus === 'UNKNOWN'
        ? null
        : data.paymentStatus === 'PAID'
          ? data.amount
          : data.paymentStatus === 'UNPAID'
            ? 0
            : data.paidAmount,
  }))
export const careSchema = z
  .object({
    ...base,
    scheduledDate: date,
    cost: z.number().int('Nhập số nguyên VNĐ.').min(0).max(1_000_000_000_000).default(0),
    status: z.enum(['PLANNED', 'IN_PROGRESS', 'COMPLETED']),
    completedDate: date.nullable().optional(),
    confirmReopen: z.boolean().optional(),
  })
  .strict()
  .transform((data) => ({
    ...data,
    completedDate: data.status === 'COMPLETED' ? data.completedDate || todayVietnam() : null,
  }))
export const statusSchema = z
  .object({
    version: z.number().int().positive(),
    status: z.enum(['PLANNED', 'IN_PROGRESS', 'COMPLETED']),
    completedDate: date.nullable().optional(),
    confirmReopen: z.boolean().optional(),
  })
  .strict()
export const deleteSchema = z.object({ version: z.number().int().positive() }).strict()
