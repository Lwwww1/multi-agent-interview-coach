import { realUpload, type MockCreation } from './interviewCommands'

type MockState = 'GENERATING' | 'WAITING_ANSWER' | 'GENERATION_FAILED' | 'ENDED'

interface MockProgress {
  state: MockState
  plannedRounds: number
  answeredRounds: number
  effectiveFollowUps: number
  qualified: boolean | null
  topicName: string | null
}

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

export function createHttpInterviews(csrfToken: () => string, send: typeof fetch = fetch) {
  async function request<T>(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers)
    if (init.method && init.method !== 'GET') headers.set('X-CSRF-Token', csrfToken())
    if (typeof init.body === 'string') headers.set('Content-Type', 'application/json')
    const response = await send(`/api/v1${path}`, { ...init, headers, credentials: 'same-origin' })
    if (!response.ok) {
      const problem = await response.json().catch(() => undefined) as { code?: string; detail?: string } | undefined
      throw new ApiFailure(response.status, problem?.code ?? 'HTTP_ERROR', problem?.detail ?? `请求失败（${response.status}）`)
    }
    return {
      data: await response.json() as T,
      etag: response.headers.get('ETag'),
      location: response.headers.get('Location'),
      retryAfter: response.headers.get('Retry-After'),
    }
  }

  const session = (id: string) => '/interviews/' + encodeURIComponent(id)

  return {
    createReal(file: File, materials: { resumeId?: string; jobId?: string }, requestId: string) {
      return request<{ sessionId: string; taskId: string }>('/interviews/real', {
        method: 'POST', body: realUpload(file, materials),
        headers: { 'Idempotency-Key': requestId },
      })
    },
    createMock(input: MockCreation, requestId: string) {
      return request<MockSnapshot>('/interviews/mock', {
        method: 'POST', body: JSON.stringify(input),
        headers: { 'Idempotency-Key': requestId },
      })
    },
    readSession(id: string) {
      return request<{ sessionId: string; simulation: { progress: MockProgress } | null }>(session(id))
    },
    submitAnswer(id: string, turnId: string, answer: string) {
      return request<MockSnapshot & { acceptedTurnId: string; finish: MockFinish | null }>(`${session(id)}/turns`, {
        method: 'POST', body: JSON.stringify({ turnId, answer }),
      })
    },
    retryQuestion(id: string, afterTurnId: string | null) {
      return request<MockSnapshot>(`${session(id)}/turns/retry`, {
        method: 'POST', body: JSON.stringify({ afterTurnId }),
      })
    },
    finish(id: string) {
      return request<MockFinish>(`${session(id)}/finish`, { method: 'POST' })
    },
    previewPdf(file: File, signal?: AbortSignal) {
      const body = new FormData()
      body.set('file', file)
      return request<{ fileName: string; suggestedTitle: string | null; text: string }>('/resume-parses', {
        method: 'POST', body, signal,
      })
    },
  }
}
