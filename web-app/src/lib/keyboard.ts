/*
 * 键盘弹出时把底部导航藏起来。
 *
 * 为什么需要：
 *   iOS 的 WebView 在键盘出现时会缩小视口，`position: fixed` 的底部导航
 *   就跟着顶到键盘上面，看起来像「导航条自己跳上来了」。
 *   导航在打字时本来也没用，直接滑下去最干净。
 */

let fullHeight = 0

function isTypingTarget(el: Element | null): boolean {
  if (!el) return false
  const tag = el.tagName
  if (tag === 'TEXTAREA') return true
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type
    return !['button', 'submit', 'checkbox', 'radio', 'range', 'file'].includes(type)
  }
  return (el as HTMLElement).isContentEditable === true
}

export function installKeyboardWatcher(): void {
  if (typeof window === 'undefined') return

  // 记住「键盘还没出来时的整屏高度」。
  // 键盘一弹，window.innerHeight / 100vh 都会跟着缩，
  // 所以要用这个固定值来算「纸应该有多长」——让它一直铺到屏幕底，被键盘盖住。
  fullHeight = window.innerHeight
  document.documentElement.style.setProperty('--full-h', `${fullHeight}px`)
  let timer: number | undefined

  const apply = () => {
    const vv = window.visualViewport
    const focused = isTypingTarget(document.activeElement)
    // 视口明显变矮就认为键盘出来了（两种度量取较大值，兼容 WebView / Safari 差异）
    const shrunk = vv
      ? Math.max(fullHeight - vv.height, fullHeight - window.innerHeight)
      : 0
    const open = focused && shrunk > 120

    document.documentElement.classList.toggle('kbd-open', open)
    if (open) {
      const el = document.activeElement as HTMLElement | null
      if (el && typeof el.getBoundingClientRect === 'function') {
        // 把输入框往下拉到「刚好贴着键盘上沿」，别让它在屏幕中间挂着
        requestAnimationFrame(() => {
          window.setTimeout(() => {
            const r = el.getBoundingClientRect()
            const visible = window.visualViewport?.height ?? window.innerHeight
            const gap = 10                                  // 和键盘留一点点呼吸
            const delta = r.bottom + gap - visible          // >0 说明在键盘底下，要往下滚
            if (Math.abs(delta) > 4) {
              window.scrollBy({ top: delta, behavior: 'smooth' })
            }
          }, 260)   // 等键盘动画结束
        })
      }
    }
  }

  const schedule = (delay = 60) => {
    window.clearTimeout(timer)
    timer = window.setTimeout(apply, delay)
  }

  // 键盘动画大概 250ms，多探几次最稳
  window.addEventListener('focusin', () => { schedule(80); schedule(320) })
  window.addEventListener('focusout', () => { schedule(220) })
  window.addEventListener('orientationchange', () => {
    window.setTimeout(() => {
      fullHeight = window.innerHeight
      document.documentElement.style.setProperty('--full-h', `${fullHeight}px`)
    }, 350)
  })
  window.visualViewport?.addEventListener('resize', () => schedule(30))
  window.visualViewport?.addEventListener('scroll', () => schedule(30))
}
