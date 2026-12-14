"""
Storage interface used by the authorization checks.

There is no database yet. Routes depend on `get_repository`, which currently fails with 501.
When the models exist, implement `Repository` against PostgreSQL and return it from
`get_repository`. Tests override the dependency with an in-memory fake.
"""
from dataclasses import dataclass
from typing import Optional, Protocol

from fastapi import HTTPException, status


@dataclass(frozen=True)
class TicketRecord:
    id: int
    business_id: int
    assigned_to: Optional[int]
    status: str


@dataclass(frozen=True)
class CommitmentRecord:
    id: int
    business_id: int
    ticket_id: int
    owner_user_id: Optional[int]
    ticket_assigned_to: Optional[int]


@dataclass(frozen=True)
class TicketScope:
    """Row filter for ticket queries. Agents are limited to their own tickets."""
    business_id: int
    assigned_to: Optional[int] = None


@dataclass(frozen=True)
class CommitmentScope:
    """Row filter for commitment queries. Agents are limited to commitments they own."""
    business_id: int
    owner_user_id: Optional[int] = None


class Repository(Protocol):
    def get_ticket(self, ticket_id: int) -> Optional[TicketRecord]: ...
    def get_commitment(self, commitment_id: int) -> Optional[CommitmentRecord]: ...
    def list_tickets(self, scope: TicketScope, status: Optional[str], page: int, page_size: int) -> dict: ...
    def list_commitments(self, scope: CommitmentScope, status: Optional[str]) -> dict: ...


class UnavailableRepository:
    """Placeholder until the database layer exists."""

    def _unavailable(self):
        raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, detail="Storage is not implemented yet")

    def get_ticket(self, ticket_id):
        self._unavailable()

    def get_commitment(self, commitment_id):
        self._unavailable()

    def list_tickets(self, scope, status, page, page_size):
        self._unavailable()

    def list_commitments(self, scope, status):
        self._unavailable()


def get_repository() -> Repository:
    return UnavailableRepository()
