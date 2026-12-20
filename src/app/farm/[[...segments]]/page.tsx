'use client'
import { Suspense } from 'react'
import FarmApp from '@/modules/farm/components/FarmApp'

export default function FarmPage({ params }: { params: { segments?: string[] } }) {
  return <Suspense fallback={<div className="min-h-[100dvh] bg-[#f5f8f3]" />}><FarmApp routeSegments={params.segments ?? []} /></Suspense>
}
