'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import Script from 'next/script'
import { Suspense, useEffect, useRef } from 'react'

const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID

function PageViewTracker() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const previousPath = useRef<string | null>(null)

  useEffect(() => {
    const isFarmRoute = pathname === '/farm' || pathname.startsWith('/farm/')
    const isFirstRender = previousPath.current === null
    previousPath.current = pathname
    if (isFarmRoute) return
    const privateKeys = new Set(['q', 'query', 'search', 'email', 'phone', 'address', 'token', 'requestid', 'gardenid', 'seasonid', 'cursor'])
    const safeParams = new URLSearchParams()
    searchParams.forEach((value, key) => { if (!privateKeys.has(key.toLowerCase())) safeParams.append(key, value) })
    const query = safeParams.toString()
    const pagePath = query ? `${pathname}?${query}` : pathname

    if (isFirstRender) window.gtag?.('event', 'page_view', { page_path: pagePath })
    else window.gtag?.('config', GA_MEASUREMENT_ID, { page_path: pagePath })
  }, [pathname, searchParams])

  return null
}

export default function GoogleAnalytics() {
  if (!GA_MEASUREMENT_ID) {
    return null
  }

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
        strategy="afterInteractive"
      />

      <Script id="google-analytics" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          window.gtag = function(){window.dataLayer.push(arguments);}
          window.gtag('js', new Date());

          window.gtag('config', '${GA_MEASUREMENT_ID}', { send_page_view: false });
        `}
      </Script>

      <Suspense fallback={null}>
        <PageViewTracker />
      </Suspense>
    </>
  )
}

declare global {
  interface Window {
    dataLayer: IArguments[]
    gtag?: (...args: unknown[]) => void
  }
}
