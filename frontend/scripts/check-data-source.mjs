import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join, relative, resolve, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'vite'

const chromePath = process.env.CHROME_PATH ?? (process.platform === 'win32'
  ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'chromium')
if (process.platform === 'win32' && !existsSync(chromePath)) throw new Error('Set CHROME_PATH to the Chromium executable.')
const builds = process.argv.slice(2)
if (builds.length !== 0 && builds.length !== 2) throw new Error('Pass both build directories, in demo and HTTP order.')

const user = { userId: 'U1', loginName: 'regression', nickname: '服务端账号' }
const resume = { resumeId: 'CV01', title: '接口简历', text: '后端项目' }
const progress = (state, answeredRounds) => ({ state, answeredRounds, plannedRounds: 10,
  effectiveFollowUps: 0, qualified: state === 'ENDED' ? false : null, topicName: null })
const turn = (number, question, answer = null) => ({ id: 'T' + number, roundNumber: number,
  questionType: 'MAIN', parentTurnId: null, question, hint: '先讲相关经历。', answer })
const real = { sessionId: 'I07', kind: 'REAL', title: '接口真实面试', createdAt: '2026-12-31T12:00:00Z',
  status: 'DRAFT', media: null, resume, job: null, currentTaskId: null, formalRunId: null,
  activeReportRunId: null, transcriptState: 'DRAFT', simulation: null }
const transcript = {
  state: 'DRAFT', segments: [
    { id: 'S1', role: 'INTERVIEWER', usage: 'QA', startMs: 0, endMs: 700, originalText: '请介绍项目。', text: '请介绍项目。' },
    { id: 'S2', role: 'CANDIDATE', usage: 'QA', startMs: 700, endMs: 2000, originalText: '我实现了缓存。', text: '我实现了缓存。' },
  ],
  qas: [{ id: 'QA-1', parentQaId: null, segments: [
    { segmentId: 'S1', order: 1, part: 'QUESTION' }, { segmentId: 'S2', order: 2, part: 'ANSWER' },
  ] }],
}
const mock = { ...real, sessionId: 'M07', kind: 'MOCK', title: '服务端模拟', status: 'WAITING_ANSWER', transcriptState: null,
  simulation: { plan: { problemId: null }, progress: progress('WAITING_ANSWER', 0),
    turns: [turn(1, '服务端第一题')], currentTurn: turn(1, '服务端第一题'), endedAt: null } }
const rows = new Map([[real.sessionId, real]])
const createdKeys = []
let etag = '"draft-1"'
let mediaCount = 0
let parsedCount = 0
let csrfCount = 0
let authenticated = false
const serverErrors = []

const page = items => ({ items, total: items.length, page: 1, pageSize: 50 })
const json = (res, data, status = 200, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers })
  res.end(JSON.stringify(data))
}
const issue = (res, status, code, detail) => json(res, { code, detail }, status)

async function service(req, res, url) {
  const path = url.pathname.replace(/^\/api\/v1/, '')
  const isWrite = req.method !== 'GET'
  let body
  if (isWrite) {
    assert.equal(req.headers['x-csrf-token'], 'test-csrf-token')
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const bytes = Buffer.concat(chunks)
    if (req.headers['content-type']?.startsWith('multipart/form-data')) {
      body = await new Request('http://localhost', { method: req.method, headers: req.headers, body: bytes }).formData()
    } else if (bytes.length) body = JSON.parse(bytes.toString())
  }
  if (path === '/me') return authenticated ? json(res, user) : issue(res, 401, 'UNAUTHENTICATED', '请先登录。')
  if (path === '/auth/csrf') { csrfCount++; return json(res, { token: 'test-csrf-token' }) }
  if (path === '/auth/login') {
    assert.deepEqual(body, { loginName: 'regression', password: 'fixture-password' })
    authenticated = true
    return json(res, user)
  }
  assert.ok(authenticated, 'Workspace requests need an authenticated session.')
  if (path === '/resumes') return json(res, page([resume]))
  if (path === '/jobs') return json(res, page([]))
  if (path === '/interviews') return json(res, page([...rows.values()].map(row => ({ ...row, simulation: row.simulation?.progress ?? null }))))
  if (path === '/interviews/mock') {
    assert.match(req.headers['idempotency-key'], /^[0-9a-f-]{36}$/i)
    if (body.problemId) {
      assert.deepEqual(body, { problemId: 'P-CACHE-01' })
      const record = { ...mock, sessionId: 'M08', title: '服务端针对性练习', simulation: {
        ...mock.simulation, plan: { problemId: body.problemId }, progress: progress('WAITING_ANSWER', 0),
        turns: [turn(1, '服务端练习题')], currentTurn: turn(1, '服务端练习题'), endedAt: null,
      } }
      rows.set(record.sessionId, record)
      return json(res, { sessionId: record.sessionId, progress: record.simulation.progress }, 202)
    }
    assert.deepEqual(body, { resumeId: 'CV01' })
    createdKeys.push(req.headers['idempotency-key'])
    if (createdKeys.length === 1) return issue(res, 503, 'UNAVAILABLE', '暂时无法创建，请重试。')
    rows.set(mock.sessionId, mock)
    return json(res, { sessionId: mock.sessionId, progress: mock.simulation.progress }, 202)
  }
  if (path === '/interviews/real') {
    assert.ok(req.headers['idempotency-key'])
    assert.equal(body.get('resumeId'), 'CV01')
    assert.equal((await body.get('file').text()).slice(0, 4), 'RIFF')
    mediaCount++
    const record = { ...real, sessionId: 'I08', status: 'TRANSCRIBING', transcriptState: null, currentTaskId: 'TK1',
      media: { mediaId: 'MED1', fileName: 'real.wav', durationMs: 500, playbackAvailable: false } }
    rows.set(record.sessionId, record)
    return json(res, { sessionId: record.sessionId, taskId: 'TK1' }, 202)
  }
  if (path === '/tasks/TK1') return json(res, { taskId: 'TK1', status: 'SUCCEEDED', stage: 'DONE', progress: null, failure: null })
  if (path === '/interviews/M07/turns') {
    assert.equal(body.turnId, 'T1')
    mock.simulation.turns[0].answer = body.answer
    mock.simulation.currentTurn = null
    mock.simulation.progress = progress('GENERATION_FAILED', 1)
    return json(res, { sessionId: mock.sessionId, acceptedTurnId: 'T1', progress: mock.simulation.progress, finish: null })
  }
  if (path === '/interviews/M07/turns/retry') {
    assert.deepEqual(body, { afterTurnId: 'T1' })
    assert.equal(req.headers['idempotency-key'], undefined)
    mock.simulation.currentTurn = turn(2, '服务端重试后的第二题')
    mock.simulation.turns.push(mock.simulation.currentTurn)
    mock.simulation.progress = progress('WAITING_ANSWER', 1)
    return json(res, { sessionId: mock.sessionId, progress: mock.simulation.progress })
  }
  if (path === '/interviews/M07/finish') {
    mock.simulation.progress = progress('ENDED', 1)
    mock.simulation.endedAt = new Date().toISOString()
    mock.formalRunId = 'R1'
    return json(res, { sessionId: mock.sessionId, state: 'ENDED', answeredRounds: 1, effectiveFollowUps: 0,
      qualified: false, runId: 'R1', taskId: 'TK-REVIEW' }, 202)
  }
  if (path === '/reviews/R1') return json(res, { runId: 'R1', executionStatus: 'SUCCEEDED', taskId: 'TK-REVIEW',
    report: { answerCount: 1, narrative: [{ text: '服务端报告正文', evidenceIds: ['E1'] }],
      summary: [{ dimension: 'DEPTH', mean: 4, validCount: 1, missingReason: null }] } })
  if (path === '/reviews/R1/evidence/E1') return json(res, { id: 'E1', source: 'MOCK', question: '服务端第一题',
    answer: mock.simulation.turns[0].answer, quote: mock.simulation.turns[0].answer, roundNumber: 1, startMs: null, segmentId: null, mediaId: null })
  if (path === '/resume-parses') {
    parsedCount++
    assert.equal(body.get('file').name, 'case.pdf')
    assert.equal(req.headers['idempotency-key'], undefined)
    return json(res, { fileName: 'case.pdf', suggestedTitle: '从 PDF 提取', text: '服务端提取的简历正文。' })
  }
  if (/^\/interviews\/I0[78]\/transcript$/.test(path)) {
    if (req.method === 'PUT') {
      assert.equal(req.headers['if-match'], etag)
      assert.equal(body.qas[0].id, 'QA-1')
      assert.equal(body.segments[1].text, '已经校订的回答。')
      transcript.segments[1].text = body.segments[1].text
      etag = '"draft-2"'
    }
    return json(res, transcript, 200, { ETag: etag })
  }
  if (/^\/interviews\/I0[78]\/reviews$/.test(path)) {
    assert.equal(req.headers['if-match'], etag)
    assert.equal(body.draft.segments[1].text, '已经校订的回答。')
    transcript.state = 'LOCKED'
    return json(res, { runId: 'R2' }, 202)
  }
  if (path === '/profile') return json(res, { availableTopics: [{ topicId: 'CACHE', name: '缓存' }], topics: [],
    issues: [{ problemId: 'P-CACHE-01', label: '需要补充验证方法', topicName: '缓存', dimension: 'DEPTH',
      sessionCount: 2, change: null, examples: [] }] })
  if (path === '/training-plans') return json(res, { items: [{ problemId: 'P-CACHE-01', action: '说明测试条件', check: '能复现测试' }] })
  const row = rows.get(path.replace('/interviews/', ''))
  if (row) return json(res, row)
  issue(res, 404, 'NOT_FOUND', '替身接口路径未定义：' + path)
}

const tempRoot = await realpath(tmpdir())
const scratch = await mkdtemp(join(tempRoot, 'echo-data-source-'))
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }
const suffix = name => name.slice(name.lastIndexOf('.'))
let activeBuild
let apiRequests = 0
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname.startsWith('/api/v1/')) { apiRequests++; return await service(req, res, url) }
    const file = url.pathname.startsWith('/assets/') ? resolve(activeBuild, '.' + url.pathname) : join(activeBuild, 'index.html')
    assert.ok(file.startsWith(activeBuild + sep))
    res.writeHead(200, { 'Content-Type': mime[suffix(file)] ?? 'text/html; charset=utf-8' })
    res.end(await readFile(file))
  } catch (error) {
    serverErrors.push(error)
    if (!res.headersSent) issue(res, 500, 'TEST_FAILURE', error.message)
    else res.end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port

async function waitFor(label, fn, timeout = 18000) {
  const deadline = Date.now() + timeout
  let cause
  while (Date.now() < deadline) {
    try { const value = await fn(); if (value) return value } catch (error) { cause = error }
    await delay(100)
  }
  throw new Error('Wait failed: ' + label, { cause })
}

async function walk(source, check) {
  process.env.VITE_ECHO_DATA_SOURCE = source
  const existing = builds[source === 'demo' ? 0 : 1]
  activeBuild = existing ? resolve(existing) : join(scratch, source)
  if (!existing) await build({ build: { outDir: activeBuild, emptyOutDir: true }, logLevel: 'error' })
  const profile = join(scratch, 'profile-' + source)
  const unsandboxed = process.env.CHROME_NO_SANDBOX === '1' ? ['--no-sandbox'] : []
  const chrome = spawn(chromePath, ['--headless', '--disable-gpu', '--disable-background-networking', '--enable-logging=stderr',
    '--remote-debugging-port=0', '--no-first-run', '--user-data-dir=' + profile, ...unsandboxed, 'about:blank'],
    { windowsHide: true, stdio: ['ignore', 'ignore', 'inherit'] })
  let socket
  try {
    const [port] = (await waitFor('Chromium startup', () => readFile(join(profile, 'DevToolsActivePort'), 'utf8'), 30000)).split(/\r?\n/)
    const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(5000) })).json()
    socket = new WebSocket(targets.find(item => item.type === 'page').webSocketDebuggerUrl)
    await Promise.race([once(socket, 'open'), delay(8000, null, { ref: false }).then(() => { throw new Error('CDP connection timed out') })])
    const requests = new Map()
    let next = 0
    socket.addEventListener('message', ({ data }) => {
      const reply = JSON.parse(data)
      const pending = requests.get(reply.id)
      if (!pending) return
      requests.delete(reply.id)
      clearTimeout(pending.timer)
      if (reply.error) pending.reject(new Error(reply.error.message))
      else pending.resolve(reply.result)
    })
    const cdp = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++next
      const timer = setTimeout(() => { if (requests.delete(id)) reject(new Error(method + ' timed out')) }, 10000)
      requests.set(id, { resolve, reject, timer })
      socket.send(JSON.stringify({ id, method, params }))
    })
    const evaluate = async expression => {
      const result = await cdp('Runtime.evaluate', { expression, returnByValue: true })
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text)
      return result.result.value
    }
    const run = (fn, ...args) => evaluate('(' + fn.toString() + ')(...' + JSON.stringify(args) + ')')
    const text = value => waitFor(value, () => run(value => document.body.innerText.includes(value), value))
    const click = label => waitFor(label, () => run(label => {
      const button = [...document.querySelectorAll('button, a, summary')].find(el =>
        el.getClientRects().length && el.textContent.trim().replace(/\s+/g, ' ') === label)
      if (!button || button.disabled) return false
      button.click()
      return true
    }, label))
    const visit = async (path, title) => { await cdp('Page.navigate', { url: origin + path }); await text(title) }
    const fill = (selector, value, event = 'input') => run((selector, value, event) => {
      const field = document.querySelector(selector)
      field.value = value
      field.dispatchEvent(new Event(event, { bubbles: true }))
    }, selector, value, event)
    const file = (selector, name, type, data) => run((selector, name, type, data) => {
      const field = document.querySelector(selector)
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(data)], name, { type }))
      field.files = transfer.files
      field.dispatchEvent(new Event('change', { bubbles: true }))
    }, selector, name, type, data)
    await check({ text, click, visit, fill, file, run })
    console.log('PASS ' + source)
  } finally {
    socket?.close()
    chrome.kill()
  }
}

try {
  await walk('demo', async ({ visit, text, click, fill, run }) => {
    await visit('/', '演示数据')
    await text('我的面试')
    await click('开始模拟')
    assert.equal(await run(() => document.querySelector("#mock-interview-form input[type=number]") === null), true)
    await fill('#mock-resume', 'java-resume', 'change')
    await click('开始文字模拟')
    await text('已答 0 / 10 轮')
    await fill('#mock-answer', '演示模式回答')
    await click('提交回答')
    await text('已答 1 / 10 轮')
    assert.equal(apiRequests, 0)
  })
  await walk('http', async ({ visit, click, text, fill, file, run }) => {
    await visit('/', '登录回声')
    await fill('#demo-account', 'regression')
    await fill('#demo-password', 'fixture-password')
    await click('进入工作空间')
    await text('服务端账号')
    await text('接口真实面试')
    await click('开始模拟')
    await waitFor('简历选择项', () => run(() => !!document.querySelector('#mock-resume option[value="CV01"]')))
    assert.equal(await run(() => document.querySelector("#mock-interview-form input[type=number]") === null), true)
    await fill('#mock-resume', 'CV01', 'change')
    await click('开始文字模拟')
    await text('暂时无法创建，请重试。')
    await click('开始文字模拟')
    await text('服务端第一题')
    assert.equal(createdKeys.length, 2)
    assert.equal(createdKeys[0], createdKeys[1])
    await fill('#mock-answer', '服务端保存的回答')
    await click('提交回答')
    await text('出题超时')
    await visit('/interviews/M07/simulation', '出题超时')
    await click('重试出题')
    await text('服务端重试后的第二题')
    await click('结束模拟')
    await click('确认结束')
    await text('服务端报告正文')
    await click('查看原答')
    await text('服务端保存的回答')
    await visit('/profile', '个人资料')
    await click('新增简历')
    await file('input[aria-label="导入简历文件"]', 'case.pdf', 'application/pdf', [...Buffer.from('%PDF-1.4\n')])
    await waitFor('PDF was parsed', () => run(() => document.querySelector('#profile-summary')?.value === '服务端提取的简历正文。'))
    await visit('/', '接口真实面试')
    await click('上传面试')
    const wav = Buffer.alloc(44 + 16000)
    wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8)
    wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
    wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32)
    wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40)
    await file('input[aria-label="面试音视频文件"]', 'real.wav', 'audio/wav', [...wav])
    await text('real.wav')
    await waitFor('打开已有简历', () => run(() => {
      const button = [...document.querySelectorAll('button')].find(el => el.textContent.includes('选择已有简历'))
      button?.click()
      return Boolean(button)
    }))
    await click('接口简历')
    await click('开始转写')
    await text('转写完成')
    await click('查看逐字稿')
    await text('我实现了缓存。')
    await waitFor('打开校订', () => run(() => {
      const button = document.querySelector('button[aria-label="校订发言 2"]')
      button?.click()
      return Boolean(button)
    }))
    await fill('#edit-2', '已经校订的回答。')
    await click('保存校订')
    await text('已保存校订')
    await click('确认并评审')
    await click('确认提交')
    await text('已确认，只读')
    await visit('/insights', '需要补充验证方法')
    await waitFor('打开反复问题', () => run(() => {
      const el = document.querySelector('.recurring-list button')
      el?.click()
      return Boolean(el)
    }))
    await text('说明测试条件')
    await click('针对这个问题练习')
    await text('服务端练习题')
    assert.equal(mediaCount, 1)
    assert.equal(parsedCount, 1)
    assert.ok(csrfCount >= 2)
    assert.deepEqual(serverErrors, [])
  })
} finally {
  await new Promise(ok => server.close(ok))
  const resolved = await realpath(scratch)
  if (/^echo-data-source-[A-Za-z0-9]+$/.test(relative(tempRoot, resolved))) {
    await rm(resolved, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 }).catch(() => {})
  }
}
