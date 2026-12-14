"""Authorization: what each role may read and change, and which records an agent may touch."""
import pytest

from app.core.permissions import Action, Resource, Role, can_do, can_read
from tests.helpers import (
    AGENT_ID,
    BUSINESS,
    OTHER_AGENT_ID,
    OTHER_BUSINESS,
    ROLES,
    auth,
)

A, M, S, G, V = "admin", "manager", "supervisor", "agent", "viewer"


# --------------------------------------------------------------------------------------
# The agreed matrix, written out explicitly so a change to permissions.py must be deliberate.
# --------------------------------------------------------------------------------------

READ_MATRIX = {
    Resource.CALLS:             {A, M, S, G, V},
    Resource.RECOVERY_QUEUE:    {A, M, S},
    Resource.CALL_TRANSCRIPTS:  {A, M, S, G},
    Resource.TICKETS:           {A, M, S, G, V},
    Resource.COMMITMENTS:       {A, M, S, G, V},
    Resource.CUSTOMERS:         {A, M, S, G, V},
    Resource.ESCALATIONS:       {A, M, S},
    Resource.EMPLOYEES:         {A, M},
    Resource.ANALYTICS:         {A, M, S},
    Resource.AUDIT_LOG:         {A},
    Resource.SETTINGS:          {A},
    Resource.DASHBOARD_SUMMARY: {A, M, S, V},
}

ACTION_MATRIX = {
    Action.TICKET_UPDATE:     {M, S, G},
    Action.TICKET_REASSIGN:   {M, S},
    Action.COMMITMENT_UPDATE: {M, S, G},
    Action.ESCALATION_UPDATE: {A, M, S},
    Action.EMPLOYEE_MANAGE:   {A, M},
    Action.SETTINGS_UPDATE:   {A},
    Action.RECOVERY_UPDATE:   {M, S},
    Action.AI_CONTROL:        {A, M},
}


@pytest.mark.parametrize("resource", list(Resource))
@pytest.mark.parametrize("role", ROLES)
def test_read_matrix(resource, role):
    assert can_read(Role(role), resource) == (role in READ_MATRIX[resource])


@pytest.mark.parametrize("action", list(Action))
@pytest.mark.parametrize("role", ROLES)
def test_action_matrix(action, role):
    assert can_do(Role(role), action) == (role in ACTION_MATRIX[action])


def test_matrices_cover_every_resource_and_action():
    assert set(READ_MATRIX) == set(Resource)
    assert set(ACTION_MATRIX) == set(Action)


def test_admin_can_read_but_not_change_operational_data():
    for resource in (Resource.TICKETS, Resource.CALLS, Resource.COMMITMENTS, Resource.CUSTOMERS):
        assert can_read(Role.ADMIN, resource)
    for action in (Action.TICKET_UPDATE, Action.TICKET_REASSIGN, Action.COMMITMENT_UPDATE):
        assert not can_do(Role.ADMIN, action)


# --------------------------------------------------------------------------------------
# The same rules, enforced on real HTTP requests.
# --------------------------------------------------------------------------------------

LIST_ROUTES = {
    "/api/v1/tickets": Resource.TICKETS,
    "/api/v1/commitments": Resource.COMMITMENTS,
    "/api/v1/employees": Resource.EMPLOYEES,
    "/api/v1/dashboard/summary": Resource.DASHBOARD_SUMMARY,
}


@pytest.mark.parametrize("path,resource", LIST_ROUTES.items())
@pytest.mark.parametrize("role", ROLES)
def test_list_routes_follow_the_read_matrix(client, path, resource, role):
    response = client.get(path, headers=auth(role))
    if role in READ_MATRIX[resource]:
        assert response.status_code == 200
    else:
        assert response.status_code == 403


def test_employee_creation_follows_the_action_matrix(client):
    for role in ROLES:
        status = client.post("/api/v1/employees", headers=auth(role)).status_code
        assert status == (200 if role in ACTION_MATRIX[Action.EMPLOYEE_MANAGE] else 403), role


@pytest.mark.parametrize("role", ROLES)
def test_reassign_follows_the_action_matrix(client, role):
    response = client.post("/api/v1/tickets/3/assign", json={"user_id": 5}, headers=auth(role))
    if role in ACTION_MATRIX[Action.TICKET_REASSIGN]:
        assert response.status_code == 501  # authorized; persistence is not built yet
    else:
        assert response.status_code == 403


@pytest.mark.parametrize("role", ROLES)
def test_status_change_follows_the_action_matrix(client, role):
    # ticket 1 belongs to the agent used in tests, so ownership is satisfied for the agent
    response = client.post("/api/v1/tickets/1/status", json={"to": "waiting_for_customer"}, headers=auth(role))
    if role in ACTION_MATRIX[Action.TICKET_UPDATE]:
        assert response.status_code == 501
    else:
        assert response.status_code == 403


def test_admin_cannot_change_tickets_or_commitments(client):
    admin = auth(A)
    assert client.patch("/api/v1/tickets/1", headers=admin).status_code == 403
    assert client.post("/api/v1/tickets/1/resolve", headers=admin).status_code == 403
    assert client.post("/api/v1/tickets/1/status", json={"to": "escalated"}, headers=admin).status_code == 403
    assert client.post("/api/v1/commitments/1/complete", headers=admin).status_code == 403


def test_viewer_cannot_change_anything(client):
    viewer = auth(V)
    assert client.patch("/api/v1/tickets/1", headers=viewer).status_code == 403
    assert client.post("/api/v1/tickets/1/assign", json={"user_id": 5}, headers=viewer).status_code == 403
    assert client.post("/api/v1/commitments/1/complete", headers=viewer).status_code == 403
    assert client.post("/api/v1/employees", headers=viewer).status_code == 403


# --------------------------------------------------------------------------------------
# Agent ownership
# --------------------------------------------------------------------------------------


def test_agent_ticket_list_is_scoped_to_their_own_tickets(client, repo):
    response = client.get("/api/v1/tickets", headers=auth(G))
    assert response.status_code == 200
    assert repo.last_ticket_scope.assigned_to == AGENT_ID
    assert repo.last_ticket_scope.business_id == BUSINESS
    assert sorted(response.json()["items"]) == [1, 4]  # not 2 (other agent), 3 (unassigned), 9 (other tenant)


@pytest.mark.parametrize("role", [A, M, S, V])
def test_other_roles_see_every_ticket_in_their_business(client, repo, role):
    response = client.get("/api/v1/tickets", headers=auth(role))
    assert repo.last_ticket_scope.assigned_to is None
    assert sorted(response.json()["items"]) == [1, 2, 3, 4]  # never ticket 9 (other tenant)


def test_agent_cannot_widen_the_scope_with_query_parameters(client, repo):
    response = client.get("/api/v1/tickets?assigned_to=11&business_id=2&status=all", headers=auth(G))
    assert response.status_code == 200
    assert repo.last_ticket_scope.assigned_to == AGENT_ID
    assert repo.last_ticket_scope.business_id == BUSINESS


def test_agent_reads_own_ticket(client):
    assert client.get("/api/v1/tickets/1", headers=auth(G)).status_code == 501  # authorized


@pytest.mark.parametrize("ticket_id", [2, 3, 9, 999])
def test_agent_gets_404_for_tickets_that_are_not_theirs(client, ticket_id):
    """Another agent's, unassigned, another tenant's, and nonexistent look identical."""
    assert client.get(f"/api/v1/tickets/{ticket_id}", headers=auth(G)).status_code == 404


def test_agent_cannot_update_resolve_or_change_status_of_another_agents_ticket(client):
    agent = auth(G)
    assert client.patch("/api/v1/tickets/2", headers=agent).status_code == 404
    assert client.post("/api/v1/tickets/2/resolve", headers=agent).status_code == 404
    assert client.post("/api/v1/tickets/2/status", json={"to": "escalated"}, headers=agent).status_code == 404


def test_agent_can_update_their_own_ticket(client):
    agent = auth(G)
    assert client.patch("/api/v1/tickets/1", headers=agent).status_code == 501
    assert client.post("/api/v1/tickets/1/status", json={"to": "escalated"}, headers=agent).status_code == 501


def test_agent_cannot_reassign_even_their_own_ticket(client):
    assert client.post("/api/v1/tickets/1/assign", json={"user_id": 5}, headers=auth(G)).status_code == 403


def test_manager_can_open_any_ticket_in_their_business(client):
    for ticket_id in (1, 2, 3):
        assert client.get(f"/api/v1/tickets/{ticket_id}", headers=auth(M)).status_code == 501


def test_other_agent_sees_their_own_ticket_and_not_mine(client):
    other = auth(G, user_id=OTHER_AGENT_ID)
    assert client.get("/api/v1/tickets/2", headers=other).status_code == 501
    assert client.get("/api/v1/tickets/1", headers=other).status_code == 404


# --------------------------------------------------------------------------------------
# Tenant isolation
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize("role", [M, S, A, V])
def test_no_role_can_open_another_tenants_ticket(client, role):
    assert client.get("/api/v1/tickets/9", headers=auth(role)).status_code == 404


def test_a_token_for_another_business_cannot_open_this_business_tickets(client):
    other_tenant_manager = auth(M, business_id=OTHER_BUSINESS)
    assert client.get("/api/v1/tickets/1", headers=other_tenant_manager).status_code == 404
    assert client.get("/api/v1/tickets/9", headers=other_tenant_manager).status_code == 501


def test_tenant_comes_from_the_token_not_the_request(client, repo):
    client.get("/api/v1/tickets?business_id=2", headers=auth(M))
    assert repo.last_ticket_scope.business_id == BUSINESS


# --------------------------------------------------------------------------------------
# Commitments
# --------------------------------------------------------------------------------------


def test_agent_commitment_list_is_limited_to_commitments_they_own(client, repo):
    response = client.get("/api/v1/commitments", headers=auth(G))
    assert repo.last_commitment_scope.owner_user_id == AGENT_ID
    assert sorted(response.json()["items"]) == [1, 4]


def test_manager_commitment_list_is_not_limited_to_an_owner(client, repo):
    response = client.get("/api/v1/commitments", headers=auth(M))
    assert repo.last_commitment_scope.owner_user_id is None
    assert sorted(response.json()["items"]) == [1, 2, 3, 4]


@pytest.mark.parametrize("commitment_id", [1, 3, 4])
def test_agent_can_complete_commitments_they_own_or_that_sit_on_their_ticket(client, commitment_id):
    assert client.post(f"/api/v1/commitments/{commitment_id}/complete", headers=auth(G)).status_code == 501


@pytest.mark.parametrize("commitment_id", [2, 9, 999])
def test_agent_gets_404_completing_someone_elses_commitment(client, commitment_id):
    assert client.post(f"/api/v1/commitments/{commitment_id}/complete", headers=auth(G)).status_code == 404


def _new_commitment(ticket_id):
    return {
        "ticket_id": ticket_id,
        "commitment_type": "callback",
        "description": "Call back",
        "due_at": "2026-12-20T10:00:00Z",
    }


def test_agent_can_add_commitments_only_to_their_own_tickets(client):
    agent = auth(G)
    assert client.post("/api/v1/commitments", json=_new_commitment(1), headers=agent).status_code == 501
    assert client.post("/api/v1/commitments", json=_new_commitment(2), headers=agent).status_code == 404
    assert client.post("/api/v1/commitments", json=_new_commitment(9), headers=agent).status_code == 404


def test_admin_and_viewer_cannot_add_commitments(client):
    for role in (A, V):
        assert client.post("/api/v1/commitments", json=_new_commitment(1), headers=auth(role)).status_code == 403


# --------------------------------------------------------------------------------------
# Order of checks: authentication, then role, then ownership
# --------------------------------------------------------------------------------------


def test_role_is_checked_before_the_record_is_looked_up(bare_client):
    """With no storage, a forbidden role still gets 403, not a storage error."""
    assert bare_client.post("/api/v1/tickets/1/assign", json={"user_id": 5}, headers=auth(G)).status_code == 403
    assert bare_client.patch("/api/v1/tickets/1", headers=auth(A)).status_code == 403


def test_authorized_request_reaches_storage(bare_client):
    assert bare_client.get("/api/v1/tickets", headers=auth(M)).status_code == 501
