<script setup lang="ts">
import { ElButton, ElDialog, ElProgress } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import 'element-plus/es/components/progress/style/css'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { mockInterviews } from '../../data/demoWorkspace'
import { simulationSessions, summarizeSimulation } from '../../data/demoWorkspace'
import { getLocalInterviewMedia, transcriptionSessions } from '../../data/demoWorkspace'
import { formatTimestamp, getDraft, groupLines } from '../../data/demoWorkspace'
import { usesHttp, errorMessage } from '../../data/source'
import { http } from '../../data/workspace'
import { mediaUrl } from '../../data/httpInterviews'
import { dimensionLabel } from '../../data/display'
import { useResource } from '../../data/useResource'
import TranscriptAudio from '../transcript/TranscriptAudio.vue'

interface Evidence {
  lineId?: number | string
  mediaId?: string
  seconds?: number
  turn: number
  question: string
  answer: string
}

const props = defineProps<{ sessionId: string }>()
const route = useRoute()
const fromInsights = computed(() => route.query.from === 'insights')
const insightFilters = computed(() => ({ period: route.query.period, topic: route.query.topic, source: route.query.source }))
const remote = usesHttp ? useResource(() => props.sessionId, async id => {
  const { data: record } = await http.readSession(id)
  const runId = record.activeReportRunId ?? record.formalRunId
  const run = runId ? (await http.readReview(runId)).data : undefined
  return { record, run }
}, record => record.run?.executionStatus === 'QUEUED' || record.run?.executionStatus === 'RUNNING' ||
  (!record.run && record.record.status === 'REVIEWING') ? 1500 : undefined) : undefined
const remoteRecord = computed(() => remote?.value.value?.record)
const reviewRun = computed(() => remote?.value.value?.run)
const report = computed(() => reviewRun.value?.report)
const loadError = computed(() => remote?.error.value)
const loading = computed(() => remote?.loading.value)
const reviewPending = computed(() => reviewRun.value?.executionStatus === 'QUEUED' || reviewRun.value?.executionStatus === 'RUNNING' || (!reviewRun.value && remoteRecord.value?.status === 'REVIEWING'))
const retrying = ref(false)
const reviewError = ref('')
const evidenceError = ref('')
const loadingEvidence = ref(false)
let evidenceRequest = 0
const task = computed(() => transcriptionSessions.value.find(item => item.id === props.sessionId))
const example = computed(() => mockInterviews.find(item => item.id === props.sessionId))
const simulation = computed(() => simulationSessions.value.find(item => item.id === props.sessionId))
const practice = computed(() => simulation.value?.practice)
const simulationResult = computed(() => simulation.value && summarizeSimulation(simulation.value))
const draft = computed(() => getDraft(props.sessionId, task.value?.duration))
const available = computed(() => usesHttp ? !!report.value : example.value?.status === 'complete'
  || (draft.value.locked && !!(task.value || example.value))
  || (!!simulation.value?.endedAt && !!simulationResult.value?.answered.length))
const real = computed(() => usesHttp ? remoteRecord.value?.kind === 'REAL' : !simulation.value && example.value?.kind !== 'mock')
const isPractice = computed(() => usesHttp ? Boolean(remoteRecord.value?.simulation?.plan.problemId) : Boolean(practice.value))
const interviewType = computed(() => real.value ? '真实面试' : isPractice.value ? '针对性练习' : '模拟面试')
const interviewName = computed(() => usesHttp ? remoteRecord.value?.title : task.value?.title ?? simulation.value?.title ?? example.value?.title)
const interviewDate = computed(() => new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium' })
  .format(usesHttp ? Date.parse(remoteRecord.value?.createdAt ?? new Date().toISOString()) : task.value?.createdAt ?? simulation.value?.createdAt ?? example.value?.date))
const file = computed(() => usesHttp ? (selectedEvidence.value?.mediaId ? mediaUrl(selectedEvidence.value.mediaId) : undefined) : getLocalInterviewMedia(props.sessionId))
const job = computed(() => usesHttp ? remoteRecord.value?.job?.title : task.value?.job ?? simulation.value?.job)
const resume = computed(() => usesHttp ? remoteRecord.value?.resume?.title : task.value?.resume ?? simulation.value?.resume ?? example.value?.resume)
const questions = computed(() => real.value ? groupLines(draft.value.lines) : [])
const simulatedTurns: Evidence[] = [
  { turn: 1, question: '请介绍你优化课程列表加载的过程。', answer: '我先用性能面板测量渲染时间，然后将长列表改成虚拟滚动，并记录了优化前后的首屏耗时。' },
  { turn: 2, question: '你如何验证虚拟滚动在不同设备上都有效？', answer: '我在桌面和手机上使用同一份数据测试，不过还没有比较不同网络条件下的结果。' },
]
const mockTraining = computed(() => simulation.value && simulationResult.value
  ? { answered: simulationResult.value.answered.length, planned: simulation.value.rounds, followUps: simulationResult.value.followUps, qualified: simulationResult.value.qualified }
  : { answered: 5, planned: 5, followUps: 2, qualified: true })

const evidence = computed<Evidence[]>(() => {
  if (simulationResult.value) return simulationResult.value.answered.map(turn => ({
    turn: turn.number,
    question: turn.question,
    answer: turn.answer ?? '',
  }))
  if (!real.value) return simulatedTurns
  return questions.value.flatMap((group, index) => {
    const question = group.find(line => line.speaker === 'interviewer')
    const answer = group.find(line => line.speaker === 'candidate')
    if (!question || !answer) return []
    return [{ lineId: answer.id, seconds: answer.seconds, turn: index + 1, question: question.text, answer: answer.text }]
  })
})

const dimensions = computed(() => usesHttp ? (report.value?.summary ?? []).map(item => ({ label: dimensionLabel(item.dimension), score: item.mean })) : [
  { label: '内容相关性', score: 4.25 },
  { label: '结构完整性', score: 3.5 },
  { label: '技术深度', score: 3.75 },
  { label: '表达清晰度', score: 4.25 },
  { label: '岗位匹配度', score: job.value ? 4 : null },
])
const selectedEvidence = ref<Evidence>()
const evidenceOpen = ref(false)
const audio = ref<InstanceType<typeof TranscriptAudio>>()

watch(() => props.sessionId, () => {
  evidenceRequest++
  reviewError.value = ''
  evidenceOpen.value = false
  selectedEvidence.value = undefined
})

watch([() => props.sessionId, () => route.query.evidence, () => report.value], () => {
  if (!fromInsights.value || !available.value || typeof route.query.evidence !== 'string') return
  if (usesHttp) { void openServerEvidence(route.query.evidence); return }
  const id = Number(route.query.evidence)
  const item = evidence.value.find(candidate => (real.value ? candidate.lineId : candidate.turn) === id)
  if (item) openEvidence(item)
}, { immediate: true })

function openEvidence(item: Evidence) {
  selectedEvidence.value = item
  evidenceOpen.value = true
}

function evidenceLabel(item: Evidence) {
  return item.seconds === undefined ? `第 ${item.turn} 轮原答` : `原答 ${formatTimestamp(item.seconds)}`
}

async function openServerEvidence(id: string) {
  const run = reviewRun.value
  if (!run?.report) return
  const request = ++evidenceRequest
  selectedEvidence.value = undefined
  evidenceError.value = ''
  loadingEvidence.value = true
  evidenceOpen.value = true
  try {
    const { data } = await http.readEvidence(run.runId, id)
    if (request !== evidenceRequest) return
    selectedEvidence.value = { lineId: data.segmentId ?? undefined, mediaId: data.mediaAvailable ? data.mediaId ?? undefined : undefined,
      seconds: data.startMs == null ? undefined : data.startMs / 1000, turn: data.roundNumber ?? 0, question: data.question, answer: data.answer }
  } catch (cause) { if (request === evidenceRequest) evidenceError.value = errorMessage(cause, '证据读取失败。') }
  finally { if (request === evidenceRequest) loadingEvidence.value = false }
}

async function retryReview() {
  const run = reviewRun.value
  if (!run || retrying.value) return
  retrying.value = true
  reviewError.value = ''
  try { await http.retryTask(run.taskId); await remote?.refresh() }
  catch (cause) { reviewError.value = errorMessage(cause, '重试评审失败。') }
  finally { retrying.value = false }
}

function transcriptQuery(line?: number | string) {
  return {
    from: 'review',
    line: line === undefined ? undefined : String(line),
    ...(fromInsights.value ? { ...insightFilters.value, portrait: 'insights' } : {}),
  }
}
</script>

<template>
  <RouterLink v-if="fromInsights || isPractice" class="report-back" :to="{ name: 'insights', query: insightFilters }">‹ 返回能力画像</RouterLink>
  <RouterLink v-else class="report-back" :to="{ name: 'interviews' }">‹ 返回我的面试</RouterLink>
  <p v-if="loadError || reviewError" role="alert">{{ loadError || reviewError }} <ElButton v-if="loadError" link @click="remote?.refresh()">重新加载</ElButton></p>
  <p v-if="reviewPending || loading && !available" role="status">正在生成复盘报告…</p>
  <div v-else-if="reviewRun?.executionStatus === 'FAILED'"><h1>评审失败</h1><ElButton :loading="retrying" @click="retryReview">重试评审</ElButton></div>
  <h1 v-else-if="!available">这场面试暂无复盘报告</h1>
  <template v-else>
    <header class="report-header">
      <div>
        <h1>复盘报告</h1>
        <p><template v-if="!isPractice">{{ interviewType }} · </template>{{ interviewName }} · {{ interviewDate }}</p>
      </div>
      <RouterLink v-if="real" class="report-link" :to="{ name: 'transcript', params: { sessionId }, query: transcriptQuery() }">
        查看逐字稿
      </RouterLink>
    </header>

    <div class="report-layout">
      <article class="report-panel narrative" aria-labelledby="review-heading">
        <header>
          <div>
            <h2 id="review-heading">整场面试评价</h2>
            <p v-if="report">已评审 {{ report.answerCount }} 道回答</p>
            <p v-else>{{ real ? `${questions.length} 组问答` : `${mockTraining.answered} / ${mockTraining.planned} 轮 · ${mockTraining.followUps} 次有效追问` }}</p>
          </div>
          <span v-if="!usesHttp" class="sample-label">示例评审</span>
        </header>

        <template v-if="report">
          <p v-for="(paragraph, index) in report.narrative" :key="index">
            {{ paragraph.text }}
            <button v-for="id in paragraph.evidenceIds" :key="id" type="button" class="evidence-link" @click="openServerEvidence(id)">查看原答</button>
          </p>
        </template>
        <template v-else-if="real">
          <p>这场面试围绕项目经历和技术取舍展开。回答能跟随主问题与追问推进，介绍做法时也可以更明确地区分团队方案和自己负责的部分。</p>
          <p>
            介绍项目时，可以沿着<strong>问题、个人职责、行动和结果</strong>的顺序组织。先说清楚具体任务，让后续技术细节有明确背景。
            <button v-if="evidence[0]" type="button" class="evidence-link" @click="openEvidence(evidence[0])">{{ evidenceLabel(evidence[0]) }}</button>
          </p>
          <p>
            回答技术追问时，建议交代如何定位问题、考虑过哪些方案，以及是什么约束决定了最终选择。
            <button v-if="evidence[1]" type="button" class="evidence-link" @click="openEvidence(evidence[1])">{{ evidenceLabel(evidence[1]) }}</button>
            说明效果时，优先用同一测试条件下的前后数据支撑结论。
            <button v-if="evidence[3]" type="button" class="evidence-link" @click="openEvidence(evidence[3])">{{ evidenceLabel(evidence[3]) }}</button>
          </p>
          <p>下次练习时，可以任选一段项目经历，先用一分钟讲清楚自己的任务和结果，再准备一条技术取舍与一条可复查的验证数据。</p>
        </template>
        <template v-else-if="practice">
          <p>本场针对性练习已归档 {{ mockTraining.answered }} 轮回答。{{ practice.check }}</p>
          <p>
            <button v-for="item in evidence" :key="item.turn" type="button" class="evidence-link" @click="openEvidence(item)">{{ evidenceLabel(item) }}</button>
          </p>
        </template>
        <template v-else-if="simulation">
          <p>本场文字模拟已归档 {{ mockTraining.answered }} 轮回答，其中 {{ mockTraining.followUps }} 次有效追问。下面的示例建议用于回看作答过程。</p>
          <p>介绍项目时，可以先说清<strong>背景、个人职责和交付结果</strong>。接着用一个具体例子支撑结论。 <button v-if="evidence[0]" type="button" class="evidence-link" @click="openEvidence(evidence[0])">{{ evidenceLabel(evidence[0]) }}</button></p>
          <p>回看后续回答时，可以核对自己是否说明了技术取舍和验证条件。 <button v-if="evidence[1]" type="button" class="evidence-link" @click="openEvidence(evidence[1])">{{ evidenceLabel(evidence[1]) }}</button></p>
        </template>
        <template v-else>
          <p>这场文字模拟围绕页面性能优化展开。回答能说明<strong>先测量、再优化、最后验证</strong>的思路，适合继续练习如何用数据说明改进幅度。</p>
          <p>描述虚拟滚动方案时，可以补充列表规模、测量工具和优化前后的差值。 <button type="button" class="evidence-link" @click="openEvidence(simulatedTurns[0])">{{ evidenceLabel(simulatedTurns[0]) }}</button></p>
          <p>面对跨设备追问时，可以把设备、网络和数据规模分别作为测试条件，并说明目前已经验证了哪些组合。 <button type="button" class="evidence-link" @click="openEvidence(simulatedTurns[1])">{{ evidenceLabel(simulatedTurns[1]) }}</button></p>
        </template>
        <footer v-if="!usesHttp">评分和评价使用 mock 数据。点击原答可以核对问答记录。</footer>
      </article>

      <div class="report-side">
        <section class="report-panel" aria-labelledby="dimensions-heading">
          <header><h2 id="dimensions-heading">五维表现</h2><small>满分 5 分</small></header>
          <ul class="dimension-list">
            <li v-for="item in dimensions" :key="item.label">
              <span>{{ item.label }}</span>
              <ElProgress v-if="item.score !== null" :percentage="item.score * 20" :show-text="false" :stroke-width="7" :aria-label="item.label" />
              <span v-else class="unscored">未评分</span>
              <strong>{{ item.score === null ? '—' : item.score.toFixed(2) }}</strong>
            </li>
          </ul>
          <small v-if="!job">未指定岗位，岗位匹配度不计分。</small>
        </section>

        <details class="report-panel session-details">
          <summary>场次信息</summary>
          <dl>
            <div><dt>面试类型</dt><dd>{{ interviewType }}</dd></div>
            <div><dt>关联简历</dt><dd>{{ resume ?? '未关联' }}</dd></div>
            <div><dt>目标岗位</dt><dd>{{ job ?? '未指定' }}</dd></div>
            <div v-if="!real"><dt>训练完成情况</dt><dd>{{ (usesHttp ? remoteRecord?.simulation?.progress.qualified : mockTraining.qualified) ? "已达标" : "未达标" }}<template v-if="!usesHttp">（示例）</template></dd></div>
          </dl>
        </details>
      </div>
    </div>

    <ElDialog v-model="evidenceOpen" title="原答证据" width="min(94vw, 560px)" destroy-on-close>
      <p v-if="loadingEvidence" role="status">正在读取原答…</p>
      <p v-if="evidenceError" role="alert">{{ evidenceError }}</p>
      <div v-if="selectedEvidence" class="evidence-detail">
        <p><strong>提问</strong>{{ selectedEvidence.question }}</p>
        <p><strong>原答</strong>{{ selectedEvidence.answer }}</p>
        <TranscriptAudio v-if="file && selectedEvidence.seconds !== undefined" ref="audio" :key="selectedEvidence.lineId" :file="file" />
        <ElButton v-if="file && selectedEvidence.seconds !== undefined" link type="primary" @click="audio?.seek(selectedEvidence.seconds)">
          回听 {{ formatTimestamp(selectedEvidence.seconds) }}
        </ElButton>
      </div>
      <template #footer>
        <ElButton @click="evidenceOpen = false">关闭</ElButton>
        <RouterLink v-if="selectedEvidence?.lineId" class="report-link" :to="{ name: 'transcript', params: { sessionId }, query: transcriptQuery(selectedEvidence.lineId) }">
          定位到逐字稿
        </RouterLink>
      </template>
    </ElDialog>
  </template>
</template>

<style scoped src="./review.css"></style>
