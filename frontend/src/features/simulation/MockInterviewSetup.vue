<script setup lang="ts">
import { ElButton, ElDialog } from 'element-plus'
import { computed, ref, watch } from 'vue'
import { workspaceProfile } from '../../data/workspace'
import { usesHttp } from '../../data/source'
import { defaultRounds, minimumRounds } from '../../data/demoWorkspace'
import type { OrdinaryMockDraft, ResumeChoice } from '../../data/interviewCommands'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{ pending: boolean; submitError: string }>()
const emit = defineEmits<{ submit: [input: OrdinaryMockDraft] }>()
const resumeInput = ref<HTMLInputElement>()
const savedResume = ref('')
const localResume = ref<File>()
const job = ref('')
const rounds = ref<number | string>(defaultRounds)
const error = ref('')
const resume = computed<ResumeChoice | undefined>(() => {
  if (localResume.value) return { file: localResume.value }
  return savedResume.value ? { id: savedResume.value } : undefined
})
const summary = computed(() => workspaceProfile.value.resumes.find(item => item.id === savedResume.value)?.summary)

watch(open, visible => {
  if (visible) return
  savedResume.value = ''
  localResume.value = undefined
  job.value = ''
  rounds.value = defaultRounds
  error.value = ''
})

function chooseFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!file.size || !/\.(pdf|txt)$/i.test(file.name)) {
    error.value = '请选择非空的 PDF 或文本简历。'
    return
  }
  localResume.value = file
  savedResume.value = ''
  error.value = ''
}

function changeResume() {
  localResume.value = undefined
  error.value = ''
}

function start() {
  if (props.pending) return
  error.value = ''
  if (!resume.value) {
    error.value = '请先选择一份简历，或上传新的简历。'
    return
  }
  const planned = Number(rounds.value)
  if (!Number.isSafeInteger(planned) || planned < minimumRounds) {
    error.value = `模拟面试至少需要计划 ${minimumRounds} 轮。`
    return
  }
  emit('submit', { resume: resume.value, jobId: job.value || undefined, plannedRounds: planned })
}
</script>

<template>
  <ElDialog v-model="open" :close-on-click-modal="!pending" :close-on-press-escape="!pending" :show-close="!pending" title="设置模拟面试" width="min(94vw, 540px)" align-center destroy-on-close>
    <form id="mock-interview-form" class="simulation-settings" novalidate @submit.prevent="start">
      <div>
        <label for="mock-resume">选择已有简历 <small>必选一份</small></label>
        <div class="resume-options">
          <select id="mock-resume" v-model="savedResume" @change="changeResume">
            <option value="">选择一份简历</option>
            <option v-for="item in workspaceProfile.resumes" :key="item.id" :value="item.id">{{ item.title }}</option>
          </select>
          <ElButton native-type="button" @click="resumeInput?.click()">上传新简历</ElButton>
          <input ref="resumeInput" type="file" accept=".pdf,.txt,application/pdf,text/plain" aria-label="上传模拟面试简历" hidden @change="chooseFile" />
        </div>
        <p v-if="localResume" class="selected-resume">已选择 {{ localResume.name }} <ElButton link type="primary" @click="localResume = undefined">清除</ElButton></p>
        <p v-else-if="summary" class="selected-resume">{{ summary }}</p>
        <p v-else-if="!workspaceProfile.resumes.length" class="selected-resume">暂无已保存的简历，可以上传新简历。</p>
      </div>
      <div>
        <label for="mock-job">目标岗位 <small>选填</small></label>
        <select id="mock-job" v-model="job">
          <option value="">不指定岗位</option>
          <option v-for="item in workspaceProfile.jobs" :key="item.id" :value="item.id">{{ item.title }}</option>
        </select>
      </div>
      <div>
        <label for="mock-rounds">计划轮数</label>
        <input id="mock-rounds" v-model.number="rounds" type="number" :min="minimumRounds" step="1" />
      </div>
      <p v-if="error || submitError" class="settings-error" role="alert">{{ error || submitError }}</p>
    </form>
    <template #footer>
      <ElButton :disabled="pending" @click="open = false">取消</ElButton>
      <ElButton type="primary" native-type="submit" :loading="pending" form="mock-interview-form">开始文字模拟</ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.simulation-settings { display: grid; gap: 17px; color: var(--ink); }
.simulation-settings label { display: block; font-weight: 650; margin-bottom: 6px; }
.simulation-settings small { color: var(--muted); font-weight: 400; }
.simulation-settings select, .simulation-settings input[type="number"] { width: 100%; min-height: 35px; padding: 5px 8px; border: 1px solid var(--line); background: white; border-radius: 8px; font: inherit; color: inherit; }
.resume-options { display: flex; gap: 7px; align-items: center; }
.resume-options select { flex: 1; min-width: 0; }
.selected-resume { color: var(--muted); margin: 6px 0 0; overflow-wrap: anywhere; font-size: 13px; }
.settings-error { color: #a82d36; margin: 0; }
</style>
