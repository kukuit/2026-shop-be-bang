// Actual Chrome UI + image-resize checks against Next production.
// API fixtures are intercepted in this isolated Chrome tab; no production writes/uploads.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const WebSocket = require('ws')
const load = require('./lib/load-project-ts.cjs')()
const { materialFixtures, careFixtures } = load('src/modules/farm/fixtures.ts')
const { materialSummary, filterMaterials, sortCare, todayVietnam, isOverdue } = load(
  'src/modules/farm/domain.ts'
)
const base = process.env.FARM_BROWSER_URL || 'http://127.0.0.1:3040'
const cdpBase = process.env.FARM_CDP_URL || 'http://127.0.0.1:9359'
const output = path.resolve(__dirname, '../node_modules/.cache/farm-browser')
fs.mkdirSync(output, { recursive: true })
const now = '2026-12-31T12:00:00.000Z'
const makeFarm = (id, slug, name) => ({
  id,
  slug,
  name,
  description: '',
  isActive: true,
  ownerId: 'browser-owner',
  image: null,
  version: 1,
  createdAt: now,
  updatedAt: now,
})
const gardens = [
  makeFarm('hung', 'vuon-7-hung', 'Vườn 7 Hùng'),
  makeFarm('hiep', 'vuon-xuan-hiep', 'Vườn Xuân Hiệp'),
]
const records = {
  hung: {
    materials: materialFixtures.map((record) => ({
      ...record,
      farmId: 'hung',
      version: 1,
      createdAt: now,
      updatedAt: now,
    })),
    care: careFixtures.map((record) => ({
      ...record,
      farmId: 'hung',
      version: 1,
      createdAt: now,
      updatedAt: now,
    })),
  },
  hiep: { materials: [], care: [] },
}
const uploaded = new Map()
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==',
  'base64'
)
async function main() {
  const targets = await (await fetch(cdpBase + '/json')).json()
  const target = targets.find((target) => target.type === 'page')
  assert.ok(target, 'Start an isolated Chrome with remote debugging on 9359')
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve) => socket.once('open', resolve))
  let sequence = 0
  let failNextUpload = false
  let failNextMaterialLoad = false
  let fixtureAccount = true
  let fixtureAccess = 'edit'
  let fixtureCode = '1357'
  let holdAuth = false
  let holdAccess = false
  let releaseAuth
  let releaseAccess
  const viewerMutations = []
  const waitNode = async (condition) => {
    const deadline = Date.now() + 45000
    while (!condition()) {
      if (Date.now() > deadline) throw new Error('Timed out waiting for intercepted auth request')
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
  }
  const pending = new Map(),
    exceptions = [],
    interceptedErrors = [],
    facts = []
  const cdp = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++sequence
      pending.set(id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params }))
    })
  socket.on('message', (bytes) => {
    const message = JSON.parse(String(bytes))
    if (message.id) {
      const task = pending.get(message.id)
      pending.delete(message.id)
      if (task) message.error ? task.reject(message.error) : task.resolve(message.result)
    } else if (message.method === 'Runtime.exceptionThrown')
      exceptions.push(message.params.exceptionDetails.exception?.description)
    else if (message.method === 'Fetch.requestPaused')
      void intercept(message.params).catch((error) => {
        interceptedErrors.push(error.message)
        void fulfill(message.params.requestId, { message: error.message }, 500)
      })
  })
  const evaluate = async (expression) => {
    const result = await cdp('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })
    if (result.exceptionDetails)
      throw new Error(result.exceptionDetails.exception?.description || 'Browser evaluation failed')
    return result.result.value
  }
  const wait = async (expression) => {
    const deadline = Date.now() + 45000
    while (Date.now() < deadline) {
      try {
        if (await evaluate(`Boolean(${expression})`)) return
      } catch (error) {
        if (!/context|navigat/i.test(error.message)) throw error
      }
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error(
      `Timed out: ${expression}\n${exceptions.join('\n')}\n${interceptedErrors.join('\n')}`
    )
  }
  const fulfill = (requestId, body, status = 200, mime = 'application/json') =>
    cdp('Fetch.fulfillRequest', {
      requestId,
      responseCode: status,
      responseHeaders: [
        { name: 'content-type', value: mime },
        { name: 'cache-control', value: 'no-store' },
      ],
      body: (Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body))).toString('base64'),
    })
  async function intercept(event) {
    const url = new URL(event.request.url),
      method = event.request.method
    const route = url.pathname
      .replace(/^\/api\/farm\/?/, '')
      .split('/')
      .filter(Boolean)
    const body = event.request.postData?.startsWith('{') ? JSON.parse(event.request.postData) : {}
    if (url.pathname === '/api/auth/me') {
      if (holdAuth)
        await new Promise((resolve) => {
          releaseAuth = resolve
        })
      if (!fixtureAccount) return fulfill(event.requestId, { authenticated: false, user: null })
      return fulfill(event.requestId, {
        authenticated: true,
        user: {
          id: 'browser-owner',
          username: 'browser-owner',
          displayName: 'Chủ vườn kiểm thử',
          role: 'admin',
          status: 'active',
          avatar: null,
          activeGame: false,
        },
      })
    }
    if (route[0] === 'access') {
      if (method === 'GET') {
        if (holdAccess)
          await new Promise((resolve) => {
            releaseAccess = resolve
          })
        return fulfill(event.requestId, {
          access: fixtureAccess
            ? {
                mode: fixtureAccess,
                userId: fixtureAccess === 'view' ? 'browser-viewer' : 'browser-owner',
                displayName: 'Chủ vườn kiểm thử',
              }
            : null,
        })
      }
      if (method === 'POST') {
        if (body.code !== fixtureCode)
          return fulfill(
            event.requestId,
            { code: 'INVALID_VIEW_CODE', message: 'Mã vào xem không đúng.' },
            401
          )
        fixtureAccess = 'view'
        return fulfill(event.requestId, {
          access: { mode: 'view', userId: 'browser-viewer', displayName: 'Khách xem vườn' },
        })
      }
      if (method === 'PATCH') {
        assert.equal(fixtureAccess, 'edit')
        fixtureCode = body.code
        return fulfill(event.requestId, { changed: true })
      }
      if (method === 'DELETE') {
        fixtureAccess = fixtureAccount ? 'edit' : null
        return fulfill(event.requestId, { exited: true })
      }
    }
    if (fixtureAccess === 'view' && method !== 'GET') {
      viewerMutations.push(method + ' ' + url.pathname)
      return fulfill(event.requestId, { code: 'READ_ONLY', message: 'Chỉ được xem.' }, 403)
    }
    if (!route.length && method === 'GET')
      return fulfill(event.requestId, {
        items: gardens.map((garden) => ({
          ...garden,
          totalAmount: materialSummary(records[garden.id].materials).totalAmount,
          pendingCare: records[garden.id].care.filter((record) => record.status !== 'COMPLETED')
            .length,
        })),
      })
    if (route[0] === 'bootstrap') return fulfill(event.requestId, { initialized: true })
    if (route[0] === 'drafts') return fulfill(event.requestId, { id: randomUUID() })
    if (!route.length && method === 'POST') {
      const item = {
        ...body,
        ownerId: 'browser-owner',
        image: uploaded.get(body.imageIds?.[0]) || null,
        version: 1,
        createdAt: now,
        updatedAt: now,
      }
      gardens.push(item)
      records[item.id] = { materials: [], care: [] }
      return fulfill(event.requestId, { item }, 201)
    }
    const [farmId, kind, id, action] = route
    const farm = gardens.find((farm) => farm.id === farmId)
    if (kind === 'images') {
      if (method === 'GET') return fulfill(event.requestId, png, 200, 'image/png')
      if (method === 'DELETE') {
        uploaded.delete(id)
        return fulfill(event.requestId, { deleted: true })
      }
      if (failNextUpload) {
        failNextUpload = false
        return fulfill(event.requestId, { message: 'Upload lỗi kiểm thử, hãy thử lại.' }, 502)
      }
      const imageId = randomUUID()
      const image = {
        id: imageId,
        url: `/api/farm/${farmId}/images/${imageId}`,
        publicId: `shopbebang/farm/${farmId}/materials/mock/${imageId}`,
        width: 1280,
        height: 640,
        bytes: 12345,
        createdAt: now,
      }
      uploaded.set(imageId, image)
      return fulfill(event.requestId, { image }, 201)
    }
    if (!farm) return fulfill(event.requestId, { message: 'Không tìm thấy vườn.' }, 404)
    if (route.length === 1) {
      if (method === 'PATCH')
        Object.assign(farm, body, {
          image: uploaded.get(body.imageIds?.[0]) || null,
          version: farm.version + 1,
        })
      return fulfill(event.requestId, { item: farm })
    }
    if (!['materials', 'care'].includes(kind))
      throw new Error('Unexpected fixture route: ' + url.pathname)
    const items = records[farmId][kind]
    if (method === 'GET') {
      if (kind === 'materials' && failNextMaterialLoad) {
        failNextMaterialLoad = false
        return fulfill(event.requestId, { message: 'Lỗi tải dữ liệu kiểm thử.' }, 503)
      }
      const status = url.searchParams.get('status')
      if (kind === 'materials') {
        const filtered = filterMaterials(items, {
          status,
          from: url.searchParams.get('from'),
          to: url.searchParams.get('to'),
        })
        return fulfill(event.requestId, {
          items: filtered,
          summary: materialSummary(filtered),
          suppliers: ['Đức Tiến'],
          scope: 'filtered',
        })
      }
      const filtered = sortCare(
        items.filter(
          (item) => !status || (status === 'OVERDUE' ? isOverdue(item) : item.status === status)
        )
      )
      return fulfill(event.requestId, {
        items: filtered,
        today: todayVietnam(),
        summary: {
          planned: filtered.filter((item) => item.status === 'PLANNED').length,
          inProgress: filtered.filter((item) => item.status === 'IN_PROGRESS').length,
          completed: filtered.filter((item) => item.status === 'COMPLETED').length,
          overdue: filtered.filter((item) => isOverdue(item)).length,
          totalCost: filtered.reduce((total, item) => total + (item.cost ?? 0), 0),
        },
      })
    }
    if (method === 'DELETE') {
      items.splice(
        items.findIndex((item) => item.id === id),
        1
      )
      return fulfill(event.requestId, { deleted: true })
    }
    const existing = items.find((item) => item.id === id)
    if (action === 'status') {
      Object.assign(existing, body, {
        completedDate: body.status === 'COMPLETED' ? todayVietnam() : null,
        version: existing.version + 1,
      })
      return fulfill(event.requestId, { item: existing })
    }
    const values = {
      ...body,
      farmId,
      images: (body.imageIds || []).map((id) => uploaded.get(id)),
      updatedAt: now,
    }
    if (kind === 'materials')
      values.paidAmount =
        values.paymentStatus === 'PAID'
          ? values.amount
          : values.paymentStatus === 'UNKNOWN'
            ? null
            : values.paymentStatus === 'UNPAID'
              ? 0
              : values.paidAmount
    if (existing) Object.assign(existing, values, { version: existing.version + 1 })
    else items.push({ ...values, version: 1, createdAt: now })
    return fulfill(
      event.requestId,
      { item: existing || items.at(-1) },
      method === 'POST' ? 201 : 200
    )
  }
  const click = (selector) =>
    evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const clickText = (text, scope = 'document') =>
    evaluate(
      `Array.from(${scope}.querySelectorAll('button')).find(button => button.textContent.trim() === ${JSON.stringify(text)} && button.getBoundingClientRect().width > 0).click()`
    )
  const setField = (
    label,
    value,
    tag = 'input',
    scope = "document.querySelector('dialog[open]')"
  ) =>
    evaluate(
      `(() => { const label = Array.from(${scope}.querySelectorAll('.farm-field')).find(label => label.querySelector('span').textContent === ${JSON.stringify(label)}); const input=label.querySelector(${JSON.stringify(tag)}); Object.getOwnPropertyDescriptor(${tag === 'textarea' ? 'HTMLTextAreaElement' : tag === 'select' ? 'HTMLSelectElement' : 'HTMLInputElement'}.prototype, 'value').set.call(input, ${JSON.stringify(value)}); input.dispatchEvent(new Event(${JSON.stringify(tag === 'select' ? 'change' : 'input')}, { bubbles: true })); })()`
    )
  const screenshot = async (name) => {
    const capture = await cdp('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false,
    })
    fs.writeFileSync(path.join(output, `${name}.png`), Buffer.from(capture.data, 'base64'))
  }
  const noOverflow = async (label) => {
    const info = await evaluate(
      `({viewport:innerWidth,scroll:document.documentElement.scrollWidth})`
    )
    assert.ok(info.scroll <= info.viewport + 1, label + ': ' + JSON.stringify(info))
  }
  const checkFormScroll = async (label, width, height, mobile) => {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
    const initial = await evaluate(`(() => {
      const body=document.querySelector('dialog[open] .dialog-body');
      body.scrollTop=0;
      const rect=body.getBoundingClientRect();
      return {maxScroll:body.scrollHeight-body.clientHeight,x:rect.right-10,y:(rect.top+rect.bottom)/2};
    })()`)
    assert.ok(initial.maxScroll > 0, label + ': long form needs a bounded scroll area')
    await cdp('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      x: initial.x,
      y: initial.y,
      deltaX: 0,
      deltaY: 20000,
    })
    await wait("document.querySelector('dialog[open] .dialog-body').scrollTop>0")
    await evaluate("document.querySelector('dialog[open] .dialog-body').scrollTop=100000")
    const final = await evaluate(`(() => {
      const dialog=document.querySelector('dialog[open]');
      const body=dialog.querySelector('.dialog-body');
      const fields=body.querySelector('fieldset') || body;
      const last=fields.lastElementChild.getBoundingClientRect();
      const rect=body.getBoundingClientRect();
      const footer=dialog.querySelector('.dialog-footer').getBoundingClientRect();
      return {scrollTop:body.scrollTop,maxScroll:body.scrollHeight-body.clientHeight,lastBottom:last.bottom,bodyBottom:rect.bottom,footerTop:footer.top,footerBottom:footer.bottom,viewport:innerHeight};
    })()`)
    assert.ok(final.scrollTop >= final.maxScroll - 1, label + ': scroll reaches the end')
    assert.ok(final.lastBottom <= final.bodyBottom + 1, label + ': last field remains visible')
    assert.ok(final.bodyBottom <= final.footerTop + 1, label + ': footer must not cover fields')
    assert.ok(
      final.footerBottom <= final.viewport + 1,
      label + ': save/cancel stay in the viewport'
    )
    await noOverflow(label)
    await screenshot(label)
    facts.push(`Scroll reaches final field with visible save/cancel: ${label}`)
    await evaluate("document.querySelector('dialog[open] .dialog-body').scrollTop=0")
  }
  try {
    await cdp('Page.enable')
    await cdp('Runtime.enable')
    await cdp('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await cdp('Page.navigate', { url: base + '/farm' })
    await wait(
      "document.querySelector('.farm-access') && document.body.textContent.includes('Đăng nhập')"
    )
    facts.push('Real unauthenticated page requires login')
    await screenshot('unauthenticated')
    await cdp('Fetch.enable', {
      patterns: [{ urlPattern: '*/api/auth/me*' }, { urlPattern: '*/api/farm*' }],
    })
    await cdp('Page.reload', { ignoreCache: true })
    await wait("document.querySelectorAll('.farm-card').length === 2")
    assert.equal(await evaluate("Boolean(document.querySelector('#contact'))"), false)
    await noOverflow('desktop list')
    await screenshot('desktop-farms')
    await click('a[href="/farm/vuon-7-hung/cham-soc"]')
    await wait(
      "document.querySelector('.farm-tabs a[aria-current=page]')?.textContent.trim()==='Chăm sóc'"
    )
    assert.deepEqual(
      await evaluate(
        "Array.from(document.querySelectorAll('.farm-tabs a')).map(a=>({text:a.textContent.trim(),size:getComputedStyle(a).fontSize,width:a.getBoundingClientRect().width}))"
      ),
      [
        { text: 'Chăm sóc', size: '16px', width: 140 },
        { text: 'Vật tư NN', size: '16px', width: 140 },
      ]
    )
    await click('a[href="/farm/vuon-7-hung/vat-tu"]')
    await wait("document.querySelectorAll('.farm-table tbody tr').length === 3")
    assert.ok(
      await evaluate("document.querySelector('.farm-summary').textContent.includes('7.110.000đ')")
    )
    assert.ok(
      await evaluate("document.querySelector('.farm-summary').textContent.includes('2.950.000đ')")
    )
    await screenshot('desktop-materials')
    await setField('Thanh toán', 'PAID', 'select', 'document')
    await wait("document.querySelectorAll('.farm-table tbody tr').length === 2")
    assert.ok(
      await evaluate("document.querySelector('.farm-summary').textContent.includes('4.160.000đ')")
    )
    await clickText('Xóa bộ lọc')
    await wait("document.querySelectorAll('.farm-table tbody tr').length === 3")
    await clickText('Thêm vật tư')
    await wait("document.querySelector('dialog[open]')")
    await checkFormScroll('scroll-materials-desktop', 1440, 720, false)
    await checkFormScroll('scroll-materials-tablet', 768, 720, false)
    await checkFormScroll('scroll-materials-mobile', 390, 640, true)
    await cdp('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await setField('Nội dung mua vật tư *', 'Mua vật tư kiểm thử', 'textarea')
    await setField('Tổng số tiền (VNĐ) *', '120000')
    await setField('Trạng thái thanh toán *', 'PARTIAL', 'select')
    await setField('Số tiền đã thanh toán (VNĐ) *', '20000')
    await clickText('Lưu', "document.querySelector('dialog[open]')")
    await wait(
      "!document.querySelector('dialog[open]') && document.querySelectorAll('.farm-table tbody tr').length === 4"
    )
    assert.ok(
      await evaluate("document.querySelector('.farm-summary').textContent.includes('100.000đ')")
    )
    await wait("document.querySelector('.farm-toast')")
    const toastLayout = await evaluate(`(() => {
      const toast = document.querySelector('.farm-toast')
      const message = toast.querySelector('.farm-toast-message')
      const style = getComputedStyle(toast)
      const rect = toast.getBoundingClientRect()
      return { height: Math.round(rect.height), right: style.right, bottom: style.bottom,
        singleLine: getComputedStyle(message).whiteSpace, animation: style.animationName }
    })()`)
    assert.deepEqual(toastLayout, {
      height: 40,
      right: '16px',
      bottom: '16px',
      singleLine: 'nowrap',
      animation: 'farm-toast-in',
    })
    await evaluate(
      "Promise.all(document.querySelector('.farm-toast').getAnimations().map(animation => animation.finished))"
    )
    await screenshot('desktop-toast')
    await click('.farm-toast button')
    await wait("document.querySelector('.farm-toast.leaving')")
    assert.equal(
      await evaluate("getComputedStyle(document.querySelector('.farm-toast')).animationName"),
      'farm-toast-out'
    )
    await wait("!document.querySelector('.farm-toast')")
    await cdp('Page.reload', { ignoreCache: true })
    await wait("document.querySelectorAll('.farm-table tbody tr').length === 4")
    facts.push(
      'Materials: summary, PAID filter, PARTIAL create and reload persistence with API fixtures'
    )
    await click('a[href="/farm/vuon-7-hung/cham-soc"]')
    await wait(
      "document.querySelectorAll('.farm-table tbody tr').length === 4 && document.body.textContent.includes('Lịch & nhật ký')"
    )
    await evaluate(
      "(() => { const select=Array.from(document.querySelectorAll('.farm-table select')).find(select=>select.value==='PLANNED'); select.value='COMPLETED'; select.dispatchEvent(new Event('change',{bubbles:true})); })()"
    )
    await wait(
      "document.querySelectorAll('.farm-table select option:checked[value=COMPLETED]').length === 2"
    )
    await wait("document.querySelector('.farm-toast')")
    await wait("document.querySelector('.farm-toast.leaving')")
    await wait("!document.querySelector('.farm-toast')")
    facts.push(
      'Toast: compact single line, bottom-right, slide-in, slide-out on close and automatic dismissal'
    )
    await evaluate(
      "(() => { const select=Array.from(document.querySelectorAll('.farm-table select')).find(select=>select.value==='COMPLETED'); select.value='PLANNED'; select.dispatchEvent(new Event('change',{bubbles:true})); })()"
    )
    await wait("document.querySelector('.confirm-dialog[open]')")
    await clickText('Mở lại', "document.querySelector('.confirm-dialog')")
    await wait("!document.querySelector('.confirm-dialog[open]')")
    await screenshot('desktop-care')
    facts.push('Care: direct completion and reopen confirmation')
    await cdp('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    })
    await noOverflow('mobile care')
    await screenshot('mobile-care')
    assert.equal(
      await evaluate("getComputedStyle(document.querySelector('.farm-table-wrap')).display"),
      'none'
    )
    await clickText('Thêm chăm sóc')
    await wait("document.querySelector('dialog[open]')")
    await setField('Nội dung chăm sóc *', 'Chăm sóc với ảnh kiểm thử', 'textarea')
    await setField('Chi phí chăm sóc (VNĐ)', '1500000')
    await evaluate(
      `(() => { const send=XMLHttpRequest.prototype.send; window.__farmUploadFacts=[]; XMLHttpRequest.prototype.send=function(body){ if(body instanceof FormData && body.get('file')){ const xhr=this,file=body.get('file'); createImageBitmap(file).then(bitmap=>{ window.__farmUploadFacts.push({width:bitmap.width,height:bitmap.height,type:file.type,bytes:file.size});bitmap.close();send.call(xhr,body) }); } else send.call(this,body); }; })()`
    )
    await evaluate(
      `(() => {const select=document.querySelector('select[aria-label="Cạnh dài tối đa trước khi upload"]'); select.value='1280';select.dispatchEvent(new Event('change',{bubbles:true}));})()`
    )
    failNextUpload = true
    await evaluate(
      `(async()=>{ const canvas=document.createElement('canvas');canvas.width=2400;canvas.height=1200;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,2400,1200);ctx.fillStyle='#166534';ctx.font='80px sans-serif';ctx.fillText('HOA DON VAT TU - KIEM THU',100,300);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));const file=new File([blob],'receipt.png',{type:'image/png'});const transfer=new DataTransfer();transfer.items.add(file);const input=document.querySelector('dialog input[type=file][multiple]');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`
    )
    await wait(
      "Array.from(document.querySelectorAll('.farm-upload-tile button')).some(button=>button.textContent.trim()==='Thử lại')"
    )
    await clickText('Thử lại', "document.querySelector('.farm-upload-tile')")
    await wait(
      "window.__farmUploadFacts?.length===2 && document.querySelector('.farm-upload-tile small')?.textContent.includes('1280')"
    )
    const resize = await evaluate('window.__farmUploadFacts[0]')
    assert.equal(resize.width, 1280)
    assert.equal(resize.height, 640)
    assert.equal(resize.type, 'image/webp')
    facts.push({ resizeBeforeUpload: resize })
    await checkFormScroll('scroll-care-one-image-desktop', 1440, 720, false)
    await checkFormScroll('scroll-care-one-image-mobile', 390, 640, true)
    await evaluate(
      `(async()=>{const canvas=document.createElement('canvas');canvas.width=24;canvas.height=24;const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));const transfer=new DataTransfer();for(let i=0;i<9;i++)transfer.items.add(new File([blob],'sample-'+i+'.png',{type:'image/png'}));const input=document.querySelector('dialog input[type=file][multiple]');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`
    )
    await wait(
      "document.querySelectorAll('.farm-upload-tile').length===10 && !document.querySelector('dialog button[type=submit]').disabled"
    )
    await checkFormScroll('scroll-care-ten-images-desktop', 1440, 720, false)
    await checkFormScroll('scroll-care-ten-images-tablet', 768, 720, false)
    await checkFormScroll('scroll-care-ten-images-mobile', 390, 640, true)
    await cdp('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    })
    await noOverflow('mobile form')
    await screenshot('mobile-resize-form')
    const formRect = await evaluate(
      "(()=>{const r=document.querySelector('dialog[open]').getBoundingClientRect();return {width:r.width,height:r.height}})()"
    )
    assert.equal(formRect.width, 390)
    await clickText('Lưu', "document.querySelector('dialog[open]')")
    await wait(
      "!document.querySelector('dialog[open]') && document.querySelectorAll('.farm-record-card').length===5"
    )
    assert.ok(
      await evaluate("document.querySelector('.farm-summary').textContent.includes('1.500.000đ')")
    )
    assert.ok(
      await evaluate(
        "Array.from(document.querySelectorAll('.farm-record-card')).find(card=>card.textContent.includes('Chăm sóc với ảnh kiểm thử')).textContent.includes('1.500.000đ')"
      )
    )
    await evaluate(
      'Array.from(document.querySelectorAll(\'.farm-mobile-records button[aria-label="Xem ảnh 1"]\')).find(button=>button.getBoundingClientRect().width>0).click()'
    )
    await wait("document.querySelector('.farm-gallery[open]')")
    await clickText('Phóng to', "document.querySelector('.farm-gallery')")
    assert.ok(
      await evaluate("document.querySelector('.farm-gallery-stage').classList.contains('zoomed')")
    )
    await cdp('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: 'Escape',
      code: 'Escape',
      windowsVirtualKeyCode: 27,
    })
    await wait("!document.querySelector('.farm-gallery[open]')")
    facts.push(
      'Mobile: cards, fullscreen form, failed upload retry, WebP resize and gallery zoom/Escape'
    )
    await clickText('Thêm chăm sóc')
    await setField('Nội dung chăm sóc *', 'Chưa lưu', 'textarea')
    await clickText('Hủy', "document.querySelector('dialog[open]')")
    await wait("document.querySelector('.confirm-dialog[open]')")
    await clickText('Bỏ thay đổi', "document.querySelector('.confirm-dialog')")
    await wait("!document.querySelector('dialog[open]')")
    await evaluate(
      "Array.from(document.querySelectorAll('.farm-mobile-records .farm-row-actions button.delete')).find(button=>button.getBoundingClientRect().width>0).click()"
    )
    await wait("document.querySelector('.confirm-dialog[open]')")
    await clickText('Xóa bản ghi', "document.querySelector('.confirm-dialog')")
    await wait(
      "!document.querySelector('.confirm-dialog[open]') && document.querySelectorAll('.farm-record-card').length===4"
    )
    facts.push('Unsaved form discard and delete confirmations')
    failNextMaterialLoad = true
    await cdp('Page.navigate', { url: base + '/farm/vuon-xuan-hiep/vat-tu' })
    await wait("document.body.textContent.includes('Lỗi tải dữ liệu kiểm thử.')")
    await clickText('Thử lại')
    await wait("document.body.textContent.includes('Chưa có vật tư')")
    await noOverflow('empty second garden')
    await screenshot('mobile-empty-garden')
    await cdp('Emulation.setDeviceMetricsOverride', {
      width: 768,
      height: 1024,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await noOverflow('tablet')
    await cdp('Page.navigate', { url: base + '/farm/vuon-7-hung/vat-tu' })
    await wait("document.querySelectorAll('.farm-record-card').length===4")
    await noOverflow('tablet materials')
    await screenshot('tablet-materials')
    facts.push('Garden isolation, empty state and tablet layout')
    await cdp('Page.navigate', { url: base + '/farm' })
    await wait("document.querySelectorAll('.farm-card').length===2")
    await clickText('Thêm vườn')
    await wait("document.querySelector('dialog[open]')")
    await checkFormScroll('scroll-garden-mobile', 390, 640, true)
    await setField('Tên vườn *', 'Vườn kiểm thử')
    assert.equal(
      await evaluate(
        "Array.from(document.querySelectorAll('dialog .farm-field')).find(label=>label.querySelector('span').textContent==='Đường dẫn (slug) *').querySelector('input').value"
      ),
      'vuon-kiem-thu'
    )
    await clickText('Lưu vườn', "document.querySelector('dialog[open]')")
    await wait(
      "!document.querySelector('dialog[open]') && document.querySelectorAll('.farm-card').length===3"
    )
    await click('a[href="/farm/vuon-kiem-thu/cham-soc"]')
    await wait("document.querySelector('h1')?.textContent==='Vườn kiểm thử'")
    await click('button[aria-label="Chỉnh sửa thông tin vườn"]')
    await setField('Tên vườn *', 'Vườn thử đổi tên')
    await setField('Đường dẫn (slug) *', 'vuon-thu-doi-ten')
    await clickText('Lưu vườn', "document.querySelector('dialog[open]')")
    await wait(
      "location.pathname==='/farm/vuon-thu-doi-ten/cham-soc' && document.querySelector('h1')?.textContent==='Vườn thử đổi tên'"
    )
    await click('button[aria-label="Chỉnh sửa thông tin vườn"]')
    await evaluate("document.querySelector('dialog input[type=checkbox]').click()")
    await clickText('Lưu vườn', "document.querySelector('dialog[open]')")
    await wait(
      "!document.querySelector('dialog[open]') && document.body.textContent.includes('Vườn đã lưu trữ')"
    )
    await click('a[aria-label="Quay lại danh sách vườn"]')
    await wait("document.querySelectorAll('.farm-card').length===2")
    await evaluate("document.querySelector('.page-body input[type=checkbox]').click()")
    await wait("document.querySelectorAll('.farm-card').length===3")
    facts.push(
      'Farms: create, automatic slug, rename/reroute, archive and show archived; failed-load retry'
    )
    await clickText('Đổi mã xem')
    await wait("document.querySelector('dialog[open]')")
    await setField('Mã mới (4 số)', '2468')
    await setField('Nhập lại mã mới', '2468')
    await clickText('Lưu mã mới', "document.querySelector('dialog[open]')")
    await wait("!document.querySelector('dialog[open]')")
    assert.equal(fixtureCode, '2468')
    fixtureAccount = false
    fixtureAccess = null
    holdAuth = true
    holdAccess = true
    await cdp('Page.navigate', { url: base + '/farm' })
    await waitNode(() => releaseAuth)
    assert.ok(
      await evaluate(
        "Boolean(document.querySelector('.farm-loading')) && !document.querySelector('.farm-access')"
      )
    )
    holdAuth = false
    releaseAuth()
    await waitNode(() => releaseAccess)
    assert.ok(
      await evaluate(
        "Boolean(document.querySelector('.farm-loading')) && !document.querySelector('.farm-access')"
      )
    )
    holdAccess = false
    releaseAccess()
    await wait("document.querySelector('.farm-code-form')")
    await noOverflow('mobile access gate')
    await screenshot('mobile-access-gate')
    await setField('Mã vào xem (4 số)', '9999', 'input', 'document')
    await clickText('Vào xem số liệu')
    await wait(
      "document.querySelector('.farm-access [role=alert]')?.textContent.includes('không đúng')"
    )
    await setField('Mã vào xem (4 số)', '2468', 'input', 'document')
    await clickText('Vào xem số liệu')
    await wait("document.querySelectorAll('.farm-card').length===2")
    assert.ok(
      await evaluate(
        "!document.querySelector('.farm-card-edit') && !Array.from(document.querySelectorAll('button')).some(b=>b.textContent.includes('Thêm vườn') || b.textContent.includes('Đổi mã xem'))"
      )
    )
    await click('a[href="/farm/vuon-7-hung/cham-soc"]')
    await wait("document.querySelector('h1')?.textContent==='Vườn 7 Hùng'")
    assert.ok(
      await evaluate(
        "!document.querySelector('button[aria-label=\"Chỉnh sửa thông tin vườn\"]') && !document.querySelector('select[aria-label^=\"Tình trạng:\"]') && !document.querySelector('.farm-row-actions') && !document.querySelector('.farm-mobile-add')"
      )
    )
    await noOverflow('mobile read-only care')
    await screenshot('mobile-viewer-care')
    await click('a[href="/farm/vuon-7-hung/vat-tu"]')
    await wait("document.body.textContent.includes('Vật tư nông nghiệp')")
    assert.ok(
      await evaluate(
        "!document.querySelector('.farm-row-actions') && !document.querySelector('.farm-mobile-add')"
      )
    )
    await setField('Thanh toán', 'PAID', 'select', 'document')
    await wait("document.querySelector('.farm-summary')?.textContent.includes('4.160.000đ')")
    await cdp('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await cdp('Page.reload', { ignoreCache: true })
    await wait("document.querySelector('.farm-table tbody tr')")
    assert.ok(
      await evaluate(
        "document.querySelector('.farm-account').textContent.includes('Chỉ xem') && !document.querySelector('.farm-row-actions') && !document.querySelector('.action-col')"
      )
    )
    await screenshot('desktop-viewer-materials')
    fixtureAccess = null
    // Simulate a session rejected by the API: the provider must return to the gate.
    await evaluate("window.dispatchEvent(new Event('farm-access-expired'))")
    await wait("document.querySelector('.farm-code-form')")
    await setField('Mã vào xem (4 số)', '2468', 'input', 'document')
    await clickText('Vào xem số liệu')
    await wait("document.querySelector('.farm-account')?.textContent.includes('Chỉ xem')")
    await click('button[aria-label="Thoát chế độ xem"]')
    await wait("document.querySelector('.farm-code-form')")
    assert.deepEqual(viewerMutations, [])
    facts.push(
      'Access: loading while auth/access pending; editable account changes code; wrong code rejected; viewer can filter/reload but sees no mutations; expiry and exit return to gate'
    )
    assert.deepEqual(exceptions, [])
    assert.deepEqual(interceptedErrors, [])
    fs.writeFileSync(
      path.join(output, 'results.json'),
      JSON.stringify(
        { target: base, api: 'intercepted fixtures, no live writes', facts, exceptions },
        null,
        2
      )
    )
    console.log(JSON.stringify({ passed: true, facts, screenshots: output }, null, 2))
  } finally {
    await cdp('Fetch.disable').catch(() => {})
    socket.close()
  }
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
