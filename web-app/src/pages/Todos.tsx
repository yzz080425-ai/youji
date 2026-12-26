import { useCallback, useEffect, useRef, useState } from 'react'
import Shredder from '../components/Shredder'
import AnimatedList from '../components/AnimatedList'
import SwipeRow from '../components/SwipeRow'
import Drawer from '../components/Drawer'
import TodoEditDrawer from '../components/TodoEditDrawer'
import type { TodoEditValues } from '../components/TodoEditDrawer'
import useToast from '../components/useToast'
import { completeTodo, createTodosBatch, errText, fmtStamp, getTodos, parseHomework, patchTodo } from '../api'
import type { HomeworkItem } from '../api'
import { shrinkImage } from '../lib/image'
import type { Todo } from '../types'
import './Todos.css'

/** 与后端 now_iso() 一致：本地时间、无时区后缀。 */
function localStamp() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

const PencilIcon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M4 20h4L19 9a2.83 2.83 0 0 0-4-4L4 16v4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="m13.5 6.5 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

const UndoIcon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M9 8 4 13l5 5M4 13h10a5 5 0 0 1 0 10h-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export default function Todos({ onBack }: { onBack: () => void }) {
  const toast = useToast()
  const [todos, setTodos] = useState<Todo[] | null>(null)
  const [err, setErr] = useState('')
  const [editing, setEditing] = useState<Todo | null>(null)
  // 学习通作业导入（截图/粘贴 → AI 拆成待办）
  const [hwOpen, setHwOpen] = useState(false)
  const [hwText, setHwText] = useState('')
  const [hwImage, setHwImage] = useState('')
  const [hwName, setHwName] = useState('')
  const [hwBusy, setHwBusy] = useState(false)
  const [hwItems, setHwItems] = useState<HomeworkItem[] | null>(null)
  const [hwPicked, setHwPicked] = useState<number[]>([])
  const hwFileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(() => {
    void getTodos()
      .then(list => {
        setTodos(list)
        setErr('')
      })
      .catch(e => {
        setErr(errText(e))
        setTodos([])
      })
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const refresh = () => load()
    window.addEventListener('lc-data-changed', refresh)
    return () => window.removeEventListener('lc-data-changed', refresh)
  }, [load])

  const open = (todos ?? []).filter(t => !t.done)
  const done = (todos ?? []).filter(t => t.done)
  const stageHeight = open.length === 0 ? 170 : Math.min(430, 132 + open.length * 81)

  function openHw() {
    setHwText('')
    setHwImage('')
    setHwName('')
    setHwItems(null)
    setHwPicked([])
    setHwOpen(true)
  }

  async function onHwFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.show('选一张作业列表的截图')
      return
    }
    try {
      const dataUrl = await shrinkImage(file, 1600)
      setHwImage(dataUrl)
      setHwName(file.name)
    } catch (err) {
      toast.show(errText(err))
    }
  }

  async function runHwParse() {
    if (hwBusy) return
    if (!hwText.trim() && !hwImage) {
      toast.show('贴一段作业文字，或选一张截图')
      return
    }
    setHwBusy(true)
    try {
      const res = await parseHomework({
        text: hwText.trim() || undefined,
        image: hwImage || undefined,
      })
      const items = res.items || []
      if (!items.length) {
        toast.show('没认出作业，换个内容再试')
        return
      }
      setHwItems(items)
      setHwPicked(items.map((_, i) => i))
    } catch (e) {
      toast.show(errText(e))
    } finally {
      setHwBusy(false)
    }
  }

  async function confirmHw() {
    if (!hwItems || !hwPicked.length || hwBusy) return
    setHwBusy(true)
    try {
      const chosen = hwPicked.map(i => hwItems[i]).filter(Boolean)
      const res = await createTodosBatch(chosen)
      toast.show(res.created
        ? `已加入 ${res.created} 条待办${res.skipped ? `，${res.skipped} 条重复跳过` : ''}`
        : '这些作业已经在待办里了')
      setHwOpen(false)
      load()
      window.dispatchEvent(new Event('lc-data-changed'))
    } catch (e) {
      toast.show(errText(e))
    } finally {
      setHwBusy(false)
    }
  }

  async function shred(todo: Todo) {
    try {
      await completeTodo(todo.id)
      setTodos(list => (list ?? []).map(t => (t.id === todo.id ? { ...t, done: 1, done_at: localStamp() } : t)))
      toast.show('已完成')
    } catch (e) {
      toast.show(errText(e))
      load()
    }
  }

  async function undoComplete(id: number) {
    try {
      await patchTodo(id, { done: 0 })
      toast.show('已撤销完成')
      load()
    } catch (e) {
      toast.show(errText(e))
      load()
    }
  }

  function openEdit(todo: Todo) {
    setEditing(todo)
  }

  async function saveTodo(todo: Todo, values: TodoEditValues) {
    try {
      await patchTodo(todo.id, { ...values })
      toast.show('已保存')
      load()
    } catch (e) {
      toast.show(errText(e))
      throw e
    }
  }

  return (
    <div className="page todos-page">
      <div className="page-hd">
        <div>
          <h1>全部待办</h1>
          <p className="meta">
            {todos === null ? '加载中…' : `未完成 ${open.length} 条　已完成 ${done.length} 条`}
          </p>
        </div>
        <button type="button" className="back" onClick={onBack}>‹ 返回</button>
      </div>


      {err ? (
        <p className="hint">
          {err}{' '}
          <span className="link" onClick={() => { setErr(''); load() }}>重试</span>
        </p>
      ) : null}

      {todos === null ? (
        <p className="hint">加载中…</p>
      ) : (
        <>
          {/* 没有待办时不讲撕纸手势——没东西可撕，讲了反而困惑 */}
          {open.length > 0 ? (
            <p className="hint shred-hint">
              按住往下拖，碎掉即完成
              <button type="button" className="hw-link" onClick={openHw}>导入作业</button>
            </p>
          ) : null}
          <div className="shred-stage">
            <Shredder
              items={open}
              height={stageHeight}
              fallHeight={88}
              onShred={shred}
              renderItem={t => (
                <div className="todo-card">
                  <div className="t">{t.title}</div>
                  <div className="m">{t.due ? fmtStamp(t.due) : '无截止时间'}</div>
                </div>
              )}
            />
            {open.length === 0 ? (
              <div className="shred-empty" role="status">
                <div>{done.length ? '全部处理完了' : '没有未完成的待办'}</div>
                <span>{done.length ? '新待办会重新出现在这里' : '在首页说一句就能加待办'}</span>
              </div>
            ) : null}
          </div>

          <div className="sec-hd">
            <span>已完成</span>
            <span className="meta">{done.length} 条</span>
          </div>
          {done.length > 0 ? (
            <AnimatedList className="done-list" itemSelector=".done-row">
              {done.map(t => (
                <SwipeRow
                  key={t.id}
                  className="done-swipe"
                  label={`已完成：${t.title}`}
                  height={57}
                  radius={0}
                  rowColor="var(--bg)"
                  textColor="var(--ink)"
                  actionColor="#3b7a4b"
                  drawerColor="#5a554e"
                  actionWidth={80}
                  resistance={0.85}
                  actions={[
                    { id: 'undo', label: '撤销完成', icon: UndoIcon },
                    { id: 'edit', label: '编辑', icon: PencilIcon, color: '#5a554e', onSelect: () => openEdit(t) },
                  ]}
                  onCommit={() => { void undoComplete(t.id) }}
                >
                  <div className="done-row">
                    <div className="ti done">{t.title}</div>
                    <div className="me">完成 {fmtStamp(t.done_at)}</div>
                  </div>
                </SwipeRow>
              ))}
            </AnimatedList>
          ) : (
            <p className="todos-done-empty">撕碎的待办会躺在这里，之后可以撤销。</p>
          )}
        </>
      )}

      <TodoEditDrawer
        todo={editing}
        onClose={() => setEditing(null)}
        onSave={saveTodo}
      />

      <Drawer open={hwOpen} onClose={() => setHwOpen(false)} title="从学习通导入作业">
        <div className="hw-body">
          <p className="hw-lead">把学习通「作业」列表的文字贴进来，或截张图传上来，小助会拆成带截止时间的待办。</p>
          <textarea
            className="hw-text"
            value={hwText}
            onChange={e => setHwText(e.target.value)}
            placeholder="粘贴作业列表，例如：&#10;电子商务 第3章作业 12-25 截止"
            rows={4}
          />
          <div className="hw-row">
            <button
              type="button"
              className="hw-pick"
              onClick={() => hwFileRef.current?.click()}
              disabled={hwBusy}
            >
              {hwImage ? '换一张截图' : '选一张截图'}
            </button>
            <span className="hw-file">{hwName || '也可以直接截图上传'}</span>
            <input
              ref={hwFileRef}
              type="file"
              accept="image/*"
              className="hw-file-input"
              onChange={onHwFile}
            />
          </div>
          {hwItems ? (
            <ul className="hw-list">
              {hwItems.map((it, i) => {
                const on = hwPicked.includes(i)
                return (
                  <li key={`${it.title}-${i}`}>
                    <label>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => setHwPicked(prev => (
                          on ? prev.filter(x => x !== i) : [...prev, i]
                        ))}
                      />
                      <span className="hw-title">{it.title}</span>
                      <span className="hw-due">{it.due ? it.due.slice(5, 16) : '无截止时间'}</span>
                    </label>
                  </li>
                )
              })}
            </ul>
          ) : null}
        </div>
        <div className="drawer-btns">
          <button type="button" onClick={() => setHwOpen(false)}>取消</button>
          {hwItems ? (
            <button
              type="button"
              className="primary"
              onClick={() => { void confirmHw() }}
              disabled={hwBusy || !hwPicked.length}
            >
              {hwBusy ? '加入中…' : `加入 ${hwPicked.length} 条`}
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              onClick={() => { void runHwParse() }}
              disabled={hwBusy}
            >
              {hwBusy ? '识别中…' : '识别作业'}
            </button>
          )}
        </div>
      </Drawer>

      {toast.node}
    </div>
  )
}
