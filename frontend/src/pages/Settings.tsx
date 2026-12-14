import { useState } from 'react'
import { TopBar } from '@/components/layout/TopBar'
import { Card, CardHeader, CardTitle, CardBody } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { mockEmployees } from '@/lib/mockData'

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
  const [seniorMins,   setSeniorMins]   = useState('60')
  const seniorCandidates = mockEmployees.filter((e) => e.role !== 'employee' && e.active)
  const [seniorOwner,  setSeniorOwner]  = useState(String(seniorCandidates[0]?.id ?? ''))
  const [opsHead,      setOpsHead]      = useState(String(seniorCandidates[0]?.id ?? ''))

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
            <div className="rounded-lg border border-slate-800 p-3 space-y-3">
              <p className="text-xs font-semibold text-slate-300">Level 1: assigned agent</p>
              <Input
                label="Reminder before due time (minutes)"
                type="number"
                min={5}
                value={reminderMins}
                onChange={(e) => setReminderMins(e.target.value)}
              />
              <p className="text-xs text-slate-500">
                Also sent when the callback is missed or the ticket becomes overdue.
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 p-3 space-y-3">
              <p className="text-xs font-semibold text-slate-300">Level 2: support manager</p>
              <Input
                label="Notify manager after overdue (minutes)"
                type="number"
                min={1}
                value={managerMins}
                onChange={(e) => setManagerMins(e.target.value)}
              />
              <p className="text-xs text-slate-500">
                Also triggered when the agent cannot resolve the issue in time or the customer complains again.
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 p-3 space-y-3">
              <p className="text-xs font-semibold text-slate-300">Level 3: senior support manager / operations head</p>
              <Input
                label="Escalate to senior management if Level 2 is unresolved after (minutes)"
                type="number"
                min={1}
                value={seniorMins}
                onChange={(e) => setSeniorMins(e.target.value)}
              />
              <Select
                label="Level 3 escalation owner"
                value={seniorOwner}
                onChange={(e) => setSeniorOwner(e.target.value)}
              >
                {seniorCandidates.map((e) => (
                  <option key={e.id} value={e.id}>{e.name} ({e.role})</option>
                ))}
              </Select>
              <Select
                label="Operations head (fallback if the owner is unavailable)"
                value={opsHead}
                onChange={(e) => setOpsHead(e.target.value)}
              >
                {seniorCandidates.map((e) => (
                  <option key={e.id} value={e.id}>{e.name} ({e.role})</option>
                ))}
              </Select>
              <p className="text-xs text-slate-500">
                If the owner is inactive or unavailable, Level 3 goes to the operations head, then to an active
                system admin. If nobody is available, the escalation stays open as UNASSIGNED_CRITICAL and every
                configured senior contact is notified. Each fallback is logged, and an escalation is never dropped.
              </p>
              <p className="text-xs text-slate-500">
                Level 3 raises the ticket to high priority and alerts the owner with the full history.
                Escalated tickets are never closed automatically; they stay open until the customer confirms.
              </p>
            </div>

            <Button
              onClick={() => {
                const owner = mockEmployees.find((e) => String(e.id) === seniorOwner)?.name ?? 'owner'
                success(
                  'Escalation Policy Saved',
                  `Reminder ${reminderMins} min before due, manager ${managerMins} min overdue, ${owner} after ${seniorMins} min.`,
                )
              }}
            >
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
