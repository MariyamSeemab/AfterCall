from fastapi import APIRouter
from app.api.v1 import twilio, tickets, commitments, employees, dashboard

router = APIRouter()
router.include_router(twilio.router, prefix="/twilio", tags=["Twilio Webhooks"])
router.include_router(tickets.router, prefix="/tickets", tags=["Tickets"])
router.include_router(commitments.router, prefix="/commitments", tags=["Commitments"])
router.include_router(employees.router, prefix="/employees", tags=["Employees"])
router.include_router(dashboard.router, prefix="/dashboard", tags=["Dashboard"])
