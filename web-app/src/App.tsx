import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { clearToken, errText, getAuthMode, login, register, token } from './api'
import { appGo } from './lib/nav'
import Home from './pages/Home'
import Todos from './pages/Todos'
import Expenses from './pages/Expenses'
import Accounts from './pages/Accounts'
import Timetable from './pages/Timetable'
import Categories from './pages/Categories'
import Settings from './pages/Settings'
import AiDock from './components/AiDock'
import DesktopNav from './components/DesktopNav'
import './index.css'

type Route = 'home' | 'todos' | 'expenses' | 'accounts' | 'timetable' | 'categories' | 'settings' | 'ai'

function readRoute(): Route {
  const hash = location.hash.replace(/^#\/?/, '').replace(/\/+$/, '')
  if (hash === 'todos') return 'todos'
  if (hash === 'expenses') return 'expenses'
  if (hash === 'accounts') return 'accounts'
  if (hash === 'timetable') return 'timetable'
  if (hash === 'categories') return 'categories'
  if (hash === 'settings') return 'settings'
  if (hash === 'ai') return 'ai'
  return 'home'
}

function navigate(route: Route) {
  const next = route === 'home' ? '#/' : `#/${route}`
  if (location.hash === next) return
  appGo(next)
}

export default function App() {
  const [authed, setAuthed] = useState(() => !!token())
  const [route, setRoute] = useState<Route>(readRoute)
  // 全屏小助是盖在「当前这一页」上面的纸，所以要记住是从哪一页拉出来的。
  const underRoute = useRef<Route>('home')
  if (route !== 'ai') underRoute.current = route

  useEffect(() => {
    const onHash = () => setRoute(readRoute())
    const onUnauth = () => setAuthed(false)
    window.addEventListener('hashchange', onHash)
    window.addEventListener('lc-unauth', onUnauth)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('lc-unauth', onUnauth)
    }
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route])

  if (!authed) {
    return (
      <Login
        onLogged={() => {
          setAuthed(true)
          setRoute('home')
          navigate('home')
        }}
      />
    )
  }

  // 打开全屏小助时，底下保留进入前的那一页，拉出/缩回才连贯。
  const shown: Route = route === 'ai' ? underRoute.current : route

  let page
  if (shown === 'todos') {
    page = <Todos onBack={() => navigate('home')} />
  } else if (shown === 'expenses') {
    page = (
      <Expenses
        onBack={() => navigate('home')}
        onOpenCategories={() => navigate('categories')}
      />
    )
  } else if (shown === 'timetable') {
    page = <Timetable onBack={() => navigate('home')} />
  } else if (shown === 'accounts') {
    page = <Accounts onBack={() => navigate('home')} />
  } else if (shown === 'categories') {
    page = <Categories onBack={() => navigate('expenses')} />
  } else if (shown === 'settings') {
    page = (
      <Settings
        onBack={() => navigate('home')}
        onLogout={() => {
          clearToken()
          setAuthed(false)
        }}
      />
    )
  } else {
    page = <Home onOpenAccounts={() => navigate('accounts')} />
  }

  return (
    <div className="app-shell">
      <DesktopNav route={route} onNavigate={navigate} />
      {page}
      <AiDock isFull={route === 'ai'} onExitFull={() => navigate(underRoute.current)} />
    </div>
  )
}

function Login({ onLogged }: { onLogged: () => void }) {
  const [email, setEmail] = useState('demo@local')
  const [nick, setNick] = useState('')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [canRegister, setCanRegister] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void getAuthMode()
      .then(j => setCanRegister(!!j.allow_register))
      .catch(() => setCanRegister(false))
  }, [])

  function switchMode(next: 'login' | 'register') {
    setMode(next)
    setError('')
    setShowPwd(false)
    setPassword('')
    setAgain('')
    if (next === 'register' && email === 'demo@local') setEmail('')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setError('')
    if (mode === 'register') {
      if (password.length < 6) {
        setError('密码至少 6 位')
        return
      }
      if (password !== again) {
        setError('两次输入的密码不一样')
        return
      }
    }
    setBusy(true)
    try {
      if (mode === 'register') {
        await register(email.trim(), password, nick.trim())
      } else {
        await login(email.trim(), password)
      }
      onLogged()
    } catch (err) {
      setError(errText(err))
    } finally {
      setBusy(false)
    }
  }

  const isRegister = mode === 'register'

  return (
    <div className="login">
      <h1>生活助理</h1>
      <p className="login-sub">
        {isRegister ? '建个自己的账号，数据只存在这台机器上。' : '课表 · 待办 · 记账 · 预算，一个页面看完。'}
      </p>
      <form className="login-form" onSubmit={submit}>
        <input
          type="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="邮箱"
          autoComplete={isRegister ? 'email' : 'username'}
        />
        {isRegister ? (
          <input
            type="text"
            value={nick}
            onChange={e => setNick(e.target.value)}
            placeholder="昵称（可选）"
            autoComplete="nickname"
            maxLength={20}
          />
        ) : null}
        <div className="login-pwd">
          <input
            type={showPwd ? 'text' : 'password'}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder={isRegister ? '密码（至少 6 位）' : '密码'}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
          />
          <button
            type="button"
            className="pwd-eye"
            onClick={() => setShowPwd(v => !v)}
            aria-label={showPwd ? '隐藏密码' : '显示密码'}
            aria-pressed={showPwd}
          >
            <EyeIcon open={showPwd} />
          </button>
        </div>
        {isRegister ? (
          <div className="login-pwd">
            <input
              type={showPwd ? 'text' : 'password'}
              value={again}
              onChange={e => setAgain(e.target.value)}
              placeholder="再输一次密码"
              autoComplete="new-password"
            />
            <button
              type="button"
              className="pwd-eye"
              onClick={() => setShowPwd(v => !v)}
              aria-label={showPwd ? '隐藏密码' : '显示密码'}
              aria-pressed={showPwd}
            >
              <EyeIcon open={showPwd} />
            </button>
          </div>
        ) : null}
        <button type="submit" disabled={busy}>
          {busy ? (isRegister ? '注册中…' : '登录中…') : (isRegister ? '注册并进入' : '登录')}
        </button>
      </form>
      {error ? <p className="login-err">{error}</p> : null}
      {canRegister ? (
        <p className="hint">
          {isRegister ? (
            <button type="button" className="login-switch" onClick={() => switchMode('login')}>已有账号？去登录</button>
          ) : (
            <button type="button" className="login-switch" onClick={() => switchMode('register')}>没有账号？注册一个</button>
          )}
        </p>
      ) : (
        <p className="hint">个人版 · 仅限本人使用</p>
      )}
    </div>
  )
}

/** 密码框右边的小眼睛：睁开表示「正在显示密码」，划掉表示「已隐藏」 */
function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {open ? (
        <>
          <path d="M2.8 12S6.4 6.2 12 6.2 21.2 12 21.2 12 17.6 17.8 12 17.8 2.8 12 2.8 12Z" />
          <circle cx="12" cy="12" r="2.6" />
        </>
      ) : (
        <>
          <path d="M4 4.5 20 19.5" />
          <path d="M9.8 5.9A9.7 9.7 0 0 1 12 5.7c5.6 0 9.2 5.8 9.2 5.8a17.9 17.9 0 0 1-3.4 4" />
          <path d="M6.6 7.9A16.6 16.6 0 0 0 2.8 11.5s3.6 5.8 9.2 5.8a9.8 9.8 0 0 0 3.5-.6" />
        </>
      )}
    </svg>
  )
}
