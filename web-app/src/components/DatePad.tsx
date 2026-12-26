import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { markBackdropClose } from '../lib/backdrop'
import './DatePad.css'

/*
 * 底部「日期键盘」：一排常用日期 + 纸片日历 + 时间步进。
 * 和数字键盘同一套手感，全部自制，不会弹系统滚轮。
 */
type Props = {
  open: boolean
  value: string
  onChange: (value: string) => void
  onClose: () => void
  withTime?: boolean
  clearable?: boolean
  title?: string
}

const WD = ['一', '二', '三', '四', '五', '六', '日']
const pad2 = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

function parseValue(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(value || '')
  if (!m) return null
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4] || '09'}:${m[5] || '00'}` }
}

const QUICK = [
  { label: '今天', offset: 0 },
  { label: '昨天', offset: -1 },
  { label: '前天', offset: -2 },
  { label: '明天', offset: 1 },
]

export default function DatePad({
  open,
  value,
  onChange,
  onClose,
  withTime = false,
  clearable = false,
  title = '选择日期',
}: Props) {
  const parsed = parseValue(value)
  const [cursor, setCursor] = useState(() => {
    const d = parsed ? new Date(`${parsed.date}T00:00:00`) : new Date()
    return { y: d.getFullYear(), m: d.getMonth() + 1 }
  })
  const [selDate, setSelDate] = useState(parsed?.date || iso(new Date()))
  const [selTime, setSelTime] = useState(parsed?.time || `${pad2(new Date().getHours())}:${pad2(new Date().getMinutes())}`)

  useEffect(() => {
    if (!open) return
    const p = parseValue(value)
    const d = p ? new Date(`${p.date}T00:00:00`) : new Date()
    setCursor({ y: d.getFullYear(), m: d.getMonth() + 1 })
    setSelDate(p?.date || iso(d))
    setSelTime(p?.time || `${pad2(d.getHours())}:${pad2(d.getMinutes())}`)
  }, [open, value])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const first = new Date(cursor.y, cursor.m - 1, 1)
  const offset = (first.getDay() + 6) % 7
  const daysInMonth = new Date(cursor.y, cursor.m, 0).getDate()
  const todayIso = iso(new Date())

  const cells: Array<number | null> = []
  for (let i = 0; i < offset; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  while (cells.length % 7 !== 0) cells.push(null)

  const commit = (date: string, time = selTime) => {
    setSelDate(date)
    onChange(withTime ? `${date} ${time}` : date)
  }

  const pickDay = (day: number) => {
    commit(`${cursor.y}-${pad2(cursor.m)}-${pad2(day)}`)
  }

  const pickQuick = (offsetDays: number) => {
    const d = new Date()
    d.setDate(d.getDate() + offsetDays)
    setCursor({ y: d.getFullYear(), m: d.getMonth() + 1 })
    commit(iso(d))
  }

  const stepTime = (unit: 'h' | 'm', delta: number) => {
    const [h, m] = selTime.split(':').map(Number)
    let total = h * 60 + m + (unit === 'h' ? delta * 60 : delta)
    total = ((total % 1440) + 1440) % 1440
    const next = `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`
    setSelTime(next)
    onChange(`${selDate} ${next}`)
  }

  const setTime = (next: string) => {
    setSelTime(next)
    onChange(`${selDate} ${next}`)
  }

  const monthShift = (delta: number) =>
    setCursor(c => {
      const m = c.m - 1 + delta
      return { y: c.y + Math.floor(m / 12), m: ((m % 12) + 12) % 12 + 1 }
    })

  return createPortal(
    <div className="datepad-mask" role="presentation" onPointerDown={e => { if (e.target === e.currentTarget) { markBackdropClose(); onClose() } }}>
      <div className="datepad" role="dialog" aria-modal="true" aria-label={title}>
        <div className="datepad-hd">
          <span>{title}</span>
          <div className="datepad-hd-actions">
            {clearable && value ? (
              <button type="button" className="datepad-clear" onClick={() => { onChange(''); onClose() }}>清除</button>
            ) : null}
            <button type="button" className="datepad-close" onClick={onClose}>收起</button>
          </div>
        </div>

        <div className="datepad-quick">
          {QUICK.map(q => (
            <button
              key={q.label}
              type="button"
              className={selDate === iso(new Date(Date.now() + q.offset * 86400000)) ? 'on' : ''}
              onClick={() => pickQuick(q.offset)}
            >
              {q.label}
            </button>
          ))}
        </div>

        <div className="datepad-month">
          <button type="button" className="datepad-nav" aria-label="上个月" onClick={() => monthShift(-1)}>‹</button>
          <span>{cursor.y}年{cursor.m}月</span>
          <button type="button" className="datepad-nav" aria-label="下个月" onClick={() => monthShift(1)}>›</button>
        </div>

        <div className="datepad-week">
          {WD.map(w => <span key={w}>{w}</span>)}
        </div>

        <div className="datepad-grid">
          {cells.map((day, i) => {
            if (day === null) return <span className="datepad-blank" key={`b${i}`} />
            const date = `${cursor.y}-${pad2(cursor.m)}-${pad2(day)}`
            const cls = ['datepad-day']
            if (date === selDate) cls.push('is-sel')
            if (date === todayIso) cls.push('is-today')
            return (
              <button
                type="button"
                key={date}
                className={cls.join(' ')}
                aria-pressed={date === selDate}
                onClick={() => pickDay(day)}
              >
                {day}
              </button>
            )
          })}
        </div>

        {withTime ? (
          <div className="datepad-time">
            <div className="datepad-stepper">
              <button type="button" aria-label="减一小时" onClick={() => stepTime('h', -1)}>−</button>
              <span>{selTime.slice(0, 2)}</span>
              <button type="button" aria-label="加一小时" onClick={() => stepTime('h', 1)}>＋</button>
            </div>
            <em>:</em>
            <div className="datepad-stepper">
              <button type="button" aria-label="减五分钟" onClick={() => stepTime('m', -5)}>−</button>
              <span>{selTime.slice(3, 5)}</span>
              <button type="button" aria-label="加五分钟" onClick={() => stepTime('m', 5)}>＋</button>
            </div>
            <div className="datepad-time-quick">
              <button type="button" onClick={() => setTime('09:00')}>09:00</button>
              <button type="button" onClick={() => setTime('12:00')}>12:00</button>
              <button type="button" onClick={() => setTime('18:00')}>18:00</button>
              <button type="button" onClick={() => {
                const d = new Date()
                setTime(`${pad2(d.getHours())}:${pad2(d.getMinutes())}`)
              }}>现在</button>
            </div>
          </div>
        ) : null}

        <button type="button" className="datepad-done" onClick={onClose}>完成</button>
      </div>
    </div>,
    document.body,
  )
}