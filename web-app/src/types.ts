export type Account = { name: string; balance: number }

export type Todo = {
  id: number
  title: string
  due: string | null
  done?: number
  done_at?: string | null
  created_at?: string
  advance_minutes?: number
}

export type Expense = {
  id: number
  type: 'expense' | 'income' | string
  amount: number
  category: string | null
  subcategory?: string | null
  note?: string | null
  date: string
  account?: string | null
  book?: string | null
  payee?: string | null
  reimburse?: number
  reimburse_done?: number
  exclude_stats?: number
  exclude_budget?: number
  created_at?: string
}

export type Category = { name: string; subs: string[] }

export type CategoryBook = {
  version?: number
  expense: Category[]
  income: Category[]
}

export type ScheduleItem = {
  start: string
  end: string
  name: string
  location: string
  teacher?: string
}

export type PeriodTime = { start: string; end: string }

export type Course = {
  day: number
  periods: number[]
  name: string
  location: string
  teacher: string
  weeks: number[]
  /** "qr" = 从学习通同步来的，重新同步时会被覆盖；手动加的没有这个字段 */
  src?: string
}

export type Timetable = {
  week1Monday: string
  totalWeeks: number
  periodCount: number
  periods: Record<string, PeriodTime>
  courses: Course[]
  /** 学习通课表的编号，用来一键重新同步 */
  curriculumUuid?: string
  /** 上次同步时间（ISO 字符串） */
  syncedAt?: string
}

export type WeekDay = {
  day: number
  date: string
  courses: ScheduleItem[]
}

export type Settings = {
  email_to: string
  push_enabled: number
  brief_at: string
  preview_at: string
  class_advance: number
  city?: string
  monthly_budget?: number
}


export type Dashboard = {
  date: string
  week: number
  totalWeeks: number
  plan: string
  planExpires?: string | null
  next?: { id: number; title: string; due: string | null; countdown?: string } | null
  todos: Todo[]
  doneToday: number
  schedule: ScheduleItem[]
  todayCount: number
  scheduleTomorrow: ScheduleItem[]
  weekSchedule: WeekDay[]
  money: {
    assets: number
    monthSpent: number
    todaySpent: number
    available: number
    left: number
    spentRatio: number
    budget?: number
    budgetSpent?: number
    accounts: Account[]
  }
}
