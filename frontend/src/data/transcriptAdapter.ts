import { groupLines, type Speaker, type TranscriptLine } from './demoWorkspace'
import type { Role, SegmentRef, Transcript, TranscriptWrite } from './apiTypes'

const speakers: Record<Role, Speaker> = { INTERVIEWER: 'interviewer', CANDIDATE: 'candidate', UNKNOWN: 'unknown' }
const roles: Record<Speaker, Role> = { interviewer: 'INTERVIEWER', candidate: 'CANDIDATE', unknown: 'UNKNOWN' }

export function transcriptLines(transcript: Transcript): TranscriptLine[] {
  const starts = new Set(transcript.qas.map(qa => qa.segments[0]?.segmentId))
  return transcript.segments.map((segment, index) => ({
    id: index + 1, seconds: segment.startMs / 1000, original: segment.originalText, text: segment.text,
    speaker: speakers[segment.role], startsGroup: starts.has(segment.id),
  }))
}

export function transcriptWrite(transcript: Transcript, lines: TranscriptLine[]): TranscriptWrite {
  const original = transcriptLines(transcript)
  const segments = lines.map(line => ({
    id: transcript.segments[line.id - 1].id,
    role: roles[line.speaker],
    usage: transcript.segments[line.id - 1].usage,
    text: line.text,
  }))
  const byId = new Map(segments.map(segment => [segment.id, segment]))
  const previousParts = new Map(transcript.qas.flatMap(qa => qa.segments.map(part => [part.segmentId, part.part] as const)))
  const segmentRef = (id: string, index: number): SegmentRef => {
    const role = byId.get(id)?.role
    return { segmentId: id, order: index + 1, part: role === 'INTERVIEWER' ? 'QUESTION'
      : role === 'CANDIDATE' ? 'ANSWER' : previousParts.get(id) ?? 'ANSWER' }
  }
  const changedGroups = lines.some((line, index) => line.startsGroup !== original[index].startsGroup)
  const byStart = new Map(transcript.qas.map(qa => [qa.segments[0]?.segmentId, qa]))
  const groups = changedGroups
    ? groupLines(lines).map(group => {
      const ids = group.map(line => segments[line.id - 1]).filter(segment => segment.usage === 'QA').map(segment => segment.id)
      const old = byStart.get(ids[0])
      return { ids, id: old?.id ?? null, parentQaId: old?.parentQaId }
    }).filter(group => group.ids.length)
    : transcript.qas.map(qa => ({ id: qa.id, parentQaId: qa.parentQaId, ids: qa.segments.map(part => part.segmentId) }))
  const refs = new Map(groups.flatMap((group, index) => group.id ? [[group.id, 'q-' + (index + 1)] as const] : []))
  return {
    segments,
    qas: groups.map((group, index) => ({
      ref: 'q-' + (index + 1), id: group.id ?? undefined,
      parentRef: group.parentQaId ? refs.get(group.parentQaId) ?? null : null,
      segments: group.ids.map(segmentRef),
    })),
  }
}
