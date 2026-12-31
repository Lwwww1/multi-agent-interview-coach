<script setup lang="ts">
import { ElButton, ElDialog } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type { Material, MaterialKind } from '../../data/demoWorkspace'
import { changeNickname, deleteMaterial, http, logout, readMaterial, refreshMaterials, workspaceProfile, writeMaterial } from '../../data/workspace'
import { errorMessage, usesHttp } from '../../data/source'

const tab = ref<MaterialKind>('resumes')
const entries = computed(() => workspaceProfile.value[tab.value])
const modalOpen = ref(false)
const mode = ref<'nickname' | 'edit' | 'preview' | 'delete'>('edit')
const current = ref<Material>()
const title = ref('')
const summary = ref('')
const error = ref('')
const signOutError = ref('')
const fileInput = ref<HTMLInputElement>()
const pdfUrl = ref('')
const loadingFile = ref(false)
const busy = ref(false)
const loadError = ref('')
let fileRequest: AbortController | undefined
onMounted(async () => {
  try { await refreshMaterials() } catch (cause) { loadError.value = errorMessage(cause, '资料加载失败。') }
})
let selection = 0
const isResume = computed(() => tab.value === 'resumes')
const modalTitle = computed(() => {
  if (mode.value === 'nickname') return '修改昵称'
  if (mode.value === 'delete') return '确认删除资料'
  if (mode.value === 'preview') return '简历预览'
  if (isResume.value) return current.value ? '编辑简历' : '新增简历'
  return current.value ? '编辑岗位' : '新增岗位'
})

function clearFile() {
  fileRequest?.abort()
  selection += 1
  if (pdfUrl.value) URL.revokeObjectURL(pdfUrl.value)
  pdfUrl.value = ''
  loadingFile.value = false
}

watch(modalOpen, open => { if (!open) clearFile() })
onUnmounted(clearFile)

async function show(next: typeof mode.value, item?: Material) {
  if (busy.value) return
  mode.value = next
  current.value = item
  title.value = next === 'nickname' ? workspaceProfile.value.nickname : item?.title ?? ''
  summary.value = item?.summary ?? ''
  error.value = ''
  modalOpen.value = true
  if (item && tab.value === 'resumes' && next !== 'delete' && usesHttp) {
    busy.value = true
    try {
      const stored = await readMaterial('resumes', item)
      if (modalOpen.value && current.value?.id === item.id) summary.value = stored.summary
    } catch (cause) { error.value = errorMessage(cause, '简历读取失败。') }
    finally { busy.value = false }
  }
}

async function importResume(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  clearFile()
  if (!file.size || !/\.(txt|pdf)$/i.test(file.name)) {
    error.value = '请选择非空的 PDF 或文本简历。'
    return
  }
  if (!title.value.trim()) title.value = file.name.replace(/\.(txt|pdf)$/i, '')
  error.value = ''
  if (/\.pdf$/i.test(file.name)) {
    pdfUrl.value = URL.createObjectURL(file)
    if (!usesHttp) return
  }
  const request = selection
  loadingFile.value = true
  try {
    fileRequest = new AbortController()
    const text = /\.pdf$/i.test(file.name) ? (await http.previewPdf(file, fileRequest.signal)).data.text : await file.text()
    if (request === selection) summary.value = text
  } catch (cause) {
    if (request === selection) error.value = errorMessage(cause, '读取正文失败。可以手动录入。')
  } finally {
    if (request === selection) loadingFile.value = false
  }
}

async function save() {
  if (loadingFile.value || busy.value) return
  const value = title.value.trim()
  if (!value) { error.value = mode.value === 'nickname' ? '请输入昵称。' : '请输入资料名称。'; return }
  if (mode.value !== 'nickname' && !summary.value.trim()) { error.value = '请输入或导入正文。'; return }
  busy.value = true
  error.value = ''
  try {
    if (mode.value === 'nickname') await changeNickname(value)
    else await writeMaterial(tab.value, value, summary.value, current.value?.id)
    modalOpen.value = false
  } catch (cause) { error.value = errorMessage(cause, '保存失败，请重试。') }
  finally { busy.value = false }
}

async function confirmRemoval() {
  if (!current.value || busy.value) return
  busy.value = true
  try {
    await deleteMaterial(tab.value, current.value.id)
    modalOpen.value = false
  } catch (cause) { error.value = errorMessage(cause, '删除失败。') }
  finally { busy.value = false }
}

async function signOut() {
  try { await logout(); window.location.assign('/login') }
  catch (cause) { signOutError.value = errorMessage(cause, '退出失败。') }
}
</script>

<template>
  <header class="profile-page-heading">
    <h1>个人资料</h1>
    <ElButton @click="signOut">退出登录</ElButton>
  </header>
  <p v-if="loadError" role="alert">{{ loadError }}</p>
  <p v-if="signOutError" class="profile-error" role="alert">{{ signOutError }}</p>
  <div class="profile-grid">
    <section class="profile-panel nickname-panel">
      <div class="nickname">
        <span aria-hidden="true" class="profile-avatar">{{ Array.from(workspaceProfile.nickname)[0] }}</span>
        <h2>{{ workspaceProfile.nickname }}</h2>
      </div>
      <ElButton @click="show('nickname')">修改昵称</ElButton>
    </section>

    <section class="profile-panel" aria-label="求职资料库">
      <header class="materials-heading">
        <div class="material-tabs" role="group" aria-label="资料类别">
          <button type="button" :aria-pressed="isResume" @click="tab = 'resumes'">我的简历</button>
          <button type="button" :aria-pressed="!isResume" @click="tab = 'jobs'">目标岗位</button>
        </div>
        <ElButton type="primary" @click="show('edit')">{{ isResume ? '新增简历' : '新增岗位' }}</ElButton>
      </header>
      <p v-if="!entries.length" class="profile-empty">{{ isResume ? '还没有保存的简历。' : '还没有保存的岗位。' }}</p>
      <ul v-else class="material-list">
        <li v-for="item in entries" :key="item.id">
          <div>
            <h3>{{ item.title }}</h3>
            <p>{{ item.summary }}</p>
          </div>
          <div class="material-actions">
            <ElButton v-if="isResume" link type="primary" :aria-label="`预览 ${item.title}`" @click="show('preview', item)">预览</ElButton>
            <ElButton link type="primary" :aria-label="`编辑 ${item.title}`" @click="show('edit', item)">编辑</ElButton>
            <ElButton link type="danger" :aria-label="`删除 ${item.title}`" @click="show('delete', item)">删除</ElButton>
          </div>
        </li>
      </ul>
    </section>
  </div>

  <ElDialog v-model="modalOpen" :title="modalTitle" width="min(94vw, 560px)" destroy-on-close>
    <div v-if="mode === 'preview'" class="resume-preview">
      <h3>{{ current?.title }}</h3>
      <p>{{ current?.summary }}</p>
    </div>
    <div v-else-if="mode === 'delete'">
      <p>删除「{{ current?.title }}」？已有面试保留建场时关联的资料名称。</p>
    </div>
    <form v-else id="profile-edit-form" class="profile-form" @submit.prevent="save">
      <label for="profile-title">{{ mode === 'nickname' ? '昵称' : isResume ? '简历名称' : '岗位名称' }}</label>
      <input id="profile-title" v-model="title" :maxlength="mode === 'nickname' ? 16 : 40" required />
      <template v-if="mode === 'edit'">
        <div v-if="isResume" class="resume-import">
          <input ref="fileInput" type="file" aria-label="导入简历文件" accept=".txt,.pdf,text/plain,application/pdf" hidden @change="importResume" />
          <ElButton @click="fileInput?.click()">导入 PDF 或文本</ElButton>
          <span v-if="loadingFile" role="status">正在读取文本…</span>
          <template v-if="pdfUrl">
            <a :href="pdfUrl" target="_blank" rel="noopener">在新标签预览 PDF</a>
            <small>核对 PDF 后，在下方录入要保存的简历正文。</small>
          </template>
        </div>
        <label for="profile-summary">{{ isResume ? '简历正文' : '岗位描述' }}</label>
        <textarea id="profile-summary" v-model="summary" rows="6" required />
      </template>
      <p v-if="error" class="profile-error" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <ElButton @click="modalOpen = false">{{ mode === 'preview' ? '关闭' : '取消' }}</ElButton>
      <ElButton v-if="mode === 'delete'" type="danger" @click="confirmRemoval">确认删除</ElButton>
      <ElButton v-else-if="mode !== 'preview'" type="primary" native-type="submit" form="profile-edit-form" :disabled="loadingFile">保存</ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
h1 { margin: 0; font-size: 28px; }
.profile-page-heading { display: flex; align-items: center; justify-content: space-between; max-width: 960px; gap: 10px; margin-bottom: 16px; }
h2, h3 { margin: 0; overflow-wrap: anywhere; }
h2 { font-size: 19px; }
h3 { font-size: 15px; }
.profile-grid { display: grid; gap: 15px; max-width: 960px; }
.profile-panel { min-width: 0; padding: 19px; border: 1px solid var(--line); border-radius: 15px; background: white; }
.nickname-panel, .nickname, .materials-heading, .material-list li, .material-actions { display: flex; align-items: center; gap: 10px; }
.nickname-panel, .materials-heading, .material-list li { justify-content: space-between; }
.profile-avatar { display: grid; place-items: center; flex: 0 0 42px; height: 42px; border-radius: 50%; color: var(--brand); background: #e7edff; font-weight: 700; }
.material-tabs { display: flex; gap: 5px; padding: 3px; border-radius: 9px; background: #eef1f7; }
.material-tabs button { border: 0; padding: 5px 10px; border-radius: 7px; background: transparent; font: inherit; color: var(--muted); cursor: pointer; }
.material-tabs button[aria-pressed="true"] { background: white; color: var(--brand); }
.material-list { list-style: none; margin: 14px 0 0; padding: 0; }
.material-list li { padding: 11px; border: 1px solid var(--line); border-radius: 8px; }
.material-list li + li { margin-top: 8px; }
.material-list li > div { min-width: 0; }
.material-list p, .profile-empty { color: var(--muted); font-size: 13px; margin: 3px 0 0; overflow-wrap: anywhere; white-space: pre-wrap; }
.material-actions :deep(.el-button + .el-button) { margin-left: 0; }
.profile-form { display: grid; gap: 7px; color: var(--ink); }
.profile-form label { font-weight: 650; }
.profile-form input:not([type="file"]), .profile-form textarea { width: 100%; padding: 6px 8px; border: 1px solid var(--line); border-radius: 8px; background: white; font: inherit; color: inherit; }
.resume-import { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 5px 0; }
.resume-import a { color: var(--brand); }
.resume-import small { color: var(--muted); }
.profile-error { color: #a82d36; margin: 0; }
.resume-preview p { white-space: pre-wrap; overflow-wrap: anywhere; }
@media (max-width: 500px) {
  h1 { font-size: 24px; }
  .profile-panel { padding: 12px; }
  .material-list li { align-items: start; flex-direction: column; }
  .material-tabs button { font-size: 13px; padding-inline: 6px; }
}
</style>
