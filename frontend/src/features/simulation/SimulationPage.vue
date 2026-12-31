<script setup lang="ts">
import { ElButton, ElDialog } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { usesHttp, errorMessage } from '../../data/source'
import { http } from '../../data/workspace'
import { useResource } from '../../data/useResource'
import { endSimulation, generateNextTurn, simulationSessions, submitSimulationAnswer, summarizeSimulation, updateAnswerDraft } from '../../data/demoWorkspace'

const props = defineProps<{ sessionId: string }>()
const route = useRoute()
const router = useRouter()
const demoSession = computed(() => simulationSessions.value.find(item => item.id === props.sessionId))
const remote = usesHttp ? useResource(() => props.sessionId, async id => (await http.readSession(id)).data,
  value => value.simulation?.progress.state === 'GENERATING' ? 1200 : undefined) : undefined
const remoteSession = computed(() => remote?.value.value)
const remoteMock = computed(() => remoteSession.value?.simulation)
const session = computed(() => {
  if (!usesHttp) return demoSession.value
  const record = remoteSession.value
  const mock = remoteMock.value
  if (!record || !mock) return undefined
  return {
    id: record.sessionId, title: record.title, topic: mock.progress.topicName, resume: record.resume?.title, job: record.job?.title,
    rounds: mock.progress.plannedRounds, endedAt: mock.endedAt,
    turns: mock.turns.map(turn => ({ id: turn.id, number: turn.roundNumber,
      kind: turn.questionType === 'FOLLOW_UP' ? 'follow-up' : 'main', question: turn.question, answer: turn.answer ?? undefined })),
    nextQuestionFailed: mock.progress.state === 'GENERATION_FAILED',
  }
})
const practice = computed(() => usesHttp ? Boolean(remoteMock.value?.plan.problemId) : Boolean(demoSession.value?.practice))
const hint = computed(() => usesHttp ? remoteMock.value?.currentTurn?.hint : demoSession.value?.practice?.hint ?? demoSession.value?.practice?.check)
const mode = computed(() => practice.value ? '练习' : '模拟')
const insightFilters = computed(() => ({ period: route.query.period, topic: route.query.topic, source: route.query.source }))
const reportLink = computed(() => ({ name: 'review', params: { sessionId: props.sessionId }, query: practice.value ? { ...insightFilters.value, from: 'insights' } : undefined }))
const current = computed(() => session.value?.turns.at(-1))
const summary = computed(() => {
  const progress = remoteMock.value?.progress
  if (usesHttp) return progress && { answered: progress.answeredRounds, followUps: progress.effectiveFollowUps, qualified: progress.qualified }
  if (!demoSession.value) return undefined
  const result = summarizeSimulation(demoSession.value)
  return { ...result, answered: result.answered.length }
})
const loading = computed(() => remote?.loading.value && !session.value)
const loadError = computed(() => remote?.error.value)
const waitingForQuestion = computed(() => usesHttp ? remoteMock.value?.progress.state === 'GENERATING'
  : !!(session.value && !session.value.endedAt && current.value?.answer && !session.value.nextQuestionFailed))
const serverDraft = ref('')
const draft = computed({
  get: () => usesHttp ? serverDraft.value : demoSession.value?.draftAnswer ?? '',
  set: text => { if (usesHttp) serverDraft.value = text; else updateAnswerDraft(props.sessionId, text) },
})
const confirmEnd = ref(false)
const answerError = ref('')
const busy = ref(false)
const conversation = ref<HTMLElement>()
let questionTimer: number | undefined
watch([waitingForQuestion, () => props.sessionId], ([waiting, id]) => {
  window.clearTimeout(questionTimer)
  if (waiting && !usesHttp) questionTimer = window.setTimeout(() => generateNextTurn(id), 700)
}, { immediate: true })
watch(() => props.sessionId, () => { serverDraft.value = ''; answerError.value = ''; confirmEnd.value = false })
onUnmounted(() => window.clearTimeout(questionTimer))

watch(() => current.value?.number, async () => {
  await nextTick()
  if (conversation.value) conversation.value.scrollTop = conversation.value.scrollHeight
}, { immediate: true })

async function submit() {
  if (busy.value || !current.value || current.value.answer !== undefined) return
  if (!draft.value.trim()) { answerError.value = '请输入回答后再提交。'; return }
  answerError.value = ''
  if (!usesHttp) {
    if (submitSimulationAnswer(props.sessionId, current.value.number) && demoSession.value?.endedAt) openReport()
    return
  }
  const turnId = remoteMock.value?.currentTurn?.id
  if (!turnId) return
  const id = props.sessionId
  busy.value = true
  try {
    const { data } = await http.submitAnswer(id, turnId, draft.value)
    if (id !== props.sessionId) return
    serverDraft.value = ''
    if (data.finish?.runId) void router.push(reportLink.value)
    else await remote?.refresh()
  } catch (cause) { if (id === props.sessionId) answerError.value = errorMessage(cause, '作答未能提交，请重试。') }
  finally { busy.value = false }
}

function openReport() {
  if (summary.value?.answered) void router.push(reportLink.value)
}

async function retryQuestion() {
  const id = props.sessionId
  if (!usesHttp) { generateNextTurn(id, true); return }
  if (busy.value) return
  busy.value = true
  answerError.value = ''
  try {
    const after = remoteMock.value?.turns.slice().reverse().find(turn => turn.answer !== null)?.id ?? null
    await http.retryQuestion(id, after)
    if (id === props.sessionId) await remote?.refresh()
  } catch (cause) { if (id === props.sessionId) answerError.value = errorMessage(cause, '出题重试失败。') }
  finally { busy.value = false }
}

async function finish() {
  if (busy.value) return
  const id = props.sessionId
  if (!usesHttp) { endSimulation(id); confirmEnd.value = false; openReport(); return }
  busy.value = true
  answerError.value = ''
  try {
    const { data } = await http.finish(id)
    if (id !== props.sessionId) return
    confirmEnd.value = false
    if (data.runId) void router.push(reportLink.value)
    else await remote?.refresh()
  } catch (cause) { if (id === props.sessionId) answerError.value = errorMessage(cause, '结束训练失败，请重试。') }
  finally { busy.value = false }
}
</script>

<template>
  <RouterLink v-if="practice && route.query.from === 'insights'" class="simulation-back" :to="{ name: 'insights', query: insightFilters }">‹ 返回能力画像</RouterLink>
  <RouterLink v-else class="simulation-back" :to="{ name: 'interviews' }">‹ 返回我的面试</RouterLink>
  <p v-if="loadError" role="alert">{{ loadError }} <ElButton link @click="remote?.refresh()">重新加载</ElButton></p>
  <p v-if="loading" role="status">正在加载训练…</p>
  <h1 v-else-if="!session || !summary">找不到这场模拟面试</h1>
  <template v-else>
    <header class="simulation-header">
      <div>
        <h1>{{ session.title }}</h1>
        <p v-if="practice">训练重点 · {{ session.topic }}</p>
        <p v-else>文字模拟 · {{ session.resume }}<template v-if="session.job"> · {{ session.job }}</template></p>
      </div>
      <ElButton v-if="!session.endedAt" @click="confirmEnd = true">结束{{ mode }}</ElButton>
    </header>

    <section v-if="session.endedAt" class="simulation-panel ended-summary" :aria-label="`${mode}结束摘要`">
      <h2>{{ mode }}已结束</h2>
      <p>已答 {{ summary.answered }} / {{ session.rounds }} 轮 · {{ summary.followUps }} 次有效追问 · {{ summary.qualified ? '达到训练标准' : '未达到训练标准' }}</p>
      <p v-if="!summary.answered">本场无有效作答，未生成复盘报告。</p>
      <RouterLink v-else class="simulation-primary" :to="reportLink">查看复盘报告</RouterLink>
    </section>

    <section v-else class="simulation-panel" aria-labelledby="conversation-heading">
      <header class="conversation-heading">
        <h2 id="conversation-heading">面试对话</h2>
        <span aria-live="polite">已答 {{ summary.answered }} / {{ session.rounds }} 轮</span>
      </header>
      <div ref="conversation" class="conversation-log">
        <div v-for="turn in session.turns" :key="turn.number" class="turn">
          <div class="question-bubble">
            <span>面试官 · 第 {{ turn.number }} 轮<template v-if="turn.kind === 'follow-up'"> · 追问</template></span>
            <p>{{ turn.question }}</p>
          </div>
          <div v-if="turn.answer !== undefined" class="answer-bubble">
            <span>我的回答</span>
            <p>{{ turn.answer }}</p>
          </div>
        </div>
      </div>

      <div v-if="session.nextQuestionFailed" class="question-status">
        <p role="alert">出题超时。已提交的回答仍已保存。</p>
        <ElButton type="primary" :loading="busy" @click="retryQuestion">重试出题</ElButton>
      </div>
      <p v-else-if="waitingForQuestion" class="question-status" role="status">正在准备下一题…</p>
      <form v-else-if="!usesHttp || remoteMock?.currentTurn" class="answer-form" @submit.prevent="submit">
        <details v-if="hint" :key="`${session.id}-${current?.number}`" class="practice-hint">
          <summary>查看答题提示</summary>
          <p>{{ hint }}</p>
        </details>
        <label for="mock-answer">我的回答</label>
        <textarea id="mock-answer" v-model="draft" rows="4" placeholder="输入你的回答" @input="answerError = ''" />
        <ElButton type="primary" native-type="submit" :loading="busy">提交回答</ElButton>
      </form>
      <p v-if="answerError" role="alert">{{ answerError }}</p>
    </section>

    <ElDialog v-model="confirmEnd" :title="practice ? '结束针对性练习' : '结束模拟面试'" width="min(94vw, 470px)">
      <p>已回答 {{ summary.answered }} 轮。确认结束后，本场将停止接收作答。</p>
      <p v-if="!summary.answered">本场尚未作答，结束后不生成报告。</p>
      <p v-if="answerError" role="alert">{{ answerError }}</p>
      <template #footer>
        <ElButton @click="confirmEnd = false">继续作答</ElButton>
        <ElButton type="primary" :loading="busy" @click="finish">确认结束</ElButton>
      </template>
    </ElDialog>
  </template>
</template>

<style scoped>
.simulation-back { color: var(--brand); font-size: 13px; }
.simulation-header, .conversation-heading { display: flex; align-items: start; justify-content: space-between; gap: 10px; }
.simulation-header { margin: 8px 0 19px; }
h1 { margin: 0; font-size: 26px; overflow-wrap: anywhere; }
h2 { margin: 0; font-size: 18px; }
.simulation-header p, .conversation-heading span { margin: 3px 0 0; color: var(--muted); font-size: 13px; }
.simulation-panel { max-width: 920px; border: 1px solid var(--line); border-radius: 15px; background: white; }
.conversation-heading { padding: 15px 19px; border-bottom: 1px solid var(--line); }
.conversation-log { display: grid; gap: 13px; max-height: min(55vh, 550px); overflow: auto; padding: 14px 19px; }
.turn { display: grid; gap: 8px; }
.question-bubble, .answer-bubble { max-width: min(95%, 660px); padding: 10px 12px; border-radius: 10px; background: #f2f5fb; overflow-wrap: anywhere; }
.question-bubble { justify-self: start; }
.answer-bubble { justify-self: end; background: #eaf0ff; }
.turn span { color: var(--muted); font-size: 12px; }
.turn p { margin: 4px 0 0; white-space: pre-wrap; }
.answer-form, .question-status { display: grid; gap: 7px; padding: 13px 19px 17px; border-top: 1px solid var(--line); }
.answer-form label { font-weight: 650; }
.practice-hint summary { width: fit-content; color: var(--brand); cursor: pointer; }
.answer-form .practice-hint p { margin-top: 5px; color: var(--muted); }
.answer-form textarea { width: 100%; padding: 8px; resize: vertical; border: 1px solid var(--line); border-radius: 8px; background: white; font: inherit; color: var(--ink); }
.answer-form p, .question-status p { margin: 0; color: #a82d36; font-size: 13px; }
.answer-form :deep(.el-button), .question-status :deep(.el-button) { justify-self: end; }
.question-status { margin: 0; color: var(--muted); }
.ended-summary { padding: 19px; }
.simulation-primary { display: inline-block; padding: 6px 12px; color: white; background: var(--brand); border-radius: 8px; }
@media (max-width: 620px) {
  h1 { font-size: 22px; }
  .simulation-header { flex-wrap: wrap; }
  .conversation-heading, .conversation-log, .answer-form, .question-status { padding-inline: 11px; }
}
</style>
