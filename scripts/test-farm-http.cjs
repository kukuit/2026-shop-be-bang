// Live HTTP smoke checks; intentionally unauthenticated and non-mutating.
const assert = require('node:assert/strict')
const base = process.env.FARM_BROWSER_URL || 'http://127.0.0.1:3040'
async function main() {
  for (const url of [
    '/api/farm',
    '/api/farm/probe',
    '/api/farm/probe/materials',
    '/api/farm/probe/care',
    '/api/farm/probe/images/probe',
  ]) {
    const response = await fetch(base + url)
    assert.equal(response.status, 401, url)
    assert.equal((await response.json()).code, 'AUTH_REQUIRED', url)
    assert.match(response.headers.get('cache-control'), /no-store/)
  }
  const crossSite = await fetch(base + '/api/farm', {
    method: 'POST',
    headers: { Origin: 'https://untrusted.example', 'Content-Type': 'application/json' },
    body: '{}',
  })
  assert.equal(crossSite.status, 403)
  const page = await fetch(base + '/farm')
  assert.equal(page.status, 200)
  assert.match(await page.text(), /noindex/)
  const redirect = await fetch(base + '/farm/vuon-7-hung', { redirect: 'manual' })
  assert.equal(redirect.status, 307)
  assert.equal(redirect.headers.get('location'), '/farm/vuon-7-hung/cham-soc')
  assert.doesNotMatch(await (await fetch(base + '/sitemap.xml')).text(), /\/farm/)
  console.log(
    'Live HTTP: 5 protected endpoints, cross-site rejection, noindex, slug redirect and sitemap exclusion passed.'
  )
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
