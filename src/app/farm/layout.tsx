import type { Metadata } from 'next'
import { FarmProvider } from '@/modules/farm/components/shared'
import '@/modules/farm/components/farm.css'

export const metadata: Metadata = {
  title: 'Nhật ký vườn',
  description: 'Quản lý vườn riêng tư.',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

export default function FarmLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="farm-root">
      <FarmProvider>{children}</FarmProvider>
    </div>
  )
}
