import { realUpload, type MockCreation } from './interviewCommands'
import type { Evidence, InsightProfile, InterviewDetail, InterviewSummary, Job, MockProgress, Page, Resume, ResumeChoice, ReviewRun, Task, TrainingPlan, Transcript, TranscriptWrite, User } from './apiTypes'

interface MockSnapshot {
  sessionId: string
  progress: MockProgress
}

interface MockFinish {
  sessionId: string
  state: 'ENDED'
  answeredRounds: number
  effectiveFollowUps: number
  qualified: boolean
  runId: string | null
  taskId: string | null
}

export class ApiFailure extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message)
  }
}

const segment = encodeURIComponent
const session = (id: string) => '/interviews/' + segment(id)
const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) })

export function mediaUrl(id: string) {
  return '/api/v1/media/' + segment(id) + '/content'
}

export function createHttpInterviews(send: typeof fetch = fetch) {
  let token: Promise<string> | undefined

  async function request<T>(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers)
    if (init.method && init.method !== 'GET') {
      token ??= request<{ token: string }>('/auth/csrf')
        .then(response => response.data.token)
        .catch(error => { token = undefined; throw error })
      headers.set('X-CSRF-Token', await token)
    }
    if (typeof init.body === 'string') headers.set('Content-Type', 'application/json')
    const response = await send('/api/v1' + path, { ...init, headers, credentials: 'same-origin' })
    if (!response.ok) {
      const problem = await response.json().catch(() => undefined) as { code?: string; detail?: string } | undefined
      if (response.status === 401 || response.status === 403) token = undefined
      throw new ApiFailure(response.status, problem?.code ?? 'HTTP_ERROR', problem?.detail ?? '请求失败（' + response.status + '）')
    }
    return {
      data: (response.status === 204 ? undefined : await response.json()) as T,
      etag: response.headers.get('ETag'),
      location: response.headers.get('Location'),
      retryAfter: response.headers.get('Retry-After'),
    }
  }

  async function all<T>(path: string) {
    const result: T[] = []
    for (let page = 1; ; page++) {
      const { data } = await request<Page<T>>(path + '?page=' + page + '&pageSize=50')
      result.push(...data.items)
      if (!data.items.length || page * data.pageSize >= data.total) return result
    }
  }

  return {
    currentUser: () => request<User>('/me'),
    async authenticate(loginName: string, password: string, register: boolean) {
      const credentials = { loginName, password }
      await request<User>(register ? '/auth/register' : '/auth/login', json('POST', credentials))
      token = undefined
    },
    async signOut() {
      await request<void>('/auth/logout', json('POST'))
      token = undefined
    },
    setNickname: (nickname: string) => request<User>('/me', json('PATCH', { nickname })),
    listResumes: () => all<ResumeChoice>('/resumes'),
    listJobs: () => all<Job>('/jobs'),
    readResume: (id: string) => request<Resume>('/resumes/' + segment(id)),
    writeResume: (title: string, text: string, id?: string) =>
      request<Resume>('/resumes' + (id ? '/' + segment(id) : ''), json(id ? 'PATCH' : 'POST', { title, text })),
    writeJob: (title: string, description: string, id?: string) =>
      request<Job>('/jobs' + (id ? '/' + segment(id) : ''), json(id ? 'PATCH' : 'POST', { title, description })),
    removeMaterial: (kind: 'resumes' | 'jobs', id: string) =>
      request<void>('/' + kind + '/' + segment(id), json('DELETE')),
    listInterviews(query: URLSearchParams) {
      return request<Page<InterviewSummary>>('/interviews?' + query)
    },
    createReal(file: File, materials: { resumeId?: string; jobId?: string }, requestId: string) {
      return request<{ sessionId: string; taskId: string }>('/interviews/real', {
        method: 'POST', body: realUpload(file, materials),
        headers: { 'Idempotency-Key': requestId },
      })
    },
    createMock(input: MockCreation, requestId: string) {
      return request<MockSnapshot>('/interviews/mock', {
        ...json('POST', input), headers: { 'Idempotency-Key': requestId },
      })
    },
    readSession: (id: string) => request<InterviewDetail>(session(id)),
    submitAnswer: (id: string, turnId: string, answer: string) =>
      request<MockSnapshot & { acceptedTurnId: string; finish: MockFinish | null }>(session(id) + '/turns', json('POST', { turnId, answer })),
    retryQuestion: (id: string, afterTurnId: string | null) =>
      request<MockSnapshot>(session(id) + '/turns/retry', json('POST', { afterTurnId })),
    finish: (id: string) => request<MockFinish>(session(id) + '/finish', json('POST')),
    readTask: (id: string) => request<Task>('/tasks/' + segment(id)),
    retryTask: (id: string) => request<Task>('/tasks/' + segment(id) + '/retry', json('POST')),
    readTranscript: (id: string) => request<Transcript>(session(id) + '/transcript'),
    saveTranscript: (id: string, draft: TranscriptWrite, etag: string) =>
      request<Transcript>(session(id) + '/transcript', { ...json('PUT', draft), headers: { 'If-Match': etag } }),
    confirmTranscript: (id: string, draft: TranscriptWrite, etag: string) =>
      request<{ runId: string }>(session(id) + '/reviews', {
        ...json('POST', { purpose: 'FORMAL', mode: 'FULL', draft }), headers: { 'If-Match': etag },
      }),
    readReview: (id: string) => request<ReviewRun>('/reviews/' + segment(id)),
    readEvidence: (id: string, evidenceId: string) => request<Evidence>('/reviews/' + segment(id) + '/evidence/' + segment(evidenceId)),
    readInsights: (query: URLSearchParams) => request<InsightProfile>('/profile?' + query),
    readTrainingPlans: (query: URLSearchParams) => request<{ items: TrainingPlan[] }>('/training-plans?' + query),
    previewPdf(file: File, signal?: AbortSignal) {
      const body = new FormData()
      body.set('file', file)
      return request<{ fileName: string; suggestedTitle: string | null; text: string }>('/resume-parses', {
        method: 'POST', body, signal,
      })
    },
  }
}
