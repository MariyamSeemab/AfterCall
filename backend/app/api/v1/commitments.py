"""Commitment lifecycle endpoints."""
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.core.deps import CurrentUser, require_action, require_read
from app.core.permissions import Action, Resource
from app.services.repository import Repository, get_repository
from app.services.ticket_access import commitment_scope, visible_commitment, visible_ticket

router = APIRouter()


class CommitmentCreate(BaseModel):
    ticket_id: int
    commitment_type: str
    description: str
    owner_user_id: Optional[int] = None
    due_at: datetime


@router.get("")
def list_commitments(
    status: Optional[str] = None,
    user: CurrentUser = Depends(require_read(Resource.COMMITMENTS)),
    repo: Repository = Depends(get_repository),
):
    return repo.list_commitments(commitment_scope(user), status)


@router.post("")
def create_commitment(
    body: CommitmentCreate,
    user: CurrentUser = Depends(require_action(Action.COMMITMENT_UPDATE)),
    repo: Repository = Depends(get_repository),
):
    # The caller must be allowed to see the ticket (agents: only their own, same business).
    visible_ticket(user, repo.get_ticket(body.ticket_id))
    # TODO: owner_user_id must belong to user.business_id.
    raise HTTPException(status_code=501, detail="Not implemented")


@router.post("/{commitment_id}/complete")
def complete_commitment(
    commitment_id: int,
    user: CurrentUser = Depends(require_action(Action.COMMITMENT_UPDATE)),
    repo: Repository = Depends(get_repository),
):
    visible_commitment(user, repo.get_commitment(commitment_id))
    raise HTTPException(status_code=501, detail="Not implemented")
