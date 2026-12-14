import { cn } from '@/lib/utils'
import type { ButtonHTMLAttributes } from 'react'
import { useAuth } from '@/context/AuthContext'
import { canEdit, can } from '@/lib/permissions'
import type { Action } from '@/lib/permissions'

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline'
type ButtonSize = 'sm' | 'md' | 'lg'

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-blue-600 hover:bg-blue-500 text-white border border-blue-500',
  secondary: 'bg-slate-700 hover:bg-slate-600 text-slate-100 border border-slate-600',
  danger: 'bg-red-700 hover:bg-red-600 text-white border border-red-600',
  ghost: 'bg-transparent hover:bg-slate-800 text-slate-300 border border-transparent',
  outline: 'bg-transparent hover:bg-slate-800 text-slate-300 border border-slate-600',
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm',
  lg: 'px-5 py-2.5 text-base',
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  /** Disables the button for read-only roles (viewer). */
  requiresEdit?: boolean
  /** Disables the button unless the signed-in role may perform this specific action. */
  requires?: Action
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  requiresEdit = false,
  requires,
  className,
  disabled,
  type = 'button',
  title,
  ...rest
}: ButtonProps) {
  const { user } = useAuth()
  const readOnly =
    (requiresEdit && !canEdit(user?.role)) || (requires !== undefined && !can(user?.role, requires))
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium',
        'transition-colors duration-150 cursor-pointer',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      disabled={disabled || loading || readOnly}
      title={readOnly ? 'Your role does not allow this action' : title}
      {...rest}
    >
      {loading && (
        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
        </svg>
      )}
      {children}
    </button>
  )
}
