import { onScopeDispose, ref, shallowRef, watch, type WatchSource } from 'vue'
import { errorMessage } from './source'

export function useResource<K, T>(key: WatchSource<K>, load: (key: K) => Promise<T>, interval?: (value: T) => number | undefined) {
  const value = shallowRef<T>()
  const error = ref('')
  const loading = ref(false)
  let revision = 0
  let timer: number | undefined
  let current: K

  function cancel() {
    revision++
    window.clearTimeout(timer)
  }

  async function refresh() {
    cancel()
    const requested = revision
    loading.value = true
    error.value = ''
    try {
      const result = await load(current)
      if (requested !== revision) return
      value.value = result
      const wait = interval?.(result)
      if (wait !== undefined) timer = window.setTimeout(refresh, wait)
    } catch (cause) {
      if (requested === revision) error.value = errorMessage(cause, '加载失败，请重试。')
    } finally {
      if (requested === revision) loading.value = false
    }
  }

  watch(key, next => {
    current = next
    value.value = undefined
    void refresh()
  }, { immediate: true })
  onScopeDispose(cancel)
  return { value, error, loading, refresh }
}
