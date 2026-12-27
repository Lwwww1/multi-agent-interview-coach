interface DemoAccount {
  id: string
  name: string
}

const activeKey = 'echo.mock-auth.active'
const accountsKey = 'echo.mock-auth.accounts'
const demo: DemoAccount = { id: 'demo', name: '体验用户' }
export const demoPassword = 'echo-demo'

function storedAccounts(): DemoAccount[] {
  try {
    const raw = sessionStorage.getItem(accountsKey)
    if (raw) {
      const accounts: unknown = JSON.parse(raw)
      if (Array.isArray(accounts)) return accounts as DemoAccount[]
    }
  } catch {
    // A fresh demo session can start with the public example account.
  }
  return []
}

export function activeMockAccount() {
  try {
    const id = sessionStorage.getItem(activeKey)
    if (id === null || id === demo.id) return demo
    return storedAccounts().find(account => account.id === id)
  } catch {
    return demo
  }
}

export function mockAccountStorageKey(key: string) {
  const id = activeMockAccount()?.id
  return id && id !== demo.id ? `${key}.${id}` : key
}

function setActive(id: string) {
  try {
    sessionStorage.setItem(activeKey, id)
    return true
  } catch {
    return false
  }
}

export function useExampleAccount() {
  return setActive(demo.id)
}

export function signOutMock() {
  return setActive('')
}

export function authenticateMock(name: string, password: string, register: boolean) {
  const title = name.trim()
  if (!title) return '请输入演示账号名称。'
  if (password !== demoPassword) return '演示口令不匹配，请使用页面上的口令。'

  const accounts = storedAccounts()
  const normalized = title.toLocaleLowerCase()
  const existing = [demo, ...accounts].find(account => account.name.toLocaleLowerCase() === normalized)
  if (!register) {
    if (!existing) return '找不到这个演示账号，可以先注册或使用体验账号。'
    return setActive(existing.id) ? '' : '当前浏览器无法保存演示登录状态。'
  }
  if (existing) return '该演示账号已存在，请切换到登录。'

  const account = { id: crypto.randomUUID(), name: title }
  try {
    sessionStorage.setItem(accountsKey, JSON.stringify([...accounts, account]))
    return setActive(account.id) ? '' : '当前浏览器无法保存演示登录状态。'
  } catch {
    return '当前浏览器无法保存演示账号。'
  }
}
