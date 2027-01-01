export type ResumeChoice = { id: string } | { file: File }

export interface RealInterviewDraft {
  title: string
  mediaName: string
  duration?: number
  file?: File
  resume?: ResumeChoice
  jobId?: string
}

export interface OrdinaryMockDraft {
  resume: ResumeChoice
  jobId?: string
}

export interface MockCreationRequest {
  resumeId: string
  jobId?: string
  problemId?: never
}

export type MockCreation = MockCreationRequest | {
  problemId: string
  resumeId?: never
  jobId?: never
}

export function realUpload(file: File, materials: { resumeId?: string; jobId?: string }) {
  const form = new FormData()
  form.set('file', file)
  if (materials.resumeId) form.set('resumeId', materials.resumeId)
  if (materials.jobId) form.set('jobId', materials.jobId)
  return form
}
