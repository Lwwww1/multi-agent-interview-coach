<script setup lang="ts">
import { ArrowRight, ChatDotSquare, Microphone, Plus, Search, Upload, VideoPlay } from '@element-plus/icons-vue'
import { ElButton, ElConfigProvider, ElDialog, ElInput, ElPagination } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import 'element-plus/es/components/input/style/css'
import 'element-plus/es/components/pagination/style/css'
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import MockInterviewSetup from '../simulation/MockInterviewSetup.vue'
import { simulationListItem, simulationSessions } from '../../data/demoWorkspace'
import { interviewListItem, interviewsData } from '../../data/interviews'
import { useCreation } from '../../data/useCreation'
import { useResource } from '../../data/useResource'
import { errorMessage, usesHttp } from '../../data/source'
import { http, refreshMaterials } from '../../data/workspace'
import type { OrdinaryMockDraft, RealInterviewDraft } from '../../data/interviewCommands'
import { isTranscriptLocked } from '../../data/demoWorkspace'
import RealInterviewSetup from '../transcription/RealInterviewSetup.vue'
import {
  toInterviewListItem,
  transcriptionSessions,
  useTranscriptionClock,
} from '../../data/demoWorkspace'
import heroArt from './hero-art.svg'
import { kindLabels, statusLabels, type InterviewKind, type InterviewListItem } from './interviews'
import { mockInterviews } from '../../data/demoWorkspace'

type InterviewFilter = 'all' | InterviewKind

const filters: { value: InterviewFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'real', label: kindLabels.real },
  { value: 'mock', label: kindLabels.mock },
]
const pageSize = 5
const filter = ref<InterviewFilter>('all')
const search = ref('')
const page = ref(1)
const setupOpen = ref(false)
const simulationSetupOpen = ref(false)
const detailOpen = ref(false)
const selectedInterview = ref<InterviewListItem>()
const router = useRouter()
const now = useTranscriptionClock()

const interviews = computed(() => [
  ...mockInterviews,
  ...simulationSessions.value.map(simulationListItem),
  ...transcriptionSessions.value.map((session) => toInterviewListItem(session, now.value)),
].map((interview): InterviewListItem => interview.status === 'draft' && isTranscriptLocked(interview.id)
  ? { ...interview, status: 'confirmed' }
  : interview).sort((first, second) => second.date.getTime() - first.date.getTime()))
const remoteQuery = computed(() => {
  const query = new URLSearchParams({ page: String(page.value), pageSize: String(pageSize) })
  if (filter.value !== 'all') query.set('kind', filter.value.toUpperCase())
  if (search.value.trim()) query.set('search', search.value.trim())
  return query
})
const remote = usesHttp ? useResource(remoteQuery, async query => (await http.listInterviews(query)).data) : undefined
const listError = computed(() => remote?.error.value)
const loadingList = computed(() => remote?.loading.value)
const materialsError = ref('')
onMounted(async () => {
  try { await refreshMaterials() } catch (cause) { materialsError.value = errorMessage(cause, '资料加载失败。') }
})
const latestMockInterview = computed(() => (usesHttp ? visibleInterviews.value : interviews.value).find(interview => interview.status === 'in-progress'))
const progress = computed(() => latestMockInterview.value?.roundProgress)

const filteredInterviews = computed(() => {
  const keyword = search.value.trim().toLocaleLowerCase()
  return interviews.value.filter((interview) =>
    (filter.value === 'all' || interview.kind === filter.value) &&
    interview.title.toLocaleLowerCase().includes(keyword),
  )
})
const interviewCount = computed(() => usesHttp ? remote?.value.value?.total ?? 0 : filteredInterviews.value.length)
const visibleInterviews = computed(() => {
  if (usesHttp) return (remote?.value.value?.items ?? []).map(interviewListItem)
  const start = (page.value - 1) * pageSize
  return filteredInterviews.value.slice(start, start + pageSize)
})

watch([filter, search], () => {
  page.value = 1
})

const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function formatDate(date: Date) {
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)

  if (date.toDateString() === today.toDateString()) return '今天'
  if (date.toDateString() === yesterday.toDateString()) return '昨天'
  return dateFormatter.format(date)
}

function openDetails(interview: InterviewListItem) {
  if (interview.status === 'confirmed' || interview.status === 'complete') {
    void router.push({ name: 'review', params: { sessionId: interview.id } })
    return
  }
  if (interview.status === 'draft') {
    void router.push({ name: 'transcript', params: { sessionId: interview.id } })
    return
  }
  if (interview.simulationId) {
    void router.push({ name: 'simulation', params: { sessionId: interview.simulationId } })
    return
  }
  if (interview.transcriptionId) {
    void router.push({ name: 'transcription', params: { sessionId: interview.transcriptionId } })
    return
  }
  selectedInterview.value = interview
  detailOpen.value = true
}

const resumeIdentity = (resume?: RealInterviewDraft['resume']) => resume && ('id' in resume ? resume.id : resume.file)
const realAttempt = useCreation(interviewsData.createReal, input => [input.file, input.title, resumeIdentity(input.resume), input.jobId])
const mockAttempt = useCreation(interviewsData.createOrdinaryMock, input => [resumeIdentity(input.resume), input.jobId, input.plannedRounds])
const { pending: realPending, error: realError } = realAttempt
const { pending: mockPending, error: mockError } = mockAttempt
watch(setupOpen, open => { if (!open) realAttempt.reset() })
watch(simulationSetupOpen, open => { if (!open) mockAttempt.reset() })

async function startTranscription(input: RealInterviewDraft) {
  const sessionId = await realAttempt.submit(input)
  if (sessionId) {
    setupOpen.value = false
    void router.push({ name: 'transcription', params: { sessionId } })
  }
}

async function startMockInterview(input: OrdinaryMockDraft) {
  const sessionId = await mockAttempt.submit(input)
  if (sessionId) {
    simulationSetupOpen.value = false
    void router.push({ name: 'simulation', params: { sessionId } })
  }
}

function recordAction(interview: InterviewListItem) {
  if (interview.status === 'draft') return '去校订'
  if (interview.status === 'confirmed' || interview.status === 'complete') return '查看报告'
  if (interview.simulationId) return interview.status === 'ended' ? '查看摘要' : '继续模拟'
  return interview.transcriptionId ? '查看进度' : '查看场次'
}

function clearFilters() {
  filter.value = 'all'
  search.value = ''
}
</script>

<template>
  <ElConfigProvider :locale="zhCn">
    <div class="page-title">
      <h1>我的面试</h1>
      <p v-if="listError || materialsError" role="alert">{{ listError || materialsError }} <ElButton v-if="listError" link @click="remote?.refresh()">重新加载</ElButton></p>
      <p v-else-if="loadingList" role="status">正在加载面试记录…</p>
      <div class="page-actions" aria-label="新建面试">
        <ElButton :icon="Upload" @click="setupOpen = true">上传面试</ElButton>
        <ElButton type="primary" :icon="Plus" @click="simulationSetupOpen = true">开始模拟</ElButton>
      </div>
    </div>

    <section v-if="latestMockInterview && progress" class="resume-hero" aria-labelledby="latest-interview-title">
      <img class="hero-art" :src="heroArt" alt="" />
      <div class="hero-content">
        <p class="hero-label"><VideoPlay aria-hidden="true" /> 继续上次模拟</p>
        <h2 id="latest-interview-title">{{ latestMockInterview.title }}</h2>
        <p class="hero-progress">已完成 {{ progress.answered }} / {{ progress.planned }} 轮 · {{ progress.topic }}</p>
        <ElButton type="primary" @click="openDetails(latestMockInterview)">
          继续模拟 <ArrowRight class="action-icon" aria-hidden="true" />
        </ElButton>
      </div>
    </section>

    <section class="interview-card" aria-labelledby="records-title">
      <div class="records-toolbar">
        <h2 id="records-title">面试记录 <span>{{ interviews.length }}</span></h2>
        <div class="record-controls">
          <div class="record-filters" role="group" aria-label="面试类型">
            <button
              v-for="option in filters"
              :key="option.value"
              type="button"
              :aria-pressed="filter === option.value"
              @click="filter = option.value"
            >
              {{ option.label }}
            </button>
          </div>
          <ElInput
            v-model="search"
            class="record-search"
            type="search"
            clearable
            :prefix-icon="Search"
            aria-label="搜索面试名称"
            placeholder="搜索面试名称"
          />
        </div>
      </div>

      <table class="record-table" aria-labelledby="records-title">
        <thead>
          <tr>
            <th scope="col">面试名称</th>
            <th scope="col">关联简历</th>
            <th scope="col">面试日期</th>
            <th scope="col">状态</th>
            <th scope="col">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="interview in visibleInterviews" :key="interview.id">
            <td class="record-name">
              <div class="name-cell">
                <span class="record-icon" :class="interview.kind" aria-hidden="true">
                  <Microphone v-if="interview.kind === 'real'" />
                  <ChatDotSquare v-else />
                </span>
                <div><strong>{{ interview.title }}</strong><span>{{ kindLabels[interview.kind] }}</span></div>
              </div>
            </td>
            <td class="record-resume">{{ interview.resume ?? '未关联' }}</td>
            <td class="record-date">
              <time :datetime="dateFormatter.format(interview.date)" :title="dateFormatter.format(interview.date)">
                {{ formatDate(interview.date) }}
              </time>
            </td>
            <td class="record-status">
              <span class="status-pill" :class="interview.status">{{ statusLabels[interview.status] }}</span>
            </td>
            <td class="record-action">
              <ElButton
                link
                type="primary"
                :aria-label="`${recordAction(interview)} ${interview.title}`"
                @click="openDetails(interview)"
              >
                {{ recordAction(interview) }}
                <ArrowRight class="action-icon" aria-hidden="true" />
              </ElButton>
            </td>
          </tr>
          <tr v-if="!visibleInterviews.length" class="empty-row">
            <td colspan="5">
              <p>没有找到匹配的面试记录</p>
              <ElButton link type="primary" @click="clearFilters">清除筛选</ElButton>
            </td>
          </tr>
        </tbody>
      </table>

      <footer class="records-footer">
        <span aria-live="polite">共 {{ interviewCount }} 条记录</span>
        <ElPagination
          v-if="interviewCount > pageSize"
          v-model:current-page="page"
          :page-size="pageSize"
          :total="interviewCount"
          layout="prev, pager, next"
          aria-label="面试记录分页"
        />
      </footer>
    </section>

    <RealInterviewSetup v-model="setupOpen" :pending="realPending" :submit-error="realError" @submit="startTranscription" />
    <MockInterviewSetup v-model="simulationSetupOpen" :pending="mockPending" :submit-error="mockError" @submit="startMockInterview" />

    <ElDialog v-model="detailOpen" title="场次摘要" width="min(92vw, 500px)" destroy-on-close>
      <div v-if="selectedInterview" class="interview-detail">
        <h3>{{ selectedInterview.title }}</h3>
        <dl>
          <div><dt>面试类型</dt><dd>{{ kindLabels[selectedInterview.kind] }}</dd></div>
          <div><dt>面试日期</dt><dd>{{ dateFormatter.format(selectedInterview.date) }}</dd></div>
          <div><dt>关联简历</dt><dd>{{ selectedInterview.resume ?? '未关联' }}</dd></div>
          <div><dt>当前状态</dt><dd>{{ statusLabels[selectedInterview.status] }}</dd></div>
          <template v-if="selectedInterview.roundProgress">
            <div>
              <dt>模拟进度</dt>
              <dd>{{ selectedInterview.roundProgress.answered }} / {{ selectedInterview.roundProgress.planned }} 轮</dd>
            </div>
            <div><dt>训练重点</dt><dd>{{ selectedInterview.roundProgress.topic }}</dd></div>
          </template>
        </dl>
        <p v-if="selectedInterview.note" class="detail-note">{{ selectedInterview.note }}</p>
      </div>
      <template #footer>
        <ElButton type="primary" @click="detailOpen = false">关闭</ElButton>
      </template>
    </ElDialog>
  </ElConfigProvider>
</template>

<style scoped src="./interviews.css"></style>
