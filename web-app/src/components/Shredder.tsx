import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import './Shredder.css'

const FOLLOW = 30, SETTLE = 16, TUG = 2.4, TUG_DECAY = 0.14, SLIT = 6, OVER = 40
const SLIVER = 2, STACK_K = 320, STACK_C = 22, STAGGER = 0.035, HYSTERESIS = 8
const POP_SPRING = 'linear(0, 0.0603, 0.2033, 0.3821, 0.5633, 0.7258, 0.8584, 0.9574, 1.0242, 1.0634, 1.0809, 1.0828, 1.0747, 1.0613, 1.046, 1.0313, 1.0186, 1.0085, 1.0012, 0.9965, 0.994, 0.9931, 0.9933, 0.9941, 0.9953, 0.9966, 0.9978, 0.9988, 1)'
const POP_HIDDEN = {
  above: 'translate3d(0, -12px, 0) scale(0.8)',
  below: 'translate3d(0, 12px, 0) scale(0.8)',
} as const
const POP_FADE = {
  above: 'translate3d(0, -4px, 0)',
  below: 'translate3d(0, 4px, 0)',
} as const
const popTransition = () => {
  const ease = typeof CSS !== 'undefined' && CSS.supports?.('transition-timing-function', 'linear(0, 1)')
    ? POP_SPRING
    : 'cubic-bezier(0.34, 1.4, 0.64, 1)'
  return `transform 620ms ${ease}, opacity 300ms cubic-bezier(0.22, 1, 0.36, 1), filter 200ms ease`
}
const DEG = Math.PI / 180
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const ease = (from: number, to: number, dt: number, tau: number) => from + (to - from) * (1 - Math.exp(-dt / tau))
const smooth = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u) }
const pick = (lo: number, hi: number) => lo + Math.random() * (hi - lo)
const side = () => (Math.random() < 0.5 ? -1 : 1)
const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const spring = (p: number, v: number, target: number, dt: number, omega: number): [number, number] => {
  const offset = p - target, term = v + omega * offset, decay = Math.exp(-omega * dt)
  return [target + (offset + term * dt) * decay, (v - omega * term * dt) * decay]
}
const urls = new Map<string, Promise<string>>()
const dataUrl = (src: string): Promise<string> => {
  if (!src || src.startsWith('data:')) return Promise.resolve(src)
  const hit = urls.get(src); if (hit) return hit
  const job = fetch(src, { mode: 'cors' }).then(r => r.blob()).then(blob => new Promise<string>((res, rej) => {
    const rd = new FileReader(); rd.onload = () => res(rd.result as string); rd.onerror = rej; rd.readAsDataURL(blob)
  }))
  urls.set(src, job); job.catch(() => urls.delete(src)); return job
}
const snapshot = (node: HTMLElement, W: number, H: number): Promise<{ tex: HTMLCanvasElement; scale: number }> => {
  const clone = node.cloneNode(true) as HTMLElement
  const src = [node, ...Array.from(node.querySelectorAll('*'))] as HTMLElement[]
  const dst = [clone, ...Array.from(clone.querySelectorAll('*'))] as HTMLElement[]
  const images: [HTMLImageElement, string][] = []
  for (let i = 0; i < src.length; i++) {
    const cs = getComputedStyle(src[i]); const style = dst[i].style
    for (let j = 0; j < cs.length; j++) style.setProperty(cs[j], cs.getPropertyValue(cs[j]))
    if (dst[i].tagName === 'IMG') images.push([dst[i] as HTMLImageElement, (src[i] as HTMLImageElement).currentSrc || (src[i] as HTMLImageElement).src])
  }
  Object.assign(clone.style, { position: 'relative', inset: 'auto', margin: '0', transform: 'none', filter: 'none', transition: 'none', width: `${W}px`, height: `${H}px` })
  clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml')
  const scale = Math.min(3, window.devicePixelRatio || 1)
  return Promise.all(images.map(async ([img, from]) => {
    img.removeAttribute('srcset'); img.removeAttribute('loading')
    try { img.setAttribute('src', await dataUrl(from)) } catch { img.removeAttribute('src'); img.style.background = 'rgba(127,127,127,.25)' }
  })).then(() => new Promise((resolve, reject) => {
    const markup = new XMLSerializer().serializeToString(clone)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="${W}" height="${H}">${markup}</foreignObject></svg>`
    const img = new Image()
    img.onload = () => {
      const tex = document.createElement('canvas')
      tex.width = Math.ceil(W * scale); tex.height = Math.ceil(H * scale)
      tex.getContext('2d')!.drawImage(img, 0, 0, tex.width, tex.height)
      resolve({ tex, scale })
    }
    img.onerror = () => reject(new Error('snapshot'))
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  }))
}
const flat = (W: number, H: number, fill: string) => {
  const tex = document.createElement('canvas'); tex.width = W; tex.height = H
  const ctx = tex.getContext('2d')!; ctx.fillStyle = fill; ctx.fillRect(0, 0, W, H)
  return { tex, scale: 1 }
}

export type ShredderItem = { id: string | number;[k: string]: unknown }

export type ShredderProps<T extends ShredderItem> = {
  items?: T[]
  renderItem: (item: T, index: number) => React.ReactNode
  onShred?: (item: T) => void
  onReorder?: (items: T[]) => void
  width?: number; height?: number; inset?: number; gap?: number
  slitHeight?: number; fallHeight?: number; feedSpeed?: number; bite?: number
  autoFeed?: boolean; stripWidth?: number; curl?: number; dragTilt?: number; lift?: number
  slitColor?: string; color?: string; disabled?: boolean; className?: string
}

export default function Shredder<T extends ShredderItem>({
  items = [], renderItem, onShred, onReorder, width = 340, height = 460, inset = 14, gap = 10,
  slitHeight = 4, fallHeight = 140, feedSpeed = 180, bite = 18, autoFeed = true, stripWidth = 10,
  curl = 1, dragTilt = 6, lift = 1.02, slitColor = '#4a423b', color = '#f8f5ee',
  disabled = false, className = '',
}: ShredderProps<T>) {
  const [order, setOrder] = useState<(string | number)[]>(() => items.map(i => i.id))
  const rank = new Map(order.map((id, i) => [id, i]))
  const weight = (item: T) => rank.get(item.id) ?? order.length + items.indexOf(item)
  const sorted = [...items].sort((a, b) => weight(a) - weight(b))
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const slitRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const slotEls = useRef(new Map<string | number, HTMLLIElement>())
  const itemEls = useRef(new Map<string | number, HTMLDivElement>())
  const cardInit = useRef(new WeakSet<HTMLElement>())
  const cardReady = useRef(new WeakSet<HTMLElement>())
  const cardRaf = useRef(0)
  const cfg = useRef<any>({})
  cfg.current = { items: sorted, height, inset, gap, slitHeight, fallHeight, feedSpeed, bite, autoFeed, stripWidth, curl, dragTilt, lift, onShred, onReorder, disabled }
  const sim = useRef<any>({ raf: 0, last: 0, t: 0, drag: null, feeds: [], strips: [], shifts: new Map(), tops: new Map(), timers: new Set(), dpr: 1, cw: 0, ch: 0 })

  const metrics = () => {
    const c = cfg.current, root = rootRef.current!
    const r = root.getBoundingClientRect()
    const k = r.width / root.offsetWidth || 1
    const lip = c.height - c.fallHeight - c.slitHeight
    return { left: r.left, top: r.top, k, rw: root.offsetWidth, lip, exit: lip + c.slitHeight }
  }
  const at = (el: HTMLElement, m: any) => { const r = el.getBoundingClientRect(); return { x: (r.left - m.left) / m.k, y: (r.top - m.top) / m.k } }
  const local = (e: PointerEvent, m: any) => ({ x: (e.clientX - m.left) / m.k, y: (e.clientY - m.top) / m.k })
  const run = () => { const s = sim.current; if (s.raf) return; s.last = performance.now(); s.raf = requestAnimationFrame(tick) }
  const later = (ms: number, fn: () => void) => { const s = sim.current; const id = setTimeout(() => { s.timers.delete(id); fn() }, ms); s.timers.add(id) }
  const slotOf = (key: string | number) => slotEls.current.get(key)
  const isLive = (key: string | number) => { const slot = slotOf(key); return !!slot && slot.dataset.gone === undefined }
  const liveKeys = () => cfg.current.items.map((i: T) => i.id).filter(isLive)
  const shiftOf = (slot: HTMLElement) => {
    const s = sim.current
    let sh = s.shifts.get(slot)
    if (!sh) { sh = { el: slot, y: 0, v: 0, target: 0, delay: 0 }; s.shifts.set(slot, sh) }
    return sh
  }
  const settle = (origin: HTMLElement | null, entering: Set<HTMLElement> | null) => {
    const s = sim.current; if (!rootRef.current) return
    const m = metrics(); const next = new Map(); const still = reduced(); const active = s.drag ? s.drag.slot : null
    const slots = cfg.current.items.map((i: T) => slotOf(i.id)); const from = origin ? slots.indexOf(origin) : -1
    cfg.current.items.forEach((_item: T, idx: number) => {
      const slot = slots[idx]; if (!slot) return
      const sh = s.shifts.get(slot); const top = at(slot, m).y - (sh ? sh.y : 0); const prev = s.tops.get(slot)
      next.set(slot, top)
      if (slot === active || still) return
      const fresh = (entering && entering.has(slot)) || (prev === undefined && s.tops.size > 0)
      if (fresh) {
        if (sh) { sh.y = 0; sh.v = 0; sh.target = 0; sh.delay = 0 }
        slot.style.transform = ''
        return
      }
      if (prev === undefined) return
      const delta = prev - top; if (Math.abs(delta) < 0.5) return
      const rec = shiftOf(slot); rec.y += delta
      if (from >= 0) rec.delay = Math.max(0, from - 1 - idx) * STAGGER
      slot.style.transform = `translateY(${rec.y}px)`
    })
    s.tops = next; run()
  }
  const reflow = (mutate: () => void, origin: HTMLElement | null = null, entering: Set<HTMLElement> | null = null) => { mutate(); settle(origin, entering) }
  const arrange = (key: any, index: number) => {
    const ids = cfg.current.items.map((i: T) => i.id).filter((id: any) => id !== key)
    const live = ids.filter(isLive); let anchor = 0
    if (index < live.length) anchor = ids.indexOf(live[index]); else if (live.length) anchor = ids.indexOf(live[live.length - 1]) + 1
    ids.splice(anchor, 0, key); return ids
  }
  const commit = (ids: (string | number)[]) => {
    const same = ids.every((id, i) => id === cfg.current.items[i]?.id)
    if (same) return false
    flushSync(() => setOrder(ids)); return true
  }
  const revive = (keys: (string | number)[], index?: number) => {
    const s = sim.current
    if (s.drag) { later(300, () => revive(keys, index)); return }
    const entering = new Set<HTMLElement>()
    reflow(() => {
      if (index !== undefined && keys.length === 1) commit(arrange(keys[0], index))
      keys.forEach(key => {
        const slot = slotOf(key); const el = itemEls.current.get(key)
        if (!slot || slot.dataset.gone === undefined) return
        delete slot.dataset.gone; slot.style.height = ''; slot.style.marginBottom = ''
        if (el) { el.style.visibility = ''; el.style.transform = ''; delete el.dataset.state; resetDragStyle(el) }
        entering.add(slot)
      })
    }, null, entering)
  }
  const collapse = (f: any, s: any) => {
    f.consumed = true; f.el.style.visibility = 'hidden'; delete f.slot.dataset.active
    s.shifts.forEach((sh: any) => { sh.target = 0 })
    reflow(() => { f.slot.dataset.gone = ''; f.slot.style.height = '0px'; f.slot.style.marginBottom = '0px' }, f.slot)
    cfg.current.onShred?.(f.item)
  }
  const consumeNow = (key: any, item: T, el: HTMLElement, slot: HTMLElement) => {
    const s = sim.current
    collapse({ key, item, el, slot, W: 0, H: 0, rx: 0, ry: 0, tx: 0, tilt: 0, lift: 1, v: 0, age: 0, tex: null, ts: 1, consumed: false, strips: 0 }, s)
    run()
  }
  const grab = (d: any, m: any) => {
    const s = sim.current, c = cfg.current
    s.drag = null; s.shifts.forEach((sh: any) => { sh.target = 0 })
    if (reduced()) { consumeNow(d.key, d.item, d.el, d.slot); return }
    const over = d.ry + d.H - m.lip
    const ry = over > c.bite * 1.5 ? m.lip + c.bite * 1.5 - d.H : d.ry
    const lo = c.inset - SLIT, hi = m.rw - c.inset + SLIT - d.W
    const n = Math.max(1, Math.round(d.W / Math.max(4, c.stripWidth)))
    const sw = Math.floor(d.W / n)
    const f: any = { key: d.key, item: d.item, el: d.el, slot: d.slot, W: d.W, H: d.H, rx: d.rx, ry, tx: clamp(d.rx, Math.min(lo, hi), Math.max(lo, hi)), tilt: d.tilt, lift: d.lift, v: c.feedSpeed * TUG, age: 0, tex: null, ts: 1, consumed: false, strips: n }
    let settled = false
    const use = (x: any) => { if (settled) return; settled = true; f.tex = x.tex; f.ts = x.scale; run() }
    d.snap.then(use, () => use(flat(d.W, d.H, d.fill)))
    setTimeout(() => use(flat(d.W, d.H, d.fill)), 400)
    d.el.dataset.state = 'feed'; s.feeds.push(f)
    for (let i = 0; i < n; i++) {
      s.strips.push({ feed: f, x: i * sw, w: i === n - 1 ? d.W - sw * (n - 1) : sw, H: d.H, phase: 'attached', curl: side() * pick(0.35, 0.9) * DEG * c.curl, amp: pick(1.5, 4) * DEG * c.curl, freq: (Math.PI * 2) / pick(34, 60), wave: pick(0, Math.PI * 2), rA: Math.random(), rB: Math.random(), speed: 0, splay: 0, core: 1, rest: 0, alpha: 1, th: 0, ax: 0, ay: 0, vx: 0, vy: 0, hang: 0, pts: [] as number[] })
    }
  }
  const place = (d: any, sp: any) => { d.el.style.transform = `translate(${d.rx - sp.x}px, ${d.ry - sp.y}px) rotate(${d.tilt}deg) scale(${d.lift})` }
  const aim = (d: any, m: any) => {
    const s = sim.current, c = cfg.current, rows: any[] = []
    c.items.forEach((item: T) => {
      if (item.id === d.key) return
      const slot = slotOf(item.id); if (!slot || slot.dataset.gone !== undefined) return
      const top = s.tops.get(slot); if (top === undefined) return
      rows.push({ slot, mid: top + slot.offsetHeight / 2 })
    })
    let j = -1
    if (d.moved && d.ry + d.H < m.lip - 8) {
      const cy = d.ry + d.H / 2; let n = 0
      rows.forEach((r: any) => { if (r.mid < cy) n++ })
      if (d.j >= 0 && n !== d.j) { const edge = rows[n > d.j ? n - 1 : n]; if (edge && Math.abs(edge.mid - cy) < HYSTERESIS) n = d.j }
      j = n
    }
    if (j === d.j) return
    d.j = j
    rows.forEach((row, k) => { shiftOf(row.slot).target = j >= 0 && k < j ? -(d.H + c.gap) : 0 })
  }
  const drop = (d: any) => {
    const s = sim.current, c = cfg.current
    const live = liveKeys().filter((k: any) => k !== d.key)
    const index = clamp(d.j >= 0 ? d.j : d.from, 0, live.length)
    s.shifts.forEach((sh: any) => { sh.target = 0 })
    let changed = false
    reflow(() => { changed = commit(arrange(d.key, index)); d.slot.style.height = `${d.H}px`; d.slot.style.marginBottom = '' })
    d.phase = 'return'
    if (changed) c.onReorder?.(cfg.current.items)
  }
  const tick = (now: number) => {
    const s = sim.current, c = cfg.current, root = rootRef.current, canvas = canvasRef.current
    if (!root || !canvas) { s.raf = 0; return }
    const dt = clamp((now - s.last) / 1000, 0, 0.05); s.last = now; s.t += dt
    const m = metrics(); const d = s.drag
    if (d) {
      if (!d.el.isConnected) s.drag = null
      else {
        const sp = at(d.slot, m); const ceiling = m.lip + c.bite - d.H
        if (d.phase === 'drag') {
          d.tx = d.px - d.gx; d.ty = Math.min(d.py - d.gy, ceiling)
          if (!d.moved && Math.hypot(d.px - d.ox, d.py - d.oy) > 6) d.moved = true
          aim(d, m)
        } else if (d.phase === 'carry') { d.tx = (m.rw - d.W) / 2; d.ty = ceiling }
        else { d.tx = sp.x; d.ty = sp.y }
        const omega = d.phase === 'drag' ? FOLLOW : SETTLE
        ;[d.rx, d.vx] = spring(d.rx, d.vx, d.tx, dt, omega)
        ;[d.ry, d.vy] = spring(d.ry, d.vy, d.ty, dt, omega)
        const lean = d.phase === 'drag' ? clamp(d.vx * 0.012, -c.dragTilt, c.dragTilt) : 0
        d.tilt = ease(d.tilt, lean, dt, 0.09)
        d.lift = ease(d.lift, d.phase === 'return' ? 1 : c.lift, dt, 0.12)
        const over = d.ry + d.H - m.lip
        const bites = d.phase === 'carry' || (d.phase === 'drag' && c.autoFeed)
        if (bites && over >= c.bite - 0.5) grab(d, m)
        else {
          place(d, sp)
          const still = Math.abs(d.rx - d.tx) < 0.2 && Math.abs(d.ry - d.ty) < 0.2 && Math.abs(d.vy) < 2 && Math.abs(d.vx) < 2
          if (d.phase === 'return' && still && Math.abs(d.lift - 1) < 0.002 && Math.abs(d.tilt) < 0.05) {
            d.el.style.transform = ''; delete d.el.dataset.state; delete d.slot.dataset.active; resetDragStyle(d.el)
            d.slot.style.height = ''; s.drag = null
          }
        }
      }
    }
    let pulling = false
    for (let i = s.feeds.length - 1; i >= 0; i--) {
      const f = s.feeds[i]
      if (f.consumed) { f.ry += f.v * dt; if (f.strips === 0) s.feeds.splice(i, 1); continue }
      if (!f.el.isConnected) { s.feeds.splice(i, 1); continue }
      pulling = true
      const sp = at(f.slot, m)
      if (f.tex) { f.age += dt; f.v = c.feedSpeed * (1 + (TUG - 1) * Math.exp(-f.age / TUG_DECAY)); f.ry += f.v * dt }
      f.rx = ease(f.rx, f.tx, dt, 0.1); f.tilt = ease(f.tilt, 0, dt, 0.08); f.lift = ease(f.lift, 1, dt, 0.1)
      if (f.ry >= m.lip) collapse(f, s)
      else { const jitter = Math.sin(s.t * 150) * 0.5; f.el.style.transform = `translate(${f.rx - sp.x + jitter}px, ${f.ry - sp.y}px) rotate(${f.tilt}deg) scale(${f.lift})` }
    }
    let moving = false
    s.shifts.forEach((sh: any, el: HTMLElement) => {
      if (!el.isConnected) { s.shifts.delete(el); return }
      if (sh.delay > 0) { sh.delay -= dt; moving = true; return }
      const n = Math.ceil(dt * 240), h = dt / n
      for (let k = 0; k < n; k++) { sh.v += (-STACK_K * (sh.y - sh.target) - STACK_C * sh.v) * h; sh.y += sh.v * h }
      if (Math.abs(sh.y - sh.target) < 0.15 && Math.abs(sh.v) < 4) {
        sh.y = sh.target; sh.v = 0
        if (sh.target === 0) { el.style.transform = ''; s.shifts.delete(el) } else el.style.transform = `translateY(${sh.y}px)`
      } else { el.style.transform = `translateY(${sh.y}px)`; moving = true }
    })
    const ctx = canvas.getContext('2d')!, dpr = s.dpr
    if (s.strips.length) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height) }
    for (let i = s.strips.length - 1; i >= 0; i--) {
      const st = s.strips[i], f = st.feed
      let len = st.H
      if (st.phase === 'attached') {
        const top = f.ry - m.exit; st.hang = top + st.H
        if (st.hang <= 0) { moving = true; continue }
        st.ax = f.rx + st.x + st.w / 2
        st.th = Math.sin(s.t * 6 + st.wave) * 0.03 * smooth(st.hang / 40)
        if (top >= 0) {
          st.phase = 'free'; st.ay = top; st.vy = f.v; st.vx = pick(-20, 20)
          st.speed = 150 + st.rA * 230; st.splay = (st.rA - 0.5) * 320; st.rest = side() * pick(0.15, 0.6)
          f.strips -= 1
        } else { st.ay = 0; len = st.hang }
      }
      if (st.phase === 'free') {
        const tear = Math.pow(clamp(middle(st.pts) / c.fallHeight, 0, 1), 1.2)
        const breath = 0.85 + 0.15 * Math.sin(s.t * (1 + st.rB * 2) + st.rA * 6.2832)
        st.vy = ease(st.vy, st.speed * breath, dt, 0.25)
        st.vx = ease(st.vx, st.splay * tear + (st.ax - m.rw / 2) * 0.25, dt, 0.4)
        st.ax += st.vx * dt; st.ay += st.vy * dt; st.th = ease(st.th, st.rest, dt, 0.5)
        st.core = 1 - smooth(tear / 0.85) * (0.8 - st.rA * 0.16)
        shape(st, st.H, s.t, tear)
        st.alpha = 1 - smooth((tear - 0.6) / 0.4)
        if (st.alpha <= 0.01 || st.pts[1] > c.fallHeight) { s.strips.splice(i, 1); continue }
      } else { st.core = 1; shape(st, len, s.t, 0); st.alpha = 1 }
      paintStrip(ctx, st, len, dpr)
      moving = true
    }
    if (slitRef.current) slitRef.current.style.transform = pulling ? `translate(${Math.sin(s.t * 140) * 0.5}px, ${Math.cos(s.t * 97) * 0.35}px)` : ''
    s.raf = (s.drag || s.feeds.length || moving) ? requestAnimationFrame(tick) : 0
  }
  /** 取消拖拽时把 fixed 定位还原（否则卡片会永远钉在屏幕上） */
  const resetDragStyle = (el: HTMLElement) => {
    el.style.position = ''
    el.style.left = ''
    el.style.top = ''
    el.style.width = ''
    el.style.height = ''
    el.style.zIndex = ''
    el.style.pointerEvents = ''
    listRef.current?.removeAttribute('data-dragging')
  }

  const begin = (item: T, phase: string, e: PointerEvent | null) => {
    const s = sim.current, c = cfg.current, key = item.id
    const el = itemEls.current.get(key), slot = slotOf(key)
    if (c.disabled || s.drag || !el || !slot || slot.dataset.gone !== undefined) return
    if (s.feeds.some((f: any) => f.key === key)) return
    const card = el.firstElementChild as HTMLElement | null
    if (card) {
      card.style.transition = ''
      card.style.transitionDelay = ''
      card.style.transform = ''
      card.style.opacity = ''
      delete card.dataset.popState
      cardReady.current.delete(card)
    }
    el.style.pointerEvents = ''
    const m = metrics(), sp = at(slot, m), W = slot.offsetWidth, H = slot.offsetHeight
    const p = e ? local(e, m) : { x: sp.x, y: sp.y }
    const face = (el.firstElementChild || el) as HTMLElement
    const fill = getComputedStyle(face).backgroundColor
    let snap: Promise<any>
    try { snap = snapshot(el, W, H) } catch { snap = Promise.reject(new Error('snapshot')) }
    snap.catch(() => {})
    s.drag = { key, item, el, slot, W, H, rx: sp.x, ry: sp.y, tx: sp.x, ty: sp.y, vx: 0, vy: 0, tilt: 0, lift: 1, gx: p.x - sp.x, gy: p.y - sp.y, px: p.x, py: p.y, ox: p.x, oy: p.y, moved: false, from: liveKeys().indexOf(key), j: -1, phase, id: e ? e.pointerId : null, snap, fill: fill === 'rgba(0, 0, 0, 0)' || fill === 'transparent' ? 'rgba(127,127,127,.35)' : fill }
    s.shifts.delete(slot); slot.style.transform = ''
    // 拖拽期间让列表停止裁剪（CSS 里 [data-dragging] 会把 overflow/clip-path 放开），
    // 否则卡片往碎纸机方向拖时会被滚动容器裁掉看不见。
    // 注意：这里不能改成 position:fixed —— at() 给的是缩放容器内的坐标，
    // 直接当 left/top 用会把卡片甩到屏幕外。
    listRef.current?.setAttribute('data-dragging', '')

    reflow(() => { slot.dataset.active = ''; el.dataset.state = 'drag'; slot.style.height = '0px'; slot.style.marginBottom = '0px' }, slot)
    place(s.drag, at(slot, m)); run()
  }
  useLayoutEffect(() => { settle(null, null) })
  /*
   * 条数变化的一小段时间里，卡片的实际位置还是旧值（撕掉的那条正在塌陷、高度还在收），
   * 这时做「是否滚出可视区」的判定必然判错。先按住判定，等布局稳定再放开。
   */
  const holdUntil = useRef(0)
  useLayoutEffect(() => {
    holdUntil.current = performance.now() + 420
  }, [sorted.length])

  useEffect(() => {
    const s = sim.current, root = rootRef.current, canvas = canvasRef.current
    if (!root || !canvas) return
    const fit = () => {
      const dpr = Math.min(3, window.devicePixelRatio || 1)
      const cw = root.offsetWidth + OVER * 2, ch = cfg.current.fallHeight
      if (cw === s.cw && ch === s.ch && dpr === s.dpr) return
      if (s.cw) s.tops = new Map()
      s.cw = cw; s.ch = ch; s.dpr = dpr
      canvas.width = Math.ceil(cw * dpr); canvas.height = Math.ceil(ch * dpr)
    }
    const ro = new ResizeObserver(fit); ro.observe(root); fit()
    return () => ro.disconnect()
  }, [fallHeight])

  /*
   * 撕掉一条后，列表高度会有一个收缩动画。此刻如果顺手判定「卡片是否在可视区」，
   * 剩下那张卡会被误判成在下方、被藏起来（opacity 0），而且之后不会再重新判定，
   * 于是整块看起来空了。这里监听列表尺寸，等布局稳定后再重新判一次。
   */
  useEffect(() => {
    const list = listRef.current
    const root = rootRef.current
    if (!list) return undefined
    let raf = 0
    let timer = 0
    const recheck = () => {
      settle(null, null)
      syncCards(false)
    }
    const bump = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(recheck)
      // 高度收缩动画结束前，卡片位置还是旧值，判出来的结果是错的；
      // 等动画结束后再判一次，才不会把剩下的卡片留在隐藏状态。
      window.clearTimeout(timer)
      timer = window.setTimeout(recheck, 380)
    }
    const ro = new ResizeObserver(bump)
    ro.observe(list)
    root?.addEventListener('transitionend', bump)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(timer)
      ro.disconnect()
      root?.removeEventListener('transitionend', bump)
    }
  }, [])

  useEffect(() => () => { const s = sim.current; cancelAnimationFrame(s.raf); s.raf = 0; cancelAnimationFrame(cardRaf.current); cardRaf.current = 0; s.timers.forEach((id: any) => clearTimeout(id)); s.timers.clear() }, [])
  const keep = (map: any, key: any) => (el: any) => { if (el) map.current.set(key, el); else map.current.delete(key) }
  const scrollList = (direction: number) => {
    const list = listRef.current
    if (!list) return
    const reduce = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    list.scrollBy({ top: direction * Math.max(80, list.clientHeight * 0.72), behavior: reduce ? 'auto' : 'smooth' })
  }

  const syncCards = (entrance: boolean) => {
    const list = listRef.current
    if (!list) return
    const listRect = list.getBoundingClientRect()
    const viewH = listRect.height
    if (!viewH) return
    const hiddenPose = reduced() ? POP_FADE : POP_HIDDEN
    const transition = popTransition()
    const slots = Array.from(list.children) as HTMLElement[]
    const fresh = new Set<HTMLElement>()
    let prepared = false

    for (const slot of slots) {
      const item = slot.firstElementChild as HTMLElement | null
      const card = item?.firstElementChild as HTMLElement | null
      if (!item || !card || cardInit.current.has(card)) continue
      cardInit.current.add(card)
      fresh.add(card)
      prepared = true
      const rect = slot.getBoundingClientRect()
      const above = rect.top + rect.height / 2 < listRect.top + viewH / 2
      card.style.transition = 'none'
      card.style.transform = hiddenPose[above ? 'above' : 'below']
      card.style.opacity = '0'
      card.dataset.popState = above ? 'above' : 'below'
    }
    if (prepared) {
      void list.offsetHeight
    }
    for (const slot of slots) {
      const card = slot.firstElementChild?.firstElementChild as HTMLElement | null
      if (card && (fresh.has(card) || !cardReady.current.has(card))) {
        card.style.transition = transition
        cardReady.current.add(card)
      }
    }

    let order = 0
    // 列表根本不需要滚动时，卡片不可能「滚出可视区」——此时别做隐藏判定，
    // 否则撕掉一条的瞬间会把剩下的卡片误判成已在下方而藏起来。
    const scrollable = list.scrollHeight > viewH + 4
    const settled = performance.now() > holdUntil.current
    for (const slot of slots) {
      const item = slot.firstElementChild as HTMLElement | null
      const card = item?.firstElementChild as HTMLElement | null
      if (!item || !card || slot.dataset.gone !== undefined) continue
      if (slot.dataset.active !== undefined || item.dataset.state === 'drag' || item.dataset.state === 'feed') continue
      const rect = slot.getBoundingClientRect()
      const height = Math.max(rect.height, 1)
      const overlap = Math.min(listRect.bottom, rect.bottom) - Math.max(listRect.top, rect.top)
      const hidden = settled && scrollable && overlap < Math.min(height, viewH) * 0.5
      const state = hidden ? (rect.top + height / 2 < listRect.top + viewH / 2 ? 'above' : 'below') : 'in'
      if (card.dataset.popState === state) {
        item.style.pointerEvents = hidden ? 'none' : ''
        continue
      }
      const delay = entrance && !hidden && fresh.has(card) ? (order++ * 0.05).toFixed(3) : 0
      card.style.transitionDelay = delay ? `${delay}s, ${delay}s, 0s` : ''
      card.style.transform = hidden ? hiddenPose[state === 'above' ? 'above' : 'below'] : ''
      card.style.opacity = hidden ? '0' : ''
      card.dataset.popState = state
      item.style.pointerEvents = hidden ? 'none' : ''
    }
  }

  const scheduleCards = () => {
    if (cardRaf.current) return
    cardRaf.current = requestAnimationFrame(() => {
      cardRaf.current = 0
      syncCards(false)
    })
  }

  useLayoutEffect(() => { syncCards(true) })

  return (
    <div ref={rootRef} className={`shredder${className ? ' ' + className : ''}`} data-disabled={disabled ? '' : undefined}
      style={{ ['--sh-w' as any]: `${width}px`, ['--sh-h' as any]: `${height}px`, ['--sh-inset' as any]: `${inset}px`, ['--sh-gap' as any]: `${gap}px`, ['--sh-slit-h' as any]: `${slitHeight}px`, ['--sh-fall' as any]: `${fallHeight}px`, ['--sh-slit-inset' as any]: `${Math.max(0, inset - SLIT)}px`, ['--sh-over' as any]: `${OVER}px`, ['--sh-slit' as any]: slitColor, ['--sh-ink' as any]: color }}>
      <ul ref={listRef} className="shredder__list" tabIndex={0}
        aria-label={`待办列表，共 ${sorted.length} 条`}
        onScroll={() => {
          if (!sim.current.drag) sim.current.tops = new Map()
          scheduleCards()
        }}>
        {sorted.map((item, index) => (
          <li key={String(item.id)} ref={keep(slotEls, item.id)} className="shredder__slot">
            <div ref={keep(itemEls, item.id)} className="shredder__item" tabIndex={disabled ? -1 : 0}
              aria-disabled={disabled || undefined}
              onPointerDown={e => { if (e.button !== 0) return; try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* noop */ } begin(item, 'drag', e.nativeEvent) }}
              onPointerMove={e => { const d = sim.current.drag; if (!d || d.id !== e.pointerId) return; const p = local(e.nativeEvent, metrics()); d.px = p.x; d.py = p.y }}
              onPointerUp={e => {
                const d = sim.current.drag; if (!d || d.id !== e.pointerId) return
                d.id = null; try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* noop */ }
                const m = metrics(); if (d.ry + d.H > m.lip + 0.5) grab(d, m); else drop(d); run()
              }}
              onKeyDown={e => { if (e.key !== 'Delete' && e.key !== 'Backspace') return; e.preventDefault(); if (e.repeat) return; begin(item, 'carry', null) }}
              onDragStart={e => e.preventDefault()}>
              {renderItem(item, index)}
            </div>
          </li>
        ))}
      </ul>
      {sorted.length > 3 ? (
        <div className="shredder__scroll">
          <button type="button" aria-label="向上滚动待办列表" disabled={disabled} onClick={() => scrollList(-1)}>↑</button>
          <button type="button" aria-label="向下滚动待办列表" disabled={disabled} onClick={() => scrollList(1)}>↓</button>
        </div>
      ) : null}
      <div ref={slitRef} className="shredder__slit" aria-hidden />
      <div className="shredder__fall" aria-hidden><canvas ref={canvasRef} className="shredder__canvas" /></div>
    </div>
  )
}

const shape = (st: any, len: number, time: number, tear: number) => {
  const pts = st.pts; pts.length = 0
  let x = st.ax, y = st.ay
  const steps = Math.ceil(len / SLIVER), swing = (3 + 9 * st.rA) * tear
  const pace = time * (1.6 + st.rA * 2.2) + st.rA * 6.2832
  for (let j = 0; j <= steps; j++) {
    const d = Math.min(j * SLIVER, len)
    const a = st.th + st.curl * d + st.amp * Math.sin(d * st.freq + st.wave)
    const flutter = swing * Math.sin(d * 0.045 + pace)
    pts.push(x + flutter * Math.cos(a), y - flutter * Math.sin(a), a)
    const h = Math.min(SLIVER, len - d); x += Math.sin(a) * h; y += Math.cos(a) * h
  }
}
const middle = (pts: number[]) => { let y = 0; for (let j = 1; j < pts.length; j += 3) y += pts[j]; return (y * 3) / pts.length }
const paintStrip = (ctx: CanvasRenderingContext2D, st: any, len: number, dpr: number) => {
  const { tex, ts } = st.feed; if (!tex) return
  const pts = st.pts, wc = st.w * st.core, half = wc / 2
  const sx = (st.x + (st.w - wc) / 2) * ts, v0 = st.H - len
  ctx.globalAlpha = st.alpha
  for (let j = 0; j + 3 < pts.length; j += 3) {
    const d = (j / 3) * SLIVER, h = Math.min(SLIVER, len - d)
    if (h <= 0) break
    const ca = Math.cos(pts[j + 2]), sa = Math.sin(pts[j + 2])
    ctx.setTransform(dpr * ca, -dpr * sa, dpr * sa, dpr * ca, dpr * (pts[j] + OVER), dpr * pts[j + 1])
    ctx.drawImage(tex, sx, (v0 + d) * ts, wc * ts, h * ts, -half, 0, wc, h + 0.4)
  }
  ctx.globalAlpha = 1
}
