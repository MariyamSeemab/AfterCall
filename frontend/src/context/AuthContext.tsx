import { createContext, useContext, useState, useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { Role } from '@/lib/permissions'

export type User = {
  id: string
  email: string
  name: string
  role: Role
  phone?: string
  /** Links this login to a row in the employee data, so "my tickets" can be worked out. */
  employeeId?: number
}

export type AuthContextValue = {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (email: string, password: string, remember?: boolean) => Promise<void>
  logout: () => void
  updateProfile: (changes: Partial<Pick<User, 'name' | 'phone'>>) => void
  changePassword: (current: string, next: string) => Promise<void>
}

type MockAccount = User & { password: string }

// Demo accounts. Replace with a call to the backend auth endpoint when it exists.
const MOCK_ACCOUNTS: MockAccount[] = [
  { id: '1', email: 'admin@aftercall.com',      password: 'password123', name: 'Rajan Iyer',   role: 'admin' },
  { id: '2', email: 'manager@aftercall.com',    password: 'password123', name: 'Meera Nair',   role: 'manager' },
  { id: '3', email: 'supervisor@aftercall.com', password: 'password123', name: 'Arjun Mehta',  role: 'supervisor' },
  { id: '4', email: 'agent@aftercall.com',      password: 'password123', name: 'Asha Krishnan', role: 'agent', employeeId: 1 },
  { id: '5', email: 'viewer@aftercall.com',     password: 'password123', name: 'Sam Viewer',   role: 'viewer' },
]

const USER_KEY = 'aftercall_user'
const TOKEN_KEY = 'aftercall_token'
const PASSWORDS_KEY = 'aftercall_passwords'

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function readStore(): Storage | null {
  if (localStorage.getItem(TOKEN_KEY)) return localStorage
  if (sessionStorage.getItem(TOKEN_KEY)) return sessionStorage
  return null
}

function clearSession() {
  for (const s of [localStorage, sessionStorage]) {
    s.removeItem(USER_KEY)
    s.removeItem(TOKEN_KEY)
  }
}

function getPasswordOverrides(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(PASSWORDS_KEY) ?? '{}')
  } catch {
    return {}
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const queryClient = useQueryClient()

  // Restore session on mount
  useEffect(() => {
    const store = readStore()
    const stored = store?.getItem(USER_KEY)
    if (stored) {
      try {
        const parsed: User = JSON.parse(stored)
        // Re-apply the account record so older sessions pick up newer fields (e.g. employeeId).
        const account = MOCK_ACCOUNTS.find((a) => a.id === parsed.id)
        if (account) {
          const { password: _pw, ...profile } = account
          const saved = localStorage.getItem(`aftercall_profile_${profile.id}`)
          setUser({ ...profile, ...(saved ? JSON.parse(saved) : {}) })
        } else {
          setUser(parsed)
        }
      } catch {
        clearSession()
      }
    }
    setIsLoading(false)
  }, [])

  async function login(email: string, password: string, remember = true) {
    await new Promise((r) => setTimeout(r, 400))

    const normalized = email.trim().toLowerCase()
    const account = MOCK_ACCOUNTS.find((a) => a.email === normalized)
    const expected = account ? (getPasswordOverrides()[account.id] ?? account.password) : null

    if (!account || expected !== password) {
      throw new Error('Incorrect email or password')
    }

    const { password: _pw, ...profile } = account
    const saved = localStorage.getItem(`aftercall_profile_${profile.id}`)
    const finalUser: User = saved ? { ...profile, ...JSON.parse(saved) } : profile

    clearSession()
    const store = remember ? localStorage : sessionStorage
    store.setItem(USER_KEY, JSON.stringify(finalUser))
    store.setItem(TOKEN_KEY, `mock_token_${Date.now()}`)
    // Drop everything cached for the previous user before showing the next one's data.
    queryClient.clear()
    setUser(finalUser)
  }

  function logout() {
    clearSession()
    setUser(null)
    queryClient.clear()
  }

  function updateProfile(changes: Partial<Pick<User, 'name' | 'phone'>>) {
    if (!user) return
    const next = { ...user, ...changes }
    setUser(next)
    const store = readStore() ?? localStorage
    store.setItem(USER_KEY, JSON.stringify(next))
    localStorage.setItem(
      `aftercall_profile_${user.id}`,
      JSON.stringify({ name: next.name, phone: next.phone }),
    )
  }

  async function changePassword(current: string, next: string) {
    if (!user) throw new Error('Not signed in')
    await new Promise((r) => setTimeout(r, 300))
    const account = MOCK_ACCOUNTS.find((a) => a.id === user.id)
    const overrides = getPasswordOverrides()
    const expected = overrides[user.id] ?? account?.password
    if (current !== expected) throw new Error('Current password is incorrect')
    overrides[user.id] = next
    localStorage.setItem(PASSWORDS_KEY, JSON.stringify(overrides))
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: user !== null,
        isLoading,
        login,
        logout,
        updateProfile,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
