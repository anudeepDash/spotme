from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..db import database, models
from . import auth_schemas
from ..utils import auth

router = APIRouter()

@router.post("/events/{event_id}/verify-access")
def verify_access_code(event_id: str, request: auth_schemas.AccessCodeRequest, db: Session = Depends(database.get_db)):
    """Verify if the provided access code is correct for the event."""
    event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    
    is_valid = event.access_code == request.access_code
    return {"valid": is_valid}


@router.post("/events/{event_id}/register", response_model=auth_schemas.VisitorResponse)
def register_visitor(event_id: str, registration: auth_schemas.VisitorRegistration, db: Session = Depends(database.get_db)):
    """Register a new visitor for an event after verifying access code."""
    event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    
    # Verify access code
    if event.access_code != registration.access_code:
        raise HTTPException(status_code=403, detail="Invalid access code")
    
    # Validate at least one contact method
    if not registration.phone and not registration.email:
        raise HTTPException(status_code=400, detail="Either phone or email is required")
    
    # Check if visitor already exists (by phone or email)
    existing = None
    if registration.phone:
        existing = db.query(models.EventVisitor).filter(
            models.EventVisitor.event_id == event_id,
            models.EventVisitor.phone == registration.phone
        ).first()
    
    if not existing and registration.email:
        existing = db.query(models.EventVisitor).filter(
            models.EventVisitor.event_id == event_id,
            models.EventVisitor.email == registration.email
        ).first()
    
    if existing:
        # Update last visit
        from datetime import datetime
        existing.last_visit = datetime.utcnow()
        db.commit()
        visitor = existing
    else:
        # Create new visitor
        visitor = models.EventVisitor(
            event_id=event_id,
            name=registration.name,
            phone=registration.phone,
            email=registration.email
        )
        db.add(visitor)
        db.commit()
        db.refresh(visitor)
    
    # Generate access token
    access_token = auth.create_access_token(visitor.id, event_id)
    
    return auth_schemas.VisitorResponse(
        id=visitor.id,
        name=visitor.name,
        access_token=access_token
    )


@router.get("/events/{event_id}/verify-token")
def verify_token(event_id: str, authorization: str = None, db: Session = Depends(database.get_db)):
    """Verify if a JWT token is valid for this event."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid authorization header")
    
    token = authorization.replace("Bearer ", "")
    visitor_id = auth.verify_access_token(token, event_id)
    
    if not visitor_id:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    visitor = db.query(models.EventVisitor).filter(models.EventVisitor.id == visitor_id).first()
    if not visitor:
        raise HTTPException(status_code=404, detail="Visitor not found")
    
    return {
        "valid": True,
        "visitor": {
            "id": visitor.id,
            "name": visitor.name
        }
    }
