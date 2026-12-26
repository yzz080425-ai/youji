import type { CSSProperties } from 'react'
import './InkCheckbox.css'

/*
 * 手绘勾选框（照 looseleaf 的 checkbox 做的）。
 * - 未选：笔尖画出来的方框，走两遍，所以边线略微不齐
 * - 选中：荧光笔填满，再用一支粗笔一笔画出勾
 * 形状抖动由 seed 决定，同一条待办每次渲染都是同一个手绘形状。
 */

const rand = (seed: number) => {
  let s = Math.abs(Math.floor(seed)) % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

function handBox(rnd: () => number, r: number, inset: number) {
  const j = () => (rnd() - 0.5) * 0.7
  const a = inset
  const b = 20 - inset
  const p = (x: number, y: number) => `${(x + j()).toFixed(2)} ${(y + j()).toFixed(2)}`
  return [
    `M ${p(a + r, a)}`,
    `L ${p(b - r, a)}`,
    `Q ${p(b, a)} ${p(b, a + r)}`,
    `L ${p(b, b - r)}`,
    `Q ${p(b, b)} ${p(b - r, b)}`,
    `L ${p(a + r, b)}`,
    `Q ${p(a, b)} ${p(a, b - r)}`,
    `L ${p(a, a + r)}`,
    `Q ${p(a, a)} ${p(a + r, a)}`,
    'Z',
  ].join(' ')
}

function handTick(rnd: () => number) {
  const j = () => (rnd() - 0.5) * 0.5
  return [
    `M ${(4.7 + j()).toFixed(2)} ${(10.3 + j()).toFixed(2)}`,
    `Q ${(6.7 + j()).toFixed(2)} ${(12.4 + j()).toFixed(2)} ${(8.4 + j()).toFixed(2)} ${(14.6 + j()).toFixed(2)}`,
    `Q ${(11.3 + j()).toFixed(2)} ${(10.2 + j()).toFixed(2)} ${(15.7 + j()).toFixed(2)} ${(5.3 + j()).toFixed(2)}`,
  ].join(' ')
}

type Props = {
  checked: boolean
  onToggle: () => void
  seed?: number
  size?: number
  label: string
  disabled?: boolean
}

export default function InkCheckbox({ checked, onToggle, seed = 1, size = 20, label, disabled }: Props) {
  const rnd = rand(seed * 7919 + 13)
  const boxA = handBox(rnd, 3.2, 1.3)
  const boxB = handBox(rnd, 3.6, 1.9)
  const tick = handTick(rnd)

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className="ink-cb"
      data-checked={checked ? '' : undefined}
      style={{ '--ink-cb': `${size}px` } as CSSProperties}
      // 不要把手势传给外层的滑动行，否则点勾会变成拖动
      onPointerDown={e => e.stopPropagation()}
      onClick={e => {
        e.stopPropagation()
        onToggle()
      }}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <rect className="ink-cb__fill" x="1.7" y="1.7" width="16.6" height="16.6" rx="3.2" />
        <path className="ink-cb__box ink-cb__box--b" d={boxB} />
        <path className="ink-cb__box" d={boxA} />
        <path className="ink-cb__tick" pathLength={1} d={tick} />
      </svg>
    </button>
  )
}