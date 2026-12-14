import { useState } from 'react'
import { TopBar } from '@/components/layout/TopBar'
import { Card, CardHeader, CardTitle, CardBody } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { useAuth } from '@/context/AuthContext'
import { ROLE_LABELS } from '@/lib/permissions'

export function Profile() {
  const { user, updateProfile, changePassword } = useAuth()
  const { success, error: showError } = useToast()

  const [name, setName] = useState(user?.name ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [nameError, setNameError] = useState('')

  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [pwErrors, setPwErrors] = useState<{ current?: string; next?: string; confirm?: string }>({})
  const [saving, setSaving] = useState(false)

  function saveProfile() {
    if (!name.trim()) {
      setNameError('Name is required')
      return
    }
    setNameError('')
    updateProfile({ name: name.trim(), phone: phone.trim() })
    success('Profile Updated', 'Your details were saved.')
  }

  async function savePassword() {
    const errs: typeof pwErrors = {}
    if (!current) errs.current = 'Enter your current password'
    if (next.length < 8) errs.next = 'Use at least 8 characters'
    if (next && next === current) errs.next = 'New password must differ from the current one'
    if (confirm !== next) errs.confirm = 'Passwords do not match'
    setPwErrors(errs)
    if (Object.keys(errs).length) return

    setSaving(true)
    try {
      await changePassword(current, next)
      success('Password Changed', 'Use your new password next time you sign in.')
      setCurrent('')
      setNext('')
      setConfirm('')
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not change password'
      if (msg.toLowerCase().includes('current')) setPwErrors({ current: msg })
      else showError('Password Change Failed', msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <TopBar title="My Profile" subtitle="Your account details and password" />
      <div className="p-6 space-y-6 max-w-2xl">
        <Card>
          <CardHeader><CardTitle>Account</CardTitle></CardHeader>
          <CardBody className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-blue-600 flex items-center justify-center text-xl font-bold text-white">
                {user?.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-100">{user?.name}</p>
                <p className="text-xs text-slate-400">{user?.email}</p>
                <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-xs bg-blue-900/30 text-blue-400">
                  {user ? ROLE_LABELS[user.role] : ''}
                </span>
              </div>
            </div>
            <Input label="Full Name" value={name} error={nameError} onChange={(e) => setName(e.target.value)} />
            <Input label="Email" value={user?.email ?? ''} disabled />
            <Input label="Phone" value={phone} placeholder="+91 ..." onChange={(e) => setPhone(e.target.value)} />
            <Button onClick={saveProfile}>Save Profile</Button>
          </CardBody>
        </Card>

        <Card>
          <CardHeader><CardTitle>Change Password</CardTitle></CardHeader>
          <CardBody className="space-y-4">
            <Input label="Current Password" type="password" value={current} error={pwErrors.current}
              onChange={(e) => setCurrent(e.target.value)} />
            <Input label="New Password" type="password" value={next} error={pwErrors.next}
              onChange={(e) => setNext(e.target.value)} />
            <Input label="Confirm New Password" type="password" value={confirm} error={pwErrors.confirm}
              onChange={(e) => setConfirm(e.target.value)} />
            <Button onClick={savePassword} disabled={saving}>
              {saving ? 'Saving...' : 'Update Password'}
            </Button>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
