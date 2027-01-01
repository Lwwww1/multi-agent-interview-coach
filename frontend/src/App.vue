<script setup lang="ts">
import { Collection, DataAnalysis, Files, InfoFilled, User } from '@element-plus/icons-vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { workspaceProfile } from './data/workspace'
import { usesHttp } from './data/source'
import { router } from './router'

const route = useRoute()
const navigation = [
  { name: 'interviews', label: '我的面试', icon: Files },
  { name: 'insights', label: '能力画像', icon: DataAnalysis },
  { name: 'profile', label: '个人资料', icon: User },
]
</script>

<template>
  <RouterView v-if="route.meta.guestOnly" />
  <div v-else-if="route.name" class="workspace">
    <aside class="sidebar">
      <RouterLink :to="{ name: 'interviews' }" class="brand" aria-label="回声 · 我的面试">
        <span class="brand-mark" aria-hidden="true">
          <i /><i /><i /><i /><i />
        </span>
        <strong>回声</strong>
        <span class="brand-wordmark">ECHO</span>
      </RouterLink>

      <nav class="workspace-nav" aria-label="工作空间">
        <p class="nav-label">工作空间</p>
        <template v-for="item in navigation" :key="item.name">
          <RouterLink v-if="router.hasRoute(item.name)" :to="{ name: item.name }" class="nav-item">
            <component :is="item.icon" aria-hidden="true" />
            <span>{{ item.label }}</span>
          </RouterLink>
          <span v-else class="nav-item nav-unavailable" aria-disabled="true">
            <component :is="item.icon" aria-hidden="true" />
            <span>{{ item.label }}</span>
          </span>
        </template>
      </nav>

      <div class="sidebar-account">
        <span class="account-avatar" aria-hidden="true">{{ Array.from(workspaceProfile.nickname)[0] }}</span>
        <div><strong>{{ workspaceProfile.nickname }}</strong><span>{{ usesHttp ? "登录账号" : "演示账号" }}</span></div>
      </div>
    </aside>

    <div class="workspace-content">
      <header class="topbar">
        <div class="breadcrumb">
          <Collection aria-hidden="true" />
          <span>工作空间</span>
          <span aria-hidden="true">›</span>
          <strong>{{ route.meta.title }}</strong>
        </div>
        <span class="demo-label"><InfoFilled aria-hidden="true" /> {{ usesHttp ? "服务端数据" : "演示数据" }}</span>
      </header>
      <main class="workspace-main"><RouterView /></main>
    </div>
  </div>
</template>
