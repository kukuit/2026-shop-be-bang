import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/farm', '/api/farm'],
    },
    sitemap: 'https://camhuuco.vn/sitemap.xml',
  }
}
