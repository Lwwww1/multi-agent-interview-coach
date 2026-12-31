<script setup lang="ts">
import { ElButton, ElDialog, ElInput } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import 'element-plus/es/components/input/style/css'
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { http } from '../../data/workspace'
import { usesHttp, errorMessage } from '../../data/source'
import { mediaUrl } from '../../data/httpInterviews'
import { useResource } from '../../data/useResource'
import { transcriptLines, transcriptWrite } from '../../data/transcriptAdapter'
import { mockInterviews } from '../../data/demoWorkspace'
import { getLocalInterviewMedia, transcriptionProgress, transcriptionSessions } from '../../data/demoWorkspace'
import TranscriptAudio from './TranscriptAudio.vue'
import { formatTimestamp, getDraft, groupLines, saveDraft, speakerLabels, validationError, type Speaker, type TranscriptLine } from '../../data/demoWorkspace'

const props = defineProps<{ sessionId: string }>()
const route = useRoute()
const returnQuery = computed(() => route.query.portrait === 'insights'
  ? { from: 'insights', period: route.query.period, topic: route.query.topic, source: route.query.source }
  : {})
const task = computed(() => transcriptionSessions.value.find(item => item.id === props.sessionId))
const record = computed(() => mockInterviews.find(item =>
  item.id === props.sessionId && item.kind === 'real' && (item.status === 'draft' || item.status === 'complete'),
))
const remote = usesHttp ? useResource(() => props.sessionId, async id => {
  const [record, transcript] = await Promise.all([http.readSession(id), http.readTranscript(id)])
  return { record: record.data, transcript: transcript.data, etag: transcript.etag }
}) : undefined
const remoteValue = computed(() => remote?.value.value)
const loadError = computed(() => remote?.error.value)
const loading = computed(() => remote?.loading.value)
const available = computed(() => usesHttp ? !!remoteValue.value : !!record.value || !!(task.value && transcriptionProgress(task.value, Date.now()).stage === 'complete'))
const title = computed(() => usesHttp ? remoteValue.value?.record.title : task.value?.title ?? record.value?.title)
const file = computed(() => {
  if (!usesHttp) return getLocalInterviewMedia(props.sessionId)
  const media = remoteValue.value?.record.media
  return media?.playbackAvailable ? mediaUrl(media.mediaId) : undefined
})
const audio = ref<InstanceType<typeof TranscriptAudio>>()

const lines = shallowRef<TranscriptLine[]>([])
const undoStack = shallowRef<TranscriptLine[][]>([])
const redoStack = shallowRef<TranscriptLine[][]>([])
const locked = ref(false)
const notice = ref('')
const error = ref('')
const confirming = ref(false)
const busy = ref(false)
const etag = ref<string | null>(null)
const sourceTranscript = computed(() => remoteValue.value?.transcript)
const activeLine = ref<number>()
const editId = ref<number>()
const editText = ref('')
const adjustId = ref<number>()
const adjusting = ref(false)
const showTime = ref(true)
const searching = ref(false)
const search = ref('')
const playingLine = ref<number>()
const groups = computed(() => groupLines(lines.value))
const characterCount = computed(() => lines.value.reduce((total, line) => total + line.text.length, 0))
const matches = computed(() => {
  const term = search.value.trim().toLocaleLowerCase()
  return term ? lines.value.filter(line => line.text.toLocaleLowerCase().includes(term)) : []
})
const adjustedGroup = computed(() => groups.value.findIndex(group => group.some(line => line.id === adjustId.value)))
const adjustedLine = computed(() => lines.value.find(line => line.id === adjustId.value))

watch(() => props.sessionId, id => {
  const draft = usesHttp ? undefined : getDraft(id, task.value?.duration)
  lines.value = draft?.lines ?? []
  locked.value = draft?.locked || (!usesHttp && record.value?.status === 'complete')
  undoStack.value = []
  redoStack.value = []
  activeLine.value = undefined
  editId.value = undefined
  adjustId.value = undefined
  adjusting.value = false
  searching.value = false
  search.value = ''
  showTime.value = true
  playingLine.value = undefined
  confirming.value = false
  notice.value = ''
  error.value = ''
}, { immediate: true })

watch(remoteValue, value => {
  if (!value) return
  etag.value = value.etag
  lines.value = transcriptLines(value.transcript)
  locked.value = value.transcript.state === 'LOCKED'
})

watch([locked, () => route.query.line], async () => {
  const sourceIndex = sourceTranscript.value?.segments.findIndex(segment => segment.id === route.query.line) ?? -1
  const id = usesHttp ? sourceIndex + 1 : Number(route.query.line)
  if (!locked.value || !lines.value.some(line => line.id === id)) return
  await nextTick()
  locate(id)
}, { immediate: true })

function changeLine(id: number, changes: Partial<Pick<TranscriptLine, 'text' | 'speaker' | 'startsGroup'>>) {
  if (locked.value || busy.value) return
  undoStack.value = [...undoStack.value.slice(-49), lines.value]
  redoStack.value = []
  lines.value = lines.value.map(line => line.id === id ? { ...line, ...changes } : line)
  error.value = ''
  notice.value = '有未保存的校订'
}

function undo() {
  const previous = undoStack.value.at(-1)
  if (locked.value || !previous) return
  redoStack.value = [...redoStack.value, lines.value]
  undoStack.value = undoStack.value.slice(0, -1)
  lines.value = previous
  notice.value = '已撤销，有未保存的校订'
  error.value = ''
}

function redo() {
  const next = redoStack.value.at(-1)
  if (locked.value || !next) return
  undoStack.value = [...undoStack.value, lines.value]
  redoStack.value = redoStack.value.slice(0, -1)
  lines.value = next
  notice.value = '已重做，有未保存的校订'
  error.value = ''
}

async function edit(line: TranscriptLine) {
  if (locked.value || editId.value !== undefined) return
  editId.value = line.id
  editText.value = line.text
  await nextTick()
  document.getElementById(`edit-${line.id}`)?.focus()
}

function applyEdit() {
  const line = lines.value.find(item => item.id === editId.value)
  if (line && line.text !== editText.value) changeLine(line.id, { text: editText.value })
  editId.value = undefined
}

function changeSpeaker(line: TranscriptLine, event: Event) {
  const speaker = (event.target as HTMLSelectElement).value as Speaker
  changeLine(line.id, { speaker })
}

function showAdjustment(line: TranscriptLine) {
  adjustId.value = line.id
  adjusting.value = true
}

function adjust(id: number, startsGroup: boolean) {
  changeLine(id, { startsGroup })
  adjusting.value = false
}

function locate(id: number) {
  activeLine.value = id
  document.getElementById(`line-${id}`)?.scrollIntoView({ block: 'nearest' })
}

function nextMatch() {
  if (!matches.value.length) return
  const position = matches.value.findIndex(line => line.id === activeLine.value)
  locate(matches.value[(position + 1) % matches.value.length].id)
}

function seek(line: TranscriptLine) {
  locate(line.id)
  audio.value?.seek(line.seconds)
}

function syncPlayback(seconds: number) {
  playingLine.value = lines.value.filter(line => line.seconds <= seconds).at(-1)?.id
}

async function copyTranscript() {
  try {
    await navigator.clipboard.writeText(lines.value.map(line =>
      `${showTime.value ? formatTimestamp(line.seconds) + ' ' : ''}${speakerLabels[line.speaker]}　${line.text}`,
    ).join('\n\n'))
    notice.value = '已复制逐字稿'
  } catch {
    error.value = '无法访问剪贴板，请选择正文后复制。'
  }
}

function validate() {
  if (locked.value) return false
  applyEdit()
  error.value = validationError(lines.value)
  return !error.value
}

async function persist(confirm: boolean) {
  if (busy.value || locked.value) return
  if (usesHttp) {
    const transcript = sourceTranscript.value
    const tag = etag.value
    if (!transcript || !tag) { error.value = '逐字稿版本缺失，请重新加载。'; return }
    applyEdit()
    const id = props.sessionId
    busy.value = true
    error.value = ''
    try {
      const payload = transcriptWrite(transcript, lines.value)
      if (confirm) {
        await http.confirmTranscript(id, payload, tag)
        if (id !== props.sessionId) return
        locked.value = true
      } else {
        const saved = await http.saveTranscript(id, payload, tag)
        if (id !== props.sessionId) return
        etag.value = saved.etag
        if (remote?.value.value) remote.value.value = { ...remote.value.value, transcript: saved.data, etag: saved.etag }
      }
      undoStack.value = []
      redoStack.value = []
      confirming.value = false
      notice.value = confirm ? '已确认，逐字稿现在只读。' : '已保存校订'
    } catch (cause) { if (id === props.sessionId) error.value = errorMessage(cause, '保存失败，请重试。') }
    finally { busy.value = false }
    return
  }
  if (!validate()) return
  if (!saveDraft(props.sessionId, { lines: lines.value, locked: confirm })) {
    error.value = '未能保存。请检查浏览器存储，或重新打开场次。'
    return
  }
  locked.value = confirm
  confirming.value = false
  notice.value = confirm ? '已确认，逐字稿现在只读。' : '已保存校订'
}
</script>

<template>
  <div class="transcript-page">
    <RouterLink class="transcript-back" :to="{ name: 'interviews' }">‹ 返回我的面试</RouterLink>
    <p v-if="loading" role="status">正在加载逐字稿…</p>
    <p v-else-if="loadError" role="alert">{{ loadError }} <ElButton link @click="remote?.refresh()">重新加载</ElButton></p>
    <h1 v-else-if="!available">这场面试暂无逐字稿</h1>
    <template v-else>
      <header class="transcript-header">
        <div>
          <h1>{{ title }}</h1>
          <p>{{ usesHttp ? "逐字稿" : "示例逐字稿" }} · {{ characterCount }} 字 · {{ groups.length }} 组问答<span v-if="locked"> · 已确认，只读</span></p>
        </div>
        <div v-if="!locked" class="transcript-actions">
          <ElButton :loading="busy" @click="persist(false)">保存校订</ElButton>
          <ElButton type="primary" :disabled="busy" @click="(usesHttp || validate()) && (confirming = true)">确认并评审</ElButton>
        </div>
        <RouterLink v-else class="transcript-back" :to="{ name: 'review', params: { sessionId }, query: returnQuery }">
          {{ route.query.from === 'review' ? '返回复盘报告' : '查看复盘报告' }}
        </RouterLink>
      </header>

      <p v-if="notice" class="transcript-notice" role="status">{{ notice }}</p>
      <p v-if="error" class="transcript-error" role="alert">{{ error }}</p>

      <section class="transcript-card" aria-label="逐字稿正文">
        <div class="transcript-toolbar">
          <template v-if="!locked">
            <ElButton text :disabled="!undoStack.length || editId !== undefined" @click="undo">撤销</ElButton>
            <ElButton text :disabled="!redoStack.length || editId !== undefined" @click="redo">重做</ElButton>
          </template>
          <div class="toolbar-tail">
            <ElButton text :aria-expanded="searching" @click="searching = !searching; if (!searching) search = ''">查找</ElButton>
            <ElButton text :aria-pressed="showTime" @click="showTime = !showTime">时间戳</ElButton>
            <ElButton text @click="copyTranscript">复制全文</ElButton>
          </div>
        </div>
        <div v-if="searching" class="transcript-search">
          <ElInput v-model="search" type="search" placeholder="查找逐字稿" aria-label="查找逐字稿" @keyup.enter="nextMatch" />
          <ElButton :disabled="!matches.length" @click="nextMatch">下一处（{{ matches.length }}）</ElButton>
        </div>
        <TranscriptAudio v-if="file" :key="sessionId" ref="audio" :file="file" @position="syncPlayback" />
        <div class="transcript-document">
          <section v-for="(group, groupIndex) in groups" :key="group[0].id" class="qa-group" :aria-label="`问答 ${groupIndex + 1}`">
            <div v-for="line in group" :id="`line-${line.id}`" :key="line.id" class="transcript-line"
              :class="{ matched: matches.includes(line), focused: activeLine === line.id || playingLine === line.id }">
              <div class="line-meta">
                <span class="speaker" :class="line.speaker">
                  <select v-if="!locked" :value="line.speaker" :aria-label="`发言 ${line.id} 的角色`" @change="changeSpeaker(line, $event)">
                    <option value="interviewer">面试官</option>
                    <option value="candidate">候选人</option>
                    <option v-if="usesHttp" value="unknown">待确认</option>
                  </select>
                  <span v-else>{{ speakerLabels[line.speaker] }}</span>
                </span>
                <button v-if="showTime" type="button" class="line-time" :aria-label="`定位 ${formatTimestamp(line.seconds)} 的发言`" @click="seek(line)">
                  {{ formatTimestamp(line.seconds) }}
                </button>
                <button v-if="!locked" type="button" class="line-menu" :aria-label="`调整发言 ${line.id} 的问答`" @click="showAdjustment(line)">···</button>
              </div>
              <template v-if="editId === line.id">
                <textarea :id="`edit-${line.id}`" v-model="editText" rows="3" aria-label="校订发言" @keydown.esc="editId = undefined" @keydown.ctrl.enter="applyEdit" />
                <div class="line-edit-actions">
                  <ElButton text @click="editId = undefined">取消</ElButton>
                  <ElButton type="primary" @click="applyEdit">应用修改</ElButton>
                </div>
              </template>
              <p v-else-if="locked" class="line-text">{{ line.text }}</p>
              <button v-else type="button" class="line-text editable-line" :aria-label="`校订发言 ${line.id}`" @click="edit(line)">{{ line.text || '空白发言' }}</button>
            </div>
          </section>
        </div>
      </section>

      <ElDialog v-model="adjusting" title="调整问答" width="min(94vw, 535px)">
        <template v-if="adjustedLine && adjustedGroup >= 0">
          <p>第 {{ adjustedGroup + 1 }} 组，选中发言 {{ adjustedLine.id }}</p>
          <ol class="adjust-lines">
            <li v-for="line in groups[adjustedGroup]" :key="line.id" :class="{ selected: line.id === adjustId }">
              {{ speakerLabels[line.speaker] }}　{{ line.text }}
            </li>
          </ol>
          <div class="adjust-actions">
            <ElButton :disabled="adjustedGroup === 0" @click="adjust(groups[adjustedGroup][0].id, false)">与上一组合并</ElButton>
            <ElButton :disabled="adjustedGroup === groups.length - 1" @click="adjust(groups[adjustedGroup + 1][0].id, false)">与下一组合并</ElButton>
            <ElButton :disabled="adjustedLine.startsGroup" @click="adjust(adjustedLine.id, true)">从此发言拆分</ElButton>
          </div>
        </template>
      </ElDialog>

      <ElDialog v-model="confirming" title="确认提交逐字稿" width="min(94vw, 450px)">
        <p>确认后会保存当前校订结果，文字、角色和问答划分进入只读状态。</p>
        <p v-if="error" role="alert">{{ error }}</p>
        <template #footer>
          <ElButton @click="confirming = false">继续校订</ElButton>
          <ElButton type="primary" :loading="busy" @click="persist(true)">确认提交</ElButton>
        </template>
      </ElDialog>
    </template>
  </div>
</template>

<style scoped src="./transcript.css"></style>
