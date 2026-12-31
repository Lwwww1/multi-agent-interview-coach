<script setup lang="ts">
import { ElButton, ElDialog } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { endSimulation, generateNextTurn, simulationSessions, submitSimulationAnswer, summarizeSimulation, updateAnswerDraft } from '../../data/demoWorkspace'

const props = defineProps<{ sessionId: string }>()
const route = useRoute()
const router = useRouter()
const session = computed(() => simulationSessions.value.find(item => item.id === props.sessionId))
const practice = computed(() => session.value?.practice)
const mode = computed(() => practice.value ? '练习' : '模拟')
const insightFilters = computed(() => ({ period: route.query.period, topic: route.query.topic, source: route.query.source }))
const reportLink = computed(() => ({
  name: 'review',
  params: { sessionId: props.sessionId },
  query: practice.value ? { ...insightFilters.value, from: 'insights' } : undefined,
}))
const current = computed(() => session.value?.turns.at(-1))
const summary = computed(() => session.value && summarizeSimulation(session.value))
const waitingForQuestion = computed(() => !!(session.value && !session.value.endedAt && current.value?.answer && !session.value.nextQuestionFailed))
const draft = computed({
  get: () => session.value?.draftAnswer ?? '',
  set: text => updateAnswerDraft(props.sessionId, text),
})
const confirmEnd = ref(false)
const answerError = ref('')
const conversation = ref<HTMLElement>()
let questionTimer: number | undefined

watch([waitingForQuestion, () => props.sessionId], ([waiting, id]) => {
  window.clearTimeout(questionTimer)
  if (waiting) questionTimer = window.setTimeout(() => generateNextTurn(id), 700)
}, { immediate: true })

onUnmounted(() => window.clearTimeout(questionTimer))

watch(() => current.value?.number, async () => {
  await nextTick()
  if (conversation.value) conversation.value.scrollTop = conversation.value.scrollHeight
}, { immediate: true })

function submit() {
  if (!current.value || current.value.answer !== undefined) return
  if (!draft.value.trim()) {
    answerError.value = '请输入回答后再提交。'
    return
  }
  answerError.value = ''
  if (!submitSimulationAnswer(props.sessionId, current.value.number)) return
  if (session.value?.endedAt) openReport()
}

function openReport() {
  if (!summary.value?.answered.length) return
  void router.push(reportLink.value)
}

function finish() {
  endSimulation(props.sessionId)
  confirmEnd.value = false
  openReport()
}
</script>

<template>
  <RouterLink v-if="practice && route.query.from === 'insights'" class="simulation-back" :to="{ name: 'insights', query: insightFilters }">‹ 返回能力画像</RouterLink>
  <RouterLink v-else class="simulation-back" :to="{ name: 'interviews' }">‹ 返回我的面试</RouterLink>
  <h1 v-if="!session || !summary">找不到这场模拟面试</h1>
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
      <p>已答 {{ summary.answered.length }} / {{ session.rounds }} 轮 · {{ summary.followUps }} 次有效追问 · {{ summary.qualified ? '达到训练标准' : '未达到训练标准' }}</p>
      <p v-if="!summary.answered.length">本场无有效作答，未生成复盘报告。</p>
      <RouterLink v-else class="simulation-primary" :to="reportLink">查看复盘报告</RouterLink>
    </section>

    <section v-else class="simulation-panel" aria-labelledby="conversation-heading">
      <header class="conversation-heading">
        <h2 id="conversation-heading">面试对话</h2>
        <span aria-live="polite">已答 {{ summary.answered.length }} / {{ session.rounds }} 轮</span>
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
        <p role="alert">示例出题超时。上一轮回答已保存。</p>
        <ElButton type="primary" @click="generateNextTurn(session.id, true)">重试出题</ElButton>
      </div>
      <p v-else-if="waitingForQuestion" class="question-status" role="status">正在准备下一题…</p>
      <form v-else class="answer-form" @submit.prevent="submit">
        <details v-if="practice" :key="`${session.id}-${current?.number}`" class="practice-hint">
          <summary>查看答题提示</summary>
          <p>{{ practice.hint ?? practice.check }}</p>
        </details>
        <label for="mock-answer">我的回答</label>
        <textarea id="mock-answer" v-model="draft" rows="4" placeholder="输入你的回答" @input="answerError = ''" />
        <p v-if="answerError" role="alert">{{ answerError }}</p>
        <ElButton type="primary" native-type="submit">提交回答</ElButton>
      </form>
    </section>

    <ElDialog v-model="confirmEnd" :title="practice ? '结束针对性练习' : '结束模拟面试'" width="min(94vw, 470px)">
      <p>已回答 {{ summary.answered.length }} 轮。确认结束后，本场将停止接收作答。</p>
      <p v-if="!summary.answered.length">本场尚未作答，结束后不生成报告。</p>
      <template #footer>
        <ElButton @click="confirmEnd = false">继续作答</ElButton>
        <ElButton type="primary" @click="finish">确认结束</ElButton>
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
