import { onScopeDispose, ref } from 'vue'
import { errorMessage } from './source'
import type { CreationAttempt } from './interviews'

export function useCreation<T>(create: (input: T, attempt: CreationAttempt) => Promise<string>, identity: (input: T) => unknown[]) {
  const pending = ref(false)
  const error = ref('')
  let fingerprint: unknown[] | undefined
  let attempt: CreationAttempt | undefined
  let active = true
  onScopeDispose(() => { active = false })

  function reset() {
    fingerprint = undefined
    attempt = undefined
    error.value = ''
  }

  async function submit(input: T) {
    if (pending.value) return
    const fields = identity(input)
    if (!attempt || fields.length !== fingerprint?.length || !fields.every((value, index) => value === fingerprint?.[index])) {
      attempt = { key: crypto.randomUUID() }
      fingerprint = fields
    }
    pending.value = true
    error.value = ''
    try {
      const id = await create(input, attempt)
      reset()
      return active ? id : undefined
    } catch (cause) {
      error.value = errorMessage(cause, '创建失败，请重试。')
    } finally {
      pending.value = false
    }
  }

  return { pending, error, reset, submit }
}
