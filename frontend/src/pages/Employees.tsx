import { useMemo, useState } from 'react'
import { Users, Plus, Download } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Modal } from '@/components/ui/Modal'
import { Input, Select } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { mockEmployees, mockTickets } from '@/lib/mockData'
import { downloadCsv, csvFilename } from '@/lib/csv'
import { useUrlFilters } from '@/lib/listState'
import { useAuth } from '@/context/AuthContext'
import { canAccess } from '@/lib/permissions'
import type { User, UserRole } from '@/types'

const roleColor: Record<string, string> = {
  admin:    'bg-purple-900/50 text-purple-400 border border-purple-700/40',
  manager:  'bg-blue-900/50 text-blue-400 border border-blue-700/40',
  employee: 'bg-slate-800 text-slate-300',
}

export function Employees() {
  const navigate = useNavigate()
  const { success, info } = useToast()
  const [employees, setEmployees] = useState<User[]>(mockEmployees)
  const { user: authUser } = useAuth()
  const filters = useUrlFilters()
  const search = filters.get('q')
  const roleFilter = filters.get('role', 'all')
  const activeFilter = filters.get('active', 'all')

  function openTicketCount(empId: number) {
    return mockTickets.filter(
      (t) => t.assigned_to?.id === empId && !['closed', 'customer_confirmed'].includes(t.status),
    ).length
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return employees.filter(
      (e) =>
        (!q ||
          e.name.toLowerCase().includes(q) ||
          e.email.toLowerCase().includes(q) ||
          e.skills.some((s) => s.toLowerCase().includes(q))) &&
        (roleFilter === 'all' || e.role === roleFilter) &&
        (activeFilter === 'all' || (activeFilter === 'active' ? e.active : !e.active)),
    )
  }, [employees, search, roleFilter, activeFilter])

  function exportCsv() {
    if (filtered.length === 0) {
      info('Nothing to export', 'No employees match the current filters.')
      return
    }
    downloadCsv(
      csvFilename('employees'),
      ['Name', 'Email', 'Role', 'Status', 'Skills', 'Open Tickets'],
      filtered.map((e) => [
        e.name, e.email, e.role, e.active ? 'Active' : 'Inactive',
        e.skills.join('; '), openTicketCount(e.id),
      ]),
    )
    success('Export Ready', `${filtered.length} employee${filtered.length === 1 ? '' : 's'} exported.`)
  }
  const [addOpen, setAddOpen] = useState(false)
  const [editEmp, setEditEmp] = useState<User | null>(null)

  // Add form state
  const [newName,  setNewName]  = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newRole,  setNewRole]  = useState<UserRole>('employee')
  const [newSkills, setNewSkills] = useState('')

  function handleAdd() {
    if (!newName.trim() || !newEmail.trim()) return
    const emp: User = {
      id: Date.now(), business_id: 1,
      name: newName.trim(), email: newEmail.trim(),
      role: newRole, active: true,
      skills: newSkills.split(',').map((s) => s.trim()).filter(Boolean),
    }
    setEmployees((prev) => [...prev, emp])
    setAddOpen(false); setNewName(''); setNewEmail(''); setNewSkills(''); setNewRole('employee')
    success('Employee Added', `${emp.name} has been added to the team.`)
  }

  function toggleActive(id: number) {
    setEmployees((prev) => prev.map((e) => e.id === id ? { ...e, active: !e.active } : e))
    const emp = employees.find((e) => e.id === id)
    info(emp?.active ? 'Employee Deactivated' : 'Employee Activated', emp?.name)
  }

  return (
    <div>
      <TopBar title="Employees" subtitle="Team members, skills, and ticket workload" />
      <div className="p-6 space-y-5">

        <div className="flex gap-3 flex-wrap items-end">
          <Input
            className="flex-1 min-w-48"
            placeholder="Search by name, email, or skill…"
            value={search}
            onChange={(e) => filters.set('q', e.target.value)}
          />
          <Select value={roleFilter} onChange={(e) => filters.set('role', e.target.value)}>
            <option value="all">All roles</option>
            <option value="admin">Admin</option>
            <option value="manager">Manager</option>
            <option value="employee">Employee</option>
          </Select>
          <Select value={activeFilter} onChange={(e) => filters.set('active', e.target.value)}>
            <option value="all">Active and inactive</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{filtered.length} employee{filtered.length === 1 ? '' : 's'}</span>
            {filters.hasAny && (
              <button type="button" onClick={filters.clear} className="text-blue-400 hover:underline">
                Clear all filters
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={exportCsv}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
            <Button requiresEdit size="sm" variant="primary" onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4" /> Add Employee
            </Button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title={employees.length === 0 ? 'No employees configured' : 'No employees match'}
            description={employees.length === 0 ? undefined : 'Try changing or clearing the filters.'}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((emp) => {
              const assigned = openTicketCount(emp.id)

              return (
                <Card key={emp.id} className="p-5">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-slate-700 flex items-center justify-center font-bold text-slate-200 text-lg shrink-0">
                        {emp.name[0]}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-100">{emp.name}</p>
                        <p className="text-xs text-slate-500">{emp.email}</p>
                      </div>
                    </div>
                    <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium capitalize ${roleColor[emp.role]}`}>
                      {emp.role}
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${emp.active ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                    <span className="text-xs text-slate-400">{emp.active ? 'Active' : 'Inactive'}</span>
                    <span className="ml-auto text-xs text-slate-400">{assigned} open ticket{assigned !== 1 ? 's' : ''}</span>
                  </div>

                  {emp.skills.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {emp.skills.map((s) => (
                        <span key={s} className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 font-mono">{s}</span>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 flex gap-2">
                    {canAccess(authUser?.role, '/tickets') && (
                      <Button
                        size="sm" variant="outline" className="flex-1"
                        onClick={() => navigate(`/tickets?assignee=${emp.id}`)}
                      >
                        View Tickets
                      </Button>
                    )}
                    <Button
                      requiresEdit size="sm" variant="ghost"
                      onClick={() => toggleActive(emp.id)}
                    >
                      {emp.active ? 'Deactivate' : 'Activate'}
                    </Button>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      {/* Add employee modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Employee" size="md">
        <div className="space-y-4">
          <Input label="Full name" placeholder="e.g. Priya Shah" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <Input label="Email" type="email" placeholder="employee@example.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
          <Select label="Role" value={newRole} onChange={(e) => setNewRole(e.target.value as UserRole)}>
            <option value="employee">Employee</option>
            <option value="manager">Manager</option>
            <option value="admin">Admin</option>
          </Select>
          <Input
            label="Skills (comma-separated)"
            placeholder="e.g. software, networking, os_support"
            value={newSkills}
            onChange={(e) => setNewSkills(e.target.value)}
          />
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!newName.trim() || !newEmail.trim()} onClick={handleAdd}>
              Add Employee
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
