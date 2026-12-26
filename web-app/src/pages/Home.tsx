import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { completeTodo, createTodo, deleteTodo, errText, fmtMoney, fmtMoneyShort, fmtStamp, getDashboard, patchTodo, quickExpense } from '../api'
import AnimatedList from '../components/AnimatedList'
import InkCheckbox from '../components/InkCheckbox'
import SlingButton from '../components/SlingButton'
import SwipeRow from '../components/SwipeRow'
import TodoEditDrawer from '../components/TodoEditDrawer'
import WeekSheet from '../components/WeekSheet'
import PushEnvelope from '../components/PushEnvelope'
import './Clipboard.css'
import type { TodoEditValues } from '../components/TodoEditDrawer'
import useToast from '../components/useToast'
import { parseTodoInput } from '../lib/todoParse'
import type { Dashboard, Todo } from '../types'
import { hasSwiped } from '../lib/swipeHint'

const FREE = ['今天没有课，睡到自然醒也是正经事。', '空档日——留点时间给自己吧。', '一整天都归你安排，别全交给手机。', '今天不赶时间，慢慢来。']
const DONE = ['今天的课都上完了，收工。', '上完了——剩下的时间归你自己。', '辛苦了，今天又往前走了一小步。', '全部搞定，记得早点睡。']

const PencilIcon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M4 20h4L19 9a2.83 2.83 0 0 0-4-4L4 16v4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="m13.5 6.5 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

/** 把截止时间说成「今天 18:30 / 明天 23:59 / 已过期」，比裸时间戳直观 */
function dueLabel(due: string) {
  const when = new Date(String(due).replace(' ', 'T'))
  if (Number.isNaN(when.getTime())) return { text: fmtStamp(due), overdue: false }
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const dayDiff = Math.round(
    (new Date(when.getFullYear(), when.getMonth(), when.getDate()).getTime() - startOfToday) / 86400000,
  )
  const hhmm = `${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`
  if (when.getTime() < now.getTime()) {
    return { text: `已过期 · ${when.getMonth() + 1}-${when.getDate()} ${hhmm}`, overdue: true }
  }
  if (dayDiff === 0) return { text: `今天 ${hhmm}`, overdue: false }
  if (dayDiff === 1) return { text: `明天 ${hhmm}`, overdue: false }
  return { text: `${when.getMonth() + 1}-${when.getDate()} 周${'日一二三四五六'[when.getDay()]}`, overdue: false }
}

type Props = {
  onOpenAccounts: () => void
}

type ComposerMode = 'expense' | 'todo'

export default function Home({ onOpenAccounts }: Props) {
  const toast = useToast()
  const composerRef = useRef<HTMLInputElement>(null)
  const [d, setD] = useState<Dashboard | null>(null)
  const [err, setErr] = useState('')
  const [mode, setMode] = useState<ComposerMode>('expense')
  // 记账模式下再分支出/收入：默认支出，点一下切成收入
  const [kind, setKind] = useState<'expense' | 'income'>('expense')
  const [weekOpen, setWeekOpen] = useState(false)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [editingTodo, setEditingTodo] = useState<Todo | null>(null)
  const [checking, setChecking] = useState<number | null>(null)

  const load = () => getDashboard().then(setD).catch(e => setErr(errText(e)))
  useEffect(() => { load() }, [])
  useEffect(() => {
    const refresh = () => {
      void getDashboard().then(setD).catch(e => setErr(errText(e)))
    }
    window.addEventListener('lc-data-changed', refresh)
    return () => window.removeEventListener('lc-data-changed', refresh)
  }, [])

  async function finish(id: number) {
    if (checking === id) return
    setChecking(id)
    // 先让手绘的勾画完，再去提交，不然勾还没落笔这行就没了
    await new Promise(resolve => window.setTimeout(resolve, 260))
    try {
      await completeTodo(id)
      if (d && d.todos.length <= 6) setExpanded(false)
      load()
    } catch (e) {
      setErr(errText(e))
      setChecking(null)
    }
  }

  async function removeTodo(id: number) {
    try {
      await deleteTodo(id)
      if (d && d.todos.length <= 6) setExpanded(false)
      toast.show('已删除待办')
      await load()
    } catch (e) {
      toast.show(errText(e))
    }
  }

  function openEdit(t: Todo) {
    setEditingTodo(t)
  }

  async function saveTodo(todo: Todo, values: TodoEditValues) {
    try {
      await patchTodo(todo.id, { ...values })
      toast.show('已保存')
      await load()
    } catch (e) {
      toast.show(errText(e))
      throw e
    }
  }

  async function send() {
    const value = text.trim()
    if (!value || sending) return
    setSending(true)
    try {
      if (mode === 'expense') {
        const res = await quickExpense(value, kind)
        toast.show(res.message || '已记录')
      } else {
        const parsed = parseTodoInput(value)
        await createTodo({ title: parsed.title, due: parsed.due, advanceMinutes: 30 })
        toast.show(parsed.due
          ? `已加待办：${parsed.title} · ${fmtStamp(parsed.due)}`
          : `已加待办：${parsed.title}`)
      }
      setText(current => (current === value ? '' : current))
      await load()
      // 回车/发送之后收起键盘：手机上一行字已经提交了，键盘还杵着挡半屏
      composerRef.current?.blur()
    } catch (e2) {
      toast.show(errText(e2))
    } finally {
      setSending(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void send()
  }

  if (!d) return <div className="page"><p className="hint">{err || '加载中…'}</p></div>

  const m = d.money
  const pct = Math.min(100, Math.round((m.spentRatio || 0) * 100))
  const noClass = !(d.todayCount > 0)
  const pool = noClass ? FREE : DONE
  // 今天还有几节课没上：按每节课的结束时间比，下午的课别被算成「已上完」
  const nowHm = new Date().toTimeString().slice(0, 5)
  const leftToday = d.schedule.filter(c => (c.end || '99:99') >= nowHm)
  const classState = noClass ? '没课' : leftToday.length > 0 ? `还剩 ${leftToday.length} 节` : '已上完'
  const preview = mode === 'todo' && text.trim() ? parseTodoInput(text) : null

  const wd = '日一二三四五六'[new Date(d.date + 'T00:00:00').getDay()]
  const [mo, da] = d.date.split('-').slice(1)
  const seed = Number(mo) * 31 + Number(da)
  const nextId = d.next?.id
  const nextCountdown = d.next?.countdown || ''

  const todoRow = (t: Todo) => (
    <SwipeRow
      key={t.id}
      className="home-swipe"
      label={`待办：${t.title}`}
      height={61}
      radius={0}
      rowColor="var(--paper-light)"
      textColor="var(--ink)"
      actionColor="#c2412d"
      drawerColor="#5a554e"
      actionWidth={80}
      resistance={0.85}
      actions={[
        { id: 'delete', label: '删除' },
        { id: 'edit', label: '编辑', icon: PencilIcon, color: '#5a554e', onSelect: () => openEdit(t) },
      ]}
      onCommit={() => { void removeTodo(t.id) }}
    >
      <div className={t.id === nextId ? 'li is-next' : 'li'}>
        <InkCheckbox
          checked={checking === t.id}
          seed={t.id}
          label={`完成：${t.title}`}
          onToggle={() => void finish(t.id)}
        />
        <div className="li-b"><div className="ti">{t.title}</div>
          <div className="me">{t.due
            ? (() => {
                const info = dueLabel(t.due)
                return <span className={info.overdue ? 'over' : undefined}>{info.text}</span>
              })()
            : '无截止时间'}</div></div>
        {t.id === nextId && nextCountdown && nextCountdown !== '已过期'
          ? <span className="li-cd">{nextCountdown}</span>
          : null}
      </div>
    </SwipeRow>
  )

  return <div className="page page-home">
    <h1>{Number(mo)}月{Number(da)}日 周{wd}</h1>
    <p className="meta">第 {d.week} 周 · {d.plan === 'pro' ? '专业版' : '免费版'}</p>

    <div
      className="hero hero-link"
      role="button"
      tabIndex={0}
      aria-label="查看账户资产"
      onClick={onOpenAccounts}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpenAccounts()
        }
      }}
    >
      <div className="hero-hd">
        <span>资产合计</span>
      </div>
      <div className="hero-num"><small>¥</small>{fmtMoney(m.assets)}</div>
      <div className="hero-sub">
        本月可花剩 ¥{fmtMoney(m.left)}　·　今日 ¥{fmtMoney(m.todaySpent)}
      </div>
      <div className="bar"><i style={{ width: pct + '%' }} /></div>
    </div>

    <AnimatedList className="minis" itemSelector=".mini">
      <div className="mini"><div className="k">本月已花</div><div className="v">¥{fmtMoneyShort(m.monthSpent)}</div></div>
      <div className="mini"><div className="k">待办</div><div className="v">{d.todos.length} 条</div></div>
        <div className="mini"><div className="k">今日课程</div><div className="v">{classState}</div></div>
    </AnimatedList>

    <PushEnvelope />

    <section className="clip" aria-label="待办写字板">
      {/* 夹子分两半：后半在纸下面，前半压住纸的上沿 */}
      <span className="clip-grip-back" aria-hidden="true"><i /></span>
      <span className="clip-grip" aria-hidden="true" />
      <div className="clip-sheet">
        <div className="clip-hd">
          <span className="clip-title">待办</span>
          <span className="clip-count">{d.todos.length ? `${d.todos.length} 条` : '清空'}</span>
        </div>
        {d.todos.length === 0
          ? <p className="clip-empty">没有未完成的事，今天很轻松。</p>
          : (
            <>
              {/* 左滑手势看不出来，第一次进来提一句；左滑过一次就不出现了 */}
              {!hasSwiped() ? <p className="hint swipe-hint">左滑可以编辑或删除</p> : null}
              <AnimatedList className="home-todo-list" itemSelector=".li">
                {d.todos.slice(0, 5).map(todoRow)}
              </AnimatedList>
              {d.todos.length > 5 ? (
                <div
                  id="home-todo-extra"
                  className={`home-extra${expanded ? ' open' : ''}`}
                  aria-hidden={!expanded}
                  inert={!expanded}
                >
                  <div className="home-extra-inner">
                    {d.todos.slice(5).map(todoRow)}
                  </div>
                </div>
              ) : null}
              {d.todos.length > 5 ? (
                <button
                  type="button"
                  className="home-more"
                  aria-expanded={expanded}
                  aria-controls="home-todo-extra"
                  onClick={() => setExpanded(v => !v)}
                >
                  {expanded ? '收起' : `展开剩余 ${d.todos.length - 5} 条`}
                  <span className="chev" aria-hidden="true">›</span>
                </button>
              ) : null}
            </>
          )}
      </div>
    </section>

    <div className="sec-hd">
      <span>今日课表</span>
      <button type="button" className="link week-link" onClick={() => setWeekOpen(true)}>
        本周课表 ›
      </button>
    </div>
    {d.schedule.length > 0
      ? (
        <AnimatedList className="home-schedule" itemSelector=".cr">
          {d.schedule.map((c, i) => (
            <div className={`cr${(c.end || '99:99') < nowHm ? ' done' : ''}`} key={i}><div className="h">{c.start}</div>
              <div><div className="n">{c.name}</div><div className="l">{c.location}</div></div></div>
          ))}
        </AnimatedList>
      )
      : <div className="empty"><div className="e1">{noClass ? '今天没课' : '今天的课都上完了'}</div>
          <div className="e2">{pool[seed % pool.length]}</div></div>}

    {err && <p className="hint">{err}</p>}

    <form className="composer" onSubmit={submit}>
      <div className="composer-tabs" role="group" aria-label="输入类型">
        <button
          type="button"
          className={mode === 'expense' ? 'on' : undefined}
          aria-pressed={mode === 'expense'}
          disabled={sending}
          onClick={() => setMode('expense')}
        >
          记账
        </button>
        <button
          type="button"
          className={mode === 'todo' ? 'on' : undefined}
          aria-pressed={mode === 'todo'}
          disabled={sending}
          onClick={() => setMode('todo')}
        >
          待办
        </button>
        {mode === 'expense' ? (
          <button
            type="button"
            className={`composer-kind${kind === 'income' ? ' on income' : ''}`}
            aria-pressed={kind === 'income'}
            disabled={sending}
            onClick={() => setKind(kind === 'income' ? 'expense' : 'income')}
          >
            {kind === 'income' ? '+ 收入' : '− 支出'}
          </button>
        ) : null}
      </div>
      <div className="composer-line">
        <input
          ref={composerRef}
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder={mode === 'expense'
            ? (kind === 'income' ? '说一句：生活费 1500 ／ 工资 3000 微信' : '说一句：午饭 18 ／ 奶茶 12 微信')
            : '说一句：明天 9 点开会 ／ 周五交作业'}
          aria-label={mode === 'expense' ? '快速记账' : '快速添加待办'}
        />
        <SlingButton
          size={44}
          disabled={!text.trim() || sending}
          onSend={() => { void send() }}
          ariaLabel="发送"
          padColor="var(--accent)"
          iconColor="#ffffff"
          accentColor="var(--accent)"
          wellColor="#ece6da"
          bandColor="#a4502a"
          maxPull={96}
          armAt={36}
          strokeWidth={2.5}
        />
      </div>
      {mode === 'todo' && preview ? (
        <p className="composer-preview">
          将添加：<strong>{preview.title}</strong>
          {preview.due ? <>　<span className="due">{fmtStamp(preview.due)}</span></> : <>　无截止时间</>}
        </p>
      ) : null}
    </form>

    <TodoEditDrawer
      todo={editingTodo}
      onClose={() => setEditingTodo(null)}
      onSave={saveTodo}
    />

    <WeekSheet
      open={weekOpen}
      onClose={() => setWeekOpen(false)}
      week={d.weekSchedule || []}
      weekNo={d.week}
    />

    {toast.node}
  </div>
}
