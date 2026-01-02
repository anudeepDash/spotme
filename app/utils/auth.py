import jwt
from datetime import datetime, timedelta
from typing import Optional

SECRET_KEY = "your-secret-key-change-this-in-production"  # TODO: Move to env variable
ALGORITHM = "HS256"
TOKEN_EXPIRE_DAYS = 30

def create_access_token(visitor_id: int, event_id: str) -> str:
    """Create a JWT token for a registered visitor."""
    expire = datetime.utcnow() + timedelta(days=TOKEN_EXPIRE_DAYS)
    payload = {
        "visitor_id": visitor_id,
        "event_id": event_id,
        "exp": expire
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)

def verify_access_token(token: str, event_id: str) -> Optional[int]:
    """Verify a JWT token and return the visitor_id if valid."""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("event_id") != event_id:
            return None
        return payload.get("visitor_id")
    except jwt.ExpiredSignatureError:
        return None
    except jwt.InvalidTokenError:
        return None
