import os

# Must be set before the app (and its settings object) is imported.
os.environ["APP_ENV"] = "development"
os.environ["APP_SECRET_KEY"] = "test-secret-that-is-long-enough-for-hs256-0123456789"

from app.core.permissions import Role  # noqa: E402
from app.core.security import create_access_token  # noqa: E402
from app.services.repository import (  # noqa: E402
    CommitmentRecord,
    CommitmentScope,
    TicketRecord,
    TicketScope,
)

BUSINESS = 1
OTHER_BUSINESS = 2
AGENT_ID = 10
OTHER_AGENT_ID = 11

ROLES = [r.value for r in Role]


class FakeRepo:
    """In-memory stand-in for the database. Records the scopes the routes pass in."""

    def __init__(self) -> None:
        self.tickets = {
            1: TicketRecord(1, BUSINESS, AGENT_ID, "in_progress"),
            2: TicketRecord(2, BUSINESS, OTHER_AGENT_ID, "in_progress"),
            3: TicketRecord(3, BUSINESS, None, "new"),
            4: TicketRecord(4, BUSINESS, AGENT_ID, "resolved_pending_customer_confirmation"),
            9: TicketRecord(9, OTHER_BUSINESS, AGENT_ID, "in_progress"),  # another tenant, same user id
        }
        self.commitments = {
            1: CommitmentRecord(1, BUSINESS, 1, AGENT_ID, AGENT_ID),
            2: CommitmentRecord(2, BUSINESS, 2, OTHER_AGENT_ID, OTHER_AGENT_ID),
            3: CommitmentRecord(3, BUSINESS, 1, OTHER_AGENT_ID, AGENT_ID),  # on my ticket, owned by someone else
            4: CommitmentRecord(4, BUSINESS, 2, AGENT_ID, OTHER_AGENT_ID),  # I own it, on someone else's ticket
            9: CommitmentRecord(9, OTHER_BUSINESS, 9, AGENT_ID, AGENT_ID),
        }
        self.last_ticket_scope: TicketScope | None = None
        self.last_commitment_scope: CommitmentScope | None = None

    def get_ticket(self, ticket_id):
        return self.tickets.get(ticket_id)

    def get_commitment(self, commitment_id):
        return self.commitments.get(commitment_id)

    def list_tickets(self, scope, status, page, page_size):
        self.last_ticket_scope = scope
        ids = [
            t.id
            for t in self.tickets.values()
            if t.business_id == scope.business_id
            and (scope.assigned_to is None or t.assigned_to == scope.assigned_to)
        ]
        return {"items": ids, "total": len(ids), "page": page, "page_size": page_size}

    def list_commitments(self, scope, status):
        self.last_commitment_scope = scope
        ids = [
            c.id
            for c in self.commitments.values()
            if c.business_id == scope.business_id
            and (scope.owner_user_id is None or c.owner_user_id == scope.owner_user_id)
        ]
        return {"items": ids}


def auth(role: Role | str, user_id: int | None = None, business_id: int = BUSINESS) -> dict:
    role = Role(role)
    if user_id is None:
        user_id = AGENT_ID if role is Role.AGENT else 100 + list(Role).index(role)
    token = create_access_token(user_id=user_id, business_id=business_id, role=role)
    return {"Authorization": f"Bearer {token}"}
