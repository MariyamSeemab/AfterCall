"""Ticket CRUD and status transition endpoints.

Every route authenticates the caller, checks the role, and for routes that take a ticket id
also checks that this user may see that ticket (agents: only tickets assigned to them).
"""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app.core.deps import CurrentUser, require_action, require_read
from app.core.permissions import Action, Resource
from app.services.repository import Repository, get_repository
from app.services.ticket_access import ticket_scope, visible_ticket
from app.services.ticket_state import TicketStatus, validate_user_transition

router = APIRouter()


class TicketCreate(BaseModel):
    customer_id: int
    category: str
    subcategory: Optional[str] = None
    priority: str = "normal"
    summary: str
    description: str


class StatusChange(BaseModel):
    to: TicketStatus


class Reassign(BaseModel):
    user_id: int
    reason: Optional[str] = None


def _persistence_pending() -> HTTPException:
    return HTTPException(status_code=501, detail="Not implemented")


@router.get("")
def list_tickets(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    user: CurrentUser = Depends(require_read(Resource.TICKETS)),
    repo: Repository = Depends(get_repository),
):
    # The scope always carries the business and, for agents, their own id.
    return repo.list_tickets(ticket_scope(user), status, page, page_size)


@router.post("")
def create_ticket(
    body: TicketCreate,
    user: CurrentUser = Depends(require_action(Action.TICKET_UPDATE)),
):
    # TODO: create the ticket in user.business_id and trigger routing.
    # Agents create tickets assigned to themselves.
    raise _persistence_pending()


@router.get("/{ticket_id}")
def get_ticket(
    ticket_id: int,
    user: CurrentUser = Depends(require_read(Resource.TICKETS)),
    repo: Repository = Depends(get_repository),
):
    visible_ticket(user, repo.get_ticket(ticket_id))
    raise _persistence_pending()


@router.patch("/{ticket_id}")
def update_ticket(
    ticket_id: int,
    user: CurrentUser = Depends(require_action(Action.TICKET_UPDATE)),
    repo: Repository = Depends(get_repository),
):
    visible_ticket(user, repo.get_ticket(ticket_id))
    raise _persistence_pending()


@router.post("/{ticket_id}/assign")
def assign_ticket(
    ticket_id: int,
    body: Reassign,
    user: CurrentUser = Depends(require_action(Action.TICKET_REASSIGN)),
    repo: Repository = Depends(get_repository),
):
    visible_ticket(user, repo.get_ticket(ticket_id))
    # TODO: the new assignee must belong to user.business_id and be active.
    raise _persistence_pending()


@router.post("/{ticket_id}/status")
def change_status(
    ticket_id: int,
    body: StatusChange,
    user: CurrentUser = Depends(require_action(Action.TICKET_UPDATE)),
    repo: Repository = Depends(get_repository),
):
    ticket = visible_ticket(user, repo.get_ticket(ticket_id))
    # customer_confirmed and closed_unconfirmed are rejected here for every role.
    validate_user_transition(ticket.status, body.to)
    raise _persistence_pending()


@router.post("/{ticket_id}/resolve")
def resolve_ticket(
    ticket_id: int,
    user: CurrentUser = Depends(require_action(Action.TICKET_UPDATE)),
    repo: Repository = Depends(get_repository),
):
    ticket = visible_ticket(user, repo.get_ticket(ticket_id))
    # Resolving moves the ticket to "awaiting customer confirmation", never straight to confirmed.
    validate_user_transition(ticket.status, TicketStatus.RESOLVED_PENDING_CONFIRMATION)
    raise _persistence_pending()
