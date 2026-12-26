import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { markBackdropClose } from '../lib/backdrop'
import './Drawer.css'

type DrawerProps = {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
}

/** 往下拖超过这个距离就收起，否则弹回去 */
const CLOSE_DISTANCE = 88

/**
 * 底部抽屉。常驻 DOM，靠 .on 切换进出场；关闭时 inert 掉，
 * 避免隐藏的表单仍能被 Tab 聚焦。
 * 顶部小拉手可以按住往下拖，跟手，松手超过阈值就收起。
 */
export default function Drawer({ open, onClose, title, children }: DrawerProps) {
  const closeRef = useRef(onClose)
  const drawerRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef({ active: false, startY: 0 })
  const [dragY, setDragY] = useState(0)

  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) setDragY(0)
  }, [open])

  // 抽屉的 DOM 会复用，关闭时滚动位置不会自己还原。
  // 再打开时如果还停在上次拉到最底的位置，用户会看不到标题和金额输入框。
  useEffect(() => {
    if (!open) return
    const reset = () => {
      const el = drawerRef.current
      if (!el) return
      el.scrollTop = 0
      // 往上找到所有可滚动的祖先（遮罩层通常就是滚动容器），一并归零
      let p: HTMLElement | null = el.parentElement
      while (p) {
        if (p.scrollHeight > p.clientHeight + 4) p.scrollTop = 0
        p = p.parentElement
      }
    }
    const id = requestAnimationFrame(reset)
    return () => cancelAnimationFrame(id)
  }, [open])

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  function onHandleDown(e: React.PointerEvent<HTMLDivElement>) {
    dragRef.current = { active: true, startY: e.clientY }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  function onHandleMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current.active) return
    setDragY(Math.max(0, e.clientY - dragRef.current.startY))
  }

  function onHandleUp() {
    if (!dragRef.current.active) return
    dragRef.current.active = false
    if (dragY > CLOSE_DISTANCE) {
      setDragY(0)
      markBackdropClose()
      closeRef.current()
      return
    }
    setDragY(0)
  }

  const progress = Math.min(1, dragY / CLOSE_DISTANCE)

  return createPortal(
    <div
      className={`drawer-mask${open ? ' on' : ''}`}
      aria-hidden={!open}
      inert={!open}
      style={dragY ? ({ '--mask-alpha': String(Math.max(0.15, 1 - progress * 0.85)) } as React.CSSProperties) : undefined}
      onPointerDown={e => {
        if (e.target !== e.currentTarget) return
        markBackdropClose()
        onClose()
      }}
    >
      <div
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={drawerRef}
        style={dragY ? { transform: `translateY(${dragY}px)`, transition: 'none' } : undefined}
      >
        <div
          className="drawer-grab"
          onPointerDown={onHandleDown}
          onPointerMove={onHandleMove}
          onPointerUp={onHandleUp}
          onPointerCancel={onHandleUp}
          role="presentation"
          aria-hidden="true"
        >
          <div className="drawer-handle" />
        </div>
        {title ? <h3>{title}</h3> : null}
        {children}
      </div>
    </div>,
    document.body,
  )
}
