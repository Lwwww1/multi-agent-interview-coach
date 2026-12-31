<script setup lang="ts">
import { DocumentAdd, Files, Headset, UploadFilled } from '@element-plus/icons-vue'
import { ElButton, ElDialog } from 'element-plus'
import { computed, ref, watch } from 'vue'
import { workspaceProfile } from '../../data/workspace'
import { usesHttp } from '../../data/source'
import { inspectInterviewMedia } from './media'
import type { RealInterviewDraft, ResumeChoice } from '../../data/interviewCommands'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{ pending: boolean; submitError: string }>()
const emit = defineEmits<{ submit: [input: RealInterviewDraft] }>()
const mediaInput = ref<HTMLInputElement>()
const resumeInput = ref<HTMLInputElement>()
const media = ref<Pick<RealInterviewDraft, 'title' | 'mediaName' | 'duration'>>()
let selectedMediaFile: File | undefined
const checkingMedia = ref(false)
const mediaError = ref('')
const resumeError = ref('')
const resume = ref<ResumeChoice>()
const resumeLabel = computed(() => {
  const choice = resume.value
  return choice && ('file' in choice ? choice.file.name : workspaceProfile.value.resumes.find(item => item.id === choice.id)?.title)
})
const job = ref('')
const choosingResume = ref(false)
const savedResumes = computed(() => workspaceProfile.value.resumes)
const jobs = computed(() => workspaceProfile.value.jobs)
let inspection: AbortController | undefined

function cancelInspection() {
  inspection?.abort()
  inspection = undefined
  checkingMedia.value = false
}

watch(open, (visible) => {
  if (visible) return
  cancelInspection()
  media.value = undefined
  selectedMediaFile = undefined
  mediaError.value = ''
  resumeError.value = ''
  resume.value = undefined
  job.value = ''
  choosingResume.value = false
})

async function selectMedia(file?: File) {
  if (!file) return
  cancelInspection()
  const controller = new AbortController()
  inspection = controller
  checkingMedia.value = true
  mediaError.value = ''

  try {
    const duration = await inspectInterviewMedia(file, controller.signal)
    if (inspection !== controller) return
    selectedMediaFile = file
    media.value = {
      title: file.name.replace(/\.[^.]+$/, '') || file.name,
      mediaName: file.name,
      duration: Number.isFinite(duration) ? duration : undefined,
    }
  } catch (error) {
    if (inspection !== controller) return
    mediaError.value = error instanceof Error ? error.message : '无法读取这个音视频。'
  } finally {
    if (inspection === controller) cancelInspection()
  }
}

function selectFromInput(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  void selectMedia(file)
}

function useSample() {
  cancelInspection()
  mediaError.value = ''
  selectedMediaFile = undefined
  media.value = { title: '后端开发 · 项目面试', mediaName: '示例录音.wav', duration: 108 }
}

function attachResume(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  if (file.size === 0 || !/\.(pdf|txt)$/i.test(file.name)) {
    resumeError.value = '请选择非空的 PDF 或文本简历。'
    return
  }
  resumeError.value = ''
  resume.value = { file }
  choosingResume.value = false
}

function useSavedResume(id: string) {
  resume.value = { id }
  resumeError.value = ''
  choosingResume.value = false
}

function clearMedia() {
  cancelInspection()
  selectedMediaFile = undefined
  media.value = undefined
}

function submit() {
  if (checkingMedia.value || props.pending) return
  if (!media.value) {
    mediaError.value = usesHttp ? '请先选择面试音视频。' : '请先选择面试音视频，或使用示例录音。'
    return
  }
  emit('submit', {
    ...media.value,
    resume: resume.value,
    jobId: job.value || undefined,
    file: selectedMediaFile,
  })
}
</script>

<template>
  <ElDialog
    v-model="open" :close-on-click-modal="!pending" :close-on-press-escape="!pending" :show-close="!pending"
    title="上传真实面试"
    width="min(94vw, 540px)"
    class="real-setup-dialog"
    align-center
    destroy-on-close
  >
    <form id="real-interview-form" class="setup-form" @submit.prevent="submit">
      <section aria-labelledby="media-heading">
        <h3 id="media-heading">面试音视频</h3>
        <input
          ref="mediaInput"
          type="file"
          accept="audio/*,video/*,.m4a,.mkv"
          aria-label="面试音视频文件"
          hidden
          @change="selectFromInput"
        />
        <div v-if="media" class="file-summary">
          <Headset aria-hidden="true" />
          <span>{{ media.mediaName }}</span>
          <ElButton link type="primary" @click="clearMedia">移除</ElButton>
        </div>
        <template v-else>
          <button
            class="media-picker"
            type="button"
            @click="mediaInput?.click()"
            @dragover.prevent
            @drop.prevent="selectMedia($event.dataTransfer?.files[0])"
          >
            <UploadFilled aria-hidden="true" />
            <strong>{{ checkingMedia ? '正在检查音视频…' : '点击选择音频或视频' }}</strong>
            <span>{{ usesHttp ? '文件先在本机检查，确认后提交转写' : '文件仅在本机检查，转写结果为示例' }}</span>
          </button>
          <div v-if="!usesHttp" class="sample-choice"><ElButton link type="primary" @click="useSample">使用示例录音体验</ElButton></div>
        </template>
        <p v-if="mediaError || submitError" class="form-error" role="alert">{{ mediaError || submitError }}</p>
      </section>

      <section aria-labelledby="resume-heading">
        <h3 id="resume-heading">关联简历 <small>选填</small></h3>
        <input
          ref="resumeInput"
          type="file"
          accept=".pdf,.txt,application/pdf,text/plain"
          aria-label="简历文件"
          hidden
          @change="attachResume"
        />
        <div v-if="resume" class="file-summary">
          <Files aria-hidden="true" />
          <span>{{ resumeLabel }}</span>
          <ElButton link type="primary" @click="resume = undefined">清除</ElButton>
        </div>
        <div class="resume-options">
          <button type="button" @click="resumeInput?.click()">
            <DocumentAdd aria-hidden="true" /><span><strong>上传新简历</strong><small>PDF 或文本</small></span>
          </button>
          <button type="button" :aria-expanded="choosingResume" @click="choosingResume = !choosingResume">
            <Files aria-hidden="true" /><span><strong>选择已有简历</strong><small>{{ savedResumes.length }} 份可选</small></span>
          </button>
        </div>
        <ul v-if="choosingResume" class="saved-resumes">
          <li v-for="item in savedResumes" :key="item.id">
            <button type="button" @click="useSavedResume(item.id)">{{ item.title }}</button>
          </li>
        </ul>
        <p v-if="choosingResume && !savedResumes.length" class="resume-empty">暂无已保存的简历，可以上传新简历或仅使用音视频。</p>
        <p v-if="resumeError" class="form-error" role="alert">{{ resumeError }}</p>
      </section>

      <div class="job-field">
        <label for="real-interview-job">目标岗位 <small>选填</small></label>
        <select id="real-interview-job" v-model="job">
          <option value="">不指定岗位</option>
          <option v-for="item in jobs" :key="item.id" :value="item.id">{{ item.title }}</option>
        </select>
      </div>
    </form>

    <template #footer>
      <ElButton :disabled="pending" @click="open = false">取消</ElButton>
      <ElButton type="primary" native-type="submit" :loading="pending" form="real-interview-form" :disabled="checkingMedia">
        开始转写
      </ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.setup-form { display: grid; gap: 20px; color: var(--ink); }
.setup-form h3 { margin: 0 0 9px; font-size: 15px; }
.setup-form h3 small, .job-field small { font-weight: 400; color: var(--muted); }
.media-picker {
  display: grid;
  justify-items: center;
  gap: 5px;
  width: 100%;
  padding: 18px 10px;
  border: 1px dashed #a9bafd;
  border-radius: 11px;
  background: #f5f7fe;
  color: var(--brand);
  font: inherit;
  cursor: pointer;
}
.media-picker svg { width: 27px; height: 27px; }
.media-picker span { font-size: 12px; color: var(--muted); }
.sample-choice { display: flex; justify-content: center; margin-top: 8px; }
.file-summary { display: flex; align-items: center; gap: 10px; padding: 11px; margin-bottom: 8px; border: 1px solid var(--line); border-radius: 9px; }
.file-summary svg, .resume-options svg { width: 18px; height: 18px; color: var(--brand); flex: none; }
.file-summary span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.form-error { margin: 8px 0 0; color: #a82d36; font-size: 13px; }
.resume-options { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.resume-options button, .saved-resumes button, .job-field select {
  border: 1px solid var(--line);
  border-radius: 9px;
  background: white;
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.resume-options button { display: flex; gap: 8px; align-items: center; padding: 11px; }
.resume-options button:hover, .saved-resumes button:hover { background: #eef3ff; }
.resume-options small { display: block; color: var(--muted); }
.saved-resumes { display: grid; gap: 5px; list-style: none; padding: 0; margin: 6px 0 0; }
.saved-resumes button { width: 100%; padding: 7px 10px; }
.resume-empty { color: var(--muted); font-size: 13px; }
.job-field label { display: block; margin-bottom: 7px; font-weight: 650; }
.job-field select { width: 100%; padding: 8px 10px; }

@media (max-width: 390px) {
  .resume-options button { padding-inline: 7px; font-size: 12px; }
}
</style>

<style>
.real-setup-dialog {
  --el-dialog-border-radius: 16px;
  max-height: calc(100dvh - 24px);
  overflow: auto;
}
.real-setup-dialog .el-dialog__title { font-weight: 700; }
</style>
