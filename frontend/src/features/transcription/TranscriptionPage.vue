<script setup lang="ts">
import { ArrowLeft, Clock, DocumentChecked, WarningFilled } from '@element-plus/icons-vue'
import { ElButton, ElProgress } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/progress/style/css'
import { computed, ref } from 'vue'
import { errorMessage, usesHttp } from '../../data/source'
import { http } from '../../data/workspace'
import { useResource } from '../../data/useResource'
import { RouterLink } from 'vue-router'
import {
  retryTranscription,
  segmentCount,
  transcriptionProgress,
  transcriptionSessions,
  useTranscriptionClock,
  type TranscriptionStage,
} from '../../data/demoWorkspace'

const props = defineProps<{ sessionId: string }>()
const now = useTranscriptionClock()
const demoSession = computed(() => transcriptionSessions.value.find(item => item.id === props.sessionId))
const remote = usesHttp ? useResource(() => props.sessionId, async id => {
  const { data: record } = await http.readSession(id)
  const task = !record.transcriptState && record.currentTaskId ? (await http.readTask(record.currentTaskId)).data : undefined
  return { record, task }
}, value => !value.record.transcriptState && value.task && (value.task.status === 'QUEUED' || value.task.status === 'RUNNING') ? 1500 : undefined) : undefined
const session = computed(() => {
  if (!usesHttp) return demoSession.value
  const record = remote?.value.value?.record
  const task = remote?.value.value?.task
  return record?.kind === 'REAL' ? { id: record.sessionId, title: record.title, createdAt: Date.parse(record.createdAt), mediaName: record.media?.fileName, duration: record.media?.durationMs == null ? undefined : record.media.durationMs / 1000, resume: record.resume?.title, job: record.job?.title, failure: task?.failure?.message } : undefined
})
const progress = computed(() => {
  if (!usesHttp) return demoSession.value && transcriptionProgress(demoSession.value, now.value)
  const value = remote?.value.value
  if (!value) return undefined
  const task = value.task
  const stage: TranscriptionStage = value.record.transcriptState || task?.status === 'SUCCEEDED' ? 'complete'
    : task?.status === 'FAILED' ? 'failed' : task?.stage === 'MERGE_TRANSCRIPT' ? 'merging'
      : task?.status === 'RUNNING' ? 'transcribing' : 'queued'
  return { stage, completed: task?.progress?.completed ?? 0 }
})
const total = computed(() => usesHttp ? remote?.value.value?.task?.progress?.total : segmentCount)
const error = ref('')
const busy = ref(false)
const loading = computed(() => remote?.loading.value)
const loadError = computed(() => remote?.error.value)
const canRetry = computed(() => !usesHttp || remote?.value.value?.task?.failure?.retryable)
async function retry() {
  if (!usesHttp) { retryTranscription(props.sessionId); return }
  const task = remote?.value.value?.task
  if (!task || busy.value) return
  busy.value = true
  error.value = ''
  try { await http.retryTask(task.taskId); await remote?.refresh() }
  catch (cause) { error.value = errorMessage(cause, '恢复转写失败。') }
  finally { busy.value = false }
}

const stageLabels: Record<TranscriptionStage, string> = {
  queued: '等待转写',
  transcribing: '正在转写音频',
  merging: '正在合并转写片段',
  complete: '转写完成',
  failed: '转写失败',
}

const descriptions: Record<TranscriptionStage, string> = {
  queued: '已创建面试场次，任务进入队列。',
  transcribing: '可以返回列表处理其他场次，稍后再回来查看进度。',
  merging: '正在整理带时间戳的片段。',
  complete: '逐字稿已准备好，这场面试的状态已更新为待校订。',
  failed: '重试会保留已完成的片段，继续处理剩余片段。',
}

const percent = computed(() => {
  const current = progress.value
  if (!current) return 0
  if (current.stage === 'complete') return 100
  if (current.stage === 'merging') return 95
  if (usesHttp) return remote?.value.value?.task?.progress?.percent ?? (total.value ? Math.round(current.completed / total.value * 100) : 0)
  return Math.round(current.completed / segmentCount * 100)
})

const dateFormatter = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium' })

function durationLabel(duration: number) {
  const seconds = Math.round(duration)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
</script>

<template>
  <RouterLink class="back-link" :to="{ name: 'interviews' }">
    <ArrowLeft aria-hidden="true" /> 返回我的面试
  </RouterLink>

  <p v-if="loadError || error" role="alert">{{ loadError || error }} <ElButton link @click="remote?.refresh()">重新加载</ElButton></p>
  <template v-if="session && progress">
    <h1>{{ session.title }}</h1>
    <div class="transcription-layout">
      <section class="progress-panel" aria-labelledby="stage-title">
        <div class="stage-heading" :class="progress.stage">
          <WarningFilled v-if="progress.stage === 'failed'" aria-hidden="true" />
          <DocumentChecked v-else-if="progress.stage === 'complete'" aria-hidden="true" />
          <Clock v-else aria-hidden="true" />
          <h2 id="stage-title" aria-live="polite">{{ stageLabels[progress.stage] }}</h2>
        </div>
        <p v-if="session.failure" class="failure-reason" role="alert">{{ session.failure }}</p>
        <p>{{ descriptions[progress.stage] }}</p>
        <ElProgress
          :percentage="percent"
          :status="progress.stage === 'failed' ? 'exception' : progress.stage === 'complete' ? 'success' : undefined"
          :stroke-width="10"
          aria-label="转写进度"
        />
        <div class="progress-meta">
          <span v-if="total && (!usesHttp || remote?.value.value?.task?.progress?.unit === 'SEGMENT')">已处理 {{ progress.completed }} / {{ total }} 段</span>
          <span v-if="!usesHttp">模拟转写</span>
        </div>
        <ElButton
          v-if="progress.stage === 'failed' && canRetry"
          :loading="busy"
          type="primary"
          @click="retry"
        >
          重试转写
        </ElButton>
        <RouterLink
          v-if="progress.stage === 'complete'"
          class="transcript-entry"
          :to="{ name: 'transcript', params: { sessionId: session.id } }"
        >
          查看逐字稿
        </RouterLink>
      </section>

      <section class="session-panel" aria-labelledby="session-heading">
        <h2 id="session-heading">场次信息</h2>
        <dl>
          <div><dt>面试类型</dt><dd>真实面试</dd></div>
          <div><dt>面试日期</dt><dd>{{ dateFormatter.format(session.createdAt) }}</dd></div>
          <div><dt>面试音视频</dt><dd>{{ session.mediaName }}</dd></div>
          <div v-if="session.duration"><dt>音视频时长</dt><dd>{{ durationLabel(session.duration) }}</dd></div>
          <div><dt>关联简历</dt><dd>{{ session.resume ?? '未关联' }}</dd></div>
          <div><dt>目标岗位</dt><dd>{{ session.job ?? '未指定' }}</dd></div>
        </dl>
      </section>
    </div>
  </template>

  <p v-else-if="loading" role="status">正在加载转写进度…</p>
  <h1 v-else-if="!loadError">找不到这场面试</h1>
</template>

<style scoped>
.back-link { display: inline-flex; align-items: center; gap: 6px; color: var(--brand); font-size: 13px; }
.back-link svg { width: 15px; height: 15px; }
h1 { margin: 12px 0 22px; font-size: 28px; overflow-wrap: anywhere; }
.transcription-layout { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 18px; align-items: start; }
.progress-panel, .session-panel { min-width: 0; padding: 25px; border-radius: 16px; border: 1px solid var(--line); background: white; }
.stage-heading { display: flex; align-items: center; gap: 9px; color: var(--brand); }
.stage-heading svg { width: 22px; height: 22px; flex: none; }
.stage-heading.failed, .failure-reason { color: #a82d36; }
.stage-heading.complete { color: #067056; }
h2 { margin: 0; font-size: 19px; }
.progress-panel p { margin: 9px 0 15px; }
.progress-panel p:not(.failure-reason), .progress-meta, dt { color: var(--muted); font-size: 13px; }
.progress-meta { display: flex; justify-content: space-between; gap: 8px; margin: 9px 0; }
.progress-panel :deep(.el-button) { margin-top: 10px; }
.transcript-entry { display: inline-block; margin-top: 10px; padding: 7px 13px; border-radius: 8px; color: white; background: var(--brand); font-size: 14px; }
.session-panel dl { display: grid; gap: 10px; margin: 12px 0 0; }
.session-panel dl div { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px; }
dd { margin: 0; font-size: 14px; text-align: right; overflow-wrap: anywhere; }

@media (max-width: 760px) {
  .transcription-layout { grid-template-columns: minmax(0, 1fr); }
  h1 { font-size: 24px; margin-bottom: 16px; }
  .progress-panel, .session-panel { padding: 17px; }
}
</style>
