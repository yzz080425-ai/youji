import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import Drawer from './Drawer'
import DateField from './DateField'
import PaperSelect from './PaperSelect'
import type { Todo } from '../types'

export type TodoEditValues = {
  title: string
  due: string | null
  advanceMinutes: number
}

type Props = {
  todo: Todo | null
  onClose: () => void
  onSave: (todo: Todo, values: TodoEditValues) => Promise<void>
}

const toLocalInput = (s?: string | null) => (s ? s.replace(' ', 'T').slice(0, 16) : '')
const PRESETS = [0, 5, 10, 15, 30, 60, 120, 1440]

type FormProps = Props & {
  todo: Todo
  saving: boolean
  onSaving: (saving: boolean) => void
}

function TodoEditForm({ todo, saving, onSaving, onClose, onSave }: FormProps) {
  const [title, setTitle] = useState(todo.title)
  const [due, setDue] = useState(toLocalInput(todo.due))
  const [advance, setAdvance] = useState(todo.advance_minutes ?? 30)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 120)
    return () => window.clearTimeout(timer)
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim() || saving) return
    onSaving(true)
    try {
      await onSave(todo, {
        title: title.trim(),
        due: due ? due.replace('T', ' ').slice(0, 16) : null,
        advanceMinutes: advance,
      })
      onClose()
    } catch {
      /* 父级已经 toast，保留抽屉让用户重试 */
    } finally {
      onSaving(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="sec">
        <label className="f">
          <span>具体内容</span>
          <input
            ref={inputRef}
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="待办内容"
          />
        </label>
        <div className="f">
          <span>截止时间</span>
          <DateField
            value={due}
            onChange={setDue}
            withTime
            clearable
            ariaLabel="截止时间"
            placeholder="选择截止时间"
          />
        </div>
        <label className="f">
          <span>提前提醒</span>
          <PaperSelect
            value={String(advance)}
            title="提前提醒"
            options={[
              ...(PRESETS.includes(advance)
                ? []
                : [{ value: String(advance), label: `提前 ${advance} 分钟` }]),
              { value: '0', label: '准时' },
              { value: '5', label: '提前 5 分钟' },
              { value: '10', label: '提前 10 分钟' },
              { value: '15', label: '提前 15 分钟' },
              { value: '30', label: '提前 30 分钟' },
              { value: '60', label: '提前 1 小时' },
              { value: '120', label: '提前 2 小时' },
              { value: '1440', label: '提前 1 天' },
            ]}
            onChange={v => setAdvance(Number(v))}
          />
        </label>
      </div>
      <div className="drawer-btns">
        <button type="button" onClick={onClose} disabled={saving}>取消</button>
        <button type="submit" className="primary" disabled={!title.trim() || saving}>
          {saving ? '保存中…' : '保存'}
        </button>
      </div>
    </form>
  )
}

export default function TodoEditDrawer({ todo, onClose, onSave }: Props) {
  const [saving, setSaving] = useState(false)
  const close = () => {
    if (!saving) onClose()
  }

  return (
    <Drawer open={!!todo} onClose={close} title="编辑待办">
      <TodoEditForm
        key={todo?.id ?? 'none'}
        todo={todo ?? { id: 0, title: '', due: null }}
        saving={saving}
        onSaving={setSaving}
        onClose={onClose}
        onSave={onSave}
      />
    </Drawer>
  )
}
