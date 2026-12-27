import { onMounted, onUnmounted, ref } from 'vue'
import { mockAccountStorageKey } from '../auth/mockAuth'
import type { InterviewListItem } from '../interviews/interviews'

export interface RealInterviewInput {
  title: string
  mediaName: string
  duration?: number
  resume?: string
  job?: string
}

interface TranscriptionSession extends RealInterviewInput {
  id: string
  createdAt: number
  startedAt: number
  completedBeforeRun: number
  failure?: string
}

export const segmentCount = 5
const queueTime = 800
const segmentTime = 1400
const mergeTime = 800
const storageKey = mockAccountStorageKey('echo.mock-transcriptions.v1')

function sampleSessions(): TranscriptionSession[] {
  const now = Date.now()
  return [
    {
      id: 'intern-real',
      title: '实习面试 · 技术一面',
      mediaName: '实习面试录音.wav',
      createdAt: now - 11 * 86_400_000,
      startedAt: now - queueTime,
      completedBeforeRun: 2,
    },
    {
      id: 'platform-real',
      title: '平台开发 · 电话面试',
      mediaName: '平台开发电话面试.wav',
      createdAt: now - 13 * 86_400_000,
      startedAt: now,
      completedBeforeRun: 2,
      failure: '第 3 段音频处理超时，前 2 段的转写结果已保存。',
    },
  ]
}

function restoreSessions(): TranscriptionSession[] {
  try {
    const stored = sessionStorage.getItem(storageKey)
    if (stored) {
      const sessions: unknown = JSON.parse(stored)
      if (Array.isArray(sessions)) return sessions as TranscriptionSession[]
    }
  } catch {
    // A blocked or expired browser session can start over with sample tasks.
  }
  return sampleSessions()
}

export const transcriptionSessions = ref(restoreSessions())
const localMedia = new Map<string, File>()

export function getLocalInterviewMedia(id: string) {
  return localMedia.get(id)
}

function saveSessions() {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(transcriptionSessions.value))
  } catch {
    // The demo still works in memory when browser storage is unavailable.
  }
}

export function createTranscription(input: RealInterviewInput, mediaFile?: File) {
  const now = Date.now()
  const id = crypto.randomUUID()
  if (mediaFile) localMedia.set(id, mediaFile)
  transcriptionSessions.value.unshift({
    ...input,
    id,
    createdAt: now,
    startedAt: now,
    completedBeforeRun: 0,
  })
  saveSessions()
  return id
}

export function retryTranscription(id: string) {
  const session = transcriptionSessions.value.find((item) => item.id === id)
  if (!session?.failure) return

  session.failure = undefined
  session.startedAt = Date.now()
  saveSessions()
}

export type TranscriptionStage = 'queued' | 'transcribing' | 'merging' | 'complete' | 'failed'

export function transcriptionProgress(session: TranscriptionSession, now: number): {
  stage: TranscriptionStage
  completed: number
} {
  const previous = session.completedBeforeRun
  if (session.failure) return { stage: 'failed', completed: previous }

  const processingTime = now - session.startedAt - queueTime
  if (processingTime < 0) return { stage: 'queued', completed: previous }

  const completed = Math.min(segmentCount, previous + Math.floor(processingTime / segmentTime))
  if (completed < segmentCount) return { stage: 'transcribing', completed }

  const mergeEndsAt = (segmentCount - previous) * segmentTime + mergeTime
  return { stage: processingTime < mergeEndsAt ? 'merging' : 'complete', completed }
}

export function toInterviewListItem(session: TranscriptionSession, now: number): InterviewListItem {
  const { stage } = transcriptionProgress(session, now)
  return {
    id: session.id,
    title: session.title,
    kind: 'real',
    date: new Date(session.createdAt),
    resume: session.resume,
    transcriptionId: session.id,
    status: stage === 'complete' ? 'draft' : stage === 'failed' ? 'failed' : 'transcribing',
  }
}

export function useTranscriptionClock() {
  const now = ref(Date.now())
  let timer: number
  onMounted(() => {
    timer = window.setInterval(() => { now.value = Date.now() }, 250)
  })
  onUnmounted(() => window.clearInterval(timer))
  return now
}
