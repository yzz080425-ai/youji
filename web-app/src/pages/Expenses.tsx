import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import Drawer from '../components/Drawer'
import AnimatedList from '../components/AnimatedList'
import HoldButton from '../components/HoldButton'
import useToast from '../components/useToast'
import {
  createExpense,
  deleteExpense,
  errText,
  fmtMoney,
  getCategories,
  getDashboard,
  getExpenses,
  reimburseExpense,
  searchExpenses,
  updateExpense,
} from '../api'
import type { Account, Category, CategoryBook, Expense } from '../types'
import DateField from '../components/DateField'
import FinanceDash from '../components/FinanceDash'
import NumberPad from '../components/NumberPad'
import PaperSelect from '../components/PaperSelect'
import { notifyDataChanged, onDataChanged } from '../lib/dataEvents'
import './Expenses.css'

const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const BOOKS = ['日常', '学习', '餐饮', '出行', '人情']
const pad2 = (n: number) => String(n).padStart(2, '0')
const ymOf = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`
const nowLocal = () => {
  const d = new Date()
  return `${ymOf(d)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function monthOptions() {
  const now = new Date()
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    return { value: ymOf(d), label: `${d.getFullYear()}年${d.getMonth() + 1}月` }
  })
}

const MONTHS = monthOptions()

type Form = {
  type: EntryType
  amount: string
  when: string
  category: string
  sub: string
  note: string
  account: string
  book: string
  payee: string
  reimburse: boolean
  excludeStats: boolean
  excludeBudget: boolean
}

type EntryType = 'expense' | 'income'

const LAST_ACCOUNT_KEY = 'lc_last_account'

function readLastAccount(): string {
  try {
    return localStorage.getItem(LAST_ACCOUNT_KEY) || ''
  } catch {
    return ''
  }
}

function emptyForm(category = '其他', account = '', type: EntryType = 'expense'): Form {
  return {
    type,
    amount: '',
    when: nowLocal(),
    category,
    sub: '',
    note: '',
    account,
    book: '日常',
    payee: '',
    reimburse: false,
    excludeStats: false,
    excludeBudget: false,
  }
}

function formOf(row: Expense, cats: CategoryBook | null): Form {
  const list = (row.type === 'income' ? cats?.income : cats?.expense) || []
  const category = row.category || list[0]?.name || '其他'
  const raw = String(row.date || '')
  let when = nowLocal()
  if (raw.length >= 16) when = `${raw.slice(0, 10)}T${raw.slice(11, 16)}`
  else if (raw.length === 10) when = `${raw}T${String(row.created_at || '').slice(11, 16) || '09:00'}`
  return {
    type: row.type === 'income' ? 'income' : 'expense',
    amount: Number(row.amount) > 0 ? Number(row.amount).toFixed(2) : '',
    when,
    category,
    sub: row.subcategory || '',
    note: row.note || '',
    account: row.account || '',
    book: row.book || '日常',
    payee: row.payee || '',
    reimburse: !!Number(row.reimburse),
    excludeStats: !!Number(row.exclude_stats),
    excludeBudget: !!Number(row.exclude_budget),
  }
}

function dayLabel(date: string) {
  const d = new Date(`${date}T00:00:00`)
  if (Number.isNaN(d.getTime())) return date
  return `${d.getMonth() + 1}月${d.getDate()}日 ${WD[d.getDay()]}`
}

function timeOf(row: Expense) {
  const date = String(row.date || '')
  if (date.length >= 16) return date.slice(11, 16)
  const created = String(row.created_at || '').replace('T', ' ')
  return created.length >= 16 ? created.slice(11, 16) : ''
}

export default function Expenses({ onBack, onOpenCategories }: { onBack: () => void; onOpenCategories: () => void }) {
  const toast = useToast()
  const amountBtnRef = useRef<HTMLButtonElement>(null)
  const [cats, setCats] = useState<CategoryBook | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [month, setMonth] = useState(MONTHS[0]?.value ?? '')
  const [rows, setRows] = useState<Expense[] | null>(null)
  const [err, setErr] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  // 默认收起：账单列表才是这个页面的主体，仪表盘不该把它挤到第二屏。
  // 用户主动展开过才记住。
  const [dashOpen, setDashOpen] = useState(() => {
    try {
      return localStorage.getItem('lc_dash_open') === '1'
    } catch {
      return false
    }
  })
  const [form, setForm] = useState<Form>(() => emptyForm())
  const [saving, setSaving] = useState(false)
  const [query, setQuery] = useState('')
  const [filterAccount, setFilterAccount] = useState('')
  const [filterType, setFilterType] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [reimburseTo, setReimburseTo] = useState('')
  const [padOpen, setPadOpen] = useState(false)

  const load = useCallback((m: string, extra?: { q?: string; account?: string; type?: string }) => {
    const q = (extra?.q ?? '').trim()
    const account = extra?.account ?? ''
    const type = extra?.type ?? ''
    // 有搜索或筛选就走带条件的接口，否则保持原来的按月查询
    const req = q || account || type
      ? searchExpenses({ month: m || undefined, q: q || undefined, account: account || undefined, type: type || undefined, limit: 500 })
      : getExpenses(m || undefined)
    return req.then(
      list => {
        setRows(list)
        setErr('')
      },
      e => {
        setErr(errText(e))
        setRows([])
      },
    )
  }, [])

  // 分类和账户余额：账户会随记账变化，所以抽出来便于重复调用。
  const loadMeta = useCallback(() => {
    return Promise.all([getCategories(), getDashboard()]).then(
      ([book, dash]) => {
        setCats(book)
        setAccounts(dash.money?.accounts ?? [])
      },
      e => setErr(errText(e)),
    )
  }, [])

  useEffect(() => {
    void loadMeta()
  }, [loadMeta])

  useEffect(() => {
    void load(month)
  }, [month, load])

  // 搜索/筛选变化时重新取数（输入做点防抖，免得每敲一个字就请求）
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load(month, { q: query, account: filterAccount, type: filterType })
    }, query ? 260 : 0)
    return () => window.clearTimeout(timer)
  }, [query, filterAccount, filterType, month, load])

  useEffect(() => {
    return onDataChanged(() => {
      void load(month, { q: query, account: filterAccount, type: filterType })
      void loadMeta()
    })
  }, [month, load, loadMeta, query, filterAccount, filterType])

  useEffect(() => {
    if (!drawerOpen) setPadOpen(false)
  }, [drawerOpen])

  const totals = useMemo(() => {
    let out = 0
    let inc = 0
    for (const row of rows ?? []) {
      const amount = Number(row.amount) || 0
      if (row.type === 'transfer') continue
      // 「不记收支统计」的账不进汇总，和首页、仪表盘口径保持一致
      if (Number(row.exclude_stats)) continue
      if (row.type === 'income') inc += amount
      else out += amount
    }
    return { out, inc }
  }, [rows])

  const groups = useMemo(() => {
    const out: { date: string; rows: Expense[] }[] = []
    const index = new Map<string, number>()
    for (const row of rows ?? []) {
      const date = String(row.date || '未知').slice(0, 10)
      let at = index.get(date)
      if (at === undefined) {
        at = out.length
        index.set(date, at)
        out.push({ date, rows: [] })
      }
      out[at].rows.push(row)
    }
    return out
  }, [rows])

  const catList: Category[] = useMemo(() => {
    const base = (form.type === 'income' ? cats?.income : cats?.expense) || []
    const current = form.category
    if (current && !base.some(c => c.name === current)) return [{ name: current, subs: [] }, ...base]
    return base
  }, [cats, form.type, form.category])

  const subList = useMemo(() => {
    const base = catList.find(c => c.name === form.category)?.subs ?? []
    if (form.sub && !base.includes(form.sub)) return [form.sub, ...base]
    return base
  }, [catList, form.category, form.sub])

  const accountNames = useMemo(() => {
    const names = accounts.map(a => a.name)
    if (form.account && !names.includes(form.account)) names.push(form.account)
    return names
  }, [accounts, form.account])

  const books = form.book && !BOOKS.includes(form.book) ? [...BOOKS, form.book] : BOOKS

  function set<K extends keyof Form>(key: K, value: Form[K]) {
    setForm(prev => ({ ...prev, [key]: value }))
  }

  function openNew(type: EntryType = 'expense') {
    setEditing(null)
    // 默认沿用上次用的付款账户，免得忘了选账户导致余额不动。
    const remembered = readLastAccount()
    const fallback = accounts.some(a => a.name === remembered) ? remembered : ''
    const firstCat = (type === 'income' ? cats?.income : cats?.expense)?.[0]?.name
    setForm(emptyForm(firstCat, fallback, type))
    setDrawerOpen(true)
  }

  // 切换支出/收入：分类换成对应的那一套
  function switchType(next: EntryType) {
    setForm(prev => {
      if (prev.type === next) return prev
      const list = (next === 'income' ? cats?.income : cats?.expense) || []
      return { ...prev, type: next, category: list[0]?.name || '其他', sub: '', reimburse: false }
    })
  }

  function openEdit(row: Expense) {
    setEditing(row)
    setForm(formOf(row, cats))
    setReimburseTo(row.account && accounts.some(a => a.name === row.account) ? row.account : (accounts[0]?.name ?? ''))
    setDrawerOpen(true)
  }

  async function registerReimburse() {
    if (!editing || saving) return
    if (!reimburseTo) {
      toast.show('先选一个到账账户')
      return
    }
    setSaving(true)
    try {
      await reimburseExpense(editing.id, { account: reimburseTo })
      toast.show(`报销 ¥${fmtMoney(Math.abs(Number(editing.amount) || 0))} 已回到${reimburseTo}`)
      setDrawerOpen(false)
      notifyDataChanged()
      await load(month, { q: query, account: filterAccount, type: filterType })
      await loadMeta()
    } catch (e2) {
      toast.show(errText(e2))
    } finally {
      setSaving(false)
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const amount = Number.parseFloat(form.amount)
    if (!(amount > 0)) {
      toast.show('金额要大于 0')
      return
    }
    const when = form.when || nowLocal()
    const payload = {
      type: form.type,
      amount,
      date: when.replace('T', ' ').slice(0, 16),
      category: form.category || '其他',
      subcategory: form.sub,
      note: form.note.trim(),
      account: form.account || null,
      book: form.book || '日常',
      payee: form.payee.trim(),
      reimburse: form.type === 'income' ? 0 : (form.reimburse ? 1 : 0),
      exclude_stats: form.excludeStats ? 1 : 0,
      exclude_budget: form.excludeBudget ? 1 : 0,
    }
    setSaving(true)
    try {
      if (editing) await updateExpense(editing.id, payload)
      else await createExpense(payload)
      if (payload.account) {
        try {
          localStorage.setItem(LAST_ACCOUNT_KEY, payload.account)
        } catch {
          /* ignore */
        }
      }
      toast.show(editing ? '已保存' : '已记一笔')
      setDrawerOpen(false)
      // 让账户页、总览、仪表盘一起刷新，余额不会停在旧值。
      notifyDataChanged()
      await load(month)
    } catch (e2) {
      toast.show(errText(e2))
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!editing) return
    try {
      await deleteExpense(editing.id)
      toast.show('已删除')
      setDrawerOpen(false)
      notifyDataChanged()
      await load(month)
    } catch (e) {
      toast.show(errText(e))
    }
  }

  const summary = rows === null
    ? '加载中…'
    : `支出 ¥${fmtMoney(totals.out)}　收入 ¥${fmtMoney(totals.inc)}　共 ${rows.length} 笔`

  return (
    <div className="page exp-page">
      <div className="page-hd">
        <div>
          <h1>账单明细</h1>
          <p className="meta">{summary}</p>
        </div>
        <button type="button" className="back" onClick={onBack}>‹ 返回</button>
      </div>

      <div className="exp-tools">
        <PaperSelect
          className="exp-month"
          value={month}
          title="选择月份"
          options={[{ value: '', label: '全部' }, ...MONTHS.map(m => ({ value: m.value, label: m.label }))]}
          onChange={v => {
            setMonth(v)
            setErr('')
          }}
        />
        <div className="exp-actions">
          <button type="button" className="btn" onClick={onOpenCategories}>分类管理</button>
          <button type="button" className="btn primary" onClick={() => openNew()}>＋ 记一笔</button>
        </div>
      </div>

      <div className="exp-search">
        <input
          type="search"
          value={query}
          placeholder="搜备注 / 分类 / 账户 / 商家"
          aria-label="搜索账单"
          onChange={e => setQuery(e.target.value)}
        />
        {query ? (
          <button type="button" className="exp-search-clear" aria-label="清空搜索" onClick={() => setQuery('')}>×</button>
        ) : null}
        <button
          type="button"
          className={`exp-search-filter${filtersOpen ? ' on' : ''}${filterAccount || filterType ? ' active' : ''}`}
          onClick={() => setFiltersOpen(v => !v)}
        >
          筛选{(filterAccount || filterType) ? ' ·' : ''}
        </button>
      </div>

      {filtersOpen ? (
        <div className="exp-filters">
          <PaperSelect
            className="exp-filter"
            value={filterAccount}
            title="按账户筛选"
            options={[{ value: '', label: '全部账户' }, ...accounts.map(a => ({ value: a.name, label: a.name }))]}
            onChange={setFilterAccount}
          />
          <PaperSelect
            className="exp-filter"
            value={filterType}
            title="按类型筛选"
            options={[
              { value: '', label: '全部类型' },
              { value: 'expense', label: '支出' },
              { value: 'income', label: '收入' },
              { value: 'transfer', label: '转账' },
            ]}
            onChange={setFilterType}
          />
          {filterAccount || filterType || query ? (
            <button
              type="button"
              className="exp-filters-reset"
              onClick={() => { setFilterAccount(''); setFilterType(''); setQuery('') }}
            >
              清空
            </button>
          ) : null}
        </div>
      ) : null}

      {rows !== null ? (
        <details
          className="fd-wrap"
          open={dashOpen}
          onToggle={e => {
            const next = (e.currentTarget as HTMLDetailsElement).open
            setDashOpen(next)
            try {
              localStorage.setItem('lc_dash_open', next ? '1' : '0')
            } catch {
              /* 隐私模式下忽略 */
            }
          }}
        >
          <summary>
            财务仪表盘
            <em className="fd-sum">· 
              本月支出 ¥{fmtMoney(rows.reduce((sum, r) => sum + (r.type === 'expense' && !r.exclude_stats ? r.amount : 0), 0))}
            </em>
          </summary>
          <FinanceDash list={rows} month={month} />
        </details>
      ) : null}

      {err ? (
        <p className="hint">
          {err}{' '}
          <span className="link" onClick={() => { setErr(''); void load(month) }}>重试</span>
        </p>
      ) : null}

      {rows === null ? (
        <p className="hint">加载中…</p>
      ) : rows.length === 0 ? (
        !err ? (
          <div className="exp-empty">
            <div className="e1">{month ? '这个月还没有账单' : '还没有任何账单'}</div>
            <div className="e2">记一笔，让钱的去向有个着落。</div>
          </div>
        ) : null
      ) : (
        <AnimatedList className="exp-list" itemSelector=".exp-row">
          {groups.map(group => {
            let dayOut = 0
            let dayInc = 0
            for (const row of group.rows) {
              const amount = Number(row.amount) || 0
              if (row.type === 'transfer') continue
              if (Number(row.exclude_stats)) continue
              if (row.type === 'income') dayInc += amount
              else dayOut += amount
            }
            return (
              <div className="exp-group" key={group.date}>
                <div className="exp-day">
                  <span>{dayLabel(group.date)}</span>
                  <span className="sum">
                    {dayOut > 0 ? `-¥${fmtMoney(dayOut)}` : ''}
                    {dayOut > 0 && dayInc > 0 ? '　' : ''}
                    {dayInc > 0 ? `+${fmtMoney(dayInc)}` : ''}
                  </span>
                </div>
                {group.rows.map(row => {
                  const income = row.type === 'income'
                  const transfer = row.type === 'transfer'
                  const meta = transfer
                    ? [`${row.account || ''} → ${row.subcategory || ''}`, row.note || ''].filter(Boolean).join(' · ')
                    : [row.payee || row.note || '', row.account || ''].filter(Boolean).join(' · ')
                  const time = timeOf(row)
                  return (
                    <div
                      className="exp-row"
                      key={row.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => openEdit(row)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          openEdit(row)
                        }
                      }}
                    >
                      <div className="l">
                        <div className="c">
                          {transfer ? '转账' : (row.category || '其他')}
                          {!transfer && row.subcategory ? <em>{row.subcategory}</em> : null}
                          {row.reimburse ? (
                            <b className={`exp-tag${row.reimburse_done ? ' ok' : ''}`}>
                              {row.reimburse_done ? '已报销' : '待报销'}
                            </b>
                          ) : null}
                        </div>
                        <div className="n">
                          {meta}
                          {time ? <span className="tm">{time}</span> : null}
                        </div>
                      </div>
                      <div className="r">
                        <div className={`a${income ? ' income' : ''}${transfer ? ' transfer' : ''}`}>
                          {transfer ? '⇄ ' : income ? '+' : '-'}¥{fmtMoney(Math.abs(Number(row.amount) || 0))}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </AnimatedList>
      )}

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing?.type === 'transfer'
          ? '转账记录'
          : editing
            ? '修改账单'
            : (form.type === 'income' ? '记一笔收入' : '记一笔')}
      >
        {editing?.type === 'transfer' ? (
          <div className="exp-transfer-view">
            <div className="exp-transfer-flow">
              <span>{editing.account || '—'}</span>
              <em>→</em>
              <span>{editing.subcategory || '—'}</span>
            </div>
            <div className="exp-transfer-amount">¥{fmtMoney(Number(editing.amount) || 0)}</div>
            <p className="exp-transfer-meta">{String(editing.date || '').replace('T', ' ').slice(0, 16)}</p>
            {editing.note ? <p className="exp-transfer-note">{editing.note}</p> : null}
            <p className="exp-reimburse-hint">转账记录不能直接改；删除后两边余额会自动还原。</p>
            <div className="drawer-btns">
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
                disabled={saving}
                onHold={() => { void remove() }}
              >
                按住删除这笔转账
              </HoldButton>
              <button type="button" onClick={() => setDrawerOpen(false)}>关闭</button>
            </div>
          </div>
        ) : null}
        <form onSubmit={save} hidden={editing?.type === 'transfer'}>
          {editing ? null : (
            <div className="exp-kind" role="group" aria-label="记账类型">
              <button
                type="button"
                className={`exp-kind-btn${form.type === 'expense' ? ' on' : ''}`}
                aria-pressed={form.type === 'expense'}
                onClick={() => switchType('expense')}
              >
                支出
              </button>
              <button
                type="button"
                className={`exp-kind-btn is-income${form.type === 'income' ? ' on' : ''}`}
                aria-pressed={form.type === 'income'}
                onClick={() => switchType('income')}
              >
                收入
              </button>
            </div>
          )}
          <div className="sec">
            <div className="f">
              <span>{form.type === 'income' ? '收入金额' : '实付金额'}</span>
              <button
                type="button"
                ref={amountBtnRef}
                className={`pad-field${form.amount ? '' : ' empty'}`}
                onClick={() => setPadOpen(true)}
              >
                {form.amount ? `¥ ${form.amount}` : '点这里输入金额'}
              </button>
            </div>
            <div className="f">
              <span>分类</span>
              <div className="chip-grid">
                {catList.map(c => (
                  <button
                    key={c.name}
                    type="button"
                    className={`chip${form.category === c.name ? ' on' : ''}`}
                    aria-pressed={form.category === c.name}
                    onClick={() => setForm(prev => ({ ...prev, category: c.name, sub: '' }))}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
            {subList.length ? (
              <div className="f">
                <span>二级分类</span>
                <div className="chip-grid">
                  <button
                    type="button"
                    className={`chip${form.sub ? '' : ' on'}`}
                    aria-pressed={!form.sub}
                    onClick={() => set('sub', '')}
                  >
                    （无）
                  </button>
                  {subList.map(s => (
                    <button
                      key={s}
                      type="button"
                      className={`chip${form.sub === s ? ' on' : ''}`}
                      aria-pressed={form.sub === s}
                      onClick={() => set('sub', s)}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="f">
              <span>备注</span>
              <input
                placeholder={form.type === 'income' ? '例如 本月生活费 / 家教课时费' : '例如 午饭 / 打车'}
                value={form.note}
                onChange={e => set('note', e.target.value)}
              />
            </div>
          </div>

          <div className="sec">
            <div className="row date-account">
              <div className="f">
                <span>账单时间</span>
                <DateField
                  value={form.when}
                  onChange={v => set('when', v)}
                  withTime
                  ariaLabel="账单时间"
                  placeholder="选择账单时间"
                />
              </div>
            </div>
            <div className="f">
              <span>{form.type === 'income' ? '到账账户' : '付款账户'}</span>
              <div className="chip-grid">
                <button
                  type="button"
                  className={`chip${form.account ? '' : ' on'}`}
                  aria-pressed={!form.account}
                  onClick={() => set('account', '')}
                >
                  {form.type === 'income' ? '不进账户' : '不扣账户'}
                </button>
                {accountNames.map(name => (
                  <button
                    key={name}
                    type="button"
                    className={`chip${form.account === name ? ' on' : ''}`}
                    aria-pressed={form.account === name}
                    onClick={() => set('account', name)}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
            <div className="f">
              <span>所属账本</span>
              <PaperSelect
                value={form.book}
                title="所属账本"
                options={books.map(book => ({ value: book, label: book }))}
                onChange={v => set('book', v)}
              />
            </div>
          </div>

          <div className="sec">
            <div className="f">
              <span>交易方</span>
              <input
                placeholder={form.type === 'income' ? '例如 学校 / 家里 / 兼职单位' : '例如 一鸣真鲜奶吧 / 滴滴出行'}
                value={form.payee}
                onChange={e => set('payee', e.target.value)}
              />
            </div>
          </div>

          <div className="sec">
            <div className="sw-row">
              <span className="nm">{form.type === 'income' ? '计入收支统计' : '是否报销'}</span>
              <label className="sw">
                <input
                  type="checkbox"
                  checked={form.type === 'income' ? !form.excludeStats : form.reimburse}
                  onChange={e => {
                    if (form.type === 'income') set('excludeStats', !e.target.checked)
                    else set('reimburse', e.target.checked)
                  }}
                />
                <i />
              </label>
            </div>
            {form.type === 'income' ? (
              <p className="exp-switch-hint">关掉后这笔收入只进账户，不计入本月收入统计。</p>
            ) : null}
            {form.type === 'expense' && editing && editing.reimburse_done ? (
              <p className="exp-reimburse-done">这笔已经报销到账了。</p>
            ) : null}
            {form.type === 'expense' && editing && editing.reimburse && !editing.reimburse_done ? (
              <div className="exp-reimburse">
                <div className="exp-reimburse-hd">报销到账</div>
                <div className="exp-reimburse-row">
                  <PaperSelect
                    value={reimburseTo}
                    title="报销到账账户"
                    options={accounts.map(a => ({ value: a.name, label: a.name }))}
                    onChange={setReimburseTo}
                  />
                  <button type="button" className="btn primary" onClick={registerReimburse}>
                    已报销 ¥{fmtMoney(Math.abs(Number(editing.amount) || 0))}
                  </button>
                </div>
                <p className="exp-reimburse-hint">点了就把这笔钱加回上面选的账户，账单里会多一条「报销」记录。</p>
              </div>
            ) : null}
            {form.type === 'expense' ? (
              <>
                <div className="sw-row">
                  <span className="nm">不记收支统计</span>
                  <label className="sw">
                    <input type="checkbox" checked={form.excludeStats} onChange={e => set('excludeStats', e.target.checked)} />
                    <i />
                  </label>
                </div>
                <p className="exp-switch-hint">开户、还款、代付这类「不是真花钱」的账，打开后不进「本月已花」和图表。</p>
                <div className="sw-row">
                  <span className="nm">不计入预算</span>
                  <label className="sw">
                    <input type="checkbox" checked={form.excludeBudget} onChange={e => set('excludeBudget', e.target.checked)} />
                    <i />
                  </label>
                </div>
                <p className="exp-switch-hint">仍然算「已花」（统计里有），但从「本月还能花多少」里拿掉。</p>
              </>
            ) : null}
          </div>

          <div className="drawer-btns">
            {editing ? (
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
                disabled={saving}
                onHold={() => { void remove() }}
              >
                按住删除
              </HoldButton>
            ) : null}
            <button type="button" onClick={() => setDrawerOpen(false)}>取消</button>
            <button type="submit" className="primary" disabled={saving}>{saving ? '保存中…' : '保存'}</button>
          </div>
        </form>
      </Drawer>

      <NumberPad
        open={padOpen && drawerOpen && editing?.type !== 'transfer'}
        title="实付金额"
        value={form.amount}
        onChange={v => set('amount', v)}
        onClose={() => setPadOpen(false)}
      />

      {toast.node}
    </div>
  )
}
