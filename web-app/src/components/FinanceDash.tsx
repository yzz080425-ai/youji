import { useEffect, useMemo, useRef, useState } from 'react'
import { fmtMoney, getAccounts } from '../api'
import type { Account } from '../api'
import type { Expense } from '../types'
import { onDataChanged } from '../lib/dataEvents'
import './FinanceDash.css'

const COLORS = ['#df6b3c', '#3b7a4b', '#f8dc4c', '#8f6fd6', '#4aa8e8', '#c2412d', '#2fb1a3', '#f59a2f']
const pad2 = (n: number) => String(n).padStart(2, '0')
const yuan = (n: number) => `${n < 0 ? '-' : ''}¥${fmtMoney(Math.abs(n))}`

/* 数字滚动：金额从旧值滚到新值，像收银机跳字 */
function useCountUp(target: number, duration = 760) {
  const [value, setValue] = useState(target)
  const fromRef = useRef(target)
  const reduce = useRef(false)

  useEffect(() => {
    reduce.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  }, [])

  useEffect(() => {
    const from = fromRef.current
    if (from === target || reduce.current) {
      fromRef.current = target
      setValue(target)
      return undefined
    }
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      const next = from + (target - from) * eased
      setValue(next)
      if (p < 1) {
        raf = requestAnimationFrame(tick)
      } else {
        fromRef.current = target
        setValue(target)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])

  return value
}

/** 环形图中心专用：环孔只有 60px 宽，上万就缩写，不然会压到环上 */
const donutMoney = (v: number) => {
  if (!Number.isFinite(v)) return '0'
  if (Math.abs(v) >= 10000) return `${(v / 10000).toFixed(1)}万`
  return String(Math.round(v))
}

const aniMoney = (v: number) => {
  const abs = Math.abs(v)
  return abs.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export default function FinanceDash({ list, month }: { list: Expense[]; month: string }) {
  const now = new Date()
  const monthKey = month || `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`
  const label = (() => {
    const [y, m] = monthKey.split('-')
    return `${y}年${Number(m)}月`
  })()

  const [accounts, setAccounts] = useState<Account[] | null>(null)
  // 余额小票必须跟着记账一起变：list 变了（刚记完一笔）或者别处发了通知都重新取。
  useEffect(() => {
    let alive = true
    void getAccounts()
      .then(res => { if (alive) setAccounts(res.accounts) })
      .catch(() => { if (alive) setAccounts([]) })
    return () => { alive = false }
  }, [list])

  useEffect(() => {
    return onDataChanged(() => {
      void getAccounts()
        .then(res => setAccounts(res.accounts))
        .catch(() => setAccounts([]))
    })
  }, [])

  const rows = useMemo(
    () => list.filter(r => (r.date || '').startsWith(monthKey) && !r.exclude_stats),
    [list, monthKey],
  )

  let spent = 0
  let income = 0
  const byCategory = new Map<string, number>()
  for (const r of rows) {
    const amount = Math.abs(Number(r.amount) || 0)
    if (r.type === 'income') {
      income += amount
    } else {
      spent += amount
      const key = r.category || '其他'
      byCategory.set(key, (byCategory.get(key) || 0) + amount)
    }
  }
  const balance = income - spent

  const [yy, mm] = monthKey.split('-').map(Number)
  const days = new Date(yy, mm, 0).getDate()
  const daily = Array.from({ length: days }, (_, i) => {
    const day = pad2(i + 1)
    let sum = 0
    let count = 0
    for (const r of rows) {
      if (r.type !== 'income' && (r.date || '').slice(0, 10) === `${monthKey}-${day}`) {
        sum += Math.abs(Number(r.amount) || 0)
        count += 1
      }
    }
    return { day: i + 1, sum, count }
  })
  const maxDay = Math.max(1, ...daily.map(d => d.sum))
  const spentDays = daily.filter(d => d.sum > 0).length

  // 交互状态
  const [activeDay, setActiveDay] = useState<number | null>(null)
  const [activeCat, setActiveCat] = useState<string | null>(null)

  // 柱子只有几像素宽，手指直接点很难命中：
  // 按住横向滑过去就能逐天扫，松手停在最后那天
  const barsRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef({ active: false, startX: 0, moved: false })

  const scrub = (clientX: number) => {
    const el = barsRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (!rect.width) return
    const ratio = (clientX - rect.left) / rect.width
    const idx = Math.min(daily.length, Math.max(1, Math.ceil(ratio * daily.length)))
    setActiveDay(idx)
  }

  // 换月份时把选中状态清掉，避免指到不存在的日子
  useEffect(() => {
    setActiveDay(null)
    setActiveCat(null)
  }, [monthKey])

  const cats = [...byCategory.entries()].sort((a, b) => b[1] - a[1])
  const top = cats.slice(0, 6)
  const rest = cats.slice(6).reduce((sum, [, v]) => sum + v, 0)
  if (rest > 0) top.push(['其他', rest])
  const catTotal = top.reduce((sum, [, v]) => sum + v, 0) || 1

  let offset = 0
  const radius = 46
  const circumference = 2 * Math.PI * radius
  const segments = top.map(([name, value], i) => {
    const length = (value / catTotal) * circumference
    const seg = { name, value, color: COLORS[i % COLORS.length], dash: `${Math.max(0, length - 2)} ${circumference}`, offset: -offset }
    offset += length
    return seg
  })

  const biggest = cats[0]
  const avg = spent / Math.max(1, days)

  // 滚动的数字
  const spentShow = useCountUp(spent)
  const incomeShow = useCountUp(income)
  const balanceShow = useCountUp(balance)
  const assetsShow = useCountUp(accounts ? accounts.reduce((sum, a) => sum + a.balance, 0) : 0)

  const dayPick = activeDay === null ? null : daily[activeDay - 1]
  const catPick = activeCat ? segments.find(s => s.name === activeCat) : null
  const centerTitle = catPick ? catPick.name : '本月支出'
  const centerValue = catPick ? catPick.value : spent

  return (
    <section className={`fd${activeCat ? ' has-cat' : ''}`}>
      <div className="fd-receipt fd-anim" style={{ animationDelay: '0ms' }}>
        <div className="fd-receipt-hd">
          <span className="fd-receipt-brand">友记 · 月度账目</span>
          <span className="fd-receipt-date">{label}</span>
        </div>
        <div className="fd-line"><span>支出</span><span className="fd-minus">−¥{aniMoney(spentShow)}</span></div>
        <div className="fd-line"><span>收入</span><span className="fd-plus">+¥{aniMoney(incomeShow)}</span></div>
        <div className="fd-total">
          <span>结余</span>
          <span className={`fd-ring${balance < 0 ? ' is-neg' : ''}`}>{balance < 0 ? '-' : ''}¥{aniMoney(balanceShow)}</span>
        </div>
        <div className="fd-receipt-foot">日均支出 ¥{fmtMoney(avg)}</div>
      </div>

      <div className="fd-card fd-anim" style={{ animationDelay: '70ms' }}>
        <div className="fd-h">
          <span>每日支出</span>
          <span className="fd-h-sub">{spentDays} / {days} 天有支出</span>
        </div>
        <div
          className="fd-bars"
          role="group"
          aria-label={`${label}每日支出`}
          ref={barsRef}
          onPointerDown={e => {
            dragRef.current = { active: true, startX: e.clientX, moved: false }
            e.currentTarget.setPointerCapture?.(e.pointerId)
            scrub(e.clientX)
          }}
          onPointerMove={e => {
            const d = dragRef.current
            if (!d.active) return
            if (Math.abs(e.clientX - d.startX) > 6) d.moved = true
            scrub(e.clientX)
          }}
          onPointerUp={() => { dragRef.current.active = false }}
          onPointerCancel={() => { dragRef.current.active = false }}
        >
          {daily.map(d => {
            const on = activeDay === d.day
            return (
              <button
                key={d.day}
                type="button"
                className={`fd-bar-btn${d.sum > 0 ? ' has' : ''}${on ? ' on' : ''}`}
                aria-pressed={on}
                aria-label={`${d.day} 日${d.sum > 0 ? `支出 ${fmtMoney(d.sum)} 元，${d.count} 笔` : '没有支出'}`}
                onClick={() => {
                  // 滑动扫过时不要触发「再点一次取消」
                  if (dragRef.current.moved) {
                    dragRef.current.moved = false
                    return
                  }
                  setActiveDay(on ? null : d.day)
                }}
              >
                <span
                  className="fd-bar"
                  style={{ height: d.sum > 0 ? `${Math.max(8, Math.round((d.sum / maxDay) * 100))}%` : '0%' }}
                />
              </button>
            )
          })}
        </div>
        <div className="fd-axis"><span>1</span><span>{Math.ceil(days / 2)}</span><span>{days}</span></div>
        <div className={`fd-day-tip${dayPick ? ' on' : ''}`} aria-live="polite">
          {dayPick ? (
            dayPick.sum > 0 ? (
              <>
                <strong>{dayPick.day} 日</strong>
                <span>¥{fmtMoney(dayPick.sum)}</span>
                <em>{dayPick.count} 笔</em>
              </>
            ) : (
              <>
                <strong>{dayPick.day} 日</strong>
                <span>没有支出</span>
              </>
            )
          ) : (
            <span className="fd-day-hint">点任意一根柱子看当天明细 · 最高 ¥{fmtMoney(maxDay)}</span>
          )}
        </div>
      </div>

      <div className="fd-card fd-anim" style={{ animationDelay: '140ms' }}>
        <div className="fd-h"><span>花去哪了</span><span className="fd-h-sub">共 {cats.length} 类</span></div>
        {top.length === 0 ? (
          <p className="fd-empty">这个月还没有支出。</p>
        ) : (
          <div className="fd-donut-row">
            <svg className="fd-donut" viewBox="0 0 120 120" role="img" aria-label="支出分类占比">
              <circle cx="60" cy="60" r={radius} fill="none" stroke="rgba(46,40,33,0.08)" strokeWidth="14" />
              {segments.map(s => (
                <circle
                  key={s.name}
                  className={`fd-seg${activeCat === s.name ? ' on' : ''}`}
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={activeCat === s.name ? 18 : 14}
                  strokeDasharray={s.dash}
                  strokeDashoffset={s.offset}
                  strokeLinecap="butt"
                  transform="rotate(-90 60 60)"
                  onClick={() => setActiveCat(activeCat === s.name ? null : s.name)}
                >
                  <title>{`${s.name} ¥${fmtMoney(s.value)}`}</title>
                </circle>
              ))}
              <text x="60" y={catPick ? 54 : 57} textAnchor="middle" className="fd-donut-num">
                ¥{donutMoney(catPick ? centerValue : spentShow)}
              </text>
              <text x="60" y={catPick ? 69 : 72} textAnchor="middle" className="fd-donut-sub">
                {catPick ? `${centerTitle} · ${Math.round((catPick.value / catTotal) * 100)}%` : centerTitle}
              </text>
            </svg>
            <ul className="fd-legend">
              {top.map(([name, value], i) => (
                <li key={name}>
                  <button
                    type="button"
                    className={`fd-legend-btn${activeCat === name ? ' on' : ''}`}
                    aria-pressed={activeCat === name}
                    onClick={() => setActiveCat(activeCat === name ? null : name)}
                  >
                    <i style={{ background: COLORS[i % COLORS.length] }} />
                    <span className="fd-legend-name">{name}</span>
                    <span className="fd-legend-val">{Math.round((value / catTotal) * 100)}%</span>
                    <span className="fd-legend-amt">¥{fmtMoney(value)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {activeCat ? (
          <p className="fd-cat-tip">正在看「{activeCat}」，再点一次回到全部分类。</p>
        ) : null}
      </div>

      <div className="fd-note fd-anim" style={{ animationDelay: '210ms' }} role="note">
        <div className="fd-note-h">小提醒</div>
        {!biggest ? <p>这个月还没花钱，保持住。</p> : null}
        <p>{balance >= 0 ? `收支结余 ¥${fmtMoney(balance)}，还有余量。` : `超支 ¥${fmtMoney(-balance)}，后面收着点。`}</p>
      </div>

      {accounts && accounts.length > 0 ? (
        <div className="fd-receipt fd-receipt-small fd-anim" style={{ animationDelay: '280ms' }}>
          <div className="fd-receipt-hd"><span className="fd-receipt-brand">账户余额</span></div>
          {accounts.map(a => (
            <div className="fd-line" key={a.id}>
              <span>{a.name}</span>
              <span className={a.balance < 0 ? 'fd-minus' : ''}>{yuan(a.balance)}</span>
            </div>
          ))}
          <div className="fd-total">
            <span>资产合计</span>
            <span className="fd-ring">¥{aniMoney(assetsShow)}</span>
          </div>
        </div>
      ) : null}
    </section>
  )
}
