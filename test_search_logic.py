
import sys
import os
import numpy as np
from sqlalchemy.orm import Session
from app.db import database, models
from app.api import routes, schemas
from app.core.face_engine import face_engine

def debug_search():
    db = next(database.get_db())
    event = db.query(models.Event).first()
    if not event:
        print("No event found")
        return
    
    print(f"Testing search for event: {event.id}")
    
    # Try to find a photo to use as a dummy search
    photo = db.query(models.Photo).filter(models.Photo.event_id == event.id).first()
    if not photo:
        print("No photos found in event")
        return
        
    print(f"Found sample photo: {photo.filepath}")
    
    # Extract embedding manually
    selfie_embedding = face_engine.get_embedding(photo.filepath)
    if selfie_embedding is None:
        print("Could not get embedding for sample photo")
        return
        
    print(f"Selfie embedding shape: {selfie_embedding.shape}")
    
    # Simulate routes.search_photos logic
    candidates = db.query(models.FaceEmbedding).join(models.Photo).filter(models.Photo.event_id == event.id).all()
    print(f"Found {len(candidates)} candidate embeddings")
    
    try:
        matches_dict = {}
        for candidate in candidates:
            if candidate.embedding is None:
                print(f"Skipping Null embedding for ID {candidate.id}")
                continue
            candidate_emb_np = np.array(candidate.embedding)
            # print(f"Checking candidate {candidate.id}, shape: {candidate_emb_np.shape}")
            score = face_engine.compute_similarity(selfie_embedding, candidate_emb_np)
            # print(f"Score: {score}")
            
        print("Similarity loop finished successfully")
        
        # Test serialization
        results = []
        for photo_id, res in matches_dict.items():
            results.append({
                "photo": {
                    "id": res.photo.id,
                    "url": f"/uploads/{os.path.basename(res.photo.filepath)}",
                    "event_id": res.photo.event_id,
                    "timestamp": res.photo.timestamp.isoformat() if res.photo.timestamp else None
                },
                "score": res.score
            })
        print("Serialization test finished successfully")
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        print(f"CRASH: {e}")

if __name__ == "__main__":
    debug_search()
