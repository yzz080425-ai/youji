import { useCallback, useEffect, useState } from 'react'
import { errText, getPushKey, pushSubscribe, pushTest, pushUnsubscribe, rebuildPush } from '../api'
import { isNative } from '../lib/native'

/*
 * 手机推送（Web Push）开关。
 * iOS 必须先把网页「添加到主屏幕」，再从主屏幕图标打开，才能申请通知权限。
 */
const urlBase64ToUint8Array = (base64: string) => {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

type State = 'checking' | 'unsupported' | 'need-install' | 'denied' | 'off' | 'on' | 'busy'

export default function PushToggle({ toast }: { toast: { show: (text: string) => void } }) {
  const [state, setState] = useState<State>('checking')
  const [devices, setDevices] = useState(0)

  const refresh = useCallback(async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setState('unsupported')
      return
    }
    const standalone = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as unknown as { standalone?: boolean }).standalone === true
    if (Notification.permission === 'denied') {
      setState('denied')
      return
    }
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      setDevices(sub ? 1 : 0)
      if (sub) {
        setState('on')
        return
      }
    } catch {
      /* 忽略：没订阅过就是 off */
    }
    // iOS 只能从主屏幕启动的 PWA 发通知；原生壳里不需要这一步
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
    setState(isIOS && !standalone && !isNative() ? 'need-install' : 'off')
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  async function enable() {
    if (state === 'busy') return
    setState('busy')
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off')
        toast.show('没有拿到通知权限')
        return
      }
      const { key } = await getPushKey()
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key),
      })
      const res = await pushSubscribe(sub.toJSON() as Record<string, unknown>)
      setDevices(res.devices ?? 1)
      setState('on')
      toast.show('推送已开启，可以发一条测试看看')
    } catch (e) {
      setState('off')
      toast.show(errText(e))
    }
  }

  async function disable() {
    if (state === 'busy') return
    setState('busy')
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        await pushUnsubscribe(sub.endpoint).catch(() => null)
        await sub.unsubscribe().catch(() => null)
      }
      setDevices(0)
      setState('off')
      toast.show('推送已关闭')
    } catch (e) {
      setState('on')
      toast.show(errText(e))
    }
  }

  async function test() {
    if (state === 'busy') return
    setState('busy')
    try {
      const res = await pushTest()
      toast.show(`测试推送已发出（${res.sent} 台设备）`)
      setState('on')
    } catch (e) {
      toast.show(errText(e))
      setState('on')
    }
  }

  async function buildPreview() {
    if (state === 'busy') return
    try {
      await rebuildPush()
      toast.show('已生成一条推送预览，回总览看看')
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('lc-data-changed'))
    } catch (e) {
      toast.show(errText(e))
    }
  }

  const label = {
    checking: '检查中…',
    unsupported: '这台设备不支持',
    'need-install': '先添加到主屏幕',
    denied: '通知被关掉了',
    off: '开启推送',
    on: '已开启',
    busy: '处理中…',
  }[state]

  return (
    <div className="push-box">
      <div className="push-row">
        <span className={`push-dot${state === 'on' ? ' on' : ''}`} aria-hidden="true" />
        <span className="push-state">
          {state === 'checking' && '正在检查这台设备的推送能力…'}
          {state === 'unsupported' && '这台设备/浏览器不支持网页推送，用邮箱或日历订阅吧'}
          {state === 'need-install' && 'iPhone 要先「分享 → 添加到主屏幕」，再从主屏幕图标打开、在这里开启'}
          {state === 'denied' && '通知权限被拒绝了：去 设置 → 通知 → 友记 里重新打开'}
          {state === 'off' && '开启后，早报和预告会直接出现在锁屏'}
          {state === 'on' && `已开启${devices > 0 ? ` · ${devices} 台设备` : ''}，到点会推到手机`}
          {state === 'busy' && '正在处理…'}
        </span>
      </div>
      <div className="push-btns">
        {state === 'on' ? (
          <>
            <button type="button" className="btn" onClick={test}>发一条测试</button>
            <button type="button" className="btn" onClick={disable}>关闭推送</button>
          </>
        ) : (
          <button
            type="button"
            className="btn primary"
            onClick={enable}
            disabled={state === 'busy' || state === 'unsupported' || state === 'denied'}
          >
            {label}
          </button>
        )}
      </div>
      <button type="button" className="push-preview-btn" onClick={buildPreview}>
        生成一条推送预览
      </button>
    </div>
  )
}
