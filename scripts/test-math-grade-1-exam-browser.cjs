// Real Next.js integration. Start Next on 3010 and an isolated headless Chrome on 9351.
// EXAM_BROWSER_URL / EXAM_CDP_URL can override these local test addresses.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const WebSocket = require('ws')
const base = process.env.EXAM_BROWSER_URL || 'http://127.0.0.1:3010'
const cdpBase = process.env.EXAM_CDP_URL || 'http://127.0.0.1:9351'
const examPath = '/exam/lop-1/toan/exam-1'
const prefix = 'shopbebang:exam:math-grade-1:exam-1:v1:'
const output = path.resolve(__dirname, '../node_modules/.cache/math-grade-1-exam-browser')
fs.mkdirSync(output, { recursive: true })

;(async () => {
  const targets = await (await fetch(cdpBase + '/json')).json()
  const target = targets.find(t => t.type === 'page')
  assert.ok(target, 'Start an isolated headless Chrome before this test')
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise(resolve => socket.once('open', resolve))
  let id = 0
  const pending = new Map(), exceptions = [], hydrationErrors = []
  socket.on('message', bytes => {
    const message = JSON.parse(String(bytes))
    if (message.id) {
      const task = pending.get(message.id)
      if (!task) return
      pending.delete(message.id)
      message.error ? task.reject(message.error) : task.resolve(message.result)
    } else if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.exception?.description)
    else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      const text = message.params.args.map(a => a.value || a.description || '').join(' ')
      if (/hydration|did not match|server html/i.test(text)) hydrationErrors.push(text)
    }
  })
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id; pending.set(requestId, { resolve, reject })
    socket.send(JSON.stringify({ id: requestId, method, params }))
  })
  const evaluate = async expression => {
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || JSON.stringify(result.exceptionDetails))
    return result.result.value
  }
  const wait = async expression => {
    const deadline = Date.now() + 60000
    while (Date.now() < deadline) {
      try { if (await evaluate(`Boolean(${expression})`)) return } catch (error) {
        if (!/context|navigat/i.test(String(error))) throw error
      }
      await new Promise(resolve => setTimeout(resolve, 120))
    }
    throw new Error('Timed out: ' + expression + '\n' + exceptions.join('\n'))
  }
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const clickText = text => evaluate(`Array.from(document.querySelectorAll('button')).find(b => b.textContent === ${JSON.stringify(text)}).click()`)
  const sessionExpression = `JSON.parse(localStorage.getItem(${JSON.stringify(prefix)} + location.pathname.split('/').filter(Boolean).at(-1)))`
  const session = () => evaluate(sessionExpression)
  const navigate = async url => { await cdp('Page.navigate', { url: base + url }); await wait('document.querySelector("h1")') }
  const screenshot = async name => fs.writeFileSync(path.join(output, name + '.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'))
  const input = async (label, value) => evaluate(`(() => {
    const element = document.querySelector('input[aria-label=${JSON.stringify(label)}]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(element, ${JSON.stringify(value)});
    element.dispatchEvent(new Event('input', {bubbles:true}));
  })()`)
  const goQuestion = async index => {
    await click(`nav[aria-label="Điều hướng 30 câu hỏi"] button:nth-child(${index + 1})`)
    await wait(`${sessionExpression}.currentIndex === ${index}`)
  }
  async function answerQuestion(q, wrong = false) {
    const answer = q.correctAnswer
    switch (q.answerType) {
      case 'choice': case 'comparison': case 'shape': {
        const option = wrong ? q.options.find(o => o !== answer) : answer
        const index = q.options.indexOf(option)
        await click(`[role="group"][aria-label="Chọn đáp án"] button:nth-child(${index + 1})`)
        break
      }
      case 'number': case 'count':
        await input(q.answerType === 'number' ? 'Số cần điền' : 'Số hình bé đếm được', String(wrong ? (answer + 1) % 11 : answer))
        break
      case 'sort': {
        const sequence = wrong ? [...answer].reverse() : answer
        for (const n of sequence) await evaluate(`Array.from(document.querySelectorAll('button')).find(b => b.textContent === ${JSON.stringify(String(n))} && b.getAttribute('aria-pressed') !== null).click()`)
        break
      }
      case 'equation':
        // Addition deliberately enters the two groups in reversed order.
        await input('Số thứ nhất', String(answer.operator === '+' ? answer.b : answer.a))
        await evaluate(`(() => { const e = document.querySelector('select[aria-label="Dấu phép tính"]'); e.value=${JSON.stringify(answer.operator)};e.dispatchEvent(new Event('change',{bubbles:true})); })()`)
        await input('Số thứ hai', String(answer.operator === '+' ? answer.a : answer.b))
        await input('Kết quả', String(wrong ? (answer.result + 1) % 11 : answer.result))
        break
    }
    await wait(`${sessionExpression}.answers[${JSON.stringify(q.id)}] !== undefined`)
  }
  try {
    await cdp('Page.enable'); await cdp('Runtime.enable')
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 950, deviceScaleFactor: 1, mobile: false })
    await navigate(examPath)
    await wait(`Array.from(document.querySelectorAll('button')).some(b => b.textContent === 'Làm bài →' && !b.disabled)`)
    // Only this feature's keys in the isolated browser profile are removed.
    await evaluate(`Object.keys(localStorage).filter(k => k.startsWith(${JSON.stringify(prefix)})).forEach(k => localStorage.removeItem(k))`)
    await cdp('Page.reload'); await wait(`Array.from(document.querySelectorAll('button')).some(b => b.textContent === 'Làm bài →' && !b.disabled)`)
    await screenshot('history-desktop')
    await clickText('Làm bài →')
    await wait(`document.querySelector('nav[aria-label="Điều hướng 30 câu hỏi"] button')`)
    const original = await session(), id = original.id
    assert.equal(original.questions.length, 30); assert.equal(original.mode, 'PRACTICE')
    const wrongIds = []
    for (let i = 0; i < 28; i++) {
      await goQuestion(i)
      const wrong = i % 7 === 0
      if (wrong) wrongIds.push(original.questions[i].id)
      await answerQuestion(original.questions[i], wrong)
      if (i === 0) {
        await clickText('Kiểm tra câu này')
        await wait(`document.body.textContent.includes('Bé thử lại nhé!')`)
      }
    }
    const saved = await session()
    await cdp('Page.reload')
    await wait(`document.querySelector('nav[aria-label="Điều hướng 30 câu hỏi"] button')`)
    const restored = await session()
    assert.deepEqual(restored.questions, original.questions)
    assert.deepEqual(restored.answers, saved.answers)
    assert.equal(restored.currentIndex, saved.currentIndex)
    assert.equal(restored.expiresAt, saved.expiresAt)
    await screenshot('session-desktop')
    await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    const visitedTypes = new Set()
    for (let i = 0; i < 30; i++) {
      if (visitedTypes.has(original.questions[i].type)) continue
      visitedTypes.add(original.questions[i].type)
      await goQuestion(i)
      assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, original.questions[i].type + ' mobile overflow')
      if (original.questions[i].answerType === 'equation') await screenshot('image-expression-mobile')
    }
    assert.equal(visitedTypes.size, 13)
    await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 780, deviceScaleFactor: 1, mobile: true })
    const equationIndex = original.questions.findIndex(q => q.answerType === 'equation')
    await goQuestion(equationIndex)
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, '320px overflow')
    await screenshot('session-320px')
    await clickText('Nộp bài')
    await wait('document.querySelector("dialog[open]")')
    assert.ok(await evaluate(`document.querySelector('dialog').textContent.includes('2 câu')`))
    await clickText('Làm tiếp')
    assert.equal(await evaluate('document.querySelector("dialog") === null'), true)
    await clickText('Nộp bài'); await wait('document.querySelector("dialog[open]")')
    await clickText('Nộp bài và xem điểm')
    await wait(`document.body.textContent.includes('Xem lại bài làm')`)
    const submitted = await session()
    assert.equal(submitted.status, 'SUBMITTED')
    assert.equal(submitted.result.score, 240)
    assert.equal(submitted.result.correct, 24)
    assert.equal(submitted.result.wrong, 4)
    assert.equal(submitted.result.unanswered, 2)
    assert.equal(await evaluate('document.querySelectorAll("article").length'), 30)
    await clickText('Câu sai (4)')
    assert.equal(await evaluate('document.querySelectorAll("article").length'), 4)
    assert.equal(await evaluate('document.querySelectorAll("article button:not(:disabled),article input:not(:disabled)").length'), 0)
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true)
    await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await evaluate(`document.querySelector('article').scrollIntoView()`)
    await screenshot('wrong-review-mobile')
    await cdp('Page.reload'); await wait(`document.body.textContent.includes('Xem lại bài làm')`)
    assert.equal((await session()).result.score, 240)
    await navigate(examPath)
    await wait(`document.body.textContent.includes('240/300')`)
    await screenshot('history-mobile')
    await click(`a[href="${examPath}/${id}"]`)
    await wait(`document.body.textContent.includes('Xem lại bài làm')`)
    assert.equal((await session()).id, id)
    await navigate(examPath)
    await wait(`Array.from(document.querySelectorAll('button')).some(b => b.textContent === 'Làm bài →' && !b.disabled)`)
    await click('input[value="TEST"]')
    await wait(`document.querySelector('input[value="TEST"]').checked`)
    await clickText('Làm bài →')
    await wait(`document.querySelector('nav[aria-label="Điều hướng 30 câu hỏi"] button')`)
    const timed = await session()
    assert.equal(timed.mode, 'TEST')
    assert.notEqual(timed.seed, original.seed)
    assert.equal(await evaluate(`Array.from(document.querySelectorAll('button')).some(b => b.textContent === 'Kiểm tra câu này')`), false)
    await cdp('Page.reload'); await wait(`document.querySelector('[role="timer"]')`)
    assert.equal((await session()).expiresAt, timed.expiresAt)
    // Move this isolated fixture's start to the past, keeping the exact 30-minute duration.
    await evaluate(`(() => { const a=${sessionExpression};a.startedAt=Date.now()-1800000+1100;a.expiresAt=a.startedAt+1800000;a.revision++;localStorage.setItem(${JSON.stringify(prefix)}+a.id,JSON.stringify(a)); })()`)
    await cdp('Page.reload'); await wait(`document.body.textContent.includes('BÀI ĐÃ TỰ NỘP')`)
    assert.equal((await session()).status, 'EXPIRED')
    assert.equal((await session()).result.score, 0)
    assert.equal((await session()).result.durationSeconds, 1800)
    await navigate(examPath)
    await wait(`document.querySelectorAll('ol li').length === 2`)
    // Persistence failure must not navigate to a session that cannot be recovered.
    await evaluate(`window.originalStorageSet=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new DOMException('test','QuotaExceededError')}`)
    await clickText('Làm bài →')
    await wait(`document.querySelector('[role="alert"]')`)
    assert.equal(await evaluate('location.pathname'), examPath)
    await evaluate('Storage.prototype.setItem=window.originalStorageSet')
    await navigate(examPath + '/missing-session')
    await wait(`document.body.textContent.includes('Không tìm thấy phiên')`)
    await navigate(examPath)
    await wait(`document.querySelectorAll('ol li').length === 2`)
    assert.deepEqual(hydrationErrors, [])
    assert.deepEqual(exceptions, [])
    console.log('PASS browser: 13 renderers, real answer interactions, 240/300 mixed grading, reload recovery, immutable review, wrong-only filter, history links, unique sessions, test timer reload/auto-submit, quota failure, missing session, 1280/390/320px no overflow, no hydration errors. Screenshots: ' + output)
  } finally { socket.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
