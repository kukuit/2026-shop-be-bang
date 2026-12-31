'use client'
import { fetchWithAuthRetry } from '@/lib/auth/client-fetch'
export class FarmRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string
  ) {
    super(message)
    this.name = 'FarmRequestError'
  }
}
export async function farmRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await (url === '/api/farm/access' ? fetch : fetchWithAuthRetry)(url, {
    ...init,
    cache: 'no-store',
    headers: {
      ...(init?.body && !(init.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...init?.headers,
    },
  })
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>
  if (response.status === 401 && body.code === 'AUTH_REQUIRED' && typeof window !== 'undefined')
    window.dispatchEvent(new Event('farm-access-expired'))
  if (!response.ok)
    throw new FarmRequestError(
      typeof body.message === 'string' ? body.message : 'Không thể kết nối với máy chủ.',
      response.status,
      typeof body.code === 'string' ? body.code : undefined
    )
  return body as T
}
