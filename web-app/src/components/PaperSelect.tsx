import { useState } from 'react'
import { createPortal } from 'react-dom'
import { markBackdropClose } from '../lib/backdrop'
import './PadSheet.css'

/*
 * 纸片选择框：代替原生 <select>。
 * 点开是底部弹层 + 选项列表，选中项打勾，不再弹系统菜单。
 */
export type PaperOption = { value: string; label: string }

type Props = {
  value: string
  options: PaperOption[]
  onChange: (value: string) => void
  title?: string
  placeholder?: string
  ariaLabel?: string
  className?: string
}

const Chevron = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export default function PaperSelect({
  value,
  options,
  onChange,
  title = '选择',
  placeholder = '未选择',
  ariaLabel,
  className = '',
}: Props) {
  const [open, setOpen] = useState(false)
  const current = options.find(o => o.value === value)

  return (
    <div className={`paper-select-wrap${className ? ' ' + className : ''}`}>
      <button
        type="button"
        className={`paper-select${current ? '' : ' is-empty'}`}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel || title}
      >
        <span>{current ? current.label : placeholder}</span>
        {Chevron}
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
            <div className="pad-sheet-list">
              {options.map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  className={`pad-sheet-opt${opt.value === value ? ' on' : ''}`}
                  aria-pressed={opt.value === value}
                  onClick={() => {
                    onChange(opt.value)
                    setOpen(false)
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  )
}
