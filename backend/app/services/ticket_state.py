"""
Ticket status rules. Must match STATUS_TRANSITIONS in frontend/src/pages/TicketDetail.tsx.

Some statuses are controlled by the system, never by a person:

* customer_confirmed: only after the customer explicitly confirms the resolution. The backend
  records the confirmation event, timestamp and communication reference, then sets it.
  An employee cannot mark it by hand, whatever their role. A customer who does not reply
  leaves the ticket awaiting confirmation.
* closed_unconfirmed: not set by any rule. An unanswered confirmation request keeps the ticket
  awaiting confirmation (reminders and manager attention, never automatic closure).
"""
from enum import Enum

from fastapi import HTTPException, status


class TicketStatus(str, Enum):
    NEW = "new"
    ASSIGNED = "assigned"
    IN_PROGRESS = "in_progress"
    WAITING_FOR_CUSTOMER = "waiting_for_customer"
    ESCALATED = "escalated"
    RESOLVED_PENDING_CONFIRMATION = "resolved_pending_customer_confirmation"
    CUSTOMER_CONFIRMED = "customer_confirmed"
    REOPENED = "reopened"
    CLOSED = "closed"
    CLOSED_UNCONFIRMED = "closed_unconfirmed"


S = TicketStatus

# Moves a person may make.
USER_TRANSITIONS: dict[TicketStatus, frozenset[TicketStatus]] = {
    S.NEW: frozenset({S.ASSIGNED}),
    S.ASSIGNED: frozenset({S.IN_PROGRESS}),
    S.IN_PROGRESS: frozenset({S.WAITING_FOR_CUSTOMER, S.RESOLVED_PENDING_CONFIRMATION, S.ESCALATED}),
    S.WAITING_FOR_CUSTOMER: frozenset({S.IN_PROGRESS, S.ESCALATED}),
    S.ESCALATED: frozenset({S.IN_PROGRESS, S.RESOLVED_PENDING_CONFIRMATION}),
    S.RESOLVED_PENDING_CONFIRMATION: frozenset({S.REOPENED}),
    S.CUSTOMER_CONFIRMED: frozenset({S.CLOSED}),
    S.REOPENED: frozenset({S.IN_PROGRESS, S.ESCALATED}),
    S.CLOSED: frozenset(),
    S.CLOSED_UNCONFIRMED: frozenset({S.REOPENED}),
}

# Extra moves only the system may make, from the customer's reply. A customer who never
# replies leaves the ticket awaiting confirmation: nothing times it out into a closed state.
SYSTEM_TRANSITIONS: dict[TicketStatus, frozenset[TicketStatus]] = {
    S.RESOLVED_PENDING_CONFIRMATION: frozenset({S.CUSTOMER_CONFIRMED, S.REOPENED}),
}

# Nobody can set these by hand. closed_unconfirmed is kept for historical records and is not
# reachable by any automatic rule today (see the open question in docs/BACKEND_FLOW.md).
SYSTEM_ONLY_TARGETS = frozenset({S.CUSTOMER_CONFIRMED, S.CLOSED_UNCONFIRMED})


def validate_user_transition(current: str, target: TicketStatus) -> None:
    """Raise 403 for system-controlled targets and 409 for any other illegal move."""
    if target in SYSTEM_ONLY_TARGETS:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            detail=f"'{target.value}' is set by the system from the customer's response and cannot be set manually",
        )
    try:
        current_status = TicketStatus(current)
    except ValueError:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=f"Unknown ticket status '{current}'") from None
    if target not in USER_TRANSITIONS[current_status]:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail=f"Cannot move a ticket from '{current_status.value}' to '{target.value}'",
        )


def validate_system_transition(current: str, target: TicketStatus) -> None:
    """For internal callers (customer reply handler, timeout job). Raises 409 on an illegal move."""
    current_status = TicketStatus(current)
    allowed = USER_TRANSITIONS[current_status] | SYSTEM_TRANSITIONS.get(current_status, frozenset())
    if target not in allowed:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail=f"Cannot move a ticket from '{current_status.value}' to '{target.value}'",
        )
