// Tests the actual Farm service + HTTP dispatcher with an atomic Firestore double.
// No network calls or production credentials. This is not a live Firebase integration run.
const test = require('node:test')
const assert = require('node:assert/strict')
const { Writable } = require('node:stream')
const createLoader = require('./lib/load-project-ts.cjs')
const createDb = require('./lib/farm-test-db.cjs')
function setup() {
  const memory = createDb()
  const cookieJar = new Map()
  let user = { id: 'owner', role: 'admin', status: 'active' }
  let failCleanup = false
  const deleted = []
  const cloud = {
    uploader: {
      destroy: async (id) => {
        if (failCleanup) throw new Error('offline')
        deleted.push(id)
        return { result: 'ok' }
      },
      upload_stream: (options, callback) =>
        new Writable({
          write(bytes, encoding, done) {
            done()
          },
          final(done) {
            callback(null, { public_id: options.public_id, width: 1920, height: 960, bytes: 12345 })
            done()
          },
        }),
    },
    url: () => 'https://example.test/image',
  }
  const loader = createLoader({
    'next/headers': {
      cookies: () => ({
        get: (name) => (cookieJar.has(name) ? { value: cookieJar.get(name) } : undefined),
      }),
    },
    '@/lib/firebaseAdmin': { getAdminDb: () => memory.db },
    '@/lib/auth/current-user': {
      requireAuth: async () => (user ? { ok: true, user } : { ok: false }),
    },
    '@/lib/cloudinary': {
      getCloudinary: () => cloud,
      getCloudinaryFolderMode: async () => 'dynamic',
    },
  })
  const service = loader('src/modules/farm/server/service.ts')
  const http = loader('src/modules/farm/server/http.ts')
  const base = 'shopbebangcom/farm'
  return {
    ...memory,
    service,
    http,
    base,
    deleted,
    owner: user,
    cookieJar,
    setUser: (next) => {
      user = next
    },
    failCleanup: (value) => {
      failCleanup = value
    },
    image: loader('src/modules/farm/server/images.ts'),
  }
}
const gardenInput = (id = 'garden-a', slug = 'garden-a') => ({
  id,
  slug,
  name: `Vườn ${id}`,
  description: '',
  isActive: true,
  imageIds: [],
})
const purchase = (id = 'buy-1') => ({
  id,
  purchaseDate: '2026-12-31',
  content: 'Vật tư',
  amount: 100000,
  paymentStatus: 'PARTIAL',
  paidAmount: 40000,
  supplier: 'Đức Tiến',
  imageIds: [],
})
const careInput = (id = 'care-1') => ({
  id,
  scheduledDate: '2026-12-31',
  content: 'Tưới',
  status: 'PLANNED',
  imageIds: [],
})
const viewerCookie = (response) => {
  const cookie = response.cookies.get('be_bang_farm_view')
  assert.ok(cookie?.value)
  assert.equal(cookie.httpOnly, true)
  assert.equal(cookie.sameSite, 'lax')
  assert.equal(cookie.path, '/api/farm')
  assert.equal(cookie.maxAge, 43200)
  return cookie.value
}
const call = (env, method, path, value, headers = {}) =>
  env.http.handleFarmRequest(
    new Request(`http://localhost/api/farm/${path.join('/')}`, {
      method,
      headers: { ...(value ? { 'Content-Type': 'application/json' } : {}), ...headers },
      ...(value ? { body: JSON.stringify(value) } : {}),
    }),
    path
  )

test('view code grants only reads, including images; all mutations reject even with an admin cookie', async () => {
  const env = setup()
  await env.service.saveFarm(env.owner, gardenInput())
  await env.service.saveFarm(env.owner, gardenInput('garden-b', 'garden-b'))
  await env.service.saveRecord(env.owner, 'garden-a', 'materials', purchase())
  await env.service.saveRecord(env.owner, 'garden-a', 'care', careInput())
  assert.equal((await call(env, 'PATCH', ['access'], { code: '2468' })).status, 200)
  const config = env.documents.get(`${env.base}/settings/viewerAccess`)
  assert.notEqual(config.pinHash, '2468')
  env.setUser(null)
  assert.deepEqual(await (await call(env, 'GET', ['access'])).json(), { access: null })
  assert.equal((await call(env, 'POST', ['access'], { code: '2468', role: 'admin' })).status, 400)
  assert.equal((await call(env, 'POST', ['access'], { code: 'abc' })).status, 400)
  assert.equal((await call(env, 'POST', ['access'], { code: '9999' })).status, 401)
  const entered = await call(env, 'POST', ['access'], { code: '2468' })
  assert.equal(entered.status, 200)
  assert.equal((await entered.json()).access.mode, 'view')
  env.cookieJar.set('be_bang_farm_view', viewerCookie(entered))
  const viewer = { id: 'viewer', role: 'viewer' }
  for (const path of [
    [],
    ['garden-a'],
    ['garden-b'],
    ['garden-a', 'materials'],
    ['garden-a', 'care'],
  ]) {
    const response = await call(env, 'GET', path)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('Cache-Control'), /no-store/)
  }
  const imageId = 'viewer-image'
  env.documents.set(`${env.base}/images/${imageId}`, {
    id: imageId,
    farmId: 'garden-a',
    recordId: 'buy-1',
    kind: 'materials',
    uploadedBy: 'owner',
    state: 'attached',
    publicId: 'private-test-image',
  })
  const previousFetch = global.fetch
  try {
    global.fetch = async () =>
      new Response('fixture-image', { headers: { 'Content-Type': 'image/png' } })
    const image = await call(env, 'GET', ['garden-a', 'images', imageId])
    assert.equal(image.status, 200)
    assert.equal(await image.text(), 'fixture-image')
  } finally {
    global.fetch = previousFetch
  }
  env.setUser(env.owner)
  assert.equal((await (await call(env, 'GET', ['access'])).json()).access.mode, 'view')
  const before = structuredClone([...env.documents])
  for (const [method, path] of [
    ['POST', []],
    ['POST', ['bootstrap']],
    ['POST', ['drafts']],
    ['PATCH', ['garden-a']],
    ['POST', ['garden-a', 'materials']],
    ['PATCH', ['garden-a', 'materials', 'buy-1']],
    ['DELETE', ['garden-a', 'materials', 'buy-1']],
    ['POST', ['garden-a', 'care']],
    ['PATCH', ['garden-a', 'care', 'care-1']],
    ['DELETE', ['garden-a', 'care', 'care-1']],
    ['PATCH', ['garden-a', 'care', 'care-1', 'status']],
    ['POST', ['garden-a', 'images']],
    ['DELETE', ['garden-a', 'images', imageId]],
    ['PATCH', ['access']],
  ]) {
    const response = await call(env, method, path, {})
    assert.equal(response.status, 403, method + ' ' + path.join('/'))
    assert.equal((await response.json()).code, 'READ_ONLY')
  }
  assert.deepEqual([...env.documents], before)
  for (const action of [
    () => env.service.saveFarm(viewer, gardenInput()),
    () => env.service.saveRecord(viewer, 'garden-a', 'care', careInput()),
    () => env.service.deleteRecord(viewer, 'garden-a', 'materials', 'buy-1', { version: 1 }),
    () =>
      env.service.changeCareStatus(viewer, 'garden-a', 'care-1', {
        status: 'COMPLETED',
        version: 1,
      }),
    () => env.image.uploadImage(viewer, 'garden-a', new Request('http://localhost')),
    () => env.image.deletePendingImage(viewer, 'garden-a', imageId),
  ])
    await assert.rejects(action, (error) => error.code === 'READ_ONLY')
  assert.equal((await call(env, 'DELETE', ['access'])).status, 200)
  assert.equal(
    (await call(env, 'GET', [])).status,
    401,
    'revoked viewer does not fall back to admin'
  )
  env.cookieJar.clear()
  assert.equal((await (await call(env, 'GET', ['access'])).json()).access.mode, 'edit')
})

test('viewer sessions expire, reject tampering, revoke on code change and preserve leading zeroes', async () => {
  const env = setup()
  await env.service.saveFarm(env.owner, gardenInput())
  env.setUser({ id: 'owner', role: 'user' })
  assert.equal((await call(env, 'PATCH', ['access'], { code: '0123' })).status, 200)
  const first = viewerCookie(await call(env, 'POST', ['access'], { code: '0123' }))
  const sessionPath = [...env.documents.keys()].find((path) => path.includes('/viewerSessions/'))
  env.cookieJar.set('be_bang_farm_view', first)
  env.documents.get(sessionPath).expiresAt = '2000-01-01T00:00:00.000Z'
  assert.equal((await call(env, 'GET', [])).status, 401)
  assert.deepEqual(await (await call(env, 'GET', ['access'])).json(), { access: null })
  env.cookieJar.set('be_bang_farm_view', first.slice(0, -1) + (first.endsWith('a') ? 'b' : 'a'))
  assert.equal((await call(env, 'GET', [])).status, 401)
  env.cookieJar.clear()
  const second = viewerCookie(await call(env, 'POST', ['access'], { code: '0123' }))
  assert.equal((await call(env, 'PATCH', ['access'], { code: '5678' })).status, 200)
  env.cookieJar.set('be_bang_farm_view', second)
  assert.equal((await call(env, 'GET', [])).status, 401)
  env.cookieJar.clear()
  assert.equal((await call(env, 'POST', ['access'], { code: '0123' })).status, 401)
  assert.equal((await call(env, 'POST', ['access'], { code: '5678' })).status, 200)
  env.setUser({ id: 'stranger', role: 'user' })
  assert.equal((await call(env, 'PATCH', ['access'], { code: '9999' })).status, 403)
  env.setUser(null)
  assert.equal((await call(env, 'PATCH', ['access'], { code: '9999' })).status, 401)
})

test('view code rate limiting is atomic across parallel attempts; cross-site entry and changes fail', async () => {
  const env = setup()
  assert.equal((await call(env, 'POST', ['access'], { code: '2468' })).status, 503)
  await call(env, 'PATCH', ['access'], { code: '2468' })
  for (const method of ['POST', 'PATCH', 'DELETE']) {
    assert.equal(
      (await call(env, method, ['access'], { code: '2468' }, { Origin: 'https://evil.test' }))
        .status,
      403
    )
  }
  const responses = await Promise.all(
    Array.from({ length: 8 }, () =>
      call(env, 'POST', ['access'], { code: '0000' }, { 'x-real-ip': '192.0.2.1' })
    )
  )
  assert.equal(responses.filter((r) => r.status === 401).length, 5)
  assert.equal(responses.filter((r) => r.status === 429).length, 3)
  assert.ok(Number(responses.find((r) => r.status === 429).headers.get('Retry-After')) > 0)
  assert.equal(
    (await call(env, 'POST', ['access'], { code: '2468' }, { 'x-real-ip': '192.0.2.1' })).status,
    429
  )
  assert.equal(
    (await call(env, 'POST', ['access'], { code: '2468' }, { 'x-real-ip': '192.0.2.2' })).status,
    200
  )
  const limit = [...env.documents.entries()].find(([path]) =>
    path.includes('/viewerRateLimits/')
  )[1]
  limit.windowStartedAt = 0
  assert.equal(
    (await call(env, 'POST', ['access'], { code: '2468' }, { 'x-real-ip': '192.0.2.1' })).status,
    200
  )
})

test('farms isolate records, preserve archive data, enforce global slug uniqueness and versions', async () => {
  const env = setup(),
    { service, owner } = env
  await service.saveFarm(owner, gardenInput())
  await service.saveFarm(owner, gardenInput('garden-b', 'garden-b'))
  await service.saveRecord(owner, 'garden-a', 'materials', purchase())
  assert.equal(
    (await service.listRecords(owner, 'garden-b', 'materials', new URLSearchParams())).items.length,
    0
  )
  assert.equal(
    (await service.listRecords(owner, 'garden-a', 'materials', new URLSearchParams())).summary
      .totalDebt,
    60000
  )
  await service.saveFarm(owner, { ...gardenInput(), version: 1, isActive: false }, 'garden-a')
  assert.equal(
    (await service.listRecords(owner, 'garden-a', 'materials', new URLSearchParams())).items.length,
    1
  )
  await assert.rejects(
    service.saveFarm(owner, { ...gardenInput(), version: 1 }, 'garden-a'),
    (error) => error.code === 'VERSION_CONFLICT'
  )
  await assert.rejects(
    service.saveFarm(owner, gardenInput('garden-c', 'garden-b')),
    (error) => error.code === 'SLUG_CONFLICT'
  )
  await service.saveFarm(owner, { ...gardenInput(), slug: 'new-slug', version: 2 }, 'garden-a')
  assert.equal(env.documents.has(`${env.base}/slugs/garden-a`), false)
  assert.equal(env.documents.get(`${env.base}/slugs/new-slug`).farmId, 'garden-a')
})
test('owner/admin authorization, unauthenticated calls and same-origin mutation protection', async () => {
  const env = setup()
  await env.service.saveFarm(env.owner, gardenInput())
  env.setUser({ id: 'intruder', role: 'user' })
  for (const [method, path, body] of [
    ['GET', ['garden-a']],
    ['POST', ['garden-a', 'materials'], purchase()],
    ['PATCH', ['garden-a'], { ...gardenInput(), version: 1 }],
    ['DELETE', ['garden-a', 'care', 'care-1'], { version: 1 }],
  ]) {
    const response = await call(env, method, path, body)
    assert.equal(response.status, 404)
  }
  assert.equal((await call(env, 'GET', [])).status, 403)
  env.setUser(null)
  assert.equal((await call(env, 'GET', [])).status, 401)
  env.setUser(env.owner)
  assert.equal(
    (await call(env, 'POST', [], gardenInput(), { Origin: 'https://evil.test' })).status,
    403
  )
  assert.equal(
    (await call(env, 'POST', [], gardenInput(), { 'sec-fetch-site': 'cross-site' })).status,
    403
  )
})
test('record IDs cannot address another garden and ownership fields cannot be injected', async () => {
  const env = setup()
  await env.service.saveFarm(env.owner, gardenInput())
  await env.service.saveFarm(env.owner, gardenInput('garden-b', 'garden-b'))
  await env.service.saveRecord(env.owner, 'garden-a', 'materials', purchase())
  const wrong = await call(env, 'PATCH', ['garden-b', 'materials', 'buy-1'], {
    ...purchase(),
    version: 1,
  })
  assert.equal(wrong.status, 404)
  assert.equal(
    (
      await call(env, 'POST', ['garden-a', 'materials'], {
        ...purchase('new-id'),
        farmId: 'garden-b',
      })
    ).status,
    400
  )
  assert.equal(
    (
      await call(env, 'PATCH', ['garden-a', 'materials', 'buy-1'], {
        ...purchase('different'),
        version: 1,
      })
    ).status,
    400
  )
  assert.equal((await call(env, 'GET', ['garden-a', 'materials'], undefined, {})).status, 200)
})
test('create retries are idempotent, stale updates/deletes fail, and database survives a new loader', async () => {
  const env = setup()
  await env.service.saveFarm(env.owner, gardenInput())
  await Promise.all([
    env.service.saveRecord(env.owner, 'garden-a', 'materials', purchase()),
    env.service.saveRecord(env.owner, 'garden-a', 'materials', purchase()),
  ])
  assert.equal(
    (await env.service.listRecords(env.owner, 'garden-a', 'materials', new URLSearchParams())).items
      .length,
    1
  )
  await env.service.saveRecord(
    env.owner,
    'garden-a',
    'materials',
    { ...purchase(), version: 1, amount: 200000 },
    'buy-1'
  )
  await assert.rejects(
    env.service.deleteRecord(env.owner, 'garden-a', 'materials', 'buy-1', { version: 1 }),
    (error) => error.code === 'VERSION_CONFLICT'
  )
  const loader = createLoader({ '@/lib/firebaseAdmin': { getAdminDb: () => env.db } })
  const reloaded = loader('src/modules/farm/server/service.ts')
  assert.equal(
    (await reloaded.listRecords(env.owner, 'garden-a', 'materials', new URLSearchParams())).summary
      .totalAmount,
    200000
  )
  await env.service.deleteRecord(env.owner, 'garden-a', 'materials', 'buy-1', { version: 2 })
  assert.equal(
    (await reloaded.listRecords(env.owner, 'garden-a', 'materials', new URLSearchParams())).summary
      .totalAmount,
    0
  )
})
test('care direct completion, reopen confirmation and no material side effects', async () => {
  const env = setup()
  await env.service.saveFarm(env.owner, gardenInput())
  await env.service.saveRecord(env.owner, 'garden-a', 'care', careInput())
  const completed = await env.service.changeCareStatus(env.owner, 'garden-a', 'care-1', {
    version: 1,
    status: 'COMPLETED',
  })
  assert.match(completed.item.completedDate, /^\d{4}-\d{2}-\d{2}$/)
  await assert.rejects(
    env.service.changeCareStatus(env.owner, 'garden-a', 'care-1', {
      version: 2,
      status: 'PLANNED',
    }),
    (error) => error.code === 'REOPEN_CONFIRMATION_REQUIRED'
  )
  const reopened = await env.service.changeCareStatus(env.owner, 'garden-a', 'care-1', {
    version: 2,
    status: 'IN_PROGRESS',
    confirmReopen: true,
  })
  assert.equal(reopened.item.completedDate, null)
  assert.equal(
    (await env.service.listRecords(env.owner, 'garden-a', 'materials', new URLSearchParams())).items
      .length,
    0
  )
})

test('optional care cost persists, totals follow filters, and old records stay compatible', async () => {
  const env = setup()
  await env.service.saveFarm(env.owner, gardenInput())
  await env.service.saveRecord(env.owner, 'garden-a', 'care', careInput('free-care'))
  await env.service.saveRecord(env.owner, 'garden-a', 'care', {
    ...careInput('paid-care'),
    cost: 1500000,
  })
  let listed = await env.service.listRecords(env.owner, 'garden-a', 'care', new URLSearchParams())
  assert.equal(listed.summary.totalCost, 1500000)
  assert.equal(listed.items.find((item) => item.id === 'free-care').cost, 0)
  await env.service.saveRecord(
    env.owner,
    'garden-a',
    'care',
    { ...careInput('paid-care'), cost: 2000000, version: 1 },
    'paid-care'
  )
  const completed = await env.service.changeCareStatus(env.owner, 'garden-a', 'paid-care', {
    version: 2,
    status: 'COMPLETED',
  })
  assert.equal(completed.item.cost, 2000000)
  await env.service.saveRecord(
    env.owner,
    'garden-a',
    'care',
    { ...careInput('paid-care'), status: 'COMPLETED', version: 3 },
    'paid-care'
  )
  listed = await env.service.listRecords(
    env.owner,
    'garden-a',
    'care',
    new URLSearchParams('status=COMPLETED')
  )
  assert.equal(listed.summary.totalCost, 2000000)
  assert.equal(listed.items[0].cost, 2000000, 'An older edit payload must not erase a saved cost')
  const legacyPath = `${env.base}/farms/garden-a/care/free-care`
  const legacy = env.documents.get(legacyPath)
  delete legacy.cost
  env.documents.set(legacyPath, legacy)
  listed = await env.service.listRecords(
    env.owner,
    'garden-a',
    'care',
    new URLSearchParams('status=PLANNED')
  )
  assert.equal(listed.summary.totalCost, 0)
  assert.equal(listed.items[0].cost, 0)
  assert.equal(
    (await call(env, 'POST', ['garden-a', 'care'], { ...careInput('invalid-cost'), cost: -1 }))
      .status,
    400
  )
  await env.service.deleteRecord(env.owner, 'garden-a', 'care', 'paid-care', { version: 4 })
  assert.equal(
    (await env.service.listRecords(env.owner, 'garden-a', 'care', new URLSearchParams())).summary
      .totalCost,
    0
  )
})
test('image binding is immutable; old images delete only after record commit and failed cleanup is durable', async () => {
  const env = setup()
  await env.service.saveFarm(env.owner, gardenInput())
  const image = {
    id: 'image-1',
    farmId: 'garden-a',
    recordId: 'buy-1',
    kind: 'materials',
    uploadedBy: env.owner.id,
    state: 'pending',
    publicId: 'shopbebang/farm/garden-a/materials/buy-1/image-1',
    url: '/api/farm/garden-a/images/image-1',
    width: 10,
    height: 10,
    bytes: 100,
    createdAt: '2026-12-31',
    cleanupAfter: '2027-01-01',
  }
  env.documents.set(`${env.base}/images/image-1`, image)
  await assert.rejects(
    env.service.saveRecord(env.owner, 'garden-a', 'care', {
      ...careInput(),
      imageIds: ['image-1'],
    }),
    (error) => error.code === 'INVALID_IMAGE'
  )
  await env.service.saveRecord(env.owner, 'garden-a', 'materials', {
    ...purchase(),
    imageIds: ['image-1'],
  })
  assert.equal(env.documents.get(`${env.base}/images/image-1`).state, 'attached')
  await assert.rejects(
    env.image.deletePendingImage(env.owner, 'garden-a', 'image-1'),
    (error) => error.code === 'IMAGE_ATTACHED'
  )
  await assert.rejects(
    env.service.saveRecord(
      env.owner,
      'garden-a',
      'materials',
      { ...purchase(), version: 9, imageIds: [] },
      'buy-1'
    ),
    (error) => error.code === 'VERSION_CONFLICT'
  )
  assert.equal(env.deleted.length, 0)
  env.failCleanup(true)
  const result = await env.service.saveRecord(
    env.owner,
    'garden-a',
    'materials',
    { ...purchase(), version: 1, imageIds: [] },
    'buy-1'
  )
  assert.equal(result.cleanupPending, true)
  assert.equal(env.documents.get(`${env.base}/images/image-1`).state, 'deleting')
  assert.equal(env.documents.get(`${env.base}/farms/garden-a/materials/buy-1`).images.length, 0)
  env.failCleanup(false)
  assert.equal(await env.image.cleanupImages(['image-1']), false)
  assert.equal(env.documents.has(`${env.base}/images/image-1`), false)
})
test('upload uses authenticated delivery and validates MIME/content; cleanup cancels unused uploads', async () => {
  const env = setup()
  await env.service.saveFarm(env.owner, gardenInput())
  const form = new FormData()
  form.set(
    'file',
    new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0])], { type: 'image/png' }),
    'receipt.png'
  )
  form.set('kind', 'materials')
  form.set('recordId', 'buy-1')
  const response = await env.http.handleFarmRequest(
    new Request('http://localhost/api/farm/garden-a/images', { method: 'POST', body: form }),
    ['garden-a', 'images']
  )
  assert.equal(response.status, 201)
  const uploaded = (await response.json()).image
  assert.match(uploaded.url, /^\/api\/farm\/garden-a\/images\//)
  assert.equal(
    (await env.image.deletePendingImage(env.owner, 'garden-a', uploaded.id)).deleted,
    true
  )
  assert.equal(env.documents.has(`${env.base}/images/${uploaded.id}`), false)
  form.set('file', new Blob(['not an image'], { type: 'image/png' }), 'bad.png')
  assert.equal(
    (
      await env.http.handleFarmRequest(
        new Request('http://localhost/api/farm/garden-a/images', { method: 'POST', body: form }),
        ['garden-a', 'images']
      )
    ).status,
    415
  )
})
test('bootstrap is idempotent and creates only empty gardens; HTTP filters/errors match contract', async () => {
  const env = setup()
  await Promise.all([env.service.bootstrapFarms(env.owner), env.service.bootstrapFarms(env.owner)])
  const list = await env.service.listFarms(env.owner)
  assert.equal(list.items.length, 2)
  assert.equal(
    list.items.reduce((sum, farm) => sum + farm.totalAmount + farm.pendingCare, 0),
    0
  )
  const id = list.items[0].id
  const renamed = list.items[0]
  await env.service.saveFarm(
    env.owner,
    {
      id,
      name: renamed.name,
      slug: 'renamed-default',
      isActive: false,
      version: renamed.version,
      imageIds: [],
    },
    id
  )
  await env.service.bootstrapFarms(env.owner)
  assert.equal(
    (await env.service.listFarms(env.owner)).items.length,
    2,
    'Renaming/archiving a default must not recreate the old garden'
  )
  const badFilter = await env.http.handleFarmRequest(
    new Request(`http://localhost/api/farm/${id}/materials?from=2026-02-31`),
    [id, 'materials']
  )
  assert.equal(badFilter.status, 400)
  assert.equal((await call(env, 'GET', [id])).headers.get('Cache-Control'), 'private, no-store')
  assert.equal((await call(env, 'GET', [id, 'unknown'])).status, 404)
})
