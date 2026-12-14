import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, X, CheckCheck, AlertTriangle, ArrowUpCircle, Clock, Info } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useNotifications } from '@/context/NotificationContext'
import { formatTimeAgo } from '@/lib/utils'
import { cn } from '@/lib/utils'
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
  const [panelOpen, setPanelOpen] = useState(false)
  const bellRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [panelPos, setPanelPos] = useState({ top: 0, right: 0 })

  // Position panel below the bell button
  useEffect(() => {
    if (panelOpen && bellRef.current) {
      const rect = bellRef.current.getBoundingClientRect()
      setPanelPos({
        top: rect.bottom + 8,
        right: window.innerWidth - rect.right,
      })
    }
  }, [panelOpen])

  // Close on outside click
  useEffect(() => {
    if (!panelOpen) return
    function handler(e: MouseEvent) {
      if (
        panelRef.current && !panelRef.current.contains(e.target as Node) &&
        bellRef.current && !bellRef.current.contains(e.target as Node)
      ) {
        setPanelOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [panelOpen])

  function handleNotifClick(n: Notification) {
    markRead(n.id)
    setPanelOpen(false)
    if (n.link) navigate(n.link)
  }

  return (
    <>
      <header className={cn(
        'ac-topbar flex items-center justify-between px-6 py-4 border-b sticky top-0 z-10',
        'bg-slate-950/90 border-slate-800 backdrop-blur',
      )}>
        <div>
          <h1 className="text-lg font-semibold text-slate-100 dark-text">{title}</h1>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-2">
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
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-red-500 flex items-center justify-center text-white font-bold"
                style={{ fontSize: '9px' }}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Notification panel — rendered in portal so it floats above everything */}
      {panelOpen && createPortal(
        <div
          ref={panelRef}
          style={{ top: panelPos.top, right: panelPos.right }}
          className="fixed z-50 w-80 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden"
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
                      'relative flex items-start gap-3 px-4 py-3 cursor-pointer transition-colors',
                      'border-l-2',
                      notifBorder[n.type],
                      n.read
                        ? 'opacity-60 hover:bg-slate-800/30'
                        : 'bg-slate-800/40 hover:bg-slate-800/70',
                    )}
                    onClick={() => handleNotifClick(n)}
                  >
                    {notifIcon[n.type]}
                    <div className="flex-1 min-w-0">
                      <p className={cn('text-xs font-semibold', n.read ? 'text-slate-400' : 'text-slate-100')}>
                        {n.title}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{n.message}</p>
                      <p className="text-xs text-slate-600 mt-1">{formatTimeAgo(n.time)}</p>
                    </div>
                    {/* Unread dot */}
                    {!n.read && (
                      <span className="h-2 w-2 rounded-full bg-blue-500 shrink-0 mt-1" />
                    )}
                    {/* Dismiss */}
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); dismiss(n.id) }}
                      className="shrink-0 p-0.5 rounded text-slate-600 hover:text-slate-300 transition-colors"
                      title="Dismiss"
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
    </>
  )
}
