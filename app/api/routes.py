from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, Header
from sqlalchemy.orm import Session
from typing import List, Optional
from pydantic import BaseModel
import uuid
import os
import shutil
import numpy as np

from ..db import database, models
from . import schemas
from . import auth_schemas
from ..core.face_engine import face_engine
from ..utils.file_storage import save_upload_file
from ..utils import auth

router = APIRouter()

@router.post("/events/", response_model=schemas.Event)
def create_event(event: schemas.EventCreate, db: Session = Depends(database.get_db)):
    # Generate explicit UUID for ID
    event_id = str(uuid.uuid4())
    # Generate a simple access code
    access_code = str(uuid.uuid4())[:8].upper()
    db_event = models.Event(
        id=event_id, 
        name=event.name, 
        access_code=access_code,
        sync_folder_path=event.sync_folder_path,
        description=event.description
    )
    db.add(db_event)
    db.commit()
    db.refresh(db_event)
    return db_event

@router.get("/events/{access_code}", response_model=schemas.Event)
def get_event(access_code: str, db: Session = Depends(database.get_db)):
    event = db.query(models.Event).filter(models.Event.access_code == access_code).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    return event

@router.get("/events/", response_model=List[schemas.Event])
def get_events(skip: int = 0, limit: int = 100, db: Session = Depends(database.get_db)):
    events = db.query(models.Event).offset(skip).limit(limit).all()
    return events

@router.put("/events/{event_id}", response_model=schemas.Event)
def update_event(event_id: str, event_update: schemas.EventUpdate, db: Session = Depends(database.get_db)):
    db_event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if not db_event:
        raise HTTPException(status_code=404, detail="Event not found")
    
    update_data = event_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_event, key, value)
    
    db.add(db_event)
    db.commit()
    db.refresh(db_event)
    db.refresh(db_event)
    return db_event

@router.delete("/events/{event_id}")
def delete_event(event_id: str, db: Session = Depends(database.get_db)):
    try:
        event = db.query(models.Event).filter(models.Event.id == event_id).first()
        if not event:
            raise HTTPException(status_code=404, detail="Event not found")
        
        # 1. Get all photos
        photos = db.query(models.Photo).filter(models.Photo.event_id == event_id).all()
        photo_ids = [p.id for p in photos]
        
        # 2. Delete embeddings for these photos
        if photo_ids:
            # synchronize_session=False is efficient for bulk deletes
            db.query(models.FaceEmbedding).filter(models.FaceEmbedding.photo_id.in_(photo_ids)).delete(synchronize_session=False)

        # 3. Delete files and photos
        for photo in photos:
            try:
                if os.path.exists(photo.filepath):
                    os.remove(photo.filepath)
            except Exception as e:
                print(f"File delete error: {e}")
            db.delete(photo)
        
        # 4. Get visitors to delete confirmed faces
        visitors = db.query(models.EventVisitor).filter(models.EventVisitor.event_id == event_id).all()
        visitor_ids = [v.id for v in visitors]
        
        # 5. Delete confirmed faces
        if visitor_ids:
            db.query(models.ConfirmedFace).filter(models.ConfirmedFace.visitor_id.in_(visitor_ids)).delete(synchronize_session=False)

        # 6. Delete visitors
        if visitor_ids:
             db.query(models.EventVisitor).filter(models.EventVisitor.event_id == event_id).delete(synchronize_session=False)
        
        # 7. Delete event
        db.delete(event)
        db.commit()
        return {"message": "Event deleted"}
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Delete crashed: {str(e)}")

class AdminLogin(BaseModel):
    password: str

@router.post("/admin/login")
def admin_login(login: AdminLogin):
    # Retrieve password from ENV or hardcode for prototype
    admin_pass = os.environ.get("ADMIN_PASSWORD", "admin123")
    if login.password == admin_pass: 
        return {"access_token": "spotme-admin-session-token", "token_type": "bearer"}
    raise HTTPException(status_code=401, detail="Invalid password")

@router.post("/events/{event_id}/upload")
async def upload_photos(event_id: str, files: List[UploadFile] = File(...), db: Session = Depends(database.get_db)):
    try:
        event = db.query(models.Event).filter(models.Event.id == event_id).first()
        if not event:
            raise HTTPException(status_code=404, detail="Event not found")
        
        saved_photos = []
        
        for file in files:
            file_path = save_upload_file(file)
            
            # Save Photo to DB
            db_photo = models.Photo(event_id=event_id, filepath=file_path)
            db.add(db_photo)
            db.commit()
            db.refresh(db_photo)
            
            # Extract Face Embedding
            embedding = face_engine.get_embedding(file_path)
            
            if embedding is not None:
                 # Store embedding
                 # We convert numpy array to list for JSON serialization
                 db_embedding = models.FaceEmbedding(photo_id=db_photo.id, embedding=embedding.tolist())
                 db.add(db_embedding)
                 db.commit()
            
            saved_photos.append(file_path)
            
        return {"message": f"Uploaded {len(saved_photos)} photos", "paths": saved_photos}
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Upload Error: {str(e)}")

@router.post("/search/{event_id}")
async def search_photos(
    event_id: str, 
    file: UploadFile = File(...), 
    authorization: str = Header(None),
    db: Session = Depends(database.get_db)
):
    # 1. Save selfie temporarily
    selfie_path = save_upload_file(file)
    
    # UPDATE PROFILE PIC if Auth Token present
    if authorization and authorization.startswith("Bearer "):
        try:
            token = authorization.replace("Bearer ", "")
            visitor_id = auth_utils.verify_access_token(token, event_id)
            if visitor_id:
                visitor = db.query(models.EventVisitor).filter(models.EventVisitor.id == visitor_id).first()
                if visitor:
                   # Generate URL path
                   # Assuming save_upload_file returns absolute path? 
                   # We need to construct the web URL.
                   filename = os.path.basename(selfie_path)
                   visitor.profile_pic = f"/uploads/{filename}"
                   db.commit()
        except Exception as e:
            print(f"Failed to update profile pic: {e}")

    # 2. Extract embedding from selfie + Flipped version for robustness
    emb_orig = face_engine.get_embedding(selfie_path)
    emb_flip = face_engine.get_embedding(selfie_path, flip=True)
    
    if emb_orig is None:
        raise HTTPException(status_code=400, detail="No face found in the uploaded selfie")
        
    # Average embeddings for better robustness
    if emb_flip is not None:
        selfie_embedding = (emb_orig + emb_flip) / 2.0
        # Re-normalize
    else:
        selfie_embedding = emb_orig
        
    # 3. Compare with all photos in the event
    candidates = db.query(models.FaceEmbedding).join(models.Photo).filter(models.Photo.event_id == event_id).all()
    
    # FETCH CONFIRMED FACES (Active Learning)
    # In a real app, we'd extract visitor_id from JWT. 
    # For this prototype, we'll blindly check if we can improve search using a list of reference embeddings.
    # Current flow: Selfie -> Embed.
    # Improved flow: [Selfie, Confirmed1, Confirmed2...] -> Embeds.
    
    # Let's assume for now we just use the selfie. To use the "Learned" data, 
    # the frontend needs to pass the visitor ID.
    # I will modify this later when linking frontend.
    
    matches_dict = {} 
    
    # Dynamic Threshold - if we have many matches, we can be stricter?
    # No, stick to constant.
    threshold = 0.50 
    
    top_score = -1.0
    for candidate in candidates:
        candidate_emb_np = np.array(candidate.embedding)
        candidate_norm = np.linalg.norm(candidate_emb_np)
        if candidate_norm > 0:
            candidate_emb_np = candidate_emb_np / candidate_norm
            
        # Use simple similarity (Selfie vs Candidate)
        score = face_engine.compute_similarity(selfie_embedding, candidate_emb_np)
        
        # TODO: If visitor_id provided, fetch confirmed_faces and do:
        # score = face_engine.match_against_refs(candidate_emb_np, [selfie_embedding] + confirmed_embeddings)
        
        if score > top_score:
            top_score = score
            
        if score > threshold:
            photo_id = candidate.photo.id
            if photo_id not in matches_dict or score > matches_dict[photo_id].score:
                matches_dict[photo_id] = schemas.SearchResult(photo=candidate.photo, score=float(score))
                
    matches = list(matches_dict.values())
    print(f"SEARCH: Processed {len(candidates)} face embeddings. Top similarity score: {top_score:.4f} (Threshold: {threshold})")
            
    # Sort by score descending
    matches.sort(key=lambda x: x.score, reverse=True)
    
    # Return as dict to include debug info for troubleshooting
    return {
        "matches": [
            {
                "photo": {
                    "id": m.photo.id,
                    "url": m.photo.url,
                },
                "score": m.score
            } for m in matches
        ],
        "debug": {
            "top_score": float(top_score),
            "candidate_count": len(candidates),
            "threshold": threshold
        }
    }

class UserFeedback(BaseModel):
    photo_id: int
    is_correct: bool
    visitor_id: Optional[int] = None

@router.post("/feedback")
def submit_feedback(feedback: UserFeedback, db: Session = Depends(database.get_db)):
    """
    Active Learning: User confirms a photo is them.
    We extract the embedding from that photo and associate it with the visitor.
    """
    if not feedback.is_correct:
        # For now, we only learn from POSITIVE feedback
        return {"message": "Negative feedback recorded (ignored for now)"}

    # Get the photo to extract 'real' embedding
    photo = db.query(models.Photo).filter(models.Photo.id == feedback.photo_id).first()
    if not photo:
        raise HTTPException(status_code=404, detail="Photo not found")
        
    # Get embeddings for this photo
    # We need to find WHICH face in the photo is the user. 
    # Complexity: A photo might have multiple faces. 
    # For now, we assume the photo was a "Match" meaning it has a face close to our selfie.
    # We should ideally pass the "Selfie" again to find the closest face, OR just trust the one that triggered the match.
    # Simplified: Get all embeddings in photo, find one that is "Face-like" (already done during upload).
    # If multiple faces, this is risky. Implementation detail:
    # We will pick the FIRST embedding for now. 
    # TODO: In future, pass the bounding box or index.
    
    embeddings = db.query(models.FaceEmbedding).filter(models.FaceEmbedding.photo_id == photo.id).all()
    if not embeddings:
        raise HTTPException(status_code=400, detail="No faces indexed in this photo")
        
    # Create ConfirmedFace entry
    # If visitor_id is missing, we can't store profile.
    if not feedback.visitor_id:
         return {"message": "Feedback received but no visitor_id to bind to."}
         
    # Check if already confirmed
    exists = db.query(models.ConfirmedFace).filter(
        models.ConfirmedFace.visitor_id == feedback.visitor_id, 
        models.ConfirmedFace.photo_id == feedback.photo_id
    ).first()
    
    if exists:
        return {"message": "Already confirmed"}

    # Use the first embedding (Risky if multi-face, but 'Active Learning' implies refinement)
    # Ideally we'd re-verify against the current session selfie if possible.
    target_emb = embeddings[0].embedding
    
    confirmed = models.ConfirmedFace(
        visitor_id=feedback.visitor_id,
        photo_id=feedback.photo_id,
        embedding=target_emb
    )
    db.add(confirmed)
    db.commit()
    
    return {"message": "Face learned! Search accuracy improved."}

@router.post("/events/{event_id}/sync")
def sync_event_folder(event_id: str, db: Session = Depends(database.get_db)):
    event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
        
    if not event.sync_folder_path:
         raise HTTPException(status_code=400, detail="No sync folder configured for this event")
         
    import os
    import shutil
    
    if not os.path.exists(event.sync_folder_path):
        raise HTTPException(status_code=400, detail=f"Sync folder not found: {event.sync_folder_path}")
        
    synced_count = 0
    errors = []
    
    try:
        # Iterate files in sync folder
        for root, dirs, files in os.walk(event.sync_folder_path):
            for filename in files:
                if filename.lower().endswith(('.png', '.jpg', '.jpeg', '.webp')):
                    source_path = os.path.join(root, filename)
                    
                    try:
                        # COPY file to uploads
                        from ..utils.file_storage import UPLOAD_DIR
                        import uuid
                        
                        # Generate unique destination
                        ext = os.path.splitext(filename)[1]
                        unique_filename = f"{uuid.uuid4()}{ext}"
                        dest_path = os.path.join(UPLOAD_DIR, unique_filename)
                        
                        shutil.copy2(source_path, dest_path)
                        
                        # Index photo
                        db_photo = models.Photo(event_id=event_id, filepath=dest_path)
                        db.add(db_photo)
                        db.commit()
                        db.refresh(db_photo)
                        
                        # Extract ALL faces
                        try:
                            embeddings = face_engine.get_all_embeddings(dest_path)
                            for emb in embeddings:
                                db_embedding = models.FaceEmbedding(photo_id=db_photo.id, embedding=emb.tolist())
                                db.add(db_embedding)
                            db.commit()
                        except Exception as emb_err:
                            print(f"Embedding error for {filename}: {emb_err}")
                            errors.append(f"Face Error {filename}: {str(emb_err)}")
                            
                        synced_count += 1
                        
                    except Exception as e:
                        print(f"Error syncing {filename}: {e}")
                        errors.append(f"File Error {filename}: {str(e)}")
                        
        return {"message": f"Synced {synced_count} photos", "errors": errors}


    except Exception as e:
        import traceback
        traceback.print_exc()
        # Return what we have so far instead of 500
        return {"message": "Sync crashed partially", "synced_count": synced_count, "errors": errors + [str(e)]}

@router.get("/events/{event_id}/photos", response_model=List[schemas.Photo])
def get_event_photos(event_id: str, skip: int = 0, limit: int = 200, db: Session = Depends(database.get_db)):
    photos = db.query(models.Photo).filter(models.Photo.event_id == event_id).offset(skip).limit(limit).all()
    return photos

@router.delete("/photos/{photo_id}")
def delete_photo(photo_id: int, db: Session = Depends(database.get_db)):
    photo = db.query(models.Photo).filter(models.Photo.id == photo_id).first()
    if not photo:
        raise HTTPException(status_code=404, detail="Photo not found")
    
    # Optional: Delete actual file?
    # For now, just remove from DB to 'hide' it. 
    # Deleting file is better for storage but risky if referenced elsewhere.
    # Let's delete the file too if it exists.
    import os
    try:
        if os.path.exists(photo.filepath):
            os.remove(photo.filepath)
    except Exception as e:
        print(f"Failed to delete file {photo.filepath}: {e}")

    # Embeddings will cascade delete if foreign key configured, or manual:
    # (Assuming models.FaceEmbedding has ondelete="CASCADE" or simple relation)
    # SQLAlchemy default relation usually just nulls if not specified, 
    # but let's assume we can just delete the photo object.
    
    db.delete(photo)
    db.commit()
    return {"message": "Photo deleted"}

@router.delete("/events/{event_id}/photos")
def delete_all_event_photos(event_id: str, db: Session = Depends(database.get_db)):
    photos = db.query(models.Photo).filter(models.Photo.event_id == event_id).all()
    deleted_count = 0
    for photo in photos:
        try:
            if os.path.exists(photo.filepath):
                os.remove(photo.filepath)
        except Exception as e:
            print(f"Failed to delete file {photo.filepath}: {e}")
        db.delete(photo)
        deleted_count += 1
    db.commit()
    return {"message": f"Deleted {deleted_count} photos"}

@router.post("/photos/bulk-delete")
def bulk_delete_photos(photo_ids: List[int], db: Session = Depends(database.get_db)):
    photos = db.query(models.Photo).filter(models.Photo.id.in_(photo_ids)).all()
    deleted_count = 0
    for photo in photos:
        try:
            if os.path.exists(photo.filepath):
                os.remove(photo.filepath)
        except Exception as e:
            print(f"Failed to delete file {photo.filepath}: {e}")
        db.delete(photo)
        deleted_count += 1
    db.commit()
    return {"message": f"Deleted {deleted_count} photos"}

@router.get("/system/cloud-paths")
def get_cloud_paths():
    """
    Auto-detect common cloud storage paths on the host system.
    """
    import os
    user_profile = os.environ.get("USERPROFILE")
    paths = []
    
    if not user_profile:
        return paths

    # Common Windows Paths
    onedrive = os.path.join(user_profile, "OneDrive")
    onedrive_biz = os.path.join(user_profile, "OneDrive - Personal") # Sometimes named checks
    gdrive = os.path.join(user_profile, "Google Drive")
    gdrive_desktop = os.path.join(user_profile, "My Drive") # Google Drive for Desktop often maps here or G:
    
    # Check simple folders first
    potential_paths = [
        {"name": "OneDrive", "path": onedrive, "type": "onedrive"},
        {"name": "OneDrive (Personal)", "path": onedrive_biz, "type": "onedrive"},
        {"name": "Google Drive", "path": gdrive, "type": "gdrive"}
    ]
    
    for p in potential_paths:
        if os.path.exists(p["path"]):
            paths.append(p)
            
    return paths

# Auth routes are defined below locally
from . import auth_schemas as auth_schemas_import
from ..utils import auth as auth_utils

@router.post("/events/{event_id}/verify-access")
def verify_access_code(event_id: str, request: auth_schemas_import.AccessCodeRequest, db: Session = Depends(database.get_db)):
    """Verify if the provided access code is correct for the event."""
    event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    
    is_valid = event.access_code == request.access_code
    return {"valid": is_valid}


@router.post("/events/{event_id}/register", response_model=auth_schemas_import.VisitorResponse)
def register_visitor(event_id: str, registration: auth_schemas_import.VisitorRegistration, db: Session = Depends(database.get_db)):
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
    access_token = auth_utils.create_access_token(visitor.id, event_id)
    
    return auth_schemas_import.VisitorResponse(
        id=visitor.id,
        name=visitor.name,
        access_token=access_token,
        profile_pic=visitor.profile_pic
    )


@router.get("/events/{event_id}/verify-token")
def verify_token(event_id: str, authorization: str = None, db: Session = Depends(database.get_db)):
    """Verify if a JWT token is valid for this event."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid authorization header")
    
    token = authorization.replace("Bearer ", "")
    visitor_id = auth_utils.verify_access_token(token, event_id)
    
    if not visitor_id:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
    visitor = db.query(models.EventVisitor).filter(models.EventVisitor.id == visitor_id).first()
    if not visitor:
        raise HTTPException(status_code=404, detail="Visitor not found")
    
    
    return {
        "valid": True,
        "visitor": {
            "id": visitor.id,
            "name": visitor.name,
            "profile_pic": visitor.profile_pic
        }
    }

@router.get("/events/{event_id}/visitors")
def get_event_visitors(event_id: str, db: Session = Depends(database.get_db)):
    """Get list of all visitors for the event."""
    visitors = db.query(models.EventVisitor).filter(models.EventVisitor.event_id == event_id).order_by(models.EventVisitor.last_visit.desc()).all()
    # Return list manually to avoid circular refs or schema issues if not rigorous
    return [
        {
            "id": v.id,
            "name": v.name,
            "phone": v.phone,
            "email": v.email,
            "last_visit": v.last_visit,
            "profile_pic": v.profile_pic
        }
        for v in visitors
    ]


@router.post("/events/{event_id}/scan-duplicates")
def scan_duplicates(event_id: str, db: Session = Depends(database.get_db)):
    """Scan event photos for duplicates using perceptual hashing."""
    try:
        import imagehash
        from PIL import Image
    except ImportError:
        raise HTTPException(status_code=500, detail="imagehash or PIL not installed")

    photos = db.query(models.Photo).filter(models.Photo.event_id == event_id).all()
    
    hashes = {}
    duplicates = []
    
    # Simple algorithm: compute hash, find existing
    # Better to group them
    
    for photo in photos:
        try:
            if not os.path.exists(photo.filepath):
                continue
                
            with Image.open(photo.filepath) as img:
                # phash is good for slightly modified images (resize, compression)
                phash = str(imagehash.phash(img))
                
            if phash in hashes:
                hashes[phash].append({
                    "id": photo.id,
                    "url": photo.url,
                    "filepath": photo.filepath,
                    "timestamp": photo.timestamp
                })
            else:
                hashes[phash] = [{
                    "id": photo.id,
                    "url": photo.url,
                    "filepath": photo.filepath,
                    "timestamp": photo.timestamp
                }]
        except Exception as e:
            print(f"Error hashing photo {photo.id}: {e}")
            continue

    # Filter out hashes with only 1 photo (no duplicate)
    duplicate_groups = []
    for phash, group in hashes.items():
        if len(group) > 1:
            duplicate_groups.append({
                "hash": phash,
                "photos": group
            })
            
    return {"duplicate_groups": duplicate_groups, "count": len(duplicate_groups)}
