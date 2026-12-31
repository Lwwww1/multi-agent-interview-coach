import { createFocusedPractice, createSimulation, createTranscription, mockProfile } from './demoWorkspace'
import type { OrdinaryMockDraft, RealInterviewDraft, ResumeChoice } from './interviewCommands'

function material(kind: 'resumes' | 'jobs', id?: string) {
  return id ? mockProfile.value[kind].find(item => item.id === id)?.title : undefined
}

function resumeName(choice?: ResumeChoice) {
  if (!choice) return undefined
  return 'file' in choice ? choice.file.name : material('resumes', choice.id)
}

export const interviewsData = {
  createReal({ file, resume, jobId, ...media }: RealInterviewDraft) {
    const title = resumeName(resume)
    const job = material('jobs', jobId)
    if ((resume && !title) || (jobId && !job)) return undefined
    return createTranscription({ ...media, resume: title, job }, file)
  },
  createOrdinaryMock(input: OrdinaryMockDraft) {
    const resume = resumeName(input.resume)
    const job = material('jobs', input.jobId)
    if (!resume || (input.jobId && !job)) return undefined
    return createSimulation({ resume, job, rounds: input.plannedRounds })
  },
  createFocusedMock: createFocusedPractice,
}
