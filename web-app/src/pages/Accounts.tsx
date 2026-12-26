import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { createAccount, deleteAccount, errText, fmtMoney, getAccounts, repayAccount, transferMoney, updateAccount } from '../api'
import type { Account, AccountKind } from '../api'
import Drawer from '../components/Drawer'
import SwipeRow from '../components/SwipeRow'
import useToast from '../components/useToast'
import NumberPad from '../components/NumberPad'
import PaperSelect from '../components/PaperSelect'
import { onDataChanged } from '../lib/dataEvents'
import './Accounts.css'

const KIND_ORDER: AccountKind[] = ['fund', 'credit', 'prepaid']

const KIND_META: Record<AccountKind, { label: string; sub: string; presets: string[] }> = {
  fund: { label: '资金账户', sub: '储蓄卡、微信、支付宝、现金', presets: ['储蓄卡', '微信', '支付宝', '现金', '自定义'] },
  credit: { label: '信用账户', sub: '信用卡、花呗、京东白条、借呗', presets: ['信用卡', '花呗', '京东白条', '借呗', '自定义'] },
  prepaid: { label: '充值账户', sub: '公交卡、饭卡、水卡', presets: ['公交卡', '饭卡', '水卡', '自定义'] },
}

const kindOf = (a: Account): AccountKind => (a.kind || 'fund')
const isCredit = (a: Account) => kindOf(a) === 'credit'

const PencilIcon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M4 20h4L19 9a2.83 2.83 0 0 0-4-4L4 16v4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="m13.5 6.5 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

/** 账户余额的更新时间：后端给的是 2026-12-24，展示成 12-24 更符合中文日期习惯 */
const formatAsOf = (raw: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw)
  return m ? `${Number(m[2])}-${Number(m[3])}` : raw
}

export default function Accounts({ onBack }: { onBack: () => void }) {
  const toast = useToast()
  const [accounts, setAccounts] = useState<Account[] | null>(null)
  const [err, setErr] = useState('')

  const [addOpen, setAddOpen] = useState(false)
  const [addKind, setAddKind] = useState<AccountKind>('fund')
  const [addPreset, setAddPreset] = useState('')
  const [addName, setAddName] = useState('')
  const [addAmount, setAddAmount] = useState('')
  const [addLimit, setAddLimit] = useState('')
  const [saving, setSaving] = useState(false)

  const [editing, setEditing] = useState<Account | null>(null)
  const [editAmount, setEditAmount] = useState('')
  const [editLimit, setEditLimit] = useState('')

  const [repay, setRepay] = useState<Account | null>(null)
  const [repayFrom, setRepayFrom] = useState<number | null>(null)
  const [repayAmount, setRepayAmount] = useState('')

  const [transOpen, setTransOpen] = useState(false)
  const [transFrom, setTransFrom] = useState('')
  const [transTo, setTransTo] = useState('')
  const [transAmount, setTransAmount] = useState('')
  const [transNote, setTransNote] = useState('')
  // 金额一律用应用内数字键盘：'add' 添加账户、'edit' 修改余额、'transfer' 转账
  const [pad, setPad] = useState<null | 'add' | 'edit' | 'transfer'>(null)

  const padValue = pad === 'add' ? addAmount : pad === 'edit' ? editAmount : pad === 'transfer' ? transAmount : ''
  const setPadValue = (next: string) => {
    if (pad === 'add') setAddAmount(next)
    else if (pad === 'edit') setEditAmount(next)
    else if (pad === 'transfer') setTransAmount(next)
  }

  function load() {
    return getAccounts().then(
      res => {
        setAccounts(res.accounts)
        setErr('')
      },
      e => {
        setErr(errText(e))
        setAccounts([])
      },
    )
  }

  useEffect(() => {
    void load()
  }, [])

  // 别处记了账 / 转了账，这一页的余额也要跟着变。
  useEffect(() => {
    return onDataChanged(() => {
      void load()
    })
  }, [])

  const list = accounts ?? []
  const total = list.reduce((sum, a) => sum + a.balance, 0)
  const fundAccounts = list.filter(a => !isCredit(a))

  function openAdd() {
    setAddKind('fund')
    setAddPreset('')
    setAddName('')
    setAddAmount('')
    setAddLimit('')
    setAddOpen(true)
  }

  function openTransfer() {
    const names = list.map(a => a.name)
    setTransFrom(names[0] || '')
    setTransTo(names[1] || '')
    setTransAmount('')
    setTransNote('')
    setTransOpen(true)
  }

  function closeTransfer() {
    setTransOpen(false)
    setTransAmount('')
    setTransNote('')
  }

  async function submitTransfer(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const value = Number.parseFloat(transAmount)
    if (!(value > 0)) {
      toast.show('金额要大于 0')
      return
    }
    if (!transFrom || !transTo) {
      toast.show('选好转出和转入账户')
      return
    }
    if (transFrom === transTo) {
      toast.show('转出和转入不能是同一个账户')
      return
    }
    setSaving(true)
    try {
      await transferMoney({ from: transFrom, to: transTo, amount: value, note: transNote.trim() })
      toast.show(`已从${transFrom}转 ¥${fmtMoney(value)} 到${transTo}`)
      window.dispatchEvent(new Event('lc-data-changed'))
      closeTransfer()
      await load()
    } catch (e2) {
      toast.show(errText(e2))
    } finally {
      setSaving(false)
    }
  }

  function closeAdd() {
    setAddOpen(false)
    setAddPreset('')
    setAddName('')
    setAddAmount('')
    setAddLimit('')
  }

  function pickKind(kind: AccountKind) {
    setAddKind(kind)
    setAddPreset('')
    setAddName('')
    setAddAmount('')
    setAddLimit('')
  }

  function pickPreset(preset: string) {
    setAddPreset(preset)
    if (preset === '自定义') {
      setAddName('')
    } else {
      setAddName(preset)
    }
  }

  async function submitAdd(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const name = addName.trim()
    if (!name) {
      toast.show('给账户起个名字')
      return
    }
    const amount = Number(addAmount.trim() || '0')
    if (!Number.isFinite(amount) || amount < 0) {
      toast.show('请输入有效金额')
      return
    }
    const limit = Number(addLimit.trim() || '0')
    if (!Number.isFinite(limit) || limit < 0) {
      toast.show('额度要填非负数')
      return
    }
    setSaving(true)
    try {
      await createAccount({
        name,
        kind: addKind,
        balance: addKind === 'credit' ? -Math.round(amount * 100) / 100 : Math.round(amount * 100) / 100,
        limit: addKind === 'credit' ? Math.round(limit * 100) / 100 : 0,
      })
      toast.show('账户已添加')
      closeAdd()
      await load()
      window.dispatchEvent(new Event('lc-data-changed'))
    } catch (e2) {
      toast.show(errText(e2))
    } finally {
      setSaving(false)
    }
  }

  function openEdit(account: Account) {
    setEditing(account)
    setEditAmount(String(isCredit(account) ? Math.abs(account.balance) : account.balance))
    setEditLimit(String(account.limit || 0))
  }

  function closeEdit() {
    setEditing(null)
    setEditAmount('')
    setEditLimit('')
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault()
    if (!editing || saving) return
    const amount = Number(editAmount.trim())
    if (editAmount.trim() === '' || !Number.isFinite(amount)) {
      toast.show('请输入有效金额')
      return
    }
    const value = Math.round(amount * 100) / 100
    const payload: { balance: number; limit?: number } = {
      balance: isCredit(editing) ? -Math.abs(value) : value,
    }
    if (isCredit(editing)) {
      const limit = Number(editLimit.trim() || '0')
      if (!Number.isFinite(limit) || limit < 0) {
        toast.show('额度要填非负数')
        return
      }
      payload.limit = Math.round(limit * 100) / 100
    }
    setSaving(true)
    try {
      await updateAccount(editing.id, payload)
      toast.show('已更新账户')
      window.dispatchEvent(new Event('lc-data-changed'))
      closeEdit()
      await load()
    } catch (e2) {
      toast.show(errText(e2))
    } finally {
      setSaving(false)
    }
  }

  function openRepay(account: Account) {
    if (fundAccounts.length === 0) {
      toast.show('先添加一个资金账户，才能还款')
      return
    }
    setRepay(account)
    setRepayFrom(fundAccounts[0].id)
    setRepayAmount(String(Math.abs(account.balance)))
  }

  async function removeAccount(account: Account) {
    if (!window.confirm(`删除账户「${account.name}」？`)) return
    try {
      await deleteAccount(account.id)
      toast.show('已删除账户')
      window.dispatchEvent(new Event('lc-data-changed'))
      await load()
    } catch (e) {
      toast.show(errText(e))
    }
  }

  function closeRepay() {
    setRepay(null)
    setRepayFrom(null)
    setRepayAmount('')
  }

  async function submitRepay(e: FormEvent) {
    e.preventDefault()
    if (!repay || saving) return
    const amount = Number(repayAmount.trim())
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.show('请输入还款金额')
      return
    }
    const value = Math.round(amount * 100) / 100
    if (value > Math.abs(repay.balance) + 0.005) {
      toast.show('还款金额不能超过欠款')
      return
    }
    if (repayFrom === null) {
      toast.show('选择从哪个账户还款')
      return
    }
    setSaving(true)
    try {
      await repayAccount(repay.id, repayFrom, value)
      toast.show(`已还款 ¥${fmtMoney(value)}，额度已恢复`)
      window.dispatchEvent(new Event('lc-data-changed'))
      closeRepay()
      await load()
    } catch (e2) {
      toast.show(errText(e2))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page accounts-page">
      <div className="page-hd">
        <div>
          <h1>账户资产</h1>
          <p className="meta">资金、信用、充值账户分开记</p>
        </div>
        <button type="button" className="back" onClick={onBack}>‹ 返回</button>
      </div>

      {err ? (
        <p className="hint">
          {err}{' '}
          <span className="link" onClick={() => { setErr(''); void load() }}>重试</span>
        </p>
      ) : null}

      <div className="accounts-total">
        <div className="accounts-total-k">资产合计</div>
        <div className="accounts-total-num"><small>¥</small>{fmtMoney(total)}</div>
        <div className="accounts-total-sub">
          {accounts === null ? '加载中…' : `${list.length} 个账户 · 信用账户欠款已扣减`}
        </div>
      </div>

      <div className="account-actions">
        <button type="button" className="account-add" onClick={openAdd}>＋ 添加账户</button>
        {list.length >= 2 ? (
          <button type="button" className="account-add account-transfer" onClick={openTransfer}>⇄ 转账</button>
        ) : null}
      </div>

      {accounts === null ? (
        <p className="hint">加载中…</p>
      ) : list.length === 0 ? (
        <p className="hint">还没有账户，点上面的「添加账户」建一个。</p>
      ) : (
        KIND_ORDER.map(kind => {
          const group = list.filter(a => kindOf(a) === kind)
          if (group.length === 0) return null
          return (
            <section className="account-group" key={kind}>
              <div className="account-group-hd">
                <span className="account-group-title">{KIND_META[kind].label}</span>
              </div>
              <div className="account-list">
                {group.map((a, i) => (
                  <div className="account-card" key={a.id} data-tone={i % 2 === 0 ? 'hi' : 'mint'}>
                    <SwipeRow
                      className="account-swipe"
                      label={`账户：${a.name}`}
                      height={62}
                      radius={0}
                      rowColor="var(--tone-card)"
                      textColor="var(--ink)"
                      actionColor="#c2412d"
                      drawerColor="#5a554e"
                      actionWidth={80}
                      resistance={0.85}
                      actions={[
                        { id: 'delete', label: '删除' },
                        { id: 'edit', label: '修改', icon: PencilIcon, color: '#5a554e', onSelect: () => openEdit(a) },
                      ]}
                      onCommit={() => { void removeAccount(a) }}
                    >
                      <div className={`account-row${isCredit(a) ? ' is-credit' : ''}`}>
                        <span className="account-avatar" aria-hidden="true">{a.name.slice(0, 1)}</span>
                        <span className="account-main">
                          <span className="account-name">{a.name}</span>
                          <span className="account-sub">
                            {isCredit(a)
                              ? (a.limit > 0 ? `可用额度 ¥${fmtMoney(a.available || 0)}` : '未设额度')
                              : (a.as_of ? `更新于 ${formatAsOf(a.as_of)}` : '右滑可修改或删除')}
                          </span>
                        </span>
                        <span className={`account-balance${isCredit(a) ? ' is-credit' : ''}`}>
                          {isCredit(a) ? `-¥${fmtMoney(Math.abs(a.balance))}` : `¥${fmtMoney(a.balance)}`}
                        </span>
                        {isCredit(a) ? (
                          <button
                            type="button"
                            className="account-repay"
                            onPointerDown={e => e.stopPropagation()}
                            onClick={() => openRepay(a)}
                          >
                            还款
                          </button>
                        ) : null}
                      </div>
                    </SwipeRow>
                  </div>
                ))}
              </div>
            </section>
          )
        })
      )}

      <Drawer open={addOpen} onClose={closeAdd} title="添加账户">
        <form className="account-form" onSubmit={submitAdd}>
          <div className="account-kind-tabs" role="group" aria-label="账户类型">
            {KIND_ORDER.map(kind => (
              <button
                key={kind}
                type="button"
                className={addKind === kind ? 'on' : undefined}
                aria-pressed={addKind === kind}
                onClick={() => pickKind(kind)}
              >
                {KIND_META[kind].label}
              </button>
            ))}
          </div>

          <div className="account-presets">
            {KIND_META[addKind].presets.map(preset => {
              const active = addPreset === preset
              return (
                <button
                  key={preset}
                  type="button"
                  className={active ? 'on' : undefined}
                  aria-pressed={active}
                  onClick={() => pickPreset(preset)}
                >
                  {preset}
                </button>
              )
            })}
          </div>

          <label className="account-field">
            <span>账户名称</span>
            <div className="account-input-wrap">
              <input
                type="text"
                value={addName}
                maxLength={20}
                placeholder="比如 工商银行 3783"
                onChange={e => setAddName(e.target.value)}
              />
            </div>
          </label>

          <label className="account-field">
            <span>{addKind === 'credit' ? '已用额度（欠了多少）' : '当前余额'}</span>
            <div className="account-input-wrap">
              <span>¥</span>
              <button type="button" className={`pad-field${addAmount ? '' : ' empty'}`} onClick={() => setPad('add')}>
                {addAmount || '点这里输入'}
              </button>
            </div>
          </label>

          {addKind === 'credit' ? (
            <label className="account-field">
              <span>总额度（可不填）</span>
              <div className="account-input-wrap">
                <span>¥</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={addLimit}
                  placeholder="0.00"
                  onChange={e => setAddLimit(e.target.value)}
                />
              </div>
            </label>
          ) : null}

          <div className="account-form-actions">
            <button type="button" className="btn" onClick={closeAdd}>取消</button>
            <button type="submit" className="btn primary" disabled={saving}>
              {saving ? '保存中…' : '添加'}
            </button>
          </div>
        </form>
      </Drawer>

      <Drawer open={!!editing} onClose={closeEdit} title="修改账户">
        {editing ? (
          <form className="account-form" onSubmit={saveEdit}>
            <div className="account-form-name">{editing.name}</div>
            <label className="account-field">
              <span>{isCredit(editing) ? '已用额度（欠了多少）' : '当前余额'}</span>
              <div className="account-input-wrap">
                <span>¥</span>
                <button type="button" className={`pad-field${editAmount ? '' : ' empty'}`} onClick={() => setPad('edit')}>
                  {editAmount || '点这里输入'}
                </button>
              </div>
            </label>
            {isCredit(editing) ? (
              <label className="account-field">
                <span>总额度</span>
                <div className="account-input-wrap">
                  <span>¥</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={editLimit}
                    onChange={e => setEditLimit(e.target.value)}
                  />
                </div>
              </label>
            ) : null}
            <div className="account-form-actions">
              <button type="button" className="btn" onClick={closeEdit}>取消</button>
              <button type="submit" className="btn primary" disabled={saving}>
                {saving ? '保存中…' : '保存'}
              </button>
            </div>
          </form>
        ) : null}
      </Drawer>

      <Drawer open={transOpen} onClose={closeTransfer} title="账户转账">
        <form className="account-form" onSubmit={submitTransfer}>
          <p className="account-form-hint">从哪个账户挪到哪个账户，两边余额一起变，账单里会留一条「转账」记录。</p>
          <label className="account-field">
            <span>转出</span>
            <div className="account-input-wrap">
              <PaperSelect
                value={transFrom}
                title="转出账户"
                options={list.map(a => ({ value: a.name, label: `${a.name}（¥${fmtMoney(a.balance)}）` }))}
                onChange={setTransFrom}
              />
            </div>
          </label>
          <label className="account-field">
            <span>转入</span>
            <div className="account-input-wrap">
              <PaperSelect
                value={transTo}
                title="转入账户"
                options={list.map(a => ({ value: a.name, label: `${a.name}（¥${fmtMoney(a.balance)}）` }))}
                onChange={setTransTo}
              />
            </div>
          </label>
          <label className="account-field">
            <span>金额</span>
            <div className="account-input-wrap">
              <span>¥</span>
              <button type="button" className={`pad-field${transAmount ? '' : ' empty'}`} onClick={() => setPad('transfer')}>
                {transAmount || '点这里输入'}
              </button>
            </div>
          </label>
          <label className="account-field">
            <span>备注（可不填）</span>
            <div className="account-input-wrap">
              <input
                type="text"
                value={transNote}
                placeholder="比如 房租押金"
                onChange={e => setTransNote(e.target.value)}
              />
            </div>
          </label>
          {transFrom === transTo ? (
            <p className="account-form-hint">转出和转入不能是同一个账户。</p>
          ) : null}
          <div className="account-form-actions">
            <button type="button" className="btn" onClick={closeTransfer}>取消</button>
            <button type="submit" className="btn primary" disabled={saving || transFrom === transTo}>
              {saving ? '转账中…' : '确认转账'}
            </button>
          </div>
        </form>
      </Drawer>

      <Drawer open={!!repay} onClose={closeRepay} title="还款">
        {repay ? (
          <form className="account-form" onSubmit={submitRepay}>
            <div className="account-form-name">{repay.name}</div>
            <p className="account-form-hint">
              当前欠款 ¥{fmtMoney(Math.abs(repay.balance))}，可用额度 ¥{fmtMoney(repay.available || 0)}
            </p>
            <label className="account-field">
              <span>从这个账户还</span>
              <div className="account-input-wrap">
                <PaperSelect
                  value={repayFrom === null ? '' : String(repayFrom)}
                  title="还款账户"
                  options={fundAccounts.map(a => ({ value: String(a.id), label: `${a.name}（¥${fmtMoney(a.balance)}）` }))}
                  onChange={v => setRepayFrom(Number(v))}
                />
              </div>
            </label>
            <label className="account-field">
              <span>还款金额</span>
              <div className="account-input-wrap">
                <span>¥</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={repayAmount}
                  onChange={e => setRepayAmount(e.target.value)}
                  autoFocus
                />
              </div>
            </label>
              <div className="account-form-actions">
              <button type="button" className="btn" onClick={closeRepay}>取消</button>
              <button type="submit" className="btn primary" disabled={saving}>
                {saving ? '还款中…' : '确认还款'}
              </button>
            </div>
          </form>
        ) : null}
      </Drawer>

      <NumberPad
        open={pad !== null}
        title={pad === 'transfer' ? '转账金额' : pad === 'add' ? '账户余额' : '修改余额'}
        value={padValue}
        onChange={setPadValue}
        onClose={() => setPad(null)}
      />

      {toast.node}
    </div>
  )
}
