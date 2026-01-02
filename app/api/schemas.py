from pydantic import BaseModel
from datetime import datetime
from typing import List, Optional

class EventBase(BaseModel):
    name: str
    description: Optional[str] = None
    date: Optional[str] = None # Using string for simplicity in prototype
    location: Optional[str] = None
    sync_folder_path: Optional[str] = None

class EventCreate(EventBase):
    pass

class EventUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    date: Optional[str] = None
    location: Optional[str] = None
    sync_folder_path: Optional[str] = None

class Event(EventBase):
    id: str
    date: datetime
    access_code: str

    class Config:
        from_attributes = True

class Photo(BaseModel):
    id: int
    url: str
    event_id: Optional[str] = None
    timestamp: Optional[datetime] = None
    
    class Config:
        from_attributes = True

class SearchResult(BaseModel):
    photo: Photo
    score: float
