import { useState } from 'react'
import DatePad from './DatePad'
import './DateField.css'

type Props = {
  value: string
  onChange: (value: string) => void
  withTime?: boolean
  placeholder?: string
  ariaLabel?: string
  clearable?: boolean
}

const WD = ['日', '一', '二', '三', '四', '五', '六']

function parseValue(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(value || '')
  if (!m) return null
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4] || '09'}:${m[5] || '00'}` }
}

function labelDate(value: string) {
  const p = parseValue(value)
  if (!p) return ''
  const d = new Date(`${p.date}T00:00:00`)
  return `${d.getMonth() + 1}月${d.getDate()}日 周${WD[d.getDay()]}`
}

const CalendarIcon = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="4" y="5.5" width="16" height="15" rx="2" stroke="currentColor" strokeWidth="1.5" />
    <path d="M8 3.5v4M16 3.5v4M4 10h16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
)

/**
 * 日期按钮 + 底部日期键盘（DatePad）。
 * 打开的是自制面板，不会再弹系统的日期/时间滚轮。
 */
export default function DateField({
  value,
  onChange,
  withTime = false,
  placeholder = '选择日期',
  ariaLabel,
  clearable = false,
}: Props) {
  const [open, setOpen] = useState(false)
  const parsed = parseValue(value)
  const text = parsed ? (withTime ? `${labelDate(value)} ${parsed.time}` : labelDate(value)) : ''

  return (
    <div className="df">
      <button
        type="button"
        className={`df-trigger${text ? '' : ' is-empty'}`}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
      >
        <span className="df-text">{text || placeholder}</span>
        {clearable && text ? (
          <span
            className="df-clear"
            role="button"
            aria-label="清除日期"
            onClick={e => {
              e.stopPropagation()
              onChange('')
            }}
          >
            ×
          </span>
        ) : null}
        {CalendarIcon}
      </button>

      <DatePad
        open={open}
        value={value}
        onChange={onChange}
        onClose={() => setOpen(false)}
        withTime={withTime}
        clearable={clearable}
        title={ariaLabel || '选择日期'}
      />
    </div>
  )
}