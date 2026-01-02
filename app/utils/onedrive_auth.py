import msal
import os
import hashlib
import base64
import secrets
from typing import Dict, Optional

# Configuration - In production, use environment variables
# For now, we use placeholders that the user must fill
CLIENT_ID = os.environ.get("MS_CLIENT_ID", "901d98c2-4ec5-4ac5-bd15-e6c4dfb0dcb7")
CLIENT_SECRET = os.environ.get("MS_CLIENT_SECRET", "") # Optional for Public Client
AUTHORITY = "https://login.microsoftonline.com/common"
REDIRECT_PATH = "/admin"
SCOPES = ["Files.Read.All", "User.Read"]

def _build_msal_app(cache=None):
    if CLIENT_SECRET:
        return msal.ConfidentialClientApplication(
            CLIENT_ID, authority=AUTHORITY,
            client_credential=CLIENT_SECRET, token_cache=cache)
    else:
        return msal.PublicClientApplication(
            CLIENT_ID, authority=AUTHORITY,
            token_cache=cache)

def get_auth_url(redirect_uri: str, state: str = None):
    """Generate the Microsoft login URL with PKCE."""
    app = _build_msal_app()
    
    # Generate PKCE
    code_verifier = secrets.token_urlsafe(32)
    m = hashlib.sha256()
    m.update(code_verifier.encode('ascii'))
    code_challenge = base64.urlsafe_b64encode(m.digest()).decode('ascii').rstrip('=')
    
    auth_url = app.get_authorization_request_url(
        SCOPES,
        state=state,
        redirect_uri=redirect_uri,
        code_challenge=code_challenge,
        code_challenge_method="S256"
    )
    return {"url": auth_url, "verifier": code_verifier}

def exchange_code_for_token(code: str, redirect_uri: str, code_verifier: str = None):
    """Exchange auth code for access token."""
    app = _build_msal_app()
    
    # Check if Confidential (needs secret) or Public (needs PKCE verifier)
    # Even Confidential can use PKCE.
    kwargs = {"scopes": SCOPES, "redirect_uri": redirect_uri}
    if code_verifier:
        kwargs["code_verifier"] = code_verifier
        
    result = app.acquire_token_by_authorization_code(code, **kwargs)
    return result

def get_token_from_cache(token_cache):
    """Try to get a valid token siliently."""
    # This is complex without a persistent cache, simpler to just re-auth for this prototype
    # or rely on the access token provided by frontend
    pass
