import { useCallback, useEffect, useRef, useState } from 'react'
import useToast from '../components/useToast'
import { errText, getCategories, saveCategories } from '../api'
import type { Category, CategoryBook } from '../types'
import './Categories.css'

type CatType = 'expense' | 'income'

const TABS: { key: CatType; label: string }[] = [
  { key: 'expense', label: '支出分类' },
  { key: 'income', label: '收入分类' },
]

type Validation =
  | { ok: true; list: Category[] }
  | { ok: false; message: string; index?: number }

function copyBook(book: CategoryBook): CategoryBook {
  const copy = (list: Category[] | undefined) =>
    (list || []).map(category => ({ name: category.name, subs: [...(category.subs || [])] }))
  return { version: 2, expense: copy(book.expense), income: copy(book.income) }
}

function validateList(list: Category[], label: string): Validation {
  const names = new Set<string>()
  const out: Category[] = []
  for (let i = 0; i < list.length; i++) {
    const name = list[i].name.trim()
    if (!name) return { ok: false, message: `${label}分类名不能为空`, index: i }
    if (names.has(name)) return { ok: false, message: `${label}分类名重复：${name}`, index: i }
    names.add(name)
    const subs: string[] = []
    for (const raw of list[i].subs) {
      const sub = raw.trim()
      if (!sub) continue
      if (subs.includes(sub)) return { ok: false, message: `「${name}」下有重复的二级分类：${sub}`, index: i }
      subs.push(sub)
    }
    out.push({ name, subs })
  }
  if (!out.length) return { ok: false, message: `${label}至少要保留一个分类` }
  return { ok: true, list: out }
}

export default function Categories({ onBack }: { onBack: () => void }) {
  const toast = useToast()
  const focusRef = useRef<string | null>(null)
  const [draft, setDraft] = useState<CategoryBook | null>(null)
  const [snapshot, setSnapshot] = useState('')
  const [err, setErr] = useState('')
  const [tab, setTab] = useState<CatType>('expense')
  const [expanded, setExpanded] = useState<Record<CatType, number | null>>({ expense: 0, income: null })
  const [saving, setSaving] = useState(false)

  const load = useCallback(() => {
    void getCategories().then(book => {
      const next = copyBook(book)
      setDraft(next)
      setSnapshot(JSON.stringify({ expense: next.expense, income: next.income }))
      setExpanded({ expense: next.expense.length ? 0 : null, income: next.income.length ? 0 : null })
      setErr('')
    }).catch(e => setErr(errText(e)))
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    const selector = focusRef.current
    if (!selector) return
    focusRef.current = null
    document.querySelector<HTMLInputElement>(selector)?.focus()
  }, [draft])

  const dirty = draft !== null && JSON.stringify({ expense: draft.expense, income: draft.income }) !== snapshot
  const list = draft ? draft[tab] : []

  function updateList(type: CatType, fn: (items: Category[]) => Category[]) {
    setDraft(prev => (prev ? { ...prev, [type]: fn(prev[type]) } : prev))
  }

  function toggle(index: number) {
    setExpanded(prev => ({ ...prev, [tab]: prev[tab] === index ? null : index }))
  }

  function addCategory() {
    if (!draft) return
    const base = '新分类'
    const names = new Set(draft[tab].map(category => category.name.trim()))
    let name = base
    let n = 2
    while (names.has(name)) name = `${base}${n++}`
    const index = draft[tab].length
    focusRef.current = `[data-cat-key="${tab}-${index}"]`
    updateList(tab, items => [...items, { name, subs: [] }])
    setExpanded(prev => ({ ...prev, [tab]: index }))
  }

  function rename(index: number, name: string) {
    updateList(tab, items => items.map((category, i) => (i === index ? { ...category, name } : category)))
  }

  function setSub(index: number, subIndex: number, value: string) {
    updateList(tab, items => items.map((category, i) => (
      i === index
        ? { ...category, subs: category.subs.map((sub, j) => (j === subIndex ? value : sub)) }
        : category
    )))
  }

  function addSub(index: number) {
    const category = draft?.[tab][index]
    if (!category) return
    const subIndex = category.subs.length
    focusRef.current = `[data-sub-key="${tab}-${index}-${subIndex}"]`
    updateList(tab, items => items.map((item, i) => (
      i === index ? { ...item, subs: [...item.subs, ''] } : item
    )))
  }

  function removeSub(index: number, subIndex: number) {
    updateList(tab, items => items.map((category, i) => (
      i === index ? { ...category, subs: category.subs.filter((_, j) => j !== subIndex) } : category
    )))
  }

  function removeCategory(index: number) {
    const name = draft?.[tab][index]?.name.trim() || '这个分类'
    if (!window.confirm(`删除「${name}」及其二级分类？`)) return
    updateList(tab, items => items.filter((_, i) => i !== index))
    setExpanded(prev => ({ ...prev, [tab]: null }))
  }

  function showValidation(type: CatType, result: Validation) {
    if (result.ok) return true
    setTab(type)
    if (result.index !== undefined) {
      const index = result.index
      setExpanded(prev => ({ ...prev, [type]: index }))
    }
    toast.show(result.message)
    return false
  }

  async function save() {
    if (!draft || saving) return
    const expense = validateList(draft.expense, '支出')
    if (!showValidation('expense', expense)) return
    const income = validateList(draft.income, '收入')
    if (!showValidation('income', income)) return
    if (!expense.ok || !income.ok) return
    setSaving(true)
    try {
      await saveCategories(expense.list, income.list)
      const next: CategoryBook = { version: 2, expense: expense.list, income: income.list }
      setDraft(next)
      setSnapshot(JSON.stringify({ expense: next.expense, income: next.income }))
      toast.show('分类已保存')
    } catch (e) {
      toast.show(errText(e))
    } finally {
      setSaving(false)
    }
  }

  function handleBack() {
    if (dirty && !window.confirm('分类改动还没保存，确定返回？')) return
    onBack()
  }

  return (
    <div className="page cat-page">
      <div className="page-hd">
        <div>
          <h1>分类管理</h1>
          <p className="meta">
            支出 {draft?.expense.length ?? 0} 个 · 收入 {draft?.income.length ?? 0} 个
            {dirty ? <span className="cat-dirty">未保存</span> : null}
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

      {draft === null ? (
        !err ? <p className="hint">加载中…</p> : null
      ) : (
        <>
          <div className="seg-tabs" role="tablist">
            {TABS.map(item => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={tab === item.key}
                className={`seg${tab === item.key ? ' on' : ''}`}
                onClick={() => setTab(item.key)}
              >
                {item.label}
                <em>{draft[item.key].length}</em>
              </button>
            ))}
          </div>

          <p className="cat-note">改动点保存后才生效；改名不会改写已有账单里的分类名。</p>

          <div className="cat-list">
            {list.length === 0 ? <p className="hint">还没有分类，点下面添加。</p> : null}
            {list.map((category, index) => {
              const open = expanded[tab] === index
              const subCount = category.subs.filter(sub => sub.trim()).length
              return (
                <div className={`cat-item${open ? ' open' : ''}`} key={`${tab}-${index}`}>
                  <button
                    type="button"
                    className="cat-head"
                    aria-expanded={open}
                    onClick={() => toggle(index)}
                  >
                    <span className="cat-name-wrap">
                      <span className="nm">{category.name.trim() || '未命名分类'}</span>
                      <span className="meta">{subCount ? `${subCount} 个二级` : '无二级分类'}</span>
                    </span>
                    <span className="chev">›</span>
                  </button>

                  {open ? (
                    <div className="cat-body">
                      <label className="cf">
                        <span>分类名</span>
                        <input
                          data-cat-key={`${tab}-${index}`}
                          value={category.name}
                          placeholder="分类名"
                          onChange={e => rename(index, e.target.value)}
                        />
                      </label>

                      <div className="cf">
                        <span>二级分类</span>
                        {category.subs.length === 0 ? <p className="sub-empty">还没有二级分类</p> : null}
                        {category.subs.map((sub, subIndex) => (
                          <div className="sub-row" key={subIndex}>
                            <input
                              data-sub-key={`${tab}-${index}-${subIndex}`}
                              value={sub}
                              placeholder="二级分类名称"
                              onChange={e => setSub(index, subIndex, e.target.value)}
                            />
                            <button
                              type="button"
                              className="sub-del"
                              aria-label="删除二级分类"
                              onClick={() => removeSub(index, subIndex)}
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                        <button type="button" className="cat-add" onClick={() => addSub(index)}>
                          ＋ 添加二级分类
                        </button>
                      </div>

                      <button type="button" className="cat-del" onClick={() => removeCategory(index)}>
                        删除这个分类
                      </button>
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>

          <button type="button" className="cat-add-main" onClick={addCategory}>
            ＋ 添加一级{tab === 'expense' ? '支出' : '收入'}分类
          </button>

          <button type="button" className="btn primary cat-save" onClick={save} disabled={saving}>
            {saving ? '保存中…' : '保存分类'}
          </button>

          <div className="cat-hint">
            · 展开一级分类可以改名字、增删二级分类<br />
            · 支出和收入各至少保留一个一级分类<br />
            · 修改后记得保存
          </div>
        </>
      )}

      {toast.node}
    </div>
  )
}