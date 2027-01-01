export interface User { userId: string; loginName: string; nickname: string }
export interface Page<T> { items: T[]; page: number; pageSize: number; total: number }
export interface ResumeChoice { resumeId: string; title: string }
export interface Resume extends ResumeChoice { text: string }
export interface Job { jobId: string; title: string; description: string }

export type MockState = 'GENERATING' | 'WAITING_ANSWER' | 'GENERATION_FAILED' | 'ENDED'
export interface MockProgress {
  state: MockState
  plannedRounds: number
  answeredRounds: number
  effectiveFollowUps: number
  qualified: boolean | null
  topicName: string | null
}
export interface MockTurn {
  id: string
  roundNumber: number
  questionType: 'MAIN' | 'FOLLOW_UP'
  parentTurnId: string | null
  question: string
  answer: string | null
  hint: string | null
}
export interface MockSession {
  plan: { problemId: string | null; topicName: string | null; target: string | null }
  progress: MockProgress
  currentTurn: MockTurn | null
  turns: MockTurn[]
  endedAt: string | null
}
export type InterviewStatus = 'TRANSCRIBING' | 'TRANSCRIPTION_FAILED' | 'DRAFT' | MockState
  | 'REVIEWING' | 'REVIEW_FAILED' | 'COMPLETE' | 'ENDED_NO_ANSWERS'
export interface InterviewSummary {
  sessionId: string
  kind: 'REAL' | 'MOCK'
  title: string
  createdAt: string
  status: InterviewStatus
  resume: ResumeChoice | null
  job: { jobId: string; title: string } | null
  currentTaskId: string | null
  formalRunId: string | null
  activeReportRunId: string | null
  simulation: MockProgress | null
}
export interface Media { mediaId: string; fileName: string; durationMs: number | null; playbackAvailable: boolean }
export interface InterviewDetail extends Omit<InterviewSummary, 'simulation'> {
  simulation: MockSession | null
  media: Media | null
  transcriptState: 'DRAFT' | 'LOCKED' | null
}

export type TaskStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'
export interface Task {
  taskId: string
  status: TaskStatus
  stage: string
  progress: { completed: number; total: number | null; percent: number | null; unit: 'SEGMENT' | 'STAGE' } | null
  failure: { message: string; retryable: boolean } | null
}
export type Role = 'INTERVIEWER' | 'CANDIDATE' | 'UNKNOWN'
export type Usage = 'QA' | 'OTHER'
export interface EditSegment { id: string; role: Role; usage: Usage; text: string }
export interface Segment extends EditSegment { startMs: number; endMs: number; originalText: string }
export interface SegmentRef { segmentId: string; order: number; part: 'QUESTION' | 'ANSWER' }
export interface Transcript {
  state: 'DRAFT' | 'LOCKED'
  segments: Segment[]
  qas: { id: string; parentQaId: string | null; segments: SegmentRef[] }[]
}
export interface TranscriptWrite {
  segments: EditSegment[]
  qas: { ref: string; id?: string; parentRef: string | null; segments: SegmentRef[] }[]
}
export interface ReviewRun {
  runId: string
  taskId: string
  executionStatus: TaskStatus
  report: {
    answerCount: number
    narrative: { text: string; evidenceIds: string[] }[]
    summary: { dimension: string; mean: number | null; validCount: number; missingReason: string | null }[]
  } | null
}
export interface Evidence {
  id: string
  source: 'REAL' | 'MOCK'
  question: string
  answer: string
  quote: string
  segmentId: string | null
  startMs: number | null
  mediaId: string | null
  mediaAvailable?: boolean
  roundNumber?: number
}

export interface InsightProfile {
  availableTopics: { topicId: string; name: string }[]
  topics: {
    topicId: string
    name: string
    realSessionCount: number
    questionCount: number
    examples: { sessionId: string; sessionTitle: string; question: string }[]
  }[]
  issues: {
    problemId: string
    topicName: string
    dimension: string
    label: string
    sessionCount: number
    change: { label: string } | null
    examples: { sessionId: string; sessionTitle: string; evidenceId: string }[]
  }[]
}
export interface TrainingPlan { problemId: string; action: string; check: string }
