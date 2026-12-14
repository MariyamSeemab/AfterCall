"""
Row-level access rules: which tickets and commitments a signed-in user may touch.

Role checks (require_read / require_action) say whether a role may use an endpoint at all.
These helpers say whether this particular user may touch this particular record. Every
route that takes a ticket or commitment id must call one of them.

A record the user may not see is reported as 404, not 403, so its existence is not revealed.
"""
from fastapi import HTTPException, status

from app.core.deps import CurrentUser
from app.core.permissions import Role
from app.services.repository import (
    CommitmentRecord,
    CommitmentScope,
    TicketRecord,
    TicketScope,
)


def _not_found(what: str) -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, detail=f"{what} not found")


def ticket_scope(user: CurrentUser) -> TicketScope:
    """Filter to apply to every ticket list query for this user."""
    if user.role is Role.AGENT:
        return TicketScope(business_id=user.business_id, assigned_to=user.id)
    return TicketScope(business_id=user.business_id)


def commitment_scope(user: CurrentUser) -> CommitmentScope:
    if user.role is Role.AGENT:
        return CommitmentScope(business_id=user.business_id, owner_user_id=user.id)
    return CommitmentScope(business_id=user.business_id)


def visible_ticket(user: CurrentUser, ticket: TicketRecord | None) -> TicketRecord:
    """Return the ticket if this user may see it, otherwise raise 404."""
    if ticket is None or ticket.business_id != user.business_id:  # missing or another tenant
        raise _not_found("Ticket")
    if user.role is Role.AGENT and ticket.assigned_to != user.id:
        raise _not_found("Ticket")
    return ticket


def visible_commitment(user: CurrentUser, commitment: CommitmentRecord | None) -> CommitmentRecord:
    """Agents may use commitments they own or that sit on a ticket assigned to them."""
    if commitment is None or commitment.business_id != user.business_id:
        raise _not_found("Commitment")
    if user.role is Role.AGENT and user.id not in (commitment.owner_user_id, commitment.ticket_assigned_to):
        raise _not_found("Commitment")
    return commitment
