import { useState } from 'react'
import { TopBar } from '@/components/layout/TopBar'
import { Card, CardHeader, CardTitle, CardBody } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'

type Days = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun'
const ALL_DAYS: Days[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function Settings() {
  const { success } = useToast()

  // Business profile
  const [bizName,   setBizName]   = useState('ABC Computer Care')
  const [timezone,  setTimezone]  = useState('Asia/Kolkata')

  // Business hours
  const [openTime,  setOpenTime]  = useState('09:00')
  const [closeTime, setCloseTime] = useState('18:00')
  const [activeDays, setActiveDays] = useState<Days[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])

  // Callback policy
  const [maxAttempts, setMaxAttempts] = useState('3')
  const [attemptDelay, setAttemptDelay] = useState('30')
  const [deferOutsideHours, setDeferOutsideHours] = useState(true)

  // Escalation policy
  const [reminderMins, setReminderMins] = useState('30')
  const [managerMins,  setManagerMins]  = useState('15')

  function toggleDay(d: Days) {
    setActiveDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
    )
  }

  return (
    <div>
      <TopBar title="Settings" subtitle="Business configuration, policies, and templates" />
      <div className="p-6 space-y-6 max-w-2xl">

        {/* Business profile */}
        <Card>
          <CardHeader><CardTitle>Business Profile</CardTitle></CardHeader>
          <CardBody className="space-y-4">
            <Input
              label="Business Name"
              value={bizName}
              onChange={(e) => setBizName(e.target.value)}
            />
            <Input
              label="Twilio Phone Number"
              defaultValue="+91XXXXXXXXXX"
              disabled
            />
            <Select
              label="Timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST, UTC+5:30)</option>
              <option value="UTC">UTC</option>
              <option value="America/New_York">America/New_York (ET)</option>
              <option value="Europe/London">Europe/London (GMT)</option>
            </Select>
            <Button onClick={() => success('Profile Saved', `Business name set to "${bizName}".`)}>
              Save Profile
            </Button>
          </CardBody>
        </Card>

        {/* Business hours */}
        <Card>
          <CardHeader><CardTitle>Business Hours</CardTitle></CardHeader>
          <CardBody className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input label="Open Time" type="time" value={openTime} onChange={(e) => setOpenTime(e.target.value)} />
              <Input label="Close Time" type="time" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} />
            </div>
            <div>
              <p className="text-xs text-slate-400 font-medium mb-2">Working Days</p>
              <div className="flex flex-wrap gap-2">
                {ALL_DAYS.map((d) => (
                  <button
                    key={d}
                    onClick={() => toggleDay(d)}
                    className={`px-3 py-1 text-xs rounded-full font-medium transition-colors ${
                      activeDays.includes(d)
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
            <Button onClick={() => success('Hours Saved', `${openTime}–${closeTime}, ${activeDays.join(', ')}`)}>
              Save Hours
            </Button>
          </CardBody>
        </Card>

        {/* Callback policy */}
        <Card>
          <CardHeader><CardTitle>Callback Policy</CardTitle></CardHeader>
          <CardBody className="space-y-4">
            <Input
              label="Max callback attempts"
              type="number"
              min={1} max={10}
              value={maxAttempts}
              onChange={(e) => setMaxAttempts(e.target.value)}
            />
            <Input
              label="Delay between attempts (minutes)"
              type="number"
              min={5}
              value={attemptDelay}
              onChange={(e) => setAttemptDelay(e.target.value)}
            />
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={deferOutsideHours}
                onChange={(e) => setDeferOutsideHours(e.target.checked)}
                className="h-4 w-4 rounded bg-slate-800 border-slate-600 accent-blue-500"
              />
              <span className="text-sm text-slate-300">Defer callbacks outside business hours</span>
            </label>
            <Button onClick={() => success('Callback Policy Saved', `Max ${maxAttempts} attempts, ${attemptDelay} min apart.`)}>
              Save Policy
            </Button>
          </CardBody>
        </Card>

        {/* Escalation policy */}
        <Card>
          <CardHeader><CardTitle>Escalation Policy</CardTitle></CardHeader>
          <CardBody className="space-y-4">
            <Input
              label="Reminder before due time (minutes)"
              type="number"
              min={5}
              value={reminderMins}
              onChange={(e) => setReminderMins(e.target.value)}
            />
            <Input
              label="Notify manager after overdue (minutes)"
              type="number"
              min={1}
              value={managerMins}
              onChange={(e) => setManagerMins(e.target.value)}
            />
            <Button onClick={() => success('Escalation Policy Saved', `Reminder at ${reminderMins} min, manager at ${managerMins} min overdue.`)}>
              Save Policy
            </Button>
          </CardBody>
        </Card>

        <p className="text-xs text-slate-600">
          Policy changes apply to future events only. Existing scheduled callbacks are not affected.
        </p>
      </div>
    </div>
  )
}
