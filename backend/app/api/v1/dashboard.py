"""Dashboard summary endpoint."""
from fastapi import APIRouter

router = APIRouter()


@router.get("/summary")
def dashboard_summary():
    # TODO: aggregate metrics from DB
    return {
        "missed_calls_today": 0,
        "recovery_contact_rate": 0.0,
        "open_tickets": 0,
        "overdue_commitments": 0,
        "open_escalations": 0,
    }
