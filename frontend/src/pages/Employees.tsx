import { useState } from 'react'
import { Users, Plus, Download } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { SkeletonBlock } from '@/components/ui/Skeleton'
import { Modal } from '@/components/ui/Modal'
import { Input, Select } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { useCreateEmployee, useEmployees, useExport, useSetEmployeeActive } from '@/lib/data/hooks'
import type { EmployeeQuery } from '@/lib/data/types'
import { downloadCsv, csvFilename } from '@/lib/csv'
import { useUrlFilters } from '@/lib/listState'
import { useAuth } from '@/context/AuthContext'
import { canAccess } from '@/lib/permissions'
import type { EmployeeRow } from '@/lib/data/types'
import type { UserRole } from '@/types'

const roleColor: Record<string, string> = {
  admin:    'bg-purple-900/50 text-purple-400 border border-purple-700/40',
  manager:  'bg-blue-900/50 text-blue-400 border border-blue-700/40',
  employee: 'bg-slate-800 text-slate-300',
}

export function Employees() {
  const navigate = useNavigate()
  const { success, info, error: showError } = useToast()
  const { user: authUser } = useAuth()
  const exporter = useExport()
  const filters = useUrlFilters()
  const search = filters.get('q')
  const roleFilter = filters.get('role', 'all')
  const activeFilter = filters.get('active', 'all')

  const params: EmployeeQuery = {
    q: search || undefined,
    role: roleFilter === 'all' ? undefined : roleFilter,
    active: activeFilter === 'all' ? undefined : activeFilter,
  }
  const query = useEmployees(params)
  const create = useCreateEmployee()
  const setActive = useSetEmployeeActive()
  const employees: EmployeeRow[] = query.data?.items ?? []

  const [addOpen, setAddOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newRole, setNewRole] = useState<UserRole>('employee')
  const [newSkills, setNewSkills] = useState('')

  async function exportCsv() {
    try {
      const all = await exporter.employees(params)
      if (all.length === 0) {
        info('Nothing to export', 'No employees match the current filters.')
        return
      }
      downloadCsv(
        csvFilename('employees'),
        ['Name', 'Email', 'Role', 'Status', 'Skills', 'Open Tickets'],
        all.map((e) => [e.name, e.email, e.role, e.active ? 'Active' : 'Inactive', e.skills.join('; '), e.open_tickets]),
      )
      success('Export Ready', `${all.length} employee${all.length === 1 ? '' : 's'} exported.`)
    } catch (e) {
      showError('Export failed', e instanceof Error ? e.message : undefined)
    }
  }

  async function handleAdd() {
    try {
      const created = await create.mutateAsync({
        name: newName,
        email: newEmail,
        role: newRole,
        skills: newSkills.split(',').map((s) => s.trim()).filter(Boolean),
      })
      setAddOpen(false)
      setNewName(''); setNewEmail(''); setNewSkills(''); setNewRole('employee')
      success('Employee Added', `${created.name} has been added to the team.`)
    } catch (e) {
      showError('Could not add employee', e instanceof Error ? e.message : undefined)
    }
  }

  async function toggleActive(emp: EmployeeRow) {
    try {
      await setActive.mutateAsync({ id: emp.id, active: !emp.active })
      info(emp.active ? 'Employee Deactivated' : 'Employee Activated', emp.name)
    } catch (e) {
      showError('Action failed', e instanceof Error ? e.message : undefined)
    }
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
          <Select aria-label="Filter by role" value={roleFilter} onChange={(e) => filters.set('role', e.target.value)}>
            <option value="all">All roles</option>
            <option value="admin">Admin</option>
            <option value="manager">Manager</option>
            <option value="employee">Employee</option>
          </Select>
          <Select aria-label="Filter by activity" value={activeFilter} onChange={(e) => filters.set('active', e.target.value)}>
            <option value="all">Active and inactive</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{employees.length} employee{employees.length === 1 ? '' : 's'}</span>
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
            <Button requires="employee.manage" size="sm" variant="primary" onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4" /> Add Employee
            </Button>
          </div>
        </div>

        {query.isError ? (
          <Card><ErrorState error={query.error} onRetry={() => query.refetch()} /></Card>
        ) : query.isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <SkeletonBlock className="h-40" /><SkeletonBlock className="h-40" /><SkeletonBlock className="h-40" />
          </div>
        ) : employees.length === 0 ? (
          <EmptyState
            icon={Users}
            title={filters.hasAny ? 'No employees match' : 'No employees configured'}
            description={filters.hasAny ? 'Try changing or clearing the filters.' : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {employees.map((emp) => (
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
                  <span className="ml-auto text-xs text-slate-400">
                    {emp.open_tickets} open ticket{emp.open_tickets !== 1 ? 's' : ''}
                  </span>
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
                    requires="employee.manage" size="sm" variant="ghost"
                    onClick={() => toggleActive(emp)}
                    disabled={setActive.isPending}
                  >
                    {emp.active ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              </Card>
            ))}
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
            <Button variant="ghost" onClick={() => setAddOpen(false)} disabled={create.isPending}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!newName.trim() || !newEmail.trim()}
              onClick={handleAdd}
              loading={create.isPending}
            >
              Add Employee
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
