'use client'
import { fetchWithAuthRetry } from '@/lib/auth/client-fetch'

export class FarmRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly details?: unknown) { super(message); this.name = 'FarmRequestError' }
}

export async function farmRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetchWithAuthRetry(url, { ...init, cache: 'no-store', headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers } })
  const body = await response.json().catch(() => ({})) as Record<string, unknown>
  if (!response.ok) throw new FarmRequestError(typeof body.message === 'string' ? body.message : 'Không thể kết nối tới nhật ký vườn.', response.status, typeof body.code === 'string' ? body.code : undefined, body.details)
  return body as T
}

