from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, Float, JSON
from sqlalchemy.orm import relationship
from datetime import datetime
from .database import Base


class Event(Base):
    __tablename__ = "events"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, index=True)
    date = Column(DateTime, default=datetime.utcnow)
    access_code = Column(String, unique=True, index=True)
    sync_folder_path = Column(String, nullable=True)
    description = Column(String, nullable=True)

    photos = relationship("Photo", back_populates="event")
    visitors = relationship("EventVisitor", back_populates="event")

class Photo(Base):
    __tablename__ = "photos"

    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(String, ForeignKey("events.id"))
    filepath = Column(String, unique=True, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow)

    event = relationship("Event", back_populates="photos")
    face_embeddings = relationship("FaceEmbedding", back_populates="photo")

    @property
    def url(self):
        import os
        return f"/uploads/{os.path.basename(self.filepath)}"


class FaceEmbedding(Base):
    __tablename__ = "face_embeddings"

    id = Column(Integer, primary_key=True, index=True)
    photo_id = Column(Integer, ForeignKey("photos.id"))
    # Storing embedding as a list of floats in JSON format for simplicity in SQLite
    embedding = Column(JSON) 
    
    photo = relationship("Photo", back_populates="face_embeddings")


class EventVisitor(Base):
    __tablename__ = "event_visitors"
    
    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(String, ForeignKey("events.id"))
    name = Column(String, nullable=False)
    phone = Column(String, nullable=True)
    email = Column(String, nullable=True)
    first_visit = Column(DateTime, default=datetime.utcnow)
    last_visit = Column(DateTime, default=datetime.utcnow)
    profile_pic = Column(String, nullable=True)
    
    event = relationship("Event", back_populates="visitors")
    confirmed_faces = relationship("ConfirmedFace", back_populates="visitor")

class ConfirmedFace(Base):
    __tablename__ = "confirmed_faces"

    id = Column(Integer, primary_key=True, index=True)
    visitor_id = Column(Integer, ForeignKey("event_visitors.id"))
    photo_id = Column(Integer, ForeignKey("photos.id")) # Source photo this face came from
    embedding = Column(JSON) # The specific face embedding confirmed as "User"
    timestamp = Column(DateTime, default=datetime.utcnow)

    visitor = relationship("EventVisitor", back_populates="confirmed_faces")
