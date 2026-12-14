/**
 * Seed / demo data for ABC Computer Care.
 * All names, numbers, and ticket references are fictional.
 * Label these clearly in the UI when displayed.
 */

import type {
  Call,
  Ticket,
  Commitment,
  Escalation,
  User,
  Customer,
  DashboardSummary,
  AuditLogEntry,
  FollowUpAttempt,
  CallTranscript,
  RecoveryQueueItem,
} from '../types'

export const DEMO_LABEL = '⚠ Demo data – simulated for hackathon purposes'

export const mockCustomers: Customer[] = [
  { id: 1, business_id: 1, name: 'Rahul Sharma', phone_e164: '+919876543210', preferred_language: 'en' },
  { id: 2, business_id: 1, name: 'Priya Mehta', phone_e164: '+919812345678', preferred_language: 'en' },
  { id: 3, business_id: 1, name: 'Arjun Nair', phone_e164: '+919898765432', preferred_language: 'en' },
]

export const mockEmployees: User[] = [
  { id: 1, business_id: 1, name: 'Asha Krishnan', email: 'asha@abccare.demo', role: 'employee', active: true, skills: ['hardware', 'printer', 'networking'] },
  { id: 2, business_id: 1, name: 'Vikram Singh', email: 'vikram@abccare.demo', role: 'employee', active: true, skills: ['software', 'os_support', 'virus_removal'] },
  { id: 3, business_id: 1, name: 'Neha Patil', email: 'neha@abccare.demo', role: 'employee', active: true, skills: ['general', 'data_recovery'] },
  { id: 4, business_id: 1, name: 'Rajan Iyer', email: 'rajan@abccare.demo', role: 'manager', active: true, skills: [] },
]

export const mockCalls: Call[] = [
  {
    id: 1, business_id: 1, customer_id: 1,
    customer_name: 'Rahul Sharma', customer_phone: '+919876543210',
    provider_call_sid: 'CA_demo_001',
    direction: 'inbound', outcome: 'no_answer',
    started_at: new Date(Date.now() - 3_600_000).toISOString(),
    ended_at: new Date(Date.now() - 3_540_000).toISOString(),
    recovery_status: 'recovered', ticket_id: 1,
  },
  {
    id: 2, business_id: 1, customer_id: 2,
    customer_name: 'Priya Mehta', customer_phone: '+919812345678',
    provider_call_sid: 'CA_demo_002',
    direction: 'inbound', outcome: 'no_answer',
    started_at: new Date(Date.now() - 7_200_000).toISOString(),
    ended_at: new Date(Date.now() - 7_140_000).toISOString(),
    recovery_status: 'attempted', ticket_id: 2,
  },
  {
    id: 3, business_id: 1, customer_id: 3,
    customer_name: 'Arjun Nair', customer_phone: '+919898765432',
    provider_call_sid: 'CA_demo_003',
    handled_by: 'human',
    direction: 'inbound', outcome: 'answered',
    started_at: new Date(Date.now() - 10_800_000).toISOString(),
    ended_at: new Date(Date.now() - 10_500_000).toISOString(),
    recovery_status: 'none', ticket_id: null,
  },
  {
    id: 4, business_id: 1, customer_id: 1,
    customer_name: 'Rahul Sharma', customer_phone: '+919876543210',
    provider_call_sid: 'CA_demo_004',
    handled_by: 'ai_agent',
    direction: 'outbound', outcome: 'answered',
    started_at: new Date(Date.now() - 3_300_000).toISOString(),
    ended_at: new Date(Date.now() - 3_120_000).toISOString(),
    recovery_status: 'recovered', ticket_id: 1,
  },
]

export const mockTickets: Ticket[] = [
  {
    id: 1, business_id: 1, customer_id: 1,
    customer_name: 'Rahul Sharma', customer_phone: '+919876543210',
    ticket_number: 'AC-1024',
    source: 'ai_agent',
    category: 'Software Support', subcategory: 'OS Startup',
    priority: 'normal',
    summary: 'Laptop stuck on loading screen after OS update',
    description: 'Laptop powers on but remains stuck on loading screen after an operating-system update. Customer needs technical support callback.',
    status: 'resolved_pending_customer_confirmation',
    assigned_to: mockEmployees[1],
    created_at: new Date(Date.now() - 3_000_000).toISOString(),
    updated_at: new Date(Date.now() - 600_000).toISOString(),
    commitments_count: 1, overdue_commitments_count: 1,
  },
  {
    id: 2, business_id: 1, customer_id: 2,
    customer_name: 'Priya Mehta', customer_phone: '+919812345678',
    ticket_number: 'AC-1025',
    source: 'manual',
    category: 'Hardware Support', subcategory: 'Printer',
    priority: 'high',
    summary: 'Office printer not detected after driver reinstall',
    description: 'Printer shows as offline after driver reinstallation. Urgently needed for work.',
    status: 'in_progress',
    assigned_to: mockEmployees[0],
    created_at: new Date(Date.now() - 6_600_000).toISOString(),
    updated_at: new Date(Date.now() - 1_800_000).toISOString(),
    commitments_count: 1, overdue_commitments_count: 0,
  },
  {
    id: 3, business_id: 1, customer_id: 3,
    customer_name: 'Arjun Nair', customer_phone: '+919898765432',
    ticket_number: 'AC-1023',
    source: 'manual',
    category: 'Software Support', subcategory: 'Virus Removal',
    priority: 'urgent',
    summary: 'Suspected ransomware infection – files encrypted',
    description: 'All files showing .locked extension. System running slow. Customer suspects ransomware.',
    status: 'escalated',
    assigned_to: mockEmployees[1],
    created_at: new Date(Date.now() - 86_400_000).toISOString(),
    updated_at: new Date(Date.now() - 3_600_000).toISOString(),
    commitments_count: 2, overdue_commitments_count: 1,
  },
  {
    id: 4, business_id: 1, customer_id: 2,
    customer_name: 'Priya Mehta', customer_phone: '+919812345678',
    ticket_number: 'AC-1022',
    source: 'manual',
    category: 'General Support', subcategory: null,
    priority: 'low',
    summary: 'Password reset for work laptop',
    description: 'Forgot Windows login password. Needs reset procedure.',
    status: 'customer_confirmed',
    assigned_to: mockEmployees[2],
    created_at: new Date(Date.now() - 172_800_000).toISOString(),
    updated_at: new Date(Date.now() - 86_400_000).toISOString(),
    commitments_count: 0, overdue_commitments_count: 0,
  },
]

export const mockCommitments: Commitment[] = [
  {
    id: 1, business_id: 1, ticket_id: 1, ticket_number: 'AC-1024',
    owner_user_id: 2, owner_name: 'Vikram Singh',
    commitment_type: 'callback',
    description: 'Vikram to call Rahul at agreed time for OS repair follow-through',
    promised_at: new Date(Date.now() - 3_000_000).toISOString(),
    due_at: new Date(Date.now() - 900_000).toISOString(),   // already overdue
    status: 'overdue',
    completed_at: null, completion_note: null,
  },
  {
    id: 2, business_id: 1, ticket_id: 2, ticket_number: 'AC-1025',
    owner_user_id: 1, owner_name: 'Asha Krishnan',
    commitment_type: 'technician_visit',
    description: 'On-site printer diagnosis at customer location',
    promised_at: new Date(Date.now() - 1_800_000).toISOString(),
    due_at: new Date(Date.now() + 7_200_000).toISOString(),
    status: 'pending',
    completed_at: null, completion_note: null,
  },
  {
    id: 3, business_id: 1, ticket_id: 3, ticket_number: 'AC-1023',
    owner_user_id: 2, owner_name: 'Vikram Singh',
    commitment_type: 'status_update',
    description: 'Provide ransomware assessment result to Arjun',
    promised_at: new Date(Date.now() - 86_400_000).toISOString(),
    due_at: new Date(Date.now() - 43_200_000).toISOString(),   // overdue
    status: 'overdue',
    completed_at: null, completion_note: null,
  },
]

export const mockEscalations: Escalation[] = [
  {
    id: 1, business_id: 1, ticket_id: 1, ticket_number: 'AC-1024',
    commitment_id: 1, level: 2,
    reason: 'Commitment overdue – customer pending confirmation',
    status: 'open',
    created_at: new Date(Date.now() - 540_000).toISOString(),
    resolved_at: null,
    assigned_manager_id: 4, assigned_manager_name: 'Rajan Iyer',
  },
  {
    id: 2, business_id: 1, ticket_id: 3, ticket_number: 'AC-1023',
    commitment_id: 3, level: 3,
    reason: 'Repeat overdue commitment + urgent ransomware case',
    status: 'in_review',
    created_at: new Date(Date.now() - 36_000_000).toISOString(),
    resolved_at: null,
    assigned_manager_id: 4, assigned_manager_name: 'Rajan Iyer',
  },
]

export const mockFollowUps: FollowUpAttempt[] = [
  {
    id: 1, ticket_id: 1, ticket_number: 'AC-1024',
    channel: 'sms', attempt_at: new Date(Date.now() - 600_000).toISOString(),
    outcome: 'delivered',
  },
]

export const mockAuditLog: AuditLogEntry[] = [
  {
    id: 1, business_id: 1, actor_type: 'system', actor_id: null, actor_name: 'System',
    action: 'missed_call_recorded', entity_type: 'call', entity_id: 1,
    metadata: { outcome: 'no_answer', customer: 'Rahul Sharma' },
    created_at: new Date(Date.now() - 3_600_000).toISOString(),
  },
  {
    id: 2, business_id: 1, actor_type: 'ai_agent', actor_id: null, actor_name: 'AI Voice Agent',
    action: 'ticket_created', entity_type: 'ticket', entity_id: 1,
    metadata: { ticket_number: 'AC-1024', category: 'Software Support' },
    created_at: new Date(Date.now() - 3_300_000).toISOString(),
  },
  {
    id: 3, business_id: 1, actor_type: 'system', actor_id: null, actor_name: 'System',
    action: 'ticket_assigned', entity_type: 'ticket', entity_id: 1,
    metadata: { assigned_to: 'Vikram Singh', reason: 'skill_match: software' },
    created_at: new Date(Date.now() - 3_280_000).toISOString(),
  },
  {
    id: 4, business_id: 1, actor_type: 'system', actor_id: null, actor_name: 'System',
    action: 'commitment_overdue', entity_type: 'commitment', entity_id: 1,
    metadata: { due_at: new Date(Date.now() - 900_000).toISOString() },
    created_at: new Date(Date.now() - 900_000).toISOString(),
  },
  {
    id: 5, business_id: 1, actor_type: 'user', actor_id: 2, actor_name: 'Vikram Singh',
    action: 'ticket_resolved', entity_type: 'ticket', entity_id: 1,
    metadata: { status: 'resolved_pending_customer_confirmation' },
    created_at: new Date(Date.now() - 600_000).toISOString(),
  },
  {
    id: 6, business_id: 1, actor_type: 'system', actor_id: null, actor_name: 'System',
    action: 'escalation_created', entity_type: 'escalation', entity_id: 1,
    metadata: { level: 2, reason: 'Commitment overdue' },
    created_at: new Date(Date.now() - 540_000).toISOString(),
  },
]

export const mockDashboardSummary: DashboardSummary = {
  missed_calls_today: 3,
  missed_calls_week: 14,
  recovery_contact_rate: 0.78,
  open_tickets: 3,
  overdue_commitments: 2,
  open_escalations: 2,
  customer_confirmation_rate: 0.62,
  unconfirmed_resolutions: 1,
  ticket_conversion_rate: 0.91,
  commitment_fulfilment_rate: 0.55,
  calls_trend: [
    { date: 'Mon', missed: 2, recovered: 1 },
    { date: 'Tue', missed: 3, recovered: 2 },
    { date: 'Wed', missed: 1, recovered: 1 },
    { date: 'Thu', missed: 4, recovered: 3 },
    { date: 'Fri', missed: 2, recovered: 2 },
    { date: 'Sat', missed: 1, recovered: 1 },
    { date: 'Sun', missed: 3, recovered: 2 },
  ],
  tickets_by_status: [
    { status: 'new', count: 0 },
    { status: 'assigned', count: 0 },
    { status: 'in_progress', count: 1 },
    { status: 'escalated', count: 1 },
    { status: 'resolved_pending_customer_confirmation', count: 1 },
    { status: 'customer_confirmed', count: 1 },
    { status: 'closed', count: 2 },
  ],
  tickets_by_category: [
    { category: 'Software Support', count: 5 },
    { category: 'Hardware Support', count: 4 },
    { category: 'General Support', count: 3 },
    { category: 'Data Recovery', count: 2 },
  ],
}

/** One recorded AI conversation: the callback to Rahul Sharma that created ticket AC-1024. */
export const mockTranscripts: CallTranscript[] = [
  {
    call_id: 4,
    language: 'en',
    summary:
      'Laptop stuck on the loading screen after an OS update; restarted twice without success. ' +
      'Ticket AC-1024 created for software support and a callback within one hour was promised.',
    turns: [
      { speaker: 'ai', at: new Date(Date.now() - 3_295_000).toISOString(), text: 'Hello, this is ABC Computer Care returning your call. Am I speaking with Rahul Sharma?' },
      { speaker: 'customer', at: new Date(Date.now() - 3_285_000).toISOString(), text: 'Yes, this is Rahul.' },
      { speaker: 'ai', at: new Date(Date.now() - 3_280_000).toISOString(), text: 'Sorry we missed your call earlier. How can we help you today?' },
      { speaker: 'customer', at: new Date(Date.now() - 3_260_000).toISOString(), text: 'My laptop is stuck on the loading screen after a Windows update.' },
      { speaker: 'ai', at: new Date(Date.now() - 3_245_000).toISOString(), text: "I'm sorry about that. Is there an error message, or only a spinning circle?" },
      { speaker: 'customer', at: new Date(Date.now() - 3_225_000).toISOString(), text: "Just the spinning circle. I've restarted it twice." },
      { speaker: 'ai', at: new Date(Date.now() - 3_200_000).toISOString(), text: "Thank you. I've created ticket AC-1024 for software support. Vikram Singh will call you back within an hour." },
      { speaker: 'customer', at: new Date(Date.now() - 3_180_000).toISOString(), text: 'Okay, thank you.' },
    ],
  },
]

/** Callbacks the AI agent placed or has scheduled. */
export const mockRecoveryAttempts: RecoveryQueueItem[] = [
  {
    id: 1, call_id: 1, attempt_number: 1,
    scheduled_at: new Date(Date.now() - 3_420_000).toISOString(),
    status: 'answered',
    customer_name: 'Rahul Sharma', customer_phone: '+919876543210',
    missed_at: new Date(Date.now() - 3_600_000).toISOString(), ticket_id: 1,
  },
  {
    id: 2, call_id: 2, attempt_number: 1,
    scheduled_at: new Date(Date.now() - 6_900_000).toISOString(),
    status: 'no_answer',
    customer_name: 'Priya Mehta', customer_phone: '+919812345678',
    missed_at: new Date(Date.now() - 7_200_000).toISOString(), ticket_id: 2,
  },
  {
    id: 3, call_id: 2, attempt_number: 2,
    scheduled_at: new Date(Date.now() + 1_200_000).toISOString(),
    status: 'pending',
    customer_name: 'Priya Mehta', customer_phone: '+919812345678',
    missed_at: new Date(Date.now() - 7_200_000).toISOString(), ticket_id: 2,
  },
]
