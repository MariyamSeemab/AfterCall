"""Ticket CRUD and status transition endpoints."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional

router = APIRouter()


class TicketCreate(BaseModel):
    customer_id: int
    category: str
    subcategory: Optional[str] = None
    priority: str = "normal"
    summary: str
    description: str


@router.get("")
def list_tickets(page: int = 1, page_size: int = 20, status: Optional[str] = None):
    # TODO: query DB with tenant isolation and filters
    return {"items": [], "total": 0, "page": page, "page_size": page_size}


@router.post("")
def create_ticket(body: TicketCreate):
    # TODO: validate, create ticket, trigger routing
    raise HTTPException(status_code=501, detail="Not implemented")


@router.get("/{ticket_id}")
def get_ticket(ticket_id: int):
    raise HTTPException(status_code=501, detail="Not implemented")


@router.patch("/{ticket_id}")
def update_ticket(ticket_id: int):
    raise HTTPException(status_code=501, detail="Not implemented")


@router.post("/{ticket_id}/assign")
def assign_ticket(ticket_id: int):
    raise HTTPException(status_code=501, detail="Not implemented")


@router.post("/{ticket_id}/resolve")
def resolve_ticket(ticket_id: int):
    raise HTTPException(status_code=501, detail="Not implemented")
