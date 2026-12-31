// Real viewer-session HTTP checks. Only creates/revokes a viewer session; never edits garden data.
const assert = require('node:assert/strict')
const base = process.env.FARM_HTTP_URL || 'http://localhost:3040'
const code = process.env.FARM_TEST_VIEW_CODE
async function main() {
  assert.match(
    code ?? '',
    /^\d{4}$/,
    'Set FARM_TEST_VIEW_CODE for this explicit live viewer-session check'
  )
  const request = (method, path, cookie, body) =>
    fetch(base + '/api/farm' + path, {
      method,
      headers: {
        Origin: new URL(base).origin,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
  assert.deepEqual(await (await request('GET', '/access')).json(), { access: null })
  const entered = await request('POST', '/access', null, { code })
  assert.equal(entered.status, 200)
  const setCookie = entered.headers.get('set-cookie')
  assert.match(setCookie, /HttpOnly/i)
  assert.match(setCookie, /SameSite=lax/i)
  assert.match(setCookie, /Path=\/api\/farm/i)
  const cookie = setCookie.split(';')[0]
  try {
    const identity = await (await request('GET', '/access', cookie)).json()
    assert.equal(identity.access.mode, 'view')
    const list = await request('GET', '', cookie)
    assert.equal(list.status, 200)
    const { items } = await list.json()
    assert.ok(items.length > 0)
    const farm = items[0]
    let checkedImages = 0
    for (const kind of ['materials', 'care']) {
      const recordsResponse = await request('GET', `/${farm.id}/${kind}`, cookie)
      assert.equal(recordsResponse.status, 200)
      assert.match(recordsResponse.headers.get('Cache-Control'), /no-store/)
      const data = await recordsResponse.json()
      const image = data.items.flatMap((item) => item.images ?? [])[0]
      if (image) {
        const response = await request('GET', `/${farm.id}/images/${image.id}?size=thumb`, cookie)
        assert.equal(response.status, 200)
        assert.match(response.headers.get('Content-Type'), /^image\//)
        await response.arrayBuffer()
        checkedImages++
      }
    }
    for (const [method, path] of [
      ['POST', ''],
      ['POST', '/bootstrap'],
      ['POST', '/drafts'],
      ['PATCH', `/${farm.id}`],
      ['POST', `/${farm.id}/materials`],
      ['PATCH', `/${farm.id}/materials/probe`],
      ['DELETE', `/${farm.id}/materials/probe`],
      ['POST', `/${farm.id}/care`],
      ['PATCH', `/${farm.id}/care/probe`],
      ['DELETE', `/${farm.id}/care/probe`],
      ['PATCH', `/${farm.id}/care/probe/status`],
      ['POST', `/${farm.id}/images`],
      ['DELETE', `/${farm.id}/images/probe`],
      ['PATCH', '/access'],
    ]) {
      const response = await request(method, path, cookie, {})
      assert.equal(response.status, 403)
      assert.equal((await response.json()).code, 'READ_ONLY')
    }
    console.log(
      JSON.stringify({
        passed: true,
        gardensVisible: items.length,
        checkedImages,
        blockedMutationRoutes: 14,
        api: 'real HTTP, no garden writes',
      })
    )
  } finally {
    assert.equal((await request('DELETE', '/access', cookie)).status, 200)
    assert.equal((await request('GET', '', cookie)).status, 401)
  }
}
main().catch((error) => {
  console.error(error.name + ': ' + error.message)
  process.exitCode = 1
})
