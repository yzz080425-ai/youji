/*
 * 应用内的路由跳转统一走 appGo，并打一个「这次是应用自己跳的」标记。
 * 历史守卫靠这个标记区分系统手势后退和应用正常导航——
 * 浏览器在执行 hash 跳转时也会先发 popstate，只看事件类型是分不出来的。
 */
let pending = false
let timer = 0

export function appGo(hash: string) {
  if (location.hash === hash) return
  pending = true
  window.clearTimeout(timer)
  // 万一某些浏览器不发 popstate，标记也要自己过期，免得误放行下一次。
  timer = window.setTimeout(() => {
    pending = false
  }, 400)
  location.hash = hash
}

export function consumeNavIntent() {
  if (!pending) return false
  pending = false
  window.clearTimeout(timer)
  return true
}