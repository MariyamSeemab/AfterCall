"""
Role and permission model: the single source of truth on the server.

Two separate questions are answered here:

* Visibility: may this role READ a resource (Resource / READ_ACCESS)?
* Control: may this role CHANGE something (Action / ACTION_ACCESS)?

A role can pass the first and fail the second. Admin reads tickets and calls but cannot
change them. Keep this file in step with frontend/src/lib/permissions.ts; the frontend
copy only hides links and disables buttons, this one is what actually enforces.
"""
from enum import Enum


class Role(str, Enum):
    ADMIN = "admin"
    MANAGER = "manager"
    SUPERVISOR = "supervisor"
    AGENT = "agent"
    VIEWER = "viewer"


class Resource(str, Enum):
    CALLS = "calls"
    RECOVERY_QUEUE = "recovery_queue"
    CALL_TRANSCRIPTS = "call_transcripts"
    TICKETS = "tickets"
    COMMITMENTS = "commitments"
    CUSTOMERS = "customers"
    ESCALATIONS = "escalations"
    EMPLOYEES = "employees"
    ANALYTICS = "analytics"
    AUDIT_LOG = "audit_log"
    SETTINGS = "settings"
    DASHBOARD_SUMMARY = "dashboard_summary"


class Action(str, Enum):
    TICKET_UPDATE = "ticket.update"          # status, notes, call the customer, create
    TICKET_REASSIGN = "ticket.reassign"
    COMMITMENT_UPDATE = "commitment.update"  # create or complete
    ESCALATION_UPDATE = "escalation.update"  # review or resolve
    EMPLOYEE_MANAGE = "employee.manage"
    SETTINGS_UPDATE = "settings.update"
    RECOVERY_UPDATE = "recovery.update"      # cancel a scheduled callback
    AI_CONTROL = "ai.control"                # pause or resume the AI agent's automatic callbacks


_ALL = frozenset(Role)
_NON_ADMIN = _ALL - {Role.ADMIN}

READ_ACCESS: dict[Resource, frozenset[Role]] = {
    # Admin has read-only oversight of operational data.
    Resource.CALLS: _ALL,
    Resource.RECOVERY_QUEUE: frozenset({Role.ADMIN, Role.MANAGER, Role.SUPERVISOR}),
    # Transcripts hold the customer's own words, so viewers do not get them.
    Resource.CALL_TRANSCRIPTS: frozenset({Role.ADMIN, Role.MANAGER, Role.SUPERVISOR, Role.AGENT}),
    Resource.TICKETS: _ALL,
    Resource.COMMITMENTS: _ALL,
    Resource.CUSTOMERS: _ALL,
    Resource.ESCALATIONS: frozenset({Role.ADMIN, Role.MANAGER, Role.SUPERVISOR}),
    Resource.EMPLOYEES: frozenset({Role.ADMIN, Role.MANAGER}),
    Resource.ANALYTICS: frozenset({Role.ADMIN, Role.MANAGER, Role.SUPERVISOR}),
    Resource.AUDIT_LOG: frozenset({Role.ADMIN}),
    Resource.SETTINGS: frozenset({Role.ADMIN}),
    # Agents have their own personal summary endpoint instead of the business-wide one.
    Resource.DASHBOARD_SUMMARY: frozenset({Role.ADMIN, Role.MANAGER, Role.SUPERVISOR, Role.VIEWER}),
}

ACTION_ACCESS: dict[Action, frozenset[Role]] = {
    Action.TICKET_UPDATE: frozenset({Role.MANAGER, Role.SUPERVISOR, Role.AGENT}),
    Action.TICKET_REASSIGN: frozenset({Role.MANAGER, Role.SUPERVISOR}),
    Action.COMMITMENT_UPDATE: frozenset({Role.MANAGER, Role.SUPERVISOR, Role.AGENT}),
    Action.ESCALATION_UPDATE: frozenset({Role.ADMIN, Role.MANAGER, Role.SUPERVISOR}),
    Action.EMPLOYEE_MANAGE: frozenset({Role.ADMIN, Role.MANAGER}),
    Action.SETTINGS_UPDATE: frozenset({Role.ADMIN}),
    Action.RECOVERY_UPDATE: frozenset({Role.MANAGER, Role.SUPERVISOR}),
    Action.AI_CONTROL: frozenset({Role.ADMIN, Role.MANAGER}),
}


def can_read(role: Role, resource: Resource) -> bool:
    return role in READ_ACCESS[resource]


def can_do(role: Role, action: Action) -> bool:
    return role in ACTION_ACCESS[action]
