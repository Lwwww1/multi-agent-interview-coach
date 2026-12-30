import type { InterviewKind } from '../interviews/interviews'

export const topics = ['缓存一致性', '性能优化', '故障定位'] as const
export type Topic = typeof topics[number]
export type InterviewSource = 'all' | InterviewKind

interface Question {
  topic: Topic
  text: string
}

interface Assessment {
  topic: Topic
  dimension: string
  problemId?: string
  difficulty: '常规' | '进阶'
  evidence: number
}

interface ProfileSession {
  id: string
  title: string
  kind: InterviewKind
  daysAgo: number
  questions: Question[]
  assessments: Assessment[]
}

interface PracticeProblem {
  id: string
  name: string
  topic: Topic
  dimension: string
  advice: string
  hint: string
  check: string
  questions: readonly [string, ...string[]]
  followUps: readonly string[]
}

const quantification: PracticeProblem = {
  id: 'P-PERF-01',
  name: '缺少优化前后的量化依据',
  topic: '性能优化',
  dimension: '技术深度',
  advice: '提到优化效果时，建议用同一负载下的优化前后数据解释差异。',
  hint: '先列出必须保持一致的测试条件，再选一个能支撑结论的指标。说明怎么测，并用带单位的数据解释前后差异。如果缺少数据，可以先说明怎么补测。',
  check: '核对回答是否说明测试条件、指标和前后对比。',
  questions: [
    '选一次你做过的性能优化。在相同的测试负载下，优化前后分别测得什么结果？请说明指标和单位。',
    '如果两次测量使用的数据量不同，你会如何重新设计对照测试？',
    '如果平均响应时间下降，但最慢的一批请求反而变慢，你会用哪些数据说明结果？',
    '测试结果每次都有波动。你会怎样判断观察到的改进是否稳定？',
    '如果没有留下优化前的记录，你会怎样补做一次可核对的基线测量？',
    '压测的吞吐量提高了，但 CPU 使用率也上升了。你会怎样量化并汇报这项取舍？',
    '如果测试环境和线上结果不同，你会收集哪些可比数据来解释差异？',
    '请用简短的一段话汇报一次性能优化，包含测试条件、前后数据和结论。',
  ],
  followUps: [
    '你是如何固定数据规模和请求负载，确保前后的结果可以直接比较的？',
    '你的对照测试会使用哪个指标，准备测量多少次？',
  ],
}

const practiceProblems = [quantification]
const performanceAssessment = (evidence: number, problemId?: string): Assessment => ({
  topic: quantification.topic,
  dimension: quantification.dimension,
  difficulty: '常规',
  evidence,
  problemId,
})

export const profileSessions: ProfileSession[] = [
  {
    id: 'frontend-mock', title: '前端开发', kind: 'mock', daysAgo: 3,
    questions: [{ topic: '性能优化', text: '请介绍你优化课程列表加载的过程。' }],
    assessments: [performanceAssessment(1, quantification.id)],
  },
  {
    id: 'backend-real', title: '后端开发 · 技术二面', kind: 'real', daysAgo: 5,
    questions: [
      { topic: '缓存一致性', text: '商家修改商品信息后，用户怎么才能看到最新的内容？' },
      { topic: '缓存一致性', text: '如果缓存删除失败了，你会怎么做？' },
      { topic: '性能优化', text: '说说你是怎么验证优化效果的。' },
    ],
    assessments: [performanceAssessment(8)],
  },
  {
    id: 'campus-real', title: '校招综合面试', kind: 'real', daysAgo: 9,
    questions: [
      { topic: '缓存一致性', text: '如果缓存删除失败了，你会怎么做？' },
      { topic: '故障定位', text: '你怎么确定瓶颈出在数据库？' },
      { topic: '性能优化', text: '说说你是怎么验证优化效果的。' },
    ],
    assessments: [performanceAssessment(8, quantification.id)],
  },
  {
    id: 'service-real', title: '平台研发 · 技术面试', kind: 'real', daysAgo: 18,
    questions: [{ topic: '性能优化', text: '说说你是怎么验证优化效果的。' }],
    assessments: [performanceAssessment(8, quantification.id)],
  },
]

export function filterProfile(days: number, topic: Topic | 'all') {
  return profileSessions.filter(session => session.daysAgo < days && (topic === 'all'
    || session.questions.some(question => question.topic === topic)
    || session.assessments.some(item => item.topic === topic)))
}

export function frequentTopics(sessions: ProfileSession[], topic: Topic | 'all') {
  const real = sessions.filter(session => session.kind === 'real')
  return topics.filter(name => topic === 'all' || topic === name).map(name => {
    const questions = real.flatMap(session => session.questions.filter(question => question.topic === name)
      .map(question => ({ session, text: question.text })))
    return { name, questions, count: new Set(questions.map(question => question.session.id)).size }
  }).filter(item => item.count > 0)
    .sort((left, right) => right.count - left.count || right.questions.length - left.questions.length)
}

interface IssueOccurrence {
  session: ProfileSession
  evidence: number
}

interface RecurringIssue extends PracticeProblem {
  occurrences: IssueOccurrence[]
  trend?: string
}

export function recurringIssues(sessions: ProfileSession[], topic: Topic | 'all', source: InterviewSource) {
  const filtered = sessions.filter(session => source === 'all' || session.kind === source)
  const grouped = new Map<string, RecurringIssue>()
  for (const session of filtered) {
    for (const item of session.assessments) {
      if (!item.problemId || (topic !== 'all' && topic !== item.topic)) continue
      const problem = practiceProblems.find(candidate => candidate.id === item.problemId)
      if (!problem) continue
      const issue = grouped.get(problem.id) ?? { ...problem, occurrences: [] }
      if (!issue.occurrences.some(occurrence => occurrence.session.id === session.id)) {
        issue.occurrences.push({ session, evidence: item.evidence })
      }
      grouped.set(problem.id, issue)
    }
  }
  return [...grouped.values()].filter(issue => issue.occurrences.length >= 2).map(issue => {
    const latest = filtered.slice(0, 4)
    const assessments = latest.map(session => session.assessments.find(item =>
      item.topic === issue.topic && item.dimension === issue.dimension,
    ))
    if (assessments.length !== 4 || !assessments[0] || !assessments.every(item => item?.difficulty === assessments[0]?.difficulty)) return issue
    const count = (entries: typeof assessments) => entries.filter(item => item?.problemId === issue.id).length
    const recent = count(assessments.slice(0, 2))
    const earlier = count(assessments.slice(2))
    const trend = recent === 0 && earlier > 0
      ? '近期未再出现'
      : recent < earlier ? '出现频率下降' : recent > 0 && earlier > 0 ? '持续出现' : undefined
    return { ...issue, trend }
  })
}
