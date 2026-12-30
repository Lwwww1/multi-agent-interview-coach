import { ref } from 'vue'
import { activeMockAccount, mockAccountStorageKey } from '../auth/mockAuth'
import { profileSessions, recurringIssues, type Topic } from '../insights/mockInsights'
import type { InterviewListItem } from '../interviews/interviews'

export interface SimulationSetup {
  resume: string
  job?: string
  rounds: number
  topic?: string
}

interface SimulationTurn {
  number: number
  question: string
  kind: 'main' | 'follow-up'
  parent?: number
  answer?: string
}

interface FocusedPracticeSetup {
  resume?: never
  job?: never
  rounds: number
  topic: Topic
  practice: {
    problemId: string
    hint?: string
    check: string
    questions: readonly [string, ...string[]]
    followUps: readonly string[]
  }
}

type SessionSetup = (SimulationSetup & { practice?: never }) | FocusedPracticeSetup

export type SimulationSession = SessionSetup & {
  id: string
  title: string
  createdAt: number
  turns: SimulationTurn[]
  draftAnswer: string
  endedAt?: number
  nextQuestionFailed?: boolean
}

export const minimumRounds = 5
export const defaultRounds = 10
export const minimumFollowUps = 2
const key = mockAccountStorageKey('echo.mock-simulation.v1')

const mainQuestions = [
  '请介绍你在项目中承担的任务，以及交付时如何判断它是否完成。',
  '说说你在项目中处理过的一次性能问题。你是如何定位原因的？',
  '谈谈你做过的一次技术取舍。你考虑了哪些方案，最后为什么这样选？',
  '如果线上出现一个只在高峰期复现的问题，你会怎样定位并验证修复？',
  '你通常如何验证新功能的边界情况？请结合一个你做过的项目说明。',
  '请描述一次你和团队成员对方案意见不同的经历。你是怎么推动决定的？',
  '如果这个项目的数据量增长十倍，你会先检查哪些地方？',
  '你如何向不熟悉技术背景的同事解释一次架构调整？',
  '请说说一次没有达到预期的改动，以及你后来做了哪些调整。',
  '如果现在重新做这个项目，你会最先改善哪一项设计？',
]

const savedExample: SimulationSession = {
  id: 'java-mock',
  title: 'Java 后端开发',
  resume: 'Java 后端开发简历',
  rounds: 10,
  topic: '项目表达',
  createdAt: Date.now(),
  turns: [
    { number: 1, kind: 'main', question: mainQuestions[0], answer: '我负责订单和库存接口，上线前和同事一起核对了异常路径。' },
    { number: 2, kind: 'follow-up', parent: 1, question: '你提到异常路径，能举一个当时处理的异常吗？', answer: '库存扣减失败时会返回明确错误，并记录订单号和失败原因。' },
    { number: 3, kind: 'main', question: mainQuestions[1], answer: '通过调用链发现数据库连接池在高峰期经常满载。' },
    { number: 4, kind: 'follow-up', parent: 3, question: '你怎样验证连接池是瓶颈，而不是查询本身过慢？' },
  ],
  draftAnswer: '',
}

function restore(): SimulationSession[] {
  try {
    const raw = sessionStorage.getItem(key)
    const saved: unknown = raw ? JSON.parse(raw) : undefined
    if (Array.isArray(saved)) return saved as SimulationSession[]
  } catch {
    // The preview can continue in memory if browser storage is unavailable.
  }
  return [savedExample]
}

export const simulationSessions = ref(restore())

function persist() {
  try {
    sessionStorage.setItem(key, JSON.stringify(simulationSessions.value))
  } catch {
    // The preview can continue in memory if browser storage is unavailable.
  }
}

function sessionById(id: string) {
  return simulationSessions.value.find(session => session.id === id)
}

export function summarizeSimulation(session: SimulationSession) {
  const answered = session.turns.filter(turn => turn.answer !== undefined)
  const followUps = answered.filter(turn => turn.kind === 'follow-up').length
  return {
    answered,
    followUps,
    qualified: answered.length >= minimumRounds && followUps >= minimumFollowUps,
  }
}

export function createSimulation(setup: SimulationSetup) {
  if (!setup.resume.trim() || !Number.isSafeInteger(setup.rounds) || setup.rounds < minimumRounds) return
  const area = setup.topic || setup.job
  const question = area
    ? `围绕「${area}」，请介绍你近期做过的一个项目、你的职责和实际交付。`
    : `请结合「${setup.resume}」，介绍一个项目、你负责的工作和最后的成果。`
  const title = setup.job || `${setup.resume.replace(/简历(?:\.(?:pdf|txt))?$/i, '') || setup.resume} · 模拟面试`
  return startSession(setup, title, question)
}

export function createFocusedPractice(problemId: string) {
  if (!activeMockAccount()) return
  const problem = recurringIssues(profileSessions, 'all', 'all').find(item => item.id === problemId)
  if (!problem) return

  return startSession({
    rounds: defaultRounds,
    topic: problem.topic,
    practice: {
      problemId: problem.id,
      hint: problem.hint,
      check: problem.check,
      questions: [...problem.questions],
      followUps: [...problem.followUps],
    },
  }, `${problem.name} · 针对性练习`, problem.questions[0])
}

function startSession(setup: SessionSetup, title: string, question: string) {
  const id = crypto.randomUUID()
  simulationSessions.value.unshift({
    ...setup,
    id,
    title,
    createdAt: Date.now(),
    turns: [{ number: 1, kind: 'main', question }],
    draftAnswer: '',
  })
  persist()
  return id
}

export function updateAnswerDraft(id: string, text: string) {
  const session = sessionById(id)
  if (!session || session.endedAt || session.turns.at(-1)?.answer !== undefined) return
  session.draftAnswer = text
  persist()
}

export function submitSimulationAnswer(id: string, number: number) {
  const session = sessionById(id)
  const turn = session?.turns.at(-1)
  const answer = session?.draftAnswer.trim()
  if (!session || session.endedAt || !turn || turn.number !== number || turn.answer !== undefined || !answer) return false

  turn.answer = answer
  session.draftAnswer = ''
  if (session.turns.length >= session.rounds) session.endedAt = Date.now()
  persist()
  return true
}

function followUpFor(answer: string, focusedPrompt?: string) {
  const detail = answer.replace(/\s+/g, ' ').slice(0, 24).replace(/[，。；、！？]$/, '')
  const prompt = focusedPrompt ?? (/[0-9]|数据|测试|验证/.test(answer)
    ? '能解释一下这个结果是在什么条件下得到的吗？'
    : '能举一个具体例子，并说说你怎样验证这个做法有效吗？')
  return `你提到「${detail}」。${prompt}`
}

export function generateNextTurn(id: string, retry = false) {
  const session = sessionById(id)
  const current = session?.turns.at(-1)
  if (!session || session.endedAt || !current?.answer || (session.nextQuestionFailed && !retry)) return

  if (id === 'java-mock' && current.number === 4 && !retry) {
    session.nextQuestionFailed = true
  } else {
    const mainCount = session.turns.filter(turn => turn.kind === 'main').length
    const follow = current.kind === 'main' && mainCount <= minimumFollowUps
    const questions = session.practice?.questions ?? mainQuestions
    session.turns.push({
      number: current.number + 1,
      kind: follow ? 'follow-up' : 'main',
      parent: follow ? current.number : undefined,
      question: follow
        ? followUpFor(current.answer, session.practice?.followUps[mainCount - 1])
        : questions[mainCount % questions.length],
    })
    session.nextQuestionFailed = false
  }
  persist()
}

export function endSimulation(id: string) {
  const session = sessionById(id)
  if (!session || session.endedAt) return
  session.endedAt = Date.now()
  session.draftAnswer = ''
  persist()
}

export function simulationListItem(session: SimulationSession): InterviewListItem {
  const { answered } = summarizeSimulation(session)
  return {
    id: session.id,
    title: session.title,
    kind: 'mock',
    date: new Date(session.createdAt),
    status: session.endedAt ? (answered.length ? 'complete' : 'ended') : 'in-progress',
    resume: session.resume,
    roundProgress: { answered: answered.length, planned: session.rounds, topic: session.topic ?? '综合训练' },
    simulationId: session.id,
  }
}
