/*
 * 判断自己是不是跑在原生 App 的壳里。
 *
 * 原生侧（ios/YouJi/WebView.swift）会在页面开始加载前注入
 * `window.__YOUJI_NATIVE__ = true`，这里读它。
 *
 * 为什么要这个标志：
 *   Service Worker、manifest、「添加到主屏幕」检测这些东西，
 *   是网页为了在不支持的环境里凑出 App 体验才写的；
 *   原生壳里它们不但没用，还会让「改了服务器但 App 显示旧的」这种怪事重演。
 */
declare global {
  interface Window { __YOUJI_NATIVE__?: boolean }
}

export const isNative = (): boolean =>
  typeof window !== 'undefined' && window.__YOUJI_NATIVE__ === true
