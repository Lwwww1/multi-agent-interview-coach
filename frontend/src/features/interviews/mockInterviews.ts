import type { InterviewListItem } from './interviews'

function daysAgo(days: number) {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date
}

export const mockInterviews: InterviewListItem[] = [
  {
    id: 'commerce-real',
    title: '电商平台 · 技术一面',
    kind: 'real',
    date: daysAgo(1),
    status: 'draft',
    note: '逐字稿已生成，等待校订文字、发言角色和问答边界。',
  },
  {
    id: 'frontend-mock',
    title: '前端开发',
    kind: 'mock',
    resume: '前端开发简历',
    date: daysAgo(3),
    status: 'complete',
  },
  {
    id: 'backend-real',
    title: '后端开发 · 技术二面',
    kind: 'real',
    resume: 'Java 后端开发简历',
    date: daysAgo(5),
    status: 'complete',
  },
  {
    id: 'campus-real',
    title: '校招综合面试',
    kind: 'real',
    date: daysAgo(9),
    status: 'complete',
  },
  {
    id: 'service-real',
    title: '平台研发 · 技术面试',
    kind: 'real',
    date: daysAgo(18),
    status: 'complete',
  },
]
