"""Employee and skill management endpoints."""
from fastapi import APIRouter, Depends

from app.core.deps import CurrentUser, require_action, require_read
from app.core.permissions import Action, Resource

router = APIRouter()


@router.get("")
def list_employees(user: CurrentUser = Depends(require_read(Resource.EMPLOYEES))):
    # TODO: filter by user.business_id
    return {"items": []}


@router.post("")
def create_employee(user: CurrentUser = Depends(require_action(Action.EMPLOYEE_MANAGE))):
    return {}
