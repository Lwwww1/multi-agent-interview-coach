export type InterviewKind = 'real' | 'mock'

export type InterviewStatus = 'in-progress' | 'draft' | 'confirmed' | 'complete' | 'transcribing' | 'failed' | 'ended'

export interface InterviewListItem {
  id: string
  title: string
  kind: InterviewKind
  resume?: string
  date: Date
  status: InterviewStatus
  roundProgress?: { answered: number; planned: number; topic: string }
  note?: string
  transcriptionId?: string
  simulationId?: string
}

export const kindLabels: Record<InterviewKind, string> = {
  real: '真实面试',
  mock: '模拟面试',
}

export const statusLabels: Record<InterviewStatus, string> = {
  'in-progress': '进行中',
  draft: '待校订',
  confirmed: '已确认',
  complete: '已完成',
  transcribing: '转写中',
  failed: '转写失败',
  ended: '已结束',
}
