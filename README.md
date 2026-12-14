# AFTERCALL

**AI-Powered Missed Call Recovery & Customer Follow-up Platform**

AFTERCALL ensures every eligible customer contact has an owner, a next action, a due time, and a recorded outcome.

> ⚠ Hackathon project. All demo data is fictional. Do not use real customer data without proper consent and security review.

---

## What it does

1. **Detects missed calls** via Twilio webhooks and queues a recovery callback.
2. **Calls the customer back** and connects them to an AI voice agent.
3. **Extracts issue details** and creates a structured support ticket.
4. **Routes the ticket** to the right employee by skill and workload.
5. **Tracks commitments** — every promise has an owner, deadline, and status.
6. **Detects broken promises** and escalates overdue commitments automatically.
7. **Verifies resolution** — the customer confirms via SMS; employee completion alone is not enough.
8. **Shows managers everything** in one operational dashboard.

---

## Stack

| Layer | Technology |
|---|---|
| Telephony | Twilio Programmable Voice |
| Voice AI | Twilio Conversation Relay + OpenAI |
| Backend | Python · FastAPI · PostgreSQL · SQLAlchemy · Alembic |
| Background jobs | Celery · Redis |
| Frontend | React · TypeScript · Vite · Tailwind CSS v4 · Recharts |
| Deployment | Docker Compose |

---

## Project structure

```
aftercall/
├── backend/
│   ├── app/
│   │   ├── main.py                # FastAPI app entry point
│   │   ├── api/v1/                # Route handlers
│   │   │   ├── twilio.py          # Webhook endpoints
│   │   │   ├── tickets.py
│   │   │   ├── commitments.py
│   │   │   ├── employees.py
│   │   │   └── dashboard.py
│   │   ├── agents/                # AI voice agent logic
│   │   ├── services/              # Business logic
│   │   ├── workers/               # Celery tasks
│   │   ├── models/                # SQLAlchemy ORM models
│   │   ├── schemas/               # Pydantic schemas
│   │   ├── database/              # DB session and engine
│   │   └── core/                  # Config and settings
│   ├── migrations/                # Alembic migration scripts
│   ├── tests/
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── App.tsx                # Router
│       ├── main.tsx               # Entry point
│       ├── types/                 # Shared TypeScript types
│       ├── lib/                   # API client, utils, mock data
│       ├── components/
│       │   ├── layout/            # Sidebar, TopBar, AppLayout
│       │   └── ui/                # Badge, Button, Card, Table, etc.
│       └── pages/                 # One file per route
│           ├── Dashboard.tsx
│           ├── Calls.tsx
│           ├── Tickets.tsx
│           ├── TicketDetail.tsx
│           ├── Commitments.tsx
│           ├── Escalations.tsx
│           ├── Employees.tsx
│           ├── Customers.tsx
│           ├── Analytics.tsx
│           ├── AuditLog.tsx
│           └── Settings.tsx
├── infra/
│   └── docker-compose.yml
├── docs/
├── .env.example
└── README.md
```

---

## Quick start (frontend demo)

```bash
cd frontend
npm install
npm run dev
# Open http://localhost:5173
```

The frontend runs fully on mock/seed data. No backend required for the UI demo.

## Full stack setup

```bash
cp .env.example .env
# Fill in .env with your Twilio, OpenAI, and DB credentials

cd infra
docker compose up -d
# Backend: http://localhost:8000
# Frontend: http://localhost:5173
```

---

## Demo scenario — ABC Computer Care

| Entity | Value |
|---|---|
| Business | ABC Computer Care |
| Customer | Rahul Sharma (fictional) |
| Issue | Laptop stuck on loading screen after OS update |
| Ticket | AC-1024 |
| Assigned employee | Vikram Singh (software specialist) |
| Commitment | Callback by agreed time — currently **overdue** |
| Verification | Customer SMS reply NO → ticket reopened |

---

## Security notes

- Never commit `.env`.
- Twilio webhook signatures are validated in production (`APP_ENV != development`).
- All business data is scoped by `business_id`; tenant isolation is enforced at the query layer.
- Phone numbers are masked in list views; full numbers require authorized role access.
- Call recordings are **off by default**.

---

## Licence

MIT — see `LICENSE`.
