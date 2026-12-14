import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import { ProtectedRoute, RoleGuard } from '@/components/ProtectedRoute'
import { AppLayout } from '@/components/layout/AppLayout'
import { Login } from '@/pages/Login'
import { NotFound } from '@/pages/NotFound'

// Pages are loaded on demand to keep the first download small.
const Dashboard = lazy(() => import('@/pages/Dashboard').then((m) => ({ default: m.Dashboard })))
const Calls = lazy(() => import('@/pages/Calls').then((m) => ({ default: m.Calls })))
const Recovery = lazy(() => import('@/pages/Recovery').then((m) => ({ default: m.Recovery })))
const Tickets = lazy(() => import('@/pages/Tickets').then((m) => ({ default: m.Tickets })))
const TicketDetail = lazy(() => import('@/pages/TicketDetail').then((m) => ({ default: m.TicketDetail })))
const Commitments = lazy(() => import('@/pages/Commitments').then((m) => ({ default: m.Commitments })))
const Escalations = lazy(() => import('@/pages/Escalations').then((m) => ({ default: m.Escalations })))
const Employees = lazy(() => import('@/pages/Employees').then((m) => ({ default: m.Employees })))
const Customers = lazy(() => import('@/pages/Customers').then((m) => ({ default: m.Customers })))
const Analytics = lazy(() => import('@/pages/Analytics').then((m) => ({ default: m.Analytics })))
const AuditLog = lazy(() => import('@/pages/AuditLog').then((m) => ({ default: m.AuditLog })))
const Settings = lazy(() => import('@/pages/Settings').then((m) => ({ default: m.Settings })))
const Profile = lazy(() => import('@/pages/Profile').then((m) => ({ default: m.Profile })))

function PageLoader() {
  return (
    <div className="flex items-center justify-center py-32">
      <div className="h-8 w-8 border-4 border-slate-700 border-t-blue-500 rounded-full animate-spin" />
    </div>
  )
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<Login />} />

        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="calls" element={<RoleGuard path="/calls"><Calls /></RoleGuard>} />
          <Route path="recovery" element={<RoleGuard path="/recovery"><Recovery /></RoleGuard>} />
          <Route path="tickets" element={<RoleGuard path="/tickets"><Tickets /></RoleGuard>} />
          <Route path="tickets/:id" element={<RoleGuard path="/tickets"><TicketDetail /></RoleGuard>} />
          <Route path="commitments" element={<RoleGuard path="/commitments"><Commitments /></RoleGuard>} />
          <Route path="escalations" element={<RoleGuard path="/escalations"><Escalations /></RoleGuard>} />
          <Route path="employees" element={<RoleGuard path="/employees"><Employees /></RoleGuard>} />
          <Route path="customers" element={<RoleGuard path="/customers"><Customers /></RoleGuard>} />
          <Route path="analytics" element={<RoleGuard path="/analytics"><Analytics /></RoleGuard>} />
          <Route path="audit-log" element={<RoleGuard path="/audit-log"><AuditLog /></RoleGuard>} />
          <Route path="settings" element={<RoleGuard path="/settings"><Settings /></RoleGuard>} />
          <Route path="profile" element={<Profile />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
