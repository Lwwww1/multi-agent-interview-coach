import { computed, ref } from 'vue'
import { activeMockAccount, mockAccountStorageKey } from '../auth/mockAuth'

export type MaterialKind = 'resumes' | 'jobs'

export interface Material {
  id: string
  title: string
  summary: string
}

interface MockProfile {
  nickname: string
  resumes: Material[]
  jobs: Material[]
}

const key = mockAccountStorageKey('echo.mock-profile.v1')
const example: MockProfile = {
  nickname: '体验用户',
  resumes: [
    { id: 'java-resume', title: 'Java 后端开发简历', summary: '校园交易平台 · 订单接口、库存与 Redis 缓存。' },
    { id: 'frontend-resume', title: '前端开发简历', summary: '课程管理平台 · Vue 3 页面、选课交互与性能优化。' },
  ],
  jobs: [
    { id: 'java-job', title: 'Java 后端开发', summary: '负责业务接口、缓存设计、数据库与性能优化。' },
    { id: 'frontend-job', title: '前端开发', summary: '负责交互开发、组件设计与页面性能优化。' },
  ],
}

function restore(): MockProfile {
  try {
    const raw = sessionStorage.getItem(key)
    if (raw) {
      const parsed = JSON.parse(raw) as MockProfile
      if (typeof parsed.nickname === 'string' && Array.isArray(parsed.resumes) && Array.isArray(parsed.jobs)) return parsed
    }
  } catch {
    // Keep mock materials available when browser storage is blocked.
  }
  return { ...example, nickname: activeMockAccount()?.name ?? example.nickname }
}

export const mockProfile = ref(restore())
export const mockResumes = computed(() => mockProfile.value.resumes)
export const mockJobs = computed(() => mockProfile.value.jobs.map(item => item.title))

function persist() {
  try {
    sessionStorage.setItem(key, JSON.stringify(mockProfile.value))
  } catch {
    // The current page can still use changes in memory.
  }
}

export function setNickname(nickname: string) {
  mockProfile.value.nickname = nickname.trim()
  persist()
}

export function saveMaterial(kind: MaterialKind, values: Pick<Material, 'title' | 'summary'>, id?: string) {
  const entries = mockProfile.value[kind]
  const title = values.title.trim()
  const summary = values.summary.trim()
  if (entries.some(item => item.id !== id && item.title.toLocaleLowerCase() === title.toLocaleLowerCase())) return false

  const existing = entries.find(item => item.id === id)
  if (existing) {
    Object.assign(existing, { title, summary })
  } else {
    entries.unshift({ id: crypto.randomUUID(), title, summary })
  }
  persist()
  return true
}

export function removeMaterial(kind: MaterialKind, id: string) {
  mockProfile.value[kind] = mockProfile.value[kind].filter(item => item.id !== id)
  persist()
}
