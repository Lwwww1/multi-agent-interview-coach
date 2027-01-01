import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const target = loadEnv(mode, '.', 'ECHO_').ECHO_API_TARGET
  const proxy = target ? { '/api/v1': { target } } : undefined
  return { plugins: [vue()], server: { proxy }, preview: { proxy } }
})
