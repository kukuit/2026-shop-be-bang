// Start Next on 3010 and an isolated headless Chrome with CDP on 9351.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const WebSocket = require('ws')
const base = process.env.EXAM_BROWSER_URL || 'http://127.0.0.1:3010'
const cdpBase = process.env.EXAM_CDP_URL || 'http://127.0.0.1:9351'
const examPath = '/exam/lop-1/anh-van/exam-1-8'
const prefix = 'shopbebang:exam:grade-1-english-unit-1-8:v1:'
const output = path.resolve(__dirname, '../node_modules/.cache/english-grade-1-exam-browser')
fs.mkdirSync(output, { recursive: true })

;(async () => {
  const targets = await (await fetch(cdpBase + '/json')).json()
  const target = targets.find(t => t.type === 'page')
  assert.ok(target, 'Start an isolated headless Chrome first')
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise(resolve => socket.once('open', resolve))
  let id = 0
  const pending = new Map(), exceptions = [], hydration = []
  socket.on('message', bytes => {
    const m = JSON.parse(String(bytes))
    if (m.id) {
      const task = pending.get(m.id)
      if (!task) return
      pending.delete(m.id)
      m.error ? task.reject(m.error) : task.resolve(m.result)
    } else if (m.method === 'Runtime.exceptionThrown') exceptions.push(m.params.exceptionDetails.exception?.description)
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      const text = m.params.args.map(a => a.value || a.description || '').join(' ')
      if (/hydration|did not match|server html/i.test(text)) hydration.push(text)
    }
  })
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id; pending.set(requestId, { resolve, reject })
    socket.send(JSON.stringify({ id: requestId, method, params }))
  })
  const evaluate = async expression => {
    const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || JSON.stringify(r.exceptionDetails))
    return r.result.value
  }
  const wait = async expression => {
    const deadline = Date.now() + 60000
    while (Date.now() < deadline) {
      try { if (await evaluate(`Boolean(${expression})`)) return } catch (e) { if (!/context|navigat/i.test(String(e))) throw e }
      await new Promise(resolve => setTimeout(resolve, 80))
    }
    throw new Error('Timed out: ' + expression + '\n' + exceptions.join('\n'))
  }
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const clickText = text => evaluate(`Array.from(document.querySelectorAll('button')).find(b => b.textContent === ${JSON.stringify(text)}).click()`)
  const keyExpression = `Object.keys(localStorage).find(k=>k.startsWith(${JSON.stringify(prefix)})&&k.endsWith(':'+location.pathname.split('/').at(-1)))`
  const sessionExpression = `JSON.parse(localStorage.getItem(${keyExpression}))`
  const session = () => evaluate(sessionExpression)
  const navigate = async url => { await cdp('Page.navigate', { url: base + url }); await wait('document.querySelector("h1")') }
  const ready = () => wait(`Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Bắt đầu làm bài →'&&!b.disabled)`)
  const go = async (index, q) => {
    await wait("document.querySelector('nav[aria-label=\"Điều hướng 30 câu hỏi\"] button')")
    await click(`nav[aria-label="Điều hướng 30 câu hỏi"] button:nth-child(${index + 1})`)
    await wait(`document.querySelector('[data-question-id="${q.id}"]')`)
  }
  const screenshot = async name => fs.writeFileSync(path.join(output, name + '.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'))
  async function answer(q, wrong) {
    const scope = `[data-question-id="${q.id}"]`
    if ('options' in q) {
      const id = wrong ? q.options.find(o => o.id !== q.correctOptionId).id : q.correctOptionId
      await click(`${scope} [data-option-id="${id}"]`)
    } else if ('missingIndex' in q) {
      await evaluate(`(() => {const e=document.querySelector('${scope} input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(wrong ? 'z' : q.correctLetter.toUpperCase())});e.dispatchEvent(new Event('input',{bubbles:true}));})()`)
    } else if (q.type === 'TRUE_FALSE') {
      await click(`${scope} [role="group"] button:nth-child(${(wrong ? !q.correctValue : q.correctValue) ? 1 : 2})`)
    } else if (q.type === 'MATCH_WORD_IMAGE') {
      const targetIds = q.words.map(w => q.correctPairs[w.id])
      if (wrong) [targetIds[0], targetIds[1]] = [targetIds[1], targetIds[0]]
      for (let i = 0; i < q.words.length; i++) {
        await click(`${scope} [data-word-id="${q.words[i].id}"]`)
        await click(`${scope} [data-target-id="${targetIds[i]}"]`)
      }
    } else {
      const tiles = [...q.tiles], sequence = []
      for (const letter of q.correctWord.toLowerCase()) sequence.push(tiles.splice(tiles.findIndex(t => t.letter === letter), 1)[0].id)
      if (wrong) [sequence[0], sequence[sequence.length - 1]] = [sequence[sequence.length - 1], sequence[0]]
      for (const id of sequence) await click(`${scope} [data-tile-id="${id}"]`)
    }
    await wait(`${sessionExpression}.answers[${JSON.stringify(q.id)}]!==undefined`)
  }
  try {
    await cdp('Page.enable'); await cdp('Runtime.enable')
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 950, deviceScaleFactor: 1, mobile: false })
    await navigate(examPath); await ready()
    await evaluate(`Object.keys(localStorage).filter(k=>k.startsWith(${JSON.stringify(prefix)})).forEach(k=>localStorage.removeItem(k))`)
    await cdp('Page.reload'); await ready(); await screenshot('landing-desktop')
    await clickText('Bắt đầu làm bài →'); await wait('document.querySelector("[data-question-id]")')
    const original = await session()
    assert.equal(original.questions.length, 30); assert.equal(original.expiresAt - original.startedAt, 1800000)
    assert.equal(await evaluate('document.querySelectorAll("[data-question-id]").length'), 1)
    assert.equal(await evaluate('document.querySelectorAll("nav [aria-current=step]").length'), 1)
    for (let i = 0; i < 29; i++) {
      await go(i, original.questions[i]); await answer(original.questions[i], i % 7 === 0)
      await wait(`document.querySelector('nav button:nth-child(${i + 1})').dataset.answered==='true'`)
      assert.equal(await evaluate(`document.querySelector('nav button:nth-child(${i + 1})').textContent`), String(i + 1))
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('nav button:nth-child(${i + 1})')).backgroundColor`), 'rgb(223, 246, 238)')
    }
    assert.equal(await evaluate('document.querySelectorAll("nav [data-answered=true]").length'), 29)
    const saved = await session()
    await cdp('Page.reload'); await wait('document.querySelector("[data-question-id]")')
    const restored = await session()
    assert.deepEqual(restored.questions, original.questions); assert.deepEqual(restored.answers, saved.answers)
    assert.equal(restored.currentPage, saved.currentPage); assert.equal(restored.expiresAt, original.expiresAt)
    assert.equal(await evaluate('document.querySelectorAll("nav [data-answered=true]").length'), 29)
    // Previous/next and the numbered navigator all show exactly one active question.
    await go(0, original.questions[0])
    await clickText('Câu tiếp →'); await wait(`document.querySelector('[data-question-id="${original.questions[1].id}"]')`)
    await clickText('← Câu trước'); await wait(`document.querySelector('[data-question-id="${original.questions[0].id}"]')`)
    await clickText('Đến câu chưa làm')
    await wait(`document.querySelector('[data-question-id="${original.questions[29].id}"]')`)
    await click('#english-navigator > button:last-of-type'); await wait('document.querySelector("dialog[open]")')
    await clickText('Tiếp tục làm bài')
    // Every renderer on each required viewport must fit, with its last card above the footer after scrolling.
    for (const width of [360, 390, 768, 1280, 1920]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width, height: 950, deviceScaleFactor: 1, mobile: width < 768 })
      assert.equal(await evaluate('getComputedStyle(document.querySelector("#english-navigator")).display!=="none"'), true, `${width}px navigator is hidden`)
      assert.ok(await evaluate('document.querySelector("#english-navigator").textContent.includes("Bấm số để chuyển câu.")'))
      for (let index = 0; index < 30; index++) {
        await go(index, original.questions[index])
        assert.equal(await evaluate('document.querySelectorAll("[data-question-id]").length'), 1)
        assert.equal(await evaluate('document.querySelectorAll("nav [aria-current=step]").length'), 1)
        assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, `${width}px question ${index + 1} overflow`)
      }
      await evaluate('window.scrollTo({top:document.documentElement.scrollHeight,behavior:"instant"})')
      const geometry = await evaluate(`({bottom:document.querySelector('[data-question-id]').getBoundingClientRect().bottom,footer:document.querySelector('footer').getBoundingClientRect().top})`)
      assert.ok(geometry.bottom <= geometry.footer, `${width}px footer covers content: ${JSON.stringify(geometry)}`)
      if (width === 360 || width === 1280) await screenshot('session-' + width)
    }
    // The answer is absent from visible/accessible copy of listen-image questions.
    const listening = original.questions.find(q => q.type === 'LISTEN_CHOOSE_IMAGE')
    await go(original.questions.indexOf(listening), listening)
    const copy = await evaluate(`(() => {const a=document.querySelector('[data-question-id="${listening.id}"]');return a.innerText+' '+Array.from(a.querySelectorAll('[aria-label]')).map(e=>e.getAttribute('aria-label')).join(' ');})()`)
    assert.ok(!new RegExp('\\b' + listening.audio.text + '\\b', 'i').test(copy), 'Listening answer leaked')
    // Real local audio loading/playback and cancellation when another speaker is clicked.
    await evaluate(`window.playedAudio=[];window.realPlay=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.playedAudio.push(this);return window.realPlay.call(this)}`)
    await click(`[data-question-id="${listening.id}"] button[aria-label="Nghe câu hỏi"]`)
    await wait(`window.playedAudio.length>0&&window.playedAudio.at(-1).readyState>=2`)
    await click(`[data-question-id="${listening.id}"] button[aria-label="Nghe câu hỏi"]`)
    assert.ok(await evaluate('window.playedAudio[0].paused'))
    await evaluate('HTMLMediaElement.prototype.play=window.realPlay')
    await go(0, original.questions[0])
    await clickText('Nộp bài'); await wait('document.querySelector("dialog[open]")')
    assert.ok(await evaluate('document.querySelector("dialog").textContent.includes("1 câu")'))
    await clickText('Tiếp tục làm bài'); assert.equal(await evaluate('!!document.querySelector("dialog")'), false)
    await clickText('Nộp bài'); await wait('document.querySelector("dialog[open]")'); await clickText('Nộp bài và xem điểm')
    await wait('document.querySelector("#exam-review")')
    const ended = await session()
    assert.equal(ended.status, 'submitted'); assert.equal(ended.result.score, 240)
    assert.equal(ended.result.correctCount, 24); assert.equal(ended.result.wrongCount, 5); assert.equal(ended.result.unansweredCount, 1)
    await clickText('Câu sai (5)')
    assert.equal(await evaluate('document.querySelectorAll("[data-question-id]").length'), 5)
    assert.equal(await evaluate('document.querySelectorAll("article input:not(:disabled),article [data-option-id]:not(:disabled),article [data-word-id]:not(:disabled)").length'), 0)
    await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'), true)
    await screenshot('result-mobile')
    await cdp('Page.reload'); await wait('document.querySelector("#exam-review")')
    assert.equal((await session()).result.score, 240)
    await clickText('Làm đề mới')
    await wait(`location.pathname!==${JSON.stringify(examPath + '/' + original.attemptId)}&&document.querySelector('[role="timer"]')`)
    const next = await session()
    assert.notEqual(next.attemptId, original.attemptId); assert.notEqual(next.seed, original.seed); assert.deepEqual(next.answers, {})
    const originalKey = prefix + encodeURIComponent(original.ownerId) + ':' + original.attemptId
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(originalKey)})).result.score`), 240)
    // Deadline expiry is independent of refresh; preserve the exact 30-minute duration in the fixture.
    await evaluate(`(() => {const a=${sessionExpression};a.startedAt=Date.now()-1800000+1100;a.expiresAt=a.startedAt+1800000;a.revision++;localStorage.setItem(${keyExpression},JSON.stringify(a));})()`)
    await cdp('Page.reload'); await wait('document.body.textContent.includes("BÀI ĐÃ TỰ NỘP")')
    assert.equal((await session()).status, 'expired'); assert.equal((await session()).result.durationSeconds, 1800)
    await navigate(examPath); await ready()
    assert.equal(await evaluate('document.querySelectorAll("ol li").length'), 2)
    await screenshot('history-mobile')
    await evaluate(`window.realSet=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new DOMException('fixture','QuotaExceededError')}`)
    await clickText('Bắt đầu làm bài →'); await wait('document.querySelector("[role=alert]")')
    assert.equal(await evaluate('location.pathname'), examPath)
    await evaluate('Storage.prototype.setItem=window.realSet')
    await navigate(examPath + '/missing-attempt'); await wait('document.body.textContent.includes("Không tìm thấy bài làm")')
    assert.deepEqual(hydration, []); assert.deepEqual(exceptions, [])
    console.log('PASS browser: 12 renderers, 1 question/page, green answered backgrounds without ticks, answered states survive reload, previous/next navigation, 240/300 mixed answers, immutable filtered review, reload snapshot/page/deadline, local audio/cancellation/no answer leak, restart retains history, automatic expiry, quota failure, missing attempt, 360/390/768/1280/1920px no overflow or footer overlap. Screenshots: ' + output)
  } catch (error) {
    console.error(await evaluate('({url:location.pathname,text:document.body.innerText.slice(0,1800)})'))
    await screenshot('failure')
    throw error
  } finally { socket.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
