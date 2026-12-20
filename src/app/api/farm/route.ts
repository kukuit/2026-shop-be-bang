import { NextResponse } from 'next/server'
import { FarmError } from '@/modules/farm/server/context'
import { getFarmOverview } from '@/modules/farm/server/records'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: Request) {
  try {
    return NextResponse.json(await getFarmOverview(new URL(request.url).searchParams), { headers: { 'Cache-Control': 'private, no-store, max-age=0', Vary: 'Cookie' } })
  } catch (error) {
    if (error instanceof FarmError) return NextResponse.json({ code: error.code, message: error.message }, { status: error.status, headers: { 'Cache-Control': 'private, no-store' } })
    console.error('[Farm API] Overview failed', error)
    return NextResponse.json({ code: 'FARM_INTERNAL_ERROR', message: 'Không thể tải tổng quan vườn lúc này.' }, { status: 500, headers: { 'Cache-Control': 'private, no-store' } })
  }
}
