import { createFocusedPractice, createSimulation, createTranscription, mockProfile } from './demoWorkspace'
import type { OrdinaryMockDraft, RealInterviewDraft, ResumeChoice } from './interviewCommands'
import type { InterviewSummary, InterviewStatus } from './apiTypes'
import type { InterviewListItem } from '../features/interviews/interviews'
import { http } from './workspace'
import { usesHttp } from './source'

export interface CreationAttempt { key: string; uploadedResumeId?: string }

function material(kind: 'resumes' | 'jobs', id?: string) {
  return id ? mockProfile.value[kind].find(item => item.id === id)?.title : undefined
}

function resumeName(choice?: ResumeChoice) {
  if (!choice) return undefined
  return 'file' in choice ? choice.file.name : material('resumes', choice.id)
}

async function serverResume(attempt: CreationAttempt, choice?: ResumeChoice) {
  if (!choice) return undefined
  if ('id' in choice) return choice.id
  if (attempt.uploadedResumeId) return attempt.uploadedResumeId
  const file = choice.file
  const isPdf = /\.pdf$/i.test(file.name)
  const preview = isPdf ? (await http.previewPdf(file)).data : undefined
  const text = preview?.text ?? await file.text()
  if (!text.trim()) throw new Error('简历未提取到正文，请在个人资料中校订并保存。')
  const title = (preview?.suggestedTitle || file.name.replace(/\.[^.]+$/, '') || file.name).slice(0, 80)
  const { data } = await http.writeResume(title, text)
  attempt.uploadedResumeId = data.resumeId
  return data.resumeId
}

export const interviewsData = {
  async createReal({ file, resume, jobId, ...media }: RealInterviewDraft, attempt: CreationAttempt) {
    if (usesHttp) {
      if (!file) throw new Error('请上传实际音视频文件。')
      const resumeId = await serverResume(attempt, resume)
      return (await http.createReal(file, { resumeId, jobId }, attempt.key)).data.sessionId
    }
    const title = resumeName(resume)
    const job = material('jobs', jobId)
    if ((resume && !title) || (jobId && !job)) throw new Error('所选资料已失效，请重新选择。')
    return createTranscription({ ...media, resume: title, job }, file)
  },
  async createOrdinaryMock(input: OrdinaryMockDraft, attempt: CreationAttempt) {
    if (usesHttp) {
      const resumeId = await serverResume(attempt, input.resume)
      if (!resumeId) throw new Error('请先选择一份简历。')
      return (await http.createMock({ resumeId, jobId: input.jobId, plannedRounds: input.plannedRounds }, attempt.key)).data.sessionId
    }
    const resume = resumeName(input.resume)
    const job = material('jobs', input.jobId)
    if (!resume || (input.jobId && !job)) throw new Error('所选资料已失效，请重新选择。')
    const id = createSimulation({ resume, job, rounds: input.plannedRounds })
    if (!id) throw new Error('请核对简历和计划轮数。')
    return id
  },
  async createFocusedMock(problemId: string, attempt: CreationAttempt) {
    const id = usesHttp
      ? (await http.createMock({ problemId }, attempt.key)).data.sessionId
      : createFocusedPractice(problemId)
    if (!id) throw new Error('此问题暂不可练习，请刷新能力画像后重新选择。')
    return id
  },
}

const listStatus: Record<InterviewStatus, InterviewListItem['status']> = {
  TRANSCRIBING: 'transcribing', TRANSCRIPTION_FAILED: 'failed', DRAFT: 'draft',
  GENERATING: 'in-progress', WAITING_ANSWER: 'in-progress', GENERATION_FAILED: 'in-progress',
  ENDED: 'ended', ENDED_NO_ANSWERS: 'ended', REVIEWING: 'confirmed', REVIEW_FAILED: 'confirmed', COMPLETE: 'complete',
}

export function interviewListItem(row: InterviewSummary): InterviewListItem {
  const progress = row.simulation
  return {
    id: row.sessionId, title: row.title, date: new Date(row.createdAt), resume: row.resume?.title,
    kind: row.kind === 'REAL' ? 'real' : 'mock', status: listStatus[row.status],
    transcriptionId: row.kind === 'REAL' ? row.sessionId : undefined,
    simulationId: row.kind === 'MOCK' ? row.sessionId : undefined,
    roundProgress: progress ? {
      answered: progress.answeredRounds, planned: progress.plannedRounds, topic: progress.topicName ?? '模拟面试',
    } : undefined,
  }
}
