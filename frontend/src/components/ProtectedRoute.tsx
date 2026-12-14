import { Navigate, useLocation } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { canAccess } from '@/lib/permissions'

type ProtectedRouteProps = {
  children: React.ReactNode
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <div className="h-12 w-12 mx-auto border-4 border-slate-700 border-t-blue-500 rounded-full animate-spin" />
          <p className="mt-4 text-slate-400">Loading...</p>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return <>{children}</>
}

// Wraps a page and blocks it when the signed-in role is not allowed.
export function RoleGuard({ path, children }: { path: string; children: React.ReactNode }) {
  const { user } = useAuth()

  if (!canAccess(user?.role, path)) {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-center px-6">
        <div className="p-4 rounded-full bg-red-900/30 mb-4">
          <ShieldAlert className="h-8 w-8 text-red-400" />
        </div>
        <h2 className="text-lg font-semibold text-slate-100">Access restricted</h2>
        <p className="text-sm text-slate-400 mt-1 max-w-sm">
          Your role ({user?.role}) does not have permission to view this page.
        </p>
        <Link to="/" className="mt-5 text-sm text-blue-400 hover:underline">
          Back to Overview
        </Link>
      </div>
    )
  }

  return <>{children}</>
}
