import { computed, shallowRef } from 'vue'
import { activeMockAccount, authenticateMock, mockProfile, removeMaterial, saveMaterial, setNickname, signOutMock, type Material, type MaterialKind } from './demoWorkspace'
import { ApiFailure, createHttpInterviews } from './httpInterviews'
import type { User } from './apiTypes'
import { usesHttp } from './source'

export const http = createHttpInterviews()
const user = shallowRef<User>()
const materials = shallowRef<{ resumes: Material[]; jobs: Material[] }>({ resumes: [], jobs: [] })
let materialsRevision = 0
export const workspaceProfile = computed(() => usesHttp
  ? { nickname: user.value?.nickname ?? '', ...materials.value }
  : mockProfile.value)

export async function signedIn() {
  if (!usesHttp) return Boolean(activeMockAccount())
  try {
    user.value = (await http.currentUser()).data
    return true
  } catch (error) {
    if (error instanceof ApiFailure && error.status === 401) {
      user.value = undefined
      return false
    }
    throw error
  }
}

export async function signIn(name: string, password: string, register: boolean) {
  if (usesHttp) await http.authenticate(name, password, register)
  else {
    const failure = authenticateMock(name, password, register)
    if (failure) throw new Error(failure)
  }
}

export async function logout() {
  if (usesHttp) {
    await http.signOut()
    user.value = undefined
    materialsRevision++
    materials.value = { resumes: [], jobs: [] }
  } else if (!signOutMock()) throw new Error('当前浏览器无法更新演示登录状态。')
}

export async function refreshMaterials() {
  if (!usesHttp) return
  const revision = ++materialsRevision
  const [resumes, jobs] = await Promise.all([http.listResumes(), http.listJobs()])
  if (revision !== materialsRevision) return
  materials.value = {
    resumes: resumes.map(item => ({ id: item.resumeId, title: item.title, summary: '' })),
    jobs: jobs.map(item => ({ id: item.jobId, title: item.title, summary: item.description })),
  }
}

export async function readMaterial(kind: MaterialKind, value: Material): Promise<Material> {
  if (!usesHttp || kind === 'jobs') return value
  const { data } = await http.readResume(value.id)
  return { id: data.resumeId, title: data.title, summary: data.text }
}

export async function changeNickname(nickname: string) {
  if (usesHttp) user.value = (await http.setNickname(nickname)).data
  else setNickname(nickname)
}

export async function writeMaterial(kind: MaterialKind, title: string, summary: string, id?: string) {
  if (usesHttp) {
    const saved = kind === 'resumes' ? (await http.writeResume(title, summary, id)).data : (await http.writeJob(title, summary, id)).data
    const item = 'resumeId' in saved
      ? { id: saved.resumeId, title: saved.title, summary: saved.text }
      : { id: saved.jobId, title: saved.title, summary: saved.description }
    materialsRevision++
    materials.value = { ...materials.value, [kind]: [item, ...materials.value[kind].filter(row => row.id !== id && row.id !== item.id)] }
  } else if (!saveMaterial(kind, { title, summary }, id)) throw new Error('已有同名资料，请换一个名称。')
}

export async function deleteMaterial(kind: MaterialKind, id: string) {
  if (usesHttp) {
    await http.removeMaterial(kind, id)
    materialsRevision++
    materials.value = { ...materials.value, [kind]: materials.value[kind].filter(item => item.id !== id) }
  } else removeMaterial(kind, id)
}
