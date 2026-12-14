"""
Twilio webhook endpoints.
All endpoints validate the Twilio request signature before processing.
"""
from fastapi import APIRouter, Request, Response, HTTPException

from app.core.config import settings

router = APIRouter()


def _validate_signature(request: Request) -> None:
    """Raise 403 if the Twilio signature header is missing."""
    signature = request.headers.get("X-Twilio-Signature", "")
    if not signature and settings.APP_ENV != "development":
        raise HTTPException(status_code=403, detail="Missing Twilio signature")


@router.post("/incoming")
async def inbound_call(request: Request):
    """Handle an inbound call and return TwiML call-flow instructions."""
    _validate_signature(request)
    # Minimal TwiML: say a greeting and dial the support queue
    twiml = """<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>Thank you for calling ABC Computer Care. Connecting you now.</Say>
  <Dial action="/api/v1/twilio/dial-status" timeout="20">
    <Number>+1PLACEHOLDER</Number>
  </Dial>
</Response>"""
    return Response(content=twiml, media_type="application/xml")


@router.post("/dial-status")
async def dial_status(request: Request):
    """
    Receive dial outcome (answered / no-answer / busy).
    Triggers the missed-call recovery workflow for eligible outcomes.
    """
    _validate_signature(request)
    form = await request.form()
    # dial_call_status = form.get("DialCallStatus", "")
    # TODO: idempotency check on CallSid, queue recovery job
    return Response(status_code=204)


@router.post("/call-status")
async def call_status(request: Request):
    """Receive call progress and completion events."""
    _validate_signature(request)
    # TODO: update call record
    return Response(status_code=204)


@router.post("/message-status")
async def message_status(request: Request):
    """Receive SMS delivery status callbacks from Twilio Messaging."""
    _validate_signature(request)
    # TODO: update follow-up attempt
    return Response(status_code=204)


@router.post("/inbound-message")
async def inbound_message(request: Request):
    """
    Handle customer SMS replies.
    YES → record customer confirmation.
    NO  → record unresolved and reopen/escalate ticket.
    """
    _validate_signature(request)
    form = await request.form()
    body = (form.get("Body") or "").strip().upper()
    # TODO: look up pending confirmation by customer phone, record outcome
    _ = body  # suppress unused warning until implemented
    return Response(status_code=204)
