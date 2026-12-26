import { createPortal } from 'react-dom'
import { markBackdropClose } from '../lib/backdrop'
import './WeekSheet.css'

type Course = { start?: string; end?: string; name?: string; location?: string; teacher?: string }
type Day = { day: number; date: string; courses: Course[] }

/*
 * 本周课表：总览页点一下，底部滑出整周（周一到周日）。
 * 今天那一行标荧光笔，已经上完的课变淡。
 */
const WD = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const pad2 = (n: number) => String(n).padStart(2, '0')

export default function WeekSheet({
  open,
  onClose,
  week,
  weekNo,
}: {
  open: boolean
  onClose: () => void
  week: Day[]
  weekNo?: number
}) {
  if (!open) return null

  const now = new Date()
  const todayIso = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
  const nowHm = now.toTimeString().slice(0, 5)
  const total = week.reduce((sum, d) => sum + (d.courses?.length || 0), 0)

  return createPortal(
    <div
      className="wk-mask"
      role="presentation"
      onPointerDown={e => { if (e.target === e.currentTarget) { markBackdropClose(); onClose() } }}
    >
      <div className="wk" role="dialog" aria-modal="true" aria-label="本周课表">
        <div className="wk-hd">
          <span>
            本周课表
            {weekNo ? <em>第 {weekNo} 周</em> : null}
          </span>
          <button type="button" className="wk-close" onClick={onClose}>收起</button>
        </div>

        {total === 0 ? (
          <p className="wk-empty">这一周没有课，好好安排。</p>
        ) : (
          <div className="wk-list">
            {week.map((d, i) => {
              const iso = d.date || ''
              const isToday = iso === todayIso
              const list = [...(d.courses || [])].sort((a, b) => String(a.start || '').localeCompare(String(b.start || '')))
              return (
                <div className={`wk-day${isToday ? ' is-today' : ''}${list.length ? '' : ' is-empty'}`} key={iso || i}>
                  <div className="wk-day-hd">
                    <span className="wk-wd">{WD[i]}</span>
                    <span className="wk-date">{iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : ''}</span>
                    {isToday ? <span className="wk-tag">今天</span> : null}
                  </div>
                  {list.length ? (
                    <ul className="wk-courses">
                      {list.map((c, j) => {
                        const done = isToday && (c.end || '99:99') < nowHm
                        return (
                          <li className={done ? 'done' : ''} key={j}>
                            <span className="wk-time">{c.start}{c.end ? `–${c.end}` : ''}</span>
                            <span className="wk-name">{c.name}</span>
                            {c.location ? <span className="wk-loc">{c.location}</span> : null}
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <div className="wk-none">没课</div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}