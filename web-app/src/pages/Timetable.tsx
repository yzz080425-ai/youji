import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import jsQR from 'jsqr'
import Drawer from '../components/Drawer'
import DateField from '../components/DateField'
import HoldButton from '../components/HoldButton'
import NumberPad from '../components/NumberPad'
import PaperSelect from '../components/PaperSelect'
import PaperTime from '../components/PaperTime'
import useToast from '../components/useToast'
import { errText, getTimetable, importTimetableQr, saveTimetable } from '../api'
import { shrinkImage } from '../lib/image'
import type { Course, PeriodTime, Timetable } from '../types'
import './Timetable.css'

const DAYS = ['一', '二', '三', '四', '五', '六', '日']
const ROW_H = 52
const TODAY = new Date().getDay() || 7

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const pad2 = (n: number) => String(n).padStart(2, '0')
const range = (lo: number, hi: number) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)

const mondayOfWeek = () => {
  const d = new Date()
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`
}

type QrPreview = {
  courses: Course[]
  totalWeeks: number
  week1Monday: string
  periods: Record<string, PeriodTime>
  lessons: number
}

/** 把二维码图片读成里面的文字（学习通课表分享链接） */
async function decodeQrImage(dataUrl: string): Promise<string | null> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('图片读不出来'))
    el.src = dataUrl
  })
  const canvas = document.createElement('canvas')
  canvas.width = img.width
  canvas.height = img.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(img, 0, 0)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const hit = jsQR(pixels.data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' })
  return hit ? hit.data : null
}



function defaultPeriods(): Record<string, PeriodTime> {
  const times = [
    ['08:10', '08:50'], ['09:00', '09:40'], ['10:05', '10:45'], ['10:55', '11:35'],
    ['13:30', '14:10'], ['14:20', '15:00'], ['15:25', '16:05'], ['16:15', '16:55'],
  ]
  const out: Record<string, PeriodTime> = {}
  times.forEach(([start, end], i) => { out[String(i + 1)] = { start, end } })
  return out
}

function normalize(raw: Partial<Timetable>): Timetable {
  const periods = defaultPeriods()
  for (const [key, value] of Object.entries(raw.periods || {})) {
    if (value && typeof value === 'object') {
      periods[key] = { start: String(value.start || ''), end: String(value.end || '') }
    }
  }
  for (let p = 1; p <= 16; p++) {
    if (!periods[String(p)]) periods[String(p)] = { start: '', end: '' }
  }
  const courses: Course[] = (Array.isArray(raw.courses) ? raw.courses : []).map(course => {
    const periodsOf = [...new Set((course.periods || []).map(Number).filter(p => Number.isInteger(p) && p >= 1 && p <= 16))].sort((a, b) => a - b)
    const weeksOf = [...new Set((course.weeks || []).map(Number).filter(w => Number.isInteger(w) && w >= 1))].sort((a, b) => a - b)
    return {
      day: clamp(Number(course.day) || 1, 1, 7),
      periods: periodsOf,
      name: String(course.name || ''),
      location: String(course.location || ''),
      teacher: String(course.teacher || ''),
      weeks: weeksOf,
    }
  }).filter(course => course.periods.length > 0)

  const week1 = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.week1Monday || '')) ? String(raw.week1Monday) : mondayOfWeek()
  return {
    week1Monday: week1,
    totalWeeks: clamp(Number(raw.totalWeeks) || 20, 1, 30),
    periodCount: clamp(Number(raw.periodCount) || 8, 1, 16),
    periods,
    courses,
  }
}

function weekOf(week1: string) {
  const start = new Date(`${week1}T00:00:00`)
  if (Number.isNaN(start.getTime())) return 0
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.floor((today.getTime() - start.getTime()) / 86400000 / 7) + 1
}

type WeekMode = 'all' | 'odd' | 'even' | 'custom'

type CourseForm = {
  name: string
  location: string
  teacher: string
  day: number
  p1: number
  p2: number
  weekMode: WeekMode
  from: number
  to: number
  customWeeks: number[]
}

function weeksModeOf(weeks: number[], total: number): { mode: WeekMode; from: number; to: number } {
  const sorted = [...new Set(weeks.map(Number).filter(w => Number.isInteger(w) && w >= 1 && w <= total))].sort((a, b) => a - b)
  if (!sorted.length) return { mode: 'all', from: 1, to: total }
  const lo = Math.min(...sorted)
  const hi = Math.max(...sorted)
  const span = range(lo, hi)
  const set = new Set(sorted)
  if (span.every(w => set.has(w))) return { mode: 'all', from: lo, to: hi }
  const odd = span.filter(w => w % 2 === 1)
  if (odd.length === sorted.length && odd.every(w => set.has(w))) return { mode: 'odd', from: lo, to: hi }
  const even = span.filter(w => w % 2 === 0)
  if (even.length === sorted.length && even.every(w => set.has(w))) return { mode: 'even', from: lo, to: hi }
  return { mode: 'custom', from: lo, to: hi }
}

function weeksFromForm(form: CourseForm, total: number) {
  if (form.weekMode === 'custom') {
    return [...new Set(form.customWeeks.map(Number)
      .filter(w => Number.isInteger(w) && w >= 1 && w <= total))].sort((a, b) => a - b)
  }
  const a = clamp(Number(form.from) || 1, 1, total)
  const b = clamp(Number(form.to) || total, 1, total)
  const lo = Math.min(a, b)
  const hi = Math.max(a, b)
  const span = range(lo, hi)
  if (form.weekMode === 'all') return span
  if (form.weekMode === 'odd') return span.filter(w => w % 2 === 1)
  if (form.weekMode === 'even') return span.filter(w => w % 2 === 0)
  return []
}

/** 把 [7,8,9,10,11,16,...] 压成「第 7-11、16-20 周」这种好看的说法 */
function weeksText(weeks: number[]): string {
  const list = [...new Set(weeks)].sort((a, b) => a - b)
  if (!list.length) return '未选'
  const parts: string[] = []
  let start = list[0]
  let prev = list[0]
  for (let i = 1; i <= list.length; i++) {
    const w = list[i]
    if (w === prev + 1) {
      prev = w
      continue
    }
    parts.push(start === prev ? `${start}` : `${start}-${prev}`)
    start = w
    prev = w
  }
  return parts.join('、')
}

function emptyCourseForm(day: number, period: number, totalWeeks: number): CourseForm {
  return {
    name: '', location: '', teacher: '',
    day, p1: period, p2: period,
    weekMode: 'all', from: 1, to: totalWeeks, customWeeks: [],
  }
}

function formOfCourse(course: Course, totalWeeks: number): CourseForm {
  const periods = [...course.periods].sort((a, b) => a - b)
  const mode = weeksModeOf(course.weeks, totalWeeks)
  return {
    name: course.name,
    location: course.location,
    teacher: course.teacher,
    day: course.day,
    p1: periods[0] || 1,
    p2: periods[periods.length - 1] || 1,
    weekMode: mode.mode,
    from: mode.from,
    to: mode.to,
    customWeeks: [...course.weeks].sort((a, b) => a - b),
  }
}

export default function Timetable({ onBack }: { onBack: () => void }) {
  const toast = useToast()
  const nameRef = useRef<HTMLInputElement>(null)
  const backTimer = useRef<number | undefined>(undefined)
  const [data, setData] = useState<Timetable | null>(null)
  const [snapshot, setSnapshot] = useState('')
  const [err, setErr] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<number | null>(null)
  const [form, setForm] = useState<CourseForm>(() => emptyCourseForm(1, 1, 20))
  const [saving, setSaving] = useState(false)
  // 总周数 / 总节数用应用内数字键盘，只能输入整数
  const [pad, setPad] = useState<null | 'weeks' | 'periods'>(null)
  const [padText, setPadText] = useState('')
  const padReplace = useRef(false)
  // 学习通课表二维码导入（只在开学导入一次，入口做得很轻）
  const qrRef = useRef<HTMLInputElement>(null)
  const [scanning, setScanning] = useState(false)
  const [preview, setPreview] = useState<QrPreview | null>(null)
  const [qrHelpOpen, setQrHelpOpen] = useState(false)
  const load = useCallback(() => {
    void getTimetable().then(raw => {
      const next = normalize(raw)
      setData(next)
      setSnapshot(JSON.stringify(next))
      setErr('')
    }).catch(e => setErr(errText(e)))
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => () => {
    if (backTimer.current) window.clearTimeout(backTimer.current)
  }, [])

  useEffect(() => {
    if (!drawerOpen) return
    const timer = window.setTimeout(() => nameRef.current?.focus(), 120)
    return () => window.clearTimeout(timer)
  }, [drawerOpen])

  const grid = useMemo(() => {
    const map = new Map<string, { index: number; first: number; span: number }>()
    if (!data) return map
    data.courses.forEach((course, index) => {
      const periods = [...course.periods].sort((a, b) => a - b)
      if (!periods.length) return
      const first = periods[0]
      periods.forEach(p => map.set(`${course.day}-${p}`, { index, first, span: periods.length }))
    })
    return map
  }, [data])

  const dirty = data !== null && JSON.stringify(data) !== snapshot
  const week = data ? weekOf(data.week1Monday) : 0
  const weekText = data
    ? (week >= 1 && week <= data.totalWeeks ? `第 ${week} 周 · 共 ${data.totalWeeks} 周` : `不在学期内 · 共 ${data.totalWeeks} 周`)
    : '加载中…'
  const formWeeks = data ? weeksFromForm(form, data.totalWeeks) : []
  const formLo = data ? clamp(Math.min(form.from, form.to), 1, data.totalWeeks) : 1
  const formHi = data ? clamp(Math.max(form.from, form.to), 1, data.totalWeeks) : 1
  const formWeekLabel = form.weekMode === 'odd' ? '单周' : form.weekMode === 'even' ? '双周' : '每周'

  function openNew(day: number, period: number) {
    setEditing(null)
    setForm(emptyCourseForm(day, period, data?.totalWeeks ?? 20))
    setDrawerOpen(true)
  }

  function pickQr() {
    if (scanning) return
    qrRef.current?.click()
  }

  async function onQrFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.show('选一张二维码截图')
      return
    }
    setScanning(true)
    try {
      const image = await shrinkImage(file, 1600)
      const link = await decodeQrImage(image)
      if (!link) {
        toast.show('这张图里没找到二维码，裁掉多余部分再试')
        return
      }
      const res = await importTimetableQr(link)
      const courses = (res.courses || []).filter(c => c && c.name && c.periods?.length)
      if (!courses.length) {
        toast.show('这张课表里还没有课程')
        return
      }
      setPreview({
        courses,
        totalWeeks: clamp(Number(res.totalWeeks) || 20, 1, 30),
        week1Monday: /^\d{4}-\d{2}-\d{2}$/.test(String(res.week1Monday || '')) ? String(res.week1Monday) : '',
        periods: res.periods || {},
        lessons: res.meta?.lessons || 0,
      })
      setQrHelpOpen(false)
    } catch (err) {
      toast.show(errText(err))
    } finally {
      setScanning(false)
    }
  }

  function applyPreview() {
    if (!data || !preview) return
    const keyOf = (c: Course) => `${c.day}|${[...c.periods].sort((a, b) => a - b).join(',')}|${c.name}`
    const seen = new Set(data.courses.map(keyOf))
    const added = preview.courses.filter(c => !seen.has(keyOf(c)))
    const courses = [...data.courses, ...added]
    // 空课表（刚注册）以分享课表的周次和开学日为准
    const fresh = data.courses.length === 0
    const totalWeeks = clamp(Math.max(fresh ? preview.totalWeeks : data.totalWeeks, preview.totalWeeks), 1, 30)
    const maxPeriod = courses.reduce((m, c) => Math.max(m, ...c.periods), 0)
    const periodCount = clamp(Math.max(data.periodCount, maxPeriod), 1, 16)
    const periods: Record<string, PeriodTime> = { ...data.periods }
    for (const [idx, time] of Object.entries(preview.periods)) {
      if (time?.start && time?.end) periods[idx] = time
    }
    setData({
      ...data,
      courses,
      totalWeeks,
      periodCount,
      periods,
      week1Monday: fresh && preview.week1Monday ? preview.week1Monday : data.week1Monday,
    })
    setPreview(null)
    toast.show(added.length
      ? `已导入 ${added.length} 门课，记得点保存`
      : '这些课课表里都有了，没有新增')
  }

  function openEdit(index: number) {
    const course = data?.courses[index]
    if (!course || !data) return
    setEditing(index)
    setForm(formOfCourse(course, data.totalWeeks))
    setDrawerOpen(true)
  }

  function saveCourse(e: FormEvent) {
    e.preventDefault()
    if (!data) return
    const name = form.name.trim()
    if (!name) {
      toast.show('课程名不能为空')
      nameRef.current?.focus()
      return
    }
    const lo = clamp(Math.min(form.p1, form.p2), 1, data.periodCount)
    const hi = clamp(Math.max(form.p1, form.p2), 1, data.periodCount)
    const weeks = weeksFromForm(form, data.totalWeeks)
    if (!weeks.length) {
      toast.show(form.weekMode === 'odd' || form.weekMode === 'even'
        ? '这个范围内没有符合单/双周的周次，请调整起止周'
        : '请选择上课周次')
      return
    }
    const course: Course = {
      day: clamp(Number(form.day) || 1, 1, 7),
      periods: range(lo, hi),
      name,
      location: form.location.trim(),
      teacher: form.teacher.trim(),
      weeks,
    }
    const isNew = editing === null
    const index = editing
    setData(prev => {
      if (!prev) return prev
      const courses = isNew ? [...prev.courses, course] : prev.courses.map((c, i) => (i === index ? course : c))
      return { ...prev, courses }
    })
    setDrawerOpen(false)
    setEditing(null)
    toast.show(isNew ? '已添加，记得保存' : '已更新，记得保存')
  }

  function removeCourse() {
    if (editing === null) return
    const index = editing
    setData(prev => (prev ? { ...prev, courses: prev.courses.filter((_, i) => i !== index) } : prev))
    setDrawerOpen(false)
    setEditing(null)
    toast.show('已删除，记得保存')
  }

  function setWeek1(value: string) {
    setData(prev => (prev ? { ...prev, week1Monday: value } : prev))
  }

  function setTotalWeeks(value: number) {
    const total = clamp(Number.isFinite(value) ? value : 20, 1, 30)
    setData(prev => (prev ? { ...prev, totalWeeks: total } : prev))
  }

  function setPeriodCount(value: number) {
    if (!data) return
    const count = clamp(Number.isFinite(value) ? value : 8, 1, 16)
    const kept = data.courses.filter(course => course.periods.some(p => p <= count)).length
    setData(prev => {
      if (!prev) return prev
      const periods = { ...prev.periods }
      for (let p = 1; p <= count; p++) {
        if (!periods[String(p)]) periods[String(p)] = { start: '', end: '' }
      }
      const courses = prev.courses
        .map(course => {
          const periodsOf = course.periods.filter(p => p <= count)
          return periodsOf.length ? { ...course, periods: periodsOf } : null
        })
        .filter((course): course is Course => course !== null)
      return { ...prev, periodCount: count, periods, courses }
    })
    if (kept < data.courses.length) toast.show('超出节数的课程已移除')
  }

  // 数字键盘：只收整数，边打边套用（超出范围先不写，收键盘时再夹一次）
  function applyPad(next: string) {
    // 第一次按键直接覆盖旧值：20 想改成 24，不要变成 2024
    let text = next
    if (padReplace.current) {
      padReplace.current = false
      if (next.length > padText.length) text = next.slice(padText.length)
    }
    setPadText(text)
    const n = Number.parseInt(text, 10)
    if (!Number.isFinite(n) || n <= 0) return
    if (pad === 'weeks') setTotalWeeks(clamp(n, 1, 30))
    else if (pad === 'periods') setPeriodCount(clamp(n, 1, 16))
  }

  function closePad() {
    const n = Number.parseInt(padText, 10)
    if (Number.isFinite(n) && n > 0) {
      if (pad === 'weeks') setTotalWeeks(clamp(n, 1, 30))
      else if (pad === 'periods') setPeriodCount(clamp(n, 1, 16))
    }
    setPad(null)
  }

  function setPeriodTime(period: number, key: 'start' | 'end', value: string) {
    setData(prev => {
      if (!prev) return prev
      const current = prev.periods[String(period)] || { start: '', end: '' }
      return {
        ...prev,
        periods: { ...prev.periods, [String(period)]: { ...current, [key]: value } },
      }
    })
  }

  async function saveAll() {
    if (!data || saving) return
    const payload: Timetable = {
      ...data,
      week1Monday: data.week1Monday || mondayOfWeek(),
      totalWeeks: clamp(data.totalWeeks, 1, 30),
      periodCount: clamp(data.periodCount, 1, 16),
      courses: data.courses.map(course => ({
        ...course,
        periods: [...course.periods].sort((a, b) => a - b),
        weeks: [...course.weeks].sort((a, b) => a - b),
      })),
    }
    setSaving(true)
    try {
      await saveTimetable(payload)
      setSnapshot(JSON.stringify(payload))
      toast.show('课表已保存')
      backTimer.current = window.setTimeout(onBack, 700)
    } catch (e) {
      toast.show(errText(e))
    } finally {
      setSaving(false)
    }
  }

  function handleBack() {
    if (dirty && !window.confirm('有未保存的修改，确定返回？')) return
    onBack()
  }

  return (
    <div className="page tt-page">
      <div className="page-hd">
        <div>
          <h1>编辑课表</h1>
          <p className="meta">
            {weekText}
            {dirty ? <span className="tt-dirty">未保存</span> : null}
          </p>
        </div>
        <button type="button" className="back" onClick={handleBack}>‹ 返回</button>
      </div>

      {err ? (
        <p className="hint">
          {err}{' '}
          <span className="link" onClick={() => { setErr(''); load() }}>重试</span>
        </p>
      ) : null}

      {data === null ? (
        <p className="hint">加载中…</p>
      ) : (
        <>
          <div className="tt-setup">
            <label className="f">
              <span>第 1 周周一</span>
              <DateField
                value={data.week1Monday}
                onChange={setWeek1}
                ariaLabel="第 1 周周一"
              />
            </label>
            <label className="f num">
              <span>总周数</span>
              <button
                type="button"
                className="pad-field"
                onClick={() => { padReplace.current = true; setPad('weeks'); setPadText(String(data.totalWeeks)) }}
              >
                {data.totalWeeks}
              </button>
            </label>
            <label className="f num">
              <span>总节数</span>
              <button
                type="button"
                className="pad-field"
                onClick={() => { padReplace.current = true; setPad('periods'); setPadText(String(data.periodCount)) }}
              >
                {data.periodCount}
              </button>
            </label>
            <p className="tt-setup-tip">第 1 周周一用来计算今天是第几周</p>
          </div>

          <div className="tt-import-bar">
            <button
              type="button"
              className="tt-import-btn"
              onClick={() => setQrHelpOpen(true)}
              disabled={scanning}
            >
              扫码导入课表
            </button>
            <input
              ref={qrRef}
              type="file"
              accept="image/*"
              className="tt-import-input"
              onChange={onQrFile}
            />
          </div>

          <Drawer
            open={qrHelpOpen}
            onClose={() => setQrHelpOpen(false)}
            title="从学习通导入课表"
          >
            <div className="tt-qr-help">
              <ol className="tt-qr-steps">
                <li>
                  <b>打开课表</b>
                  <span>学习通 App —— 首页点「学生课表」</span>
                </li>
                <li>
                  <b>生成二维码</b>
                  <span>课表页右上角「三条横线」——「二维码」</span>
                </li>
                <li>
                  <b>保存这张码</b>
                  <span>出现「你的名字 的课表」+ 二维码的页面，截图保存到相册</span>
                </li>
                <li>
                  <b>回来上传</b>
                  <span>点下面的按钮选刚才那张截图，读出来后先看预览再导入</span>
                </li>
              </ol>
              <p className="tt-qr-note">
                二维码里是公开分享链接，不含账号密码；不同版本学习通入口可能略有差别，
                找不到时先在应用商店把学习通更新到最新版。
              </p>
            </div>
            <div className="drawer-btns">
              <button type="button" onClick={() => setQrHelpOpen(false)}>先不用</button>
              <button type="button" className="primary" onClick={pickQr} disabled={scanning}>
                {scanning ? '正在读取学习通…' : '选择二维码截图'}
              </button>
            </div>
          </Drawer>

          {preview ? (
            <div className="tt-import-card">
              <div className="tt-import-hd">
                <b>读到 {preview.courses.length} 门课{preview.lessons ? `（${preview.lessons} 个课次）` : ''}</b>
                <button type="button" className="link" onClick={() => setPreview(null)}>取消</button>
              </div>
              <p className="tt-import-note">
                共 {preview.totalWeeks} 周{preview.week1Monday ? ` · 第 1 周从 ${preview.week1Monday} 开始` : ''}
              </p>
              <ul className="tt-import-list">
                {preview.courses.map((c, i) => (
                  <li key={`${c.day}-${c.name}-${i}`}>
                    <span className="tt-import-name">{c.name}</span>
                    <span className="tt-import-meta">
                      周{DAYS[c.day - 1]} · 第 {c.periods[0]}
                      {c.periods.length > 1 ? `-${c.periods[c.periods.length - 1]}` : ''} 节 · {weeksText(c.weeks)} 周
                    </span>
                    {c.location || c.teacher ? (
                      <span className="tt-import-sub">{[c.location, c.teacher].filter(Boolean).join(' · ')}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
              <p className="tt-import-tip">信息来自学习通，导入后还能逐门改；确认后记得点右下角保存。</p>
              <div className="tt-import-btns">
                <button type="button" className="btn primary" onClick={applyPreview}>加到课表</button>
                <button type="button" className="btn secondary" onClick={() => setPreview(null)}>先不要</button>
              </div>
            </div>
          ) : null}

          <div className="tt-grid-hd">
            <span>一周课表</span>
            <span className="tt-swipe">左右滑动查看完整一周 ↔</span>
          </div>
          <div className="tt-grid">
            {/* 提示放在表格上方：原来在表格下方，初始滚动位置正好落在固定导航底下 */}
          <p className="tt-scroll-hint">点格子加课 · 点课程修改</p>

          <div className="tt-scroll">
              <table className="tt">
              <thead>
                <tr>
                  <th className="pd">节次</th>
                  {DAYS.map((day, i) => (
                    <th key={day} className={i + 1 === TODAY ? 'today' : undefined}>周{day}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {range(1, data.periodCount).map(period => {
                  const time = data.periods[String(period)]?.start || ''
                  return (
                    <tr key={period}>
                      <td className="pd">
                        第 {period} 节
                        {time ? <time>{time}</time> : null}
                      </td>
                      {range(1, 7).map(day => {
                        const hit = grid.get(`${day}-${period}`)
                        if (hit && hit.first !== period) return null
                        if (hit) {
                          const course = data.courses[hit.index]
                          const sub = [course.location, course.teacher && course.teacher !== '—' ? course.teacher : '']
                            .filter(Boolean)
                            .join(' · ')
                          return (
                            <td className="course-cell" key={day} rowSpan={hit.span}>
                              <button
                                type="button"
                                className={`course${hit.span === 1 ? ' single' : ''}`}
                                style={{ height: hit.span * ROW_H - 6 }}
                                title={`${course.name}${course.location ? ' · ' + course.location : ''}`}
                                onClick={() => openEdit(hit.index)}
                              >
                                <b>{course.name}</b>
                                {sub ? <i>{sub}</i> : null}
                              </button>
                            </td>
                          )
                        }
                        return (
                          <td
                            className="tt-cell"
                            key={day}
                            title={`周${DAYS[day - 1]} 第 ${period} 节 · 点击添加课程`}
                            onClick={() => openNew(day, period)}
                          />
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
            <span className="tt-fade" aria-hidden="true" />
          </div>

          <details className="tt-periods">
            <summary>每节上下课时间（可选）</summary>
            <div className="tt-period-list">
              {range(1, data.periodCount).map(period => {
                const time = data.periods[String(period)] || { start: '', end: '' }
                return (
                  <div className="tt-period" key={period}>
                    <span>第 {period} 节</span>
                    <PaperTime
                      value={time.start}
                      onChange={v => setPeriodTime(period, 'start', v)}
                      title={`第 ${period} 节开始时间`}
                      className="tt-time"
                    />
                    <PaperTime
                      value={time.end}
                      onChange={v => setPeriodTime(period, 'end', v)}
                      title={`第 ${period} 节结束时间`}
                      className="tt-time"
                    />
                  </div>
                )
              })}
            </div>
          </details>

          <button type="button" className="btn primary tt-save" onClick={saveAll} disabled={saving}>
            {saving ? '保存中…' : '保存课表'}
          </button>

          <Drawer
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            title={editing === null ? '添加课程' : '编辑课程'}
          >
            <form onSubmit={saveCourse}>
              <div className="sec">
                <div className="f">
                  <span>课程名</span>
                  <input
                    ref={nameRef}
                    value={form.name}
                    placeholder="例如 电子商务零售基础"
                    onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))}
                  />
                </div>
                <div className="f">
                  <span>上课地点</span>
                  <input
                    value={form.location}
                    placeholder="例如 新实训楼602"
                    onChange={e => setForm(prev => ({ ...prev, location: e.target.value }))}
                  />
                </div>
                <div className="f">
                  <span>老师（可不填）</span>
                  <input
                    value={form.teacher}
                    placeholder="例如 赵贞义"
                    onChange={e => setForm(prev => ({ ...prev, teacher: e.target.value }))}
                  />
                </div>
              </div>

              <div className="sec">
                <div className="row">
                  <div className="f">
                    <span>星期</span>
                    <PaperSelect
                      value={String(form.day)}
                      title="星期"
                      options={DAYS.map((day, i) => ({ value: String(i + 1), label: `周${day}` }))}
                      onChange={v => setForm(prev => ({ ...prev, day: Number(v) }))}
                    />
                  </div>
                  <div className="f">
                    <span>开始节次</span>
                    <PaperSelect
                      value={String(form.p1)}
                      title="开始节次"
                      options={range(1, data.periodCount).map(p => ({ value: String(p), label: `第 ${p} 节` }))}
                      onChange={v => setForm(prev => ({ ...prev, p1: Number(v) }))}
                    />
                  </div>
                  <div className="f">
                    <span>结束节次</span>
                    <PaperSelect
                      value={String(form.p2)}
                      title="结束节次"
                      options={range(1, data.periodCount).map(p => ({ value: String(p), label: `第 ${p} 节` }))}
                      onChange={v => setForm(prev => ({ ...prev, p2: Number(v) }))}
                    />
                  </div>
                </div>
              </div>

              <div className="sec">
                <div className="f">
                  <span>上课频率</span>
                  <PaperSelect
                    value={form.weekMode}
                    title="上课频率"
                    options={[
                      { value: 'all', label: '每周都上' },
                      { value: 'odd', label: '只有单周' },
                      { value: 'even', label: '只有双周' },
                      { value: 'custom', label: '自定义周次（中间可断开）' },
                    ]}
                    onChange={v => setForm(prev => {
                      const next = v as WeekMode
                      if (next !== 'custom') return { ...prev, weekMode: next }
                      // 切到自定义时，把当前算出来的周次带过来当起点
                      const seeded = weeksFromForm(prev, data.totalWeeks)
                      return {
                        ...prev,
                        weekMode: 'custom',
                        customWeeks: seeded,
                        from: seeded[0] ?? prev.from,
                        to: seeded[seeded.length - 1] ?? prev.to,
                      }
                    })}
                  />
                </div>
                {form.weekMode !== 'custom' ? (
                  <div className="row tt-week-range">
                    <div className="f">
                      <span>从第几周</span>
                      <input
                        type="number"
                        min={1}
                        max={data.totalWeeks}
                        value={form.from}
                        onChange={e => setForm(prev => ({
                          ...prev,
                          from: clamp(Number(e.target.value) || 1, 1, data.totalWeeks),
                        }))}
                      />
                    </div>
                    <div className="f">
                      <span>到第几周</span>
                      <input
                        type="number"
                        min={1}
                        max={data.totalWeeks}
                        value={form.to}
                        onChange={e => setForm(prev => ({
                          ...prev,
                          to: clamp(Number(e.target.value) || data.totalWeeks, 1, data.totalWeeks),
                        }))}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="tt-week-pick">
                    <div className="tt-week-pick-hd">
                      <span>点周次选择，可以分成几段</span>
                      <span className="tt-week-acts">
                        <button
                          type="button"
                          onClick={() => setForm(prev => ({ ...prev, customWeeks: range(1, data.totalWeeks) }))}
                        >
                          全选
                        </button>
                        <button
                          type="button"
                          onClick={() => setForm(prev => ({ ...prev, customWeeks: [] }))}
                        >
                          清空
                        </button>
                      </span>
                    </div>
                    <div className="tt-week-chips">
                      {range(1, data.totalWeeks).map(w => {
                        const on = form.customWeeks.includes(w)
                        return (
                          <button
                            key={w}
                            type="button"
                            className={`tt-week-chip${on ? ' on' : ''}`}
                            aria-pressed={on}
                            onClick={() => setForm(prev => ({
                              ...prev,
                              customWeeks: on
                                ? prev.customWeeks.filter(x => x !== w)
                                : [...prev.customWeeks, w].sort((a, b) => a - b),
                            }))}
                          >
                            {w}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
                <p className={`tt-week-tip${formWeeks.length ? '' : ' warn'}`}>
                  {form.weekMode === 'custom'
                    ? (formWeeks.length
                        ? `第 ${weeksText(formWeeks)} 周 · 共 ${formWeeks.length} 周`
                        : '一周都没选，记得点上')
                    : `第 ${formLo}–${formHi} 周 · ${formWeekLabel} · 共 ${formWeeks.length} 周（学期共 ${data.totalWeeks} 周）`}
                </p>
              </div>

              <div className="drawer-btns">
                {editing !== null ? (
                  <HoldButton
                    className="hold-danger"
                    holdTime={1600}
                    releaseTime={180}
                    resetAfter={1200}
                    radius={12}
                    backgroundColor="#fbf8f1"
                    fillColor="#c2412d"
                    textColor="#c2412d"
                    fillTextColor="#fbf8f1"
                    pressScale={0.98}
                    wave
                    waveAmplitude={5}
                    glow={false}
                    doneLabel="已删除"
                    onHold={removeCourse}
                  >
                    按住删除
                  </HoldButton>
                ) : null}
                <button type="button" onClick={() => setDrawerOpen(false)}>取消</button>
                <button type="submit" className="primary">保存</button>
              </div>
            </form>
          </Drawer>
        </>
      )}

      <NumberPad
        open={pad !== null}
        title={pad === 'periods' ? '总节数' : '总周数'}
        value={padText}
        onChange={applyPad}
        onClose={closePad}
        decimals={0}
        suffix={pad === 'periods' ? '节' : '周'}
      />

      {toast.node}
    </div>
  )
}
