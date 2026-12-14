import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, X, CheckCheck, AlertTriangle, ArrowUpCircle, Clock, Info, Menu, Moon, Sun, LogOut, User } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useNotifications } from '@/context/NotificationContext'
import { useTheme } from '@/context/ThemeContext'
import { useAuth } from '@/context/AuthContext'
import { formatTimeAgo } from '@/lib/utils'
import { cn } from '@/lib/utils'
import { GlobalSearch } from '@/components/layout/GlobalSearch'
import { AiAgentStatus } from '@/components/layout/AiAgentStatus'
import { useNav } from '@/components/layout/NavContext'
import type { Notification } from '@/context/NotificationContext'

type TopBarProps = {
  title: string
  subtitle?: string
}

const notifIcon = {
  overdue:     <Clock className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />,
  escalation:  <ArrowUpCircle className="h-4 w-4 text-orange-400 shrink-0 mt-0.5" />,
  unconfirmed: <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />,
  info:        <Info className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />,
}

const notifBorder = {
  overdue:     'border-l-red-500',
  escalation:  'border-l-orange-500',
  unconfirmed: 'border-l-amber-500',
  info:        'border-l-blue-500',
}

export function TopBar({ title, subtitle }: TopBarProps) {
  const navigate = useNavigate()
  const { notifications, unreadCount, markRead, markAllRead, dismiss } = useNotifications()
  const { theme, toggle: toggleTheme } = useTheme()
  const { user, logout } = useAuth()
  const { openNav } = useNav()
  const [panelOpen, setPanelOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const bellRef = useRef<HTMLButtonElement>(null)
  const userMenuRef = useRef<HTMLDivElement>(null)
  const userButtonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [panelPos, setPanelPos] = useState({ top: 0, right: 0 })
  const [userMenuPos, setUserMenuPos] = useState({ top: 0, right: 0 })

  // Position notification panel below the bell button
  useEffect(() => {
    if (panelOpen && bellRef.current) {
      const rect = bellRef.current.getBoundingClientRect()
      setPanelPos({
        top: rect.bottom + 8,
        right: window.innerWidth - rect.right,
      })
    }
  }, [panelOpen])

  // Position user menu below the user button
  useEffect(() => {
    if (userMenuOpen && userButtonRef.current) {
      const rect = userButtonRef.current.getBoundingClientRect()
      setUserMenuPos({
        top: rect.bottom + 8,
        right: window.innerWidth - rect.right,
      })
    }
  }, [userMenuOpen])

  // Close on outside click
  useEffect(() => {
    if (!panelOpen && !userMenuOpen) return
    function handler(e: MouseEvent) {
      if (
        panelRef.current && !panelRef.current.contains(e.target as Node) &&
        bellRef.current && !bellRef.current.contains(e.target as Node) &&
        userMenuRef.current && !userMenuRef.current.contains(e.target as Node) &&
        userButtonRef.current && !userButtonRef.current.contains(e.target as Node)
      ) {
        setPanelOpen(false)
        setUserMenuOpen(false)
      }
    }
    // Escape closes the open panel and hands focus back to the button that opened it.
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      if (panelOpen) bellRef.current?.focus()
      else userButtonRef.current?.focus()
      setPanelOpen(false)
      setUserMenuOpen(false)
    }
    document.addEventListener('mousedown', handler)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', handler)
      document.removeEventListener('keydown', onKey)
    }
  }, [panelOpen, userMenuOpen])

  function handleNotifClick(n: Notification) {
    markRead(n.id)
    setPanelOpen(false)
    if (n.link) navigate(n.link)
  }

  function handleLogout() {
    setUserMenuOpen(false)
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <>
      <header className={cn(
        'ac-topbar flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b sticky top-0 z-10',
        'bg-slate-950/90 border-slate-800 backdrop-blur',
      )}>
        <div className="flex items-center gap-3 min-w-0">
          {/* The sidebar is a drawer on narrow screens, opened from here */}
          <button
            type="button"
            onClick={openNav}
            aria-label="Open navigation"
            className="lg:hidden p-2 -ml-2 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition-colors shrink-0"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-slate-100 dark-text truncate">{title}</h1>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5 truncate hidden sm:block">{subtitle}</p>}
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <GlobalSearch />
          <AiAgentStatus />

          {/* Bell */}
          <button
            ref={bellRef}
            type="button"
            onClick={() => setPanelOpen((o) => !o)}
            className={cn(
              'relative p-2 rounded-lg transition-colors',
              'text-slate-400 hover:bg-slate-800 hover:text-slate-200',
              panelOpen && 'bg-slate-800 text-slate-200',
            )}
            aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
            aria-expanded={panelOpen}
            aria-haspopup="dialog"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-red-500 flex items-center justify-center text-white font-bold"
                style={{ fontSize: '9px' }}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg transition-colors text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {/* User menu button */}
          <button
            ref={userButtonRef}
            type="button"
            onClick={() => setUserMenuOpen((o) => !o)}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-lg transition-colors',
              'text-slate-400 hover:bg-slate-800 hover:text-slate-200',
              userMenuOpen && 'bg-slate-800 text-slate-200',
            )}
            aria-label="User menu"
            aria-expanded={userMenuOpen}
            aria-haspopup="menu"
          >
            <div className="h-6 w-6 rounded-full bg-blue-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
              {user?.name?.charAt(0).toUpperCase() ?? 'U'}
            </div>
            <span className="text-sm font-medium hidden sm:inline">{user?.name}</span>
          </button>
        </div>
      </header>

      {/* Notification panel */}
      {panelOpen && createPortal(
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Notifications"
          style={{ top: panelPos.top, right: panelPos.right }}
          className="fixed z-50 w-80 max-w-[calc(100vw-1rem)] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden"
        >
          {/* Panel header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-slate-400" />
              <span className="text-sm font-semibold text-slate-100">Notifications</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-red-500/20 text-red-400 text-xs font-bold">
                  {unreadCount}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
                  title="Mark all as read"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  All read
                </button>
              )}
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                aria-label="Close notifications"
                className="p-1 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-800 transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Items */}
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center px-4">
                <div className="p-3 rounded-full bg-slate-800 mb-3">
                  <Bell className="h-5 w-5 text-slate-500" />
                </div>
                <p className="text-sm text-slate-400 font-medium">All caught up</p>
                <p className="text-xs text-slate-600 mt-1">No notifications right now.</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-800/60">
                {notifications.map((n) => (
                  <li
                    key={n.id}
                    className={cn(
                      'relative flex items-start gap-1 pr-3 transition-colors',
                      'border-l-2',
                      notifBorder[n.type],
                      n.read
                        ? 'opacity-60 hover:bg-slate-800/30'
                        : 'bg-slate-800/40 hover:bg-slate-800/70',
                    )}
                  >
                    {/* The notification itself is one button, so it works from the keyboard */}
                    <button
                      type="button"
                      onClick={() => handleNotifClick(n)}
                      className="flex-1 min-w-0 flex items-start gap-3 pl-4 py-3 text-left"
                    >
                      {notifIcon[n.type]}
                      <span className="flex-1 min-w-0">
                        <span className={cn('block text-xs font-semibold', n.read ? 'text-slate-400' : 'text-slate-100')}>
                          {n.read ? '' : <span className="sr-only">Unread: </span>}{n.title}
                        </span>
                        <span className="block text-xs text-slate-400 mt-0.5 leading-relaxed">{n.message}</span>
                        <span className="block text-xs text-slate-600 mt-1">{formatTimeAgo(n.time)}</span>
                      </span>
                      {!n.read && <span aria-hidden="true" className="h-2 w-2 rounded-full bg-blue-500 shrink-0 mt-1" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => dismiss(n.id)}
                      aria-label={`Dismiss: ${n.title}`}
                      className="shrink-0 mt-3 p-0.5 rounded text-slate-600 hover:text-slate-300 transition-colors"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>,
        document.body,
      )}

      {/* User menu dropdown */}
      {userMenuOpen && createPortal(
        <div
          ref={userMenuRef}
          role="menu"
          aria-label="User menu"
          style={{ top: userMenuPos.top, right: userMenuPos.right }}
          className="fixed z-50 w-56 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl shadow-black/50 overflow-hidden"
        >
          {/* User info */}
          <div className="px-4 py-3 border-b border-slate-800">
            <p className="text-xs text-slate-400 font-medium">Signed in as</p>
            <p className="text-sm font-semibold text-slate-100 mt-1">{user?.email}</p>
            <p className="text-xs text-slate-500 mt-0.5 capitalize">{user?.role}</p>
          </div>

          {/* Menu items */}
          <ul className="py-2">
            <li role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  navigate('/profile')
                  setUserMenuOpen(false)
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-300 hover:text-slate-100 hover:bg-slate-800 transition-colors"
              >
                <User className="h-4 w-4" />
                My Profile
              </button>
            </li>
            <li role="none" className="border-t border-slate-800">
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-400 hover:text-red-300 hover:bg-red-900/20 transition-colors"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </li>
          </ul>
        </div>,
        document.body,
      )}
    </>
  )
}
