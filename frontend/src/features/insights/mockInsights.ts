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
  issue?: string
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

const quantification = '缺少优化前后的量化依据'
const performanceAssessment = (evidence: number, issue?: string): Assessment => ({
  topic: '性能优化',
  dimension: '技术深度',
  difficulty: '常规',
  evidence,
  issue,
})

export const profileSessions: ProfileSession[] = [
  {
    id: 'frontend-mock', title: '前端开发', kind: 'mock', daysAgo: 3,
    questions: [{ topic: '性能优化', text: '请介绍你优化课程列表加载的过程。' }],
    assessments: [performanceAssessment(1, quantification)],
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
    assessments: [performanceAssessment(8, quantification)],
  },
  {
    id: 'service-real', title: '平台研发 · 技术面试', kind: 'real', daysAgo: 18,
    questions: [{ topic: '性能优化', text: '说说你是怎么验证优化效果的。' }],
    assessments: [performanceAssessment(8, quantification)],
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

interface RecurringIssue {
  name: string
  topic: Topic
  dimension: string
  occurrences: IssueOccurrence[]
  trend?: string
}

export function recurringIssues(sessions: ProfileSession[], topic: Topic | 'all', source: InterviewSource) {
  const filtered = sessions.filter(session => source === 'all' || session.kind === source)
  const grouped = new Map<string, RecurringIssue>()
  for (const session of filtered) {
    for (const item of session.assessments) {
      if (!item.issue || (topic !== 'all' && topic !== item.topic)) continue
      const key = JSON.stringify([item.topic, item.dimension, item.issue])
      const issue = grouped.get(key) ?? { name: item.issue, topic: item.topic, dimension: item.dimension, occurrences: [] }
      if (!issue.occurrences.some(occurrence => occurrence.session.id === session.id)) {
        issue.occurrences.push({ session, evidence: item.evidence })
      }
      grouped.set(key, issue)
    }
  }
  return [...grouped.values()].filter(issue => issue.occurrences.length >= 2).map(issue => {
    const latest = filtered.slice(0, 4)
    const assessments = latest.map(session => session.assessments.find(item =>
      item.topic === issue.topic && item.dimension === issue.dimension,
    ))
    if (assessments.length !== 4 || !assessments[0] || !assessments.every(item => item?.difficulty === assessments[0]?.difficulty)) return issue
    const count = (entries: typeof assessments) => entries.filter(item => item?.issue === issue.name).length
    const recent = count(assessments.slice(0, 2))
    const earlier = count(assessments.slice(2))
    const trend = recent === 0 && earlier > 0
      ? '近期未再出现'
      : recent < earlier ? '出现频率下降' : recent > 0 && earlier > 0 ? '持续出现' : undefined
    return { ...issue, trend }
  })
}
