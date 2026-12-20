import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/current-user'
import { getRecentSubmittedThiHuongAttempts } from '@/lib/trangNguyenExam'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const user = await getCurrentUser()
    if (!user) return NextResponse.json({ attempts: [] }, { headers: { 'Cache-Control': 'private, no-store' } })
    const attempts = await getRecentSubmittedThiHuongAttempts(user.id)
    return NextResponse.json({ attempts }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('[ThiHuongExam] Could not load recent attempts', error)
    return NextResponse.json({ message: 'Chưa tải được lịch sử bài thi.' }, { status: 500, headers: { 'Cache-Control': 'private, no-store' } })
  }
}
