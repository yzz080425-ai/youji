/*
 * 遮罩点击的「穿透」保护。
 *
 * 手机上点背景关闭抽屉时，浏览器在 pointerup 之后还会补一个 click，
 * 这时候遮罩已经卸掉，click 就落到下面那个按钮上——看起来就是「背景还能点」。
 * 关掉遮罩后短暂吞掉紧接着的一次 click，PC / 手机行为就一致了。
 */

let closedAt = 0
let installed = false

export function markBackdropClose() {
  closedAt = Date.now()
}

export function installBackdropGuard() {
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener(
    'click',
    event => {
      if (Date.now() - closedAt < 400) {
        event.stopPropagation()
        event.preventDefault()
      }
    },
    true,
  )
  // 触摸端有时直接派发 touchend 后的合成点击，再加一层鼠标按下保护
  window.addEventListener(
    'mousedown',
    event => {
      if (Date.now() - closedAt < 400) {
        event.stopPropagation()
        event.preventDefault()
      }
    },
    true,
  )
}