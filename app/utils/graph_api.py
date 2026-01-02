
import requests
import os
import shutil
import uuid
from ..db import models, database
from ..core.face_engine import face_engine
from .file_storage import UPLOAD_DIR

GRAPH_API_ENDPOINT = 'https://graph.microsoft.com/v1.0'

def list_folders(access_token: str, folder_id: str = None):
    """List child folders of a given folder (or root)."""
    headers = {'Authorization': 'Bearer ' + access_token}
    
    if folder_id and folder_id != 'root':
        url = f"{GRAPH_API_ENDPOINT}/me/drive/items/{folder_id}/children"
    else:
        url = f"{GRAPH_API_ENDPOINT}/me/drive/root/children"
        
    # Only get folders
    params = {
        "$filter": "folder ne null",
        "$select": "id,name,folder,parentReference"
    }
    
    response = requests.get(url, headers=headers, params=params)
    if response.status_code == 200:
        return response.json().get('value', [])
    else:
        raise Exception(f"Graph API Error: {response.text}")

def sync_folder(access_token: str, unique_folder_id: str, event_id: str, db):
    """Download all images from a remote folder."""
    headers = {'Authorization': 'Bearer ' + access_token}
    
    # List all items in the folder (images)
    url = f"{GRAPH_API_ENDPOINT}/me/drive/items/{unique_folder_id}/children"
    params = {
        "$select": "id,name,file,@microsoft.graph.downloadUrl",
        "$top": 999 
    }
    
    synced_count = 0
    errors = []
    
    response = requests.get(url, headers=headers, params=params)
    if response.status_code != 200:
        raise Exception(f"Failed to list folder: {response.text}")
        
    items = response.json().get('value', [])
    
    for item in items:
        # Check if it's a file
        if 'file' not in item:
            continue
            
        filename = item['name']
        if not filename.lower().endswith(('.png', '.jpg', '.jpeg', '.webp')):
            continue
            
        download_url = item.get('@microsoft.graph.downloadUrl')
        if not download_url:
            continue
            
        try:
            # Download file
            file_response = requests.get(download_url, stream=True)
            if file_response.status_code == 200:
                # Save locally
                ext = os.path.splitext(filename)[1]
                unique_filename = f"{uuid.uuid4()}{ext}"
                dest_path = os.path.join(UPLOAD_DIR, unique_filename)
                
                with open(dest_path, 'wb') as f:
                    file_response.raw.decode_content = True
                    shutil.copyfileobj(file_response.raw, f)
                
                # Index in DB
                db_photo = models.Photo(event_id=event_id, filepath=dest_path)
                db.add(db_photo)
                db.commit()
                db.refresh(db_photo)
                
                # Extract Faces
                try:
                    embeddings = face_engine.get_all_embeddings(dest_path)
                    for emb in embeddings:
                        db_embedding = models.FaceEmbedding(photo_id=db_photo.id, embedding=emb.tolist())
                        db.add(db_embedding)
                    db.commit()
                except Exception as emb_err:
                    print(f"Embedding error: {emb_err}")
                
                synced_count += 1
                
        except Exception as e:
            print(f"Error downloading {filename}: {e}")
            errors.append(f"{filename}: {str(e)}")
            
    return {"synced": synced_count, "errors": errors}
