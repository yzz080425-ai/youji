import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import './paper-theme.css'
import './looseleaf.css'
import './rough.css'
import { consumeNavIntent } from './lib/nav'
import { installBackdropGuard } from './lib/backdrop'
import { isNative } from './lib/native'
import { installKeyboardWatcher } from './lib/keyboard'

// 遮罩关闭后短时间吞掉紧随其后的点击，避免手机端「点背景却触发背景按钮」
installBackdropGuard()
installKeyboardWatcher()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

/*
 * 关掉浏览器的「左右滑动返回上一页」。
 * - 页面本身没有做滑动导航，触发的是浏览器自带的边缘滑动返回手势。
 * - 在屏幕两侧边缘按下并横向移动时拦掉，避免手势被浏览器接管；
 *   小助标签自己要用横向拖动，落在它身上的手势放行。
 */
function blockSwipeBack() {
  const EDGE = 28
  let tracking = false
  let startX = 0
  let startY = 0

  const isAiTab = (target: EventTarget | null) =>
    target instanceof Element && !!target.closest('.ai-fab')

  document.addEventListener('touchstart', event => {
    const touch = event.touches[0]
    if (event.touches.length !== 1 || !touch || isAiTab(event.target)) {
      tracking = false
      return
    }
    const { clientX } = touch
    tracking = clientX <= EDGE || clientX >= window.innerWidth - EDGE
    startX = touch.clientX
    startY = touch.clientY
  }, { passive: true, capture: true })

  document.addEventListener('touchmove', event => {
    if (!tracking) return
    const touch = event.touches[0]
    if (!touch) return
    const dx = touch.clientX - startX
    const dy = touch.clientY - startY
    // 横向为主才拦截，纵向滚动保持原生手感。
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 6 && event.cancelable) {
      event.preventDefault()
    }
  }, { passive: false, capture: true })

  const stop = () => { tracking = false }
  document.addEventListener('touchend', stop, { passive: true, capture: true })
  document.addEventListener('touchcancel', stop, { passive: true, capture: true })

  // 触控板 / 鼠标的双指横滑也会触发前进后退，一并挡掉。
  document.addEventListener('wheel', event => {
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) && event.cancelable) {
      event.preventDefault()
    }
  }, { passive: false })
}

blockSwipeBack()

/*
 * 彻底关掉「返回上一页」。
 * 边缘拦截挡不住系统级手势（Android 手势导航、iOS 侧滑），
 * 这里用历史守卫：发现是手势后退，就同步把地址改回当前页。
 * 关键点：hash 跳转也会先发 popstate，所以要靠 appGo 打的标记区分，
 * 否则应用自己的导航会被误判成后退（曾导致点了页面没反应、又莫名打开全屏小助）。
 */
function guardHistory() {
  let current = location.href

  window.addEventListener('hashchange', () => {
    current = location.href
    consumeNavIntent()
  })

  window.addEventListener('popstate', () => {
    if (consumeNavIntent()) return
    if (location.href === current) return
    // 后退手势 / 返回键：同步恢复，别让界面先跳到上一页。
    try {
      history.pushState(null, '', current)
    } catch {
      /* 忽略 */
    }
  })
}

guardHistory()

if (import.meta.env.PROD && 'serviceWorker' in navigator && !isNative()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(reg => {
      reg.update().catch(() => {
        /* 更新检查失败时继续使用当前版本 */
      })
    }).catch(() => {
      /* PWA 缓存不可用时不影响正常使用 */
    })
  })

  let refreshing = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return
    refreshing = true
    window.location.reload()
  })
}
