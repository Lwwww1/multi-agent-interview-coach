<script setup lang="ts">
import { ElButton, ElDialog } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import MockInterviewSetup from '../simulation/MockInterviewSetup.vue'
import { createSimulation, type SimulationSetup } from '../simulation/mockSimulation'
import { filterProfile, frequentTopics, recurringIssues, topics, type InterviewSource, type Topic } from './mockInsights'
import TopicCounts from './TopicCounts.vue'

const route = useRoute()
const router = useRouter()
const period = computed(() => route.query.period === '7' || route.query.period === '90' || route.query.period === 'all' ? route.query.period : '30')
const topic = computed<Topic | 'all'>(() => topics.find(item => item === route.query.topic) ?? 'all')
const source = computed<InterviewSource>(() => route.query.source === 'real' || route.query.source === 'mock' ? route.query.source : 'all')
const sessions = computed(() => filterProfile(period.value === 'all' ? Infinity : Number(period.value), topic.value))
const frequency = computed(() => frequentTopics(sessions.value, topic.value))
const recurring = computed(() => recurringIssues(sessions.value, topic.value, source.value))
const several = computed(() => frequency.value.filter(item => item.count > 1))
const once = computed(() => frequency.value.filter(item => item.count === 1))
const profileQuery = computed(() => ({ from: 'insights', period: period.value, topic: topic.value, source: source.value }))

const topicDialog = ref(false)
const selectedTopic = ref<Topic>()
const issueDialog = ref(false)
const selectedIssue = ref<string>()
const setupOpen = ref(false)
const training = ref('')
const topicDetail = computed(() => frequency.value.find(item => item.name === selectedTopic.value))
const issueDetail = computed(() => recurring.value.find(item => item.name === selectedIssue.value))

function changeFilter(key: 'period' | 'topic' | 'source', event: Event) {
  void router.replace({ query: { ...route.query, [key]: (event.target as HTMLSelectElement).value } })
}

function showTopic(name: Topic) {
  selectedTopic.value = name
  topicDialog.value = true
}

function showIssue(name: string) {
  selectedIssue.value = name
  issueDialog.value = true
}

function practice() {
  const issue = issueDetail.value
  if (!issue) return
  training.value = `${issue.topic} · ${issue.name}`
  issueDialog.value = false
  setupOpen.value = true
}

function startPractice(input: SimulationSetup) {
  const id = createSimulation(input)
  if (id) void router.push({ name: 'simulation', params: { sessionId: id } })
}
</script>

<template>
  <section class="insight-page" aria-labelledby="insight-title">
    <h1 id="insight-title">能力画像</h1>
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
          <option v-for="item in topics" :key="item" :value="item">{{ item }}</option>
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
            <button type="button" @click="showTopic(item.name)">
              <strong>{{ item.name }}</strong>
              <span>{{ item.count }} 场 · {{ item.questions.length }} 次提问 ›</span>
            </button>
          </li>
        </ul>
        <h3 v-if="once.length">仅在一场问到</h3>
        <ul v-if="once.length" class="insights-list">
          <li v-for="item in once" :key="item.name">
            <button type="button" @click="showTopic(item.name)">
              <strong>{{ item.name }}</strong>
              <span>{{ item.questions.length }} 次提问 ›</span>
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
          <li v-for="issue in recurring" :key="issue.name">
            <button type="button" @click="showIssue(issue.name)">
              <span><strong>{{ issue.name }}</strong><small>{{ issue.topic }} · {{ issue.dimension }}</small></span>
              <span class="issue-meta">{{ issue.occurrences.length }} 场<span v-if="issue.trend" class="issue-trend">{{ issue.trend }}</span></span>
            </button>
          </li>
        </ul>
      </section>
    </div>

    <ElDialog v-model="topicDialog" :title="topicDetail?.name" width="min(94vw, 560px)" destroy-on-close>
      <div v-if="topicDetail">
        <p>涉及 {{ topicDetail.count }} 场真实面试，共 {{ topicDetail.questions.length }} 次提问。</p>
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
        <p>提到优化效果时，建议用同一负载下的优化前后数据解释差异。</p>
        <p>练后复查时，核对回答是否说明测试条件、指标和前后对比。</p>
        <ol class="detail-list">
          <li v-for="item in issueDetail.occurrences.slice(0, 2)" :key="item.session.id">
            <RouterLink :to="{ name: 'review', params: { sessionId: item.session.id }, query: { ...profileQuery, evidence: String(item.evidence) } }">
              核对原答 · {{ item.session.title }} ›
            </RouterLink>
          </li>
        </ol>
      </template>
      <template #footer>
        <ElButton type="primary" @click="practice">针对这个问题练习</ElButton>
      </template>
    </ElDialog>
    <MockInterviewSetup v-model="setupOpen" :topic="training" @submit="startPractice" />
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
