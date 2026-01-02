from pydantic import BaseModel
from typing import Optional

class AccessCodeRequest(BaseModel):
    access_code: str

class VisitorRegistration(BaseModel):
    access_code: str
    name: str
    phone: Optional[str] = None
    email: Optional[str] = None

class VisitorResponse(BaseModel):
    id: int
    name: str
    access_token: str
    profile_pic: Optional[str] = None
    
    class Config:
        from_attributes = True
