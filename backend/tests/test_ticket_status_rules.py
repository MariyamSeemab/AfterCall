"""Ticket status rules, including: nobody can mark a ticket Customer Confirmed by hand."""
import pytest
from fastapi import HTTPException

from app.services.ticket_state import (
    SYSTEM_ONLY_TARGETS,
    TicketStatus,
    validate_system_transition,
    validate_user_transition,
)
from tests.helpers import ROLES, auth

M, G = "manager", "agent"


@pytest.mark.parametrize("role", [r for r in ROLES])
def test_no_role_can_set_customer_confirmed_by_hand(client, role):
    """Whatever the role, the API refuses. Roles without update rights are refused earlier (403)."""
    response = client.post("/api/v1/tickets/4/status", json={"to": "customer_confirmed"}, headers=auth(role))
    assert response.status_code == 403
    if role in ("manager", "supervisor", "agent"):
        assert "set by the system" in response.json()["detail"]


def test_closed_unconfirmed_is_also_system_only(client):
    response = client.post("/api/v1/tickets/4/status", json={"to": "closed_unconfirmed"}, headers=auth(M))
    assert response.status_code == 403


def test_resolving_a_ticket_does_not_confirm_it(client):
    """Resolve moves a ticket to 'awaiting customer confirmation' and only that."""
    ok = client.post("/api/v1/tickets/1/resolve", headers=auth(M))
    assert ok.status_code == 501  # allowed from in_progress, persistence pending
    # Already awaiting confirmation: resolving again is not a legal move.
    again = client.post("/api/v1/tickets/4/resolve", headers=auth(M))
    assert again.status_code == 409


def test_staff_can_reopen_a_ticket_awaiting_confirmation(client):
    response = client.post("/api/v1/tickets/4/status", json={"to": "reopened"}, headers=auth(G))
    assert response.status_code == 501


def test_illegal_transition_is_409(client):
    response = client.post("/api/v1/tickets/1/status", json={"to": "closed"}, headers=auth(M))
    assert response.status_code == 409


def test_unknown_status_is_422(client):
    response = client.post("/api/v1/tickets/1/status", json={"to": "teleported"}, headers=auth(M))
    assert response.status_code == 422


def test_system_can_confirm_only_from_awaiting_confirmation():
    validate_system_transition("resolved_pending_customer_confirmation", TicketStatus.CUSTOMER_CONFIRMED)
    with pytest.raises(HTTPException) as err:
        validate_system_transition("in_progress", TicketStatus.CUSTOMER_CONFIRMED)
    assert err.value.status_code == 409


def test_an_unanswered_confirmation_is_never_closed_automatically():
    """No reply means the ticket stays awaiting confirmation, even for the system."""
    with pytest.raises(HTTPException) as err:
        validate_system_transition("resolved_pending_customer_confirmation", TicketStatus.CLOSED_UNCONFIRMED)
    assert err.value.status_code == 409


def test_a_customer_no_reopens_the_ticket():
    validate_system_transition("resolved_pending_customer_confirmation", TicketStatus.REOPENED)


def test_user_transitions_never_lead_to_a_system_only_status():
    from app.services.ticket_state import USER_TRANSITIONS

    for source, targets in USER_TRANSITIONS.items():
        assert not (targets & SYSTEM_ONLY_TARGETS), source


def test_a_confirmed_ticket_can_be_closed_by_staff():
    validate_user_transition("customer_confirmed", TicketStatus.CLOSED)


def test_closed_is_final():
    for target in TicketStatus:
        if target in SYSTEM_ONLY_TARGETS:
            continue
        with pytest.raises(HTTPException) as err:
            validate_user_transition("closed", target)
        assert err.value.status_code == 409
