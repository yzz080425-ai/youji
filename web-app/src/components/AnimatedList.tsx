import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'

type Animation = 'pop' | 'slide' | 'fade' | 'none'

type AnimatedListProps = {
  children: ReactNode
  className?: string
  /** 列表项选择器，支持嵌套项；只给需要动效的列表使用 */
  itemSelector: string
  stagger?: number
  animateOnce?: boolean
  animation?: Animation
}

const SPRING =
  'linear(0, 0.0603, 0.2033, 0.3821, 0.5633, 0.7258, 0.8584, 0.9574, 1.0242, 1.0634, 1.0809, 1.0828, 1.0747, 1.0613, 1.046, 1.0313, 1.0186, 1.0085, 1.0012, 0.9965, 0.994, 0.9931, 0.9933, 0.9941, 0.9953, 0.9966, 0.9978, 0.9988, 1)'

const HIDDEN = {
  pop: {
    above: 'translate3d(0, -12px, 0) scale(0.8)',
    below: 'translate3d(0, 12px, 0) scale(0.8)',
  },
  slide: {
    above: 'translate3d(0, -28px, 0) scale(0.98)',
    below: 'translate3d(0, 28px, 0) scale(0.98)',
  },
  fade: {
    above: 'translate3d(0, -4px, 0)',
    below: 'translate3d(0, 4px, 0)',
  },
} as const

/**
 * 与 React Bits Animated List 默认 pop 参数一致的入场动效：
 * 12px + scale(.8)、620ms 弹簧、300ms opacity、50ms stagger、
 * 以 50% 可见度为界，在页面滚动时反复进出。
 */
export default function AnimatedList({
  children,
  className = '',
  itemSelector,
  stagger = 0.05,
  animateOnce = false,
  animation = 'pop',
}: AnimatedListProps) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return

    const reduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const mode: Animation = reduced ? 'fade' : animation
    const spring = typeof CSS !== 'undefined' && CSS.supports?.('transition-timing-function', 'linear(0, 1)')
      ? SPRING
      : 'cubic-bezier(0.34, 1.4, 0.64, 1)'
    const transition = `transform 620ms ${spring}, opacity 300ms cubic-bezier(0.22, 1, 0.36, 1), filter 200ms ease`
    let raf = 0
    let pendingEntrance = false

    const items = () => Array.from(root.querySelectorAll<HTMLElement>(itemSelector))

    const apply = (element: HTMLElement, state: 'above' | 'below' | 'in') => {
      element.dataset.motionState = state
      const pose = mode !== 'none' && state !== 'in' ? HIDDEN[mode][state] : ''
      element.style.transform = pose
      element.style.opacity = pose ? '0' : ''
    }

    const prepare = (element: HTMLElement) => {
      if (element.dataset.motionState) return false
      element.style.transition = 'none'
      apply(element, 'below')
      element.style.transition = transition
      return true
    }

    const reveal = (entrance: boolean) => {
      const view = window.innerHeight
      let order = 0
      for (const element of items()) {
        const rect = element.getBoundingClientRect()
        const height = Math.max(rect.height, 1)
        const start = rect.top
        const overlap = Math.min(view, rect.bottom) - Math.max(0, start)
        const hidden = mode !== 'none'
          && overlap < Math.min(height, view) * 0.5
          && !(animateOnce && element.dataset.motionSeen === 'true')
        const state: 'above' | 'below' | 'in' = hidden
          ? (start + height / 2 < view / 2 ? 'above' : 'below')
          : 'in'
        if (state === element.dataset.motionState) continue
        const delay = entrance && !hidden ? (order++ * stagger).toFixed(3) : 0
        element.style.transitionDelay = delay ? `${delay}s, ${delay}s, 0s` : ''
        if (!hidden) element.dataset.motionSeen = 'true'
        apply(element, state)
      }
    }

    const sync = (entrance: boolean) => {
      let prepared = false
      for (const element of items()) prepared = prepare(element) || prepared
      if (prepared) void root.offsetHeight
      reveal(entrance)
    }

    sync(true)

    const schedule = (entrance: boolean) => {
      pendingEntrance = pendingEntrance || entrance
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        const next = pendingEntrance
        pendingEntrance = false
        reveal(next)
      })
    }

    const onScroll = () => schedule(false)
    const onResize = () => schedule(false)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)

    // 页面里其他地方折叠/展开会改变列表位置，但不会触发 scroll：
    // 监听文档高度变化，重新判断哪些条目已经进入视口。
    const sizeObserver = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => schedule(false))
      : null
    if (sizeObserver) sizeObserver.observe(document.body)

    const mutation = new MutationObserver(records => {
      let relevant = false
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue
          if (node.matches(itemSelector) || node.querySelector(itemSelector)) {
            relevant = true
            break
          }
        }
        if (relevant) break
      }
      if (relevant) sync(true)
      else schedule(false)
    })
    mutation.observe(root, { childList: true, subtree: true })

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      sizeObserver?.disconnect()
      mutation.disconnect()
    }
  }, [itemSelector, stagger, animateOnce, animation])

  return <div ref={ref} className={className}>{children}</div>
}
