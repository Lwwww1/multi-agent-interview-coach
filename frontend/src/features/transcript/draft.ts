import { mockAccountStorageKey } from '../auth/mockAuth'

export type Speaker = 'interviewer' | 'candidate' | 'unknown'

export interface TranscriptLine {
  id: number
  seconds: number
  original: string
  text: string
  speaker: Speaker
  startsGroup: boolean
}

interface TranscriptDraft {
  lines: TranscriptLine[]
  locked: boolean
}

export const speakerLabels: Record<Speaker, string> = { interviewer: '面试官', candidate: '候选人', unknown: '待确认' }

const examples = [
  ['我们先聊聊你简历里的电商项目。你负责哪一部分？可以介绍一下当时遇到的性能问题吗？', '我主要负责商品详情和库存查询。最初每次打开详情页都要查三张表，平时没什么问题，但一到促销，很多人同时点开同一件商品，数据库连接很快就用完了。'],
  ['你怎么确定瓶颈出在数据库，而不是其他服务？', '我先看了接口的调用链，发现大部分时间都花在商品查询上。再去看慢查询日志，发现相同的商品详情被反复读取。后来我们把变化较少的商品信息放进 Redis，库存还是查数据库。'],
  ['那商家修改商品信息后，用户怎么才能看到最新的内容？', '写入时先更新数据库，事务提交后再删除对应的缓存。下一次请求读不到缓存，就从数据库取最新数据，再写回缓存。'],
  ['说说你是怎么验证优化效果的。', '我们用同一批商品和相同的并发量做了两轮压测，分别记录响应时间和数据库连接数。上线后看请求日志和缓存命中率。'],
  ['如果缓存删除失败了，你会怎么做？', '我会记录失败的缓存键，通过消息队列重试。连续失败时发告警，方便排查。'],
] as const

function createLines(duration?: number): TranscriptLine[] {
  return examples.flatMap(([question, answer], index) => [question, answer].map((original, offset) => {
    const seconds = index * 36 + offset * 7
    return {
      id: index * 2 + offset + 1,
      seconds: duration ? seconds * Math.min(1, duration / 180) : seconds,
      original,
      text: original,
      speaker: offset ? 'candidate' : 'interviewer',
      startsGroup: offset === 0,
    }
  }))
}

function storageKey(id: string) {
  return mockAccountStorageKey(`echo.mock-transcript.v1.${id}`)
}

function storedDraft(id: string): TranscriptDraft | undefined {
  try {
    const value = sessionStorage.getItem(storageKey(id))
    if (!value) return
    const draft = JSON.parse(value) as TranscriptDraft
    if (Array.isArray(draft.lines) && draft.lines.length && typeof draft.locked === 'boolean') return draft
  } catch {
    // Keep the mock transcript usable when session storage is unavailable.
  }
}

export function getDraft(id: string, duration?: number): TranscriptDraft {
  return storedDraft(id) ?? { lines: createLines(duration), locked: false }
}

export function isTranscriptLocked(id: string) {
  return storedDraft(id)?.locked === true
}

export function saveDraft(id: string, draft: TranscriptDraft) {
  if (isTranscriptLocked(id)) return false
  try {
    sessionStorage.setItem(storageKey(id), JSON.stringify(draft))
    return true
  } catch {
    return false
  }
}

export function groupLines(lines: TranscriptLine[]) {
  const groups: TranscriptLine[][] = []
  for (const line of lines) {
    if (!groups.length || line.startsGroup) groups.push([])
    groups.at(-1)?.push(line)
  }
  return groups
}

export function validationError(lines: TranscriptLine[]) {
  if (lines.some(line => !line.text.trim())) return '还有空白发言，请补全后再保存。'
  const invalid = groupLines(lines).findIndex(group =>
    group[0].speaker !== 'interviewer' || !group.some(line => line.speaker === 'candidate'),
  )
  return invalid < 0 ? '' : `第 ${invalid + 1} 组问答需要以面试官提问开始，并包含候选人回答。`
}

export function formatTimestamp(seconds: number) {
  const whole = Math.floor(seconds)
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`
}
