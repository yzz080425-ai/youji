import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { markBackdropClose } from '../lib/backdrop'
import './NumberPad.css'

/*
 * 应用内数字键盘（纸质风格）。
 * 网页里没法替换 iOS 系统键盘，但可以把「金额」这类输入整个接管过来：
 * 输入框设成 readOnly + inputMode=none，点它弹出这块键盘，系统键盘就不会再弹。
 */
type Props = {
  open: boolean
  title?: string
  value: string
  onChange: (next: string) => void
  onClose: () => void
  quick?: string[]
  onQuick?: (text: string) => void
  decimals?: number
  suffix?: string
}

const sanitize = (raw: string, decimals: number) => {
  let next = raw.replace(/[^\d.]/g, '')
  const firstDot = next.indexOf('.')
  if (firstDot >= 0) {
    next = next.slice(0, firstDot + 1) + next.slice(firstDot + 1).replace(/\./g, '')
  }
  if (decimals <= 0) next = next.replace(/\./g, '')
  else if (firstDot >= 0) {
    const [head, tail] = next.split('.')
    next = `${head}.${tail.slice(0, decimals)}`
  }
  next = next.replace(/^0+(?=\d)/, '')
  return next.slice(0, 12)
}

export default function NumberPad({
  open,
  title = '金额',
  value,
  onChange,
  onClose,
  quick,
  onQuick,
  decimals = 2,
  suffix = '元',
}: Props) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'Backspace') onChange(value.slice(0, -1))
      else if (/^[0-9.]$/.test(e.key)) {
        e.preventDefault()
        onChange(sanitize(value + e.key, decimals))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, value, decimals, onChange, onClose])

  if (!open) return null

  const press = (key: string) => {
    if (key === 'del') {
      onChange(value.slice(0, -1))
      return
    }
    onChange(sanitize(value + key, decimals))
  }

  // 只收整数时不给小数点，少一个误触点
  const keys = decimals > 0
    ? ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', 'del']
    : ['7', '8', '9', '4', '5', '6', '1', '2', '3', '', '0', 'del']
  const display = value === '' ? '0' : value

  // 挂到 body：页面祖先若有 transform，position:fixed 会退化成相对它定位
  return createPortal(
    <div className="numpad-mask" role="presentation" onPointerDown={e => { if (e.target === e.currentTarget) { markBackdropClose(); onClose() } }}>
      <div className="numpad" role="dialog" aria-modal="true" aria-label={`${title}键盘`}>
        <div className="numpad-hd">
          <span>{title}</span>
          <button type="button" className="numpad-close" aria-label="收起键盘" onClick={onClose}>收起</button>
        </div>

        <div className="numpad-display">
          <span className="numpad-num">{display}</span>
          <span className="numpad-unit">{suffix}</span>
        </div>

        {quick && quick.length && onQuick ? (
          <div className="numpad-quick">
            {quick.map(text => (
              <button key={text} type="button" onClick={() => onQuick(text)}>{text}</button>
            ))}
          </div>
        ) : null}

        <div className="numpad-body">
          <div className="numpad-grid">
            {keys.map(key => (
              key === '' ? (
                <span className="numpad-gap" key="gap" />
              ) : (
              <button
                key={key}
                type="button"
                className={`numpad-key${key === 'del' ? ' del' : ''}`}
                onClick={() => press(key)}
                aria-label={key === 'del' ? '退格' : key}
              >
                {key === 'del' ? (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M9 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9L3 12l6-6Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                    <path d="m11.5 9.5 4 5m0-5-4 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                  </svg>
                ) : key}
              </button>
              )
            ))}
          </div>
          <button type="button" className="numpad-done" onClick={onClose}>
            完成
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
