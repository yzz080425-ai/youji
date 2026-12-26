import type { Category, CategoryBook, Course, Dashboard, Expense, Settings, Timetable, Todo } from './types'

const KEY = 'lc_token'

/* 令牌存在哪：
 *   浏览器里 → localStorage
 *   原生壳里 → 两者都写，但**优先用原生注入的**（来自系统钥匙串）
 * 这样 App 被覆盖安装、7 天重签之后，登录态还在。 */
type NativeBridge = {
  __YOUJI_TOKEN__?: string
  youjiToken?: { save: (t: string) => void; clear: () => void }
}
const native = (typeof window !== 'undefined' ? (window as unknown as NativeBridge) : {})

export const token = () => native.__YOUJI_TOKEN__ || localStorage.getItem(KEY) || ''

export const setToken = (t: string) => {
  localStorage.setItem(KEY, t)
  native.youjiToken?.save(t)
}

export const clearToken = () => {
  localStorage.removeItem(KEY)
  native.youjiToken?.clear()
}

export const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/*
 * 页面切换「总要等一下」的原因：SPA 每次进页面都会重新挂载，
 * 挂载时又拉一次接口，这段时间渲染的是「加载中…」。
 *
 * 这里给 GET 请求加一层 30 秒的内存缓存：
 *   - 30 秒内重复进入同一页 → 直接用上次的结果，瞬间出画面
 *   - 任何写操作（POST/PATCH/PUT/DELETE）→ 整表清空，保证看到最新数据
 *
 * 不做「先给旧的再后台刷新」，是因为那样页面拿到的是旧值、刷新后还要再触发一次渲染，
 * 反而更容易出现闪烁。
 */
const MEMO_TTL = 30_000
const memo = new Map<string, { at: number; value: unknown }>()

/** 写操作之后调用：保证下一次读拿到的是新数据 */
export const invalidateApiCache = () => memo.clear()

// 跨页通知（比如这里记了一笔账，首页的金额要重算）已有 dataEvents 机制，
// 但那条路上的页面会自己重新拉；这里只在写操作时清表即可。

export async function api<T = unknown>(path: string, opt: RequestInit = {}): Promise<T> {
  const method = (opt.method || 'GET').toUpperCase()
  const hit = method === 'GET' ? memo.get(path) : undefined
  if (hit && Date.now() - hit.at < MEMO_TTL) return hit.value as T
  if (method !== 'GET') memo.clear()

  const tk = token()
  const r = await fetch(path, {
    ...opt,
    headers: { 'Content-Type': 'application/json', ...(tk ? { Authorization: `Bearer ${tk}` } : {}), ...(opt.headers || {}) },
  })
  const text = await r.text()
  let j: any = null
  try { j = text ? JSON.parse(text) : null } catch { j = null }
  if (!r.ok) {
    if (r.status === 401 && tk) {
      clearToken()
      window.dispatchEvent(new Event('lc-unauth'))
    }
    throw new Error(j?.error || String(r.status))
  }
  if (method === 'GET') memo.set(path, { at: Date.now(), value: j })
  return j as T
}

export const login = async (email: string, password: string) => {
  const j = await api<{ token: string }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
  setToken(j.token)
}

export const register = async (email: string, password: string, name = '') => {
  const j = await api<{ token: string }>('/api/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name }) })
  setToken(j.token)
}

/** 登录页用：服务端有没有开自助注册 */
export const getAuthMode = () => api<{ allow_register: boolean }>('/api/auth/mode')

export const getDashboard = () => api<Dashboard>('/api/dashboard')
export type Me = { id: number; email: string; name?: string; avatar?: string; createdAt?: string }
export const getMe = () => api<Me>('/api/me')
export const updateMe = (body: { name?: string; email?: string; avatar?: string; current_password?: string }) =>
  api<{ ok: boolean }>('/api/me', { method: 'PATCH', body: JSON.stringify(body) })
export const changePassword = (oldPassword: string, newPassword: string) =>
  api<{ ok: boolean }>('/api/me/password', {
    method: 'POST',
    body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
  })
export type AccountKind = 'fund' | 'credit' | 'prepaid'
export type Account = {
  id: number
  name: string
  kind: AccountKind
  balance: number
  limit: number
  debt?: number
  available?: number
  as_of: string | null
}
export const getAccounts = () => api<{ accounts: Account[]; total: number }>('/api/accounts')
export const createAccount = (body: { name: string; kind: AccountKind; balance: number; limit?: number }) =>
  api<{ ok: boolean; id: number }>('/api/accounts', {
    method: 'POST',
    body: JSON.stringify(body),
  })
export const updateAccount = (id: number, body: { balance?: number; limit?: number; name?: string }) =>
  api<{ ok: boolean; id: number; asOf: string }>(`/api/accounts/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
export const repayAccount = (id: number, fromId: number, amount: number) =>
  api<{ ok: boolean; amount: number; fromBalance: number; toBalance: number }>(`/api/accounts/${id}/repay`, {
    method: 'POST',
    body: JSON.stringify({ from_id: fromId, amount }),
  })
export const deleteAccount = (id: number) =>
  api<{ ok: boolean }>(`/api/accounts/${id}`, { method: 'DELETE' })
export const getTodos = () => api<Todo[]>('/api/todos')
export const completeTodo = (id: number) => api<{ ok: boolean }>(`/api/todos/${id}/complete`, { method: 'PATCH' })
export const patchTodo = (id: number, body: Record<string, unknown>) => api<{ ok: boolean }>(`/api/todos/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
export const createTodo = (body: Record<string, unknown>) =>
  api<{ ok: boolean; id: number }>('/api/todos', { method: 'POST', body: JSON.stringify(body) })

export type HomeworkItem = { title: string; due: string | null; advanceMinutes: number }
/** 学习通作业截图/文字 → 待办草案（不写库） */
export const parseHomework = (body: { text?: string; image?: string }) =>
  api<{ ok: boolean; items: HomeworkItem[] }>('/api/homework/parse',
    { method: 'POST', body: JSON.stringify(body) })
export const createTodosBatch = (items: HomeworkItem[]) =>
  api<{ ok: boolean; created: number; skipped: number }>('/api/todos/batch',
    { method: 'POST', body: JSON.stringify({ items }) })
export const deleteTodo = (id: number) =>
  api<{ ok: boolean }>(`/api/todos/${id}`, { method: 'DELETE' })
export const quickExpense = (text: string, type?: 'expense' | 'income') =>
  api<{ ok: boolean; message?: string; type?: string }>('/api/quick', {
    method: 'POST',
    body: JSON.stringify({ text, type }),
  })

export type ExpenseQuery = {
  month?: string
  q?: string
  account?: string
  category?: string
  type?: string
  from?: string
  to?: string
  limit?: number
}

export const getExpenses = (month?: string) =>
  api<Expense[]>(`/api/expenses${month ? `?month=${encodeURIComponent(month)}` : '?limit=500'}`)

export const searchExpenses = (query: ExpenseQuery) => {
  const params = new URLSearchParams()
  if (query.month) params.set('month', query.month)
  if (query.q) params.set('q', query.q)
  if (query.account) params.set('account', query.account)
  if (query.category) params.set('category', query.category)
  if (query.type) params.set('type', query.type)
  if (query.from) params.set('from', query.from)
  if (query.to) params.set('to', query.to)
  params.set('limit', String(query.limit ?? 500))
  return api<Expense[]>(`/api/expenses?${params.toString()}`)
}

export const transferMoney = (body: { from: string; to: string; amount: number; date?: string; note?: string }) =>
  api<{ ok: boolean }>('/api/transfer', { method: 'POST', body: JSON.stringify(body) })

export const reimburseExpense = (id: number, body: { account: string; amount?: number; date?: string }) =>
  api<{ ok: boolean }>(`/api/expenses/${id}/reimburse`, { method: 'POST', body: JSON.stringify(body) })
export const createExpense = (body: Record<string, unknown>) =>
  api<{ ok: boolean; id: number }>('/api/expenses', { method: 'POST', body: JSON.stringify({ type: 'expense', ...body }) })
export const updateExpense = (id: number, body: Record<string, unknown>) =>
  api<{ ok: boolean }>(`/api/expenses/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
export const deleteExpense = (id: number) =>
  api<{ ok: boolean }>(`/api/expenses/${id}`, { method: 'DELETE' })

export const getCategories = () => api<CategoryBook>('/api/categories')
export const saveCategories = (expense: Category[], income: Category[]) =>
  api<{ ok: boolean }>('/api/categories', { method: 'PUT', body: JSON.stringify({ expense, income }) })

export const getTimetable = () => api<Partial<Timetable>>('/api/timetable')
export const saveTimetable = (tt: Timetable) =>
  api<{ ok: boolean }>('/api/timetable', { method: 'PUT', body: JSON.stringify(tt) })
/** 学习通课表二维码导入：url 是二维码里解出来的分享链接 */
export const importTimetableQr = (url: string) =>
  api<{
    ok: boolean
    courses: Course[]
    totalWeeks: number
    week1Monday?: string
    periods?: Record<string, { start: string; end: string }>
    meta?: { lessons?: number; failedWeeks?: number }
  }>('/api/timetable/qr', { method: 'POST', body: JSON.stringify({ url }) })
/** 桌面小组件：只读令牌（只能读快照，不能改数据） */
export const getWidgetToken = () => api<{ token: string }>('/api/widget/token')
export const createWidgetToken = (rotate = false) =>
  api<{ token: string }>('/api/widget/token', { method: 'POST', body: JSON.stringify({ rotate }) })

export const getSettings = () => api<Settings>('/api/settings')
export const saveSettings = (body: Record<string, unknown>) =>
  api<{ ok: boolean }>('/api/settings', { method: 'PUT', body: JSON.stringify(body) })
export const getPushKey = () => api<{ key: string; devices: number }>('/api/push/vapid')

export const pushSubscribe = (subscription: Record<string, unknown>) =>
  api<{ ok: boolean; devices: number }>('/api/push/subscribe', {
    method: 'POST',
    body: JSON.stringify({ subscription }),
  })
export const pushUnsubscribe = (endpoint?: string) =>
  api<{ ok: boolean }>('/api/push/unsubscribe', {
    method: 'POST',
    body: JSON.stringify({ endpoint: endpoint || '' }),
  })
export const pushTest = () =>
  api<{ ok: boolean; sent: number }>('/api/push/test', { method: 'POST', body: '{}' })

export type PushMessage = {
  kind: 'brief' | 'preview'
  day: string
  title: string
  short: string
  detail: Record<string, unknown>
}
export const getLastPush = () =>
  api<{ ok: boolean; message: PushMessage | null }>('/api/push/last')
export const rebuildPush = (kind?: 'brief' | 'preview', send = false) =>
  api<{ ok: boolean; message: PushMessage; sent: number }>('/api/push/preview', {
    method: 'POST',
    body: JSON.stringify({ kind, send }),
  })

export type AiChatHistory = { role: 'user' | 'assistant'; content: string }
export type AiExpenseAction = {
  type: 'expense'
  summary?: string
  data: {
    entryType?: 'expense' | 'income'
    amount: number
    date: string
    category: string
    subcategory?: string
    note?: string
    account?: string | null
    book?: string
    payee?: string
  }
}
export type AiTodoAction = {
  type: 'todo'
  summary?: string
  data: {
    title: string
    due: string | null
    advanceMinutes?: number
  }
}
export type AiAction = AiExpenseAction | AiTodoAction
export type AiChatResult = { reply: string; action: AiAction | null }
/**
 * 流式对话：每收到一小段文字就回调 onToken，返回最终的完整回答和确认卡。
 * 服务端用 SSE（data: {...}\n\n）推送，事件有三种：{t} 文字、{done, reply, action}、{error}。
 */
export async function aiChatStream(
  body: { message: string; image?: string; history?: AiChatHistory[] },
  onToken: (chunk: string) => void,
): Promise<AiChatResult> {
  const tk = token()
  const r = await fetch('/api/ai/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(tk ? { Authorization: `Bearer ${tk}` } : {}) },
    body: JSON.stringify(body),
  })
  if (!r.ok || !r.body) {
    const text = await r.text().catch(() => '')
    let msg = text
    try { msg = JSON.parse(text).error || text } catch { /* 原样用文本 */ }
    throw new Error(msg || String(r.status))
  }
  const reader = r.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let reply = ''
  let action: AiAction | null = null
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let cut = buffer.indexOf('\n\n')
    while (cut >= 0) {
      const block = buffer.slice(0, cut)
      buffer = buffer.slice(cut + 2)
      const line = block.split('\n').find(l => l.startsWith('data:'))
      if (line) {
        try {
          const evt = JSON.parse(line.slice(5).trim())
          if (evt.error) throw new Error(String(evt.error))
          if (evt.t) { reply += evt.t; onToken(evt.t) }
          if (evt.done) {
            action = evt.action || null
            if (typeof evt.reply === 'string' && evt.reply) reply = evt.reply
          }
        } catch (e) {
          if (e instanceof Error && e.message && !e.message.startsWith('Unexpected')) throw e
        }
      }
      cut = buffer.indexOf('\n\n')
    }
  }
  return { reply, action }
}

export const fmtMoney = (n: number) => n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** 窄容器专用：上万就写成「20.0万」，保证小方块里读得到完整量级 */
export const fmtMoneyShort = (n: number) => {
  if (!Number.isFinite(n)) return '0'
  const abs = Math.abs(n)
  // 上万才缩写（「20.0万」），一万以下保留角分——小卡靠字号自适应塞得下
  if (abs >= 10000) return `${(n / 10000).toFixed(1)}万`
  return n.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
}
export const fmtStamp = (s?: string | null) => {
  if (!s) return '—'
  const t = String(s).replace('T', ' ')
  return t.length >= 16 ? t.slice(5, 16) : t.slice(0, 10)
}
