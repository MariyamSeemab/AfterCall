import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  PhoneCall,
  PhoneForwarded,
  Ticket,
  Clock,
  AlertTriangle,
  Users,
  UserCircle,
  BarChart3,
  Settings,
  ScrollText,
  Phone,
  LogOut,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/context/AuthContext'
import { useBusiness } from '@/lib/data/hooks'
import { canAccess, ROLE_LABELS } from '@/lib/permissions'
import type { Role } from '@/lib/permissions'

const navItems = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/calls', label: 'Calls', icon: PhoneCall },
  { to: '/recovery', label: 'Recovery Queue', icon: PhoneForwarded },
  { to: '/tickets', label: 'Tickets', icon: Ticket },
  { to: '/commitments', label: 'Commitments', icon: Clock },
  { to: '/escalations', label: 'Escalations', icon: AlertTriangle },
  { to: '/employees', label: 'Employees', icon: Users },
  { to: '/customers', label: 'Customers', icon: UserCircle },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/audit-log', label: 'Audit Log', icon: ScrollText },
  { to: '/settings', label: 'Settings', icon: Settings },
]

// The first sidebar entry matches the title of that role's dashboard.
const HOME_LABEL: Record<Role, string> = {
  admin: 'Admin Console',
  manager: 'Overview',
  supervisor: 'Supervisor Desk',
  agent: 'My Workload',
  viewer: 'Overview',
}

export function Sidebar() {
  const { user, logout } = useAuth()
  const { data: business } = useBusiness()
  const navigate = useNavigate()
  const visibleItems = navItems
    .filter((i) => canAccess(user?.role, i.to))
    .map((i) => (i.to === '/' && user ? { ...i, label: HOME_LABEL[user.role] } : i))

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <aside className="flex flex-col w-60 shrink-0 bg-slate-900 border-r border-slate-800 h-screen sticky top-0">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-5 py-5 border-b border-slate-800">
        <div className="p-1.5 rounded-lg bg-blue-600">
          <Phone className="h-4 w-4 text-white" />
        </div>
        <div>
          <span className="font-bold text-slate-100 tracking-tight">AFTERCALL</span>
          <p className="text-xs text-slate-500 leading-none mt-0.5">{business?.name ?? ' '}</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-4 px-3">
        <ul className="space-y-0.5">
          {visibleItems.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors',
                    isActive
                      ? 'bg-blue-600/20 text-blue-400 font-medium'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {/* Footer */}
      <div className="px-5 py-4 border-t border-slate-800">
        <div className="flex items-center gap-2.5">
          <NavLink
            to="/profile"
            className="flex items-center gap-2.5 min-w-0 flex-1 hover:opacity-80"
          >
            <div className="h-7 w-7 shrink-0 rounded-full bg-blue-700 flex items-center justify-center text-xs font-bold text-white">
              {user?.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-200 truncate">{user?.name}</p>
              <p className="text-xs text-slate-500">{user ? ROLE_LABELS[user.role] : ''}</p>
            </div>
          </NavLink>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-slate-800 transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  )
}
