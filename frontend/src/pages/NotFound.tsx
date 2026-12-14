import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'

export function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-32 text-center px-6">
      <div className="p-4 rounded-full bg-slate-800 mb-4">
        <Compass className="h-8 w-8 text-slate-400" />
      </div>
      <h2 className="text-lg font-semibold text-slate-100">Page not found</h2>
      <p className="text-sm text-slate-400 mt-1">The page you are looking for does not exist.</p>
      <Link to="/" className="mt-5 text-sm text-blue-400 hover:underline">
        Back to Overview
      </Link>
    </div>
  )
}
