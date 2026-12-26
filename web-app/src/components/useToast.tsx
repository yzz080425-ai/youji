import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

/** 极简 toast：成功/失败反馈统一走这里，2.2 秒后自动消失。 */
export default function useToast(): { show: (message: string) => void; node: ReactNode } {
  const [message, setMessage] = useState('')
  const timer = useRef<number | undefined>(undefined)

  const show = useCallback((next: string) => {
    setMessage(next)
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage(''), 2200)
  }, [])

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current)
  }, [])

  return {
    show,
    node: message ? <div className="toast" role="status">{message}</div> : null,
  }
}