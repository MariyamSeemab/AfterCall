import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  PhoneCall,
  Ticket,
  Clock,
  AlertTriangle,
  Users,
  UserCircle,
  BarChart3,
  Settings,
  ScrollText,
  Phone,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const navItems = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/calls', label: 'Calls & Recovery', icon: PhoneCall },
  { to: '/tickets', label: 'Tickets', icon: Ticket },
  { to: '/commitments', label: 'Commitments', icon: Clock },
  { to: '/escalations', label: 'Escalations', icon: AlertTriangle },
  { to: '/employees', label: 'Employees', icon: Users },
  { to: '/customers', label: 'Customers', icon: UserCircle },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/audit-log', label: 'Audit Log', icon: ScrollText },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function Sidebar() {
  return (
    <aside className="flex flex-col w-60 shrink-0 bg-slate-900 border-r border-slate-800 h-screen sticky top-0">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-5 py-5 border-b border-slate-800">
        <div className="p-1.5 rounded-lg bg-blue-600">
          <Phone className="h-4 w-4 text-white" />
        </div>
        <div>
          <span className="font-bold text-slate-100 tracking-tight">AFTERCALL</span>
          <p className="text-xs text-slate-500 leading-none mt-0.5">ABC Computer Care</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-4 px-3">
        <ul className="space-y-0.5">
          {navItems.map(({ to, label, icon: Icon, end }) => (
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
          <div className="h-7 w-7 rounded-full bg-blue-700 flex items-center justify-center text-xs font-bold text-white">
            R
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-200 truncate">Rajan Iyer</p>
            <p className="text-xs text-slate-500">Manager</p>
          </div>
        </div>
      </div>
    </aside>
  )
}
