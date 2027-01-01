<script setup lang="ts">
import { ElButton, ElDialog } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { interviewsData } from '../../data/interviews'
import { usesHttp } from '../../data/source'
import { useCreation } from '../../data/useCreation'
import { useResource } from '../../data/useResource'
import { http } from '../../data/workspace'
import { dimensionLabel } from '../../data/display'
import { filterProfile, frequentTopics, recurringIssues, topics, type InterviewSource, type Topic } from '../../data/demoWorkspace'
import TopicCounts from './TopicCounts.vue'

const route = useRoute()
const router = useRouter()
const period = computed(() => route.query.period === '7' || route.query.period === '90' || route.query.period === 'all' ? route.query.period : '30')
const demoTopic = computed<Topic | 'all'>(() => topics.find(item => item === route.query.topic) ?? 'all')
const topic = computed(() => usesHttp && typeof route.query.topic === 'string' ? route.query.topic : demoTopic.value)
const source = computed<InterviewSource>(() => route.query.source === 'real' || route.query.source === 'mock' ? route.query.source : 'all')
const sessions = computed(() => filterProfile(period.value === 'all' ? Infinity : Number(period.value), demoTopic.value))
const remoteFilter = computed(() => {
  const query = new URLSearchParams({ answerSource: source.value.toUpperCase() })
  if (period.value !== 'all') query.set('from', new Date(Date.now() - Number(period.value) * 86400000).toISOString())
  if (topic.value !== 'all') query.set('topicId', topic.value)
  return query
})
const remote = usesHttp ? useResource(remoteFilter, async query => {
  const data = (await http.readInsights(query)).data
  const plans = data.issues.length ? (await http.readTrainingPlans(query)).data.items : []
  return { data, plans }
}) : undefined
const busy = computed(() => remote?.loading.value)
const loadError = computed(() => remote?.error.value)
const availableTopics = computed(() => usesHttp ? remote?.value.value?.data.availableTopics ?? [] : topics.map(name => ({ topicId: name, name })))
const frequency = computed(() => usesHttp
  ? (remote?.value.value?.data.topics ?? []).map(item => ({
    id: item.topicId, name: item.name, count: item.realSessionCount, questionCount: item.questionCount,
    questions: item.examples.map(example => ({ text: example.question, session: { id: example.sessionId, title: example.sessionTitle } })),
  }))
  : frequentTopics(sessions.value, demoTopic.value).map(item => ({ ...item, id: item.name, questionCount: item.questions.length })))
const recurring = computed(() => usesHttp
  ? (remote?.value.value?.data.issues ?? []).map(issue => {
    const plan = remote?.value.value?.plans.find(item => item.problemId === issue.problemId)
    return { id: issue.problemId, name: issue.label, topic: issue.topicName, dimension: dimensionLabel(issue.dimension),
      count: issue.sessionCount, trend: issue.change?.label, advice: plan?.action, check: plan?.check,
      occurrences: issue.examples.map(item => ({ evidence: item.evidenceId, session: { id: item.sessionId, title: item.sessionTitle } })),
    }
  })
  : recurringIssues(sessions.value, demoTopic.value, source.value).map(item => ({ ...item, count: item.occurrences.length })))
const several = computed(() => frequency.value.filter(item => item.count > 1))
const once = computed(() => frequency.value.filter(item => item.count === 1))
const profileQuery = computed(() => ({ from: 'insights', period: period.value, topic: topic.value, source: source.value }))

const topicDialog = ref(false)
const selectedTopic = ref<string>()
const issueDialog = ref(false)
const selectedIssue = ref<string>()
const attempt = useCreation(interviewsData.createFocusedMock, id => [id])
const { pending: starting, error: practiceError } = attempt
const topicDetail = computed(() => frequency.value.find(item => item.id === selectedTopic.value))
const issueDetail = computed(() => recurring.value.find(item => item.id === selectedIssue.value))

function changeFilter(key: 'period' | 'topic' | 'source', event: Event) {
  void router.replace({ query: { ...route.query, [key]: (event.target as HTMLSelectElement).value } })
}

function showTopic(id: string) {
  selectedTopic.value = id
  topicDialog.value = true
}

function showIssue(id: string) {
  if (selectedIssue.value !== id) attempt.reset()
  selectedIssue.value = id
  issueDialog.value = true
}

async function practice() {
  if (!issueDialog.value || !issueDetail.value) return
  const sessionId = await attempt.submit(issueDetail.value.id)
  if (!sessionId) return
  issueDialog.value = false
  void router.push({ name: 'simulation', params: { sessionId }, query: profileQuery.value })
}
</script>

<template>
  <section class="insight-page" aria-labelledby="insight-title">
    <h1 id="insight-title">能力画像</h1>
    <p v-if="loadError" role="alert">{{ loadError }} <ElButton link @click="remote?.refresh()">重新加载</ElButton></p>
    <p v-else-if="busy" role="status">正在加载能力画像…</p>
    <div class="insight-filters">
      <label>时间
        <select :value="period" aria-label="画像时间范围" @change="changeFilter('period', $event)">
          <option value="7">近 7 天</option>
          <option value="30">近 30 天</option>
          <option value="90">近 90 天</option>
          <option value="all">全部时间</option>
        </select>
      </label>
      <label>考点
        <select :value="topic" aria-label="画像考点" @change="changeFilter('topic', $event)">
          <option value="all">全部考点</option>
          <option v-for="item in availableTopics" :key="item.topicId" :value="item.topicId">{{ item.name }}</option>
        </select>
      </label>
    </div>

    <div class="insight-columns">
      <section class="insight-panel" aria-labelledby="frequency-title">
        <header><h2 id="frequency-title">高频考点</h2><small>真实面试</small></header>
        <p v-if="!frequency.length" class="insight-empty">当前筛选下没有真实面试考点。</p>
        <TopicCounts v-if="several.length" :items="several" />
        <ul v-if="several.length" class="insights-list">
          <li v-for="item in several" :key="item.name">
            <button type="button" @click="showTopic(item.id)">
              <strong>{{ item.name }}</strong>
              <span>{{ item.count }} 场 · {{ item.questionCount }} 次提问 ›</span>
            </button>
          </li>
        </ul>
        <h3 v-if="once.length">仅在一场问到</h3>
        <ul v-if="once.length" class="insights-list">
          <li v-for="item in once" :key="item.name">
            <button type="button" @click="showTopic(item.id)">
              <strong>{{ item.name }}</strong>
              <span>{{ item.questionCount }} 次提问 ›</span>
            </button>
          </li>
        </ul>
      </section>

      <section class="insight-panel" aria-labelledby="recurring-title">
        <header>
          <h2 id="recurring-title">反复出现的问题</h2>
          <select :value="source" aria-label="回答来源" @change="changeFilter('source', $event)">
            <option value="all">全部回答</option>
            <option value="real">真实面试</option>
            <option value="mock">模拟面试</option>
          </select>
        </header>
        <p v-if="!recurring.length" class="insight-empty">当前筛选下没有在两场及以上重复出现的问题。</p>
        <ul v-else class="insights-list recurring-list">
          <li v-for="issue in recurring" :key="issue.id">
            <button type="button" @click="showIssue(issue.id)">
              <span><strong>{{ issue.name }}</strong><small>{{ issue.topic }} · {{ issue.dimension }}</small></span>
              <span class="issue-meta">{{ issue.count }} 场<span v-if="issue.trend" class="issue-trend">{{ issue.trend }}</span></span>
            </button>
          </li>
        </ul>
      </section>
    </div>

    <ElDialog v-model="topicDialog" :title="topicDetail?.name" width="min(94vw, 560px)" destroy-on-close>
      <div v-if="topicDetail">
        <p>涉及 {{ topicDetail.count }} 场真实面试，共 {{ topicDetail.questionCount }} 次提问。</p>
        <ol class="detail-list">
          <li v-for="question in topicDetail.questions.filter((item, index, all) => all.findIndex(candidate => candidate.text === item.text) === index).slice(0, 3)" :key="question.text">
            <p>{{ question.text }}</p>
            <RouterLink :to="{ name: 'review', params: { sessionId: question.session.id }, query: profileQuery }">{{ question.session.title }} ›</RouterLink>
          </li>
        </ol>
      </div>
    </ElDialog>

    <ElDialog v-model="issueDialog" :title="issueDetail?.name" width="min(94vw, 560px)" destroy-on-close>
      <template v-if="issueDetail">
        <p v-if="issueDetail.advice">{{ issueDetail.advice }}</p>
        <p v-if="issueDetail.check">练后复查时，{{ issueDetail.check }}</p>
        <ol class="detail-list">
          <li v-for="item in issueDetail.occurrences.slice(0, 2)" :key="item.session.id">
            <RouterLink :to="{ name: 'review', params: { sessionId: item.session.id }, query: { ...profileQuery, evidence: String(item.evidence) } }">
              核对原答 · {{ item.session.title }} ›
            </RouterLink>
          </li>
        </ol>
      </template>
      <p v-else role="status">此问题已不在当前画像中，请重新选择。</p>
      <p v-if="practiceError" role="alert">{{ practiceError }}</p>
      <template v-if="issueDetail" #footer>
        <ElButton type="primary" :loading="starting" @click="practice">针对这个问题练习</ElButton>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
h1 { margin: 0 0 16px; font-size: 28px; }
h2 { margin: 0; font-size: 18px; }
h3 { font-size: 13px; margin: 15px 0 0; color: var(--muted); }
.insight-filters, .insight-panel header, .insights-list button { display: flex; align-items: center; gap: 10px; }
.insight-filters { flex-wrap: wrap; padding: 11px 13px; margin-bottom: 15px; background: white; border: 1px solid var(--line); border-radius: 12px; }
.insight-filters label { display: flex; gap: 6px; align-items: center; color: var(--muted); font-size: 13px; }
select { padding: 5px 7px; border: 1px solid var(--line); border-radius: 7px; color: var(--ink); background: white; font: inherit; font-size: 13px; }
.insight-columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.08fr); gap: 16px; align-items: start; }
.insight-panel { min-width: 0; padding: 19px; border: 1px solid var(--line); border-radius: 15px; background: white; }
.insight-panel header, .insights-list button { justify-content: space-between; }
.insight-panel header small, .insight-empty, .insights-list span { color: var(--muted); font-size: 13px; }
.insights-list { padding: 0; margin: 7px 0 0; list-style: none; }
.insights-list li + li { border-top: 1px solid var(--line); }
.insights-list button { width: 100%; padding: 10px 0; border: 0; background: white; color: var(--ink); font: inherit; text-align: left; cursor: pointer; }
.insights-list button:hover strong { color: var(--brand); }
.recurring-list strong, .recurring-list small, .issue-trend { display: block; }
.issue-meta { flex: none; text-align: right; }
.issue-meta .issue-trend { font-size: 11px; color: #067056; }
.detail-list { padding-left: 20px; }
.detail-list li { margin-bottom: 9px; }
.detail-list p { margin: 0; }
.detail-list a { color: var(--brand); }
@media (max-width: 810px) {
  .insight-columns { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 430px) {
  h1 { font-size: 24px; }
  .insight-panel { padding: 12px; }
}
</style>
