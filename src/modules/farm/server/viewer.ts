import 'server-only'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { cookies } from 'next/headers'
import type { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth/current-user'
import { FarmError, farmRoot, requireCreator, type Actor } from './context'

const COOKIE = 'be_bang_farm_view'
const TTL_SECONDS = 12 * 60 * 60
const WINDOW_MS = 15 * 60 * 1000
const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const settings = () => farmRoot().collection('settings').doc('viewerAccess')
const sessions = () => farmRoot().collection('viewerSessions')
export const hasViewerCookie = () => Boolean(cookies().get(COOKIE)?.value)

export async function readViewer(): Promise<Actor | null> {
  const token = cookies().get(COOKIE)?.value
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null
  const id = hash(token)
  const [config, session] = await Promise.all([settings().get(), sessions().doc(id).get()])
  const data = session.data()
  if (
    !config.data()?.enabled ||
    !data ||
    data.version !== config.data()?.version ||
    typeof data.expiresAt !== 'string' ||
    data.expiresAt <= new Date().toISOString()
  )
    return null
  return { id: `viewer:${id}`, role: 'viewer' }
}

export async function farmAccess() {
  if (hasViewerCookie()) {
    const viewer = await readViewer()
    return {
      access: viewer
        ? { mode: 'view' as const, userId: viewer.id, displayName: 'Khách xem vườn' }
        : null,
    }
  }
  const auth = await requireAuth()
  if (!auth.ok) return { access: null }
  try {
    await requireCreator(auth.user)
  } catch (error) {
    if (error instanceof FarmError && error.status === 403) return { access: null }
    throw error
  }
  return {
    access: {
      mode: 'edit' as const,
      userId: auth.user.id,
      displayName: auth.user.displayName || auth.user.username,
    },
  }
}

export async function enterViewer(request: Request, code: string) {
  const config = (await settings().get()).data()
  if (!config?.enabled || typeof config.pinHash !== 'string' || typeof config.version !== 'string')
    throw new FarmError('VIEW_ACCESS_DISABLED', 503, 'Lối vào bằng mã chưa được bật.')
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  const limit = farmRoot().collection('viewerRateLimits').doc(hash(ip))
  const now = Date.now()
  // Reserve an attempt atomically before comparing, so parallel requests share the limit.
  const retryAfter = await limit.firestore.runTransaction(async (tx) => {
    const data = (await tx.get(limit)).data()
    const active =
      typeof data?.windowStartedAt === 'number' && data.windowStartedAt + WINDOW_MS > now
    if (active && data.attempts >= 5)
      return Math.ceil((data.windowStartedAt + WINDOW_MS - now) / 1000)
    tx.set(limit, {
      attempts: active ? data.attempts + 1 : 1,
      windowStartedAt: active ? data.windowStartedAt : now,
      expiresAt: new Date(now + WINDOW_MS).toISOString(),
    })
    return 0
  })
  if (retryAfter)
    throw new FarmError(
      'VIEW_RATE_LIMITED',
      429,
      'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau 15 phút.',
      { retryAfter }
    )
  if (!(await bcrypt.compare(code, config.pinHash)))
    throw new FarmError('INVALID_VIEW_CODE', 401, 'Mã vào xem không đúng.')
  const token = randomBytes(32).toString('base64url')
  const id = hash(token)
  await sessions()
    .doc(id)
    .create({
      version: config.version,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + TTL_SECONDS * 1000).toISOString(),
    })
  await limit.delete()
  return {
    token,
    access: { mode: 'view' as const, userId: `viewer:${id}`, displayName: 'Khách xem vườn' },
  }
}

export function setViewerCookie(response: NextResponse, token: string) {
  response.cookies.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/farm',
    maxAge: TTL_SECONDS,
  })
}
export async function exitViewer(response: NextResponse) {
  const token = cookies().get(COOKIE)?.value
  if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) await sessions().doc(hash(token)).delete()
  response.cookies.set(COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/farm',
    maxAge: 0,
  })
}

export async function changeViewerCode(user: Actor, code: string) {
  await requireCreator(user)
  const pinHash = await bcrypt.hash(code, 12)
  await settings().set({
    enabled: true,
    pinHash,
    version: randomUUID(),
    updatedAt: new Date().toISOString(),
  })
  return { changed: true }
}
