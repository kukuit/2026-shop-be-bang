import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Nhật ký vườn',
  description: 'Quản lý vườn riêng tư.',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

export default function FarmLayout({ children }: { children: React.ReactNode }) {
  return <div className="farm-root min-h-[100dvh]">{children}</div>
}
