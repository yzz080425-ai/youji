import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { aiChatStream, createExpense, createTodo, errText, fmtMoney, fmtStamp } from '../api'
import type { AiAction, AiChatHistory } from '../api'
import useToast from './useToast'
import { appGo } from '../lib/nav'
import './AiDock.css'

type ActionStatus = 'pending' | 'saving' | 'saved' | 'cancelled' | 'error'
type ChatAction = AiAction & { status: ActionStatus; error?: string }
type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
  image?: string
  action?: ChatAction
}

const STORE_KEY = 'lc_ai_chat_v1'
const AI_RESET_KEY = 'lc_ai_reset_20261212'
const MAX_SAVED = 40
const FAB_POS_KEY = 'lc_ai_fab_pos'
const TAB_WIDTH = 28

const SUGGESTIONS = [
  '本月花了多少？',
  '明天有什么课？',
  '我还剩哪些待办？',
  '午饭 18 微信',
  '明天 9 点交作业',
]

const welcome = (): ChatMessage => ({
  id: 'welcome',
  role: 'assistant',
  text: '我是友记小助，可以帮你记一笔、加待办、看课表和开销。说一句，或者发一张小票 / 截图给我。',
})

const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`

function loadMessages(): ChatMessage[] {
  try {
    if (!localStorage.getItem(AI_RESET_KEY)) {
      localStorage.removeItem(STORE_KEY)
      localStorage.setItem(AI_RESET_KEY, '1')
    }
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) return [welcome()]
    const arr = JSON.parse(raw)
    if (!Array.isArray(arr) || arr.length === 0) return [welcome()]
    const clean = arr
      .filter(m => m && typeof m.id === 'string' && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
      .map(m => ({
        ...m,
        text: m.id === 'welcome' ? welcome().text : m.text,
        image: undefined,
        action: m.action
          ? {
              ...m.action,
              status: m.action.status === 'saved' || m.action.status === 'cancelled' || m.action.status === 'error'
                ? m.action.status
                : 'pending',
            }
          : undefined,
      }))
    return clean.length ? clean : [welcome()]
  } catch {
    return [welcome()]
  }
}

function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('图片读取失败'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('图片格式不支持'))
      img.onload = () => {
        const max = 1400
        const scale = Math.min(1, max / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('图片处理失败'))
          return
        }
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      img.src = String(reader.result || '')
    }
    reader.readAsDataURL(file)
  })
}

/**
 * 气泡用的是 white-space: pre-wrap，模型回复开头/结尾的换行会被原样渲染成空行。
 * 这里去掉首尾空白，中间的空行保留。
 *
 * 注意：必须放在组件外面。放在组件里而使用点在它之前，会触发 const 的暂时性死区，
 * 整个 App 直接白屏。
 */
const cleanText = (t: string) => t.replace(/^\s*\n+/, '').replace(/\n+\s*$/, '')

export default function AiDock({ isFull, onExitFull }: { isFull: boolean; onExitFull?: () => void }) {
  const toast = useToast()
  const [messages, setMessages] = useState<ChatMessage[]>(loadMessages)
  const [input, setInput] = useState('')
  const [image, setImage] = useState<string | null>(null)
  const [imageName, setImageName] = useState('')
  const [sending, setSending] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  const [fullOpen, setFullOpen] = useState(isFull)
  const [sheetInstant, setSheetInstant] = useState(false)
  const [fabY, setFabY] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(FAB_POS_KEY)
      if (!raw) return null
      const p = JSON.parse(raw)
      if (typeof p?.y === 'number') return p.y
      return null
    } catch {
      return null
    }
  })
  const logRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const fabRef = useRef<HTMLButtonElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const dragState = useRef<{
    pointerId: number
    startX: number
    startY: number
    baseY: number
    movedX: number
    movedY: number
    dragging: boolean
    lastY?: number
    pullX?: number
    pulling?: boolean
  } | null>(null)

  useEffect(() => {
    try {
      const slim = messages.slice(-MAX_SAVED).map(m => ({ ...m, image: undefined }))
      localStorage.setItem(STORE_KEY, JSON.stringify(slim))
    } catch {
      /* ignore quota / disabled storage */
    }
  }, [messages])

  useEffect(() => {
    if (isFull) {
      setPanelOpen(false)
      setFullOpen(true)
      return
    }
    // 路由已经离开全屏小助（含被历史守卫改回来的情况），界面要跟着退出来。
    setFullOpen(false)
  }, [isFull])

  // 全屏页接管后，把拖动时临时加的透明度复位。
  useEffect(() => {
    const el = fabRef.current
    if (!el) return
    el.style.removeProperty('opacity')
  }, [fullOpen, panelOpen])

  // 记忆的位置可能在换了机型/横竖屏后越界，这里重新夹一次。
  useEffect(() => {
    const el = fabRef.current
    if (!el || fabY === null) return
    const y = clampY(fabY, el.offsetHeight)
    if (Math.abs(y - fabY) < 1) return
    setFabY(y)
    el.style.setProperty('--fab-y', `${y}px`)
    try {
      localStorage.setItem(FAB_POS_KEY, JSON.stringify({ y }))
    } catch {
      /* ignore */
    }
  }, [fabY])

  useEffect(() => {
    if (!fullOpen) setSheetInstant(false)
  }, [fullOpen])

  useEffect(() => {
    if (fullOpen) return
    const open = () => setPanelOpen(true)
    window.addEventListener('lc-open-ai', open)
    return () => window.removeEventListener('lc-open-ai', open)
  }, [fullOpen])

  useEffect(() => {
    if (!fullOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [fullOpen])

  function closeFull() {
    setFullOpen(false)
    setSheetInstant(false)
    // 回到拉出小助之前所在的那一页，而不是固定回总览。
    if (onExitFull) onExitFull()
    else appGo('#/')
  }

  useEffect(() => {
    if (!panelOpen && !fullOpen) return
    const timer = window.setTimeout(() => inputRef.current?.focus(), 160)
    return () => window.clearTimeout(timer)
  }, [panelOpen, fullOpen])

  useEffect(() => {
    if (!panelOpen && !fullOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (fullOpen) closeFull()
      else setPanelOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [panelOpen, fullOpen])

  useEffect(() => {
    const el = logRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, sending, panelOpen, fullOpen])

  function setActionStatus(id: string, status: ActionStatus, error?: string) {
    setMessages(prev => prev.map(m => {
      if (m.id !== id || !m.action) return m
      return { ...m, action: { ...m.action, status, error } }
    }))
  }

  async function send(raw?: string) {
    if (sending) return
    const text = (raw ?? input).trim()
    if (!text && !image) return
    const img = image
    const history: AiChatHistory[] = messages
      .filter(m => m.text.trim())
      .slice(-10)
      .map(m => ({ role: m.role, content: m.text }))
    const userMessage: ChatMessage = {
      id: newId(),
      role: 'user',
      text: text || '请看看这张图片。',
      image: img || undefined,
    }
    setMessages(prev => [...prev, userMessage])
    setInput('')
    setImage(null)
    setImageName('')
    setSending(true)
    // 先放一条空的助手消息，边收边往里填字
    const assistantId = newId()
    setMessages(prev => [...prev, { id: assistantId, role: 'assistant', text: '' }])
    try {
      const result = await aiChatStream(
        { message: userMessage.text, image: img || undefined, history },
        chunk => {
          setMessages(prev => prev.map(m => (
            m.id === assistantId ? { ...m, text: m.text + chunk } : m
          )))
        },
      )
      const action: ChatAction | undefined = result.action
        ? { ...result.action, status: 'pending' }
        : undefined
      setMessages(prev => prev.map(m => (
        m.id === assistantId
          ? {
              ...m,
              text: result.reply || (action ? '我整理好了，请确认下面的卡片。' : '我没太理解，可以再说具体一点吗？'),
              action,
            }
          : m
      )))
    } catch (e) {
      setMessages(prev => prev.map(m => (
        m.id === assistantId ? { ...m, text: '我这边没连上：' + errText(e) } : m
      )))
    } finally {
      setSending(false)
    }
  }

  async function confirmAction(id: string) {
    const message = messages.find(m => m.id === id)
    const action = message?.action
    if (!action || action.status !== 'pending') return
    setActionStatus(id, 'saving')
    try {
      if (action.type === 'expense') {
        const entryType = action.data.entryType === 'income' ? 'income' : 'expense'
        await createExpense({
          type: entryType,
          amount: action.data.amount,
          date: action.data.date,
          category: action.data.category,
          subcategory: action.data.subcategory || '',
          note: action.data.note || '',
          account: action.data.account || null,
          book: action.data.book || '日常',
          payee: action.data.payee || '',
          reimburse: 0,
          exclude_stats: 0,
          exclude_budget: 0,
        })
        toast.show(entryType === 'income' ? '已记收入' : '已记账')
      } else {
        await createTodo({
          title: action.data.title,
          due: action.data.due,
          advanceMinutes: action.data.advanceMinutes ?? 30,
        })
        toast.show('已添加待办')
      }
      setActionStatus(id, 'saved')
      window.dispatchEvent(new Event('lc-data-changed'))
    } catch (e) {
      setActionStatus(id, 'error', errText(e))
      toast.show(errText(e))
    }
  }

  function cancelAction(id: string) {
    const message = messages.find(m => m.id === id)
    if (!message?.action || message.action.status !== 'pending') return
    setActionStatus(id, 'cancelled')
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.show('只支持图片')
      return
    }
    try {
      const data = await compressImage(file)
      setImage(data)
      setImageName(file.name)
    } catch (err) {
      toast.show(errText(err))
    }
  }

  function newChat() {
    setMessages([welcome()])
    setInput('')
    setImage(null)
    setImageName('')
  }

  function actionCard(message: ChatMessage) {
    const action = message.action
    if (!action) return null
    const isExpense = action.type === 'expense'
    const isIncome = isExpense && action.data.entryType === 'income'
    const status = action.status
    return (
      <div className="ai-action" aria-live="polite">
        <div className="ai-action-hd">
          <span>{isExpense ? (isIncome ? (status === 'saved' ? '已记收入' : '待确认收入') : (status === 'saved' ? '已记账' : '待确认记账')) : (status === 'saved' ? '已添加' : '待确认待办')}</span>
          <span className="ai-action-status">{status === 'saving' ? '保存中…' : ''}</span>
        </div>
        {isExpense ? (
          <>
            <div className={`ai-action-amt${isIncome ? ' income' : ''}`}>{isIncome ? '+' : ''}¥{fmtMoney(action.data.amount)}</div>
            <div className="ai-action-line">
              {action.data.category}{action.data.subcategory ? ` / ${action.data.subcategory}` : ''}
              {action.data.note ? ` · ${action.data.note}` : ''}
            </div>
            <div className="ai-action-line dim">
              {fmtStamp(action.data.date)}{action.data.account ? ` · ${action.data.account}` : ''}{action.data.book ? ` · ${action.data.book}` : ''}
            </div>
          </>
        ) : (
          <>
            <div className="ai-action-title">{action.data.title}</div>
            <div className="ai-action-line dim">
              {action.data.due ? fmtStamp(action.data.due) : '无截止时间'}
              {action.data.advanceMinutes ? ` · 提前 ${action.data.advanceMinutes} 分钟` : ''}
            </div>
          </>
        )}
        {action.error ? <div className="ai-action-err">{action.error}</div> : null}
        {status === 'pending' ? (
          <div className="ai-action-btns">
            <button type="button" onClick={() => cancelAction(message.id)}>取消</button>
            <button type="button" className="primary" onClick={() => void confirmAction(message.id)}>
              {isExpense ? (isIncome ? '确认记收入' : '确认记账') : '确认添加'}
            </button>
          </div>
        ) : status === 'cancelled' ? <div className="ai-action-note">已取消</div> : null}
        {status === 'saved' ? <div className="ai-action-note ok">已保存</div> : null}
      </div>
    )
  }

  const chatLog = (
    <div className="ai-log" ref={logRef}>
      {messages.map(m => (
        <div className={`ai-msg ${m.role}`} key={m.id}>
          {m.image ? <img className="ai-image" src={m.image} alt="上传的图片" /> : null}
          {m.text ? <div className="ai-bubble">{cleanText(m.text)}</div> : null}
          {actionCard(m)}
        </div>
      ))}
      {messages.length <= 1 ? (
        <div className="ai-chips">
          {SUGGESTIONS.map(s => (
            <button type="button" key={s} onClick={() => void send(s)}>{s}</button>
          ))}
        </div>
      ) : null}
      {sending ? (
        <div className="ai-msg assistant">
          <div className="ai-bubble ai-thinking">友记小助正在想…</div>
        </div>
      ) : null}
    </div>
  )

  /** Clamp the tab's vertical centre inside the viewport using its real height. */
  function clampY(centerY: number, height: number) {
    const vh = window.innerHeight
    const half = height / 2
    // 手机上底部有固定导航栏，标签不要滑到它后面去。
    const navReserve = window.matchMedia('(max-width: 979.9px)').matches ? 68 : 8
    const min = half + 4
    const max = vh - half - navReserve
    if (max <= min) return min
    return Math.min(Math.max(min, centerY), max)
  }

  function onFabPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const el = fabRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    dragState.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseY: rect.top + rect.height / 2,
      movedX: 0,
      movedY: 0,
      dragging: false,
    }
    el.setPointerCapture?.(e.pointerId)
  }

  function onFabPointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const st = dragState.current
    const el = fabRef.current
    if (!st || !el || st.pointerId !== e.pointerId) return
    const dx = e.clientX - st.startX
    const dy = e.clientY - st.startY
    st.movedX = dx
    st.movedY = dy
    if (!st.dragging && Math.hypot(dx, dy) < 4) return
    if (!st.dragging) {
      st.dragging = true
      // Drop transitions so every frame lands exactly under the finger.
      el.dataset.drag = ''
    }
    const y = clampY(st.baseY + dy, el.offsetHeight)
    // Vertical drag repositions the tab; horizontal drag pulls it away from the
    // left edge so the "pull to fullscreen" gesture tracks the finger.
    el.style.setProperty('--fab-y', `${y}px`)
    st.lastY = y

    // 横向向左拖 = 把整张 AI 纸从右边拉出来，跟着手指走。
    // 一旦开始横向拉动就锁定为「拉动模式」：中途往回拉也要跟着手指缩回去，
    // 否则纸会卡在半中间（之前就是往回拉时退出了拉动分支，位置再也没复位）。
    const horizontal = st.pulling || Math.abs(dx) > Math.abs(dy)
    if (horizontal) {
      const vw = window.innerWidth
      st.pulling = true
      st.pullX = Math.min(Math.max(0, -dx), vw)
      const sheet = sheetRef.current
      if (sheet) {
        sheet.classList.add('dragging')
        // 纸从右边滑进来，它的左边缘跟着手指。
        sheet.style.transform = `translate3d(${vw - st.pullX}px, 0, 0)`
      }
      // 书签骑在纸的左边缘（和主页的交界线上）。
      el.style.setProperty('--fab-x', `${Math.min(st.pullX, vw - TAB_WIDTH)}px`)
    } else {
      st.pulling = false
      el.style.setProperty('--fab-x', '0px')
    }
  }

  function onFabPointerUp(e: ReactPointerEvent<HTMLButtonElement>) {
    const st = dragState.current
    dragState.current = null
    const el = fabRef.current
    if (el) {
      delete el.dataset.drag
      el.style.setProperty('--fab-x', '0px')
    }
    if (!st || st.pointerId !== e.pointerId) return

    const sheet = sheetRef.current

    // 拉过屏幕一半才吸附到全屏，否则缩回去。
    if (st.pulling && typeof st.pullX === 'number') {
      const vw = window.innerWidth
      const commit = st.pullX >= vw / 2
      if (sheet) {
        sheet.classList.remove('dragging')
        sheet.style.transform = commit ? 'translate3d(0, 0, 0)' : 'translate3d(100%, 0, 0)'
      }
      setPanelOpen(false)
      if (commit) {
        // 标签先淡出，避免它从屏幕右边一路飞回左边。
        if (el) {
          el.style.opacity = '0'
          el.style.setProperty('--fab-x', '0px')
        }
        setSheetInstant(true)
        window.setTimeout(() => {
          if (sheet) sheet.style.removeProperty('transform')
          setFullOpen(true)
          appGo('#/ai')
        }, 260)
      } else {
        if (el) el.style.setProperty('--fab-x', '0px')
        window.setTimeout(() => {
          if (sheet) sheet.style.removeProperty('transform')
        }, 280)
      }
      st.pulling = false
      st.pullX = 0
      return
    }

    if (!st.dragging) {
      // 全屏时点一下标签就把纸收回去。
      if (fullOpen) closeFull()
      else setPanelOpen(v => !v)
      return
    }

    // Snap back to the screen's left edge and remember the height.
    if (el && typeof st.lastY === 'number') {
      el.style.setProperty('--fab-y', `${st.lastY}px`)
      setFabY(st.lastY)
      try {
        localStorage.setItem(FAB_POS_KEY, JSON.stringify({ y: st.lastY }))
      } catch {
        /* ignore */
      }
    }
  }

  const composer = (
    <div className="ai-composer">
      {image ? (
        <div className="ai-preview">
          <img src={image} alt="待发送图片" />
          <span>{imageName || '图片'}</span>
          <button type="button" aria-label="移除图片" onClick={() => { setImage(null); setImageName('') }}>×</button>
        </div>
      ) : null}
      <div className="ai-input-row">
        {/* 用 label 包住 input：iOS 上「点到透明 input 本身」比「JS 触发 display:none 的 input」可靠得多 */}
        <label className="ai-attach" aria-label="添加图片">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="ai-file"
            onChange={e => void onFile(e)}
          />
          <span aria-hidden="true">＋</span>
        </label>
        <textarea
          ref={inputRef}
          rows={1}
          value={input}
          placeholder="说一句记账 / 待办，或发张图…"
          onChange={e => setInput(e.target.value)}
          onKeyDown={(e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void send()
            }
          }}
        />
        <button
          type="button"
          className="ai-send"
          aria-label="发送"
          disabled={sending || (!input.trim() && !image)}
          onClick={() => void send()}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 19V5M6 11l6-6 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </div>
  )

  const fullPage = (
    <div className="ai-full-inner">
      <header className="ai-head ai-head-full">
        <button type="button" className="ai-head-btn ai-back" aria-label="返回" onClick={closeFull}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="ai-title">
          <strong>友记小助</strong>
          <span>记账 / 待办 / 课表</span>
        </div>
        <button type="button" className="ai-head-btn" aria-label="新对话" onClick={newChat}>＋</button>
      </header>
      {chatLog}
      {composer}
    </div>
  )

// Restore the remembered height; the left edge comes from CSS.
  // 备注：全屏时左侧不再需要标签，所以全屏分支不渲染它。
  const fabStyle = ({
    ...(fabY !== null ? { '--fab-y': `${fabY}px` } : {}),
  } as CSSProperties)

  if (fullOpen) {
    return (
      <>
        <div
          className={`ai-full${sheetInstant ? ' instant' : ''}`}
          role="dialog"
          aria-label="友记小助"
        >
          {fullPage}
        </div>
        {toast.node}
      </>
    )
  }

  // 拖动中的预览：整张纸跟着手指从左边滑出来。
  const sheet = (
    <div
      ref={sheetRef}
      className="ai-sheet"
      aria-hidden="true"
      inert
    >
      {fullPage}
    </div>
  )

  return (
    <>
      {sheet}
      <section
        className={`ai-panel${panelOpen ? ' on' : ''}`}
        aria-label="友记小助"
        aria-hidden={!panelOpen}
        inert={!panelOpen}
      >
        <header className="ai-head">
          <div className="ai-title">
            <strong>友记小助</strong>
            <span>记账 / 待办 / 课表</span>
          </div>
          <div className="ai-head-actions">
            <button type="button" aria-label="展开为整页" onClick={() => { setPanelOpen(false); setSheetInstant(true); setFullOpen(true); appGo('#/ai') }}>⤢</button>
            <button type="button" aria-label="新对话" onClick={newChat}>＋</button>
            <button type="button" aria-label="关闭" onClick={() => setPanelOpen(false)}>×</button>
          </div>
        </header>
        {chatLog}
        {composer}
      </section>
      <button
        type="button"
        ref={fabRef}
        className={`ai-fab${panelOpen ? ' on' : ''}`}
        aria-label={panelOpen ? '收起友记小助' : '打开友记小助'}
        aria-expanded={panelOpen}
        style={fabStyle}
        onPointerDown={onFabPointerDown}
        onPointerMove={onFabPointerMove}
        onPointerUp={onFabPointerUp}
        onPointerCancel={onFabPointerUp}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setPanelOpen(v => !v)
          }
        }}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3.5l1.5 4.6 4.5 1.6-4.5 1.7L12 16l-1.5-4.6L6 9.7l4.5-1.6L12 3.5Z" fill="currentColor" />
          <path d="M19 15l.7 2.1 2.1.7-2.1.7L19 20.6l-.7-2.1-2.1-.7 2.1-.7L19 15Z" fill="currentColor" opacity=".8" />
          <path d="M5.5 17l.5 1.6 1.6.5-1.6.5-.5 1.6-.5-1.6-1.6-.5 1.6-.5.5-1.6Z" fill="currentColor" opacity=".65" />
        </svg>
      </button>
      {toast.node}
    </>
  )
}
