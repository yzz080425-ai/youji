import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { markBackdropClose } from '../lib/backdrop'
import './PadSheet.css'

/*
 * 时间键盘：代替 <input type="time"> 的系统滚轮。
 * 时 / 分 各自一组加减键（时 ±1、分 ±5），外加快选时间。
 */
type Props = {
  value: string
  onChange: (value: string) => void
  title?: string
  ariaLabel?: string
  quick?: string[]
  className?: string
}

const pad2 = (n: number) => String(n).padStart(2, '0')
const norm = (v: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(v || '')
  if (!m) return '09:00'
  return `${pad2(Math.min(23, Number(m[1])))}:${pad2(Math.min(59, Number(m[2])))}`
}

export default function PaperTime({
  value,
  onChange,
  title = '选择时间',
  ariaLabel,
  quick = ['06:30', '09:00', '12:00', '18:00', '21:30'],
  className = '',
}: Props) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(() => norm(value))

  useEffect(() => {
    if (open) setText(norm(value))
  }, [open, value])

  const set = (next: string) => {
    setText(next)
    onChange(next)
  }

  const step = (unit: 'h' | 'm', delta: number) => {
    const [h, m] = text.split(':').map(Number)
    let total = h * 60 + m + (unit === 'h' ? delta * 60 : delta)
    total = ((total % 1440) + 1440) % 1440
    set(`${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`)
  }

  return (
    <div className={className}>
      <button
        type="button"
        className="paper-select"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel || title}
      >
        <span>{value || '--:--'}</span>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8.2" stroke="currentColor" strokeWidth="1.6" />
          <path d="M12 7.5V12l3 2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>

      {open ? createPortal(
        <div
          className="pad-sheet-mask"
          role="presentation"
          onPointerDown={e => { if (e.target === e.currentTarget) { markBackdropClose(); setOpen(false) } }}
        >
          <div className="pad-sheet" role="dialog" aria-modal="true" aria-label={title}>
            <div className="pad-sheet-hd">
              <span>{title}</span>
              <button type="button" className="pad-sheet-close" onClick={() => setOpen(false)}>收起</button>
            </div>

            <div className="timepad-value">
              <span>{text.slice(0, 2)}</span>
              <em>:</em>
              <span>{text.slice(3, 5)}</span>
            </div>

            <div className="timepad-cols">
              <div className="timepad-col">
                <span className="timepad-hint">时</span>
                <div className="timepad-pair">
                  <button type="button" aria-label="减一小时" onClick={() => step('h', -1)}>−</button>
                  <button type="button" aria-label="加一小时" onClick={() => step('h', 1)}>＋</button>
                </div>
              </div>
              <div className="timepad-col">
                <span className="timepad-hint">分</span>
                <div className="timepad-pair">
                  <button type="button" aria-label="减五分钟" onClick={() => step('m', -5)}>−</button>
                  <button type="button" aria-label="加五分钟" onClick={() => step('m', 5)}>＋</button>
                </div>
              </div>
            </div>

            <div className="timepad-quick">
              {quick.map(t => (
                <button key={t} type="button" onClick={() => set(t)}>{t}</button>
              ))}
              <button
                type="button"
                onClick={() => {
                  const d = new Date()
                  set(`${pad2(d.getHours())}:${pad2(d.getMinutes())}`)
                }}
              >
                现在
              </button>
            </div>

            <button type="button" className="pad-sheet-done" onClick={() => setOpen(false)}>完成</button>
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  )
}
