const pad = (n: number) => String(n).padStart(2, '0')
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const addDays = (d: Date, n: number) => {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  out.setDate(out.getDate() + n)
  return out
}
const stamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`

const CN_HOURS: Record<string, number> = {
  零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5,
  六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12,
}

type DateSpec =
  | { kind: 'iso'; year: number; month: number; day: number }
  | { kind: 'md'; month: number; day: number }
  | { kind: 'weekday'; weekday: number; next: boolean }
  | { kind: 'relative'; offset: number }

type TimeSpec = { hour: number; minute: number; start: number; end: number }

type DateMatch = { spec: DateSpec; start: number; end: number }

const WD: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0 }
const RELATIVE: Record<string, number> = {
  今天: 0, 今日: 0, 今晚: 0,
  明天: 1, 明日: 1, 明早: 1,
  后天: 2, 大后天: 3,
}

function validDate(year: number, month: number, day: number) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const d = new Date(year, month - 1, day)
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day
}

function toHour(raw: string): number | null {
  if (/^\d{1,2}$/.test(raw)) return Number(raw)
  return CN_HOURS[raw] ?? null
}

function findDate(text: string, now: Date): DateMatch | null {
  const iso = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text)
  if (iso) {
    const year = Number(iso[1])
    const month = Number(iso[2])
    const day = Number(iso[3])
    if (validDate(year, month, day)) {
      return { spec: { kind: 'iso', year, month, day }, start: iso.index, end: iso.index + iso[0].length }
    }
  }

  const md = /(\d{1,2})月(\d{1,2})[日号]/.exec(text)
  if (md) {
    const month = Number(md[1])
    const day = Number(md[2])
    if (validDate(now.getFullYear(), month, day)) {
      return { spec: { kind: 'md', month, day }, start: md.index, end: md.index + md[0].length }
    }
  }

  const weekday = /(下)?(?:周|星期)([一二三四五六日天1-7])/.exec(text)
  if (weekday) {
    const raw = weekday[2]
    const dow = /^[1-7]$/.test(raw) ? Number(raw) % 7 : WD[raw]
    if (dow !== undefined) {
      return {
        spec: { kind: 'weekday', weekday: dow, next: !!weekday[1] },
        start: weekday.index,
        end: weekday.index + weekday[0].length,
      }
    }
  }

  const relative = /(大后天|后天|明天|明日|明早|今天|今日|今晚)/.exec(text)
  if (relative) {
    return {
      spec: { kind: 'relative', offset: RELATIVE[relative[1]] ?? 0 },
      start: relative.index,
      end: relative.index + relative[0].length,
    }
  }

  return null
}

function findTime(text: string): TimeSpec | null {
  const withPeriod = /(凌晨|早上|上午|中午|下午|傍晚|晚上)\s*(\d{1,2}|[一二三四五六七八九十]{1,3})\s*(?:[:：点时]\s*(\d{1,2}|半)?\s*分?)?/.exec(text)
  if (withPeriod) {
    let hour = toHour(withPeriod[2])
    if (hour !== null) {
      const period = withPeriod[1]
      const minute = withPeriod[3] === '半' ? 30 : withPeriod[3] ? Number(withPeriod[3]) : 0
      if (period === '凌晨') {
        if (hour === 12) hour = 0
      } else if (period === '晚上') {
        if (hour === 12) hour = 0
        else if (hour < 12) hour += 12
      } else if (period === '中午' || period === '下午' || period === '傍晚') {
        if (hour < 12) hour += 12
      }
      if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
        return { hour, minute, start: withPeriod.index, end: withPeriod.index + withPeriod[0].length }
      }
    }
  }

  const colon = /(\d{1,2})\s*[:：]\s*(\d{1,2})/.exec(text)
  if (colon) {
    const hour = Number(colon[1])
    const minute = Number(colon[2])
    if (hour <= 23 && minute <= 59) {
      return { hour, minute, start: colon.index, end: colon.index + colon[0].length }
    }
  }

  const dot = /(\d{1,2}|[一二三四五六七八九十]{1,3})\s*[点时]\s*(\d{1,2}|半)?\s*分?/.exec(text)
  if (dot) {
    const hour = toHour(dot[1])
    const minute = dot[2] === '半' ? 30 : dot[2] ? Number(dot[2]) : 0
    if (hour !== null && hour <= 23 && minute <= 59) {
      return { hour, minute, start: dot.index, end: dot.index + dot[0].length }
    }
  }

  return null
}

function resolveDate(spec: DateSpec, time: TimeSpec | null, now: Date): Date {
  const today = startOfDay(now)
  if (spec.kind === 'iso') return new Date(spec.year, spec.month - 1, spec.day)
  if (spec.kind === 'md') {
    let year = now.getFullYear()
    const candidate = new Date(year, spec.month - 1, spec.day)
    if (startOfDay(candidate).getTime() < today.getTime()) year += 1
    return new Date(year, spec.month - 1, spec.day)
  }
  if (spec.kind === 'relative') return addDays(today, spec.offset)

  if (spec.next) {
    const mondayThis = addDays(today, -((now.getDay() + 6) % 7))
    const index = spec.weekday === 0 ? 6 : spec.weekday - 1
    return addDays(mondayThis, 7 + index)
  }

  let delta = (spec.weekday - now.getDay() + 7) % 7
  if (delta === 0) {
    if (time) {
      const candidate = new Date(today)
      candidate.setHours(time.hour, time.minute, 0, 0)
      if (candidate.getTime() <= now.getTime()) delta = 7
    } else {
      delta = 7
    }
  }
  return addDays(today, delta)
}

function stripSpans(text: string, spans: Array<[number, number]>) {
  const sorted = spans.filter(([start, end]) => end > start).sort((a, b) => a[0] - b[0])
  let out = ''
  let cursor = 0
  for (const [start, end] of sorted) {
    if (start > cursor) out += `${text.slice(cursor, start)} `
    cursor = Math.max(cursor, end)
  }
  out += text.slice(cursor)
  return out
    .replace(/\s+/g, ' ')
    .replace(/^[,，。.、;；:：\-—~～\s]+/, '')
    .replace(/[,，。.、;；:：\-—~～\s]+$/, '')
    .trim()
}

/**
 * 极简待办解析：
 *   明天 9 点开会        -> 开会 / 次日 09:00
 *   周五交作业           -> 交作业 / 下个周五 09:00
 *   12月20日 18:00 考试  -> 考试 / 12-20 18:00
 *   买牛奶               -> 买牛奶 / 无截止时间
 */
export function parseTodoInput(raw: string): { title: string; due: string | null } {
  const input = raw.trim()
  if (!input) return { title: '', due: null }

  const now = new Date()
  const dateMatch = findDate(input, now)
  const timeMatch = findTime(input)
  const spans: Array<[number, number]> = []
  if (dateMatch) spans.push([dateMatch.start, dateMatch.end])
  if (timeMatch) spans.push([timeMatch.start, timeMatch.end])

  const stripped = stripSpans(input, spans)
  const title = stripped || input

  let due: string | null = null
  if (dateMatch) {
    const d = resolveDate(dateMatch.spec, timeMatch, now)
    if (timeMatch) d.setHours(timeMatch.hour, timeMatch.minute, 0, 0)
    else d.setHours(9, 0, 0, 0)
    due = stamp(d)
  } else if (timeMatch) {
    const d = startOfDay(now)
    d.setHours(timeMatch.hour, timeMatch.minute, 0, 0)
    if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1)
    due = stamp(d)
  }

  return { title, due }
}