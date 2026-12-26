import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { ChangeEvent } from 'react'
import useToast from '../components/useToast'
import PaperTime from '../components/PaperTime'
import PaperSelect from '../components/PaperSelect'
import PushToggle from '../components/PushToggle'
import { changePassword, createWidgetToken, errText, getMe, getSettings, getWidgetToken, saveSettings, updateMe } from '../api'
import type { Me } from '../api'
import type { Settings as SettingsData } from '../types'
import './Settings.css'
import { isNative } from '../lib/native'

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/


function resizeImage(file: File, size: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('图片处理失败')
        const scale = Math.max(size / img.width, size / img.height)
        const w = img.width * scale
        const h = img.height * scale
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
        resolve(canvas.toDataURL('image/jpeg', 0.85))
      } catch (err) {
        reject(err instanceof Error ? err : new Error('图片处理失败'))
      } finally {
        URL.revokeObjectURL(url)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片读不出来'))
    }
    img.src = url
  })
}

function normalize(data: SettingsData): SettingsData {
  return {
    email_to: data.email_to || '',
    push_enabled: Number(data.push_enabled) ? 1 : 0,
    brief_at: data.brief_at || '06:30',
    preview_at: data.preview_at || '21:30',
    class_advance: Number(data.class_advance) || 30,
    city: data.city || '',
    monthly_budget: Number(data.monthly_budget) || 0,
  }
}

/** 可折叠的设置块：标题 + 一行摘要，点一下展开/收起，状态记在本地 */
function Section({ title, summary, open, onToggle, children }: {
  title: string
  summary?: string
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section className={`set-card set-sec${open ? ' open' : ''}`}>
      <button type="button" className="set-sec-hd" onClick={onToggle} aria-expanded={open}>
        <span className="set-h">{title}</span>
        <span className="set-sec-sum">{summary || ''}</span>
        <span className="set-chev" aria-hidden="true">›</span>
      </button>
      {open ? <div className="set-sec-body">{children}</div> : null}
    </section>
  )
}

export default function SettingsPage({ onBack, onLogout }: { onBack: () => void; onLogout: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState<SettingsData | null>(null)
  const [snapshot, setSnapshot] = useState('')
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [me, setMe] = useState<Me | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [loginEmail, setLoginEmail] = useState('')
  const [avatar, setAvatar] = useState('')
  const [profilePwd, setProfilePwd] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [pwdOld, setPwdOld] = useState('')
  const [pwdNew, setPwdNew] = useState('')
  const [pwdAgain, setPwdAgain] = useState('')
  const [savingPwd, setSavingPwd] = useState(false)
  const [city, setCity] = useState('')
  const [budget, setBudget] = useState('')
  const [widgetToken, setWidgetToken] = useState('')
  const [widgetBusy, setWidgetBusy] = useState(false)
  // 设置项默认折叠，只展开「账号」；展开状态记在本地，下次进来还是这样
  const [openSec, setOpenSec] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('lc_settings_open')
      if (raw) return JSON.parse(raw)
    } catch { /* 坏了就用默认 */ }
    return { account: true }
  })

  function toggleSec(key: string) {
    setOpenSec(prev => {
      const next = { ...prev, [key]: !prev[key] }
      try { localStorage.setItem('lc_settings_open', JSON.stringify(next)) } catch { /* 忽略 */ }
      return next
    })
  }

  async function makeWidgetToken(rotate: boolean) {
    if (widgetBusy) return
    setWidgetBusy(true)
    try {
      const res = await createWidgetToken(rotate)
      setWidgetToken(res.token || '')
      toast.show(rotate ? '已重置，旧脚本要重新复制' : '令牌已生成')
    } catch (e) {
      toast.show(errText(e))
    } finally {
      setWidgetBusy(false)
    }
  }

  async function copyWidgetScript() {
    if (!widgetToken) {
      toast.show('先点「生成令牌」')
      return
    }
    try {
      const r = await fetch(`/api/widget/script?token=${encodeURIComponent(widgetToken)}`)
      if (!r.ok) throw new Error('取脚本失败')
      const text = await r.text()
      await navigator.clipboard.writeText(text)
      toast.show(`脚本已复制（${text.length} 字），去 Scriptable 粘贴`)
    } catch (e) {
      toast.show('复制失败，点「打开脚本」手动全选')
    }
  }

  function openWidgetScript() {
    if (!widgetToken) return
    window.open(`/api/widget/script?token=${encodeURIComponent(widgetToken)}`, '_blank')
  }

  const load = useCallback(() => {
    void getSettings().then(data => {
      const next = normalize(data)
      setForm(next)
      setCity(next.city || '')
      setBudget(next.monthly_budget ? String(Math.round(Number(next.monthly_budget))) : '')
      setSnapshot(JSON.stringify(next))
      setErr('')
    }).catch(e => setErr(errText(e)))
    void getMe().then(m => {
      setMe(m)
      setDisplayName(m.name || '')
      setLoginEmail(m.email || '')
      setAvatar(m.avatar || '')
    }).catch(e => setErr(errText(e)))
    void getWidgetToken().then(r => setWidgetToken(r.token || '')).catch(() => null)
  }, [])

  useEffect(() => { load() }, [load])

  const dirty = form !== null && JSON.stringify(form) !== snapshot

  function setField<K extends keyof SettingsData>(key: K, value: SettingsData[K]) {
    setForm(prev => (prev ? { ...prev, [key]: value } : prev))
  }

  async function save() {
    if (!form || saving) return
    const payload = {
      brief_at: form.brief_at || '06:30',
      preview_at: form.preview_at || '21:30',
      class_advance: form.class_advance || 30,
      city: city.trim(),
      monthly_budget: Number.parseFloat(budget) > 0 ? Number.parseFloat(budget) : 0,
    }
    setSaving(true)
    try {
      await saveSettings(payload)
      const next: SettingsData = {
        email_to: form.email_to,
        push_enabled: form.push_enabled,
        brief_at: payload.brief_at,
        preview_at: payload.preview_at,
        class_advance: payload.class_advance,
        city: city.trim(),
        monthly_budget: Number.parseFloat(budget) > 0 ? Number.parseFloat(budget) : 0,
      }
      setForm(next)
      setSnapshot(JSON.stringify(next))
      toast.show('设置已保存')
    } catch (e) {
      toast.show(errText(e))
    } finally {
      setSaving(false)
    }
  }

  function handleBack() {
    if (dirty && !window.confirm('设置还没保存，确定返回？')) return
    onBack()
  }

  const avatarInitial = (displayName || '友').trim().slice(0, 1)

  function pickAvatar() {
    fileRef.current?.click()
  }

  async function onAvatarFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.show('选一张图片')
      return
    }
    try {
      const dataUrl = await resizeImage(file, 160)
      setAvatar(dataUrl)
      await updateMe({ avatar: dataUrl })
      toast.show('头像已更新')
    } catch (err) {
      toast.show(errText(err))
    }
  }

  async function saveProfile() {
    if (savingProfile) return
    const email = loginEmail.trim().toLowerCase()
    if (!EMAIL_RE.test(email)) {
      toast.show('邮箱格式不对')
      return
    }
    const emailChanged = email !== (me?.email || '')
    if (emailChanged && !profilePwd) {
      toast.show('改邮箱要先验证当前密码')
      return
    }
    setSavingProfile(true)
    try {
      await updateMe({
        name: displayName.trim(),
        email,
        avatar,
        ...(emailChanged ? { current_password: profilePwd } : {}),
      })
      setMe(prev => (prev ? { ...prev, name: displayName.trim(), email, avatar } : prev))
      setProfilePwd('')
      toast.show('账号信息已保存')
    } catch (e) {
      toast.show(errText(e))
    } finally {
      setSavingProfile(false)
    }
  }

  async function savePwd() {
    if (savingPwd) return
    if (!pwdOld) {
      toast.show('先填当前密码')
      return
    }
    if (pwdNew.length < 6) {
      toast.show('新密码至少 6 位')
      return
    }
    if (pwdNew !== pwdAgain) {
      toast.show('两次新密码不一致')
      return
    }
    setSavingPwd(true)
    try {
      await changePassword(pwdOld, pwdNew)
      setPwdOld('')
      setPwdNew('')
      setPwdAgain('')
      toast.show('密码已修改，下次用新密码登录')
    } catch (e) {
      toast.show(errText(e))
    } finally {
      setSavingPwd(false)
    }
  }

  return (
    <div className="page set-page">
      <div className="page-hd">
        <div>
          <h1>设置</h1>
          <p className="meta">
            账号 · 推送 · 预算
            {dirty ? <span className="set-dirty">未保存</span> : null}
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

      {form === null ? (
        !err ? <p className="hint">加载中…</p> : null
      ) : (
        <>
          {me ? (
            <Section
              title="账号"
              summary={displayName.trim() || me.email}
              open={!!openSec.account}
              onToggle={() => toggleSec('account')}
            >
              <div className="set-avatar-row">
                <button type="button" className="set-avatar" onClick={pickAvatar} aria-label="更换头像">
                  {avatar ? <img src={avatar} alt="头像" /> : <span>{avatarInitial}</span>}
                </button>
                <div className="set-avatar-side">
                  <div className="set-avatar-name">{displayName.trim() || '还没起名字'}</div>
                </div>
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={onAvatarFile} />
              </div>
              <div className="sf-row">
                <label className="sf">
                  <span>显示名</span>
                  <input
                    value={displayName}
                    maxLength={20}
                    placeholder="怎么称呼你"
                    onChange={e => setDisplayName(e.target.value)}
                  />
                </label>
                <label className="sf">
                  <span>登录邮箱</span>
                  <input
                    type="email"
                    value={loginEmail}
                    autoComplete="email"
                    onChange={e => setLoginEmail(e.target.value)}
                  />
                </label>
                {loginEmail.trim().toLowerCase() !== (me?.email || '') ? (
                  <label className="sf">
                    <span>当前密码（改邮箱要验证）</span>
                    <input
                      type="password"
                      value={profilePwd}
                      autoComplete="current-password"
                      onChange={e => setProfilePwd(e.target.value)}
                    />
                  </label>
                ) : null}
              </div>
              <button type="button" className="btn primary set-save" onClick={saveProfile} disabled={savingProfile}>
                {savingProfile ? '保存中…' : '保存账号信息'}
              </button>
            </Section>
          ) : null}

          {me ? (
            <Section
              title="安全"
              summary="修改登录密码"
              open={!!openSec.security}
              onToggle={() => toggleSec('security')}
            >
              <div className="sf-row">
                <label className="sf">
                  <span>当前密码</span>
                  <input
                    type="password"
                    value={pwdOld}
                    autoComplete="current-password"
                    onChange={e => setPwdOld(e.target.value)}
                  />
                </label>
                <label className="sf">
                  <span>新密码（至少 6 位）</span>
                  <input
                    type="password"
                    value={pwdNew}
                    autoComplete="new-password"
                    onChange={e => setPwdNew(e.target.value)}
                  />
                </label>
                <label className="sf">
                  <span>确认新密码</span>
                  <input
                    type="password"
                    value={pwdAgain}
                    autoComplete="new-password"
                    onChange={e => setPwdAgain(e.target.value)}
                  />
                </label>
              </div>
              <button type="button" className="btn primary set-save" onClick={savePwd} disabled={savingPwd}>
                {savingPwd ? '保存中…' : '保存新密码'}
              </button>
            </Section>
          ) : null}

          <Section
            title="推送与提醒"
            summary={`早报 ${form.brief_at} · 预告 ${form.preview_at} · 课前 ${form.class_advance || 0} 分`}
            open={!!openSec.push}
            onToggle={() => toggleSec('push')}
          >
            {isNative() ? (
              <p className="set-widget-note">App 里的推送正在接入系统通知，暂时还是按下面的时间推送到微信/邮件。</p>
            ) : (
              <PushToggle toast={toast} />
            )}

            <div className="set-row set-row-push">
              <label className="sf">
                <span>早报时间</span>
                <PaperTime
                  value={form.brief_at}
                  onChange={v => setField('brief_at', v)}
                  title="早报时间"
                  quick={['06:00', '06:30', '07:00', '07:30', '08:00']}
                />
              </label>
              <label className="sf">
                <span>预告时间</span>
                <PaperTime
                  value={form.preview_at}
                  onChange={v => setField('preview_at', v)}
                  title="预告时间"
                  quick={['20:00', '20:30', '21:00', '21:30', '22:00']}
                />
              </label>
            </div>

            <label className="sf set-city">
              <span>课前提醒（每节课提前多久通知）</span>
              <PaperSelect
                value={String(form.class_advance || 30)}
                title="课前提醒"
                options={[
                  { value: '0', label: '不提醒' },
                  { value: '10', label: '提前 10 分钟' },
                  { value: '20', label: '提前 20 分钟' },
                  { value: '30', label: '提前 30 分钟' },
                  { value: '45', label: '提前 45 分钟' },
                  { value: '60', label: '提前 1 小时' },
                ]}
                onChange={v => setField('class_advance', Number(v) || 0)}
              />
            </label>

            <label className="sf set-city">
              <span>天气城市（推送里带天气用）</span>
              <input
                value={city}
                placeholder="例如 杭州"
                onChange={e => setCity(e.target.value)}
              />
            </label>

            <label className="sf set-city">
              <span>每月预算（留空则按收入−储蓄算）</span>
              <input
                inputMode="decimal"
                value={budget}
                placeholder="例如 1200"
                onChange={e => setBudget(e.target.value)}
              />
            </label>

            <button type="button" className="btn primary set-save" onClick={save} disabled={saving}>
              {saving ? '保存中…' : '保存设置'}
            </button>
          </Section>

          {!isNative() && (
          <Section
            title="桌面小组件"
            summary={widgetToken ? '已生成令牌' : '还没生成'}
            open={!!openSec.widget}
            onToggle={() => toggleSec('widget')}
          >
            <p className="set-widget-lead">
              小号看「下一件事」，中号左课右钱，大号再加本周课程。尺寸在添加时选，不用改脚本。
            </p>
            <ol className="set-widget-steps">
              <li>App Store 装 <b>Scriptable</b>（免费）</li>
              <li>点下面的「复制脚本」</li>
              <li>Scriptable 里点「+」新建脚本，粘贴，点 Done</li>
              <li>回桌面长按 → 左上角「+」→ 选 Scriptable 和尺寸</li>
              <li>长按小组件 → 编辑小组件 → Script 选刚建的</li>
            </ol>
            {widgetToken ? (
              <div className="set-widget-btns">
                <button type="button" className="btn primary" onClick={() => { void copyWidgetScript() }}>
                  复制脚本
                </button>
                <button type="button" className="btn" onClick={openWidgetScript}>打开脚本</button>
                <button type="button" className="btn" onClick={() => { void makeWidgetToken(true) }} disabled={widgetBusy}>
                  {widgetBusy ? '重置中…' : '重置令牌'}
                </button>
              </div>
            ) : (
              <button type="button" className="btn primary" onClick={() => { void makeWidgetToken(false) }} disabled={widgetBusy}>
                {widgetBusy ? '生成中…' : '生成令牌'}
              </button>
            )}
            <p className="set-widget-note">
              令牌只能读数据、不能改。别把令牌发给别人；怀疑泄漏了点「重置令牌」，旧脚本就作废。
            </p>
          </Section>
          )}

          <Section
            title="关于"
            summary={isNative() ? '' : '界面版本 2026-12-24-1835'}
            open={!!openSec.about}
            onToggle={() => toggleSec('about')}
          >
            {isNative() ? null : <p className="set-build">界面版本 2026-12-24-1835</p>}
            <p className="set-about-note">数据只存在这台机器上，重要的时候复制一份 data/app.db 就是备份。</p>
          </Section>

          <button type="button" className="set-logout" onClick={onLogout}>
            退出登录
          </button>
        </>
      )}

      {toast.node}
    </div>
  )
}
