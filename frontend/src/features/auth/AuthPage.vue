<script setup lang="ts">
import { ElButton } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import { ref } from 'vue'
import { demoPassword, useExampleAccount } from '../../data/demoWorkspace'
import { signIn } from '../../data/workspace'
import { usesHttp, errorMessage } from '../../data/source'
import art from '../interviews/hero-art.svg'

const register = ref(false)
const name = ref('')
const password = ref('')
const error = ref('')
const submitting = ref(false)

function switchMode(next: boolean) {
  register.value = next
  password.value = ''
  error.value = ''
}

async function submit() {
  if (submitting.value) return
  submitting.value = true
  error.value = ''
  try {
    await signIn(name.value.trim(), password.value, register.value)
    window.location.assign('/')
  } catch (cause) {
    error.value = errorMessage(cause, '登录失败，请重试。')
  } finally {
    password.value = ''
    submitting.value = false
  }
}

function enterExample() {
  if (useExampleAccount()) window.location.assign('/')
  else error.value = '当前浏览器无法保存演示登录状态。'
}
</script>

<template>
  <main class="auth-page">
    <section class="auth-card" aria-labelledby="auth-title">
      <div class="auth-brand"><strong>回声</strong><span>ECHO</span></div>
      <h1 id="auth-title">{{ register ? (usesHttp ? '注册账号' : '注册演示账号') : '登录回声' }}</h1>
      <div class="auth-switch" role="group" aria-label="登录或注册">
        <button type="button" :aria-pressed="!register" @click="switchMode(false)">登录</button>
        <button type="button" :aria-pressed="register" @click="switchMode(true)">注册</button>
      </div>
      <form class="auth-form" autocomplete="off" @submit.prevent="submit">
        <label for="demo-account">{{ usesHttp ? "账号名称" : "演示账号名称" }}</label>
        <input id="demo-account" v-model="name"  :maxlength="usesHttp ? 80 : 24" autocomplete="off" required />
        <label for="demo-password">{{ usesHttp ? "密码" : "演示口令" }}</label>
        <input id="demo-password" v-model="password" type="password" :autocomplete="register ? 'new-password' : 'current-password'" required :aria-describedby="usesHttp ? undefined : 'demo-hint'" />
        <small v-if="!usesHttp" id="demo-hint">演示口令为 <code>{{ demoPassword }}</code>。请使用演示资料。</small>
        <p v-if="error" class="auth-error" role="alert">{{ error }}</p>
        <ElButton type="primary" native-type="submit" :loading="submitting">{{ register ? '创建并进入' : '进入工作空间' }}</ElButton>
      </form>
      <ElButton v-if="!usesHttp" class="example-button" @click="enterExample">使用体验账号</ElButton>
    </section>
    <div class="auth-art" aria-hidden="true"><img :src="art" alt="" /></div>
  </main>
</template>

<style scoped>
.auth-page { min-height: 100dvh; display: grid; place-items: center; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); padding: 30px; gap: 28px; }
.auth-card { width: min(100%, 420px); padding: 27px; border: 1px solid var(--line); border-radius: 16px; background: white; }
.auth-brand { display: flex; align-items: baseline; gap: 8px; color: var(--brand); }
.auth-brand strong { font-size: 23px; }
.auth-brand span { font-size: 12px; letter-spacing: .11em; }
h1 { margin: 9px 0 15px; font-size: 25px; }
.auth-switch { display: flex; gap: 5px; padding: 4px; border-radius: 8px; background: #edf1f8; }
.auth-switch button { flex: 1; border: 0; padding: 5px 9px; border-radius: 6px; background: transparent; color: var(--muted); font: inherit; cursor: pointer; }
.auth-switch button[aria-pressed="true"] { background: white; color: var(--brand); }
.auth-form { display: grid; gap: 7px; margin: 16px 0 9px; }
.auth-form label { font-size: 13px; font-weight: 650; }
.auth-form input { width: 100%; padding: 7px 8px; border: 1px solid var(--line); border-radius: 8px; color: var(--ink); font: inherit; }
.auth-form small { color: var(--muted); }
.auth-form button, .example-button { width: 100%; }
.auth-error { color: #a82d36; margin: 0; font-size: 13px; }
.auth-art { width: 100%; padding: 25px 0; border-radius: 16px; overflow: hidden; background: #e9efff; }
.auth-art img { display: block; width: 100%; }
@media (max-width: 740px) {
  .auth-page { grid-template-columns: minmax(0, 1fr); padding: 14px; }
  .auth-art { display: none; }
  .auth-card { padding: 19px; }
}
</style>
