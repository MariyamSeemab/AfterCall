import { useState } from 'react'
import { useNavigate, useLocation, Navigate } from 'react-router-dom'
import { Phone, AlertCircle, Loader } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/utils'

export function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, isLoading, isAuthenticated } = useAuth()
  const { error: showError } = useToast()
  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [isSubmitting, setIsSubmitting] = useState(false)

  function validateForm() {
    const newErrors: typeof errors = {}

    if (!email.trim()) {
      newErrors.email = 'Email is required'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      newErrors.email = 'Enter a valid email'
    }

    if (!password) {
      newErrors.password = 'Password is required'
    } else if (password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    
    if (!validateForm()) return

    setIsSubmitting(true)
    try {
      await login(email, password, remember)
      navigate(redirectTo, { replace: true })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login failed'
      showError('Login Failed', message)
      setPassword('')
    } finally {
      setIsSubmitting(false)
    }
  }

  const isDisabled = isSubmitting || isLoading

  if (isAuthenticated && !isSubmitting) return <Navigate to={redirectTo} replace />

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-950 to-black flex items-center justify-center p-4">
      {/* Background decoration */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl" />
      </div>

      {/* Login card */}
      <div className="relative w-full max-w-md">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-8">
          {/* Logo */}
          <div className="flex justify-center mb-8">
            <div className="p-3 rounded-xl bg-blue-600">
              <Phone className="h-6 w-6 text-white" />
            </div>
          </div>

          {/* Title */}
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-slate-100 mb-2">AFTERCALL</h1>
            <p className="text-sm text-slate-400">Missed Call Recovery Platform</p>
          </div>

          {/* Form */}
          <form onSubmit={handleLogin} className="space-y-5">
            {/* Email */}
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-slate-200 mb-2">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? 'login-email-error' : undefined}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  if (errors.email) setErrors({ ...errors, email: undefined })
                }}
                disabled={isDisabled}
                placeholder="you@company.com"
                className={cn(
                  'w-full px-4 py-2.5 rounded-lg border transition-colors',
                  'bg-slate-800 text-slate-100 placeholder-slate-500',
                  errors.email
                    ? 'border-red-500 focus:border-red-500 focus:ring-1 focus:ring-red-500/50'
                    : 'border-slate-700 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/50',
                  isDisabled && 'opacity-50 cursor-not-allowed',
                )}
              />
              {errors.email && (
                <p id="login-email-error" role="alert" className="mt-1.5 text-xs text-red-400 flex items-center gap-1">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {errors.email}
                </p>
              )}
            </div>

            {/* Password */}
            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-slate-200 mb-2">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                aria-invalid={errors.password ? true : undefined}
                aria-describedby={errors.password ? 'login-password-error' : undefined}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  if (errors.password) setErrors({ ...errors, password: undefined })
                }}
                disabled={isDisabled}
                placeholder="••••••••"
                className={cn(
                  'w-full px-4 py-2.5 rounded-lg border transition-colors',
                  'bg-slate-800 text-slate-100 placeholder-slate-500',
                  errors.password
                    ? 'border-red-500 focus:border-red-500 focus:ring-1 focus:ring-red-500/50'
                    : 'border-slate-700 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/50',
                  isDisabled && 'opacity-50 cursor-not-allowed',
                )}
              />
              {errors.password && (
                <p id="login-password-error" role="alert" className="mt-1.5 text-xs text-red-400 flex items-center gap-1">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {errors.password}
                </p>
              )}
            </div>

            {/* Remember me */}
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                disabled={isDisabled}
                className="h-4 w-4 rounded border-slate-600 bg-slate-800 accent-blue-500 cursor-pointer"
              />
              <span className="text-sm text-slate-400">Remember me</span>
            </label>

            {/* Submit button */}
            <button
              type="submit"
              disabled={isDisabled}
              className={cn(
                'w-full py-2.5 rounded-lg font-medium transition-all duration-200',
                'flex items-center justify-center gap-2',
                isDisabled
                  ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-700 active:scale-95',
              )}
            >
              {isSubmitting || isLoading ? (
                <>
                  <Loader className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          {/* Demo credentials hint */}
          <div className="mt-6 p-3 bg-blue-900/30 border border-blue-800 rounded-lg">
            <p className="text-xs text-blue-300 leading-relaxed">
              <span className="font-medium">Demo accounts</span> (password <code className="bg-slate-800 px-1 rounded">password123</code>):
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['admin', 'manager', 'supervisor', 'agent', 'viewer'].map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => { setEmail(`${r}@aftercall.com`); setPassword('password123'); setErrors({}) }}
                  className="px-2 py-0.5 rounded-full text-xs bg-slate-800 text-blue-300 hover:bg-slate-700 capitalize"
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Footer */}
          <p className="mt-6 text-center text-xs text-slate-500">
            © 2026 AFTERCALL. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  )
}
