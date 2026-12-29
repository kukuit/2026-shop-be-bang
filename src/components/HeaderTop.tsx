'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import AuthMenu from '@/components/auth/AuthMenu'
import { CartButton } from '@/components/cart/CartProvider'

type Item = { label: string; href: string }

const NAV_ITEMS: Item[] = [
  { label: 'Trang chủ', href: '/' },
  { label: 'Tất cả sản phẩm', href: '/products' },
  { label: 'Mới về', href: '/#new-arrivals' },
  { label: 'Sale', href: '/#sale' },
  { label: 'Bé học & chơi', href: '/#kids-learning' },
]

const LINK_ITEMS: Item[] = [
  { label: 'Ôn tập thi hương TNTV Lớp 1', href: '/game/lop-1/tieng-viet/trang-nguyen/thi-huong' },
  { label: 'Ôn tập Toán lớp 1', href: '/exam/lop-1/toan/exam-1' },
  { label: 'Kiểm tra Tiếng Anh lớp 1 · Unit 1–8', href: '/exam/lop-1/anh-van/exam-1-8' },
]

const CONTAINER = 'mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8'

function NavItem({
  href,
  label,
  isActive,
  onClick,
  isMobile = false,
}: {
  href: string
  label: string
  isActive: boolean
  onClick?: () => void
  isMobile?: boolean
}) {
  const base = 'font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-500'
  const desktop = 'hidden items-center border-b-2 border-transparent px-2 py-2 text-sm text-zinc-600 hover:border-rose-200 hover:text-rose-600 sm:flex'
  const mobile = 'flex rounded-lg px-3 py-3 text-sm text-zinc-700 hover:bg-rose-50'

  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={isActive ? 'page' : undefined}
      className={[
        base,
        isMobile ? mobile : desktop,
        isActive ? 'border-rose-500 text-rose-600' : '',
      ].join(' ')}
    >
      {label}
    </Link>
  )
}

function LinkDropdown() {
  const [open, setOpen] = useState(false)

  return (
    <div className="group relative hidden sm:block">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-1 border-b-2 border-transparent px-2 py-2 text-sm font-medium text-zinc-600 transition-colors hover:border-rose-200 hover:text-rose-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-500"
      >
        Liên kết link
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4">
          <path d="m5 7.5 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.7" />
        </svg>
      </button>
      <div
        className={`absolute left-1/2 top-full z-50 w-max -translate-x-1/2 pt-2 transition duration-150 ${
          open
            ? 'visible translate-y-0 opacity-100'
            : 'invisible translate-y-1 opacity-0 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100'
        }`}
      >
        <div className="rounded-xl border border-rose-100 bg-white p-2 shadow-lg shadow-zinc-900/10">
          {LINK_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="block whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:bg-rose-50 focus-visible:outline-none focus-visible:text-rose-600"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function HeaderTop() {
  const pathname = usePathname() || '/'
  const [open, setOpen] = useState(false)

  const isActive = (href: string) => href === '/'
    ? pathname === '/'
    : href === '/products' && (pathname === '/products' || pathname.startsWith('/products/'))

  return (
    <header className="sticky top-0 z-50 border-b bg-white/80 backdrop-blur">
      <div className={`${CONTAINER} flex h-16 items-center gap-3`}>
        <Link
          href="/"
          aria-label="Shop Bé Băng — trang chủ"
          className="inline-flex shrink-0 items-center gap-2 rounded-md"
          onClick={() => setOpen(false)}
        >
          <Image
            src="/images/optimize/logo.png"
            alt="Shop Bé Băng"
            width={44}
            height={44}
            className="rounded-full"
            priority
          />
          <span className="whitespace-nowrap text-base font-bold tracking-tight text-rose-500 sm:text-lg">
            Shop Bé Băng
          </span>
        </Link>

        <nav className="ml-4 hidden flex-1 items-center justify-center gap-5 sm:flex lg:gap-8" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((it) => (
            <NavItem key={it.href} href={it.href} label={it.label} isActive={isActive(it.href)} />
          ))}
          <LinkDropdown />
        </nav>

        <div className="ml-auto flex items-center gap-1 sm:hidden">
          <CartButton />
          <AuthMenu />
        </div>

        <button
          aria-label="Open menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="inline-grid h-10 w-10 place-items-center rounded-full text-zinc-700 hover:bg-rose-50 sm:hidden"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5 text-gray-700">
            <path fill="currentColor" d="M3 6h18v2H3V6m0 5h18v2H3v-2m0 5h18v2H3v-2z" />
          </svg>
        </button>

        <div className="ml-auto hidden items-center gap-2 sm:flex">
          <CartButton />
          <AuthMenu />
        </div>
      </div>

      {open && (
        <div className="border-t bg-white/95 backdrop-blur sm:hidden">
          <div className={`${CONTAINER}`}>
            <nav className="flex flex-col py-2" aria-label="Điều hướng chính">
              {NAV_ITEMS.map((it) => (
                <NavItem
                  key={it.href}
                  href={it.href}
                  label={it.label}
                  isActive={isActive(it.href)}
                  isMobile
                  onClick={() => setOpen(false)}
                />
              ))}
              <div className="mt-1 border-t border-zinc-100 pt-2">
                <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">Liên kết link</p>
                {LINK_ITEMS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="flex rounded-lg px-3 py-3 text-sm text-zinc-700 hover:bg-rose-50 hover:text-rose-600"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </nav>
          </div>
        </div>
      )}
    </header>
  )
}
