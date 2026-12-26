type NavKey = 'home' | 'todos' | 'expenses' | 'accounts' | 'timetable' | 'settings'

type Props = {
  route: string
  onNavigate: (route: NavKey) => void
}

const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function NavIcon({ name }: { name: NavKey }) {
  if (name === 'home') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 11.5 12 5l8 6.5V20H4v-8.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M9.5 20v-5.5h5V20" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    )
  }
  if (name === 'todos') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4.5" y="4.5" width="15" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
        <path d="m8 9 1.4 1.4L12 8M14 9.4h3M8 15l1.4 1.4L12 14M14 15.4h3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (name === 'expenses') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2v-17Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M9 8h6M9 12h6M9 16h3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    )
  }
  if (name === 'accounts') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3.5" y="6" width="17" height="12" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
        <path d="M3.5 10.5h17M7 15h3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    )
  }
  if (name === 'timetable') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="5.5" width="16" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
        <path d="M8 3.5v4M16 3.5v4M4 10h16M8 14h2M12 14h2M16 14h1M8 17.5h2M12 17.5h2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 7h8M16 7h4M4 17h4M12 17h8M4 12h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="14" cy="7" r="2" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="8" cy="17" r="2" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="10" cy="12" r="2" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

const ITEMS: { id: NavKey; label: string; index: string }[] = [
  { id: 'home', label: '总览', index: '01' },
  { id: 'timetable', label: '课表', index: '02' },
  { id: 'todos', label: '待办', index: '03' },
  { id: 'accounts', label: '账户', index: '04' },
  { id: 'expenses', label: '账单', index: '05' },
  { id: 'settings', label: '设置', index: '06' },
]

export default function DesktopNav({ route, onNavigate }: Props) {
  const now = new Date()
  const dateLabel = `${now.getMonth() + 1}月${now.getDate()}日 ${WD[now.getDay()]}`
  const active: NavKey = route === 'categories' ? 'expenses' : (route as NavKey)

  return (
    <>
      <aside className="desktop-nav" aria-label="主目录">
        <div className="nav-brand">
          <span className="nav-brand-mark" aria-hidden="true">友</span>
          <div>
            <b>友记</b>
            <small>生活助理 · LOOSELEAF</small>
          </div>
        </div>

        <p className="nav-date">{dateLabel}</p>
        <p className="nav-kicker">目录 / CONTENTS</p>

        <nav className="nav-list">
          {ITEMS.map(item => {
            const current = active === item.id
            return (
              <button
                key={item.id}
                type="button"
                className="nav-item"
                aria-current={current ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
              >
                <span className="nav-idx">{item.index}</span>
                <span className="nav-ico"><NavIcon name={item.id} /></span>
                <span className="nav-label">{item.label}</span>
                <span className="nav-chev" aria-hidden="true">›</span>
              </button>
            )
          })}
        </nav>

        <div className="nav-footer">
          <button
            type="button"
            className="nav-ai"
            onClick={() => window.dispatchEvent(new Event('lc-open-ai'))}
          >
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true">
              <path d="M12 3.5l1.5 4.6 4.5 1.6-4.5 1.7L12 16l-1.5-4.6L6 9.7l4.5-1.6L12 3.5Z" fill="currentColor" />
              <path d="M19 15l.7 2.1 2.1.7-2.1.7L19 20.6l-.7-2.1-2.1-.7 2.1-.7L19 15Z" fill="currentColor" opacity=".8" />
            </svg>
            <span>问小助</span>
            <em>AI</em>
          </button>
          <p className="nav-note">把日子记在纸上。<br />每天都会重新开始。</p>
        </div>
      </aside>

      <nav className="mobile-nav" aria-label="移动端导航">
        {ITEMS.map(item => {
          const current = active === item.id
          return (
            <button
              key={item.id}
              type="button"
              className="mnav-item"
              aria-current={current ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
            >
              <span className="mnav-ico"><NavIcon name={item.id} /></span>
              <span className="mnav-label">{item.label}</span>
            </button>
          )
        })}
      </nav>
    </>
  )
}
