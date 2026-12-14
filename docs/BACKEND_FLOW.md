# AFTERCALL Backend Flow and Frontend Integration

Design document for the backend that powers the AFTERCALL dashboard: what must exist, how a missed call becomes a closed ticket, and where each piece connects to the React frontend.

Status of the repository when this was written:

| Area | State |
|---|---|
| Frontend | Complete UI on mock data. No page calls the backend. `lib/api.ts` (axios) exists but is unused. |
| Backend | Skeleton. Twilio webhook routes exist with TODOs. `tickets`, `commitments`, `employees`, `dashboard` routes are stubs. `agents/`, `workers/`, `models/`, `services/`, `schemas/`, `database/`, `migrations/` are empty. |
| Infra | `docker-compose.yml` defines db, redis, backend, worker, frontend. No Dockerfile exists for backend or frontend, and `app.workers.tasks` (the Celery module the worker starts) does not exist. There is no Celery beat service. |

---

## 1. Principles

1. **Code decides, the AI converses.** Whether to call, who to call, when, who owns the ticket, and what the deadline is are all deterministic rules in `services/`. The LLM only talks to the customer and fills in a fixed set of tools.
2. **Every outcome is recorded.** Each contact has an owner, a next action, a due time, and a recorded outcome (README goal). Nothing is a side effect without an `audit_log` row.
3. **The database is the source of truth, Redis is a delivery mechanism.** Scheduled work lives in PostgreSQL rows. If Redis loses a message, a sweeper re-enqueues it.
4. **Webhooks are retried, so handlers are idempotent.** Twilio retries on timeouts and 5xx. Every handler must be safe to run twice.
5. **Customer confirmation comes from the customer.** An employee marking work done is never enough to close a ticket (see section 7).
6. **Tenant isolation at the query layer.** Every table has `business_id`; every query is scoped by it.
7. **Visibility is separate from control.** Admins need visibility for oversight, managers need operational control, agents need clear ownership of their assigned work. The server therefore has two independent checks: *may this role read it* (`require_roles`, plus row scoping) and *may this role change it* (`require_action`). A role can pass the first and fail the second (admin on tickets).

---

## 2. Architecture

```mermaid
flowchart LR
    subgraph Customer side
        C[Customer phone]
    end
    subgraph Twilio
        V[Programmable Voice]
        CR[ConversationRelay<br/>speech-to-text / text-to-speech]
        M[Messaging SMS]
    end
    subgraph Backend
        API[FastAPI<br/>REST + webhooks + WebSocket]
        W[Celery workers]
        B[Celery beat<br/>scheduler]
        DB[(PostgreSQL)]
        R[(Redis)]
    end
    LLM[LLM provider<br/>OpenAI]
    FE[React dashboard]

    C <--> V
    V -->|webhooks| API
    V <--> CR
    CR <-->|WebSocket text| API
    API <--> LLM
    API <--> DB
    API --> R
    B --> R
    R --> W
    W <--> DB
    W -->|REST: place call, send SMS| V
    W --> M
    M <--> C
    M -->|webhooks| API
    FE -->|REST /api/v1 + token| API
    FE -.->|polling, later SSE| API
```

### Processes

| Process | Command (planned) | Responsibility |
|---|---|---|
| `backend` | `uvicorn app.main:app` | REST API for the dashboard, Twilio webhooks, ConversationRelay WebSocket |
| `worker` | `celery -A app.workers.celery_app worker` | Place recovery calls, send SMS, create escalations |
| `beat` (missing today) | `celery -A app.workers.celery_app beat` | Fires periodic scans (every minute) |
| `db` | PostgreSQL 16 | All state |
| `redis` | Redis 7 | Celery broker and short-lived locks |

---

## 3. What should exist, by folder

```
backend/app/
  main.py                   exists
  core/
    config.py               exists. Add: JWT settings, business-hours defaults, CALL_RECOVERY_ENABLED
    security.py             password hashing, JWT create/verify
    deps.py                 get_db, get_current_user, require_roles(...), get_business_id
    twilio_client.py        thin wrapper: place_call(), send_sms(), validate_signature()
  database/
    session.py              engine, SessionLocal, Base
  models/                   one file per table (section 4)
  schemas/                  Pydantic request/response models (mirror frontend types)
  api/v1/
    __init__.py             exists (registers 5 routers). Add the rest below.
    auth.py                 login, refresh, logout, me, change-password
    twilio.py               exists (webhooks). Implement the TODOs.
    calls.py, customers.py, escalations.py, audit.py, analytics.py,
    settings.py, notifications.py, search.py, ai_agent.py       missing
    tickets.py, commitments.py, employees.py, dashboard.py     exist as stubs
  agents/
    voice_agent.py          WebSocket handler for ConversationRelay
    prompts.py              system prompt, built per business and per call reason
    tools.py                tool schemas + the functions they call
  services/
    recovery.py             eligibility rules, scheduling
    routing.py              pick assignee by skill and workload
    tickets.py              state machine, ticket numbers
    commitments.py          create, complete, overdue detection
    escalation.py           levels, reminders, manager notification
    confirmation.py         resolution SMS and YES/NO handling
    notifications.py        write notification rows
    audit.py                write_audit(actor, action, entity, metadata)
  workers/
    celery_app.py           Celery instance, beat schedule
    tasks.py                task definitions (section 9)
  migrations/               Alembic
  tests/
```

---

## 4. Data model

Names follow the frontend types in `frontend/src/types/index.ts` so responses map one to one.

| Table | Key columns | Notes |
|---|---|---|
| `businesses` | id, name, timezone, phone_number | One row per tenant |
| `users` | id, business_id, name, email (unique), password_hash, **role**, active, skills text[], phone | Logins and employees in one table. See the role mapping in section 8. |
| `customers` | id, business_id, name, phone_e164, preferred_language, **opted_out_at**, **consent_source** | Unique (business_id, phone_e164) |
| `calls` | id, business_id, customer_id, **provider_call_sid (unique)**, direction, outcome, started_at, ended_at, ticket_id, parent_call_id | `recovery_status` is derived from `recovery_attempts` (see below) |
| `recovery_attempts` | id, call_id, attempt_number, scheduled_at, status, placed_call_sid, started_at, outcome | Source of truth for scheduled callbacks |
| `call_transcripts` | call_id, turns jsonb, summary, language | Written when the voice call ends |
| `tickets` | id, business_id, customer_id, **ticket_number**, category, subcategory, priority, summary, description, status, assigned_to, source_call_id, created_at, updated_at | Ticket number is a per-business counter (`AC-1024`) |
| `ticket_assignments` | id, ticket_id, user_id, assigned_at, accepted_at, ended_at, reason | History of owners, `reason` holds the routing explanation |
| `ticket_events` | id, ticket_id, type, actor_type, actor_id, payload jsonb, created_at | Drives the activity timeline on ticket detail |
| `commitments` | id, business_id, ticket_id, owner_user_id, commitment_type, description, promised_at, due_at, status, completed_at, completion_note | |
| `escalations` | id, business_id, ticket_id, commitment_id, level, reason, status, created_at, resolved_at, assigned_manager_id, resolution_note, **unassigned_critical** (bool), **fallback_log** (jsonb, also written to `audit_log`) | `unassigned_critical` is set when no level 3 recipient is available |
| `follow_up_attempts` | id, ticket_id, channel, attempt_at, outcome, provider_message_sid | Confirmation requests the system sent (SMS or call) |
| `confirmation_events` | id, ticket_id, follow_up_attempt_id, channel, customer_reply (exact text or keypress), received_at, provider_message_sid or provider_call_sid, matched_phone | One row per explicit customer confirmation. Written in the same transaction that moves the ticket to `customer_confirmed`. Without a row, the ticket cannot be `customer_confirmed`. |
| `audit_log` | id, business_id, actor_type (user/system/ai_agent), actor_id, action, entity_type, entity_id, metadata jsonb, created_at | Append only. No UPDATE or DELETE grants for the app role. |
| `notifications` | id, business_id, user_id (or role), type, title, message, link, read_at, created_at | Replaces the frontend's derived notifications |
| `business_settings` | business_id, open_time, close_time, working_days, max_callback_attempts, attempt_delay_min, defer_outside_hours, reminder_before_due_min, manager_after_overdue_min, **senior_after_level2_min**, **level3_owner_user_id**, **operations_head_user_id**, **senior_contact_user_ids** (int[]) | Mirrors the Settings page (the Escalation Policy card has all three levels, the owner and the operations head) |
| `routing_rules` | business_id, category, required_skill | Category to skill, used by `routing.py` |

Indexes that matter:

- `calls(provider_call_sid)` unique, for webhook idempotency.
- `recovery_attempts(status, scheduled_at)` partial index where `status = 'pending'`, for the sweeper.
- `commitments(status, due_at)` partial index where `status in ('pending','in_progress')`, for the overdue scan.
- `tickets(business_id, status, created_at desc)` for list pages.
- `customers(business_id, phone_e164)` unique.

Derived field: `calls.recovery_status` = `none` when the call needs no recovery, `scheduled` when a pending attempt exists, `attempted` when an attempt was placed but not answered, `recovered` when an attempt was answered, `failed` when attempts are exhausted.

---

## 5. Core flow: missed call to closed ticket

```mermaid
sequenceDiagram
    participant C as Customer
    participant T as Twilio
    participant API as FastAPI
    participant Q as Celery
    participant AI as LLM
    participant DB as PostgreSQL
    participant E as Employee
    participant M as Manager

    C->>T: Calls business number
    T->>API: POST /twilio/incoming
    API-->>T: TwiML Dial staff phone, timeout 20s
    T->>API: POST /twilio/dial-status (DialCallStatus)
    API->>DB: Upsert call by CallSid, upsert customer
    API->>DB: Create recovery_attempt (scheduled_at)
    API->>Q: enqueue place_recovery_call (eta)
    Q->>DB: Lock attempt, re-check eligibility
    Q->>T: REST calls.create(to=customer)
    T->>C: Rings
    C->>T: Answers
    T->>API: POST /twilio/voice/outbound
    API-->>T: TwiML Connect ConversationRelay (wss)
    T->>API: WebSocket: transcribed speech
    API->>AI: Conversation + tools
    AI-->>API: Reply / create_ticket call
    API->>DB: Ticket + routing + commitment + audit
    T->>API: POST /twilio/call-status completed
    API->>DB: Save transcript and summary
    Q->>DB: Every minute: overdue commitments
    Q->>E: Reminder
    Q->>M: Escalation
    E->>API: POST /tickets/{id}/status resolved
    API->>T: SMS "Reply YES or NO"
    C->>T: Reply
    T->>API: POST /twilio/inbound-message
    API->>DB: YES closes, NO reopens and escalates
```

### Stage A. Detect the missed call

Endpoints: `POST /twilio/incoming`, `POST /twilio/dial-status` (both exist).

1. `/incoming` returns TwiML that dials the staff phone with `action="/api/v1/twilio/dial-status"` and `timeout=20`. The current TwiML dials `+1PLACEHOLDER`. Replace it with the number from `businesses` (or a ring group).
2. `/dial-status` receives `DialCallStatus`: `completed`, `no-answer`, `busy`, `failed`, `canceled`.
3. The handler is idempotent:
   - `INSERT ... ON CONFLICT (provider_call_sid) DO NOTHING`. If the row already existed, return 204 without doing more.
   - Upsert the customer by `(business_id, phone_e164)`.
   - Map status to `calls.outcome` (`completed` to `answered`, `no-answer` to `no_answer`, and so on).
4. If the outcome is `no_answer` or `busy` and the customer is eligible (stage B), create a `recovery_attempts` row and enqueue the task.
5. Write an `audit_log` row: `call.missed_detected`, actor `system`.

Return quickly. Twilio expects a response in a few seconds, so do no LLM or slow work here.

### Stage B. Decide whether and when to call back

`services/recovery.py::is_eligible(customer, business, now)` returns `(ok, reason, next_time)`. A callback is allowed only if all of these hold:

| Rule | Source |
|---|---|
| Customer has not opted out and has not asked not to be called | `customers.opted_out_at is null` |
| Attempts so far < max | `business_settings.max_callback_attempts` (Settings page) |
| Not already recovered (an answered outbound call or an open ticket exists for this call) | `recovery_attempts`, `tickets` |
| Time is inside business hours, or deferral is allowed | `open_time`, `close_time`, `working_days`, `defer_outside_hours` |
| The AI agent is not paused for this business | `ai_agent` state (section 10) |

If the time is outside business hours and deferral is on, `next_time` is the next opening time in the business timezone. Otherwise `scheduled_at = now + attempt_delay_min`. Store `scheduled_at` in the row and use it as the Celery `eta`.

### Stage C. Place the callback

Task: `place_recovery_call(attempt_id)`.

1. `SELECT ... FOR UPDATE SKIP LOCKED` on the attempt row. If it is not `pending`, exit. This is what makes duplicate or late deliveries harmless.
2. Re-run `is_eligible`. Rules can change between scheduling and execution (customer opted out, someone already called them back). If not eligible, mark the attempt `cancelled` with the reason.
3. Call Twilio REST: `calls.create(to=customer, from_=business number, url=BACKEND_PUBLIC_URL/api/v1/twilio/voice/outbound?attempt_id=..., status_callback=BACKEND_PUBLIC_URL/api/v1/twilio/call-status, machine_detection="Enable")`.
4. Mark the attempt `placed`, store `placed_call_sid`, and create the outbound `calls` row (`direction=outbound`, `parent_call_id` = the missed call).
5. If the REST call raises, retry with backoff (task `autoretry_for`, max 3). After the final failure mark the attempt `failed` and schedule the next attempt if any remain.

### Stage D. The AI voice conversation

Endpoints: `POST /twilio/voice/outbound` returns TwiML; `WS /ws/conversation` handles the stream.

```xml
<Response>
  <Connect>
    <ConversationRelay url="wss://BACKEND_PUBLIC_URL/ws/conversation?attempt_id=..."
                       welcomeGreeting="Hello, this is ABC Computer Care returning your call."
                       language="en-IN" />
  </Connect>
</Response>
```

Check the current ConversationRelay attribute names and message types against the Twilio documentation before building, since they change between releases.

1. Twilio converts the customer's speech to text and sends it to the WebSocket as messages (setup, prompt, interrupt, dtmf, error).
2. `agents/voice_agent.py` keeps a per-call conversation state (messages, customer, attempt, language). For each prompt it calls the LLM with the system prompt and the tool schemas, then sends the reply text back so Twilio speaks it.
3. If the call is answered by voicemail (answering-machine detection), say a short fixed message, record `outcome=voicemail`, and end. Do not start the AI conversation.
4. Hard limits: maximum call duration, maximum turns, and an immediate hand-off if the customer asks for a human.

Tools the model may call (`agents/tools.py`). Each is validated with Pydantic before it runs:

| Tool | Arguments | Effect |
|---|---|---|
| `create_ticket` | category, subcategory, priority, summary, description | Creates the ticket (stage E) |
| `schedule_callback` | preferred_time, note | Creates a `callback` commitment |
| `request_human` | reason | Flags the ticket for a person, creates a commitment with the earliest available owner |
| `opt_out` | none | Sets `customers.opted_out_at`, confirms to the customer, ends the call |
| `end_call` | outcome | Ends the call |

The model never sets the assignee, the due time policy, or ticket status directly. Those come from the services.

When Twilio sends the `completed` call status, `/call-status` (a) saves `call_transcripts`, (b) stores a short AI summary, (c) sets `calls.outcome`, `ended_at`, and (d) updates the attempt (`answered`, or `no_answer`, `failed` with the next attempt scheduled).

### Stage E. Ticket creation and routing

`services/tickets.py::create_from_call(...)`:

1. Allocate the ticket number from a per-business counter in the same transaction.
2. Insert the ticket with status `new`, link `source_call_id` and `calls.ticket_id`.
3. Call `routing.assign(ticket)`:
   - Look up the required skill for the category in `routing_rules`.
   - Candidates are active users with role `agent` (database role `employee`) whose skills include it.
   - Rank by fewest open tickets, then by longest time since last assignment. Open tickets are those not in `closed`, `customer_confirmed`, `closed_unconfirmed`. A ticket awaiting customer confirmation counts as open.
   - If nobody matches, assign to the manager queue and set `reason = "no skill match"`.
4. Insert `ticket_assignments` (with `reason` such as `skill_match: software, load 1`), move status to `assigned`, write `ticket_events` and `audit_log` (actor `ai_agent` for creation, `system` for assignment).
5. Create the first commitment (stage F) and a notification for the assignee.

### Stage F. Commitments

A commitment is a promise with an owner and a deadline.

- Created by: the AI agent (`schedule_callback`), the assignment step (a default "first response" commitment whose due time comes from the priority SLA), or an employee through `POST /commitments`.
- `due_at` for automatic commitments = `now + SLA[priority]`, adjusted to business hours.
- Statuses: `pending`, `in_progress`, `completed`, `overdue`, `escalated`, `cancelled`.
- `POST /commitments/{id}/complete` sets `completed`, stores `completion_note`, writes audit.

### Stage G. Detecting broken promises and escalating

Celery beat runs `scan_commitments` every minute. It uses the partial index and is safe to run concurrently (`FOR UPDATE SKIP LOCKED`).

Three escalation levels (decided):

| Level | Recipient | When it happens |
|---|---|---|
| 1 | Assigned agent | The ticket becomes overdue or a callback is missed. A reminder is also sent `reminder_before_due_min` before the due time. |
| 2 | Support manager | The agent has not resolved the issue within the defined time (`manager_after_overdue_min`), or the customer makes a **repeat complaint** (second complaint about the same unresolved issue, defined below). |
| 3 | Senior support manager / operations head (the designated Level 3 owner) | Level 2 is still unresolved after `senior_after_level2_min`, the issue continues after Level 2 intervention, or a critical customer issue needs management intervention. |

**What counts as a repeat complaint** (decided). Two or more complaints about the same unresolved issue from the same customer.

| Situation | Counts as a repeat complaint? |
|---|---|
| The customer contacts AFTERCALL again about the same unresolved problem | Yes |
| The customer follows up only to ask for an already-promised callback | Yes, only if that callback was missed |
| A completely unrelated issue | No. It is a separate complaint with its own ticket. |
| Several messages inside one conversation | No. One conversation is one complaint. |

Implementation notes:

- "Same issue" needs an explicit link, not a guess from text. When a contact arrives from a customer who has an unresolved ticket, the AI agent or the employee must either attach it to that ticket (`ticket_events.type = 'repeat_contact'`) or open a new ticket. The AI agent gets the customer's open tickets in its context and a tool `link_to_existing_ticket(ticket_id)`. If it is unsure, it asks the customer.
- A repeat complaint is counted per ticket by distinct conversations (one `calls` row or one SMS thread within a time window of, for example, 30 minutes), never per message.
- A missed-callback follow-up is recorded as `repeat_contact` only when a commitment of type `callback` for that ticket is `overdue` at the time of contact.
- The second complaint on a ticket creates a level 2 escalation. A further complaint after level 2 has been created creates level 3.

| Condition | Action |
|---|---|
| `due_at - reminder_before_due_min <= now` and not yet reminded | SMS and in-app notification to the owner (level 1 reminder). |
| `now > due_at` and status is `pending` or `in_progress` | Set the commitment `overdue`. Create a level 1 escalation and notify the assigned agent. |
| `now > due_at + manager_after_overdue_min`, or a repeat complaint arrives, and no open level 2 escalation | Create a level 2 `escalations` row, set commitment `escalated`, ticket `escalated`, notify the manager. |
| Level 2 still open `senior_after_level2_min` after it was created, or a repeat complaint on an already level 2 ticket | Create a level 3 escalation addressed to `level3_owner_user_id`. |

Level 3 behavior:

- The owner gets an alert (in-app and SMS) containing the escalation reason and the complete history (ticket events, commitments, previous escalations, call transcript).
- The ticket priority is set to `high` (or stays `urgent`) and the change is recorded.
- The issue stays open until resolution is confirmed. **Escalation never closes a ticket.**
- Levels only go up. A new level is created only if no open escalation of that level or higher exists for the ticket (prevents duplicates when the scan runs twice).

**Level 3 recipient fallback** (decided). `services/escalation.py::resolve_level3_recipient()` walks this list and takes the first active, available user:

1. The designated Level 3 escalation owner (`business_settings.level3_owner_user_id`).
2. The active Operations Head (`business_settings.operations_head_user_id`).
3. An active System Admin.
4. Nobody available: the escalation stays **open** with `unassigned_critical = true`, and every configured senior escalation contact is notified (`business_settings.senior_contact_user_ids`).

Rules:

- Every step that is skipped is written to the audit log (`escalation.level3_fallback`, with the skipped user and the reason, for example "inactive" or "on leave"). The audit row is written in the same transaction as the escalation, so a fallback cannot happen unrecorded.
- An escalation is never dropped. If notification delivery fails (SMS error), the failure is logged and retried, and the escalation stays visible on the Escalations page.
- A background scan (`rescue_unassigned_critical`, every minute) re-runs the fallback for `unassigned_critical` escalations, so they are picked up as soon as an eligible user becomes available. It keeps notifying the senior contacts at a fixed interval until someone takes it.
- The Escalations page shows an `UNASSIGNED_CRITICAL` badge for these rows (already in the frontend).

Every step writes an audit row (`commitment.overdue`, `escalation.created` with the level and reason).

### Stage H. Resolution and customer confirmation

`customer_confirmed` is controlled by the system, never by staff (decided). No employee or manager, in the UI or by calling the API directly, can set it.

1. An employee changes the ticket to `resolved_pending_customer_confirmation` (`POST /tickets/{id}/status`, or `/resolve`). This is the only thing staff can do: it means "I believe it is fixed", not "it is confirmed".
2. The system initiates the confirmation: an SMS (or a confirmation call) through the messaging service, for example "Your issue AC-1024 was marked resolved. Reply YES if fixed, NO if not." It creates a `follow_up_attempts` row and stores the `MessageSid` or `CallSid`.
3. `POST /twilio/inbound-message` (or the confirmation call result) receives the customer's answer. Match the sender to the customer and then to the single ticket awaiting confirmation. If several are waiting, ask the customer to reply with the ticket number.
   - **Explicit `YES`:** in one transaction, insert a `confirmation_events` row (ticket, channel, the customer's exact reply, timestamp, `MessageSid` or `CallSid`, matched phone number), write the audit row, and only then move the ticket to `customer_confirmed` using `validate_system_transition`. After that staff may close it.
   - **`NO`:** ticket to `reopened`, outcome `unresolved`, create an escalation (this is the README demo scenario).
   - Anything else (including silence, "ok", an emoji): do not confirm. Reply with the instruction again.
   - `STOP`: Twilio handles carrier opt-out. Mirror it to `customers.opted_out_at`.
4. **No reply:** the ticket stays `resolved_pending_customer_confirmation`. Nothing closes it automatically. The system sends reminders on a schedule (for example after 24 and 72 hours), and after the second reminder flags the ticket on the manager's dashboard as "awaiting confirmation too long" so a person follows up. A manager may reopen it. There is deliberately no timeout to `closed_unconfirmed`.
5. `POST /twilio/message-status` updates delivery status on `follow_up_attempts`.

The server enforces this in `app/services/ticket_state.py`: `validate_user_transition` rejects `customer_confirmed` with 403 for every role, and only `validate_system_transition` (called from the Twilio reply handler) allows it, and only from `resolved_pending_customer_confirmation`.

### Stage I. Manual actions from the dashboard

Every dashboard button maps to an endpoint that goes through the same services, so the rules apply equally to people and to the AI. See section 7 for the state machine.

---

## 6. Background jobs

| Task | Trigger | What it does |
|---|---|---|
| `place_recovery_call(attempt_id)` | `eta` = `scheduled_at` | Stage C |
| `sweep_pending_attempts` | beat, every minute | Re-enqueue `pending` attempts whose `scheduled_at` has passed and that are not locked. Protects against Redis data loss. |
| `scan_commitments` | beat, every minute | Stage G |
| `send_resolution_sms(ticket_id)` | on status change | Stage H step 2 |
| `remind_unconfirmed` | beat, every 15 minutes | Stage H step 4: reminders and manager flag only, never closes a ticket |
| `rescue_unassigned_critical` | beat, every minute | Re-run the level 3 fallback for `unassigned_critical` escalations and keep notifying senior contacts |
| `send_notification_sms(notification_id)` | on demand | Reminders for owners |
| `finalize_call(call_sid)` | on `call-status completed` | Transcript, summary, attempt outcome |

Settings for all tasks: `acks_late=True`, retries with exponential backoff, a dead-letter log for tasks that exhaust retries, and an `audit_log` entry when a task fails permanently.

---

## 7. State machines

### Ticket status

Matches `STATUS_TRANSITIONS` in `frontend/src/pages/TicketDetail.tsx`. The backend must enforce this table and reject anything else with `409`.

| From | Allowed next |
|---|---|
| `new` | `assigned` |
| `assigned` | `in_progress` |
| `in_progress` | `waiting_for_customer`, `resolved_pending_customer_confirmation`, `escalated` |
| `waiting_for_customer` | `in_progress`, `escalated` |
| `escalated` | `in_progress`, `resolved_pending_customer_confirmation` |
| `resolved_pending_customer_confirmation` | staff: `reopened`. System only, from the customer's reply: `customer_confirmed`, `reopened`. |
| `customer_confirmed` | `closed` |
| `reopened` | `in_progress`, `escalated` |
| `closed_unconfirmed` | `reopened` (legacy status, see below) |
| `closed` | none |

Rules:

- **`customer_confirmed` is system-controlled (decided).** The system initiates the confirmation, the customer explicitly confirms, the backend records the confirmation event (reply text, timestamp, message or call reference), and only then does the ticket move to `customer_confirmed`. If the customer does not respond, the ticket stays awaiting confirmation. No role can set it manually, in the UI or through the API. The frontend no longer offers it (`TicketDetail.tsx`), and the server rejects it with `403` for every role.
- **No automatic closure on silence.** Nothing moves a ticket from awaiting confirmation to a closed state by timeout. `closed_unconfirmed` stays in the enum for historical records but no rule sets it. If the business later wants a timeout, that is a policy decision (it contradicts "an employee must not be able to close it without the customer").
- Escalation never closes a ticket.
- The frontend still offers `cancelled` and `reassignment_required`, which are not in the `TicketStatus` type or the backend enum. Either add them to both, or remove them from the UI.

### Commitment status

`pending` to `in_progress` to `completed`. From `pending` or `in_progress`, a time-based move to `overdue`. From `overdue`, to `escalated` or `completed`. `cancelled` from any open state.

### Escalation status

`open` to `in_review` to `resolved`. A resolved escalation requires a resolution note on the backend. Each escalation has a `level` of 1, 2, or 3 (recipients in section 5, stage G). Levels only increase for a ticket. Resolving an escalation does not close the ticket, and an open escalation blocks the `closed_unconfirmed` timeout.

### Recovery attempt status

`pending` to `placed` to `answered`, `no_answer`, or `failed`. `cancelled` if rules changed before the call.

---

## 8. Authentication, roles, tenant isolation

### Endpoints

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/login` | Body `{email, password}`. Returns `{access_token, refresh_token, user}`. Rate limited. |
| POST | `/auth/refresh` | Rotates the refresh token |
| POST | `/auth/logout` | Revokes the refresh token |
| GET | `/auth/me` | Current user (used on app load) |
| PATCH | `/auth/me` | name, phone (Profile page) |
| POST | `/auth/change-password` | `{current, next}`, min 8 chars (Profile page) |

Use Argon2 or bcrypt for password hashes. Access tokens live 15 minutes; refresh tokens 7 days, stored hashed. The frontend currently stores the token in localStorage; an HttpOnly cookie for the refresh token is safer and should be considered.

### Roles

The frontend has five login roles (`frontend/src/lib/permissions.ts`); the frontend data type `UserRole` has three (`admin`, `manager`, `employee`). Unify them:

| Backend role | Frontend role | Notes |
|---|---|---|
| `admin` | admin | |
| `manager` | manager | |
| `supervisor` | supervisor | New value in the database enum |
| `employee` | agent | Rename on one side so they match. This document uses `agent`. |
| `viewer` | viewer | New value, read-only |

`users.id` is also the employee id. The frontend agent dashboard needs "my tickets", so `/auth/me` must return the user's id and the API must support `assigned_to=me`.

### Access matrix (single source of truth)

Mirror `ROUTE_ROLES` and `ACTIONS` from `frontend/src/lib/permissions.ts` on the server: `require_roles(...)` for reading, `require_action(...)` for changing. The frontend hides links and disables buttons, the backend is what actually enforces.

**Visibility (who can read)**

| Resource | admin | manager | supervisor | agent | viewer |
|---|---|---|---|---|---|
| Tickets | all, read-only | all | all | **only tickets assigned to them** | all |
| Calls | all, read-only | all | all | all (ticket link only for their own tickets) | all |
| Commitments | all, read-only | all | all | only commitments they own | all |
| Customers | all, read-only (profile, contact history, tickets, calls, complaint patterns) | all | all | **only customers and history tied to their assigned tickets** | all |
| Escalations | yes | yes | yes | no | no |
| Employees | yes | yes | no | no | no |
| Analytics | yes | yes | yes | no | no |
| Audit log | yes | no | no | no | no |
| Settings | yes | no | no | no | no |

**Control (who can change)**

| Action | admin | manager | supervisor | agent | viewer |
|---|---|---|---|---|---|
| `ticket.update` (status, notes, call the customer) | no | yes | yes | own tickets only | no |
| `ticket.reassign` | no | yes | yes | no | no |
| `commitment.update` (create, complete) | no | yes | yes | own tickets only | no |
| `escalation.update` (review, resolve) | yes | yes | yes | no | no |
| `employee.manage` | yes | yes | no | no | no |
| Settings write | yes | no | no | no | no |

Rules behind the table:

- **Agents** work only tickets assigned to them: they can view and update those, and cannot edit, close, or reassign another agent's tickets. On the server, `/tickets` for an agent always adds `assigned_to = current_user.id`. `GET /tickets/{id}` for another agent's ticket returns `404` (not `403`), so the existence of the ticket is not revealed. The same scoping applies to anything derived from tickets: calls' ticket links, customer ticket history, notifications, search results, exports, and dashboard counts.
- **Managers and supervisors** see everything and control the operation, including reassignment.
- **Admins** have read-only access to tickets, calls, commitments and customers for monitoring and auditing, so they can investigate a support issue without depending on a manager. They do not handle customer conversations or change ticket assignments. Every write endpoint for tickets and commitments rejects admin with `403`. Managers keep operational control of commitments and customer-related support work.
- **Agents** get only the customer information needed for tickets assigned to them.
- **Viewers** read everything the operations roles can see and change nothing.

### Server-side enforcement (mandatory, implemented)

The frontend only hides links and disables buttons. Every rule above is enforced in FastAPI, so a direct request that bypasses the React app gets the same answer. Implemented in `backend/app`:

| File | Responsibility |
|---|---|
| `core/permissions.py` | The `Role`, `Resource`, `Action` enums and the two matrices (`READ_ACCESS`, `ACTION_ACCESS`). Single source of truth on the server. |
| `core/security.py` | Access tokens: HS256 only (the algorithm is fixed, so `none` or a different algorithm is rejected), required `exp`, `iat`, `sub`, token type check, role must be a known role. Refuses to start or issue tokens outside development with the default or a short (under 32 characters) secret. |
| `core/deps.py` | `get_current_user` (401 without a valid token), `require_read(resource)` and `require_action(action)` (403). |
| `services/ticket_access.py` | Row-level rules: `ticket_scope`, `commitment_scope` for lists, `visible_ticket`, `visible_commitment` for single records. |
| `services/ticket_state.py` | The status state machine and the system-only statuses. |
| `services/repository.py` | The storage interface the checks depend on. It returns 501 until the database layer exists. |

Order of checks on every request, and the status each failure returns:

1. **Authentication** (401): missing, malformed, expired, wrongly signed, wrong type, or unknown role.
2. **Role** (403): `require_read` or `require_action`. Runs before any record is loaded, so a forbidden role never learns whether a record exists.
3. **Ownership and tenant** (404): `visible_ticket` or `visible_commitment`. A record in another business, a missing record, and an agent's request for another agent's ticket all return the same `404`.
4. **State rules** (403 or 409): for example `customer_confirmed` is `403` for everyone, an illegal move is `409`.

Rules for new endpoints:

- Every route under `/api/v1` except `/twilio/*` must use `get_current_user`, `require_read` or `require_action`. A test requests every route in the OpenAPI schema anonymously and fails if any returns something other than `401`, so a route added without auth fails the build.
- Any route that takes a ticket or commitment id must call `visible_ticket` or `visible_commitment`. Any list route must pass `ticket_scope(user)` or `commitment_scope(user)` to the query. Never read `business_id` or an owner filter from the request.
- The Twilio endpoints authenticate with the Twilio signature instead of a bearer token. That check is still the header-presence stub described in section 9 and must be replaced before production.

Known gaps, to close when the database exists:

- `get_current_user` trusts the token's role for its 15-minute life. It must also confirm the user is still active and has the same role (marked `TODO(database)`), so a deactivated or demoted user loses access immediately.
- The `Repository` implementation must apply `TicketScope` and `CommitmentScope` in SQL. The current tests prove the routes pass the correct scope; they cannot prove the SQL honors it, so add database-backed tests then.
- Creating or assigning must verify the target user (assignee, commitment owner) belongs to the same business and is active.
- Endpoints that do not exist yet (calls, customers, escalations, audit log, analytics, settings, notifications, search, exports) need the same treatment when they are added. The matrix already covers them.

### Tenant isolation

`business_id` comes from the signed token, never from the request body or URL. Every query goes through the scope objects above, which always carry `business_id`. The tests prove that a user from business A cannot read business B's tickets and that a `business_id` query parameter is ignored.

### Phone number masking

Return `phone_masked` in list endpoints. Return the full number only on detail endpoints for roles allowed to see it, and write an `audit_log` row (`customer.phone_viewed`).

---

## 9. REST API contract

Base path `/api/v1`. Errors use `{"detail": "message"}` because `frontend/src/lib/api.ts` already reads `err.response.data.detail`. Lists return the `Paginated<T>` shape the frontend already defines: `{items, total, page, page_size}`.

Common list query parameters, matching the filters the frontend list pages already have: `page`, `page_size`, `q`, `sort`, `order`, `from`, `to` (dates, inclusive) plus the page-specific filters below.

| Method | Path | Purpose | Roles | Frontend consumer |
|---|---|---|---|---|
| GET | `/dashboard/summary` | Business KPIs and charts (`DashboardSummary`) | admin, manager, supervisor, viewer | Dashboard (admin, manager, viewer) |
| GET | `/dashboard/me` | My open tickets, commitments, overdue counts | agent | Dashboard (agent) |
| GET | `/dashboard/team-workload` | Open tickets per active agent | manager | Dashboard (manager) |
| GET | `/dashboard/admin` | Employee counts, audit events in 7 days | admin | Dashboard (admin) |
| GET | `/calls` | `q`, `outcome`, `recovery`, `direction`, `from`, `to` | all roles (admin read-only). For agents, `ticket_id` is returned only for their own tickets. | Calls |
| GET | `/calls/{id}` | Call detail with transcript link | all roles (agents: only if the linked ticket is theirs) | Ticket detail |
| GET | `/calls/{id}/transcript` | Turns and AI summary. Agents: only for calls on their own tickets (else `404`). Viewers: `403`, because transcripts hold the customer's own words. | admin (read-only), manager, supervisor, agent | Ticket detail, Calls panel |
| GET | `/recovery-attempts` | `q`, `status`, `from`, `to`. Each row carries `max_attempts` from settings. | admin (read-only), manager, supervisor | Recovery Queue page |
| POST | `/recovery-attempts/{id}/cancel` | Cancel a pending callback. `409` if it is not pending. Audited. | manager, supervisor | Recovery Queue page |
| GET | `/tickets` | `q`, `status`, `priority`, `assignee` (id or `me`), `from`, `to`. Agents are always scoped to `assigned_to = me`, whatever filter they send. | all roles (admin read-only) | Tickets |
| POST | `/tickets` | Manual ticket | manager, supervisor, agent (assigned to themselves) | Tickets (new button) |
| GET | `/tickets/{id}` | Detail with commitments, assignments, events. Another agent's ticket returns `404`. | all roles (admin read-only) | Ticket detail |
| POST | `/tickets/{id}/status` | `{to, note}`, validated by the state machine | manager, supervisor, agent | Ticket detail |
| POST | `/tickets/{id}/assign` | `{user_id, reason}` | manager, supervisor | Ticket detail (Reassign) |
| POST | `/tickets/{id}/notes` | Internal note | manager, supervisor, agent | Ticket detail (new) |
| POST | `/tickets/{id}/call` | Click-to-call: Twilio calls the employee, then bridges to the customer | manager, supervisor, agent | Ticket detail (Call Customer) |
| GET | `/commitments` | `q`, `status`, `type`, `from`, `to`, `owner=me` | operations roles | Commitments, Dashboard |
| POST | `/commitments` | Create (body already defined in `commitments.py`) | manager, supervisor, agent | Ticket detail |
| POST | `/commitments/{id}/complete` | `{note}` | manager, supervisor, agent | Commitments, Ticket detail |
| POST | `/commitments/{id}/escalate` | Manual escalation | manager, supervisor, agent | Commitments |
| GET | `/escalations` | `q`, `status`, `level`, `from`, `to` | admin, manager, supervisor | Escalations |
| POST | `/escalations/{id}/review` | Mark in review | admin, manager, supervisor | Escalations |
| POST | `/escalations/{id}/resolve` | `{note}` required | admin, manager, supervisor | Escalations |
| GET | `/employees` | `q`, `role`, `active` | admin, manager | Employees |
| POST | `/employees` | Create user with a temporary password and invite | admin, manager | Employees (Add) |
| PATCH | `/employees/{id}` | name, skills, role | admin, manager | Employees (edit, missing in UI) |
| POST | `/employees/{id}/activate`, `/deactivate` | | admin, manager | Employees |
| GET | `/customers` | `q`, `language`, `has_open_tickets`; includes open and total ticket counts | operations roles | Customers |
| GET | `/customers/{id}/tickets` | History | operations roles | Customers modal |
| GET | `/analytics/summary` | `from`, `to` | admin, manager, supervisor | Analytics |
| GET | `/audit-log` | `q`, `actor_type`, `entity_type`, `from`, `to` | admin | Audit Log |
| GET | `/settings` | All policy groups | admin | Settings |
| PUT | `/settings/{group}` | `profile`, `hours`, `callback`, `escalation` | admin | Settings (four Save buttons) |
| GET | `/notifications` | Mine, newest first | all | Bell |
| POST | `/notifications/{id}/read`, `/read-all` | | all | Bell |
| DELETE | `/notifications/{id}` | Dismiss | all | Bell |
| GET | `/search` | `q`; grouped results filtered by role | all | Global search |
| GET | `/ai-agent/status` | See section 10. The frontend refetches it every 15 seconds. | all | Top bar status chip |
| POST | `/ai-agent/pause`, `/resume` | Stop or start automatic callbacks. Idempotent. Audited once per real change (`ai_agent_paused`, `ai_agent_resumed`). | admin, manager | Top bar status chip |
| GET | `/{resource}/export` | CSV with the same filters as the list | same as list | Export CSV buttons |

Twilio endpoints (no user auth, Twilio signature required):

| Method | Path | Status today |
|---|---|---|
| POST | `/twilio/incoming` | Exists, dials a placeholder |
| POST | `/twilio/dial-status` | Exists, TODO |
| POST | `/twilio/voice/outbound` | Missing |
| WS | `/ws/conversation` | Missing |
| POST | `/twilio/call-status` | Exists, TODO |
| POST | `/twilio/message-status` | Exists, TODO |
| POST | `/twilio/inbound-message` | Exists, TODO |

### Signature validation

The current check only tests that the `X-Twilio-Signature` header exists. Replace it with `twilio.request_validator.RequestValidator(TWILIO_AUTH_TOKEN).validate(url, form_params, signature)`, building `url` from `BACKEND_PUBLIC_URL` (not from the request, which is wrong behind a proxy or ngrok). Do not skip validation outside production; use a test auth token instead. Apply the same check to the WebSocket upgrade request.

### Export

Pages currently export CSV in the browser from data already loaded. Once lists are paginated on the server, exports must come from the server so they include all matching rows. Stream the response, keep the formula-injection guard that `frontend/src/lib/csv.ts` has (prefix cells starting with `=`, `+`, `-`, `@` with `'`), and write an `audit_log` row for each export.

---

## 10. AI agent visibility

The AI agent is visible in the product, not only in the audit log. This is built in the frontend against the mock server and needs these endpoints.

**Status.** `GET /ai-agent/status` returns:

```json
{
  "enabled": true,
  "state": "idle",
  "active_calls": 0,
  "next_attempt_at": "2026-01-01T10:20:00Z",
  "paused_by": null,
  "last_24h": { "placed": 2, "answered": 1, "tickets_created": 1 }
}
```

- `state` is `paused` when `enabled` is false, `calling` when a recovery call is in progress, and `idle` otherwise.
- `next_attempt_at` is the earliest pending callback, and is `null` while paused or when nothing is scheduled.
- `POST /ai-agent/pause` and `/resume` set a per-business flag that `is_eligible` reads before every callback. Pausing never interrupts a call in progress, and scheduled callbacks stay in the queue (the worker skips them until resumed). Both calls are idempotent and each real change writes an audit row.
- Permission: everyone reads the status, only admin and manager change it (`ai.control`).

**Markers.** Calls the AI handled carry `handled_by = "ai_agent"` (or `"human"`). Tickets the AI created carry `source = "ai_agent"`. The frontend shows an "AI" badge on calls and tickets, and "Created by AI agent" on ticket detail.

**Recovery queue.** `GET /recovery-attempts` backs the Recovery Queue page: customer, when the call was missed, attempt number out of the configured maximum, callback time, and status (`pending`, `placed`, `answered`, `no_answer`, `failed`, `cancelled`). A manager or supervisor can cancel a pending attempt. Admin has read-only access. Agents and viewers do not see this page.

**Transcripts.** `GET /calls/{id}/transcript` returns the AI's summary and the turns of the conversation (`speaker`: `ai` or `customer`, `text`, `at`). A ticket's call list includes `has_transcript`, which is false for roles that may not read transcripts, so the UI never offers a link that would be refused.

## Frontend layout and accessibility

These are frontend behaviors the backend does not need to know about, recorded so they are not undone by accident:

- Below the `lg` breakpoint the sidebar is a slide-in drawer opened from the top bar. Search becomes an icon that opens a bar across the top.
- Dialogs use `role="dialog"` with `aria-modal`, keep Tab inside, close on Escape, and return focus to the control that opened them.
- Clickable table rows work with the keyboard (Enter or Space). Form labels are linked to their fields. Toasts are announced to screen readers. The top-bar menus close on Escape.
- Chart colors follow the theme (`lib/useChartTheme.ts`) and the light theme has overrides for every tinted status color in use. When adding a new Tailwind color class, add its light override in `index.css` too.

---
## 11. Notifications

Today the bell derives notifications from mock data. Replace with `notifications` rows created by the services (overdue commitment, new escalation, unconfirmed resolution, new assignment).

- Start with polling: `GET /notifications` every 30 seconds through React Query `refetchInterval`.
- Move to Server-Sent Events (`GET /notifications/stream`) when polling becomes a load or latency problem.
- The server filters by user and role, so the frontend no longer needs the `canAccessUrl` filter in `NotificationContext` (keep it as a safety net).

---

## 12. Frontend integration plan

### Current state

The frontend now reaches data only through a data layer in `frontend/src/lib/data/`, so connecting the backend means replacing one file, not editing pages.

| File | Role | Changes when the backend arrives? |
|---|---|---|
| `hooks.ts` | React Query hooks (`useTickets`, `useChangeTicketStatus`, ...). Pages use only these. | No |
| `types.ts` | Query parameters and response shapes. They match the REST contract below. | Replace with generated types (`openapi-typescript`) |
| `repository.ts` | **The mock server.** Every read and write, with the same permission checks, ownership rules, validation and status codes (401/403/404/409/422) the FastAPI backend enforces. Throws `ApiError`. | **Replace** with HTTP calls through `lib/api.ts`; keep the function names and signatures |
| `db.ts` | In-memory data seeded from `mockData.ts`. Changes persist while the app is open and are lost on reload. | **Delete** |

What this already gives the UI, before any backend exists: loading skeletons, error panels with a retry button, mutation spinners, server-side style filtering, sorting and pagination (pages send `page`, `page_size`, `sort`, `order` and the filters, and render `items` and `total`), CSV export of every matching row (not just the visible page), a notification bell that refetches every 30 seconds, debounced global search, and settings that are saved and validated. The cache is cleared on login and logout so one user's data is never shown to the next.

Remaining wiring when the backend exists: implement each `repository.ts` function as an HTTP call, make `AuthContext` call `/auth/login` and `/auth/me`, add the 401 refresh handler in `lib/api.ts`, and add `VITE_API_BASE_URL`.
### Mechanics

Done in the frontend already:

1. **Server-side style lists.** Pages send `page`, `page_size`, `sort`, `order` and the filters, and render `items` and `total`. `placeholderData: keepPreviousData` keeps the table from flashing while paging.
2. **Debounced search** (250 ms) before the query key changes.
3. **Mutations** use `useMutation`, with toasts on success and on error. Every change refreshes the active queries.
4. **Loading, error and empty states** on every list, detail page and dashboard card.
5. **Role-based UI.** `permissions.ts` hides links and disables buttons. A `403` from the backend shows the existing "Access restricted" view or an error toast.

Still to do when the backend exists:

6. **Auth in `api.ts`.** Add a 401 handler: try `/auth/refresh` once, retry the request, and if that fails clear the session and redirect to `/login`. Today the interceptor only rewrites the error message.
7. **Proxy and config.** `vite.config.ts` already proxies `/api` to `localhost:8000`. For deployed builds, add `VITE_API_BASE_URL` and use it as the axios `baseURL`.
8. **Types.** Generate `lib/data/types.ts` and `types/index.ts` from the backend's OpenAPI schema (`openapi-typescript`) so the two cannot drift.
9. **Optimistic updates.** For quick feedback on status changes, update the cache optimistically and roll back on error. Not needed while the mock responds in about 120 ms.
10. **Time zones.** Display times in the business timezone from `GET /settings` instead of the browser locale (`en-IN` is hard coded in `lib/utils.ts`).
11. **CSV export** currently fetches every matching row through the list endpoint. Replace it with the streaming `/{resource}/export` endpoints.
### New UI that the backend enables

- AI agent status chip, pause and resume (section 10).
- Transcript and AI summary panel on ticket detail.
- Recovery queue view: scheduled, placed, and failed callbacks with a cancel action. The `RecoveryAttempt` type already exists but no page uses it.
- Manual "Create ticket" button on Tickets.
- Internal notes on ticket detail.
- Employee edit (the page has an unused `editEmp` state).
- AI agent configuration in Settings: greeting, language, tone, and the SMS templates the Settings subtitle mentions.

---

## 13. Security and compliance

- **Consent and do-not-call.** Automated outbound calls are regulated (for example TRAI rules in India and the TCPA in the US). Record how consent was obtained, check opt-out before every call, and honor calling-hour restrictions. Get legal review before enabling in production.
- **Opt-out channels.** The AI `opt_out` tool, the `STOP` SMS keyword, and a dashboard action all set `opted_out_at`.
- **Recordings are off by default** (README). If enabled, announce it at the start of the call and store consent.
- **Secrets** only in environment variables or a secrets manager. `.env` is never committed. Rotate `APP_SECRET_KEY` from its default.
- **Prompt injection.** Treat customer speech as untrusted. The model has no tools that read other customers' data, and tool arguments are validated server-side. Never place customer text in a system prompt.
- **PII.** Mask phones in lists, log phone views, avoid putting transcripts or numbers in application logs, and define a retention period for transcripts.
- **Rate limits** on `/auth/login`, `/search`, and exports.
- **CORS** allows only `FRONTEND_PUBLIC_URL` (already configured).
- **Audit log** is append only and restricted to admin in the UI.

---

## 14. Open decisions

Decided:

| Question | Decision |
|---|---|
| Escalation level 1, 2, 3 | Level 1 assigned agent, level 2 support manager, level 3 senior support manager / operations head. Level 3 raises priority, records the full history, and never auto-closes the ticket. |
| Level 3 fallback | Designated owner, then the active Operations Head, then an active System Admin. If nobody is available the escalation stays open as `UNASSIGNED_CRITICAL` and all senior contacts are notified. Every fallback is logged and an escalation is never dropped. |
| Repeat complaint | A second complaint about the same unresolved issue from the same customer. Triggers level 2. If the issue continues after level 2 intervention it can reach level 3. A follow-up about a missed callback counts; an unrelated issue and several messages in one conversation do not. |
| Agent ticket visibility | Assigned tickets only. |
| Manager ticket visibility | All tickets, with reassignment and operational control. |
| Admin pages | Tickets, Calls, Commitments and Customers, all read-only, for monitoring and auditing. |
| Customer Confirmed | System-controlled. Only the customer's explicit confirmation, recorded with timestamp and message reference, can set it. No role can set it by hand. An unanswered request leaves the ticket awaiting confirmation. |
| Server-side enforcement | Mandatory for every role and permission rule, including direct API requests (section 8). |

Still open:

1. **How is "same issue" decided?** The doc proposes an explicit link (the AI agent or employee attaches a new contact to the open ticket). Confirm that, or define an automatic rule (same category within N days).
2. **Reminder schedule for unconfirmed tickets.** The doc suggests reminders at 24 and 72 hours and then a manager flag. Confirm the timings.
3. **Who counts as a "senior escalation contact"** for the `UNASSIGNED_CRITICAL` broadcast, and where they are configured (the Settings page currently has an owner and an operations head, not a contact list).
4. **Voice language.** English only, or also the customer's `preferred_language`?
5. **Voicemail.** Leave a message or hang up?
6. **Token storage.** localStorage (current) or HttpOnly cookie for refresh tokens?
7. **Role naming.** `employee` or `agent` in the database.

---

## 15. Build order

| Step | Deliverable | Verifiable result |
|---|---|---|
| 1 | Dockerfiles for backend and frontend, Celery app module, beat service, `/health` | `docker compose up` starts every service |
| 2 | SQLAlchemy models and first Alembic migration, seed script from the mock data | Tables exist and contain the demo scenario |
| 3 | Auth endpoints and `require_roles` | Login works against the real API; wrong role gets `403` |
| 4 | Read endpoints for tickets, calls, commitments, escalations, employees, customers, audit, dashboard with filters and pagination | Frontend pages show database data |
| 5 | Write endpoints (status, assign, commitments, escalations) with the state machine | Dashboard actions persist across refresh |
| 6 | Real signature validation, `/incoming`, `/dial-status` with idempotency, recovery scheduling | A test call that is not answered creates a pending attempt |
| 7 | `place_recovery_call` and the beat scans (overdue, escalation) | The callback rings a test phone; overdue commitments escalate |
| 8 | Resolution SMS and `/inbound-message` | Replying NO reopens the ticket |
| 9 | Notifications, search, export, settings | Bell, search, and Save buttons use the API |
| 10 | Voice agent (ConversationRelay WebSocket, tools, transcript) | A callback conversation produces a ticket |
| 11 | AI status chip, transcript panel, recovery queue UI | Operators can see and pause the agent |
| 12 | Tests, monitoring, load check, compliance review | Release checklist signed off |

The voice agent comes late on purpose: everything it triggers (ticket, routing, commitments, escalation, confirmation) can be tested earlier with simulated webhooks and `curl`.

---

## 16. Testing

- **Unit:** routing ranking, eligibility rules (business hours, attempts, opt-out), state machine transitions, ticket number allocation.
- **Authorization (exists, 199 tests in `backend/tests`):** the agreed role matrices written out explicitly, every route in the OpenAPI schema requested anonymously (must be `401`), forged and expired tokens, per-role access to every endpoint, agent ownership (own, other agent's, unassigned, other tenant), tenant isolation, the order of checks, and "no role can set `customer_confirmed`". The tests were also checked by deliberately breaking seven rules (removing an ownership check, dropping the transition validation, letting admin update tickets, and so on); each break made tests fail. Run them with `cd backend && python -m pytest`.
- **API:** the same per-role coverage for every new endpoint, plus database-backed tests that prove the SQL honors `TicketScope` and `CommitmentScope`.
- **Webhooks:** replay the same `CallSid` twice and assert one call and one attempt. Invalid signature returns `403`.
- **Workers:** `place_recovery_call` twice for the same attempt places one call. `scan_commitments` is safe to run concurrently.
- **End to end:** missed call through YES confirmation using Twilio test credentials and a tunnel (ngrok) for `BACKEND_PUBLIC_URL`.
- **Frontend:** mock the API with MSW, then reuse the same fixtures as the backend seed.

---

## 17. Local development

```bash
cp .env.example .env            # fill Twilio and AI keys
docker compose -f infra/docker-compose.yml up -d db redis
cd backend && python -m venv .venv && .venv/Scripts/activate   # Windows; use bin/activate on macOS/Linux
pip install -r requirements.txt
python -m pytest                # authorization tests, no database needed
alembic upgrade head && python -m app.seed
uvicorn app.main:app --reload   # http://localhost:8000/docs
celery -A app.workers.celery_app worker --loglevel=info
celery -A app.workers.celery_app beat --loglevel=info
ngrok http 8000                 # set BACKEND_PUBLIC_URL to the https URL
# In the Twilio console, point the number's voice webhook to
#   $BACKEND_PUBLIC_URL/api/v1/twilio/incoming
cd frontend && npm run dev      # http://localhost:5173 (proxies /api to :8000)
```
