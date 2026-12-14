"""Commitment lifecycle endpoints."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from datetime import datetime
from typing import Optional

router = APIRouter()


class CommitmentCreate(BaseModel):
    ticket_id: int
    commitment_type: str
    description: str
    owner_user_id: Optional[int] = None
    due_at: datetime


@router.get("")
def list_commitments(status: Optional[str] = None):
    # TODO: query DB
    return {"items": []}


@router.post("")
def create_commitment(body: CommitmentCreate):
    raise HTTPException(status_code=501, detail="Not implemented")


@router.post("/{commitment_id}/complete")
def complete_commitment(commitment_id: int):
    raise HTTPException(status_code=501, detail="Not implemented")
