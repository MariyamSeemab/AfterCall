"""Employee and skill management endpoints."""
from fastapi import APIRouter

router = APIRouter()


@router.get("")
def list_employees():
    return {"items": []}


@router.post("")
def create_employee():
    return {}
