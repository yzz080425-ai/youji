import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { getLastPush } from '../api'
import type { PushMessage } from '../api'
import { onDataChanged } from '../lib/dataEvents'
import { markBackdropClose } from '../lib/backdrop'
import './PushEnvelope.css'

type Weather = { text: string; tmin: number; tmax: number; pop: number; code?: number } | null
type Course = { start?: string; end?: string; name?: string; location?: string }
type Detail = {
  kind: 'brief' | 'preview'
  date: string
  weekday: string
  week?: number
  city?: string
  weather?: Weather
  advice?: string[]
  courses?: Course[]
  showCourses?: boolean
}
type Message = PushMessage & { detail: Detail }

const weatherIcon = (code?: number) => {
  if (code === undefined) return '·'
  if (code === 0) return '☀️'
  if (code <= 2) return '🌤'
  if (code === 3) return '☁️'
  if (code <= 48) return '🌫'
  if (code <= 67) return '🌧'
  if (code <= 77) return '❄️'
  if (code <= 82) return '🌦'
  return '⛈'
}

const Arrow = () => (
  <svg className="pe-arrow" width="26" height="14" viewBox="0 0 26 14" fill="none" aria-hidden="true">
    <path d="M1 11.5C4.5 4.5 9 2.6 13.6 6c3 2.2 4.4 3.6 6.6 2.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    <path d="M18.6 6.2 21 8.8 17.8 9.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

/** 信纸里的完整内容：天气 · 穿 · 课程 */
function LetterBody({ d }: { d: Detail }) {
  const courses = d.courses || []
  const umbrella = (d.advice || [])[0] || ''
  const wear = (d.advice || [])[1] || ''
  const isBrief = d.kind === 'brief'
  return (
    <div className="pe-card">
      <header className="pe-hd">
        <span className={`pe-tag${isBrief ? '' : ' is-preview'}`}>{isBrief ? '早报' : '明日预告'}</span>
        <span className="pe-date">
          {Number(d.date.slice(5, 7))}月{Number(d.date.slice(8, 10))}日 周{d.weekday}
          {d.week ? ` · 第 ${d.week} 周` : ''}
        </span>
      </header>

      {d.weather ? (
        <section className="pe-sec">
          <div className="pe-wline">
            <span className="pe-wicon" aria-hidden="true">{weatherIcon(d.weather.code)}</span>
            <span className="pe-wcity">{d.city || ''}</span>
            <span className="pe-wtext">{d.weather.text}</span>
            <mark className="pe-hl pe-hl-temp">{d.weather.tmin}~{d.weather.tmax}℃</mark>
            {umbrella ? <span className="pe-note"><Arrow />{umbrella}</span> : null}
          </div>
          {wear ? (
            <div className="pe-wear">
              <span className="pe-label">穿</span>
              <span>{wear}</span>
            </div>
          ) : null}
        </section>
      ) : null}

      {d.showCourses !== false ? (
        <section className="pe-sec">
          <div className="pe-sec-hd">
            <span className="pe-label">课程</span>
            <span className="pe-sec-sub">
              {courses.length
                ? <>{isBrief ? '今天' : '明天'} <mark className="pe-hl">{courses.length}</mark> 节</>
                : <>{isBrief ? '今天没课' : '明天没课'}</>}
            </span>
          </div>
          {courses.length ? (
            <ul className="pe-list">
              {courses.map((c, i) => (
                <li key={i}>
                  <mark className="pe-hl pe-hl-time">{c.start}</mark>
                  <span className="pe-cname">{c.name}</span>
                  {c.location ? <span className="pe-cloc">{c.location}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}

export default function PushEnvelope() {
  const [msg, setMsg] = useState<Message | null>(null)
  const [mode, setMode] = useState<'closed' | 'peek' | 'open'>('closed')

  // 抽出信纸时锁住背后的页面：一是别让它滚动，二是别让点遮罩那一下穿透过去
  useEffect(() => {
    const root = document.documentElement
    if (mode === 'open') {
      root.classList.add('pe-open')
      return () => root.classList.remove('pe-open')
    }
    root.classList.remove('pe-open')
    return undefined
  }, [mode])

  const close = () => {
    // 关掉之后 400ms 内的 click 一律吞掉，防止点遮罩时把下面的按钮点开了
    markBackdropClose()
    setMode('peek')
  }

  useEffect(() => {
    let alive = true
    const load = () => {
      void getLastPush()
        .then(res => { if (alive) setMsg(res.message as Message | null) })
        .catch(() => { if (alive) setMsg(null) })
    }
    load()
    const off = onDataChanged(load)
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      off()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  if (!msg || !msg.detail) return null
  const d = msg.detail
  const isBrief = msg.kind === 'brief'

  return (
    <>
      <div className={`pe pe-${mode}`} role="group" aria-label="上次推送">
        {/* 信纸：露出来的那一角可以点开看全文 */}
        <div
          className="pe-letter"
          role="button"
          tabIndex={0}
          aria-label={mode === 'open' ? '收起' : '展开查看推送内容'}
          onClick={() => setMode(prev => (prev === 'peek' ? 'open' : prev === 'closed' ? 'peek' : 'closed'))}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              setMode(prev => (prev === 'peek' ? 'open' : prev === 'closed' ? 'peek' : 'closed'))
            }
          }}
        >
          <div className="pe-letter-inner">
            <span className="pe-kind">{isBrief ? '早报' : '预告'}</span>
            {d.weather ? <span className="pe-weather">{weatherIcon(d.weather.code)} {d.weather.tmin}~{d.weather.tmax}℃</span> : null}
          </div>
        </div>

        {/* 信封本体：轻点收回 */}
        <div
          className="pe-body"
          role="button"
          tabIndex={0}
          aria-label={mode === 'peek' ? '把信纸收回信封' : '打开信封'}
          onClick={() => setMode(prev => (prev === 'peek' ? 'closed' : 'peek'))}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              setMode(prev => (prev === 'peek' ? 'closed' : 'peek'))
            }
          }}
        >
          <span className="pe-flap" aria-hidden="true" />
          <span className="pe-seal" aria-hidden="true">✦</span>
        </div>
      </div>

      {mode === 'open' ? createPortal(
        <div
          className="pe-mask"
          role="presentation"
          onClick={e => {
            e.stopPropagation()
            if (e.target === e.currentTarget) close()
          }}
        >
          <div className="pe-sheet" role="dialog" aria-modal="true" aria-label="推送详情">
            <span className="pe-sheet-hd">这封信是你上次收到的推送</span>
            <LetterBody d={d} />
            <button type="button" className="pe-close" onClick={close}>收起来</button>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  )
}
