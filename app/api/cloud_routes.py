
from fastapi import APIRouter, Depends, HTTPException, Body
from sqlalchemy.orm import Session
from ..db import database
from ..utils import onedrive_auth, graph_api
from pydantic import BaseModel

router = APIRouter()

class AuthUrlRequest(BaseModel):
    redirect_uri: str

class TokenExchangeRequest(BaseModel):
    code: str
    redirect_uri: str
    code_verifier: str = None

class SyncRequest(BaseModel):
    access_token: str
    folder_id: str
    event_id: str

@router.post("/auth/onedrive/url")
def get_login_url(request: AuthUrlRequest):
    """Get the MS Login URL with PKCE."""
    try:
        # Returns {"url": ..., "verifier": ...}
        result = onedrive_auth.get_auth_url(request.redirect_uri)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/auth/onedrive/exchange")
def exchange_code(request: TokenExchangeRequest):
    """Exchange auth code for token."""
    result = onedrive_auth.exchange_code_for_token(
        request.code, 
        request.redirect_uri,
        code_verifier=request.code_verifier
    )
    if "error" in result:
        raise HTTPException(status_code=400, detail=result.get("error_description"))
    return result # Returns access_token, etc.

@router.get("/cloud/onedrive/folders")
def get_folders(access_token: str, folder_id: str = 'root'):
    """List folders."""
    try:
        folders = graph_api.list_folders(access_token, folder_id)
        return folders
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/cloud/onedrive/sync")
def sync_onedrive_folder(request: SyncRequest, db: Session = Depends(database.get_db)):
    """Sync specific folder."""
    try:
        result = graph_api.sync_folder(request.access_token, request.folder_id, request.event_id, db)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
