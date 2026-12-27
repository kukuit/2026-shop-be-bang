'use client'

import { usePathname } from 'next/navigation'
import HeaderTop from '@/components/HeaderTop'
import ChatWidget from '@/components/ChatWidget'

export default function SiteShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  if (pathname === '/exam' || pathname.startsWith('/exam/')) return <>{children}</>
  if (pathname === '/farm' || pathname.startsWith('/farm/')) return <>{children}</>
  if (pathname === '/demo/aqua' || pathname.startsWith('/demo/aqua/') || pathname === '/demo/ai-task' || pathname.startsWith('/demo/ai-task/')) return <>{children}</>
  // Giữ chat ở landing/chọn lớp và khu phụ huynh; ẩn trên world, map, mission và gameplay.
  const isGameRoute = pathname === '/game' || pathname.startsWith('/game/')
  const isGameplayRoute = isGameRoute && (
    /\/(bubble-shooter|drag-drop|gold-mining|racing|egg-hunt)(\/|$)/.test(pathname) ||
    /^\/game\/lop-1\/toan\/luyen-tap\/cong-den-10\/?$/.test(pathname)
  )
  const hasGameChat = isGameRoute && !isGameplayRoute && !pathname.startsWith('/game/lop-') && !pathname.startsWith('/game/control-3d') && !pathname.startsWith('/game/control-2d-2players')
  const isAdminRoute = pathname.startsWith('/admin/')

  if (pathname === '/game/demo-3d' || pathname.startsWith('/game/demo-3d/')) return <>{children}</>

  if (hasGameChat)
    return (
      <>
        {children}
        <ChatWidget />
      </>
    )

  if (isGameRoute || isAdminRoute) return <>{children}</>

  return (
    <>
      <div className="min-h-screen flex relative">
        <input id="nav-toggle" type="checkbox" className="peer sr-only" />
        <div className="flex-1 flex flex-col">
          <HeaderTop />
          <div>{children}</div>
          <footer className="border-t border-pink-100 bg-pink-50/40">
            <div id="contact" className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-6 text-sm text-slate-600 sm:px-6 md:flex-row md:justify-center md:gap-10 lg:px-8">
              <address className="not-italic text-center">
                <span className="font-semibold text-slate-800">Địa chỉ: </span>
                Chợ Thới Hòa, Hòa Bình, Vĩnh Long
              </address>
              <p>
                <span className="font-semibold text-slate-800">Số điện thoại: </span>
                <a className="font-semibold text-slate-800 hover:text-rose-600" href="tel:0981353619">0981 353 619</a>
              </p>
            </div>
          </footer>
        </div>
        <label
          htmlFor="nav-toggle"
          className="fixed inset-0 bg-black/30 z-40 hidden peer-checked:block sm:hidden"
          aria-hidden="true"
        />
      </div>
      <ChatWidget />
    </>
  )
}
