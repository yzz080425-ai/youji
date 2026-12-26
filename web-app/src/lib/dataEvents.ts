/*
 * 「数据变了」的全局通知。
 * 记账、转账、清账这类写操作之后发一次，所有正在显示的页面自己去重新取数，
 * 免得账户余额、总览数字停在旧值上。
 */
export const DATA_CHANGED = 'lc-data-changed'

export function notifyDataChanged() {
  window.dispatchEvent(new Event(DATA_CHANGED))
  refreshWidgetSoon()
}

/* 桌面小组件每 20 分钟才自己刷一次，App 里改了数据它不知道。
 * 这里在数据变化时通知原生刷新小组件；连续写多条时 2 秒内只发一次。 */
let widgetTimer: number | undefined
function refreshWidgetSoon() {
  const bridge = (window as unknown as { youjiWidget?: { refresh: () => void } }).youjiWidget
  if (!bridge) return
  if (widgetTimer) return
  widgetTimer = window.setTimeout(() => {
    widgetTimer = undefined
    try { bridge.refresh() } catch { /* 忽略 */ }
  }, 2000)
}

export function onDataChanged(handler: () => void) {
  window.addEventListener(DATA_CHANGED, handler)
  return () => window.removeEventListener(DATA_CHANGED, handler)
}