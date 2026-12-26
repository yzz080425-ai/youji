/*
 * 「左滑可以编辑 / 删除」这件事界面上看不出来，用户只能靠猜。
 * 但不该永久挂着一行提示——用过一次就不必再教。
 * 这里记一个开关：用户真的左滑过一次之后，提示自动消失。
 */

const KEY = 'lc_swiped'

export function hasSwiped(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    // 隐私模式下读不到，就当用过，别一直挂提示
    return true
  }
}

export function markSwiped(): void {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    /* 忽略 */
  }
}
