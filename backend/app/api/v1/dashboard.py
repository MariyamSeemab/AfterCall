"""Dashboard summary endpoint."""
from fastapi import APIRouter, Depends

from app.core.deps import CurrentUser, require_read
from app.core.permissions import Resource

router = APIRouter()


@router.get("/summary")
def dashboard_summary(user: CurrentUser = Depends(require_read(Resource.DASHBOARD_SUMMARY))):
    # TODO: aggregate metrics for user.business_id
    return {
        "missed_calls_today": 0,
        "recovery_contact_rate": 0.0,
        "open_tickets": 0,
        "overdue_commitments": 0,
        "open_escalations": 0,
    }
